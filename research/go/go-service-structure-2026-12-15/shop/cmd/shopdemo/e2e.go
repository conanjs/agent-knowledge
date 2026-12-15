package main

import (
	"bytes"
	"context"
	"database/sql"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
	"example.com/shop/internal/platform/env"
	"example.com/shop/migrations"
	"example.com/shop/tests/fakeprovider"
)

// runE2E sends one request to a running cmd/api and follows it: the HTTP
// response, the WebSocket message, and the change cmd/worker makes after it
// consumed the event.
func runE2E(ctx context.Context, db *sql.DB, apiURL string) error {
	wsConn, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(apiURL, "http")+"/ws", nil)
	if err != nil {
		return err
	}
	defer wsConn.CloseNow()
	body := `{"sku":"pen","qty":2,"unit_cents":150}`
	fmt.Printf("POST %s/orders %s\n", apiURL, body)
	resp, err := http.Post(apiURL+"/orders", "application/json", bytes.NewReader([]byte(body)))
	if err != nil {
		return err
	}
	raw, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	fmt.Printf("HTTP response: %d %s", resp.StatusCode, raw)
	rctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	_, msg, err := wsConn.Read(rctx)
	cancel()
	fmt.Printf("WebSocket client received: %s (err=%v)\n", msg, err)
	for i := 0; i < 100; i++ { // wait for the worker: relay, broker, consumer
		if count(ctx, db, `SELECT coalesce((SELECT units_sold FROM sales WHERE sku = 'pen'), 0)`) >= 2 {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	return runState(ctx, db)
}

// runPool measures what an external call inside a database transaction costs:
// 6 orders for the same product at once, a pool of 2 connections, a provider
// that answers in 200ms.
func runPool(ctx context.Context, db *sql.DB) error {
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	if _, err := db.ExecContext(ctx, `UPDATE stock SET in_stock = 1000`); err != nil {
		return err
	}
	db.SetMaxOpenConns(2)
	prov := &fakeprovider.Provider{Limit: 100000, Delay: 200 * time.Millisecond}
	srv := httptest.NewServer(prov)
	defer srv.Close()
	gw := payments.NewGateway(payments.Config{ProviderURL: srv.URL, APIKey: env.NewSecret("k"), Timeout: 5 * time.Second, Attempts: 1}, srv.Client())
	inv := inventory.NewService(db)
	ord := orders.NewService(db, inv, inv, gw)
	run := func(label string, fn func() error) {
		w0 := db.Stats()
		start := time.Now()
		var wg sync.WaitGroup
		for range 6 {
			wg.Go(func() {
				if err := fn(); err != nil {
					fmt.Println("error:", err)
				}
			})
		}
		wg.Wait()
		w1 := db.Stats()
		fmt.Printf("%s: 6 orders took %s; waits for a pool connection: %d, total wait %s\n",
			label, time.Since(start).Round(10*time.Millisecond), w1.WaitCount-w0.WaitCount, (w1.WaitDuration - w0.WaitDuration).Round(10*time.Millisecond))
	}
	in := orders.PlaceInput{SKU: "pen", Qty: 1, Unit: 150}
	run("provider called inside the transaction (PlaceOrder)", func() error { _, err := ord.PlaceOrder(ctx, in); return err })
	free := orders.NewService(db, inv, inv, payments.Service{Limit: 100000})
	run("provider called before the transaction", func() error {
		if err := gw.Authorize(ctx, 150); err != nil { // charge first; a failed transaction would need a refund
			return err
		}
		_, err := free.PlaceOrder(ctx, in)
		return err
	})
	return nil
}

// Command api is the composition root of the HTTP and WebSocket binary: it
// loads and checks the configuration once, builds every business area, hands
// each one its dependencies and its own Config, and registers the handlers.
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"

	_ "github.com/lib/pq"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
	"example.com/shop/internal/platform/env"
	"example.com/shop/internal/platform/httpapi"
	"example.com/shop/internal/platform/outbox"
	"example.com/shop/internal/platform/sqldb"
	"example.com/shop/internal/platform/ws"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.LookupEnv, os.Stdout, os.Stderr); err != nil {
		fmt.Fprintln(os.Stderr, "api:", err)
		os.Exit(1)
	}
}

// config is the root configuration of this binary: one field per owner. Each
// owner's package declares its own struct and reads its own variables; this
// struct only composes them.
type config struct {
	HTTP     httpapi.Config
	Database sqldb.Config
	WS       ws.Config
	Orders   orders.Config
	Payments payments.Config
}

// loadConfig reads every group through lookup and returns all problems at once.
func loadConfig(lookup env.Lookup) (config, error) {
	r := env.NewReader(lookup)
	c := config{
		HTTP:     httpapi.LoadConfig(r.Sub("HTTP_")),
		Database: sqldb.LoadConfig(r.Sub("DATABASE_")),
		WS:       ws.LoadConfig(r.Sub("WS_")),
		Orders:   orders.LoadConfig(r.Sub("ORDERS_")),
		Payments: payments.LoadConfig(r.Sub("PAYMENTS_")),
	}
	return c, r.Err()
}

// statusOf maps an error of orders.PlaceOrder to an HTTP status and a stable
// code. It lives here because only a main package imports every business area.
func statusOf(err error) (int, string) {
	switch {
	case errors.Is(err, inventory.ErrOutOfStock):
		return http.StatusConflict, "out_of_stock"
	case errors.Is(err, payments.ErrDeclined):
		return http.StatusPaymentRequired, "payment_declined"
	case errors.Is(err, payments.ErrUnavailable):
		return http.StatusServiceUnavailable, "payment_unavailable"
	}
	return http.StatusInternalServerError, "internal_error"
}

func run(ctx context.Context, lookup env.Lookup, stdout, stderr io.Writer) error {
	cfg, err := loadConfig(lookup)
	if err != nil {
		return fmt.Errorf("invalid configuration:\n%w", err)
	}
	log := slog.New(slog.NewJSONHandler(stderr, nil))
	log.Info("configuration loaded", "config", cfg)

	db, err := sqldb.Open(cfg.Database)
	if err != nil {
		return err
	}
	defer db.Close() // runs last: after the HTTP server and the hub have stopped

	// Wiring: the only place that knows every business area.
	hub := ws.NewHub(cfg.WS)
	inv := inventory.NewService(db)
	pay := payments.NewGateway(cfg.Payments, &http.Client{})
	ord := orders.NewService(db, inv, inv, pay, orders.WithOutbox(outbox.Store{}), orders.WithLive(hub))

	mux := http.NewServeMux()
	mux.Handle("POST /orders", orders.CreateHandler(ord, cfg.Orders, cfg.HTTP.MaxBodyBytes, statusOf))
	mux.Handle("GET /ws", hub)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, "ok\n") })

	ln, err := net.Listen("tcp", cfg.HTTP.Addr)
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: cfg.HTTP.ReadHeaderTimeout}
	fmt.Fprintf(stdout, "api listening on %s\n", ln.Addr())
	serveErr := make(chan error, 1)
	go func() { serveErr <- srv.Serve(ln) }()
	select {
	case err := <-serveErr:
		return err
	case <-ctx.Done():
	}

	sctx, cancel := context.WithTimeout(context.Background(), cfg.HTTP.ShutdownTimeout)
	defer cancel()
	err = srv.Shutdown(sctx)   // 1. stop accepting; wait for HTTP requests in flight
	err2 := hub.Shutdown(sctx) // 2. close WebSocket connections, which Shutdown leaves open
	fmt.Fprintln(stdout, "api stopped")
	return errors.Join(err, err2)
}

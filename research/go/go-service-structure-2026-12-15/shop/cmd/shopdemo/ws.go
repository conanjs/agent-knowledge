package main

import (
	"context"
	"database/sql"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
	"example.com/shop/internal/platform/redisbus"
	"example.com/shop/internal/platform/ws"
	"example.com/shop/migrations"
)

// naiveHub is the option the lab rejects: Broadcast writes to every
// connection itself, one after the other, and waits for each write.
type naiveHub struct {
	mu    sync.Mutex
	conns []*websocket.Conn
}

func (h *naiveHub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	c, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	h.mu.Lock()
	h.conns = append(h.conns, c)
	h.mu.Unlock()
	<-c.CloseRead(context.Background()).Done()
}

func (h *naiveHub) Broadcast(msg []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for _, c := range h.conns {
		c.Write(context.Background(), websocket.MessageText, msg)
	}
}

// reader dials url and counts the messages it receives until the connection ends.
type reader struct {
	n      atomic.Int64
	closed chan struct{}
	status websocket.StatusCode
}

func dialReader(ctx context.Context, url string) (*reader, error) {
	c, _, err := websocket.Dial(ctx, url, nil)
	if err != nil {
		return nil, err
	}
	c.SetReadLimit(1 << 20)
	r := &reader{closed: make(chan struct{})}
	go func() {
		defer close(r.closed)
		for {
			if _, _, err := c.Read(context.Background()); err != nil {
				r.status = websocket.CloseStatus(err)
				c.CloseNow()
				return
			}
			r.n.Add(1)
		}
	}()
	return r, nil
}

// within runs fn and reports whether it returned before d.
func within(d time.Duration, fn func()) (time.Duration, bool) {
	done := make(chan struct{})
	start := time.Now()
	go func() { fn(); close(done) }()
	select {
	case <-done:
		return time.Since(start), true
	case <-time.After(d):
		return d, false
	}
}

func waitClients(h *ws.Hub, n int) {
	for i := 0; i < 200 && h.Stats().Clients != n; i++ {
		time.Sleep(10 * time.Millisecond)
	}
}

func runWS(ctx context.Context, db *sql.DB, b *redisbus.Bus) error {
	defer b.Close()
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	inv := inventory.NewService(db)
	pay := payments.Service{Limit: 1000}
	filler := []byte(strings.Repeat("x", 64<<10)) // 64 KiB per message, to fill socket buffers fast
	place := func(ord *orders.Service) func() {
		return func() { ord.PlaceOrder(ctx, orders.PlaceInput{SKU: "pen", Qty: 1, Unit: 150}) }
	}

	fmt.Println("-- A. naive hub (Broadcast writes to each connection and waits): 2 reading clients, 1 that never reads")
	naive := &naiveHub{}
	srvA := httptest.NewServer(http.HandlerFunc(naive.ServeHTTP))
	fastA1, _ := dialReader(ctx, srvA.URL)
	fastA2, _ := dialReader(ctx, srvA.URL)
	stuck, _, err := websocket.Dial(ctx, srvA.URL, nil) // connected, never reads
	if err != nil {
		return err
	}
	time.Sleep(100 * time.Millisecond)
	blockedAt := 0
	for i := 1; i <= 2000; i++ {
		if _, ok := within(time.Second, func() { naive.Broadcast(filler) }); !ok {
			blockedAt = i
			break
		}
	}
	fmt.Printf("Broadcast of 64 KiB messages: number %d did not return within 1s\n", blockedAt)
	ordNaive := orders.NewService(db, inv, inv, pay, orders.WithLive(naive))
	_, ok := within(2*time.Second, place(ordNaive))
	fmt.Printf("PlaceOrder with the naive hub returned within 2s: %t\n", ok)
	fmt.Printf("orders committed meanwhile: %d (the commit is done; the caller still waits for the announcement)\n",
		count(ctx, db, `SELECT count(*) FROM orders`))
	fmt.Printf("reading clients received %d and %d messages so far\n", fastA1.n.Load(), fastA2.n.Load())
	stuck.CloseNow() // unblocks the naive hub
	time.Sleep(200 * time.Millisecond)
	srvA.CloseClientConnections()
	srvA.Close()

	fmt.Println("-- B. bounded hub (buffer of 8 messages per client, a full buffer disconnects that client)")
	hub := ws.NewHub(ws.Config{SendBuffer: 8, WriteTimeout: 5 * time.Second})
	srvB := httptest.NewServer(hub)
	fast1, _ := dialReader(ctx, srvB.URL)
	fast2, _ := dialReader(ctx, srvB.URL)
	stuck, _, err = websocket.Dial(ctx, srvB.URL, nil)
	if err != nil {
		return err
	}
	waitClients(hub, 3)
	var maxBroadcast time.Duration
	droppedAt := 0
	const total = 300
	for i := 1; i <= total; i++ {
		start := time.Now()
		hub.Broadcast(filler)
		if d := time.Since(start); d > maxBroadcast {
			maxBroadcast = d
		}
		if droppedAt == 0 && hub.Stats().DroppedSlow == 1 {
			droppedAt = i
		}
		time.Sleep(2 * time.Millisecond) // let the reading clients drain
	}
	time.Sleep(300 * time.Millisecond)
	st := hub.Stats()
	fmt.Printf("%d broadcasts of 64 KiB: slowest Broadcast call %s\n", total, maxBroadcast.Round(10*time.Microsecond))
	fmt.Printf("reading clients received %d and %d of %d\n", fast1.n.Load(), fast2.n.Load(), total)
	fmt.Printf("the client that never reads was disconnected at broadcast %d; clients left in the hub: %d; clients dropped as too slow: %d\n",
		droppedAt, st.Clients, st.DroppedSlow)
	ordHub := orders.NewService(db, inv, inv, pay, orders.WithLive(hub))
	before1 := fast1.n.Load()
	d, ok := within(2*time.Second, place(ordHub))
	time.Sleep(100 * time.Millisecond)
	fmt.Printf("PlaceOrder with the bounded hub returned within 2s: %t (%s); a reading client got %d new message\n",
		ok, d.Round(time.Millisecond), fast1.n.Load()-before1)
	stuck.CloseNow()

	fmt.Println("-- C. http.Server.Shutdown with 2 open WebSocket connections")
	hub2 := ws.NewHub(ws.Config{SendBuffer: 8, WriteTimeout: 5 * time.Second})
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	srv := &http.Server{Handler: hub2}
	go srv.Serve(ln)
	url := "ws://" + ln.Addr().String()
	c1, _ := dialReader(ctx, url)
	c2, _ := dialReader(ctx, url)
	waitClients(hub2, 2)
	sctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	start := time.Now()
	err = srv.Shutdown(sctx)
	cancel()
	fmt.Printf("srv.Shutdown returned %v after %s\n", err, time.Since(start).Round(10*time.Microsecond))
	fmt.Printf("WebSocket clients still registered in the hub: %d\n", hub2.Stats().Clients)
	hub2.Broadcast([]byte("sent after Shutdown returned"))
	time.Sleep(200 * time.Millisecond)
	fmt.Printf("messages the 2 clients received after Shutdown returned: %d and %d\n", c1.n.Load(), c2.n.Load())
	_, err = net.DialTimeout("tcp", ln.Addr().String(), time.Second)
	fmt.Printf("a new TCP connection to the listener is refused: %t\n", err != nil)
	sctx, cancel = context.WithTimeout(ctx, 3*time.Second)
	start = time.Now()
	err = hub2.Shutdown(sctx)
	cancel()
	<-c1.closed
	<-c2.closed
	fmt.Printf("hub.Shutdown returned %v after %s; close codes seen by the clients: %d and %d\n",
		err, time.Since(start).Round(10*time.Microsecond), c1.status, c2.status)

	fmt.Println("-- D. two replicas, each with its own hub; the client is connected to replica 2, the order is placed on replica 1")
	hubR1 := ws.NewHub(ws.Config{SendBuffer: 8, WriteTimeout: time.Second})
	hubR2 := ws.NewHub(ws.Config{SendBuffer: 8, WriteTimeout: time.Second})
	srvR2 := httptest.NewServer(hubR2)
	defer srvR2.Close()
	client, _ := dialReader(ctx, srvR2.URL)
	waitClients(hubR2, 1)
	ordR1 := orders.NewService(db, inv, inv, pay, orders.WithLive(hubR1))
	ordR1.PlaceOrder(ctx, orders.PlaceInput{SKU: "pen", Qty: 1, Unit: 150})
	time.Sleep(300 * time.Millisecond)
	fmt.Printf("in-process hub only: the client on replica 2 received %d message(s)\n", client.n.Load())
	subCtx, stop := context.WithCancel(ctx)
	defer stop()
	for _, h := range []*ws.Hub{hubR1, hubR2} { // every replica subscribes and feeds its own hub
		ready := make(chan struct{})
		go b.Subscribe(subCtx, "live.orders", ready, h.Broadcast)
		<-ready
	}
	ordR1 = orders.NewService(db, inv, inv, pay, orders.WithLive(redisbus.Fanout{Bus: b, Channel: "live.orders"}))
	ordR1.PlaceOrder(ctx, orders.PlaceInput{SKU: "pen", Qty: 1, Unit: 150})
	time.Sleep(300 * time.Millisecond)
	fmt.Printf("through a Redis Pub/Sub channel: the client on replica 2 received %d message(s)\n", client.n.Load())
	return nil
}

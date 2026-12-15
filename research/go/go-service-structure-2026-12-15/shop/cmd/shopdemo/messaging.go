package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
	"example.com/shop/internal/platform/bus"
	"example.com/shop/internal/platform/outbox"
	"example.com/shop/internal/platform/redisbus"
	"example.com/shop/migrations"
	"example.com/shop/tests/fakeprovider"
)

func count(ctx context.Context, db *sql.DB, query string, args ...any) int {
	var n int
	if err := db.QueryRowContext(ctx, query, args...).Scan(&n); err != nil {
		return -1
	}
	return n
}

// runProvider serves the fake payment provider until the process is killed.
func runProvider(addr string) error {
	p := &fakeprovider.Provider{Limit: 1000}
	fmt.Println("fake provider listening on", addr)
	return http.ListenAndServe(addr, p)
}

// runSeed resets the database (unless args has "keep") and places n one-pen
// orders through PlaceOrder with the outbox, so n event rows wait for a relay.
func runSeed(ctx context.Context, db *sql.DB, args []string) error {
	n := 3
	keep := false
	for _, a := range args[2:] {
		if a == "keep" {
			keep = true
		} else if v, err := strconv.Atoi(a); err == nil {
			n = v
		}
	}
	if !keep {
		if err := migrations.Reset(ctx, db); err != nil {
			return err
		}
		if addr := os.Getenv("REDIS_ADDR"); addr != "" { // start from an empty stream too
			rdb := redis.NewClient(&redis.Options{Addr: addr})
			rdb.Del(ctx, orders.TopicPlaced)
			rdb.Close()
		}
	}
	inv := inventory.NewService(db)
	ord := orders.NewService(db, inv, inv, payments.Service{Limit: 1000}, orders.WithOutbox(outbox.Store{}))
	for range n {
		o, err := ord.PlaceOrder(ctx, orders.PlaceInput{SKU: "pen", Qty: 1, Unit: 150})
		if err != nil {
			return err
		}
		fmt.Printf("seed: placed order %d (1 pen); its event row is in the outbox\n", o.ID)
	}
	return runState(ctx, db)
}

// runState prints what the database holds.
func runState(ctx context.Context, db *sql.DB) error {
	fmt.Printf("state: orders=%d outbox_unsent=%d outbox_sent=%d units_sold(pen)=%d processed_events=%d\n",
		count(ctx, db, `SELECT count(*) FROM orders`),
		count(ctx, db, `SELECT count(*) FROM outbox WHERE sent_at IS NULL`),
		count(ctx, db, `SELECT count(*) FROM outbox WHERE sent_at IS NOT NULL`),
		count(ctx, db, `SELECT coalesce((SELECT units_sold FROM sales WHERE sku = 'pen'), 0)`),
		count(ctx, db, `SELECT count(*) FROM processed_events`))
	if addr := os.Getenv("REDIS_ADDR"); addr != "" {
		rdb := redis.NewClient(&redis.Options{Addr: addr})
		defer rdb.Close()
		n, _ := rdb.XLen(ctx, orders.TopicPlaced).Result()
		fmt.Printf("state: redis stream %s holds %d entries\n", orders.TopicPlaced, n)
	}
	return nil
}

// runDualWrite shows the two ways a dual write goes wrong, then the outbox.
func runDualWrite(ctx context.Context, db *sql.DB, b *redisbus.Bus) error {
	defer b.Close()
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	b.Client().Del(ctx, orders.TopicPlaced)
	inv := inventory.NewService(db)
	pay := payments.Service{Limit: 1000}
	ord := orders.NewService(db, inv, inv, pay)

	fmt.Println("-- A. publish inside the transaction, then the payment is declined")
	o, err := ord.PlaceDualWrite(ctx, orders.PlaceInput{SKU: "pen", Qty: 7, Unit: 150}, b, true)
	fmt.Printf("PlaceDualWrite(pen, 7) err = %v\n", err)
	// A consumer in another process reads the stream.
	cctx, cancel := context.WithTimeout(ctx, time.Second)
	b.Consume(cctx, orders.TopicPlaced, "lab-dualwrite", "c1", func(ctx context.Context, m bus.Message) error {
		var e orders.PlacedEvent
		json.Unmarshal(m.Payload, &e)
		fmt.Printf("consumer received: type=%s order_id=%d sku=%s qty=%d\n", e.Type, e.OrderID, e.SKU, e.Qty)
		fmt.Printf("rows in orders with id %d: %d\n", e.OrderID, count(ctx, db, `SELECT count(*) FROM orders WHERE id = $1`, e.OrderID))
		return nil
	})
	cancel()
	_ = o

	fmt.Println("-- B. commit first, then publish, and the broker cannot be reached")
	down := redisbus.New(redisbus.Config{Addr: "127.0.0.1:1"}) // nothing listens there
	defer down.Close()
	before, _ := b.Client().XLen(ctx, orders.TopicPlaced).Result()
	o, err = ord.PlaceDualWrite(ctx, orders.PlaceInput{SKU: "pen", Qty: 2, Unit: 150}, down, false)
	after, _ := b.Client().XLen(ctx, orders.TopicPlaced).Result()
	fmt.Printf("PlaceDualWrite(pen, 2) returned an error: %t\n", err != nil)
	fmt.Printf("rows in orders with id %d: %d\n", o.ID, count(ctx, db, `SELECT count(*) FROM orders WHERE id = $1`, o.ID))
	fmt.Printf("events added to the stream: %d\n", after-before)

	fmt.Println("-- C. outbox: the event row is written in the order's transaction")
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	ord = orders.NewService(db, inv, inv, pay, orders.WithOutbox(outbox.Store{}))
	_, err = ord.PlaceOrder(ctx, orders.PlaceInput{SKU: "pen", Qty: 7, Unit: 150})
	fmt.Printf("PlaceOrder(pen, 7) err = %v\n", err)
	fmt.Printf("after the declined order: orders=%d outbox=%d\n",
		count(ctx, db, `SELECT count(*) FROM orders`), count(ctx, db, `SELECT count(*) FROM outbox`))
	_, err = ord.PlaceOrder(ctx, orders.PlaceInput{SKU: "pen", Qty: 2, Unit: 150})
	fmt.Printf("PlaceOrder(pen, 2) err = %v\n", err)
	fmt.Printf("after the accepted order: orders=%d outbox=%d\n",
		count(ctx, db, `SELECT count(*) FROM orders`), count(ctx, db, `SELECT count(*) FROM outbox`))
	var payload string
	db.QueryRowContext(ctx, `SELECT payload FROM outbox ORDER BY id LIMIT 1`).Scan(&payload)
	fmt.Printf("outbox payload (event_id differs per run): %s\n", payload)
	return nil
}

// runRedis compares Pub/Sub with Streams when the receiver is away, then
// shows the pending entries of a consumer that stopped before acknowledging.
func runRedis(ctx context.Context, b *redisbus.Bus) error {
	defer b.Close()
	rdb := b.Client()
	rdb.Del(ctx, "lab.stream")

	fmt.Println("-- A. Pub/Sub: 5 messages while the subscriber is connected, 5 while it is away")
	received := 0
	subCtx, stopSub := context.WithCancel(ctx)
	ready, done := make(chan struct{}), make(chan struct{})
	go func() { b.Subscribe(subCtx, "lab.channel", ready, func([]byte) { received++ }); close(done) }()
	<-ready
	var receivers []int64
	for i := 1; i <= 5; i++ {
		n, _ := b.PublishEphemeral(ctx, "lab.channel", []byte(strconv.Itoa(i)))
		receivers = append(receivers, n)
	}
	time.Sleep(200 * time.Millisecond)
	stopSub()
	<-done
	for i := 6; i <= 10; i++ {
		n, _ := b.PublishEphemeral(ctx, "lab.channel", []byte(strconv.Itoa(i)))
		receivers = append(receivers, n)
	}
	subCtx, stopSub = context.WithCancel(ctx)
	ready, done = make(chan struct{}), make(chan struct{})
	go func() { b.Subscribe(subCtx, "lab.channel", ready, func([]byte) { received++ }); close(done) }()
	<-ready
	time.Sleep(300 * time.Millisecond) // the subscriber is back: does anything arrive?
	stopSub()
	<-done
	fmt.Printf("PUBLISH return values (subscribers that received each message): %v\n", receivers)
	fmt.Printf("published 10, received %d, lost %d\n", received, 10-received)

	fmt.Println("-- B. Stream with a consumer group: the same 5 + 5")
	got := 0
	consume := func(d time.Duration, h bus.Handler) {
		cctx, cancel := context.WithTimeout(ctx, d)
		defer cancel()
		if err := b.Consume(cctx, "lab.stream", "lab-group", "c1", h); err != nil {
			fmt.Println("consumer stopped:", err)
		}
	}
	b.Prepare(ctx, "lab.stream", "lab-group")
	for i := 1; i <= 5; i++ {
		b.Publish(ctx, "lab.stream", strconv.Itoa(i), []byte(strconv.Itoa(i)))
	}
	consume(600*time.Millisecond, func(context.Context, bus.Message) error { got++; return nil })
	firstHalf := got
	for i := 6; i <= 10; i++ { // nobody is reading now
		b.Publish(ctx, "lab.stream", strconv.Itoa(i), []byte(strconv.Itoa(i)))
	}
	consume(600*time.Millisecond, func(context.Context, bus.Message) error { got++; return nil })
	fmt.Printf("published 10, received %d while connected and %d after coming back, lost %d\n", firstHalf, got-firstHalf, 10-got)

	fmt.Println("-- C. Stream: 3 more entries; the consumer handles 1, then fails on the 2nd without acknowledging")
	for i := 11; i <= 13; i++ {
		b.Publish(ctx, "lab.stream", strconv.Itoa(i), []byte(strconv.Itoa(i)))
	}
	n := 0
	consume(600*time.Millisecond, func(_ context.Context, m bus.Message) error {
		n++
		if n == 2 {
			return fmt.Errorf("simulated crash while handling payload %s", m.Payload)
		}
		fmt.Printf("handled payload %s (redelivered=%t), acknowledged\n", m.Payload, m.Redelivered)
		return nil
	})
	pending := func(label string) {
		ext, _ := rdb.XPendingExt(ctx, &redis.XPendingExtArgs{Stream: "lab.stream", Group: "lab-group", Start: "-", End: "+", Count: 10}).Result()
		fmt.Printf("%s: XPENDING lists %d entr(ies)", label, len(ext))
		for _, e := range ext {
			fmt.Printf(" [consumer=%s deliveries=%d]", e.Consumer, e.RetryCount)
		}
		fmt.Println()
	}
	pending("after the failure")
	consume(600*time.Millisecond, func(_ context.Context, m bus.Message) error {
		fmt.Printf("handled payload %s (redelivered=%t), acknowledged\n", m.Payload, m.Redelivered)
		return nil
	})
	pending("after the restart")
	return nil
}

// runVersions prints the versions of the database and of Redis.
func runVersions(ctx context.Context, db *sql.DB) error {
	var v string
	if err := db.QueryRowContext(ctx, `SHOW server_version`).Scan(&v); err != nil {
		return err
	}
	fmt.Println("PostgreSQL server_version:", v)
	if addr := os.Getenv("REDIS_ADDR"); addr != "" {
		rdb := redis.NewClient(&redis.Options{Addr: addr})
		defer rdb.Close()
		info, err := rdb.Info(ctx, "server").Result()
		if err != nil {
			return err
		}
		for _, line := range strings.Split(info, "\r\n") {
			if strings.HasPrefix(line, "redis_version:") {
				fmt.Println("Redis", line)
			}
		}
	}
	return nil
}

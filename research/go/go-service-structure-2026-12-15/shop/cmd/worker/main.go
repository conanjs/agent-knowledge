// Command worker is the composition root of the second binary. It shares
// internal/ with cmd/api and runs what has no HTTP request behind it: the
// outbox relay (an outbound adapter), the consumer of "orders.placed" (an
// inbound adapter that calls the inventory facade), and a scheduled job.
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"

	_ "github.com/lib/pq"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/platform/bus"
	"example.com/shop/internal/platform/env"
	"example.com/shop/internal/platform/kafkabus"
	"example.com/shop/internal/platform/outbox"
	"example.com/shop/internal/platform/rabbitbus"
	"example.com/shop/internal/platform/redisbus"
	"example.com/shop/internal/platform/sqldb"
)

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.LookupEnv, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "worker:", err)
		os.Exit(1)
	}
}

// broker is what this binary needs from a broker adapter; the three adapter
// packages satisfy it without naming it.
type broker interface {
	Prepare(ctx context.Context, topic, group string) error
	Publish(ctx context.Context, topic, key string, payload []byte) error
	Consume(ctx context.Context, topic, group, consumer string, h bus.Handler) error
	Close() error
}

// workerConfig is the group this binary itself owns. Variables: WORKER_*.
type workerConfig struct {
	Name          string   // consumer name inside the group
	Roles         []string // any of relay, consumer, jobs
	Group         string   // consumer group
	RelayInterval time.Duration
	JobInterval   time.Duration
	LowStock      int
	// Lab switches; a production worker has none of them.
	LabNaive            bool          // count every delivery, without the event-ID check
	LabKillAfterPublish bool          // relay: kill this process between publish and mark-as-sent
	LabKillBeforeAck    bool          // consumer: kill this process after the commit, before the acknowledgement
	LabExitAfterIdle    time.Duration // stop when nothing happened for this long
}

func loadWorkerConfig(r *env.Reader) workerConfig {
	c := workerConfig{
		Name:                r.String("NAME", "worker-1"),
		Roles:               strings.Split(r.String("ROLES", "relay,consumer,jobs"), ","),
		Group:               r.String("GROUP", "inventory"),
		RelayInterval:       r.Duration("RELAY_INTERVAL", 200*time.Millisecond),
		JobInterval:         r.Duration("JOB_INTERVAL", time.Minute),
		LowStock:            r.Int("LOW_STOCK", 5),
		LabNaive:            r.String("LAB_NAIVE", "") == "1",
		LabKillAfterPublish: r.String("LAB_KILL_AFTER_PUBLISH", "") == "1",
		LabKillBeforeAck:    r.String("LAB_KILL_BEFORE_ACK", "") == "1",
		LabExitAfterIdle:    r.Duration("LAB_EXIT_AFTER_IDLE", 0),
	}
	for _, role := range c.Roles {
		if role != "relay" && role != "consumer" && role != "jobs" {
			r.Errorf("ROLES", "unknown role %q (want relay, consumer, jobs)", role)
		}
	}
	return c
}

// config is the root configuration of this binary. It has no HTTP, WS or
// PAYMENTS group: the worker does not need those variables to start.
type config struct {
	Database sqldb.Config
	Worker   workerConfig
	BusKind  string
	Redis    redisbus.Config
	Kafka    kafkabus.Config
	RabbitMQ rabbitbus.Config
}

func loadConfig(lookup env.Lookup) (config, error) {
	r := env.NewReader(lookup)
	c := config{
		Database: sqldb.LoadConfig(r.Sub("DATABASE_")),
		Worker:   loadWorkerConfig(r.Sub("WORKER_")),
		BusKind:  r.String("BUS_KIND", "redis"),
	}
	switch c.BusKind { // only the chosen broker's group is read and required
	case "redis":
		c.Redis = redisbus.LoadConfig(r.Sub("REDIS_"))
	case "kafka":
		c.Kafka = kafkabus.LoadConfig(r.Sub("KAFKA_"))
	case "rabbitmq":
		c.RabbitMQ = rabbitbus.LoadConfig(r.Sub("RABBITMQ_"))
	default:
		r.Errorf("BUS_KIND", "must be redis, kafka or rabbitmq, got %q", c.BusKind)
	}
	return c, r.Err()
}

func openBroker(c config) (broker, error) {
	switch c.BusKind {
	case "kafka":
		return kafkabus.New(c.Kafka)
	case "rabbitmq":
		return rabbitbus.New(c.RabbitMQ)
	}
	return redisbus.New(c.Redis), nil
}

func killSelf() {
	p, _ := os.FindProcess(os.Getpid())
	p.Kill() // SIGKILL: no deferred function runs, no acknowledgement is sent
	select {}
}

func run(ctx context.Context, lookup env.Lookup, stdout io.Writer) error {
	cfg, err := loadConfig(lookup)
	if err != nil {
		return fmt.Errorf("invalid configuration:\n%w", err)
	}
	w := cfg.Worker
	say := func(format string, args ...any) {
		fmt.Fprintf(stdout, "worker[%s]: %s\n", w.Name, fmt.Sprintf(format, args...))
	}
	db, err := sqldb.Open(cfg.Database)
	if err != nil {
		return err
	}
	defer db.Close()
	b, err := openBroker(cfg)
	if err != nil {
		return err
	}
	defer b.Close()
	if err := b.Prepare(ctx, orders.TopicPlaced, w.Group); err != nil {
		return err
	}
	inv := inventory.NewService(db)
	say("started: bus=%s roles=%v group=%s", cfg.BusKind, w.Roles, w.Group)

	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	var last atomic.Int64 // time of the last relay batch or delivery
	touch := func() { last.Store(time.Now().UnixNano()) }
	touch()
	if w.LabExitAfterIdle > 0 {
		go func() {
			for ctx.Err() == nil {
				time.Sleep(50 * time.Millisecond)
				if time.Since(time.Unix(0, last.Load())) > w.LabExitAfterIdle {
					say("idle for %s, stopping", w.LabExitAfterIdle)
					cancel()
				}
			}
		}()
	}

	var wg sync.WaitGroup
	errs := make(chan error, 3)
	for _, role := range w.Roles {
		switch role {
		case "relay": // outbound: outbox rows -> broker
			relay := &outbox.Relay{DB: db, Pub: b, Batch: 10}
			if w.LabKillAfterPublish {
				relay.AfterPublish = func(eventID string) {
					say("relay: published event %s; LAB: killing this process before the row is marked as sent", eventID)
					killSelf()
				}
			}
			wg.Go(func() {
				relay.Run(ctx, w.RelayInterval, func(sent int, err error) {
					touch()
					if err != nil && ctx.Err() == nil {
						say("relay: error: %v", err)
						return
					}
					say("relay: published %d event(s) and marked them as sent", sent)
				})
			})
		case "consumer": // inbound: broker -> inventory facade
			wg.Go(func() {
				err := b.Consume(ctx, orders.TopicPlaced, w.Group, w.Name, func(ctx context.Context, m bus.Message) error {
					touch()
					applied, err := inv.HandleOrderPlaced(ctx, m.Payload, w.LabNaive)
					if errors.Is(err, inventory.ErrBadEvent) {
						say("consumer: dropping a malformed message (%s)", m.ID)
						return nil // acknowledge: retrying cannot fix it
					}
					if err != nil {
						return err
					}
					say("consumer: delivery %s redelivered=%t applied=%t", m.ID, m.Redelivered, applied)
					if w.LabKillBeforeAck {
						say("consumer: database change committed; LAB: killing this process before the acknowledgement")
						killSelf()
					}
					return nil // the adapter acknowledges now
				})
				if err != nil && ctx.Err() == nil {
					errs <- fmt.Errorf("consumer: %w", err)
					cancel()
				}
			})
		case "jobs": // scheduled work: a ticker that calls a facade
			wg.Go(func() {
				t := time.NewTicker(w.JobInterval)
				defer t.Stop()
				for n := 1; ; n++ {
					select {
					case <-ctx.Done():
						return
					case <-t.C:
						skus, err := inv.LowStock(ctx, w.LowStock)
						if err != nil {
							say("job low-stock run %d: error: %v", n, err)
							continue
						}
						say("job low-stock run %d: below %d units: %v", n, w.LowStock, skus)
					}
				}
			})
		}
	}
	wg.Wait()
	say("stopped")
	select {
	case err := <-errs:
		return err
	default:
		return nil
	}
}

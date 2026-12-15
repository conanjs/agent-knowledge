// Package redisbus is the Redis adapter: Streams with a consumer group for
// events that must not be lost, and Pub/Sub for messages that may be.
package redisbus

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"

	"example.com/shop/internal/platform/bus"
	"example.com/shop/internal/platform/env"
)

// Config is what the adapter needs. Variables: REDIS_ADDR, REDIS_BLOCK.
type Config struct {
	Addr  string
	Block time.Duration // how long one XREADGROUP waits for new entries
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	return Config{Addr: r.Required("ADDR"), Block: r.Duration("BLOCK", 500*time.Millisecond)}
}

// Bus wraps one Redis client.
type Bus struct {
	rdb   *redis.Client
	block time.Duration
}

// New returns a Bus; the client connects on first use.
func New(cfg Config) *Bus {
	return &Bus{rdb: redis.NewClient(&redis.Options{Addr: cfg.Addr}), block: cfg.Block}
}

// Client gives the lab driver the underlying client for XPENDING and XLEN.
func (b *Bus) Client() *redis.Client { return b.rdb }

// Close closes the client.
func (b *Bus) Close() error { return b.rdb.Close() }

// Prepare creates the stream and the consumer group, reading from the start
// of the stream; it is a no-op when the group exists.
func (b *Bus) Prepare(ctx context.Context, topic, group string) error {
	err := b.rdb.XGroupCreateMkStream(ctx, topic, group, "0").Err()
	if err != nil && strings.HasPrefix(err.Error(), "BUSYGROUP") {
		return nil
	}
	return err
}

// Publish appends one entry to the stream named topic (XADD).
func (b *Bus) Publish(ctx context.Context, topic, key string, payload []byte) error {
	return b.rdb.XAdd(ctx, &redis.XAddArgs{Stream: topic, Values: map[string]any{"key": key, "payload": payload}}).Err()
}

// Consume reads the stream as consumer of group. It first takes this
// consumer's own pending entries (delivered earlier, never acknowledged),
// then new ones, and acknowledges an entry (XACK) only after h returns nil.
func (b *Bus) Consume(ctx context.Context, topic, group, consumer string, h bus.Handler) error {
	if err := b.Prepare(ctx, topic, group); err != nil {
		return err
	}
	cursor := "0" // "0": my pending entries; ">": entries never delivered to this group
	for ctx.Err() == nil {
		res, err := b.rdb.XReadGroup(ctx, &redis.XReadGroupArgs{
			Group: group, Consumer: consumer, Streams: []string{topic, cursor}, Count: 10, Block: b.block,
		}).Result()
		if errors.Is(err, redis.Nil) {
			continue
		}
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		n := 0
		for _, s := range res {
			for _, m := range s.Messages {
				n++
				payload, _ := m.Values["payload"].(string)
				if err := h(ctx, bus.Message{ID: m.ID, Payload: []byte(payload), Redelivered: cursor == "0"}); err != nil {
					return err
				}
				if err := b.rdb.XAck(ctx, topic, group, m.ID).Err(); err != nil {
					return err
				}
			}
		}
		if cursor == "0" && n == 0 {
			cursor = ">"
		}
	}
	return nil
}

// PublishEphemeral sends payload to the subscribers connected right now
// (PUBLISH) and returns how many received it. Nothing is stored.
func (b *Bus) PublishEphemeral(ctx context.Context, channel string, payload []byte) (int64, error) {
	return b.rdb.Publish(ctx, channel, payload).Result()
}

// Subscribe calls fn for every message on channel until ctx is done. ready
// is closed once the subscription is confirmed by the server.
func (b *Bus) Subscribe(ctx context.Context, channel string, ready chan<- struct{}, fn func(payload []byte)) error {
	sub := b.rdb.Subscribe(ctx, channel)
	defer sub.Close()
	if _, err := sub.Receive(ctx); err != nil { // the subscribe confirmation
		return err
	}
	if ready != nil {
		close(ready)
	}
	ch := sub.Channel()
	for {
		select {
		case <-ctx.Done():
			return nil
		case m, ok := <-ch:
			if !ok {
				return nil
			}
			fn([]byte(m.Payload))
		}
	}
}

// Fanout publishes live messages on a Pub/Sub channel, so that every replica
// that subscribed can pass them to its own WebSocket clients. Its Broadcast
// method has the shape a business area declares for "tell connected clients".
type Fanout struct {
	Bus     *Bus
	Channel string
}

// Broadcast publishes msg; an error is dropped, as live messages are best effort.
func (f Fanout) Broadcast(msg []byte) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	f.Bus.PublishEphemeral(ctx, f.Channel, msg)
}

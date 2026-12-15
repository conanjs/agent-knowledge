// Package kafkabus is the Apache Kafka adapter. A consumer's progress is the
// offset its group has committed; this adapter commits a record's offset only
// after the handler has returned nil.
package kafkabus

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"

	"example.com/shop/internal/platform/bus"
	"example.com/shop/internal/platform/env"
)

// Config is what the adapter needs. Variables: KAFKA_BROKERS, KAFKA_SESSION_TIMEOUT.
type Config struct {
	Brokers        []string
	SessionTimeout time.Duration // how long the group waits before it gives a dead member's partitions away
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	return Config{
		Brokers:        strings.Split(r.Required("BROKERS"), ","),
		SessionTimeout: r.Duration("SESSION_TIMEOUT", 45*time.Second),
	}
}

// Bus produces with one client and creates one more per Consume call.
type Bus struct {
	cfg  Config
	prod *kgo.Client
}

// New returns a Bus with a producer client.
func New(cfg Config) (*Bus, error) {
	cl, err := kgo.NewClient(kgo.SeedBrokers(cfg.Brokers...), kgo.AllowAutoTopicCreation())
	if err != nil {
		return nil, err
	}
	return &Bus{cfg: cfg, prod: cl}, nil
}

// Close closes the producer.
func (b *Bus) Close() error { b.prod.Close(); return nil }

// Prepare does nothing: the lab broker creates a topic on first produce.
func (b *Bus) Prepare(ctx context.Context, topic, group string) error { return nil }

// Publish produces one record and waits for the broker's acknowledgement.
func (b *Bus) Publish(ctx context.Context, topic, key string, payload []byte) error {
	return b.prod.ProduceSync(ctx, &kgo.Record{Topic: topic, Key: []byte(key), Value: payload}).FirstErr()
}

// Consume joins the consumer group and handles records one at a time.
// Auto-commit is off: the offset of a record is committed after h returns nil.
func (b *Bus) Consume(ctx context.Context, topic, group, consumer string, h bus.Handler) error {
	cl, err := kgo.NewClient(
		kgo.SeedBrokers(b.cfg.Brokers...),
		kgo.ConsumerGroup(group),
		kgo.ConsumeTopics(topic),
		kgo.ClientID(consumer),
		kgo.DisableAutoCommit(),
		kgo.ConsumeResetOffset(kgo.NewOffset().AtStart()), // a new group starts at the oldest record
		kgo.SessionTimeout(b.cfg.SessionTimeout),
		kgo.HeartbeatInterval(b.cfg.SessionTimeout/3),
	)
	if err != nil {
		return err
	}
	defer cl.Close()
	for ctx.Err() == nil {
		fetches := cl.PollFetches(ctx)
		if fetches.IsClientClosed() || ctx.Err() != nil {
			return nil
		}
		if errs := fetches.Errors(); len(errs) > 0 {
			return fmt.Errorf("kafka fetch: %w", errs[0].Err)
		}
		iter := fetches.RecordIter()
		for !iter.Done() {
			rec := iter.Next()
			id := fmt.Sprintf("partition %d offset %d", rec.Partition, rec.Offset)
			if err := h(ctx, bus.Message{ID: id, Payload: rec.Value}); err != nil {
				return err
			}
			if err := cl.CommitRecords(ctx, rec); err != nil {
				return err
			}
		}
	}
	return nil
}

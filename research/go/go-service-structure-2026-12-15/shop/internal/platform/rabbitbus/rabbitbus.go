// Package rabbitbus is the RabbitMQ adapter: one fanout exchange per topic,
// one durable queue per consumer group, publisher confirms, and a manual
// acknowledgement sent only after the handler has returned nil.
package rabbitbus

import (
	"context"
	"errors"

	amqp "github.com/rabbitmq/amqp091-go"

	"example.com/shop/internal/platform/bus"
	"example.com/shop/internal/platform/env"
)

// Config is what the adapter needs. Variable: RABBITMQ_URL (it carries the
// password, so it is a Secret).
type Config struct{ URL env.Secret }

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config { return Config{URL: r.Secret("URL")} }

// Bus holds one connection and one channel in confirm mode for publishing.
type Bus struct {
	conn *amqp.Connection
	pub  *amqp.Channel
}

// New connects and puts the publishing channel in confirm mode.
func New(cfg Config) (*Bus, error) {
	conn, err := amqp.Dial(cfg.URL.Reveal())
	if err != nil {
		return nil, errors.New("rabbitmq: cannot connect") // never echo the URL: it holds the password
	}
	ch, err := conn.Channel()
	if err != nil {
		conn.Close()
		return nil, err
	}
	if err := ch.Confirm(false); err != nil {
		conn.Close()
		return nil, err
	}
	return &Bus{conn: conn, pub: ch}, nil
}

// Close closes the connection and its channels.
func (b *Bus) Close() error { return b.conn.Close() }

func queueName(topic, group string) string { return topic + "." + group }

// Prepare declares the exchange and the group's queue and binds them. A
// message published to an exchange with no bound queue is dropped, so the
// queue must exist before the first publish.
func (b *Bus) Prepare(ctx context.Context, topic, group string) error {
	if err := b.pub.ExchangeDeclare(topic, "fanout", true, false, false, false, nil); err != nil {
		return err
	}
	q := queueName(topic, group)
	if _, err := b.pub.QueueDeclare(q, true, false, false, false, nil); err != nil {
		return err
	}
	return b.pub.QueueBind(q, "", topic, false, nil)
}

// Publish sends one persistent message and waits for the broker's confirm.
func (b *Bus) Publish(ctx context.Context, topic, key string, payload []byte) error {
	if err := b.pub.ExchangeDeclare(topic, "fanout", true, false, false, false, nil); err != nil {
		return err
	}
	conf, err := b.pub.PublishWithDeferredConfirmWithContext(ctx, topic, "", false, false, amqp.Publishing{
		DeliveryMode: amqp.Persistent, ContentType: "application/json", MessageId: key, Body: payload,
	})
	if err != nil {
		return err
	}
	ok, err := conf.WaitContext(ctx)
	if err != nil {
		return err
	}
	if !ok {
		return errors.New("rabbitmq: broker did not confirm the message")
	}
	return nil
}

// Consume reads the group's queue with manual acknowledgements, one
// unacknowledged message at a time.
func (b *Bus) Consume(ctx context.Context, topic, group, consumer string, h bus.Handler) error {
	if err := b.Prepare(ctx, topic, group); err != nil {
		return err
	}
	ch, err := b.conn.Channel()
	if err != nil {
		return err
	}
	defer ch.Close()
	if err := ch.Qos(1, 0, false); err != nil {
		return err
	}
	deliveries, err := ch.ConsumeWithContext(ctx, queueName(topic, group), consumer, false, false, false, false, nil)
	if err != nil {
		return err
	}
	// When ctx is done the client cancels the consumer and then closes
	// deliveries, so ranging over the channel is also the shutdown path.
	for d := range deliveries {
		if ctx.Err() != nil {
			d.Nack(false, true) // shutting down: leave it for the next consumer
			continue
		}
		if err := h(ctx, bus.Message{ID: d.MessageId, Payload: d.Body, Redelivered: d.Redelivered}); err != nil {
			d.Nack(false, true) // put it back in the queue
			return err
		}
		if err := d.Ack(false); err != nil {
			return err
		}
	}
	return nil
}

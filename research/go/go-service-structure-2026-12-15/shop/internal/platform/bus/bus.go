// Package bus holds the two small types that every broker adapter of the
// service shares, so that a composition root can swap one adapter for another.
package bus

import "context"

// Message is one delivery from a broker.
type Message struct {
	ID          string // the broker's own identifier: stream ID, partition/offset, delivery tag
	Payload     []byte
	Redelivered bool // true when the broker says this delivery is a repeat (not every broker can tell)
}

// Handler processes one message. The adapter acknowledges the message to the
// broker only after Handler returns nil.
type Handler func(ctx context.Context, m Message) error

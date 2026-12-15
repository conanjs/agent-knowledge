package orders

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
)

// TopicPlaced names the event stream that orders owns.
const TopicPlaced = "orders.placed"

// PlacedEvent is the event DTO: the wire contract of "orders.placed",
// version 1, for other processes. Like Response it is mapped from Order, and
// consumers in other business areas declare their own struct for the fields
// they read.
type PlacedEvent struct {
	EventID    string `json:"event_id"` // unique per event: consumers use it to drop repeats
	Type       string `json:"type"`
	Version    int    `json:"version"`
	OrderID    int64  `json:"order_id"`
	SKU        string `json:"sku"`
	Qty        int    `json:"qty"`
	TotalCents int64  `json:"total_cents"`
}

// NewPlacedEvent maps the domain type to the event DTO.
func NewPlacedEvent(o Order) PlacedEvent {
	return PlacedEvent{
		EventID: rand.Text(), Type: TopicPlaced, Version: 1,
		OrderID: int64(o.ID), SKU: string(o.SKU), Qty: o.Qty, TotalCents: int64(o.Total),
	}
}

// EventRecorder is what orders needs to hand an event to other processes
// without losing it: a row written in the order's own transaction.
type EventRecorder interface {
	Record(ctx context.Context, tx *sql.Tx, topic, eventID string, payload []byte) error
}

func (s *Service) recordPlaced(ctx context.Context, tx *sql.Tx, o Order) error {
	if s.events == nil {
		return nil
	}
	e := NewPlacedEvent(o)
	payload, err := json.Marshal(e)
	if err != nil {
		return err
	}
	return s.events.Record(ctx, tx, TopicPlaced, e.EventID, payload)
}

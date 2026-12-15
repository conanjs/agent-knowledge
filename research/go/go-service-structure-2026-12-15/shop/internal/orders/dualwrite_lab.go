package orders

import (
	"context"
	"database/sql"
	"encoding/json"

	"example.com/shop/internal/platform/sqldb"
)

// Publisher sends an event straight to a broker. PlaceDualWrite uses it to
// show the option the lab rejects; PlaceOrder uses EventRecorder instead.
type Publisher interface {
	Publish(ctx context.Context, topic, key string, payload []byte) error
}

// PlaceDualWrite writes the order to the database and the event to the
// broker as two separate writes (a dual write). With publishInTx the event
// is published before the transaction ends; otherwise after the commit.
// Neither order is safe: see the lab output.
func (s *Service) PlaceDualWrite(ctx context.Context, in PlaceInput, pub Publisher, publishInTx bool) (Order, error) {
	o := Order{SKU: in.SKU, Qty: in.Qty, Total: total(in.Qty, in.Unit)}
	publish := func() error {
		e := NewPlacedEvent(o)
		payload, err := json.Marshal(e)
		if err != nil {
			return err
		}
		return pub.Publish(ctx, TopicPlaced, e.EventID, payload)
	}
	err := sqldb.InTx(ctx, s.db, func(tx *sql.Tx) error {
		id, err := insert(ctx, tx, in.SKU, in.Qty, o.Total)
		if err != nil {
			return err
		}
		o.ID = id
		if err := s.stock.Take(ctx, tx, in.SKU, in.Qty); err != nil {
			return err
		}
		if publishInTx {
			if err := publish(); err != nil { // write 2, while write 1 is still uncommitted
				return err
			}
		}
		return s.pay.Authorize(ctx, o.Total) // a decline here rolls write 1 back; write 2 stays
	})
	if err != nil {
		return o, err
	}
	if !publishInTx {
		return o, publish() // write 1 is committed; if this fails the event is lost
	}
	return o, nil
}

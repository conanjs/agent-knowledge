// Package outbox stores events in the same database transaction as the
// business change that caused them, and relays them to a broker afterwards.
package outbox

import (
	"context"
	"database/sql"
	"time"
)

// Store writes event rows. It has no state: the transaction comes from the caller.
type Store struct{}

// Record inserts one event row inside the caller's transaction, so the row is
// committed or rolled back together with the caller's other writes.
func (Store) Record(ctx context.Context, tx *sql.Tx, topic, eventID string, payload []byte) error {
	_, err := tx.ExecContext(ctx,
		`INSERT INTO outbox (event_id, topic, payload) VALUES ($1, $2, $3)`, eventID, topic, string(payload))
	return err
}

// Publisher is what the relay needs from a broker adapter.
type Publisher interface {
	Publish(ctx context.Context, topic, key string, payload []byte) error
}

// Relay moves committed rows to the broker: publish first, then mark the row
// as sent. A crash between the two leaves the row unsent, so the next run
// publishes the same event again: delivery is at least once, never zero.
type Relay struct {
	DB           *sql.DB
	Pub          Publisher
	Batch        int
	AfterPublish func(eventID string) // lab hook: called between publish and mark-as-sent
}

// RunOnce relays up to Batch unsent rows and returns how many it sent.
func (r *Relay) RunOnce(ctx context.Context) (int, error) {
	tx, err := r.DB.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	// SKIP LOCKED: a second relay takes other rows instead of waiting for these.
	rows, err := tx.QueryContext(ctx, `
SELECT id, event_id, topic, payload FROM outbox
WHERE sent_at IS NULL ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`, r.Batch)
	if err != nil {
		return 0, err
	}
	type row struct {
		id             int64
		eventID, topic string
		payload        string
	}
	var batch []row
	for rows.Next() {
		var x row
		if err := rows.Scan(&x.id, &x.eventID, &x.topic, &x.payload); err != nil {
			rows.Close()
			return 0, err
		}
		batch = append(batch, x)
	}
	if err := rows.Close(); err != nil {
		return 0, err
	}
	if err := rows.Err(); err != nil {
		return 0, err
	}
	for _, x := range batch {
		if err := r.Pub.Publish(ctx, x.topic, x.eventID, []byte(x.payload)); err != nil {
			return 0, err
		}
		if r.AfterPublish != nil {
			r.AfterPublish(x.eventID)
		}
		if _, err := tx.ExecContext(ctx, `UPDATE outbox SET sent_at = now() WHERE id = $1`, x.id); err != nil {
			return 0, err
		}
	}
	return len(batch), tx.Commit()
}

// Run calls RunOnce every interval until ctx is done.
func (r *Relay) Run(ctx context.Context, interval time.Duration, onBatch func(sent int, err error)) {
	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		n, err := r.RunOnce(ctx)
		if onBatch != nil && (n > 0 || err != nil) {
			onBatch(n, err)
		}
		select {
		case <-ctx.Done():
			return
		case <-t.C:
		}
	}
}

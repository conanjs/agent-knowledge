package inventory

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"

	"example.com/shop/internal/kernel"
	"example.com/shop/internal/platform/sqldb"
)

// consumerName identifies this consumer in the processed_events table.
const consumerName = "inventory.sales"

// RecordSale adds qty to the units sold of sku, once per eventID: the event
// ID and the counter change are written in one transaction, so a repeated
// delivery of the same event changes nothing. It reports whether it applied
// the event.
func (s *Service) RecordSale(ctx context.Context, eventID string, sku kernel.SKU, qty int) (applied bool, err error) {
	err = sqldb.InTx(ctx, s.db, func(tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx,
			`INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
			consumerName, eventID)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return nil // seen before
		}
		applied = true
		return addSale(ctx, tx, sku, qty)
	})
	return applied, err
}

// RecordSaleNaive is RecordSale without the event-ID check: every delivery counts.
func (s *Service) RecordSaleNaive(ctx context.Context, sku kernel.SKU, qty int) error {
	return addSale(ctx, s.db, sku, qty)
}

func addSale(ctx context.Context, q sqldb.DBTX, sku kernel.SKU, qty int) error {
	_, err := q.ExecContext(ctx, `
INSERT INTO sales (sku, units_sold) VALUES ($1, $2)
ON CONFLICT (sku) DO UPDATE SET units_sold = sales.units_sold + EXCLUDED.units_sold`, string(sku), qty)
	return err
}

// UnitsSold reads the counter of one SKU (0 when there is no row).
func (s *Service) UnitsSold(ctx context.Context, sku kernel.SKU) (int, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT units_sold FROM sales WHERE sku = $1`, string(sku)).Scan(&n)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil
	}
	return n, err
}

// LowStock lists the SKUs with fewer than threshold units in stock; the
// worker's scheduled job calls it.
func (s *Service) LowStock(ctx context.Context, threshold int) ([]kernel.SKU, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT sku FROM stock WHERE in_stock < $1 ORDER BY sku`, threshold)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []kernel.SKU
	for rows.Next() {
		var sku kernel.SKU
		if err := rows.Scan(&sku); err != nil {
			return nil, err
		}
		out = append(out, sku)
	}
	return out, rows.Err()
}

// orderPlaced is inventory's own view of the "orders.placed" event: only the
// fields it reads. It does not import the orders package to get the type; the
// JSON is the contract between the two business areas.
type orderPlaced struct {
	EventID string `json:"event_id"`
	SKU     string `json:"sku"`
	Qty     int    `json:"qty"`
}

// ErrBadEvent reports a message that can never be processed.
var ErrBadEvent = errors.New("inventory: malformed orders.placed event")

// HandleOrderPlaced is the inbound adapter for the "orders.placed" event:
// decode the event DTO, check it, call the facade. With naive set it uses
// RecordSaleNaive, for the lab's comparison. It returns nil only when the
// database change is committed, so the caller may then acknowledge the message.
func (s *Service) HandleOrderPlaced(ctx context.Context, payload []byte, naive bool) (applied bool, err error) {
	var e orderPlaced
	if err := json.Unmarshal(payload, &e); err != nil {
		return false, fmt.Errorf("%w: %v", ErrBadEvent, err)
	}
	if e.EventID == "" || e.SKU == "" || e.Qty < 1 {
		return false, ErrBadEvent
	}
	if naive {
		return true, s.RecordSaleNaive(ctx, kernel.SKU(e.SKU), e.Qty)
	}
	return s.RecordSale(ctx, e.EventID, kernel.SKU(e.SKU), e.Qty)
}

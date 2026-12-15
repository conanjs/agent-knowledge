// Package ordersummary is a read model: one read-only SQL join across tables
// that the orders and inventory modules own. It never writes.
package ordersummary

import (
	"context"

	"example.com/shop/internal/kernel"
	"example.com/shop/internal/platform/sqldb"
)

// Row is one line of the summary screen.
type Row struct {
	OrderID kernel.OrderID
	SKU     kernel.SKU
	Name    string
	Qty     int
	InStock int
}

// List returns the summary with one query.
func List(ctx context.Context, q sqldb.DBTX) ([]Row, error) {
	rows, err := q.QueryContext(ctx, `
SELECT o.id, o.sku, p.name, o.qty, s.in_stock
FROM orders o
JOIN products p ON p.sku = o.sku
JOIN stock s    ON s.sku = o.sku
ORDER BY o.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Row
	for rows.Next() {
		var r Row
		if err := rows.Scan(&r.OrderID, &r.SKU, &r.Name, &r.Qty, &r.InStock); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

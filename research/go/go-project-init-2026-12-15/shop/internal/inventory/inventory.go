// Package inventory owns the products and stock tables.
package inventory

import (
	"context"
	"database/sql"
	"errors"

	"example.com/shop/internal/inventory/internal/stockrules"
	"example.com/shop/internal/kernel"
	"example.com/shop/internal/platform/sqldb"
)

// ErrOutOfStock is returned when fewer units are in stock than requested.
var ErrOutOfStock = errors.New("inventory: out of stock")

// Product is what other modules may read about a product.
type Product struct {
	SKU     kernel.SKU
	Name    string
	Price   kernel.Cents
	InStock int
}

// Service is the inventory module's facade.
type Service struct{ db *sql.DB }

// NewService returns the facade.
func NewService(db *sql.DB) *Service { return &Service{db: db} }

// Take removes qty units of sku. It must run inside the caller's
// transaction, so it takes a *sql.Tx: passing a *sql.DB does not compile.
func (s *Service) Take(ctx context.Context, tx *sql.Tx, sku kernel.SKU, qty int) error {
	return take(ctx, tx, sku, qty)
}

// TakeCtx is the same operation in the "transaction in context" style: it
// uses the transaction carried by ctx, or the pool when there is none.
func (s *Service) TakeCtx(ctx context.Context, sku kernel.SKU, qty int) error {
	return take(ctx, sqldb.From(ctx, s.db), sku, qty)
}

func take(ctx context.Context, q sqldb.DBTX, sku kernel.SKU, qty int) error {
	if err := stockrules.Check(qty); err != nil {
		return err
	}
	res, err := q.ExecContext(ctx,
		`UPDATE stock SET in_stock = in_stock - $1 WHERE sku = $2 AND in_stock >= $1`, qty, string(sku))
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrOutOfStock
	}
	return nil
}

// Product reads one product through the facade.
func (s *Service) Product(ctx context.Context, q sqldb.DBTX, sku kernel.SKU) (Product, error) {
	p := Product{SKU: sku}
	err := q.QueryRowContext(ctx,
		`SELECT p.name, p.price_cents, s.in_stock FROM products p JOIN stock s ON s.sku = p.sku WHERE p.sku = $1`,
		string(sku)).Scan(&p.Name, &p.Price, &p.InStock)
	return p, err
}

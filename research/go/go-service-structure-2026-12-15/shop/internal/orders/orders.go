// Package orders owns the orders table. It never imports another business
// area: it declares the small interfaces it needs, and a main package under
// cmd/ wires them.
package orders

import (
	"context"
	"database/sql"

	"example.com/shop/internal/kernel"
	"example.com/shop/internal/platform/sqldb"
)

// Order is the domain type: no JSON tags, no HTTP types.
type Order struct {
	ID           kernel.OrderID
	SKU          kernel.SKU
	Qty          int
	Total        kernel.Cents
	PaymentToken string // internal only; must never reach a client
}

// PlaceInput is the domain input of PlaceOrder: typed values that an inbound
// adapter (HTTP handler, message consumer, job) has already checked.
type PlaceInput struct {
	SKU  kernel.SKU
	Qty  int
	Unit kernel.Cents
}

// StockTaker is what orders needs from inventory (explicit transaction).
type StockTaker interface {
	Take(ctx context.Context, tx *sql.Tx, sku kernel.SKU, qty int) error
}

// StockTakerCtx is what orders needs from inventory (transaction in context).
type StockTakerCtx interface {
	TakeCtx(ctx context.Context, sku kernel.SKU, qty int) error
}

// Authorizer is what orders needs from payments.
type Authorizer interface {
	Authorize(ctx context.Context, amount kernel.Cents) error
}

// Service is the orders facade.
type Service struct {
	db       *sql.DB
	stock    StockTaker
	stockCtx StockTakerCtx
	pay      Authorizer
	events   EventRecorder // nil: no event is recorded
	live     Broadcaster   // nil: nobody is told
}

// Option sets an optional dependency.
type Option func(*Service)

// WithOutbox makes PlaceOrder record an "orders.placed" event in its transaction.
func WithOutbox(r EventRecorder) Option { return func(s *Service) { s.events = r } }

// WithLive makes PlaceOrder tell connected clients after the commit.
func WithLive(b Broadcaster) Option { return func(s *Service) { s.live = b } }

// NewService takes every dependency as an argument.
func NewService(db *sql.DB, stock StockTaker, stockCtx StockTakerCtx, pay Authorizer, opts ...Option) *Service {
	s := &Service{db: db, stock: stock, stockCtx: stockCtx, pay: pay}
	for _, o := range opts {
		o(s)
	}
	return s
}

func total(qty int, unit kernel.Cents) kernel.Cents { return kernel.Cents(qty) * unit }

func insert(ctx context.Context, q sqldb.DBTX, sku kernel.SKU, qty int, sum kernel.Cents) (kernel.OrderID, error) {
	var id kernel.OrderID
	err := q.QueryRowContext(ctx,
		`INSERT INTO orders (sku, qty, total_cents) VALUES ($1, $2, $3) RETURNING id`,
		string(sku), qty, int64(sum)).Scan(&id)
	return id, err
}

// PlaceOrder inserts the order, takes the stock, authorizes the payment and
// records the event in one transaction; the *sql.Tx is passed explicitly to
// every store call. Connected clients are told after the commit.
func (s *Service) PlaceOrder(ctx context.Context, in PlaceInput) (Order, error) {
	o := Order{SKU: in.SKU, Qty: in.Qty, Total: total(in.Qty, in.Unit)}
	err := sqldb.InTx(ctx, s.db, func(tx *sql.Tx) error {
		id, err := insert(ctx, tx, in.SKU, in.Qty, o.Total)
		if err != nil {
			return err
		}
		o.ID = id
		if err := s.stock.Take(ctx, tx, in.SKU, in.Qty); err != nil {
			return err
		}
		if err := s.pay.Authorize(ctx, o.Total); err != nil {
			return err
		}
		return s.recordPlaced(ctx, tx, o)
	})
	if err != nil {
		return o, err
	}
	s.announcePlaced(o)
	return o, nil
}

// Place is PlaceOrder with positional arguments.
func (s *Service) Place(ctx context.Context, sku kernel.SKU, qty int, unit kernel.Cents) (Order, error) {
	return s.PlaceOrder(ctx, PlaceInput{SKU: sku, Qty: qty, Unit: unit})
}

// PlaceCtx is Place in the "transaction in context" style. With slip set, the
// stock call gets the outer ctx instead of txCtx: both are context.Context,
// so it compiles.
func (s *Service) PlaceCtx(ctx context.Context, sku kernel.SKU, qty int, unit kernel.Cents, slip bool) (Order, error) {
	o := Order{SKU: sku, Qty: qty, Total: total(qty, unit)}
	err := sqldb.InTxCtx(ctx, s.db, func(txCtx context.Context) error {
		id, err := insert(txCtx, sqldb.From(txCtx, s.db), sku, qty, o.Total)
		if err != nil {
			return err
		}
		o.ID = id
		stockCtx := txCtx
		if slip {
			stockCtx = ctx // the slip: the outer context carries no transaction
		}
		if err := s.stockCtx.TakeCtx(stockCtx, sku, qty); err != nil {
			return err
		}
		return s.pay.Authorize(txCtx, o.Total)
	})
	return o, err
}

// List returns every order, oldest first.
func (s *Service) List(ctx context.Context, q sqldb.DBTX) ([]Order, error) {
	rows, err := q.QueryContext(ctx, `SELECT id, sku, qty, total_cents FROM orders ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Order
	for rows.Next() {
		var o Order
		if err := rows.Scan(&o.ID, &o.SKU, &o.Qty, &o.Total); err != nil {
			return nil, err
		}
		out = append(out, o)
	}
	return out, rows.Err()
}

// Package integration_test drives several modules together against a real
// database. It lives outside the modules, so it sees only exported APIs.
package integration_test

import (
	"context"
	"database/sql"
	"errors"
	"os"
	"testing"

	_ "github.com/lib/pq"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
	"example.com/shop/migrations"
)

func TestDeclinedOrderLeavesStock(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		t.Skip("DATABASE_URL not set")
	}
	db, err := sql.Open("postgres", dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	ctx := context.Background()
	if err := migrations.Reset(ctx, db); err != nil {
		t.Fatal(err)
	}
	inv := inventory.NewService(db)
	ord := orders.NewService(db, inv, inv, payments.Service{Limit: 1000})
	if _, err := ord.Place(ctx, "pen", 7, 150); !errors.Is(err, payments.ErrDeclined) {
		t.Fatalf("Place = %v, want ErrDeclined", err)
	}
	p, err := inv.Product(ctx, db, "pen")
	if err != nil {
		t.Fatal(err)
	}
	if p.InStock != 10 {
		t.Fatalf("in stock = %d, want 10", p.InStock)
	}
}

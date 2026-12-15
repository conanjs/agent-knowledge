//go:build integration

package inventory_test

import (
	"context"
	"database/sql"
	"errors"
	"os"
	"testing"

	_ "github.com/lib/pq"

	"example.com/shop/internal/inventory"
	"example.com/shop/migrations"
)

func TestTakeOutOfStock(t *testing.T) {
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
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	err = inventory.NewService(db).Take(ctx, tx, "pen", 11)
	if !errors.Is(err, inventory.ErrOutOfStock) {
		t.Fatalf("Take(11) = %v, want ErrOutOfStock", err)
	}
}

package main

import (
	"context"
	"database/sql"

	"example.com/shop/internal/inventory"
)

// passDB hands the pool where a transaction is required.
func passDB(ctx context.Context, db *sql.DB) error {
	return inventory.NewService(db).Take(ctx, db, "pen", 1)
}

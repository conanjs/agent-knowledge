// Package sqldb holds the transaction helpers that the modules share.
package sqldb

import (
	"context"
	"database/sql"
)

// DBTX is the part of *sql.DB and *sql.Tx that a store needs, so one store
// function can run inside or outside a transaction.
type DBTX interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}

// Both handles satisfy DBTX; the build fails if either stops doing so.
var (
	_ DBTX = (*sql.DB)(nil)
	_ DBTX = (*sql.Tx)(nil)
)

// InTx runs fn inside one transaction and passes the *sql.Tx explicitly.
func InTx(ctx context.Context, db *sql.DB, fn func(tx *sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback() // no-op after Commit
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

// txKey is the unexported key type for the context style below.
type txKey struct{}

// InTxCtx runs fn inside one transaction and carries the *sql.Tx in the
// context it passes to fn (the "transaction in context" style).
func InTxCtx(ctx context.Context, db *sql.DB, fn func(txCtx context.Context) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := fn(context.WithValue(ctx, txKey{}, tx)); err != nil {
		return err
	}
	return tx.Commit()
}

// From returns the transaction carried by ctx, or db when there is none.
func From(ctx context.Context, db *sql.DB) DBTX {
	if tx, ok := ctx.Value(txKey{}).(*sql.Tx); ok {
		return tx
	}
	return db
}

// HasTx reports whether ctx carries a transaction.
func HasTx(ctx context.Context) bool {
	_, ok := ctx.Value(txKey{}).(*sql.Tx)
	return ok
}

// Counting wraps a DBTX and counts the statements sent through it.
type Counting struct {
	DBTX
	N int
}

func (c *Counting) ExecContext(ctx context.Context, q string, args ...any) (sql.Result, error) {
	c.N++
	return c.DBTX.ExecContext(ctx, q, args...)
}

func (c *Counting) QueryContext(ctx context.Context, q string, args ...any) (*sql.Rows, error) {
	c.N++
	return c.DBTX.QueryContext(ctx, q, args...)
}

func (c *Counting) QueryRowContext(ctx context.Context, q string, args ...any) *sql.Row {
	c.N++
	return c.DBTX.QueryRowContext(ctx, q, args...)
}

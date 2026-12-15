// Package migrations embeds the schema history: one folder, one linear
// order (file names sort as versions). The package sits in the folder it
// embeds, because a //go:embed pattern may not contain "..".
package migrations

import (
	"context"
	"database/sql"
	"embed"
	"io/fs"
)

//go:embed *.sql
var files embed.FS

// Names lists the embedded migration files in the order Apply runs them.
func Names() ([]string, error) {
	entries, err := fs.ReadDir(files, ".") // sorted by file name
	if err != nil {
		return nil, err
	}
	var names []string
	for _, e := range entries {
		names = append(names, e.Name())
	}
	return names, nil
}

// Apply runs every migration in order.
func Apply(ctx context.Context, db *sql.DB) error {
	names, err := Names()
	if err != nil {
		return err
	}
	for _, n := range names {
		b, err := files.ReadFile(n)
		if err != nil {
			return err
		}
		if _, err := db.ExecContext(ctx, string(b)); err != nil {
			return err
		}
	}
	return nil
}

// Reset drops the lab tables, applies the migrations and loads two products.
func Reset(ctx context.Context, db *sql.DB) error {
	if _, err := db.ExecContext(ctx, `DROP TABLE IF EXISTS processed_events, sales, outbox, orders, stock, products`); err != nil {
		return err
	}
	if err := Apply(ctx, db); err != nil {
		return err
	}
	_, err := db.ExecContext(ctx, `
INSERT INTO products VALUES ('pen', 'Pen', 150), ('book', 'Book', 900);
INSERT INTO stock VALUES ('pen', 10), ('book', 5);`)
	return err
}

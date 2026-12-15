// Command shopdemo is the composition root: it opens the database, builds
// every module and hands each one its dependencies. For the lab it then runs
// the transaction and read-model scenarios and prints what the database holds.
package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"reflect"

	_ "github.com/lib/pq"

	"example.com/shop/internal/inventory"
	"example.com/shop/internal/kernel"
	"example.com/shop/internal/orders"
	"example.com/shop/internal/payments"
	"example.com/shop/internal/platform/sqldb"
	"example.com/shop/internal/queries/ordersummary"
	"example.com/shop/migrations"
)

func main() {
	if err := run(context.Background(), os.Getenv); err != nil {
		fmt.Fprintln(os.Stderr, "shopdemo:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, getenv func(string) string) error {
	db, err := sql.Open("postgres", getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close()

	// Wiring: the only place that knows every module.
	inv := inventory.NewService(db)
	pay := payments.Service{Limit: 1000}
	ord := orders.NewService(db, inv, inv, pay)

	state := func(label string) {
		var n, pen int
		db.QueryRowContext(ctx, `SELECT count(*) FROM orders`).Scan(&n)
		db.QueryRowContext(ctx, `SELECT in_stock FROM stock WHERE sku = 'pen'`).Scan(&pen)
		fmt.Printf("%-44s orders=%d pen_in_stock=%d\n", label, n, pen)
	}

	names, err := migrations.Names()
	if err != nil {
		return err
	}
	fmt.Println("embedded migrations:", names)

	// 1. Explicit *sql.Tx.
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	state("start")
	_, err = ord.Place(ctx, "pen", 2, 150)
	fmt.Println("explicit tx: Place(pen, 2) err =", err)
	state("after accepted order")
	_, err = ord.Place(ctx, "pen", 7, 150)
	fmt.Println("explicit tx: Place(pen, 7) err =", err)
	state("after declined order (explicit tx)")

	// 2. Transaction in context, used correctly.
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	_, err = ord.PlaceCtx(ctx, "pen", 7, 150, false)
	fmt.Println("ctx tx: PlaceCtx(pen, 7) err =", err)
	state("after declined order (ctx tx, correct)")

	// 3. Transaction in context, outer ctx passed by mistake.
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	_, err = ord.PlaceCtx(ctx, "pen", 7, 150, true)
	fmt.Println("ctx tx with slip: PlaceCtx(pen, 7) err =", err)
	state("after declined order (ctx tx, slip)")

	// 4. Which derived contexts still carry the transaction?
	err = sqldb.InTxCtx(ctx, db, func(txCtx context.Context) error {
		fmt.Println("HasTx(txCtx) =", sqldb.HasTx(txCtx))
		fmt.Println("HasTx(context.WithoutCancel(txCtx)) =", sqldb.HasTx(context.WithoutCancel(txCtx)))
		fmt.Println("HasTx(context.Background()) =", sqldb.HasTx(context.Background()))
		return nil
	})
	if err != nil {
		return err
	}

	// 5. Cross-module read: facade calls (1 + N queries) vs read model (1 query).
	if err := migrations.Reset(ctx, db); err != nil {
		return err
	}
	for _, sku := range []kernel.SKU{"pen", "book", "pen", "pen", "book"} {
		if _, err := ord.Place(ctx, sku, 1, 100); err != nil {
			return err
		}
	}
	viaFacades := &sqldb.Counting{DBTX: db}
	list, err := ord.List(ctx, viaFacades)
	if err != nil {
		return err
	}
	var a []ordersummary.Row
	for _, o := range list {
		p, err := inv.Product(ctx, viaFacades, o.SKU)
		if err != nil {
			return err
		}
		a = append(a, ordersummary.Row{OrderID: o.ID, SKU: o.SKU, Name: p.Name, Qty: o.Qty, InStock: p.InStock})
	}
	viaJoin := &sqldb.Counting{DBTX: db}
	b, err := ordersummary.List(ctx, viaJoin)
	if err != nil {
		return err
	}
	fmt.Printf("read via facades: %d rows, %d queries\n", len(a), viaFacades.N)
	fmt.Printf("read via one join: %d rows, %d queries\n", len(b), viaJoin.N)
	fmt.Println("same rows:", reflect.DeepEqual(a, b))
	fmt.Printf("first row: %+v\n", b[0])
	return nil
}

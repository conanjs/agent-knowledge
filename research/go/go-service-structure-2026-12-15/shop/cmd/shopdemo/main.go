// Command shopdemo is the lab driver: a third binary that shares internal/
// with cmd/api and cmd/worker. Each subcommand runs one scenario and prints
// what it observed.
package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"time"

	_ "github.com/lib/pq"

	"example.com/shop/internal/platform/redisbus"
)

func main() {
	cmd := "tx"
	if len(os.Args) > 1 {
		cmd = os.Args[1]
	}
	if err := run(context.Background(), cmd, os.Args, os.Getenv); err != nil {
		fmt.Fprintln(os.Stderr, "shopdemo:", err)
		os.Exit(1)
	}
}

func run(ctx context.Context, cmd string, args []string, getenv func(string) string) error {
	if cmd == "provider" { // needs no database
		return runProvider(getenv("PROVIDER_ADDR"))
	}
	db, err := sql.Open("postgres", getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close()
	newBus := func() *redisbus.Bus {
		return redisbus.New(redisbus.Config{Addr: getenv("REDIS_ADDR"), Block: 200 * time.Millisecond})
	}
	switch cmd {
	case "tx":
		return runTx(ctx, db)
	case "ws":
		return runWS(ctx, db, newBus())
	case "dualwrite":
		return runDualWrite(ctx, db, newBus())
	case "redis":
		return runRedis(ctx, newBus())
	case "seed":
		return runSeed(ctx, db, args)
	case "state":
		return runState(ctx, db)
	case "e2e":
		return runE2E(ctx, db, getenv("API_URL"))
	case "pool":
		return runPool(ctx, db)
	case "versions":
		return runVersions(ctx, db)
	case "clear-sales":
		_, err := db.ExecContext(ctx, `TRUNCATE sales, processed_events`)
		fmt.Println("clear-sales: sales and processed_events emptied")
		return err
	}
	return fmt.Errorf("unknown subcommand %q", cmd)
}

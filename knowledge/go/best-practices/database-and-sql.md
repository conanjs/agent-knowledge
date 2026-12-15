---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.22–1.27 (sql.Null[T]: Go ≥ 1.22; SetConnMaxIdleTime: Go ≥ 1.15; Context methods: Go ≥ 1.8)"]
last-verified: 2026-12-12
last-updated: 2026-12-15
tags: [go, golang, best-practices, database, database-sql, connection-pool, transactions, prepared-statements, sql-null, db-stats]
ranked-sources: true
---

# Go best practices: database/sql operations

## Summary
**TL;DR:** Eight production practices (`GB-D1` to `GB-D8`) for operating `database/sql` safely under real load. The default connection pool allows unlimited open connections (`MaxOpenConns = 0`) while keeping at most 2 idle (`MaxIdleConns = 2`) forever — a combination that causes connection exhaustion under spikes and severe open/close churn under normal concurrency unless tuned with `SetMaxOpenConns`, `SetMaxIdleConns`, `SetConnMaxIdleTime`, and `SetConnMaxLifetime` ✅[^sql-pkg] ✅[^manage-conns].
**Use this when:** configuring a `*sql.DB` pool for a service, writing transaction helpers, deciding whether to use `db.PrepareContext`, diagnosing pool starvation via `db.Stats()`, or scanning nullable columns.
**Not this doc:** `database/sql` API mechanics, driver registration, SQL injection, and the leaked-`Rows` lab → `go/standard-library/database-sql.md`; shutting down the HTTP server before `db.Close()` → `go/best-practices/services-and-operations.md` (`GB-O7`); PostgreSQL-specific lock queues and migrations → `postgresql/`.

## Scope
Covers eight production practices (`GB-D1` to `GB-D8`) verified against the Go `database/sql` package documentation, official Go database guides (`go.dev/doc/database/*`), and Go 1.15/1.22 release notes as of 2026-12-12 (documentation-verified).

How to read the **Applies** column: `always` (use by default), `service` (long-running services with concurrent traffic), `check version` (requires the Go version in front-matter).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Connection pool | A cache of open database connections managed by `*sql.DB` and shared across goroutines | A fleet of delivery vans shared by all dispatchers |
| Connection churn | Repeatedly opening and immediately closing TCP/DB connections because the idle cap is too low | Buying a new van for each rush-hour trip and scrapping it five minutes later |
| Re-preparation | `database/sql` silently issuing `PREPARE` again on another pool connection when a `*sql.Stmt`'s original connection is busy | Re-explaining a regular order to a different cashier each time |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| One `*sql.DB` per database; call `PingContext` to verify reachability | `go/standard-library/database-sql.md` |
| Always use placeholders (`$1`/`?`), never `fmt.Sprintf` for values | `go/standard-library/database-sql.md` |
| Never issue raw `BEGIN`/`COMMIT` SQL or call `db.*` while holding a `Tx` | `go/standard-library/database-sql.md` |
| Close `*sql.DB` only after `http.Server.Shutdown` completes | `go/best-practices/services-and-operations.md` (`GB-O7`) |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-D1` | `*sql.DB` used with default pool settings (`MaxOpenConns = 0`, `MaxIdleConns = 2`) | Set `SetMaxOpenConns` to protect the DB, raise `SetMaxIdleConns` close to or equal to `MaxOpenConns`, and bound idle connections with `SetConnMaxIdleTime` | service | `MaxOpenConns` defaults to unlimited (`0`), `MaxIdleConns` defaults to `2` (capped at `MaxOpenConns`), and `SetConnMaxIdleTime` (Go 1.15+) defaults to forever ✅[^sql-pkg] ✅[^go115] |
| `GB-D2` | Long-lived connections dropped silently by DB `wait_timeout`, proxies, or load balancers | Set `SetConnMaxLifetime` shorter than server/proxy/firewall timeouts so connections recycle cleanly | service | `SetConnMaxLifetime` closes expired connections lazily before reuse; default `0` keeps connections forever ✅[^sql-pkg] ✅[^manage-conns] |
| `GB-D3` | Calling `db.Query`, `db.Exec`, `db.Begin`, or `db.Ping` without a context | Always use `*Context` variants (`QueryContext`, `QueryRowContext`, `ExecContext`, `BeginTx`, `PingContext`) with request deadlines | always | Non-context methods pass `context.Background()`; `*Context` methods cancel in-flight queries and roll back transactions when the context ends ✅[^sql-pkg] ✅[^cancel-ops] |
| `GB-D4` | Transactions without deferred rollback, panic handling, or explicit `sql.TxOptions` | Immediately `defer tx.Rollback()` (ignoring `sql.ErrTxDone`), pass `sql.TxOptions` when isolation or read-only matters, and roll back before re-panicking in `WithTx` wrappers | always | `Rollback` is a no-op returning `sql.ErrTxDone` after `Commit`; `TxOptions` sets `Isolation` and `ReadOnly`; canceling `BeginTx`'s context auto-rolls back ✅[^sql-pkg] ✅[^exec-tx] |
| `GB-D5` | Iterating `rows.Next()` without `defer rows.Close()` or without checking `rows.Err()` | Always `defer rows.Close()` immediately after checking the query error, and check `rows.Err()` after the `for rows.Next()` loop | always | `rows.Next()` returns `false` on both normal EOF and mid-stream errors; `rows.Err()` is the only way to detect iteration errors, and `rows.Close()` is idempotent ✅[^sql-pkg] ✅[^querying] |
| `GB-D6` | Comparing `QueryRowContext(...).Scan(...)` error with `err == sql.ErrNoRows` | Match with `errors.Is(err, sql.ErrNoRows)` and translate to a domain "not found" result at the repository boundary | always | `Row.Scan` returns `sql.ErrNoRows` when no rows match; `errors.Is` still matches after `%w` wrapping ✅[^sql-pkg] ✅[^querying] |
| `GB-D7` | Global `db.PrepareContext` used for infrequent queries or unclosed `*sql.Stmt` | Use direct parameterized `QueryContext`/`ExecContext` for ordinary queries; reserve `tx.PrepareContext` for loops inside one transaction, and always `Close()` every `*sql.Stmt` | service | A `db`-level `*sql.Stmt` transparently re-prepares across pool connections under concurrency; `tx.PrepareContext` stays on the tx connection and closes when the tx finishes ✅[^sql-pkg] ✅[^prep-stmts] |
| `GB-D8` | Pool starvation or leaked `Rows`/`Tx` going unnoticed in production; boilerplate `sql.Null*` types | Export `db.Stats()` metrics and alert on `WaitCount`/`WaitDuration`, `MaxIdleClosed`, and rising `InUse`; use generic `sql.Null[T]` (Go 1.22+) for nullable columns | check version | `DBStats` exposes `InUse`, `Idle`, `WaitCount`, `WaitDuration`, `MaxIdleClosed`, `MaxIdleTimeClosed`, `MaxLifetimeClosed` ✅[^sql-pkg]; `sql.Null[T]` added in Go 1.22 ✅[^go122] |

## Lookup notes

### `GB-D1` and `GB-D2`: Reading the four pool knobs together
The four pool setters interact as a system ✅[^sql-pkg] ✅[^manage-conns]:
- `SetMaxOpenConns(n)` prevents one Go replica from exhausting the database's `max_connections` (divide the DB budget across replicas, leaving headroom for migrations and admin sessions).
- Leaving `SetMaxIdleConns` at its default of `2` while `MaxOpenConns` is e.g. `25` causes up to 23 connections to be closed immediately after every traffic burst and reopened on the next burst (visible as rapid `MaxIdleClosed` growth in `db.Stats()`). Setting `MaxIdleConns` equal to or near `MaxOpenConns` eliminates burst churn, while `SetConnMaxIdleTime` shrinks the idle pool smoothly during quiet periods ✅[^sql-pkg].
- Use `SetConnMaxLifetime` so the application never keeps using one connection too long without reconnecting, for example behind load-balanced database servers ✅[^manage-conns]. Choosing a value below any NAT, load-balancer or database idle/session limit, so connections close between queries rather than fail mid-query, is this catalog's recommendation; the Go docs do not state it.

### `GB-D4`: Panic-safe `WithTx` helper
```go
func withTx(ctx context.Context, db *sql.DB, opts *sql.TxOptions, fn func(*sql.Tx) error) (err error) {
	tx, err := db.BeginTx(ctx, opts)
	if err != nil {
		return err
	}
	defer func() {
		if p := recover(); p != nil {
			_ = tx.Rollback()
			panic(p) // re-throw after rollback
		}
		if err != nil {
			_ = tx.Rollback()
		}
	}()
	if err = fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}
```
Outside a wrapper, `defer tx.Rollback()` right after `BeginTx` also runs during panic unwinding and safely returns `sql.ErrTxDone` after `Commit()` ✅[^sql-pkg] ✅[^exec-tx]. If you log rollback failures, filter out `errors.Is(rbErr, sql.ErrTxDone)` ✅[^sql-pkg].

### `GB-D7`: `PrepareContext` and `tx.StmtContext` context lifetime caveat
The `ctx` passed to `db.PrepareContext` or `tx.StmtContext` governs only the prepare/bind step, **not** later executions — pass the request context again to `stmt.QueryContext` / `stmt.ExecContext` ✅[^sql-pkg]. Calling `tx.StmtContext(ctx, dbStmt)` inside a loop allocates a transaction-scoped `*sql.Stmt` each time; close it or hoist it outside the loop ✅[^sql-pkg] ✅[^prep-stmts].

### `GB-D8`: Diagnostic map for `db.Stats()`
| `DBStats` signal | Likely cause | Action |
|---|---|---|
| `WaitCount` and `WaitDuration` climbing | Concurrency exceeds `MaxOpenConns`, or slow queries/leaks hold connections | Profile slow queries, check for unclosed `Rows`/`Tx`, or tune `MaxOpenConns` ✅[^sql-pkg] |
| `MaxIdleClosed` climbing rapidly under steady traffic | `MaxIdleConns` is much smaller than active concurrency (often left at default `2`) | Raise `SetMaxIdleConns` and use `SetConnMaxIdleTime` to scale down idle conns ✅[^sql-pkg] |
| `InUse` steadily ratcheting toward `MaxOpenConns` under flat QPS | Leaked `*sql.Rows`, `*sql.Tx`, or `*sql.Conn` missing `Close()`/`Rollback()` | Audit every `QueryContext`, `BeginTx`, and `db.Conn` call path |

## Takeaways
- Always configure all four `*sql.DB` pool knobs explicitly (`SetMaxOpenConns`, `SetMaxIdleConns`, `SetConnMaxIdleTime`, `SetConnMaxLifetime`) instead of accepting defaults (`0`, `2`, `0`, `0`). [rule-candidate]
- Use `*Context` methods on every database call, check `rows.Err()` after every `rows.Next()` loop, and match `sql.ErrNoRows` with `errors.Is`. [rule-candidate]
- Prefer direct parameterized queries over long-lived `db.PrepareContext` unless benchmarks prove re-prepare overhead is net-positive; use `tx.PrepareContext` for repeated statements inside one transaction.
- Export `db.Stats()` counters (`InUse`, `WaitCount`, `WaitDuration`, `MaxIdleClosed`) as service metrics from day one. [rule-candidate]

## Verification status
- Verified: 30 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- [Package database/sql](https://pkg.go.dev/database/sql) — Go team, Go 1.27. Rank 1. Backs: `GB-D1`–`GB-D8` and Lookup notes (exact defaults, `DBStats`, `TxOptions`, `ErrTxDone`, `PrepareContext` context scope). [^sql-pkg]
- [Managing connections](https://go.dev/doc/database/manage-connections) — Go team, living. Rank 1. Backs: Summary, `GB-D2`, Lookup notes (pool tuning). [^manage-conns]
- [Canceling in-progress operations](https://go.dev/doc/database/cancel-operations) — Go team, living. Rank 1. Backs: `GB-D3`. [^cancel-ops]
- [Executing transactions](https://go.dev/doc/database/execute-transactions) — Go team, living. Rank 1. Backs: `GB-D4`, Lookup notes. [^exec-tx]
- [Querying for data](https://go.dev/doc/database/querying) — Go team, living. Rank 1. Backs: `GB-D5`, `GB-D6`. [^querying]
- [Using prepared statements](https://go.dev/doc/database/prepared-statements) — Go team, living. Rank 1. Backs: `GB-D7`, Lookup notes. [^prep-stmts]
- [Go 1.15 Release Notes](https://go.dev/doc/go1.15) — Go team, 2020. Rank 1. Backs: `GB-D1` (`SetConnMaxIdleTime`, `MaxIdleTimeClosed`). [^go115]
- [Go 1.22 Release Notes](https://go.dev/doc/go1.22) — Go team, 2024. Rank 1. Backs: `GB-D8` (`sql.Null[T]`). [^go122]

## Related
- `go/standard-library/database-sql.md` — `database/sql` API mechanics, driver registration, and the leaked-`Rows` lab.
- `go/best-practices/services-and-operations.md` — shutdown order (`GB-O7`: drain server before `db.Close()`).
- `go/concurrency/context-and-cancellation.md` — context deadlines and cancellation propagation.
- `go/best-practices/logging-and-observability.md` — exporting bounded service metrics alongside `db.Stats()`.
- `go/packages-modules/service-with-internal-modules.md` — one transaction across two modules: `*sql.Tx` passed explicitly vs carried in `context`.

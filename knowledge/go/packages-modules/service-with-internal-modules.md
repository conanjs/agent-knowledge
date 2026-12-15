---
schema: knowledge-doc/v1
type: concept
topic: go/packages-modules
status: verified
applies-to: ["Go 1.27 (go1.27.4, linux/amd64, golang:1.27.4 image), lab of 2026-12-15", "PostgreSQL 17.12 (postgres:17 image) through github.com/lib/pq v1.12.3, for the transaction, read-model and integration-test runs"]
derived-from: [go/packages-modules/service-structure-deep-dive.md]
last-verified: 2026-12-15
last-updated: 2026-12-16
tags: [go, golang, project-layout, internal, modular-monolith, import-cycle, composition-root, consumer-interface, shared-kernel, dto, read-model, transactions, database-sql, context, migrations, go-embed, testdata, build-tags, integration-tests, coverpkg]
ranked-sources: true
---

# One Go service with many internal modules

## Summary
**TL;DR:** Inside one deployable Go service, make each business module one package under `internal/` whose exported names are its facade, let each module declare the small interfaces it needs, and wire the modules together only in `cmd/<name>/main.go`; the arrows between modules then point one way and the `go` command rejects a cycle. In the lab, a module could not import another module's nested `internal/` package; passing one `*sql.Tx` explicitly kept a declined order atomic, while in the transaction-in-`context` style, whose stores fell back to the pool when the context held no transaction, one call given the outer context took 7 units of stock outside the transaction; a read model answered with 1 query where the facades needed 6 ✅[^lab].
**Use this when:** a service grows several business areas (orders, inventory, payments) that share one database; you meet `import cycle not allowed`; you choose how one transaction spans two modules; or you decide where unit tests, black-box tests, integration tests and test data go.
**Not this doc:** layouts for other kinds of projects and `main` → `run` wiring → `go/packages-modules/project-layout-and-wiring.md`; how imports and `internal/` work in general → `go/packages-modules/packages-and-initialization.md`; architecture styles in any language (vertical slices, bounded contexts, clean architecture) → `software-design/architecture-styles/`, `software-design/ddd/bounded-contexts.md`; transactions inside one function → `go/standard-library/database-sql.md`; test helpers, golden files and test doubles → `go/best-practices/testing.md`, `go/best-practices/testing-design-and-doubles.md`. The edges of the same service: HTTP request DTOs, WebSocket, external APIs and jobs → `go/packages-modules/service-transports-and-integrations.md`; events through a broker → `go/packages-modules/service-messaging-and-outbox.md`; environment variables → `go/packages-modules/service-configuration.md`; why this structure and not another → `go/packages-modules/service-structure-deep-dive.md`.

## Problem
One microservice in a larger system often holds several business areas of its own. Organized as horizontal folders (`handlers/`, `services/`, `models/`), one feature touches every folder and every package imports `models`. Organized as modules that call each other freely, the first two-way call stops the build with `import cycle not allowed`. Then the database questions arrive: one user action writes tables owned by two modules and must be all-or-nothing; one screen needs data from three modules; the JSON (JavaScript Object Notation) response shows a field the domain added for internal use; and integration tests that pass one at a time fail in CI (continuous integration) because two packages reset the same database at once. In this doc a "module" is a business area held in one Go package (orders, inventory, payments); it is not a Go module, which is the whole unit that one `go.mod` file declares.

## Mental model
**Analogy:** a department store in one building. Each department (module) has a stockroom (its unexported code and a nested `internal/`) and one counter (its exported names). No department walks into another's stockroom; when the toy department needs gift wrapping it writes down what it needs ("someone who wraps"), and the store manager (the composition root in `cmd/`) assigns the wrapping desk to it on opening day. The price-tag rack (the shared kernel package) is used by every department, so a change to the tag format reaches every department at once.

**Artifact:** the lab's module `example.com/shop`, and the imports between its packages as `go list` reported them ✅[^lab]:
```text
shop/
├── cmd/shopdemo/main.go             composition root: opens the database, builds and wires every module
├── internal/
│   ├── kernel/                      shared value types: OrderID, SKU (stock-keeping unit), Cents
│   ├── platform/sqldb/              the DBTX interface and the transaction helpers
│   ├── orders/                      facade; StockTaker and Authorizer interfaces; http.go holds the DTO
│   ├── inventory/                   facade
│   │   └── internal/stockrules/     private to the inventory module
│   ├── payments/                    facade
│   └── queries/ordersummary/        read model: one read-only JOIN
├── migrations/                      0001_products_and_stock.sql, 0002_orders.sql, migrations.go
└── tests/integration/               flow tests across modules (package integration_test)

cmd/shopdemo       -> internal/inventory internal/kernel internal/orders internal/payments
                      internal/platform/sqldb internal/queries/ordersummary migrations
internal/orders    -> internal/kernel internal/platform/sqldb
internal/inventory -> internal/inventory/internal/stockrules internal/kernel internal/platform/sqldb
internal/payments  -> internal/kernel
```

## How it works
### 1. One package per module; its exported names are the facade
The layout guide keeps a server's Go packages in `internal/`, which other projects cannot import ✅[^layout]. Inside the service, each business module is one package: its exported identifiers are what other modules may call, and everything else stays private by the language rules (`go/packages-modules/packages-and-initialization.md`). A module that needs private sub-packages nests its own `internal/`: when `orders` imported `internal/inventory/internal/stockrules`, the build failed with `use of internal package example.com/shop/internal/inventory/internal/stockrules not allowed` ✅[^lab]. Which business areas become modules is a design question for any language: `software-design/ddd/bounded-contexts.md`, `software-design/architecture-styles/vertical-slice-architecture.md`.

### 2. Consumer-side interfaces and one composition root
`orders` needs inventory and payments but imports neither package; it declares only the methods it calls:
```go
// internal/orders/orders.go
type StockTaker interface {
	Take(ctx context.Context, tx *sql.Tx, sku kernel.SKU, qty int) error
}

type Authorizer interface {
	Authorize(ctx context.Context, amount kernel.Cents) error
}
```
The Go Code Review Comments place interfaces, generally, in the package that uses values of the interface type and have the implementing package return concrete types ✅[^crc]; Google's Go style decisions say the consumer defines the interface ✅[^google]. `*inventory.Service` and `payments.Service` satisfied these interfaces without naming them, and only the main package imports every module and hands each one its dependencies ✅[^lab]:
```go
// cmd/shopdemo/main.go, inside run()
inv := inventory.NewService(db)
pay := payments.Service{Limit: 1000}
ord := orders.NewService(db, inv, inv, pay)
```
The `main` → `run` shape around these lines: `go/packages-modules/project-layout-and-wiring.md`; the composition root across languages: `software-design/oop/dependency-injection.md`.

### 3. Import cycles, and how to remove one
A package may not import itself, directly or indirectly ✅[^spec]. With `orders` importing `inventory` (to hold its concrete type) and `inventory` importing `orders` (to read `orders.Order`), Go 1.27.4 printed the chain with the file of each import ✅[^lab]:
```console
$ go build ./...
package example.com/shop/cmd/shopdemo
	imports example.com/shop/internal/inventory from main.go
	imports example.com/shop/internal/orders from cycle_inventory.go
	imports example.com/shop/internal/inventory from cycle_orders.go: import cycle not allowed
```
`go vet ./internal/orders` and `go list -e` reported the same cycle ✅[^lab]. Removing either import ends it: the caller declares an interface for what it needs (§2), or the type both sides read moves down into a package both import (§4). Google's Go best practices count breaking a cycle among the reasons to define an interface, and warn that needing one for that is often a sign of badly structured packages ✅[^google-bp]. Grouping by business area does not prevent cycles on its own: two module packages that call each other cycle just as two layers do ✅[^lab].

### 4. The shared kernel stays small, because everything depends on it
`kernel` holds `OrderID`, `SKU` and `Cents` and imports nothing from the module; five of the module's nine other packages depend on it, not counting test files ✅[^lab], so a change to its API (application programming interface: the exported names other packages use) can reach all five. `go test` reuses a cached result only when the run uses the same test binary, and for a test that opens files in the module, only while those files are unchanged ✅[^cmd-go]. In a review re-run with an empty cache, adding a `String` method to `Cents` re-ran the tests of `orders`, `payments` and `tests/integration`, every test package that depends on `kernel`, while `platform/sqldb`, which does not, stayed `(cached)` ✅[^lab]. A cache that already holds results for both versions hides this: the original lab run (section B4), whose build cache was shared with earlier runs of the same script, re-ran only `orders`, whose test reads a freshly copied golden file ✅[^lab]. Keep the package to stable value types with no input/output, so that it rarely changes. In domain-driven design, changes to a shared kernel also require consultation between the teams that share it (`software-design/ddd/bounded-contexts.md`).

### 5. Transport DTOs apart from domain types
`encoding/json` turns each exported struct field into an object member named after the field, unless a `json` tag gives another name, and always omits a field tagged `"-"` ✅[^json]. A DTO (data transfer object: a struct that exists only to define the wire format) in `orders/http.go`, filled by `NewResponse(o Order)`, kept the domain's field names and its `PaymentToken` off the wire ✅[^lab]:

| Marshalled value | Before renaming the domain field `Total` to `TotalCents` | After |
|---|---|---|
| `orders.Order`, the domain type | `{"ID":7,"SKU":"pen","Qty":2,"Total":300,"PaymentToken":"tok_secret"}` | `{"ID":7,"SKU":"pen","Qty":2,"TotalCents":300,"PaymentToken":"tok_secret"}` |
| `orders.Response`, the DTO | `{"id":7,"sku":"pen","qty":2,"total_cents":300}` | the same; its golden-file test still passed |

A DTO exists for each direction. The table above is the response. For the request, `orders.CreateRequest` lists the only fields a client may send; the handler decodes into it with unknown fields rejected, validates it and maps it to the facade's input. Decoded straight into the domain type instead, the body `{"SKU":"pen","Qty":1,"ID":999,"Total":1,"PaymentToken":"forged"}` set the order's ID, total and payment token without an error ✅[^lab2]. Events sent to a broker and the structs of an external provider's API are wire contracts of the same kind, each with its own struct: `go/packages-modules/service-transports-and-integrations.md` and `go/packages-modules/service-messaging-and-outbox.md` show them.

### 6. Reads across modules: a read model
A screen that lists orders with product names and stock needs data that `orders` and `inventory` own. Through the facades, whose `inventory.Product` reads one SKU per call, that took one query for the orders plus one per order; the read-model package `internal/queries/ordersummary` returned the same rows from one `SELECT … JOIN …` over both modules' tables (Worked example) ✅[^lab]. The read model only reads; every write still goes through the owning module. The N+1 query pattern in general: `performance/database-query-performance.md`.

### 7. Transactions across modules: pass the `*sql.Tx`, or carry it in the context
Placing an order inserts into `orders`, takes stock in `inventory`, and must undo both when the payment is declined. Both modules therefore need the same `*sql.Tx`: `*sql.DB` methods called during a transaction run outside it ✅[^db-tx]. Two ways to hand the transaction over:
- **Explicitly.** `*sql.DB` and `*sql.Tx` have identical `ExecContext`, `QueryContext` and `QueryRowContext` signatures ✅[^sql], so a `DBTX` interface with those three methods accepts either one; the lab's assertions `var _ DBTX = (*sql.DB)(nil)` and `var _ DBTX = (*sql.Tx)(nil)` compiled ✅[^lab]. A method that must run inside the caller's transaction takes `*sql.Tx` itself, and passing the pool then fails to compile: `cannot use db (variable of type *sql.DB) as *sql.Tx value in argument to inventory.NewService(db).Take` ✅[^lab].
- **In the context.** A helper stores the `*sql.Tx` with `context.WithValue`, and each store looks it up and falls back to the pool when it is missing. The `context` package says to use context values only for request-scoped data that crosses processes and APIs, not to pass optional parameters to functions ✅[^ctx], and the Go Code Review Comments say to pass application data in a parameter, the receiver or a global, and in a context value only if it truly belongs there ✅[^crc]. A call that receives the outer `ctx` instead of the transaction's compiles, because both are `context.Context`; the store then falls back to the pool, and its write is committed even when the transaction rolls back (Worked example) ✅[^lab].

### 8. Migrations: one folder, embedded from inside it
One database has one schema history, so the service keeps one `migrations/` folder whose file names sort in the order they apply (`0001_products_and_stock.sql`, `0002_orders.sql`). To ship them inside the binary, the folder holds a small package with `//go:embed *.sql`; `go list` showed both files in its `EmbedFiles` ✅[^lab]. A package elsewhere cannot reach up to the folder: `//go:embed ../../../migrations/*.sql` failed with `pattern ../../../migrations/*.sql: invalid pattern syntax` ✅[^lab], because embed patterns are relative to the package's directory and may not contain `.` or `..` elements ✅[^embed]. Running and reviewing migrations: `postgresql/operations-and-migrations.md`.

### 9. Where each kind of test goes
| Test | Place | What the `go` command does with it |
|---|---|---|
| White-box unit test | `orders_test.go` with `package orders`, beside the code | Built into the package's test binary (`TestGoFiles`) ✅[^lab]; `go build` ignores files whose names end in `_test.go`, and `go test` compiles them ✅[^cmd-go] |
| Black-box test | `orders_external_test.go` with `package orders_test`, same folder | Compiled as a separate package (`XTestGoFiles`) that sees only exported names ✅[^cmd-go] ✅[^lab]; when to prefer it: `GB-TD5` |
| Fixtures and golden files | `testdata/` inside the package folder | Ignored by the `go` command: `./...` does not match it ✅[^cmd-go], and `go vet ./...` passed with an unparsable `.go` file there ✅[^lab]; the `-update` pattern: `GB-T3` |
| Integration test behind a build tag | `store_integration_test.go` that starts with `//go:build integration` | Listed in `IgnoredGoFiles`, and compiled only with `-tags integration` ✅[^lab] |
| Flow test across modules | `tests/integration/flow_test.go` with `package integration_test` | A package of test files only, compiled by every `go test ./...`; it may import the `internal/` packages because it lies inside the module root ✅[^lab] |
| A slow test that should not run on every save | any of the above, guarded by `testing.Short()` | `GB-T7` |

## Worked example
`go run ./cmd/shopdemo` against PostgreSQL 17.12 ran every scenario in one process ✅[^lab]. It loaded the schema from the embedded migrations with two products (10 pens at 150 cents); placed an accepted order (2 pens) and a declined one (7 pens, 1,050 cents, above the 1,000-cent payment limit) with the explicit transaction; reset the data and placed the declined order again in the context style, first correctly, then with the outer `ctx` passed to the stock call; asked three contexts whether they carry the transaction; and finally read 5 orders both ways:
```text
embedded migrations: [0001_products_and_stock.sql 0002_orders.sql]
start                                        orders=0 pen_in_stock=10
explicit tx: Place(pen, 2) err = <nil>
after accepted order                         orders=1 pen_in_stock=8
explicit tx: Place(pen, 7) err = payments: declined
after declined order (explicit tx)           orders=1 pen_in_stock=8
ctx tx: PlaceCtx(pen, 7) err = payments: declined
after declined order (ctx tx, correct)       orders=0 pen_in_stock=10
ctx tx with slip: PlaceCtx(pen, 7) err = payments: declined
after declined order (ctx tx, slip)          orders=0 pen_in_stock=3
HasTx(txCtx) = true
HasTx(context.WithoutCancel(txCtx)) = true
HasTx(context.Background()) = false
read via facades: 5 rows, 6 queries
read via one join: 5 rows, 1 queries
same rows: true
first row: {OrderID:1 SKU:pen Name:Pen Qty:1 InStock:7}
```
- **Explicit `*sql.Tx`:** the declined order left `orders=1 pen_in_stock=8`, the state after the accepted one: the insert and the stock update were both rolled back.
- **Context style, used correctly:** the same rollback, from the reset state `orders=0 pen_in_stock=10`.
- **Context style with the slip:** the order was rolled back but the stock fell from 10 to 3; the 7 units were taken on a pool connection outside the transaction and committed at once.
- **Which contexts carry the transaction:** a context derived with `context.WithoutCancel` kept the value; `context.Background()` had none, so a store given it would use the pool.
- **Reads:** 1 + 5 queries through the facades, 1 through the read model, with `reflect.DeepEqual` true on the two results.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `gofmt -l .` over a package whose `testdata/` holds a `.go` file that does not parse | `gofmt` printed the parse error and exited 2, so the `GB-L1` gate failed, while `go vet ./...` passed ✅[^lab] | `gofmt` walks every `.go` file under a directory, `testdata` included ✅[^gofmt]; the `go` command skips `testdata` ✅[^cmd-go]. Give broken fixtures another extension, such as `.go.txt` |
| A compile error in a `//go:build integration` test file | `go test ./...` and `go vet ./...` passed; `go test -tags integration` and `go vet -tags integration` failed ✅[^lab] | Without the tag the file is not part of the build ✅[^lab]; run vet and a test build with the tag in CI, even where no database is available |
| `go test -cover ./tests/integration` | `coverage: [no statements]`; with `-coverpkg=./internal/...` it reported `37.6% of statements in ./internal/...` ✅[^lab] | By default each test measures only the package being tested ✅[^cmd-go] |
| Two test packages that each reset the same database | With `-tags integration` on a 12-CPU machine, 10 of 10 runs failed; in a verbose run `inventory` failed with `pq: relation "products" does not exist (42P01)` while `tests/integration` passed. With `-p 1`, 10 of 10 runs passed ✅[^lab] | `go test` runs the test binaries of several packages in parallel, by default `GOMAXPROCS` of them ✅[^cmd-go]; give each package its own schema or database (`postgresql/testing-database-code.md`), or run them with `-p 1` |
| `inventory` needs one field of `orders.Order` while `orders` already imports `inventory` | `import cycle not allowed` ✅[^lab] | Pass the field's value (`kernel.SKU`) instead of the struct, so `inventory` needs no import of `orders` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Explicit `*sql.Tx` or `DBTX` parameter | The handle shows at every call; a `*sql.Tx` parameter turns "must run in a transaction" into a compile-time check ✅[^lab] | One more parameter in every store signature |
| Transaction carried in `context.Context` | Store signatures stay unchanged | With stores that fall back to the pool, a call with the wrong context compiles and runs outside the transaction ✅[^lab]; the transaction then acts as an optional parameter, the use of context values that the `context` package advises against ✅[^ctx] |
| Integration tests behind a build tag, beside the code | Next to the code they test; skipped by default | Not even compiled by a plain `go test` or `go vet` ✅[^lab] |
| A `tests/` package for flows across modules | Always compiled; exercises exported APIs only ✅[^lab] | Coverage needs `-coverpkg` ✅[^lab]; runs on every `go test ./...` unless it skips itself |
| Read model with one JOIN | 1 query instead of 1 + N ✅[^lab] | Depends on other modules' table layouts; a schema change must update it |
| Shared kernel package | One definition of IDs and money | A change to its API can reach every package that depends on it, five of the nine others in the lab ✅[^lab] |

## Takeaways
- Give each business module one package under `internal/`, and nest an `internal/` inside it for code no other module may use. [rule-candidate]
- Let each module declare the interfaces it consumes; only `cmd/<name>` imports every module and wires them. [rule-candidate]
- Pass `*sql.Tx` (or a `DBTX` interface) explicitly between modules instead of carrying it in `context.Context`. [rule-candidate]
- Map domain types to DTOs at the transport edge, and never marshal a domain struct to clients directly. [rule-candidate]
- In CI, vet and build integration tests with their tag, isolate the database per test package or use `-p 1`, and measure tests outside the code with `-coverpkg`. [rule-candidate]

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- `research/go/go-project-init-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64): module `shop/` with the scenarios of `out/run-service.txt` (offline, `--network none`: imports, cycle, nested `internal/`, `*sql.Tx` parameter, shared kernel, DTO rename, `//go:embed`, test placement, `gofmt` over `testdata`), `out/rerun-b4.txt` (review re-run of the shared-kernel test-cache check, offline, empty cache, then a second copy in the same container) and `out/run-tx.txt` (PostgreSQL 17.12 in the `postgres:17` image on an internal Docker network, `github.com/lib/pq` v1.12.3 from `proxy.golang.org`: the transaction styles, read model, integration tests with and without `-p 1`, `-coverpkg`). [^lab]
- `research/go/go-service-structure-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64) that grows the same module: `out/run-edges.txt`, E1 (the create-order handler, its request DTO, and the same body decoded into the domain type). [^lab2]
- `knowledge/go/packages-modules/service-structure-deep-dive.md` — the decision notebook: the options considered for each section of this doc and what each cost.
- [Organizing a Go module](https://go.dev/doc/modules/layout) — Go team, living. Rank 1. Backs: server packages in `internal/`, which other projects cannot import. [^layout]
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, living. Rank 1. Backs: §Import declarations (no package imports itself directly or indirectly). [^spec]
- [Command go](https://pkg.go.dev/cmd/go) — Go team, Go 1.27. Rank 1. Backs: §Package lists and patterns (`testdata` not matched by `./...`, `_test` packages compiled separately), §Test packages (cache match needs the same test binary and unchanged opened files), §Testing flags (`-coverpkg` default), §Compile packages and dependencies (`-p` default). [^cmd-go]
- [Command gofmt](https://pkg.go.dev/cmd/gofmt) — Go team, Go 1.27. Rank 1. Backs: a directory argument means every `.go` file under it. [^gofmt]
- [Package encoding/json](https://pkg.go.dev/encoding/json) — Go team, Go 1.27. Rank 1. Backs: field names as keys, `json` tags, `"-"`. [^json]
- [Package database/sql](https://pkg.go.dev/database/sql) — Go team, Go 1.27. Rank 1. Backs: the `ExecContext`, `QueryContext` and `QueryRowContext` signatures of `DB` and `Tx`. [^sql]
- [Executing transactions](https://go.dev/doc/database/execute-transactions) — Go team, living. Rank 1. Backs: `DB` methods called during a transaction run outside it. [^db-tx]
- [Package context](https://pkg.go.dev/context) — Go team, Go 1.27. Rank 1. Backs: context values only for request-scoped data, not optional parameters. [^ctx]
- [Package embed](https://pkg.go.dev/embed) — Go team, Go 1.27. Rank 1. Backs: patterns relative to the package directory, no `.` or `..` elements. [^embed]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: §Interfaces (consumer-side interfaces, concrete return types), §Contexts (application data in a parameter, the receiver or a global before a context value). [^crc]
- [Go Style Decisions](https://google.github.io/styleguide/go/decisions) — Google, living. Rank 4. Backs: §Interfaces (the consumer defines the interface). [^google]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living. Rank 4. Backs: §Interfaces, "Avoid unnecessary interfaces" (breaking a dependency cycle as a reason for an interface, and the caution that it often signals badly structured packages). [^google-bp]

## Related
- `go/packages-modules/service-structure-deep-dive.md` — why this structure: every option considered, and one order followed through every folder.
- `go/packages-modules/service-transports-and-integrations.md` — HTTP request and response DTOs, WebSocket, external APIs, jobs and a second binary.
- `go/packages-modules/service-messaging-and-outbox.md` — events out through an outbox and in through Redis, Kafka or RabbitMQ.
- `go/packages-modules/service-configuration.md` — one `Config` struct per module, loaded once in `main`.
- `go/packages-modules/starting-a-new-project.md` — the first commit of the repository this service grows in.
- `go/packages-modules/project-layout-and-wiring.md` — official layouts and `main` → `run` wiring.
- `go/standard-library/database-sql.md` and `go/best-practices/database-and-sql.md` — `database/sql` mechanics and practices.
- `go/concurrency/context-and-cancellation.md` — what `context` is for.
- `software-design/architecture-styles/modular-monolith.md` — the same rules without Go, beside their Rust form.
- `software-design/architecture-styles/` and `software-design/ddd/` — the same structure without Go.
- `postgresql/testing-database-code.md` — isolating tests that share a database.

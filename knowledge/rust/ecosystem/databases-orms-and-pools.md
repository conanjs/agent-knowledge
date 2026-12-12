---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "Lab versions (built and run, Windows 11 x64, 2026-12-12): rusqlite 0.34.0 (bundled, libsqlite3-sys 0.32.0), deadpool 0.12.3", "Docs only, latest on docs.rs on 2026-12-12: sqlx 0.9.1, diesel 2.4.1, diesel-async 0.10.1, sea-orm 2.0.4, bb8 0.9.1; rusqlite 0.44.0 and deadpool 0.13.1 are newer than the lab versions"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, databases, sqlx, diesel, diesel-async, sea-orm, rusqlite, sqlite, wal, deadpool, bb8, connection-pool, orm]
ranked-sources: true
---

# Rust databases, ORMs and connection pools

## Summary
**TL;DR:** Rust database access divides into three distinct paradigms plus one embedded-SQLite workhorse: `sqlx` runs async raw SQL checked at compile time against a database or offline `.sqlx/` cache ✅[^sqlx]; `diesel` checks a Rust query DSL at compile time against a generated `schema.rs` file (sync core, async via `diesel-async`) ✅[^diesel] ✅[^diesel-async]; `sea-orm` is an async entity ORM that builds SQL with `sea-query` and uses `sqlx` as its driver layer, for dynamic queries and relations ✅[^sea-orm]; and `rusqlite` wraps C `libsqlite3` synchronously for fast local or embedded storage ✅[^rusqlite]. When a driver does not ship its own async pool (like `diesel-async`, Redis or custom clients), `deadpool` or `bb8` supplies bounded connection pooling, wait timeouts and health recycling ✅[^deadpool] ✅[^bb8].
**Versions:** only `rusqlite 0.34.0` and `deadpool 0.12.3` were built and run (lab of 2026-12-12); every other crate here is described from its docs as published on 2026-12-12 (`sqlx 0.9.1`, `diesel 2.4.1`, `diesel-async 0.10.1`, `sea-orm 2.0.4`, `bb8 0.9.1`), and the current `rusqlite` (0.44.0) and `deadpool` (0.13.1) are newer than the lab's.
**Use this when:** you choose a SQL library or ORM for a Rust service or CLI, decide between `sqlx`, `diesel`, `sea-orm` and `rusqlite`, configure SQLite for concurrent access, or add `deadpool` / `bb8` pooling.
**Not this doc:** hands-on `sqlx::PgPool` timeouts, cancellation and `.sqlx` offline builds with axum → `rust/async/building-an-async-http-service.md`; PostgreSQL locking, indexing and query tuning → `postgresql/`.

## Problem
Teams new to Rust databases pick the wrong layer for their workload: they use an ORM when they mostly write complex analytical SQL, call synchronous `rusqlite` or `diesel` directly inside a Tokio async handler and stall worker threads, leave SQLite in default rollback-journal mode and hit `SQLITE_BUSY` under concurrent readers/writers, or forget to bound pool acquisition timeouts so a stalled database cascades into unbounded request queuing.

## Mental model
**Analogy:** `sqlx` is a direct kitchen pass where you hand written SQL tickets to the chef and a compile-time inspector verifies every ticket against the menu (`DATABASE_URL` or `.sqlx/`). `diesel` is a modular Lego ordering board (`schema.rs`) where invalid combinations physically cannot snap together at compile time. `sea-orm` is a full restaurant waiter translating domain objects (`ActiveModel`, `Entity`) into SQL behind the scenes. `rusqlite` is a pantry right inside your own apartment — zero network hop, synchronous, and fastest when you do not block a shared async hall.

**Artifact:** comparing how the same lookup (`find active users`) is expressed across the three SQL families ✅[^sqlx] ✅[^diesel] ✅[^sea-orm]:
```rust
// 1. sqlx: raw SQL checked against DB or .sqlx/ offline metadata
let rows = sqlx::query_as!(User, "SELECT id, email FROM users WHERE active = $1", true)
    .fetch_all(&pool)
    .await?;

// 2. diesel: compile-time typed query DSL backed by generated schema.rs
use crate::schema::users::dsl::*;
let rows = users.filter(active.eq(true)).select(User::as_select()).load(&mut conn)?;

// 3. sea-orm: async Entity/Model builder over sqlx + sea-query
let rows = user::Entity::find()
    .filter(user::Column::Active.eq(true))
    .all(&db)
    .await?;
```

## How it works

### 1. `sqlx`: async raw SQL with compile-time verification
- Async drivers for PostgreSQL, MySQL and SQLite with a built-in `sqlx::Pool` ✅[^sqlx]. The PostgreSQL and MySQL/MariaDB drivers are pure Rust; the SQLite driver calls the C SQLite3 API through `libsqlite3-sys` ✅[^sqlx-readme].
- `query!` and `query_as!` check SQL syntax, parameter types and nullability at compile time against a live database (`DATABASE_URL`) or committed `.sqlx/` metadata produced by `cargo sqlx prepare` ✅[^sqlx]; in `sqlx 0.9` offline mode is always on, so the macros use `.sqlx/` whenever `DATABASE_URL` is not set ✅[^sqlx-readme]. Full production wiring (`acquire_timeout`, `statement_timeout`, cancellation and `.sqlx` offline builds) is demonstrated in `rust/async/building-an-async-http-service.md`.

### 2. `diesel` and `diesel-async`: schema-driven compile-time DSL
- `diesel print-schema` (or migrations via `diesel_cli`) generates `schema.rs` containing `table! { ... }` definitions ✅[^diesel]; every query expression is type-checked against those in-code column types during `cargo build`, so compilation needs no database connection ✅[^diesel].
- Core `diesel` is synchronous (paired with `r2d2` for thread pools) ✅[^diesel]. For Tokio or async services, `diesel-async` provides `AsyncConnection` implementations and `RunQueryDsl` over `bb8` or `deadpool` pools while keeping the same `schema.rs` and query DSL ✅[^diesel-async].

### 3. `sea-orm`: async dynamic ORM over `sqlx`
- Builds statements with `sea-query` (re-exported as `sea_orm::sea_query`) and runs them through `sqlx` (the optional `sqlx-dep` dependency) ✅[^sea-orm].
- Represents tables as `Entity`, rows as `Model`, mutations as `ActiveModel` (tracking `Set`/`Unchanged`/`NotSet` columns), and foreign-key relationships via `Relation` traits ✅[^sea-orm].
- Suited to CRUD-heavy services with dynamic filters, pagination and runtime-composed queries where Diesel's static trait bounds become verbose, at the cost of checking SQL structure at runtime/tests rather than compile time (a design judgment, not a claim from the `sea-orm` docs).

### 4. `rusqlite`: synchronous embedded SQLite
- Ergonomic FFI wrapper over C `libsqlite3`; enabling the `bundled` feature compiles SQLite from source into the binary so deployments do not depend on a system `libsqlite3` ✅[^rusqlite].
- For concurrent reads alongside a writer, configure `PRAGMA journal_mode = WAL;` on connection setup: in WAL mode readers do not block the writer and the writer does not block readers, though there is still only one writer at a time ✅[^sqlite-wal]. `rusqlite` already gives each new connection a 5000 ms busy timeout (documented as subject to change); set `Connection::busy_timeout` explicitly to pin the value ✅[^rusqlite-conn].
- Because `rusqlite` performs synchronous disk I/O and locks, async applications must offload calls via `tokio::task::spawn_blocking` (or a dedicated actor thread) rather than running them on Tokio worker threads.

### 5. Async connection pools: `deadpool` vs `bb8` vs built-in pools
- **`sqlx::Pool`** already handles connection limits (`max_connections`), `acquire_timeout`, `idle_timeout` / `max_lifetime` and health checks (`test_before_acquire`) for `sqlx` and `sea-orm`, so adding a second pool is redundant ✅[^sqlx-pool].
- **`deadpool`** needs a runtime feature (`rt_tokio_1`, …) only for timeouts, though it still depends on `tokio::sync::Semaphore`, and has backend crates (`deadpool-postgres`, `deadpool-diesel`, `deadpool-redis`) ✅[^deadpool].
- **`bb8`** is a Tokio-based pool originally based on `r2d2`, with a `ManageConnection` trait for each backend (`diesel-async` ships one behind its `bb8` feature ✅[^diesel-async]), supporting `max_size`, `min_idle`, `connection_timeout` (default 30 s) and `test_on_check_out` ✅[^bb8].

## Worked example
Selecting a stack and pool configuration for three concrete workloads:

| Workload | Recommended stack | Key configuration to set from day one |
|---|---|---|
| High-throughput PostgreSQL API with custom SQL reports | `sqlx` (built-in `PgPool`) | `max_connections`, `acquire_timeout`, Postgres `statement_timeout`, committed `.sqlx/` cache ✅[^sqlx] |
| Large schema with strict compile-time column/join safety on Tokio | `diesel` + `diesel-async` + `deadpool` (or `bb8`) | Generated `schema.rs` in CI check, bounded pool `max_size` and wait timeout ✅[^diesel] ✅[^diesel-async] |
| Local CLI / desktop app storing structured state in one file | `rusqlite` (`features = ["bundled"]`) | `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `busy_timeout`; `spawn_blocking` if called from Tokio ✅[^rusqlite] |

Observed lab runs in `src/bin/extra_ecosystem.rs` (`rusqlite 0.34.0`, `deadpool 0.12.3`, Rust 1.100.0, Windows 11 x64):
- **`rusqlite` (`bundled`):** compiled `libsqlite3-sys 0.32.0` into the binary with no system SQLite installed, switched the database to `journal_mode=wal`, enabled `foreign_keys = ON` and a 5 s `busy_timeout`, inserted a row and queried back `"widget"` ✅[^lab].
- **`deadpool` (`max_size = 2`):** checking out two connections brought `in_use=2`; a third `pool.get()` timed out after 30 ms (`third_wait_timed_out=true`); dropping both handles immediately restored `available_after_drop=2` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Calling sync `diesel` or `rusqlite` directly inside a Tokio `async fn` | Stalls the runtime worker thread and spikes tail latency across unrelated tasks | Blocking C/file/socket calls never yield to the async executor; use `diesel-async` or `spawn_blocking` ✅[^diesel-async] ✅[^rusqlite] |
| `sqlx::query!` in Docker/CI with no database running | Macro fails at compile time unless the `.sqlx/` metadata from `cargo sqlx prepare` is committed at the workspace root | Without `DATABASE_URL`, the macros read `.sqlx/` (offline mode is always on in `sqlx 0.9`) ✅[^sqlx] ✅[^sqlx-readme] |
| `diesel` complex dynamic filters (`if let Some(x)`) | Verbose `.into_boxed()` calls and dense trait-bound compiler errors | Diesel encodes the entire SQL AST in Rust's type system unless boxed ✅[^diesel] |
| SQLite without WAL mode under concurrent readers/writers | With `rusqlite`'s default 5000 ms busy timeout, a blocked connection waits up to 5 s and then gets `SQLITE_BUSY` ("database is locked"); with no busy handler (`busy_handler(None)`) it gets `SQLITE_BUSY` immediately ✅[^rusqlite-conn] | Rollback journaling lets a writer block readers; WAL lets readers and the single writer proceed concurrently ✅[^sqlite-wal] |
| Omitting `bundled` in `rusqlite` on minimal Linux or Windows images | Build or link failure when no system SQLite library is found, or an older system SQLite | Without `bundled`, `rusqlite` looks for a SQLite library already on the system (pkg-config, or vcpkg on MSVC) ✅[^rusqlite] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `sqlx` | Full SQL expressiveness, compile-time checked queries, async-native, built-in pool ✅[^sqlx] | Requires DB or `.sqlx/` cache at build time; manual struct/query composition for dynamic filters |
| `diesel` (+ `diesel-async`) | Strongest compile-time schema/type checking with no live DB needed during compilation ✅[^diesel] | Steep DSL learning curve; opaque trait-bound errors on complex queries; `diesel-async` is a separate crate ✅[^diesel-async] |
| `sea-orm` | Familiar ActiveRecord/entity relations, easy dynamic filtering, built-in migrations ✅[^sea-orm] | No compile-time SQL verification; extra abstraction layer over `sqlx` |
| `rusqlite` | Zero network overhead, single-file deployment with `bundled`, full SQLite C API access ✅[^rusqlite] | Synchronous only; single-writer concurrency model (SQLite) |
| `deadpool` vs `bb8` | Clean async pooling for non-`sqlx` drivers (`diesel-async`, Redis, custom) ✅[^deadpool] ✅[^bb8] | Extra pool configuration and health-check lifecycle to tune |

## Takeaways
- Choose `sqlx` when you want raw SQL verified at build time, `diesel` (+ `diesel-async`) for compile-time schema DSL safety, `sea-orm` for async ActiveRecord/dynamic CRUD, and `rusqlite` (`bundled`) for embedded SQLite ✅[^sqlx] ✅[^diesel] ✅[^sea-orm] ✅[^rusqlite].
- Never call synchronous `diesel` or `rusqlite` directly on Tokio worker threads — use `diesel-async` or `tokio::task::spawn_blocking` ✅[^diesel-async] ✅[^rusqlite]. [rule-candidate]
- Always enable `WAL` mode, `foreign_keys = ON` and an explicit `busy_timeout` on shared SQLite databases, and bound pool `acquire_timeout` / `connection_timeout` on networked databases ✅[^sqlite-wal] ✅[^rusqlite-conn] ✅[^bb8]. [rule-candidate]

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/extra_ecosystem.rs` and `out/extra_ecosystem.txt`, run on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `rusqlite 0.34.0` (`bundled`) and `deadpool 0.12.3`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- [sqlx](https://docs.rs/sqlx/) — docs.rs (0.9.1 on 2026-12-12), living. Rank 1. Backs: Summary, Artifact, How it works §1, Worked example, Edge cases, Trade-offs, Takeaways. [^sqlx]
- [sqlx README](https://github.com/launchbadge/sqlx) — sqlx project, living. Rank 1. Backs: How it works §1 (pure-Rust PostgreSQL/MySQL drivers, SQLite via `libsqlite3-sys`, offline mode always on), Edge cases. [^sqlx-readme]
- [Struct `sqlx::pool::PoolOptions`](https://docs.rs/sqlx/latest/sqlx/pool/struct.PoolOptions.html) — docs.rs (0.9.1), living. Rank 1. Backs: How it works §5 (`max_connections`, `acquire_timeout`, `idle_timeout`, `max_lifetime`, `test_before_acquire`). [^sqlx-pool]
- [diesel](https://docs.rs/diesel/) — docs.rs (2.4.1 on 2026-12-12), living. Rank 1. Backs: Summary, Artifact, How it works §2, Worked example, Edge cases, Trade-offs, Takeaways. [^diesel]
- [diesel-async](https://docs.rs/diesel-async/) — docs.rs (0.10.1 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §2, §5, Worked example, Edge cases, Trade-offs, Takeaways. [^diesel-async]
- [sea-orm](https://docs.rs/sea-orm/) — docs.rs (2.0.4 on 2026-12-12), living. Rank 1. Backs: Summary, Artifact, How it works §3, Trade-offs, Takeaways. [^sea-orm]
- [rusqlite](https://docs.rs/rusqlite/) — docs.rs (0.44.0 on 2026-12-12; the lab built 0.34.0), living. Rank 1. Backs: Summary, How it works §4, Worked example, Edge cases, Trade-offs, Takeaways. [^rusqlite]
- [Struct `rusqlite::Connection`](https://docs.rs/rusqlite/latest/rusqlite/struct.Connection.html) — docs.rs (0.44.0), living. Rank 1. Backs: How it works §4, Edge cases, Takeaways (default 5000 ms busy timeout; `SQLITE_BUSY` immediately with no busy handler). [^rusqlite-conn]
- [Write-Ahead Logging](https://www.sqlite.org/wal.html) — SQLite project, living. Rank 1. Backs: How it works §4, Edge cases, Takeaways (readers and the single writer do not block each other). [^sqlite-wal]
- [deadpool](https://docs.rs/deadpool/) — docs.rs (0.13.1 on 2026-12-12; the lab built 0.12.3), living. Rank 1. Backs: Summary, How it works §5, Trade-offs. [^deadpool]
- [bb8](https://docs.rs/bb8/) — docs.rs (0.9.1 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §5, Trade-offs, Takeaways. [^bb8]

## Related
- `rust/async/building-an-async-http-service.md` — full lab-verified `sqlx::PgPool` + `axum` service with timeouts and `.sqlx/` offline builds.
- [crate-landscape-reference.md](crate-landscape-reference.md) — broader Rust crate selection table.
- `concurrency/blocking-in-async-runtimes.md` — why blocking drivers stall async executors.
- `postgresql/` — PostgreSQL indexing, locking and query performance.

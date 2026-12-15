---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1, edition 2024, resolver 3, dev profile; Windows 11 x64 native lab of 2026-12-15 (Intel Core i7-10750H, 12 logical CPUs)", "sqlx 0.9.1 with SQLite (sqlite-bundled), tokio 1.54.2, serde 1.0.230, serde_json 1.0.157", "Compile times: one generated service of 7 modules, each domain 60 macro-generated structs; other code bases will differ", "Request DTOs (section 5) and the read model (section 9): a second lab of 2026-12-15 on the same machine, axum 0.8.9 and sqlx 0.9.1 on PostgreSQL 17.12 in a container, one run"]
last-verified: 2026-12-15
last-updated: 2026-12-16
tags: [rust, project-structure, modular-monolith, workspace, crate-per-domain, module-per-domain, visibility, pub-crate, dependency-cycles, dev-dependency-cycle, orphan-rule, e0117, composition-root, consumer-owned-trait, shared-kernel, dto, request-dto, serde, sqlx, transaction, executor, migrations, sqlx-test, test-layout, incremental-compilation, read-model, n-plus-one]
derived-from: [rust/project-structure/service-structure-deep-dive.md]
ranked-sources: true
---

# Structuring one Rust service with many internal modules

## Summary
**TL;DR:** A service that ships as one binary but holds several domains (orders, inventory, payments …) can keep each domain as a **module of one library crate** or as **its own crate in a virtual workspace**. Rust and Cargo enforce different boundaries in each. In one crate, a `pub(crate)` item of one domain is visible to every other, two modules may refer to each other, and any module may implement any trait of the crate for any type of the crate. Across crates, the same `pub(crate)` call fails with E0603, a cycle of normal dependencies between packages stops Cargo with "cyclic package dependency" (exit 101), and the binary crate cannot implement one domain's trait for another domain's type (E0117) without a local adapter type ✅[^lab]. On a generated 7-module service (dev profile, 3 rounds on one Windows laptop), the workspace built from clean in 23.2–23.9 s against 43.4–54.1 s for one crate, and rebuilt after a one-line edit in 3.9–5.7 s against 7.1–11.1 s; an edit in the shared kernel crate recompiled all 8 crates ✅[^lab]. Whatever the shape, writes that span modules share one sqlx transaction owned by the orchestrating function, and one database keeps one migrations folder: sqlx refused a second module's folder with "migration 1 was previously applied but is missing in the resolved migrations" ✅[^lab].
**Use this when:** one service grows a second or third domain; you choose between modules and crates for them; module A starts calling module B's internals; a use case must write two modules' tables atomically; you decide where tests, migrations and JSON types live.
**Not this doc:** how each of these choices was reached, option by option, with one request followed through the folders → [service-structure-deep-dive.md](service-structure-deep-dive.md); WebSocket, calls to other companies' APIs, jobs and a second program → [service-transports-and-integrations.md](service-transports-and-integrations.md); events, brokers and the outbox → [service-messaging-and-outbox.md](service-messaging-and-outbox.md); environment variables → [service-configuration.md](service-configuration.md); creating the repository, the workspace manifest and the CI gates → [start-a-new-rust-project.md](start-a-new-rust-project.md); module files, paths and the privacy rules themselves → [packages-crates-and-modules.md](packages-crates-and-modules.md); language-neutral architecture (ports and adapters, the dependency rule, vertical slices, bounded contexts) → `software-design/architecture-styles/` and `software-design/ddd/bounded-contexts.md`; choosing a SQL library and pool → `rust/ecosystem/databases-orms-and-pools.md`; an axum service with a `PgPool` → `rust/async/building-an-async-http-service.md`.

## Problem
A service starts with one domain and a flat `src/`. A year later it has six, and the symptoms are familiar: `orders` calls a helper deep inside `inventory`, so `inventory` cannot change it; `inventory` imports `orders` back, and nobody notices because it compiles; every domain type carries `#[derive(Serialize)]`, so renaming a field changes the public JSON; a checkout writes stock and then fails to write the order, leaving stock reduced; each module keeps its own migrations, and the second one refuses to run; and 20 integration-test files make `cargo test` link 21 executables. Splitting into crates fixes some of this and costs elsewhere, and the costs are rarely measured.

One word is used in two ways here. In the title and in phrases such as "module A calls module B", a *module* is a business area of the service (a *domain*: orders, inventory, payments). The Rust keyword `mod` declares something narrower: a named part of one crate. A domain can be built as a `mod` of a shared crate or as a crate of its own, and that choice is the subject of this document.

## Mental model
**Analogy:** modules of one crate are rooms on one office floor. Doors between rooms are open; a "staff only" sign (`pub(crate)`) keeps out visitors from the street, not colleagues from the next room, and two rooms can each hold the other's key. Crates are separate buildings: a road (a dependency) must be declared before anyone drives over, roads may not form a loop, each building shows visitors only its lobby (`pub`), and the reception desk at the gate (the binary crate, the *composition root*: the one place that builds the parts and connects them) cannot rewire another building's rooms, only hire its own go-between.

**Artifact:** the same generated service in both shapes, as the lab built them ✅[^lab]:
```text
shapes/mono/                         shapes/ws/  (virtual workspace)
├── Cargo.toml   package shop-mono   ├── Cargo.toml   [workspace] members = ["crates/*"]
└── src/                             └── crates/
    ├── main.rs  thin: grand_total()     ├── kernel/      Id, Money, sum_by (shared kernel)
    ├── lib.rs   pub mod kernel; …       ├── catalog/     -> kernel
    ├── kernel.rs                        ├── inventory/   -> kernel
    ├── catalog.rs                       ├── payments/    -> kernel
    ├── inventory.rs                     ├── orders/      -> kernel, inventory, payments
    ├── payments.rs                      ├── shipping/    -> kernel, orders
    ├── orders.rs                        ├── billing/     -> kernel, payments
    ├── shipping.rs                      └── app/         binary: -> every domain
    └── billing.rs
```

## How it works
**4 actors:**
- **rustc** — its job: check privacy, trait coherence and types inside one crate at a time, via the crate's module tree and its dependencies' metadata.
- **Cargo** — its job: turn packages into a dependency graph and decide which crates to recompile, via the manifests and file fingerprints.
- **The composition root** — its job: build each module's dependencies and hand them over, via the `main` of the binary crate.
- **The database** — its job: apply all writes of a transaction or none, via the transaction sqlx opens on one connection.

### 1. Boundaries each shape enforces
| Situation | Module per domain (one crate) | Crate per domain (workspace) |
|---|---|---|
| `orders` calls `inventory`'s `pub(crate) fn audit_log()` | Compiles ✅[^lab] | `error[E0603]: function audit_log is private`, exit 101 ✅[^lab] |
| `inventory` uses `orders::Order` while `orders` uses `inventory` | Compiles: modules may form a cycle ✅[^lab] | `error: cyclic package dependency: package inventory … depends on itself`, exit 101 ✅[^lab] |
| A helper crate in `[dev-dependencies]` that depends back on the crate under test | — | Allowed ✅[^resolver-cycles]; its integration test passed, but a unit test that took an `orders::OrderId` from the helper failed with E0308 and "there are multiple different versions of crate `orders` in the dependency graph" ✅[^lab], the two-copies effect the Cargo Book warns about ✅[^resolver-cycles] |
| `impl orders::StockReserver for inventory::Inventory` written in the binary | Compiles anywhere in the crate ✅[^lab] | `error[E0117]: only traits defined in the current crate can be implemented for types defined outside of the crate` ✅[^lab]: a foreign trait needs a local type in the `impl` ✅[^e0117] |
| Which code sees `serde` | One dependency list for the whole crate | Per crate: `cargo tree -e normal -i serde` listed only `app` ✅[^lab] |
| What one edit recompiles | The whole crate (incrementally in the `dev` profile) ✅[^lab] | The edited crate and every crate that depends on it ✅[^lab] |

So in one crate the boundaries between domains are conventions that review has to enforce; in a workspace, Cargo and rustc enforce the visibility and the direction of dependencies. The rules behind the first two rows are in [packages-crates-and-modules.md](packages-crates-and-modules.md).

### 2. Wiring: the consumer owns the trait, the binary connects
`orders` declares what it needs in its own words (`trait StockReserver { fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String>; }`) and depends on neither `inventory` nor serde; `inventory` knows nothing of orders; only the binary names both ✅[^lab]. Because of the orphan rule (`rust/traits-and-generics/generics-and-traits.md`, How it works item 9), the binary supplies a local adapter type (a *newtype*: a one-field struct around a foreign type, like an adapter plug between two sockets) ✅[^e0117] ✅[^lab]:
```rust
// crates/app/src/main.rs: the composition root
struct InventoryAdapter(inventory::Inventory);

impl orders::StockReserver for InventoryAdapter {
    fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String> {
        self.0.take(sku, quantity).map(|_left| ()).map_err(|e| e.to_string())
    }
}
```
With stock 3, the first order of 2 printed `placed: {"id":1,"sku":"A-1","qty":2}` and the second `refused: Stock("only 1 of A-1 left, 2 wanted")` ✅[^lab]. The other way out of E0117 is for `inventory` to depend on `orders` and implement the trait itself, which points the dependency the other way ✅[^e0117]. Why the policy side should own the abstraction, and how much wiring the root should do, are language-neutral: `software-design/design-principles/dependency-inversion.md` and `software-design/oop/dependency-injection.md` (W1 to W3).

### 3. Rebuild cost, measured
Dev profile, `cargo build` wall time over 3 rounds on the code of the Artifact; clean builds ran after `cargo clean`, the other rows right after a complete build ✅[^lab]:

| Change | One crate | Workspace | Crates the workspace recompiled |
|---|---|---|---|
| Clean build | 43.4–54.1 s | 23.2–23.9 s | all 8 |
| Body of a function in `inventory` | 7.1–7.7 s | 5.1–5.7 s | `inventory`, `orders`, `shipping`, `app` |
| Body of a function in `catalog` (only `app` depends on it) | 7.1–7.5 s | 3.9–5.2 s | `catalog`, `app` |
| Body of a function in the shared `kernel` | 7.5–8.9 s | 5.5–5.7 s | all 8 |
| Signature of an unused `pub fn` in `inventory` | 9.0–11.1 s | 4.6–5.5 s | `inventory`, `orders`, `shipping`, `app` |

- The clean build gained most. The workspace is 8 compiler invocations, and Cargo runs as many jobs at once as there are logical CPUs by default ✅[^jobs]; `catalog`, `inventory` and `payments` need only `kernel`, so they can build side by side, while the single crate is one invocation. The lab measured the times, not the overlap ✅[^lab].
- Cargo recompiled every dependent of an edited crate even for a body-only edit, yet the kernel edit that recompiled all 8 crates took 5.5–5.7 s against 23.2–23.9 s from clean ✅[^lab]; the `dev` profile builds incrementally ([cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) profile table).
- Conditions: one machine (12 logical CPUs) and 3 rounds per row; each domain is 60 structs with methods generated by one `macro_rules!` call, and the code has no external dependencies. Hand-written code, another machine or another profile can give other ratios. Where compile time goes in general: `rust/performance/compiler-pipeline-and-compile-times.md`.

### 4. The shared kernel
A *shared kernel* is a small crate (or module) of value types every domain uses, such as `Id` and `Money`; in DDD terms, a model several teams share and change only together (`software-design/ddd/bounded-contexts.md`). Two measured costs: every crate depends on it, so one edit there recompiled all 8 crates ✅[^lab]; and anything placed in it becomes reachable from every domain, which is how a kernel grows into a dumping ground. Keep it to types that change rarely, with no I/O and no framework dependency.

### 5. Transport types at the edge
Domain types carry no serde attributes; the binary (or a transport module) defines the JSON contract and converts. In the lab, `orders::Order` has a field `quantity`, while the binary's `OrderDto` serializes it as `qty`; the test `wire_format_is_stable` pins `{"id":7,"sku":"B-2","qty":4}`, so renaming the domain field cannot change the JSON without failing it, and in that lab neither domain crate compiles serde: the two crates have no dependencies at all ✅[^lab]. This is the rule for a service's own internals. A library whose public types are data structures is different: the Rust API Guidelines ask such types to implement `Serialize` and `Deserialize`, behind an optional feature named `serde` if the crate does not need serde otherwise ✅[^c-serde]. How serde maps types: `rust/ecosystem/serde-data-model.md`; which data may cross a boundary: `software-design/architecture-styles/clean-architecture.md`.

A DTO (data transfer object: a struct that only mirrors a wire format) exists for each direction. The *response* DTO above derives `Serialize`. A *request* DTO derives `Deserialize`, mirrors the JSON a client sends, and is converted with `TryFrom` into the domain's own input type, whose constructor checks that the values make sense. In a second lab on axum 0.8.9, a body with a field the request DTO does not declare was answered 422 with `#[serde(deny_unknown_fields)]` and accepted with 201 without it, and a quantity of 0 passed the DTO and was refused with 422 by the domain constructor ✅[^lab2]. The handler, the table of which layer rejects what, and the DTOs of other edges (WebSocket messages, events, another company's API): [service-transports-and-integrations.md](service-transports-and-integrations.md). In this second lab the domain crates depend on sqlx, which uses serde itself, so serde is in their dependency graph and is compiled with them; they still cannot name it, because it is not in their manifests: a serde derive added to such a crate failed with E0433 ✅[^lab2]. So the first lab's result (serde not compiled for the domain crates) holds only while those crates have no dependency that brings serde in. What keeps the wire format out of the domain in both labs is the manifest, not the absence of serde from the build.

### 6. One transaction across two modules (sqlx)
Each module owns its tables and SQL, and its functions take a connection, not a pool, so the caller decides whether they run inside a transaction:
```rust
// inventory.rs and orders.rs (lab, sqlx 0.9.1, SQLite)
pub async fn reserve(conn: &mut SqliteConnection, sku: &str, qty: i64) -> Result<(), sqlx::Error> { … }
pub async fn insert(conn: &mut SqliteConnection, id: i64, sku: &str, qty: i64) -> Result<(), sqlx::Error> { … }

// checkout.rs: the orchestrator owns the transaction
pub async fn place_order(pool: &SqlitePool, id: i64, sku: &str, qty: i64) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;
    inventory::reserve(&mut tx, sku, qty).await?;   // &mut Transaction coerces to &mut SqliteConnection
    orders::insert(&mut *tx, id, sku, qty).await?;  // the explicit form
    tx.commit().await                                // an early `?` drops `tx`, which rolls back
}
```
- A `Transaction` is an in-progress transaction or savepoint; dropping it without `commit` or `rollback` rolls it back, and it dereferences to the database's connection type ✅[^tx].
- `Executor` is implemented for `&Pool` and `&mut Connection`; the impls for `Transaction` and `PoolConnection` were removed, and the documented fix is `&mut *transaction` ✅[^executor].
- A generic `E: Executor` parameter is moved by its first query: a function that used it twice failed with `error[E0382]: use of moved value: exec` ✅[^lab]. Take `&mut SqliteConnection` (or `PgConnection`) in functions that run several statements, and keep `impl Executor` for one-statement helpers, which then accept both `&pool` and `&mut *tx` ✅[^lab] ✅[^executor].
- Successive queries through an `Executor` such as `&pool` may run on different connections, while a `Connection` runs them on the same one ✅[^executor]; a transaction dereferences to a connection ✅[^tx].

### 7. Migrations: one folder per database
`sqlx::migrate!()` embeds `./migrations`, relative to the directory that holds `Cargo.toml`, at compile time ✅[^migrate], and `Migrator::run` also checks the migrations already applied against the folder ✅[^migrator]. In the lab ✅[^lab]:
- One folder: the first run applied `[1, 2]`, the second did nothing and succeeded.
- A folder per module on one database: module A's folder applied 1 and 2; module B's folder then failed with "migration 1 was previously applied but is missing in the resolved migrations" (`VersionMissing(1)`); with `set_ignore_missing(true)` it applied 3, after which module A's own run failed with `VersionMissing(3)`.
- An applied migration edited afterwards: "migration 1 was previously applied but has been modified" (`VersionMismatch(1)`).

So: one `migrations/` folder per database, in the package that runs them (usually the binary, or the crate holding `MIGRATOR`), with each module's tables marked by a comment or file name, and new changes only as new files. Adding a file does not rebuild the crate by itself: without a build script, `cargo build -v` reported `Fresh` and the binary still embedded 2 migrations; with `build.rs` printing `cargo::rerun-if-changed=migrations` it rebuilt and embedded 3 ✅[^lab], the fix the `migrate!` docs give ✅[^migrate].

### 8. Where tests go
| Test | Place | Sees | Evidence |
|---|---|---|---|
| Unit (white-box) | `#[cfg(test)] mod tests` at the end of `orders.rs`, or in `orders/tests.rs` declared with `#[cfg(test)] mod tests;` | Private items of that module and its parents | Convention ✅[^book-tests]; mechanics in [testing.md](testing.md) |
| Integration of one domain crate | `crates/orders/tests/` | Only that crate's `pub` API | Each file there is its own crate ✅[^book-tests] |
| Many integration tests | `tests/it/main.rs` plus one module per group | The same | 2 test executables instead of 21 for 20 files, 1.0–1.1 s instead of 2.6–2.9 s to rebuild after a library edit: [testing.md](testing.md) Edge cases |
| Shared test helpers | `tests/common/mod.rs`, or a module of `tests/it/` | — | Files in subfolders of `tests/` are not compiled as separate crates ✅[^book-tests], except a `main.rs` that makes the folder a test target (row above); a helper crate in `[dev-dependencies]` works for integration tests, not for unit tests that exchange the crate's own types (section 1) ✅[^lab] |
| Database | `#[sqlx::test]` with the package's `migrations/` and `fixtures(…)` next to the test file | A new database per test | Below |
| The binary end to end | `tests/` of the binary's package, through `CARGO_BIN_EXE_<name>` | The process | ✅[^targets]; worked through in [build-a-command-line-tool.md](build-a-command-line-tool.md) |
| Fixtures and data files | A folder without `main.rs`, such as `tests/it/fixtures/`, read through `env!("CARGO_MANIFEST_DIR")` or relative to the package root, the tests' working directory | — | Test targets are `tests/*.rs` and `tests/<name>/main.rs` ✅[^layout]; other files in subfolders of `tests/` are not compiled as crates ✅[^book-tests]; working directory in [testing.md](testing.md) |

`#[sqlx::test]` creates a new test database for every annotated function, applies the `migrations` folder next to `Cargo.toml`, loads fixtures from `./fixtures/<name>.sql`, and for SQLite needs no `DATABASE_URL` (files under `target/sqlx/test-dbs/`); databases of passing tests are deleted, those of failing tests kept ✅[^sqlx-test]. In the lab, `fixtures("items")` in `tests/it/checkout_tests.rs` loaded `tests/it/fixtures/items.sql`, so `./fixtures` is relative to the test file; four tests passed in 0.08 s, three of them inserting order id 1; and only empty folders stayed under `target/sqlx/test-dbs/` ✅[^lab]. It is a database per test, not a rolled-back transaction per test ✅[^sqlx-test].

### 9. Reading across domains: the read model
A screen that lists orders with the product name and the stock left needs data that two domains own. A *read model* is a query written for one such screen: it only reads, and it may join tables of several domains. The second lab compared two ways of getting 5 orders over 3 items from PostgreSQL 17.12 through sqlx, counting statements with the `pg_stat_statements` extension, which records for each statement how many times it was executed ✅[^pgss].

| Way | Statements | What ran |
|---|---|---|
| Through the domains' public functions: `orders::list_recent`, then `inventory::find_item` once per order | 1 + 5 = 6 | One `SELECT … FROM orders … LIMIT $1` and five `SELECT … FROM items WHERE sku = $1` |
| One function `order_summaries` in a read-model crate `queries` | 1 | `SELECT o.id, o.sku, i.name, o.quantity, i.stock FROM orders o JOIN items i ON i.sku = o.sku ORDER BY o.id DESC LIMIT $1` |

Both returned the same 5 rows ✅[^lab2]. The first way grows by one statement per row listed; the second stays at one. `queries` is a crate of its own that depends only on sqlx, takes a `&mut PgConnection` like the functions of section 6, and is called by the HTTP handler in the binary crate; it never writes, so every change to an order or an item still goes through the owning domain ✅[^lab2]. The cost is that it names both domains' tables and columns, so a migration in either domain can break it: keep such queries in that one crate, where a search finds them. The same comparison in Go, also 1 query against 6: `go/packages-modules/service-with-internal-modules.md` section 6. The N+1 query pattern in general: `performance/database-query-performance.md`.

## Worked example
The lab's checkout, run once against a fresh SQLite file with `items(sku, stock CHECK (stock >= 0))` and `orders(id PRIMARY KEY, sku, quantity)`, starting from `stock(A-1)=5, orders=0` ✅[^lab]:

| Step | Call | Result | State after |
|---|---|---|---|
| 1 | `place_order(id 1, qty 2)`, in a transaction | `Ok(())` | stock 3, orders 1 |
| 2 | The same order id again, in a transaction | `UNIQUE constraint failed: orders.id` | stock 3, orders 1: the reservation was rolled back with the failed insert |
| 3 | The same call through `place_order_without_tx` | The same error | stock 1, orders 1: the reservation stayed, for an order that does not exist |
| 4 | `qty 9`, more than in stock, in a transaction | `RowNotFound` from `reserve` (no row matched `stock >= 9`) | stock 1, orders 1 |

Step 3 is the bug the transaction prevents: two modules each did their job correctly, and the data ended up wrong because their writes were not atomic.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `pub(crate)` used as the "internal to inventory" marker in one crate | `orders` can still call it ✅[^lab] | `pub(crate)` opens an item to the whole crate ([packages-crates-and-modules.md](packages-crates-and-modules.md)); keep it private or `pub(super)`, or move the domain to its own crate |
| Unit test exchanging a type with a dev-dependency that depends back on the crate | E0308 between `OrderId` and `orders::OrderId` ✅[^lab] | Two copies of the library are linked into the unit-test binary ✅[^resolver-cycles]; move that test to `tests/` |
| `pub(crate) fn` used only by the crate's own unit test | `warning: function audit_log is never used` in normal builds ✅[^lab] | The non-test build has no caller; mark it `#[cfg(test)]` or move it into `mod tests` |
| Function generic over `E: Executor` runs two queries | E0382, use of moved value ✅[^lab] | The executor is consumed by the first query; take `&mut SqliteConnection` |
| New file in `migrations/` and no `build.rs` | Build reports `Fresh`; the old migration list is embedded ✅[^lab] | `migrate!` reads the folder at compile time ✅[^migrate] |
| Two migrator folders on one database | `VersionMissing` on the second run ✅[^lab] | Each run validates the versions already applied ✅[^migrator] |
| `#[should_panic]` on a `#[sqlx::test]` | Its database is kept, as for a failed test ✅[^sqlx-test] | sqlx always treats a panic as a failure ✅[^sqlx-test] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Module per domain in one crate | One manifest; no adapter types, since any module can implement a trait of the crate for a type of the crate ✅[^lab]; refactoring across domains in one edit | Boundaries are only conventions: `pub(crate)` and cycles compile ✅[^lab]; one compiler invocation, 43.4–54.1 s clean and 7.1–11.1 s per edit in the lab ✅[^lab] |
| Crate per domain in a workspace | Cargo and rustc enforce visibility and acyclic dependencies ✅[^lab]; per-crate dependency lists keep serde out of domain code ✅[^lab]; faster clean builds (23.2–23.9 s) and rebuilds (3.9–5.7 s) on the lab machine ✅[^lab] | A manifest per crate; adapter newtypes in the composition root ✅[^lab]; an edit in a widely used crate recompiles all its dependents ✅[^lab] |
| Hybrid: one domain crate with modules, plus separate crates only for the binary, the shared kernel or generated code | Keeps the binary thin and testable; isolates slow or generated code | Domain boundaries inside the crate stay conventions |

## Takeaways
- Split domains into crates when the boundary must be enforced or the build must parallelise; keep them as modules while one team changes them together. Measure both on your own code before deciding.
- Domain crates do not depend on each other's internals: the consumer declares a trait, and the binary crate implements it on a local adapter type ✅[^lab]. [rule-candidate]
- Domain types carry no serde derives in a service; the transport layer defines the wire types and a test pins the JSON ✅[^lab]. [rule-candidate]
- Repository functions take `&mut <Db>Connection`; the use case that spans modules opens the transaction and passes `&mut *tx` ✅[^lab] ✅[^executor]. [rule-candidate]
- One `migrations/` folder per database, append-only, with `build.rs` rerunning on it ✅[^lab] ✅[^migrate]. [rule-candidate]
- A request has its own DTO, converted into a domain input type that validates; a screen that needs two domains' data gets one read-only query of its own, not one call per row ✅[^lab2].

## Verification status
- Verified: 83 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- Lab: experiments E5 to E9 of [`research/rust/rust-project-init-2026-12-15/`](../../../research/rust/rust-project-init-2026-12-15/README.md) on 2026-12-15, Windows 11 x64 native, Rust and Cargo 1.100.1, Intel Core i7-10750H (12 logical CPUs), 32 GB RAM: `scripts/cycles.sh` (`out/e5_cycles.txt`), `scripts/gen_shapes.mjs` and `scripts/shapes_compile.sh` (`out/e7_shapes_compile.txt`), `scripts/facade.sh` on `facade/` and `facade-mono/` (`out/e8_facade.txt`), and `scripts/sqlx_checkout.sh` on `sqlx-tx/` with sqlx 0.9.1, SQLite bundled, and tokio 1.54.2 (`out/e9_sqlx_checkout.txt`). [^lab]
- Second lab: [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md) on 2026-12-15, the same machine and toolchain, one run per scenario, PostgreSQL 17.12 in a container: the workspace `shop/` with axum 0.8.9 and sqlx 0.9.1; `scripts/probe.sh http` (`out/s2-http-dto.txt`: request DTOs, unknown fields, validation), `scripts/s1_structure.sh` (`out/s1-structure.txt`: the dependency table, `cargo tree -i serde`, E0433 for a serde derive in a domain crate), `scripts/probe.sh read-model` (`out/s7-read-model.txt`: 6 statements against 1). [^lab2]
- [Dependency Resolution: dev-dependency cycles](https://doc.rust-lang.org/cargo/reference/resolver.html#dev-dependency-cycles) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: How it works §1 (cycles not allowed except through dev-dependencies, two copies of the library in unit tests), Edge cases. [^resolver-cycles]
- [E0117](https://doc.rust-lang.org/error_codes/E0117.html) — Rust error codes index, living (read 2026-12-15). Rank 1. Backs: How it works §1 and §2 (the orphan rule; reference a local type or define a local trait). [^e0117]
- [Transaction in sqlx](https://docs.rs/sqlx/0.9.1/sqlx/struct.Transaction.html) — sqlx maintainers, 2026 (version 0.9.1). Rank 1. Backs: How it works §6 (rollback on drop, `&mut *tx` example, `Deref` to the connection). [^tx]
- [Executor in sqlx](https://docs.rs/sqlx/0.9.1/sqlx/trait.Executor.html) — sqlx maintainers, 2026 (version 0.9.1). Rank 1. Backs: How it works §6 (implementors, removed `Transaction` impl and `&mut *transaction`, no same-connection guarantee), Takeaways. [^executor]
- [Macro sqlx::migrate](https://docs.rs/sqlx/0.9.1/sqlx/macro.migrate.html) — sqlx maintainers, 2026 (version 0.9.1). Rank 1. Backs: How it works §7 (embeds `./migrations` relative to the project root; `cargo:rerun-if-changed=migrations`), Edge cases, Takeaways. [^migrate]
- [Migrator in sqlx::migrate](https://docs.rs/sqlx/0.9.1/sqlx/migrate/struct.Migrator.html) — sqlx maintainers, 2026 (version 0.9.1). Rank 1. Backs: How it works §7 (`run` validates applied migrations, `set_ignore_missing`), Edge cases. [^migrator]
- [Attribute macro sqlx::test](https://docs.rs/sqlx/0.9.1/sqlx/attr.test.html) — sqlx maintainers, 2026 (version 0.9.1). Rank 1. Backs: How it works §8 (a database per test, migrations, fixtures paths, SQLite location, cleanup, panics as failures), Edge cases. [^sqlx-test]
- [Interoperability: C-SERDE](https://rust-lang.github.io/api-guidelines/interoperability.html#c-serde) — Rust API Guidelines, Rust project, living (read 2026-12-15). Rank 1. Backs: How it works §5 (data structures implement serde, behind a feature named `serde`). [^c-serde]
- [Test Organization](https://doc.rust-lang.org/book/ch11-03-test-organization.html) — The Rust Programming Language, living (read 2026-12-15). Rank 1. Backs: How it works §8 (a `tests` module per file, each `tests/` file a crate, subfolders not compiled as crates). [^book-tests]
- [Cargo Targets: integration tests](https://doc.rust-lang.org/cargo/reference/cargo-targets.html#integration-tests) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: How it works §8 (`CARGO_BIN_EXE_<name>` for testing a binary). [^targets]
- [cargo build](https://doc.rust-lang.org/cargo/commands/cargo-build.html) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: How it works §3 (`--jobs`: parallel jobs default to the number of logical CPUs). [^jobs]
- [Package Layout](https://doc.rust-lang.org/cargo/guide/project-layout.html) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: How it works §8 (multi-file test targets are `tests/<name>/main.rs`). [^layout]
- [pg_stat_statements](https://www.postgresql.org/docs/17/pgstatstatements.html) — PostgreSQL Global Development Group, PostgreSQL 17 documentation. Rank 1. Backs: How it works §9 (the `calls` column: number of times the statement was executed). [^pgss]

## Related
- [service-structure-deep-dive.md](service-structure-deep-dive.md) — the decision notebook behind this layout: every option tried, and one request followed through the folders. The request-DTO paragraph of section 5 and section 9 of this document are derived from it.
- [service-transports-and-integrations.md](service-transports-and-integrations.md), [service-messaging-and-outbox.md](service-messaging-and-outbox.md), [service-configuration.md](service-configuration.md) — the edges of the same service: HTTP, WebSocket, external APIs and jobs; events and the outbox; environment variables.
- [start-a-new-rust-project.md](start-a-new-rust-project.md) — the workspace manifest, toolchain file and CI gates these shapes build on.
- [packages-crates-and-modules.md](packages-crates-and-modules.md) — the module tree and privacy rules behind section 1.
- [testing.md](testing.md) — test kinds and the one-binary measurement.
- `software-design/architecture-styles/modular-monolith.md` — the same rules without Rust, beside their Go form.
- `software-design/architecture-styles/hexagonal-architecture.md`, `software-design/architecture-styles/vertical-slice-architecture.md` — ports, adapters and slices, language-neutral.
- `software-design/oop/dependency-injection.md` — composition-root shapes for a modular monolith.
- `software-design/ddd/bounded-contexts.md` — the shared kernel and other context relationships.
- `rust/ecosystem/databases-orms-and-pools.md` — choosing sqlx, diesel, sea-orm or rusqlite.
- `go/packages-modules/service-with-internal-modules.md` — the same questions answered for a Go service.

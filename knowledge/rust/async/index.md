---
schema: topic-index/v1
kind: subtopic
topic: rust/async
last-updated: 2026-12-04
---

# Async Rust

How `async`/`await` works underneath: the `Future` trait, `poll`, `Context` and `Waker`, `async fn` as a compiler-built state machine, a minimal executor written with `std` only, future sizes, `join`/`select` and streams; why futures need `Pin` and what `Unpin`, `pin!`, `Box::pin` and pin projection mean; and the Tokio runtime: flavors, `spawn` and its `Send + 'static` bounds, `JoinHandle`/`JoinSet`/`abort`, `spawn_blocking`, `select!`, cancellation and cancellation safety, timeouts and the four Tokio channel types; and an HTTP service built on it with axum, tower-http layers and a sqlx PostgreSQL pool: request timeouts and body limits, pool limits, cancellation in the middle of a query, graceful shutdown on Ctrl+C and SIGTERM, and compile-time checked queries with offline query data. Consolidates The Rust Programming Language, chapter 17. Not covered: `Send`/`Sync` themselves (`rust/concurrency/threads-channels-and-locks.md`), the trait-system side of `async fn` in traits (`rust/traits-and-generics/advanced-traits-and-type-system.md`; the async side, `Send`, `dyn` and async closures, is in `async-traits-and-async-closures.md`), async I/O and networking APIs beyond the `TcpListener` an axum server takes (the Tokio tutorial covers them), and runtimes other than Tokio.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [futures-and-async-await.md](futures-and-async-await.md) | concept | The `Future` trait, laziness, executor/task/waker/reactor, `.await` desugaring, a `std`-only `block_on`, future sizes, `join` vs `select`, streams | verified |
| [pin-and-unpin.md](pin-and-unpin.md) | concept | Why self-referential futures need `Pin`, `Unpin` and `PhantomPinned`, `pin!` vs `Box::pin`, the Drop guarantee, pin projection and its rules | verified |
| [tokio-runtime-tasks-and-cancellation.md](tokio-runtime-tasks-and-cancellation.md) | concept | Runtime flavors, `#[tokio::main]`, `spawn` bounds, `JoinSet`/`abort`, `spawn_blocking`, `select!` and cancel safety, `timeout`, `mpsc`/`oneshot`/`broadcast`/`watch`, tasks vs threads | verified |
| [building-an-async-http-service.md](building-an-async-http-service.md) | how-to | axum on `tokio::net::TcpListener` with a sqlx `PgPool`: tower-http timeout and body limit, blocking against `spawn_blocking`, `acquire_timeout`, a dropped request leaving its query running and `statement_timeout`, graceful shutdown and `docker stop`, `query!` with `.sqlx`; Windows native and linux/amd64 | verified |
| [async-traits-and-async-closures.md](async-traits-and-async-closures.md) | concept | `async fn` and `-> impl Future` in traits as anonymous associated types; the missing `Send` promise and `-> impl Future + Send`; return type notation still E0658; the public-trait and refinement warnings; E0038 and the boxed-future adapter; `where Self: Sized`; async closures and `AsyncFn*` bounds against `Fn(..) -> Fut` | verified |
| [async-traits-and-closures-deep-dive.md](async-traits-and-closures-deep-dive.md) | deep-dive | The 16 std-only programs on rustc 1.100.1 (Windows x64) behind the concept doc, with a tiny thread-spawning executor, every compiler message, and what was not run (the `async-trait` and `trait-variant` crates, tokio); synthesized into `async-traits-and-async-closures.md` | verified |

## References
- [Fundamentals of Asynchronous Programming: Async, Await, Futures, and Streams](https://doc.rust-lang.org/book/ch17-00-async-await.html) — The Rust Programming Language (Rust project), living. Backs: subtopic scope (chapter 17).
- [Introduction](https://rust-lang.github.io/async-book/) — Asynchronous Programming in Rust (Rust Async Working Group), living. Backs: subtopic scope.
- [Tutorial](https://tokio.rs/tokio/tutorial) — Tokio project, living. Backs: Tokio scope.
- [axum](https://docs.rs/axum/0.8.9/axum/) — axum 0.8.9 docs, 2026. Backs: HTTP service scope.
- [sqlx](https://docs.rs/sqlx/0.9.1/sqlx/) — sqlx 0.9.1 docs, 2026. Backs: database pool and query macros scope.

## Related
- `rust/concurrency/` — threads, locks, `Send`/`Sync`, atomics.
- `concurrency/blocking-in-async-runtimes.md` — blocking inside async runtimes, across languages.
- `concurrency/structured-concurrency.md` — owning and cancelling child tasks.
- `postgresql/` — the database the HTTP service how-to uses.

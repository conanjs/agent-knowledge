---
schema: topic-index/v1
kind: topic
topic: rust
last-updated: 2026-12-15
---

# Rust, the language

The Rust language from the basics to advanced use, written in our own words. The backbone is the 21 chapters of The Rust Programming Language (the Rust Book), one subtopic per group of chapters: toolchain and syntax, ownership and borrowing, structs and enums, collections and strings, errors, traits and generics, closures and iterators, project structure and testing, smart pointers, threads, async. Advanced subtopics go past the Book: atomics and memory ordering, `Pin` and the Tokio runtime, unsafe code and the Rustonomicon, macros, performance and the compiler pipeline, API design and type-driven design, and the wider crate ecosystem (web/HTTP/gRPC, CLI/TUI/config, observability, databases/ORMs/pools, parsing/time/data, serde, GUI/WebAssembly and `no_std`/embedded, TLS and crypto), plus production test tooling and release builds for deployment. A best-practices subtopic collects 107 practices in eleven catalogs, each backed by a lab run or an official source, for code style and naming, error handling and panics, memory, I/O, untrusted input, lints, dependencies and API evolution, tests, threads, async coordination, and safety-critical code. Every behaviour was run in Rust 1.100.0 (edition 2024) in the lab described in `linux/lab-setup.md`, except the axum service in `async/` (`research/rust/async-http-service-lab/`), the Cargo config, const evaluation and async traits docs (Rust 1.100.1, Windows native), the 2026-12-11 / 2026-12-12 expansion docs (`research/rust/rust-expansion-2026-12-11/` and `research/rust/rust-ecosystem-2026-12-12/`, Windows native Rust 1.100.0), the test-tooling, release-build and TLS/crypto docs (`research/rust/rust-testing-deploy-tls-2026-12-12/`, Windows native Rust 1.100.1), and the API-evolution, suppression and safety-critical practices of 2026-12-14 (`research/rust/rust-api-evolution-safety-2026-12-14/`, Windows native Rust 1.100.1 with Clippy 0.1.100 from the 1.100.0 toolchain and cargo-semver-checks 0.52.0), and the new-project and service-structure docs of 2026-12-15 (`research/rust/rust-project-init-2026-12-15/`, Windows native Rust 1.100.1, sqlx 0.9.1 on SQLite), and the service deep dive with the transports, messaging and configuration docs of the same day (`research/rust/rust-service-structure-2026-12-15/`, Windows native Rust 1.100.1, with PostgreSQL, Redis, Kafka and RabbitMQ in containers). Not covered: board-specific embedded HAL drivers or crates beyond the ones each ecosystem doc names.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Ten stages with an exercise and self-check each, a map of every Rust Book chapter and section to its doc, the advanced docs and their sources, and where the online Book lags Rust 1.100 | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [fundamentals/](fundamentals/index.md) | rustup, Cargo and editions; variables, scalar and compound types, integer overflow, expressions, control flow |
| [ownership/](ownership/index.md) | Moves, `Copy`/`Clone`, drop order; borrowing, slices; lifetimes and elision; borrow-checker error codes |
| [data-modeling/](data-modeling/index.md) | Structs and methods; enums, `Option`, `match`, patterns and binding modes; formatting (`std::fmt`) and parsing (`FromStr`) |
| [collections/](collections/index.md) | `Vec`, `HashMap` and the other std collections; `String`, `&str` and UTF-8 |
| [errors/](errors/index.md) | `panic!` versus `Result`, the `?` operator; error types, `Error::source`, `thiserror` and `anyhow` |
| [traits-and-generics/](traits-and-generics/index.md) | Generics and monomorphization, traits, trait objects and vtables, advanced traits, the core traits catalog |
| [closures-and-iterators/](closures-and-iterators/index.md) | Closure captures and the `Fn` traits; the `Iterator` trait, adapters and laziness |
| [project-structure/](project-structure/index.md) | Packages, crates and modules; Cargo workspaces, features, profiles, config, conditional compilation and `build.rs`; testing and test tools (nextest, insta, mockall, coverage, testcontainers); release builds and deployment (profiles, static linking, cargo-chef, distroless, `cross`, cargo-dist, CI caching); starting a new project or workspace; structuring one service with many modules, with a deep dive on how that structure is chosen and docs on its transports and integrations (DTOs, WebSocket, external APIs, jobs), its messaging (outbox, idempotent consumers on Redis, Kafka, RabbitMQ) and its configuration from environment variables; building a command-line tool and a single-threaded HTTP server |
| [smart-pointers/](smart-pointers/index.md) | `Box`, `Deref` and `Drop`; `Rc`, `RefCell`, `Cell`, `Weak` and interior mutability |
| [concurrency/](concurrency/index.md) | Threads, channels, locks, `Send`/`Sync`; atomics and memory ordering; building a spin lock, channel and `Arc` |
| [async/](async/index.md) | Futures and `async`/`await`; `Pin` and `Unpin`; the Tokio runtime, tasks and cancellation; an HTTP service with axum, tower-http and sqlx |
| [unsafe/](unsafe/index.md) | Unsafe Rust and undefined behaviour, Miri; memory layout and `repr`; variance, `PhantomData` and drop check; FFI |
| [macros/](macros/index.md) | `macro_rules!` declarative macros; procedural macros with `syn` and `quote` |
| [performance/](performance/index.md) | Zero-cost abstractions, measuring and optimizing, profile-guided optimization measured; the compiler pipeline and compile times |
| [design-patterns/](design-patterns/index.md) | Idioms and the Rust API Guidelines; type-driven design (newtype, typestate, builder) |
| [ecosystem/](ecosystem/index.md) | Crate selection catalog; `serde`, `no_std`/WASM; web/HTTP/gRPC (`axum`, `actix-web`, `rocket`, `warp`, `reqwest`, `tonic`); CLI/TUI/config (`clap`, `figment`, `ratatui`); `tracing`/OpenTelemetry; databases/ORMs/pools (`sqlx`, `diesel`, `sea-orm`, `rusqlite`, `deadpool`, `bb8`); parsing/time/data (`regex`, `winnow`/`nom`, `jiff`/`chrono`/`time`, `bytes`, `rkyv`, `polars`, `uuid`, `url`, `itertools`); GUI/WASM/embedded (`tauri`, `egui`, `bevy`, `wasm-bindgen`, `leptos`, `dioxus`, `embassy`); TLS and crypto (`rustls`, `tokio-rustls`, `argon2`, `subtle`, `getrandom`/`rand`, `jsonwebtoken`, `secrecy`, `zeroize`) |
| [best-practices/](best-practices/index.md) | 107 practices in eleven catalogs, each with lab evidence or an official source: code style and naming, error handling and panics, allocation, files and processes, untrusted input and secrets, lints and CI, dependencies and API evolution, tests and docs, threads and locks, Tokio coordination, a safety-critical restriction profile; two lab deep dives; a how-to on fuzzing with cargo-fuzz and the ASan and TSan sanitizers |

## References
- [The Rust Programming Language](https://doc.rust-lang.org/book/) — Steve Klabnik, Carol Nichols, Chris Krycho and the Rust community, living. Backs: topic scope and structure.
- [The Rust Reference](https://doc.rust-lang.org/reference/) — Rust project, living. Backs: topic scope.
- [The Rustonomicon](https://doc.rust-lang.org/nomicon/) — Rust project, living. Backs: advanced unsafe scope.

## Related
- `concurrency/` — cross-language concurrency, including Rust `Send`/`Sync`.
- `error-handling/` — cross-language error design, including the `Result` type.
- `code-documentation/doc-comments.md` — Rust doc comments next to other languages.
- `linux/lab-setup.md` — the lab every example ran in.

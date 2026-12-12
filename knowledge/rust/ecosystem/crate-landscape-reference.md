---
schema: knowledge-doc/v1
type: reference
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 ecosystem as of 2026-12-12", "Crate documentation on docs.rs and official project guides"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, crates, libraries, frameworks, axum, actix-web, rocket, warp, reqwest, tonic, clap, figment, ratatui, tracing, sqlx, diesel, sea-orm, rusqlite, deadpool, bb8, regex, winnow, nom, jiff, chrono, time, bytes, rkyv, polars, tauri, egui, bevy, leptos, dioxus, wasm-bindgen, embassy]
ranked-sources: true
---

# Rust crate ecosystem: selection catalog

## Summary
**TL;DR:** A domain-by-domain map of the widely used Rust libraries and frameworks, showing what each crate owns, how competing options differ in architecture, and which doc in `knowledge/rust/` explains it in depth. Most production Rust services converge on a small composable core — Tokio, Tower, Hyper, Serde and `tracing` — and choose specialized crates at the edges (HTTP/gRPC, SQL, CLI, parsing, date/time, UI or embedded) based on whether they want compile-time verification, zero-copy speed, async integration or cross-platform portability ✅[^axum] ✅[^serde] ✅[^tracing].
**Use this when:** you start a new Rust project and need to choose crates across web, gRPC, CLI, config, observability, databases, parsing, time, data, GUI, WebAssembly or embedded, or want to see which doc covers a specific crate.
**Not this doc:** deep dive into any single crate family — follow the **Owning doc** column below; dependency auditing, MSRV and SemVer practices → `rust/best-practices/dependencies-and-releases.md`.

## Scope
Covers 38 major crates across six ecosystem areas, verified against their official `docs.rs` documentation and project guides on 2026-12-12, plus local offline builds for the cached crates in `research/rust/rust-ecosystem-2026-12-12/`. Crates already covered in dedicated language subtopics (`tokio`, `serde`, `thiserror`, `anyhow`, `rayon`, `crossbeam`, `parking_lot`, `dashmap`, `arc-swap`, `syn`, `quote`, `proptest`, `criterion`, `loom`, `cargo-deny`, `cargo-fuzz`) are listed with pointers so this catalog serves as a single entry point without duplicating their docs.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Ecosystem backbone | Low-level trait crates (`tokio`, `tower`, `hyper`, `serde`, `tracing`) that higher-level crates plug into | Standard electrical outlets so any appliance works in the same wall |
| Zero-copy | Reading parsed or deserialized data directly from the input buffer without allocating copies | Reading a book at the library table instead of photocopying every page |
| Compile-time checked | Validating SQL queries, CLI flags or schemas during `cargo build` rather than waiting for runtime errors | Catching a spelling error before printing the poster |

## Catalog

### Web, HTTP and gRPC
| Crate | Role | Architecture / when to pick | Owning doc |
|---|---|---|---|
| `axum` | HTTP web framework | Built on `tokio`, `hyper` and `tower`; macro-free extractors and full Tower middleware reuse ✅[^axum] | `rust/async/building-an-async-http-service.md`, [web-http-and-grpc.md](web-http-and-grpc.md) |
| `actix-web` | HTTP web framework | Thread-per-core worker runtimes with built-in batteries (WebSockets, cookies, sessions) ✅[^actix-web] | [web-http-and-grpc.md](web-http-and-grpc.md) |
| `rocket` | HTTP web framework | Attribute-macro routing, request guards and Fairings for ergonomic typed handlers ✅[^rocket] | [web-http-and-grpc.md](web-http-and-grpc.md) |
| `warp` | HTTP web framework | Composable `Filter` combinators over `hyper`; concise for small APIs, heavy types at scale ✅[^warp] | [web-http-and-grpc.md](web-http-and-grpc.md) |
| `reqwest` | HTTP client | High-level async (and optional `blocking`) client with connection pooling and `rustls` default TLS ✅[^reqwest] | [web-http-and-grpc.md](web-http-and-grpc.md) |
| `tonic` + `prost` | gRPC & Protobuf | HTTP/2 gRPC client/server over `hyper`/`tower`, with `tonic-build` generating Rust code from `.proto` ✅[^tonic] ✅[^prost] | [web-http-and-grpc.md](web-http-and-grpc.md) |

### CLI, TUI and configuration
| Crate | Role | Architecture / when to pick | Owning doc |
|---|---|---|---|
| `clap` | CLI argument parser | Derive (`#[derive(Parser)]`) or Builder API with subcommands, env fallback, help and completions ✅[^clap] | [cli-tui-and-configuration.md](cli-tui-and-configuration.md) |
| `figment` | Layered config | Semi-hierarchical provider merging (files, env, profiles) with value provenance tracking ✅[^figment] | [cli-tui-and-configuration.md](cli-tui-and-configuration.md) |
| `config` | Layered config | Builder-based merging of TOML/YAML/JSON/env sources deserialized through `serde` ✅[^config] | [cli-tui-and-configuration.md](cli-tui-and-configuration.md) |
| `ratatui` | Terminal UI (TUI) | Immediate-mode frame rendering (`Terminal::draw`, widgets, layouts) over `crossterm` ✅[^ratatui] | [cli-tui-and-configuration.md](cli-tui-and-configuration.md) |

### Observability and diagnostics
| Crate | Role | Architecture / when to pick | Owning doc |
|---|---|---|---|
| `tracing` | Structured instrumentation | Async-aware spans and structured events (`#[instrument]`, `%`/`?` fields) ✅[^tracing] | [tracing-and-observability.md](tracing-and-observability.md), `rust/best-practices/async-tasks-and-coordination.md` |
| `tracing-subscriber` | Log/span collection | Composable `Registry` + `Layer` pipeline (`fmt`, `EnvFilter`, `Targets`, JSON output) ✅[^tracing-sub] | [tracing-and-observability.md](tracing-and-observability.md) |
| `tracing-opentelemetry` | Distributed tracing | Bridges `tracing` spans into OpenTelemetry SDK tracers and OTLP exporters ✅[^tracing-otel] | [tracing-and-observability.md](tracing-and-observability.md) |

### Databases, ORMs and connection pools
| Crate | Role | Architecture / when to pick | Owning doc |
|---|---|---|---|
| `sqlx` | Async SQL toolkit | Raw SQL checked against a live DB or `.sqlx/` offline cache (`query!`), built-in pool ✅[^sqlx] | `rust/async/building-an-async-http-service.md`, [databases-orms-and-pools.md](databases-orms-and-pools.md) |
| `diesel` (+ `diesel-async`) | Compile-time ORM / query builder | Type-safe query DSL checked against generated `schema.rs`; sync core, async via `diesel-async` ✅[^diesel] | [databases-orms-and-pools.md](databases-orms-and-pools.md) |
| `sea-orm` | Async ActiveRecord ORM | Entity/relation ORM layered on `sqlx` and `sea-query` with dynamic query building ✅[^sea-orm] | [databases-orms-and-pools.md](databases-orms-and-pools.md) |
| `rusqlite` | Embedded SQLite wrapper | Synchronous FFI wrapper over `libsqlite3` (`bundled` feature, direct pragma/WAL control) ✅[^rusqlite] | [databases-orms-and-pools.md](databases-orms-and-pools.md) |
| `deadpool` / `bb8` | Async connection pools | Generic async object/connection pools for `diesel-async`, Redis and custom drivers ✅[^deadpool] ✅[^bb8] | [databases-orms-and-pools.md](databases-orms-and-pools.md) |

### Parsing, text, time, buffers and data
| Crate | Role | Architecture / when to pick | Owning doc |
|---|---|---|---|
| `serde` / `serde_json` | General serialization | Format-agnostic 29-type data model for JSON, TOML, YAML, CBOR, MessagePack ✅[^serde] | [serde-data-model.md](serde-data-model.md) |
| `rkyv` | Zero-copy serialization | Archived in-memory layout validated by `bytecheck` for instant deserialization ✅[^rkyv] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |
| `bytes` | Network byte buffers | `Arc`-backed `Bytes` / `BytesMut` for zero-copy framing and slicing across Tokio/Hyper ✅[^bytes] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |
| `regex` | Regular expressions | Linear-time finite automata (ReDoS-safe, no backreferences), `RegexSet` ✅[^regex] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |
| `winnow` / `nom` | Parser combinators | Composable zero-copy binary/text parsers (`winnow` `&mut Input` stream vs `nom` functional style) ✅[^winnow] ✅[^nom] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |
| `jiff` / `chrono` / `time` | Date & time | `jiff` (Temporal-style TZ/DST-first), `chrono` (broadest ecosystem), `time` (strict, lightweight) ✅[^jiff] ✅[^chrono] ✅[^time] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |
| `polars` | Analytical DataFrames | Apache Arrow columnar engine with parallel `LazyFrame` query optimization ✅[^polars] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |
| `uuid` / `url` / `itertools` | Everyday utilities | RFC 9562 UUIDs (`v4`/`v7`), WHATWG URLs, extra iterator adapters ✅[^uuid] ✅[^url] ✅[^itertools] | [parsing-text-time-and-data.md](parsing-text-time-and-data.md) |

### GUI, WebAssembly and embedded
| Crate | Role | Architecture / when to pick | Owning doc |
|---|---|---|---|
| `tauri` | Desktop & mobile shell | Rust backend + OS native webview + v2 capability permissions and typed IPC ✅[^tauri] | [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) |
| `egui` | Immediate-mode GUI | Stateless per-frame redraws (`eframe`); fast for tools, inspectors and WASM overlays ✅[^egui] | [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) |
| `bevy` | Game / simulation engine | Data-driven Entity-Component-System (ECS) with automatic parallel system scheduling ✅[^bevy] | [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) |
| `wasm-bindgen` | Rust ↔ JS WASM bridge | Generates JS glue and TypeScript bindings for `wasm32-unknown-unknown` (`web-sys`/`js-sys`) ✅[^wasm-bindgen] | [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md), [no-std-embedded-and-webassembly.md](no-std-embedded-and-webassembly.md) |
| `leptos` / `dioxus` | Rust UI / web frameworks | `leptos` (fine-grained reactive signals, no VDOM, SSR) vs `dioxus` (RSX/VDOM, web + desktop + mobile) ✅[^leptos] ✅[^dioxus] | [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) |
| `embassy` | Async embedded framework | Zero-alloc `no_std` async executor, interrupt-driven HALs and low-power sleep (`WFE`/`WFI`) ✅[^embassy] | [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md), [no-std-embedded-and-webassembly.md](no-std-embedded-and-webassembly.md) |

## Lookup notes
- **Error, concurrency, macro and test crates** already live in their core subtopics: `thiserror`/`anyhow` (`rust/errors/error-types-thiserror-and-anyhow.md`), `tokio` (`rust/async/`), `rayon`/`crossbeam`/`parking_lot`/`dashmap`/`arc-swap`/`loom` (`rust/best-practices/threads-and-locks.md` and `rust/concurrency/`), `syn`/`quote` (`rust/macros/procedural-macros.md`), `proptest`/`criterion`/`cargo-fuzz` (`rust/project-structure/testing.md`, `rust/performance/`, `rust/best-practices/fuzzing-and-sanitizers.md`).
- **Default stack heuristic:** For a typical async backend service in Rust, `tokio` + `axum` + `tower-http` + `reqwest` + `sqlx` (or `diesel-async`) + `serde` + `tracing`/`tracing-subscriber` + `clap` + `thiserror`/`anyhow` share the same runtime and middleware traits with minimal glue ✅[^axum] ✅[^tracing].

## Takeaways
- Favor crates that share the Tokio/Tower/Serde/`tracing` trait backbone when building networked services so middleware, timeouts and spans compose without adapters ✅[^axum] ✅[^tracing].
- Pick between `sqlx`, `diesel` and `sea-orm` by query style (raw SQL vs compile-time DSL vs ActiveRecord entities), not by benchmark hype ✅[^sqlx] ✅[^diesel] ✅[^sea-orm].
- Prefer `jiff` for new timezone-heavy date/time code, `regex` for untrusted patterns (ReDoS-safe), and `Uuid::now_v7()` over `v4` for database primary keys ✅[^jiff] ✅[^regex] ✅[^uuid].

## Verification status
- Verified: 53 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- [axum](https://docs.rs/axum/) — docs.rs, living. Rank 1. Backs: Summary, Web table, Lookup notes, Takeaways. [^axum]
- [actix-web](https://docs.rs/actix-web/) — docs.rs, living. Rank 1. Backs: Web table. [^actix-web]
- [rocket](https://docs.rs/rocket/) — docs.rs, living. Rank 1. Backs: Web table. [^rocket]
- [warp](https://docs.rs/warp/) — docs.rs, living. Rank 1. Backs: Web table. [^warp]
- [reqwest](https://docs.rs/reqwest/) — docs.rs, living. Rank 1. Backs: Web table. [^reqwest]
- [tonic](https://docs.rs/tonic/) — docs.rs, living. Rank 1. Backs: Web table. [^tonic]
- [prost](https://docs.rs/prost/) — docs.rs, living. Rank 1. Backs: Web table. [^prost]
- [clap](https://docs.rs/clap/) — docs.rs, living. Rank 1. Backs: CLI table. [^clap]
- [figment](https://docs.rs/figment/) — docs.rs, living. Rank 1. Backs: CLI table. [^figment]
- [config](https://docs.rs/config/) — docs.rs, living. Rank 1. Backs: CLI table. [^config]
- [ratatui](https://docs.rs/ratatui/) — docs.rs, living. Rank 1. Backs: CLI table. [^ratatui]
- [tracing](https://docs.rs/tracing/) — docs.rs, living. Rank 1. Backs: Summary, Observability table, Lookup notes, Takeaways. [^tracing]
- [tracing-subscriber](https://docs.rs/tracing-subscriber/) — docs.rs, living. Rank 1. Backs: Observability table. [^tracing-sub]
- [tracing-opentelemetry](https://docs.rs/tracing-opentelemetry/) — docs.rs, living. Rank 1. Backs: Observability table. [^tracing-otel]
- [sqlx](https://docs.rs/sqlx/) — docs.rs, living. Rank 1. Backs: Databases table, Takeaways. [^sqlx]
- [diesel](https://docs.rs/diesel/) — docs.rs, living. Rank 1. Backs: Databases table, Takeaways. [^diesel]
- [sea-orm](https://docs.rs/sea-orm/) — docs.rs, living. Rank 1. Backs: Databases table, Takeaways. [^sea-orm]
- [rusqlite](https://docs.rs/rusqlite/) — docs.rs, living. Rank 1. Backs: Databases table. [^rusqlite]
- [deadpool](https://docs.rs/deadpool/) — docs.rs, living. Rank 1. Backs: Databases table. [^deadpool]
- [bb8](https://docs.rs/bb8/) — docs.rs, living. Rank 1. Backs: Databases table. [^bb8]
- [serde](https://docs.rs/serde/) — docs.rs, living. Rank 1. Backs: Summary, Data table. [^serde]
- [rkyv](https://docs.rs/rkyv/) — docs.rs, living. Rank 1. Backs: Data table. [^rkyv]
- [bytes](https://docs.rs/bytes/) — docs.rs, living. Rank 1. Backs: Data table. [^bytes]
- [regex](https://docs.rs/regex/) — docs.rs, living. Rank 1. Backs: Data table, Takeaways. [^regex]
- [winnow](https://docs.rs/winnow/) — docs.rs, living. Rank 1. Backs: Data table. [^winnow]
- [nom](https://docs.rs/nom/) — docs.rs, living. Rank 1. Backs: Data table. [^nom]
- [jiff](https://docs.rs/jiff/) — docs.rs, living. Rank 1. Backs: Data table, Takeaways. [^jiff]
- [chrono](https://docs.rs/chrono/) — docs.rs, living. Rank 1. Backs: Data table. [^chrono]
- [time](https://docs.rs/time/) — docs.rs, living. Rank 1. Backs: Data table. [^time]
- [polars](https://docs.rs/polars/) — docs.rs, living. Rank 1. Backs: Data table. [^polars]
- [uuid](https://docs.rs/uuid/) — docs.rs, living. Rank 1. Backs: Data table, Takeaways. [^uuid]
- [url](https://docs.rs/url/) — docs.rs, living. Rank 1. Backs: Data table. [^url]
- [itertools](https://docs.rs/itertools/) — docs.rs, living. Rank 1. Backs: Data table. [^itertools]
- [tauri](https://docs.rs/tauri/) — docs.rs, living. Rank 1. Backs: GUI table. [^tauri]
- [egui](https://docs.rs/egui/) — docs.rs, living. Rank 1. Backs: GUI table. [^egui]
- [bevy](https://docs.rs/bevy/) — docs.rs, living. Rank 1. Backs: GUI table. [^bevy]
- [wasm-bindgen](https://docs.rs/wasm-bindgen/) — docs.rs, living. Rank 1. Backs: GUI table. [^wasm-bindgen]
- [leptos](https://docs.rs/leptos/) — docs.rs, living. Rank 1. Backs: GUI table. [^leptos]
- [dioxus](https://docs.rs/dioxus/) — docs.rs, living. Rank 1. Backs: GUI table. [^dioxus]
- [embassy-executor](https://docs.rs/embassy-executor/) — docs.rs, living. Rank 1. Backs: GUI table. [^embassy]

## Related
- [web-http-and-grpc.md](web-http-and-grpc.md) — HTTP servers, `reqwest` and `tonic`/`prost`.
- [cli-tui-and-configuration.md](cli-tui-and-configuration.md) — `clap`, `figment`/`config` and `ratatui`.
- [tracing-and-observability.md](tracing-and-observability.md) — `tracing`, `tracing-subscriber` and OpenTelemetry.
- [databases-orms-and-pools.md](databases-orms-and-pools.md) — `sqlx`, `diesel`, `sea-orm`, `rusqlite`, `deadpool` and `bb8`.
- [parsing-text-time-and-data.md](parsing-text-time-and-data.md) — `regex`, `winnow`/`nom`, `jiff`/`chrono`/`time`, `bytes`, `rkyv`, `polars`, `uuid`, `url` and `itertools`.
- [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) — `tauri`, `egui`, `bevy`, `wasm-bindgen`, `leptos`, `dioxus` and `embassy`.

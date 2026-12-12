---
schema: topic-index/v1
kind: subtopic
topic: rust/ecosystem
last-updated: 2026-12-12
---

# Rust ecosystem: libraries and frameworks

The major Rust libraries and frameworks beyond the standard library: a crate-selection catalog across six domains; `serde` and its 29-type data model; `#![no_std]`, embedded targets and WebAssembly; HTTP web frameworks (`axum`, `actix-web`, `rocket`, `warp`), `reqwest` and gRPC (`tonic` + `prost`); CLIs (`clap`), layered configuration (`figment`, `config`) and terminal UIs (`ratatui`); structured logging and distributed tracing (`tracing`, `tracing-subscriber`, `tracing-opentelemetry`); databases, ORMs and connection pools (`sqlx`, `diesel`/`diesel-async`, `sea-orm`, `rusqlite`, `deadpool`, `bb8`); parsing, text, time, buffers and data (`regex`, `winnow`, `nom`, `jiff`, `chrono`, `time`, `bytes`, `rkyv`, `polars`, `uuid`, `url`, `itertools`); GUI, WebAssembly and embedded frameworks (`tauri`, `egui`, `bevy`, `wasm-bindgen`, `leptos`, `dioxus`, `embassy`); and TLS and crypto for services (`rustls` with its crypto providers and root stores, `tokio-rustls`, `argon2`, `subtle`, `getrandom`/`rand`, `jsonwebtoken`, `secrecy`, `zeroize`). Not covered: async runtimes themselves (`rust/async/`), error crates (`rust/errors/`), concurrency crates (`rust/best-practices/threads-and-locks.md`), or proc-macro crates (`rust/macros/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [crate-landscape-reference.md](crate-landscape-reference.md) | reference | Selection catalog of 42 widely used Rust libraries and frameworks (24 also run in a lab) across web/gRPC, CLI/TUI/config, observability, databases/pools, parsing/time/data, and GUI/WASM/embedded | verified |
| [serde-data-model.md](serde-data-model.md) | concept | The 29-type data model between types and formats, what the derive generates, `rename_all`/`default`/`skip`/`flatten`, the four enum representations with real JSON, `deny_unknown_fields`, borrowed `&str` versus `Cow`, `serde_json::Value` | verified |
| [no-std-embedded-and-webassembly.md](no-std-embedded-and-webassembly.md) | concept | `core`/`alloc`/`std` layers, `#![no_std]` and `#![no_main]`, `#[panic_handler]`, a bump `#[global_allocator]`, a 24-byte Cortex-M vector table, target specs and atomics width, `cdylib` WebAssembly sizes per profile | verified |
| [web-http-and-grpc.md](web-http-and-grpc.md) | concept | `axum`, `actix-web`, `rocket` and `warp` architectures compared; `reqwest` `Client` pooling (8-byte handle), `error_for_status()` and TLS; `tonic` + `prost` HTTP/2 gRPC with `tonic-build` | verified |
| [cli-tui-and-configuration.md](cli-tui-and-configuration.md) | concept | `clap` derive/builder APIs, `ValueEnum`, `env` fallbacks and `debug_assert()`; layered config with `figment` (provenance) and `config`; immediate-mode TUIs and raw-mode teardown with `ratatui` | verified |
| [tracing-and-observability.md](tracing-and-observability.md) | concept | `tracing` spans, events, `%`/`?` sigils and `#[instrument(skip(…))]`; `tracing-subscriber` `Registry`, `Layer`, `EnvFilter`/`Targets` and `fmt`; `tracing-opentelemetry` OTLP export and shutdown flush | verified |
| [databases-orms-and-pools.md](databases-orms-and-pools.md) | concept | `sqlx` (async raw SQL), `diesel` + `diesel-async` (`schema.rs` compile-time DSL), `sea-orm` (ActiveRecord over `sqlx`), `rusqlite` (`bundled`, WAL, `busy_timeout`, `spawn_blocking`), `deadpool` and `bb8` | verified |
| [parsing-text-time-and-data.md](parsing-text-time-and-data.md) | concept | Linear-time `regex` (`LazyLock`, `RegexSet`), zero-copy `winnow`/`nom`, DST-safe `jiff` vs `chrono`/`time`, `bytes::Bytes`, `rkyv` + `bytecheck`, `polars` `LazyFrame`, `uuid` v4/v7, `url` and `itertools` | verified |
| [tls-and-crypto-for-services.md](tls-and-crypto-for-services.md) | concept | `rustls` providers (aws-lc-rs vs ring), the two-provider panic, `builder_with_provider`, TLS 1.3/1.2 handshakes with ALPN and failures on unknown CA, name and ALPN; root stores; Argon2id timings; `subtle`; `getrandom`/`SysRng`; `jsonwebtoken` validation failures and algorithm confusion; `secrecy`/`zeroize` | verified |
| [gui-webassembly-and-embedded.md](gui-webassembly-and-embedded.md) | concept | `tauri` v2 capabilities/IPC, `egui` immediate mode, `bevy` parallel ECS, `wasm-bindgen` ABI bridge, `leptos` signals vs `dioxus` `rsx!`, and `embassy` zero-alloc `no_std` async tasks | verified |

## References
- [Overview](https://serde.rs/) — Serde, living. Backs: subtopic scope (serde).
- [Introduction](https://docs.rust-embedded.org/book/) — The Embedded Rust Book, Rust Embedded Working Group, living. Backs: subtopic scope (`no_std`).
- [Platform Support](https://doc.rust-lang.org/rustc/platform-support.html) — The rustc book, Rust project, living. Backs: subtopic scope (targets).
- [rustls](https://docs.rs/rustls/0.23.49/rustls/) — docs.rs, living. Backs: subtopic scope (TLS).

## Related
- `rust/index.md` — the Rust topic and its other subtopics.
- `rust/macros/procedural-macros.md` — how derive macros such as serde's work.
- `rust/unsafe/ffi-and-c-interop.md` — exporting functions to other languages.

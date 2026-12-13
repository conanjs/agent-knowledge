---
schema: topic-index/v1
kind: subtopic
topic: rust/project-structure
last-updated: 2026-12-13
---

# Project structure, Cargo and testing

How a Rust project is organised and built: packages, library and binary crates, the module tree, paths, visibility (`pub`, `pub(crate)`, `pub(super)`), `use` and re-exports; Cargo dependency requirements and resolution, `Cargo.lock`, workspaces, feature unification, build scripts, conditional compilation (`#[cfg]`, `#[cfg_attr]`, `cfg!`, `cfg_select!`, `--check-cfg`/`unexpected_cfgs`, `OUT_DIR` and `rerun-if-*`), profiles (`opt-level`, `lto`, `codegen-units`) with measured size and speed, `cargo install` and publishing; unit, integration, doc and property tests (proptest); and two how-tos: a grep-like command-line tool with exit codes and end-to-end tests, and a single-threaded HTTP/1.1 server on `std::net`. Consolidates the Rust Book chapters 7, 11, 12, 14 and 21.1. Also Cargo configuration files, environment variables and `--config`, the build cache, offline and vendored builds, and cross-compilation settings; the production test tools (cargo-nextest, insta snapshots, mockall, cargo-llvm-cov, testcontainers); and release builds for deployment (profile settings measured for size and build time, static C runtime, musl, cargo-chef Docker layers, distroless and scratch images, `cross`, cargo-dist, CI caching with rust-cache and sccache). Every behaviour ran on Rust 1.100.0 (edition 2024), except the Cargo configuration docs and the two docs added on 2026-12-12 (test tooling, release builds), which ran on Cargo and rustc 1.100.1 natively on Windows (scope and version added on 2026-12-04: the paragraph had not been updated when the Cargo configuration docs were added). Docker-based steps (cargo-chef images, distroless, `cross`, testcontainers) and coverage are described from their docs only. Not covered: `cargo new` and editions (`rust/fundamentals/`), the compiler's internal stages and compile-time measurement (`rust/performance/`), loom and Miri (`rust/concurrency/`, `rust/unsafe/`), argument-parsing crates.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [packages-crates-and-modules.md](packages-crates-and-modules.md) | concept | Packages and crates, the declared module tree and its files, paths, the two privacy rules, `pub(crate)`/`pub(super)`/`pub(in path)`, `use` scope, `pub use` re-exports, `#[path]`; E0603, E0616, E0451, E0364, E0583, E0761 reproduced | verified |
| [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) | concept | Caret requirements and resolution, workspaces sharing one lock file and `target/`, feature unification shown failing with `-p`, `build.rs`, profile defaults and a nine-profile size/speed table, `cargo install`, publishing | verified |
| [conditional-compilation-and-build-scripts.md](conditional-compilation-and-build-scripts.md) | concept | `#[cfg]` stripping vs `cfg!` type checking, `#[cfg_attr]`, `cfg_select!`, `--check-cfg` and `unexpected_cfgs`, `build.rs` `cargo::` protocol, `OUT_DIR` codegen, `rerun-if-*` caching, host-vs-target `CARGO_CFG_*` env vars | verified |
| [cargo-config-and-cross-compilation.md](cargo-config-and-cross-compilation.md) | reference | Where Cargo settings come from and which wins (six levels checked), merge and path rules, build keys, the four `rustflags` sources, `[env]` and `force`, `[target.<triple>]` linker and runner, variables for crates and build scripts, the 1.100 build-cache layout, offline builds, directory sources and `cargo vendor` | verified |
| [cargo-config-build-cache-deep-dive.md](cargo-config-build-cache-deep-dive.md) | deep-dive | The Windows lab behind the reference: a private `CARGO_HOME`, Cargo kept offline, precedence read back with `cargo metadata`, fingerprints including an always-Dirty case, the target-dir tree, a hand-made directory source vendored and tampered with, musl builds stopping at the missing target `std` (actual cross-builds not run); synthesized into `cargo-config-and-cross-compilation.md` | draft |
| [testing.md](testing.md) | concept | Unit, integration and doc tests, `should_panic`, `Result` tests, `#[ignore]`, filters, parallel threads and output capture flags, proptest shrinking an overflow to its boundary | verified |
| [test-tooling-nextest-insta-mockall.md](test-tooling-nextest-insta-mockall.md) | concept | cargo-nextest process-per-test (8 PIDs vs 1), retries marking a test flaky, fail-fast, `slice`/`hash` partitions and no doctests; the insta create/accept/diff/CI cycle with redactions; mockall expectation failures; cargo-llvm-cov coverage, its missing-component prompt and doctests; testcontainers with Redis (first pull vs warm start, `keep`, Docker unreachable) | verified |
| [release-builds-and-deployment.md](release-builds-and-deployment.md) | concept | Release profile settings measured on a TLS service binary (size and clean-build time), `+crt-static` on MSVC with its DLL imports; in Docker, musl and static glibc binaries on `scratch`, cargo-chef layer caching with distroless `cc` and `scratch` images, `cross` on Windows and its aarch64 image; cargo-dist, rust-cache and sccache from their docs | verified |
| [build-a-command-line-tool.md](build-a-command-line-tool.md) | how-to | A grep-like `seek` tool: `Config`, `search`, `run`, stderr errors, an env var switch, exit codes 0/1/2, broken-pipe handling, unit and end-to-end tests, install and uninstall | verified |
| [build-a-single-threaded-web-server.md](build-a-single-threaded-web-server.md) | how-to | A `TcpListener` server answering HTTP/1.1 with 200/404/405/400/505, request heads read to the empty line with a timeout and a 16 KiB cap, checked with `curl` from the host; why a slow page blocks the next client | verified |

## References
- [The Rust Programming Language](https://doc.rust-lang.org/book/) — Steve Klabnik, Carol Nichols, Chris Krycho and the Rust community, living. Backs: subtopic scope (chapters 7, 11, 12, 14, 21.1).
- [The Cargo Book](https://doc.rust-lang.org/cargo/) — Rust project, living. Backs: Cargo scope.

## Related
- `rust/learning-path.md` — where this subtopic sits in the learning order.
- `rust/fundamentals/` — toolchain, `cargo new` and editions.
- `rust/performance/` — the compiler pipeline and optimization.
- `testing/` — testing practice beyond one language.

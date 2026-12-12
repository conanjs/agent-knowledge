---
schema: topic-index/v1
kind: subtopic
topic: rust/best-practices
last-updated: 2026-12-11
---

# Rust best practices

96 practices for writing Rust, in ten small catalogs, each practice with the situation it applies to, what to prefer, when it matters, and its evidence: a run in this knowledge base's Rust 1.100.0 lab, a statement of the official docs or the project's source, or both. Two deep dives hold the labs behind the first eight catalogs: 56 experiments on memory, I/O, untrusted input, lints, dependencies and tests, and 21 synchronization programs for threads and Tokio tasks; the style-guide (`RB-N`) and error-handling (`RB-E`) catalogs carry their own Rust 1.100.0 lab in `research/rust/rust-expansion-2026-12-11/`. A how-to covers fuzzing with cargo-fuzz and running `unsafe` code under AddressSanitizer, ThreadSanitizer and Miri, on Linux and on Windows. These docs assume the language itself (taught in the other `rust/` subtopics, in the order of `rust/learning-path.md`) and link to those docs instead of repeating them. Not covered: web frameworks, GUI toolkits, embedded hardware access, and unsafe-code guidelines beyond `forbid(unsafe_code)` (see `rust/unsafe/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [code-style-and-naming.md](code-style-and-naming.md) | reference | Ten style-guide practices: RFC 430 casing and acronym Clippy config, module/enum stuttering, stable vs unstable `rustfmt.toml` keys and style edition 2024, explicit imports, consistent module file layout, `let … else` and `let` chains, `matches!`, inline format args and literals, the `unreachable_pub` vs `redundant_pub_crate` conflict, `#[rustfmt::skip]` and `let _ =` guard drops (`RB-N`) | verified |
| [error-handling-and-panics.md](error-handling-and-panics.md) | reference | Nine error and panic practices: boxing large `Result` errors, lazy `*_else` fallbacks and `or_fun_call`, banning `unwrap`/indexing on fallible paths, preserving `Error::source()`, matching `io::ErrorKind` over `Display` text, not leaking dependency errors in public enums, guarding `Drop` with `thread::panicking()`, `panic = "abort"` effects, side-effect-free `debug_assert!` (`RB-E`) | verified |
| [memory-and-allocation.md](memory-and-allocation.md) | reference | Nine practices on hidden allocations: `clone_from`, `write!` into a `String`, in-place filtering, `collect` size hints, `vec![0; n]`, `Arc<str>`, boxing large variants, `sort_unstable`, and why `to_string` against `to_owned` no longer matters (`RB-M`) | verified |
| [io-files-and-processes.md](io-files-and-processes.md) | reference | Eleven practices for stdout, files and child processes: `BufWriter` and flushing it, `BufReader`, whole-file reads, `flush` against `sync_all`, atomic replace with `rename`, `create_new`, `io::copy`, exit statuses and zombies (`RB-I`) | verified |
| [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md) | reference | Ten practices for hostile input and credentials: capped pre-allocation, `try_reserve` under overcommit, `take` limits, nesting depth, path components, commands without a shell, redacted `Debug`, overflow checks, `forbid(unsafe_code)`, hashers (`RB-S`) | verified |
| [lints-formatting-and-ci.md](lints-formatting-and-ci.md) | reference | Ten practices for `[lints]` and `[workspace.lints]`, priorities, `restriction`, `#[expect]`, `--all-targets`, `build.warnings` instead of `deny(warnings)`, MSRV-aware Clippy, `fmt --check`, rustdoc links, Cargo's unused-dependency lint (`RB-L`) | verified |
| [dependencies-and-releases.md](dependencies-and-releases.md) | reference | Seven practices for `--locked`, a tested `rust-version`, `dep:` features, advisory scans with cargo-deny, `cargo install` and its lock file, minimal versions, `#[non_exhaustive]` from the first release (`RB-D`) | verified |
| [tests-and-documentation.md](tests-and-documentation.md) | reference | Eight practices: `#[track_caller]` helpers, compile-time size and `Send`/`Sync` checks, `compile_fail` codes checked only on nightly, `?` in doctests, tested READMEs, `# Errors`/`# Panics`, paused Tokio time, coverage (`RB-T`) | verified |
| [threads-and-locks.md](threads-and-locks.md) | reference | Thirteen practices for OS threads: bounded channels, multi-consumer queues, `Barrier`, `Condvar` queues, read-mostly configuration, per-thread counters and false sharing, `Mutex` against `RwLock`, sharded maps, parking_lot, rayon, `available_parallelism`, blocking instead of spinning, no callbacks under a lock (`RB-C`) | verified |
| [async-tasks-and-coordination.md](async-tasks-and-coordination.md) | reference | Nine practices for Tokio: concurrency caps, `Notify`, graceful shutdown with `CancellationToken` and `TaskTracker`, std `Mutex` against tokio `Mutex` against actors, `RwLock` order, `MissedTickBehavior`, `block_in_place`, tracing spans, bounded channels (`RB-A`) | verified |
| [fuzzing-and-sanitizers.md](fuzzing-and-sanitizers.md) | how-to | Fuzz a parser with cargo-fuzz (capped runs, crash files, `tmin`, a corpus and a dictionary, `cmin`), then run `unsafe` code under AddressSanitizer, ThreadSanitizer with `-Zbuild-std` (inside Docker, with one added seccomp rule for `personality(ADDR_NO_RANDOMIZE)`), and Miri; what each report prints, and which tools work on Windows (MSVC): only ASan, and `cargo fuzz` saves no crash file for a panic | verified |
| [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) | deep-dive | The 56 experiments behind the first six catalogs (most on arm64, a crash test, overcommit modes and dependency tools on x86-64), with every script, command and raw output, the mechanism and source of each, and the advice the lab overturned; synthesized into the six catalogs above | verified |
| [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) | deep-dive | The 21 synchronization programs behind the thread and async catalogs: six coordination shapes, a decision map, documented semantics, nine-round timings with paired win counts on arm64 and on an x86-64 quiet pass, a graceful-shutdown timeline; synthesized into `threads-and-locks.md` and `async-tasks-and-coordination.md` | verified |

## References
- [Rust API Guidelines](https://rust-lang.github.io/api-guidelines/) — Rust project, living. Backs: subtopic scope (public API practice).
- [The Rust Performance Book](https://nnethercote.github.io/perf-book/) — Nicholas Nethercote and others, living. Backs: subtopic scope (performance practice).
- [The Cargo Book](https://doc.rust-lang.org/cargo/) — Rust project, living. Backs: subtopic scope (lints, dependencies, releases).
- `linux/lab-setup.md` — the `rustlab:1` image the labs extend.

## Related
- `rust/learning-path.md` — where the language is taught, before these practices.
- `rust/design-patterns/` — idioms, the API Guidelines and type-driven design.
- `rust/performance/` — zero-cost abstractions, benchmarking and compile times.
- `javascript/best-practices/` — the same kind of catalogs for JavaScript and TypeScript.

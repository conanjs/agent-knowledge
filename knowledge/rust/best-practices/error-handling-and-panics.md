---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust and Cargo 1.100.0 (edition 2024), Clippy 0.1.100 (Windows 11 x64 native lab of 2026-12-11)", "The Rust Standard Library, Clippy lints for Rust 1.100.0, The Cargo Book, the Rust API Guidelines and RFC 1977"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, best-practices, errors, panics, result-large-err, unwrap-or-else, unwrap-used, error-source, io-error-kind, drop-panic, panic-abort, catch-unwind, debug-assert]
ranked-sources: true
---

# Rust best practices: error handling and panics

## Summary
**TL;DR:** Nine practices for avoiding hidden stack bloat, wasted work, lost causes and unrecoverable process aborts in Rust error handling. Three lab findings catch teams off guard: an unboxed 260-byte error variant inflated `Result<u64, BigError>` to 264 bytes on every `Ok` return where `Box<BigError>` kept it at 16 bytes ✅[^lab]; `opt.unwrap_or(expensive())` ran `expensive()` even on `Some`, and Clippy's `or_fun_call` did **not** flag it by default because it sits in `nursery` ✅[^lab] ✅[^clippy-lints]; and a panic inside `Drop` while already unwinding bypassed `catch_unwind` and aborted the process (`0xC0000409` on Windows), which `if std::thread::panicking()` prevented ✅[^lab] ✅[^panicking].
**Use this when:** you design error enums, tune hot paths returning `Result`, choose between `unwrap`, `expect` and `?`, configure `panic = "abort"`, write `Drop` implementations, or set up Clippy error-handling lints.
**Not this doc:** `panic!` vs `Result`, `?` and `main` return types → `rust/errors/panic-result-and-error-propagation.md`; `std::error::Error`, `thiserror` and `anyhow` mechanics → `rust/errors/error-types-thiserror-and-anyhow.md`; library-versus-application error design across languages → `error-handling/library-vs-application-errors.md`; integer overflow checks and untrusted-input limits → [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md).

## Scope
Nine practices, `RB-E1` to `RB-E9`, checked on 2026-12-11 natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with `rustc 1.100.0`, `cargo 1.100.0` (edition 2024) and `clippy 0.1.100` ✅[^lab]. Exit code `0xC0000409` (`-1073740791`) is the Windows MSVC fast-fail abort code (on Linux the equivalent abort raises `SIGABRT`, exit 134); the language semantics (unwinding vs aborting, double-panic abort, `debug_assert!` elision) are platform-independent per the Rust documentation.

How to read **Applies**: `always` (default choice in every crate), `hot path` (functions called frequently where stack size or wasted fallback calls matter), `library` (crates with downstream SemVer callers), `production` (services or daemons where an unexpected panic takes down workers or requests).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Stack-inflated `Result` | A `Result<T, E>` whose `Err` variant is huge, forcing every `Ok(T)` return to carry the extra bytes on the stack | Delivering a postcard inside a freight crate just in case it needs to carry an engine block back |
| Eager fallback | Passing a function call directly to `.unwrap_or(f())`, so `f()` runs even when the `Option` is `Some` | Cooking a backup dinner before checking whether the main dish burned |
| Double panic | A second panic thrown inside `Drop` while the thread is already unwinding from a first panic, which aborts the process | The fire extinguisher exploding while putting out a fire |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Libraries expose typed enums (`thiserror`), applications use `anyhow` + `.context(…)` | `rust/errors/error-types-thiserror-and-anyhow.md` |
| Lowercase error messages without trailing punctuation; return inner error from `source()` or print it in `Display`, never both | `rust/errors/error-types-thiserror-and-anyhow.md` |
| `#[non_exhaustive]` on public enums before 1.0 | [dependencies-and-releases.md](dependencies-and-releases.md) (`RB-D7`) |
| `BufWriter::flush()` because `Drop` ignores I/O errors | [io-files-and-processes.md](io-files-and-processes.md) (`RB-I2`) |
| A `Drop` that panics while the thread is already unwinding aborts the process (the mechanism) | `rust/errors/panic-result-and-error-propagation.md` (Edge cases), `rust/smart-pointers/box-deref-and-drop.md` (Edge cases); `RB-E7` below adds only the `thread::panicking()` guard and the Windows evidence |
| `panic = "abort"` runs no `Drop` and cannot be caught by `catch_unwind`; its binary-size gain | `rust/errors/panic-result-and-error-propagation.md` (Edge cases, Trade-offs); `RB-E8` below adds only the Windows exit code and when to choose it |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-E1` | `Result<u64, BigError>` where `BigError` holds large fields or buffers | Box the large error payload (`Box<BigError>` or boxed variant fields) so every `Ok` return stays small | always, hot path | `size_of::<Result<u64, BigError>>()` was 264 bytes vs 16 bytes for `Result<u64, Box<BigError>>`; `clippy::result_large_err` warned by default ✅[^lab] ✅[^clippy-lints] |
| `RB-E2` | `opt.unwrap_or(compute())` or `opt.ok_or(build_err())` | Use lazy `.unwrap_or_else(\|\| …)` / `.ok_or_else(\|\| …)` (or `.unwrap_or_default()`) whenever the fallback allocates or computes | hot path, always | On `Some("present")`, `eager_fallback` called `expensive_default()` 1 time while `lazy_fallback` called it 0 times; `clippy::or_fun_call` did not fire by default and required `-W clippy::or_fun_call` ✅[^lab] ✅[^clippy-lints] |
| `RB-E3` | `.unwrap()`, bare `slice[i]`, or unexplained `.expect("")` in request or parser paths | Return `Result`/`Option`, use `.get(i)` / `split_first()` / `checked_*`, reserve `.expect("invariant")` for true bugs, and enable `unwrap_used` / `indexing_slicing` in production crates | production | `-W clippy::unwrap_used -W clippy::expect_used -W clippy::indexing_slicing` flagged `opt.unwrap()`, `opt.expect("must exist")` and `xs[0]` ✅[^lab] ✅[^clippy-lints] |
| `RB-E4` | `.map_err(\|e\| format!("…: {e}"))` into `String`, or `let _ = fallible_op();` | Preserve the underlying error via `Error::source()` instead of stringifying; handle or explicitly log discarded `Result`s (`clippy::let_underscore_must_use`) | always | `WrapperError` kept `source() == Some(ParseIntError)` and succeeded on `downcast_ref::<ParseIntError>()`, whereas `parse_stringified` left only a flat `String`; `-W clippy::let_underscore_must_use` flagged `let _ = std::fs::remove_file(…)` ✅[^lab] ✅[^error-trait] |
| `RB-E5` | `err.to_string().contains("No such file")` | Match on typed error variants or `std::io::Error::kind()` (`io::ErrorKind::NotFound`), never on `Display` text | always | On Windows, `File::open` on a missing path returned `ErrorKind::NotFound` with OS text `"The system cannot find the file specified. (os error 2)"`, not POSIX `"No such file or directory"` ✅[^lab] ✅[^error-kind] |
| `RB-E6` | `pub enum LibError { Http(#[from] dep::Error) }` exposing a third-party crate's error type directly | Wrap or hide third-party error types behind an opaque struct or private inner enum so bumping the dependency's major version does not break your public SemVer | library | A crate whose types appear in your public API is a public dependency ✅[^api-stable], and bumping a public dependency's version is a breaking change of your own crate ✅[^rfc-1977] |
| `RB-E7` | A `Drop` implementation that calls `unwrap()`, `assert!` or `panic!` | Never panic unconditionally in `Drop`; guard any invariant check with `if std::thread::panicking()` so cleanup during an unwind cannot abort the process | always | Without the guard, panicking in `Drop` during an unwind bypassed `catch_unwind` and aborted (`0xC0000409`); with `if std::thread::panicking()`, `catch_unwind` recovered cleanly (exit 0) ✅[^lab] ✅[^panicking] |
| `RB-E8` | Setting `panic = "abort"` in `[profile.release]` while relying on `Drop` cleanup or `catch_unwind` isolation | Choose `panic = "abort"` only where no `Drop` cleanup or `catch_unwind` isolation is needed (mechanism: `rust/errors/panic-result-and-error-propagation.md`) | production | With default `panic=unwind`, `DropProbe` ran and `catch_unwind` returned `Err` (exit 0); with `-C panic=abort`, `DropProbe` did not run and the process aborted (`0xC0000409`) ✅[^lab] ✅[^catch-unwind] |
| `RB-E9` | Side effects or security checks inside `debug_assert!`, or `_ => unreachable!()` on an enum `match` | Keep `debug_assert!` strictly side-effect-free for expensive dev-only invariants; use `assert!` for must-hold checks and exhaustive `match` arms instead of `_ => unreachable!()` | always | `debug_assert!({ ran = true; true })` set `ran=true` in dev and `ran=false` in `--release` ✅[^lab] ✅[^debug-assert] |

## Lookup notes

### `RB-E1` Box large error types so `Ok` stays fast
**Prefer:**
```rust
pub struct ParseError(Box<ParseErrorInner>);
// or box the rare large field inside the enum variant:
pub enum LoadError {
    Io(std::io::Error),
    Detailed(Box<DetailedContext>),
}
```
**Why:** Every `Result<T, E>` takes `max(size_of::<T>(), size_of::<E>())` plus discriminant/padding on the stack, so a large `E` forces larger copies on every `Ok` return ✅[^clippy-lints]. Clippy's `result_large_err` (group `perf`) warns by default when `E` exceeds its threshold (`large-error-threshold`, 128 bytes by default) ✅[^clippy-lints] ✅[^lab].
**Evidence:** `BigError` with an inline `[u8; 256]` field made `size_of::<Result<u64, BigError>>()` **264 bytes**, while `Result<u64, Box<BigError>>` was **16 bytes**; default `cargo clippy` emitted both `clippy::large_enum_variant` and `clippy::result_large_err` ✅[^lab].
**Exceptions:** Tiny stack-only error types (such as a 1–2 word enum or `io::Error`, which already boxes its custom payloads internally).

### `RB-E2` Lazy `*_else` fallbacks, and why `or_fun_call` is easy to miss
**Prefer:** `opt.unwrap_or_else(expensive_default)` · `opt.ok_or_else(|| MyError::Missing(key.to_owned()))` · `opt.unwrap_or_default()`.
**Avoid:** `opt.unwrap_or(expensive_default())` · `opt.ok_or(MyError::Missing(key.to_owned()))`.
**Why:** Arguments to `unwrap_or` and `ok_or` are evaluated before the call, even when the `Option` is `Some` or the `Result` is `Ok` ✅[^option].
**Evidence:** On `Some("present")`, `opt.unwrap_or(expensive_default())` incremented `CALLS` to `1`, whereas `opt.unwrap_or_else(expensive_default)` left `CALLS` at `0` ✅[^lab]. Notably, default `cargo clippy` did **not** warn on `opt.unwrap_or(expensive_default())` in Clippy 0.1.100 because `or_fun_call` is in the allow-by-default `nursery` group; passing `-W clippy::or_fun_call` flagged it and suggested `unwrap_or_else(expensive_default)` ✅[^lab] ✅[^clippy-lints].
**Exceptions:** Passing an already-computed local variable or a trivial constant (`opt.unwrap_or(0)`): no closure is needed.

### `RB-E3` Ban silent `unwrap()` and unchecked indexing on fallible paths
**Prefer:**
```toml
# workspace or production crate Cargo.toml
[lints.clippy]
unwrap_used = "warn"
indexing_slicing = "warn"
```
Use `slice.get(i)`, `slice.split_first()`, `checked_add`, `?` propagation, and `expect("invariant: …")` only when the caller has already proven the condition cannot fail.
**Why:** Both `unwrap()` and `slice[i]` panic on bad input, crashing a thread or worker task. Clippy's `unwrap_used`, `expect_used` and `indexing_slicing` live in `restriction` (allow-by-default), so crates must enable the ones they want individually ([lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L3`) ✅[^clippy-lints].
**Evidence:** `-W clippy::unwrap_used -W clippy::expect_used -W clippy::indexing_slicing` flagged `opt.unwrap()`, `opt.expect("must exist")` and `xs[0]` (suggesting `.get(n)`) ✅[^lab].
**Exceptions:** Unit tests (`#[cfg(test)]`) where panicking on an unexpected `Err` or `None` is the desired test failure; allow the lint on test code or put `#[expect(clippy::unwrap_used, reason = "…")]` where a check is provably redundant.

### `RB-E4` Keep the error chain intact; do not silently discard `Result`s
**Prefer:** Wrap lower-level errors in a struct or enum that returns them from `Error::source()` (or use `anyhow::Context` in binaries), and explicitly log or handle discarded `Result`s.
**Avoid:** `.map_err(|e| format!("invalid port: {e}"))` into `Result<T, String>`, or bare `let _ = fs::remove_file(path);`.
**Why:** Converting an error to a `String` discards its type and `source()` chain, preventing callers from inspecting `io::ErrorKind`, matching variants or downcasting ✅[^error-trait]. Writing `let _ = …` silences `unused_must_use` without explaining why failure does not matter.
**Evidence:** `parse_typed("abc")` preserved `source() == Some("invalid digit found in string")` and `downcast_ref::<ParseIntError>().is_some() == true`, whereas `parse_stringified("abc")` returned only a flat `String`; `-W clippy::let_underscore_must_use` flagged `let _ = std::fs::remove_file(…)` with `note: type is std::result::Result` ✅[^lab].

### `RB-E5` Match on `ErrorKind` or typed variants, never `Display` strings
**Prefer:** `if err.kind() == io::ErrorKind::NotFound { … }`.
**Avoid:** `if err.to_string().contains("No such file") { … }`.
**Why:** `std::io::ErrorKind` provides portable categories across operating systems ✅[^error-kind], whereas `Display` strings vary by OS, locale and crate version.
**Evidence:** Opening a nonexistent file on Windows 11 x64 produced `kind = NotFound` with `Display = "The system cannot find the file specified. (os error 2)"` — a substring check for POSIX `"No such file or directory"` would silently fail ✅[^lab].

### `RB-E6` Do not leak third-party error types in public library enums
**Prefer:** Keep third-party errors inside a private inner enum or wrap them in an opaque `pub struct Error { kind: ErrorKind, source: Option<Box<dyn std::error::Error + Send + Sync>> }` so callers match on your `Error::kind()` instead of importing the dependency's error type.
**Why:** The Rust API Guidelines call a crate whose types are used in your public API a public dependency, and a crate cannot be stable (1.0 or later) unless its public dependencies are ✅[^api-stable]. RFC 1977 states that bumping a public dependency's version is a breaking change of your own crate ✅[^rfc-1977], so an upgrade of that dependency to a new major version breaks every downstream user.
**Evidence:** Documentation only (Rust API Guidelines C-STABLE, RFC 1977) ✅[^api-stable] ✅[^rfc-1977]. (The Cargo Book's SemVer compatibility page, cited here before 2026-12-12, does not discuss public dependencies.)
**Exceptions:** Crates whose entire purpose is extending a specific dependency (such as an integration adapter crate) may deliberately re-export that dependency's error types.

### `RB-E7` Never double-panic inside `Drop`
**Prefer:**
```rust
impl Drop for Guard {
    fn drop(&mut self) {
        if std::thread::panicking() {
            // Already unwinding: log or ignore instead of panicking again.
            return;
        }
        self.verify_clean_state();
    }
}
```
**Why:** Why a second panic during unwinding aborts is explained in `rust/errors/panic-result-and-error-propagation.md` (Edge cases). What this practice adds: `std::thread::panicking()` reports whether the current thread is unwinding, and std suggests checking it in `drop` ✅[^panicking]; the abort is not an unwinding panic, so `catch_unwind` cannot stop it ✅[^catch-unwind].
**Evidence:** Running `lab_errors double-panic-abort` printed `first panic`, then `panic inside Drop` with a full backtrace, skipped the line after `catch_unwind`, and aborted with exit code `-1073740791` (`0xC0000409`) ✅[^lab]. Running `lab_errors double-panic-guarded` printed `drop: thread already panicking, skipping panic`, `catch_unwind recovered: is_err=true`, and exited `0` ✅[^lab].

### `RB-E8` Understand the trade-offs of `panic = "abort"`
**Why:** The mechanism (no unwinding, no `Drop`, nothing for `catch_unwind` to catch) is in `rust/errors/panic-result-and-error-propagation.md` (Edge cases); in short, `catch_unwind` catches only unwinding panics ✅[^catch-unwind] and `panic = "abort"` terminates the process on panic ✅[^profiles].
**Evidence:** On the same `catch_unwind` + `DropProbe` code: default `panic=unwind` printed `DropProbe dropped`, `catch_unwind returned is_err=true`, and exited `0`; rebuilding with `RUSTFLAGS="-C panic=abort"` did **not** print `DropProbe dropped`, never returned from `catch_unwind`, and aborted with exit code `-1073740791` (`0xC0000409`) ✅[^lab].
**Exceptions:** Small CLI binaries, embedded `no_std` firmware and WebAssembly targets often choose `panic = "abort"` to shrink binary size when cleanup-on-panic and panic isolation are not needed (`rust/project-structure/cargo-workspaces-features-and-profiles.md`).

### `RB-E9` Side-effect-free `debug_assert!` and exhaustive `match`
**Prefer:** `assert!(len <= MAX)` for invariants that must hold in production; `debug_assert!(is_sorted(&items))` only for pure, expensive sanity checks; exhaustive `match` arms without `_ => unreachable!()` on closed enums.
**Why:** A `debug_assert!` is always type-checked, but an optimized build does not execute it unless `-C debug-assertions` is passed ✅[^debug-assert]; Cargo turns `debug-assertions` off in the `release` profile by default ✅[^profiles]. Code inside it therefore still has to compile, while its side effects vanish in release. Replacing `_ => unreachable!()` with explicit arms makes the compiler report any new variant added later.
**Evidence:** `debug_assert!({ ran = true; true })` printed `debug_assert side effect ran=true` in `cargo run` and `debug_assert side effect ran=false` in `cargo run --release` ✅[^lab].

## Takeaways
- Box large error payloads so `Result<T, E>` stays small on every `Ok` return; watch `clippy::result_large_err` ✅[^lab] ✅[^clippy-lints]. [rule-candidate]
- Use `.unwrap_or_else` / `.ok_or_else` for non-trivial fallbacks and enable `clippy::or_fun_call` explicitly if you want Clippy to enforce it ✅[^lab]. [rule-candidate]
- Match on typed errors or `io::ErrorKind`, preserve `Error::source()` instead of stringifying, and avoid exposing dependency error types in public library enums ✅[^lab] ✅[^error-kind] ✅[^rfc-1977]. [rule-candidate]
- Never panic unconditionally inside `Drop`; guard cleanup assertions with `std::thread::panicking()` ✅[^lab] ✅[^panicking]. [rule-candidate]
- Never put side effects or security invariants inside `debug_assert!` ✅[^lab] ✅[^debug-assert]. [rule-candidate]

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `lab_errors/` and captured output (`out/lab_errors.txt`), plus the Clippy 0.1.100 lint-group listing `out/clippy_groups_1.100.0.txt` (2026-12-12, same toolchain) for which group each cited lint is in, run on 2026-12-11 natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with `rustc 1.100.0`, `cargo 1.100.0` and `clippy 0.1.100`. Programs and outputs: [`research/rust/rust-expansion-2026-12-11/`](../../../research/rust/rust-expansion-2026-12-11/README.md). [^lab]
- [Clippy Lints, Rust 1.100.0](https://clippy.rust-lang.org/rust-1.100.0/index.html) — Clippy project, 2026. Rank 1. Backs: Summary, Catalog `RB-E1`–`RB-E3`, Lookup notes `RB-E1`–`RB-E3`, Takeaways (`result_large_err`, `or_fun_call`, `unwrap_used`, `expect_used`, `indexing_slicing`, `let_underscore_must_use`). [^clippy-lints]
- [Enum `std::option::Option`](https://doc.rust-lang.org/std/option/enum.Option.html) — Rust standard library docs, living. Rank 1. Backs: Lookup notes `RB-E2` (`unwrap_or` eager evaluation vs `unwrap_or_else`). [^option]
- [Trait `std::error::Error`](https://doc.rust-lang.org/std/error/trait.Error.html) — Rust standard library docs, living. Rank 1. Backs: Catalog `RB-E4`, Lookup notes `RB-E4` (`source()` chain and downcasting). [^error-trait]
- [Enum `std::io::ErrorKind`](https://doc.rust-lang.org/std/io/enum.ErrorKind.html) — Rust standard library docs, living. Rank 1. Backs: Catalog `RB-E5`, Lookup notes `RB-E5`, Takeaways. [^error-kind]
- [Function `std::thread::panicking`](https://doc.rust-lang.org/std/thread/fn.panicking.html) — Rust standard library docs, living. Rank 1. Backs: Summary, Catalog `RB-E7`, Lookup notes `RB-E7`, Takeaways. [^panicking]
- [Function `std::panic::catch_unwind`](https://doc.rust-lang.org/std/panic/fn.catch_unwind.html) — Rust standard library docs, living. Rank 1. Backs: Catalog `RB-E8`, Lookup notes `RB-E7`, `RB-E8`. [^catch-unwind]
- [Macro `std::debug_assert`](https://doc.rust-lang.org/std/macro.debug_assert.html) — Rust standard library docs, living. Rank 1. Backs: Catalog `RB-E9`, Lookup notes `RB-E9`, Takeaways. [^debug-assert]
- [Profiles](https://doc.rust-lang.org/cargo/reference/profiles.html) — The Cargo Book, Rust project, living. Rank 1. Backs: Lookup notes `RB-E8`, `RB-E9` (`panic = "abort"` and `debug-assertions` defaults). [^profiles]
- [Necessities (C-STABLE)](https://rust-lang.github.io/api-guidelines/necessities.html) — Rust API Guidelines, Rust project, living. Rank 1. Backs: Catalog `RB-E6`, Lookup notes `RB-E6` (public dependencies are crates whose types appear in the public API). [^api-stable]
- [RFC 1977: public & private dependencies](https://rust-lang.github.io/rfcs/1977-public-private-dependencies.html) — Rust project, 2017. Rank 1. Backs: Catalog `RB-E6`, Lookup notes `RB-E6`, Takeaways (bumping a public dependency's version breaks your crate). [^rfc-1977]

## Related
- `rust/errors/panic-result-and-error-propagation.md` — `panic!` vs `Result`, `?` and exit codes.
- `rust/errors/error-types-thiserror-and-anyhow.md` — `Error::source()`, `thiserror` and `anyhow`.
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — configuring `[workspace.lints]` and picking `restriction` lints.
- [memory-and-allocation.md](memory-and-allocation.md) — `RB-M7` boxing large enum variants in general.
- `error-handling/library-vs-application-errors.md` — library vs application error boundaries across languages.

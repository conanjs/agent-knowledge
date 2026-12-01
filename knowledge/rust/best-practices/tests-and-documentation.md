---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust and Cargo 1.100.0, rustc 1.102.0-nightly of 2026-11-23 for the nightly doctest check (lab of 2026-12-01)", "tokio 1.54.1 with the test-util feature", "Clippy 0.1.100"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [rust, best-practices, testing, track_caller, static-assertions, send-sync, doctests, compile_fail, readme, errors-section, panics-section, tokio-test, paused-time, coverage, instrument-coverage, nextest]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: tests and documentation

## Summary
**TL;DR:** Eight practices that make tests point at the right line, turn type properties into compile errors, and keep documentation examples true. `#[track_caller]` on an assertion helper moved the failure report from the helper to the test that called it ✅[^lab]; a `const` assertion and a `Send + Sync` check failed the build when a field changed the type ✅[^lab]. Doctests catch a wrong README ✅[^lab], but `compile_fail` blocks check their error code only on nightly: on stable 1.100 a block that failed for a typo passed ✅[^lab]. Tokio's paused clock ran a one-hour timeout in 35 µs ✅[^lab].
**Use this when:** you write test helpers, guard a type's size or thread-safety, write doc examples, test code with timers, or set up coverage.
**Not this doc:** unit, integration and doc tests, filters, `should_panic`, proptest → `rust/project-structure/testing.md`; doc-comment conventions across languages → `code-documentation/doc-comments.md`; benchmarking → `rust/performance/zero-cost-abstractions-and-optimization.md`; the lab → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.6.

## Scope
Eight practices, `RB-T1` to `RB-T8`, run with Rust 1.100.0 and, for `RB-T3`, with nightly 1.102.0 of 2026-11-23 ✅[^lab].

How to read **Applies**: `always` (every test suite), `library` (crates with a public API), `async` (code using Tokio timers).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Doctest | A code block in a doc comment that `cargo test` compiles and runs | A recipe card the kitchen cooks before printing it |
| Static assertion | A check the compiler evaluates, failing the build instead of a test | A door that will not close on a misfitting part |
| Paused clock | A test runtime whose time moves only when every task is waiting | Fast-forwarding a film to the next scene with action |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-T1` | An assertion helper (`assert_close`, `assert_valid`) called from many tests | Put `#[track_caller]` on it | always | Failure reported at the caller's line 95 instead of the helper's line 91 ✅[^lab] ✅[^track-caller] |
| `RB-T2` | A type whose size or `Send`/`Sync`-ness others rely on | `const _: () = assert!(size_of::<T>() == N);` and a `fn is_send_sync<T: Send + Sync>() {}` call | library | A grown type: `E0080`; an `Rc` field: `E0277` naming the field ✅[^lab]; the API Guidelines suggest the `Send`/`Sync` test ✅[^api-interop] |
| `RB-T3` | `compile_fail` doctests guarding an API | Run doctests on nightly in CI too | library | Stable passed a block failing on a typo and one with the wrong `E` code; nightly failed the wrong code ✅[^lab] |
| `RB-T4` | A doctest that uses `?` | End it with `Ok::<(), ErrorType>(())` (hidden with `#` if wanted) | always | Without it: `E0277`; with it: passed ✅[^lab] ✅[^doctests] |
| `RB-T5` | Examples in `README.md` that nobody runs | `#![doc = include_str!("../README.md")]` in `lib.rs` | library | A README asserting `2 + 2 == 5` failed `cargo test --doc` ✅[^lab] ✅[^doc-attr] |
| `RB-T6` | Public functions that return `Result` or can panic, documented without saying when | `# Errors` and `# Panics` sections; Clippy `missing_errors_doc`, `missing_panics_doc` | library | Both lints fired ✅[^lab]; the API Guidelines ask for both sections ✅[^api-docs] |
| `RB-T7` | Tests that sleep for real seconds or race real timers | `#[tokio::test(start_paused = true)]` | async | A 3,600 s timeout fired after 35 µs; a real 2 s sleep took 2.0055 s ✅[^lab] ✅[^tokio-pause] |
| `RB-T8` | Coverage set up by guessing file paths, or `cargo nextest` as the only test command | `-C instrument-coverage` with paths read from Cargo's output; `cargo test --doc` next to nextest | always | The test binary was under `target/debug/build/…/out/` in Cargo 1.100 ✅[^lab]; nextest does not run doctests ✅[^nextest] |

## Lookup notes
### `RB-T1` Report the caller's line
**Prefer:**
```rust
#[track_caller]
fn assert_close(a: f64, b: f64) {
    assert!((a - b).abs() < 1e-9, "{a} is not close to {b}");
}
```
**Why:** `#[track_caller]` lets the code inside the function see the location of its caller ✅[^track-caller], and `assert!` uses that location in its panic message ✅[^lab]. **Evidence:** "panicked at src/lib.rs:95:9" (the test) with the attribute, "src/lib.rs:91:45" (the helper) without ✅[^lab]. **Exceptions:** none found in test code.

### `RB-T2` Make the compiler guard the type
**Prefer:**
```rust
const _: () = assert!(std::mem::size_of::<Id>() == 8, "Id must stay 8 bytes");
#[allow(dead_code)]
fn handle_is_send_sync() { fn check<T: Send + Sync>() {} check::<Handle>(); }
```
**Why:** both run at compile time, so a change that breaks the property fails `cargo build`, not a test someone may skip ✅[^lab]. The Rust API Guidelines propose the `Send`/`Sync` form to catch regressions ✅[^api-interop]. **Evidence:** a feature adding a field: `error[E0080]: evaluation panicked: Id must stay 8 bytes`; a feature adding `Rc<String>`: `error[E0277]: Rc<String> cannot be sent between threads safely` with "required by this field" ✅[^lab]. **Exceptions:** sizes differ between targets (32-bit, 64-bit); write the assertion per target with `#[cfg(target_pointer_width = "64")]`.

### `RB-T3` `compile_fail` checks the error code only on nightly
**Why:** the rustdoc book documents `compile_fail` as "the compilation should fail" ✅[^doctests], and documents the `E0xxx` suffix only as a nightly feature, saying that on stable such a block is "interpreted as plain text" ✅[^rustdoc-unstable]; on stable 1.100.0 blocks tagged `compile_fail,E0xxx` still ran as `compile_fail` and their error code was ignored ✅[^lab], while a block tagged `E0308,compile_fail` (code first) was not run at all, the "plain text" case ✅[^lab]. **Evidence:** four `compile_fail` blocks on stable 1.100.0 all passed: the intended one, one that failed only because of a typo (`Conn::neww`), and two with error codes, one of them wrong (`E0308` on an `E0599` error); nightly reported "Some expected error codes were not found: [\"E0308\"]" ✅[^lab]. **Exceptions:** none; a block that fails for the wrong reason documents nothing, and nightly notices it only when the block declares an error code.

### `RB-T4` `?` in doctests
**Prefer:**
````rust
/// ```
/// let port: u16 = "8080".parse()?;
/// assert_eq!(port, 8080);
/// # Ok::<(), std::num::ParseIntError>(())
/// ```
````
**Why:** rustdoc wraps the example in a function; with a final `Ok::<(), E>(())` it can infer a `Result` return type ✅[^doctests]. The doctest basics are in `rust/project-structure/testing.md`; this practice adds the measured error. **Evidence:** without that line, `E0277`: "the `?` operator can only be used in a function that returns `Result` or `Option`"; with it, the test passed ✅[^lab].

### `RB-T5` Test the README
**Why:** `#[doc = include_str!(…)]` includes a file as documentation ✅[^doc-attr], so its Rust code blocks become doctests ✅[^lab]. **Evidence:** a README with `assert_eq!(testlab::add(2, 2), 5)` failed with "left: 4, right: 5" at `src/../README.md:5` ✅[^lab]. **Exceptions:** a README written for a website may need `ignore` or `text` on blocks that are not Rust.

### `RB-T6` Say when it fails and when it panics
**Why:** the Rust API Guidelines ask for an "Errors" section on functions that return errors and a "Panics" section on those that can panic ✅[^api-docs]. **Evidence:** Clippy's pedantic `missing_errors_doc` and `missing_panics_doc` fired on a `Result`-returning function and on one calling `unwrap()` ✅[^lab]. Turning them on for a workspace: [lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L1`.

### `RB-T7` Paused time for timer tests
**Why:** when time is paused and the runtime has nothing to do, it advances the clock to the next timer ✅[^tokio-pause]; `start_paused` needs the `test-util` feature ✅[^tokio-test]. **Evidence:** `timeout(3600 s, pending())` returned `Err` after 34.8 µs of wall time; `sleep(2 s)` with the real clock took 2.0055 s ✅[^lab]. **Exceptions:** pausing time requires the `current_thread` runtime, which is the default of `#[tokio::test]` ✅[^tokio-pause].

### `RB-T8` Coverage and test runners
**Prefer:**
```sh
RUSTFLAGS="-C instrument-coverage" LLVM_PROFILE_FILE="cov/%p-%m.profraw" cargo test 2>&1 | tee run.txt
llvm-profdata merge -sparse cov/*.profraw -o cov/merged.profdata
llvm-cov report --instr-profile=cov/merged.profdata --object "$(sed -n 's/.*Running unittests .* (\(.*\))/\1/p' run.txt)"
```
**Why:** the rustc book documents this workflow ✅[^coverage]; the location of the test binary is Cargo's choice, and Cargo prints it ✅[^lab]; Cargo's new build-directory layout became the default in 1.100.0 ✅[^stabilized], and the release notes call it "not a stable interface" ✅[^rel-notes]. **Evidence:** with `CARGO_TARGET_DIR=/tmp/covtarget`, Cargo 1.100.0 put the binary at `/tmp/covtarget/debug/build/testlab/3156b88c88870ab1/out/testlab-3156b88c88870ab1`; a glob on `/tmp/covtarget/debug/deps/` found nothing; the report gave 12.66% of regions for one test ✅[^lab]. cargo-nextest does not run doctests and says to run `cargo test --doc` separately ✅[^nextest].

## Takeaways
- Mark every assertion helper `#[track_caller]` ✅[^lab]. [rule-candidate]
- Guard sizes and `Send`/`Sync` of public types with compile-time assertions ✅[^lab]. [rule-candidate]
- Do not trust `compile_fail` error codes on stable; check them on nightly ✅[^lab].
- End doctests that use `?` with `Ok::<(), E>(())` ✅[^doctests].
- Include the README as crate docs so its examples are tested ✅[^lab]. [rule-candidate]
- Use Tokio's paused clock instead of real sleeps in tests ✅[^tokio-pause]. [rule-candidate]

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: experiments T1 to T8 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.6, run on 2026-12-01 in `rustlab-bp:1` (Rust and Cargo 1.100.0, nightly 1.102.0 of 2026-11-23, tokio 1.54.1, LLVM tools of 1.100.0); project, scripts and raw output there, with the re-runs of 2026-12-02 recorded in its references. [^lab]
- [The track_caller attribute](https://doc.rust-lang.org/reference/attributes/codegen.html#the-track_caller-attribute) — The Rust Reference, living. Rank 1. Backs: Catalog `RB-T1`, Lookup notes. [^track-caller]
- [Documentation tests](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html) — The rustdoc book, living. Rank 1. Backs: Catalog `RB-T4`, Lookup notes, Takeaways. [^doctests]
- [Unstable features: error numbers for compile-fail doctests](https://doc.rust-lang.org/rustdoc/unstable-features.html#error-numbers-for-compile-fail-doctests) — The rustdoc book, living. Rank 1. Backs: Lookup notes `RB-T3`. [^rustdoc-unstable]
- [The #[doc] attribute](https://doc.rust-lang.org/rustdoc/write-documentation/the-doc-attribute.html) — The rustdoc book, living. Rank 1. Backs: Catalog `RB-T5`, Lookup notes. [^doc-attr]
- [Interoperability: C-SEND-SYNC](https://rust-lang.github.io/api-guidelines/interoperability.html#c-send-sync) — Rust API Guidelines, Rust project, living. Rank 1. Backs: Catalog `RB-T2`, Lookup notes. [^api-interop]
- [Documentation: C-FAILURE](https://rust-lang.github.io/api-guidelines/documentation.html#c-failure) — Rust API Guidelines, Rust project, living. Rank 1. Backs: Catalog `RB-T6`, Lookup notes. [^api-docs]
- [tokio::time::pause](https://docs.rs/tokio/1.54.1/tokio/time/fn.pause.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-T7`, Lookup notes, Takeaways. [^tokio-pause]
- [tokio::test](https://docs.rs/tokio/1.54.1/tokio/attr.test.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Lookup notes `RB-T7`. [^tokio-test]
- [Instrumentation-based code coverage](https://doc.rust-lang.org/rustc/instrument-coverage.html) — The rustc book, living. Rank 1. Backs: Lookup notes `RB-T8`. [^coverage]
- [Unstable features: stabilized and removed features](https://doc.rust-lang.org/cargo/reference/unstable.html#stabilized-and-removed-features) — The Cargo Book, living. Rank 1. Backs: Lookup notes `RB-T8`, the new build-directory layout. [^stabilized]
- [RELEASES.md: Version 1.100.0 (2026-11-12)](https://github.com/rust-lang/rust/blob/1.100.0/RELEASES.md) — Rust project, 2026. Rank 1. Backs: Lookup notes `RB-T8`, the new build-directory layout is "not a stable interface". [^rel-notes]
- [cargo-nextest](https://nexte.st/) — nextest project, living. Rank 1. Backs: Catalog `RB-T8`, Lookup notes. [^nextest]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the project, scripts and outputs.
- `rust/project-structure/testing.md` — the test kinds, flags and proptest.
- `code-documentation/doc-comments.md` — doc comments and the `missing_docs` lint.
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — the CI steps around the tests.

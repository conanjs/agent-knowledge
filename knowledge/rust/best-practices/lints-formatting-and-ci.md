---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust and Cargo 1.100.0, Clippy 0.1.100, rustfmt 1.11.0 (lab of 2026-12-01)", "Cargo lints and the lints.cargo table: Rust 1.100 and later", "build.warnings: Cargo 1.97 and later", "the expect lint attribute: Rust 1.81 and later", "the lints manifest table: Cargo 1.74 and later", "RB-L11 and RB-L12: Windows 11 x64 native lab of 2026-12-14 with Rust 1.100.1 and Clippy 0.1.100 (toolchain 1.100.0); The Rust Reference and the Clippy docs as read on 2026-12-14"]
last-verified: 2026-12-02
last-updated: 2026-12-14
tags: [rust, best-practices, lints, clippy, workspace-lints, priority, expect, all-targets, deny-warnings, build-warnings, rust-version, msrv, rustfmt, style-edition, rustdoc, unused-dependencies, ci, allow-attributes, lint-reasons, todo, unimplemented, dbg-macro]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: lints, formatting and CI

## Summary
**TL;DR:** Twelve practices for configuring rustc, Clippy, rustfmt, rustdoc and Cargo's own lints so that a continuous integration (CI) run catches what a human review misses, without turning the next compiler release into a broken build. Lint levels belong in `Cargo.toml` (`[lints]`, `[workspace.lints]`), and a member that does not opt in gets none of them; since Cargo 1.100 a warning says so ✅[^lab]. Groups need a lower `priority` than the single lints that override them, or Clippy refuses to build ✅[^lab]. `#[expect]` with a `reason` beats `#[allow]` because it reports when it is no longer needed ✅[^lab]. Warnings become errors in CI through `build.warnings` or `-D warnings` flags, not through `#![deny(warnings)]` in the source, which breaks the crate's own build each time a new toolchain adds a warning ✅[^deny-warnings]; crates that depend on it from crates.io or git are not affected, because Cargo compiles them with `--cap-lints allow` ✅[^cap-lints] ✅[^rerun]. Two Clippy lints make the `expect`-with-`reason` rule enforceable: `allow_attributes` flags every `#[allow]` and `allow_attributes_without_reason` every suppression without a reason ✅[^supp]; `todo`, `unimplemented` and `dbg_macro` keep placeholders and debug output out of the main branch, while `clippy.toml` can still allow `dbg!` in tests ✅[^supp].
**Use this when:** you set up linting for a crate or a workspace, write a CI pipeline for Rust, silence a lint, require a reason for each suppression, keep `todo!()` or `dbg!` out of merged code, or declare a minimum supported Rust version (MSRV).
**Not this doc:** `rustfmt`, Clippy and `cargo fix` basics → `rust/fundamentals/toolchain-cargo-and-editions.md`; required doc comments and `missing_docs` → `code-documentation/doc-comments.md`; `undocumented_unsafe_blocks` → `rust/unsafe/unsafe-rust-and-undefined-behavior.md`; feature unification checks in CI → `rust/project-structure/cargo-workspaces-features-and-profiles.md`; the lab → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.4; `// TODO` and `// FIXME` comments → [code-style-and-naming.md](code-style-and-naming.md) `RB-N11`; a stricter profile with `unwrap_used`, `panic` and arithmetic lints → [safety-critical-profile.md](safety-critical-profile.md).

## Scope
Twelve practices, `RB-L1` to `RB-L12`. The first ten were measured with Cargo 1.100.0 and Clippy 0.1.100 ✅[^lab]; `RB-L11` and `RB-L12` were added on 2026-12-14, measured natively on Windows 11 x64 with Clippy 0.1.100 through `cargo +1.100.0 clippy` (the installed 1.100.0 toolchain; stable 1.100.1 has no Clippy component) and a plain build with rustc 1.100.1 ✅[^supp]; the `last-verified` date below is that of the first ten. Lint names and groups change between Clippy releases ✅[^clippy-lints]; each note gives the version a behaviour was seen on.

How to read **Applies**: `always` (every crate), `workspace` (multi-crate repositories), `CI` (the pipeline, not local builds), `library` (crates others depend on).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Lint level | What a check does when it fires: `allow` (nothing), `warn`, `deny` (error), `forbid` (error that cannot be lowered later) | The strictness setting of a spell-checker |
| Lint group | A name that sets many lints at once, such as `clippy::pedantic` | "All grammar rules" as one switch |
| MSRV | Minimum supported Rust version, declared as `rust-version` | "Works on Windows 10 and later" on a box |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-L1` | Lint attributes repeated at the top of every crate, or `[workspace.lints]` without `lints.workspace = true` in a member | Put levels in `[workspace.lints]`, and `[lints] workspace = true` in every member | workspace | The member without it got neither `forbid` nor `pedantic`; Cargo warned `missing_lints_inheritance` ✅[^lab] ✅[^cargo-lints] |
| `RB-L2` | `pedantic = "warn"` next to `some_pedantic_lint = "allow"` | `pedantic = { level = "warn", priority = -1 }` | always | Same priority: `lint_groups_priority` error ✅[^lab]; lower priority is applied first ✅[^manifest-lints] |
| `RB-L3` | `#![warn(clippy::restriction)]` | Enable chosen `restriction` lints one by one | always | `blanket_clippy_restriction_lints` warned, and strict lints such as `implicit_return` fired on a one-line function ✅[^lab] ✅[^clippy] |
| `RB-L4` | `#[allow(lint)]` to silence a false positive | `#[expect(lint, reason = "…")]` | always | A stale `expect` reported `unfulfilled_lint_expectations` ✅[^lab] ✅[^expect] |
| `RB-L5` | `cargo clippy` in CI without target flags | `cargo clippy --all-targets --all-features` | CI | Lints in test code appeared only with `--all-targets` ✅[^lab] |
| `RB-L6` | `#![deny(warnings)]` in `lib.rs` | `CARGO_BUILD_WARNINGS=deny` (or `--config 'build.warnings="deny"'`) for the CI job, which in Cargo 1.100 also failed `cargo clippy` and `cargo doc`; `-D warnings` after `--` for Clippy where Cargo is older than 1.97; in CI only | CI, library | `build.warnings` failed the build without recompiling ✅[^lab] ✅[^build-warnings], and failed `cargo clippy` and `cargo doc` with exit 101 ✅[^rerun]; `deny(warnings)` in source breaks the crate's own build on new compilers ✅[^deny-warnings], not its crates.io or git dependents ✅[^cap-lints] |
| `RB-L7` | No `rust-version`, or one that does not match what CI tests | Declare `rust-version` and test it in CI; Clippy then suggests only APIs that exist there | library | `manual_div_ceil` fired at 1.80, not at 1.70; `manual_is_multiple_of` at 1.87 ✅[^lab]; Clippy's `msrv` defaults to `rust-version` ✅[^clippy-lints] |
| `RB-L8` | Formatting checked by eye | `cargo fmt --all --check` in CI; set `style_edition` in `rustfmt.toml` so editors that call `rustfmt` directly agree with `cargo fmt` | CI | Exit 1 with a diff ✅[^lab] ✅[^rustfmt]; the style edition follows the edition ✅[^rustfmt-config] |
| `RB-L9` | `cargo doc` only run locally | `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps` in CI (or `CARGO_BUILD_WARNINGS=deny` on Cargo 1.97 and later) | CI | A broken intra-doc link: exit 0 normally, 101 with the flag ✅[^lab] ✅[^rustdoc-lints], 101 with `CARGO_BUILD_WARNINGS=deny` ✅[^rerun] |
| `RB-L10` | A dependency no longer used | Remove it when Cargo's `unused_dependencies` warns; configure it in `[lints.cargo]` | always | `cargo build` warned "unused dependency `itoa`" ✅[^lab]; stable in Rust 1.100 ✅[^stabilized] |
| `RB-L11` | `RB-L4` agreed in review, yet `#[allow]` and reason-less suppressions keep landing | Set `allow_attributes` and `allow_attributes_without_reason` to `warn` in `[lints.clippy]`, and deny warnings in CI | always | `allow_attributes` fired on both `#[allow]`s, with and without a reason; `allow_attributes_without_reason` on the `allow` and the `expect` without one ✅[^supp] |
| `RB-L12` | `todo!()`, `unimplemented!()` or `dbg!` reaching the main branch | Set `todo`, `unimplemented` and `dbg_macro` to `warn`; `allow-dbg-in-tests = true` in `clippy.toml` if tests may print | always | One finding each; the `dbg!` in a test was reported only without `clippy.toml` ✅[^supp] ✅[^clippy-conf] |

## Lookup notes
### `RB-L1` and `RB-L2` One lint table for the workspace, with priorities
**Prefer:**
```toml
# workspace Cargo.toml
[workspace.lints.rust]
unsafe_code = "forbid"
[workspace.lints.clippy]
pedantic = { level = "warn", priority = -1 }
module_name_repetitions = "allow"

# each member's Cargo.toml
[lints]
workspace = true
```
**Why:** `[workspace.lints]` is inherited only by members that say `workspace = true` ✅[^ws-lints]. Cargo applies lower `priority` first, so a group at `-1` lets single lints at the default `0` override it ✅[^manifest-lints]. **Evidence:** `lib_a` (inheriting): the `unsafe` block was an error and `pedantic` lints warned; `lib_b` (not inheriting): no error, no `pedantic`, and "warning: missing `[lints]` to inherit `[workspace.lints]`" ✅[^lab]. With `pedantic = "warn"` and `must_use_candidate = "allow"` at the same priority: "error: lint group `pedantic` has the same priority (0) as a lint", `clippy::lint_groups_priority`, deny by default ✅[^lab]. A member that should not inherit says so with an empty `[lints]` table ✅[^cargo-lints].

### `RB-L3` Pick restriction lints, never the group
**Why:** the Clippy docs say the `restriction` category should not be enabled as a whole ✅[^clippy]; it holds lints that forbid ordinary idioms, such as `implicit_return`, which asks for `return` on every function ✅[^lab]. **Evidence:** one `pub fn add` got `missing_inline_in_public_items` and `implicit_return` warnings, plus `blanket_clippy_restriction_lints` ✅[^lab]. Single ones, for example (from Clippy's lint page): `undocumented_unsafe_blocks`, `unwrap_used`, `dbg_macro`, `print_stdout` ✅[^clippy-lints].

### `RB-L4` `expect` instead of `allow`
**Prefer:** `#[expect(clippy::cast_possible_truncation, reason = "values come from a u8 field")]`
**Why:** an `expect` that no longer matches emits `unfulfilled_lint_expectations`, and the `reason` is shown with the lint ✅[^expect]; stable since Rust 1.81 ✅[^rel-181]. **Evidence:** after a refactor removed the cast, the `expect` warned "this lint expectation is unfulfilled"; under `-D warnings` the warning became an error ✅[^lab]. **Exceptions:** a lint that fires on some targets or feature sets only; `expect` then fails on the others.

### `RB-L5` Lint every target
**Why:** plain `cargo clippy` did not check the `#[cfg(test)]` module in the lab ✅[^lab]; `--all-targets` selects every target of the package, tests included. **Evidence:** `len_zero` and `useless_vec` inside a test module were reported only with `--all-targets`, which then failed with exit 101 under `-D warnings` ✅[^lab].

### `RB-L6` Fail on warnings in CI, not in source
**Prefer (CI):**
```sh
CARGO_BUILD_WARNINGS=deny cargo build --all-targets
CARGO_BUILD_WARNINGS=deny cargo clippy --all-targets   # Cargo 1.97 and later
cargo clippy --all-targets -- -D warnings              # older Cargo: rustc and Clippy lints only
```
**Why:** `#![deny(warnings)]` turns every warning that a new compiler or Clippy release adds into a build failure for the crate's own builds (its CI, its contributors, path or workspace dependents) ✅[^deny-warnings]; crates that depend on it from crates.io or git are not affected, because Cargo compiles such dependencies with `--cap-lints allow` ✅[^cap-lints]. `build.warnings` (environment `CARGO_BUILD_WARNINGS`) sets the level of warnings for local packages and is respected as of Cargo 1.97 ✅[^build-warnings]. **Evidence:** `RUSTFLAGS="-D warnings"` recompiled the crate; `--config 'build.warnings="deny"'` printed "error: warnings are denied by `build.warnings` configuration" without recompiling ✅[^lab]; the warning it denied there was Cargo's own `missing_lints_inheritance`, which `RUSTFLAGS="-D warnings"` did not turn into an error ✅[^lab]; with `cargo clippy -- -D warnings` it also stayed a warning while the rustc and Clippy lints became errors ✅[^lab]. In a re-run, `CARGO_BUILD_WARNINGS=deny` also made `cargo clippy -p lib_b` (warnings: Cargo's `missing_lints_inheritance` and an unfulfilled `expect`), `cargo clippy` on a crate whose only warning was Clippy's `needless_return`, and `cargo doc` (a broken link) exit 101, and a crate with `#![deny(warnings)]` and an unused variable failed its own `cargo build` and a path dependent's build, while a git dependent built it with `--cap-lints allow` and finished ✅[^rerun]. **Exceptions:** none for libraries. Where Cargo is older than 1.97, `RUSTFLAGS="-D warnings"` in CI is the fallback; it recompiled the crate in the lab, while `build.warnings` did not, which keeps build caches valid ✅[^lab].

### `RB-L7` Declare the MSRV so Clippy keeps to it
**Why:** Clippy's version-dependent lints take their `msrv` from `rust-version` ✅[^clippy-lints], and Cargo refuses a toolchain older than `rust-version` ✅[^rust-version]. **Evidence:** `(items + per_page - 1) / per_page` was left alone at `rust-version = "1.70"` (no `div_ceil` there), flagged as `manual_div_ceil` at 1.80; `x % 2 == 0` was flagged as `manual_is_multiple_of` from 1.87; edition 2024 with `rust-version = "1.70"` was a manifest error ("required by the specified edition (2024)": 1.85) ✅[^lab]. Test the declared version in CI, or the declaration drifts: [dependencies-and-releases.md](dependencies-and-releases.md) `RB-D2`.

### `RB-L8` Check formatting mechanically
**Why:** `rustfmt --check` exits 1 when it would change something ✅[^rustfmt]. `rustfmt` run on its own defaults to style edition 2015, while `cargo fmt` takes it from the package's `edition`, and rustfmt's docs recommend setting `style_edition` in `rustfmt.toml` ✅[^rustfmt-config]. **Evidence:** a messy file gave exit 1 and a diff; edition 2024 sorted `x1, x2, x10`, while `style_edition = "2021"` in `rustfmt.toml` sorted `x1, x10, x2` ✅[^lab]. Upgrading the edition therefore reformats imports; run `cargo fmt` in the same commit, and set `style_edition` to the same edition.

### `RB-L9` Treat broken doc links as errors in CI
**Why:** `rustdoc::broken_intra_doc_links` warns by default ✅[^rustdoc-lints], and a warning in `cargo doc` does not fail anything. **Evidence:** `[`Missing`]` in a doc comment: "warning: unresolved link to `Missing`", exit 0; with `RUSTDOCFLAGS="-D warnings"`: exit 101 ✅[^lab]; with `CARGO_BUILD_WARNINGS=deny` instead: exit 101 and "warnings are denied by `build.warnings` configuration" ✅[^rerun].

### `RB-L10` Let Cargo find unused dependencies
**Why:** Cargo 1.100 stabilized its own lint system and the `[lints.cargo]` table ✅[^stabilized]; `unused_dependencies` warns by default ✅[^cargo-lints]. **Evidence:** an unused `itoa` gave "warning: unused dependency `itoa`" with the hint to remove it; `[lints.cargo] unused_dependencies = "allow"` silenced it ✅[^lab]. The older rustc lint `unused_crate_dependencies` is allow-by-default because it gives false positives in some build set-ups ✅[^unused-crate-deps].

### `RB-L11` Make every suppression an `expect` with a reason
**Prefer:**
```toml
[lints.clippy]
allow_attributes = "warn"                  # suggests `expect` for each outer #[allow]
allow_attributes_without_reason = "warn"   # an allow or expect needs `reason = "…"`
```
**Why:** each lint attribute (`allow`, `expect`, `warn`, `deny`, `forbid`) takes an optional `reason`, and the Reference says the reason is displayed as part of the lint message when the lint is emitted at the level the attribute defined ✅[^lint-reasons]. An `expect` whose lint did not fire emits `unfulfilled_lint_expectations` at the attribute (`RB-L4`) ✅[^expect] ✅[^rustc-warn]. Clippy describes `allow_attributes` as checking `#[allow]` and suggesting `#[expect]`, for outer attributes only, since inner `#![allow]` usually sets lints for a whole crate or module, and `allow_attributes_without_reason` as checking attributes that allow lints without a reason; both are in the `restriction` group, allowed by default ✅[^clippy-lints] ✅[^supp]. **Evidence** (Clippy 0.1.100, one file with six suppressions): "#[allow] attribute found … help: replace it with: `expect`" at both `#[allow]`s, the one with a reason included; "`allow` attribute without specifying a reason" and "`expect` attribute without specifying a reason" with "help: try adding a reason at the end with `, reason = ".."`"; nothing for the `expect` with a reason whose lint fired; and for the stale `#[expect(unused_variables, reason = "left over from an earlier version")]`: "this lint expectation is unfulfilled" followed by "= note: left over from an earlier version", under plain `cargo build` too ✅[^supp]. A `#[warn(unused_variables, reason = "every binding must be used")]` printed "= note: every binding must be used" under the warning ✅[^supp]. **Exceptions:** the `RB-L4` exception (a lint that fires only on some targets or feature sets) still needs an `#[allow(…, reason = "…")]`, which `allow_attributes` flags as well ✅[^supp]; a crate with many of those keeps `allow_attributes_without_reason` and leaves `allow_attributes` off.

### `RB-L12` Keep placeholders and debug output out of the main branch
**Prefer:**
```toml
# Cargo.toml
[lints.clippy]
todo = "warn"
unimplemented = "warn"
dbg_macro = "warn"
```
```toml
# clippy.toml, if tests may print with dbg!
allow-dbg-in-tests = true
```
**Why:** Clippy explains `todo` as "the `todo!` macro indicates the presence of unfinished code", `unimplemented` as a macro that "may be unwanted in production code", and `dbg_macro` as "a debugging tool" that should not be in released software or committed to version control; all three are `restriction` lints, allowed by default ✅[^supp] ✅[^clippy-lints]. `allow-dbg-in-tests` (default `false`) lets `dbg!` stay in tests ✅[^clippy-conf]. **Evidence:** "`todo` should not be present in production code", "`unimplemented` should not be present in production code", and "the `dbg!` macro is intended as a debugging tool" with the suggestion to remove the invocation, one each ✅[^supp]. With `allow-dbg-in-tests = true` the `dbg!` inside a `#[test]` was not reported (8 findings in all); with `CLIPPY_CONF_DIR` pointing at an empty folder it was (9) ✅[^supp]. Under `-D warnings` or `build.warnings = "deny"` (`RB-L6`) each finding fails CI. **Exceptions:** `unimplemented!("only IPv4 for now")` documents a deliberate limit rather than unfinished work; a typed error usually serves callers better, and where the panic is the intent, an `#[expect(clippy::unimplemented, reason = "…")]` says so. A `// TODO` comment is not seen by any of these lints ([code-style-and-naming.md](code-style-and-naming.md) `RB-N11`).

## Takeaways
- Every workspace member says `[lints] workspace = true`, or an empty `[lints]` on purpose ✅[^lab]. [rule-candidate]
- Give lint groups `priority = -1` in `[lints]` ✅[^lab]. [rule-candidate]
- Silence lints with `#[expect(…, reason = "…")]`, not `#[allow]` ✅[^expect]. [rule-candidate]
- CI runs `clippy --all-targets`, `fmt --check` and `doc` with warnings denied; the crate's source does not say `#![deny(warnings)]` ✅[^deny-warnings]. [rule-candidate]
- `allow_attributes`, `allow_attributes_without_reason`, `todo`, `unimplemented` and `dbg_macro` are set to `warn` in `[lints.clippy]` ✅[^supp]. [rule-candidate]

## Verification status
- Verified: 91 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: experiments L1 to L10 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.4, run on 2026-12-01 in `rustlab-bp:1` (Cargo 1.100.0, Clippy 0.1.100, rustfmt 1.11.0); projects, scripts and raw output there, with the re-runs of 2026-12-02 recorded in its references. [^lab]
- Re-run: on 2026-12-02 in `rustlab-bp:1` (Cargo 1.100.0, Clippy 0.1.100, `--network none`), the lab's `ws` and `docs` projects with `CARGO_BUILD_WARNINGS=deny cargo clippy -q -p lib_b` and `CARGO_BUILD_WARNINGS=deny cargo doc -q --no-deps`: both exit 101, "warnings are denied by `build.warnings` configuration"; a crate `depw` with `#![deny(warnings)]` and an unused variable: its own `cargo build` failed, a dependent with `depw = { path = … }` failed, a dependent with `depw = { git = "file:///…" }` finished, its `cargo build -v` showing `--cap-lints allow` for `depw`; a crate `p2` whose only warnings were Clippy's `needless_return` and a broken intra-doc link: `cargo clippy` and `cargo doc --no-deps` exit 0, and exit 101 with `CARGO_BUILD_WARNINGS=deny` ("warnings are denied by `build.warnings` configuration"). [^rerun]
- Lab for `RB-L11` and `RB-L12`: on 2026-12-14, Windows 11 x64 native (`x86_64-pc-windows-msvc`), rustc 1.100.1, Clippy 0.1.100 from the installed 1.100.0 toolchain: `scripts/suppressions.sh` on the `suppressions/` crate (outputs `out/suppressions_*.txt`) and the lint texts in `out/clippy_explain.txt`. Programs and outputs: [`research/rust/rust-api-evolution-safety-2026-12-14/`](../../../research/rust/rust-api-evolution-safety-2026-12-14/README.md). [^supp]
- [The manifest format: the lints section](https://doc.rust-lang.org/cargo/reference/manifest.html#the-lints-section) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-L2`, Lookup notes. [^manifest-lints]
- [Workspaces: the lints table](https://doc.rust-lang.org/cargo/reference/workspaces.html#the-lints-table) — The Cargo Book, living. Rank 1. Backs: Lookup notes `RB-L1`. [^ws-lints]
- [Lints](https://doc.rust-lang.org/cargo/reference/lints.html) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-L1`, `RB-L10`, Lookup notes. [^cargo-lints]
- [Unstable features: stabilized and removed features](https://doc.rust-lang.org/cargo/reference/unstable.html#stabilized-and-removed-features) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-L10`, Lookup notes. [^stabilized]
- [Diagnostic attributes: expect](https://doc.rust-lang.org/reference/attributes/diagnostics.html#the-expect-attribute) — The Rust Reference, living. Rank 1. Backs: Catalog `RB-L4`, Lookup notes, Takeaways; Lookup notes `RB-L11` (read 2026-12-14). [^expect]
- [Diagnostic attributes: lint reasons](https://doc.rust-lang.org/reference/attributes/diagnostics.html#lint-reasons) — The Rust Reference, living (read 2026-12-14). Rank 1. Backs: Lookup notes `RB-L11`. [^lint-reasons]
- [Warn-by-default lints: unfulfilled_lint_expectations](https://doc.rust-lang.org/rustc/lints/listing/warn-by-default.html#unfulfilled-lint-expectations) — The rustc book, living (read 2026-12-14). Rank 1. Backs: Lookup notes `RB-L11`. [^rustc-warn]
- [Announcing Rust 1.81.0](https://blog.rust-lang.org/2024/09/05/Rust-1.81.0/) — The Rust Release Team, 2024. Rank 1. Backs: Lookup notes `RB-L4`. [^rel-181]
- [Clippy documentation](https://doc.rust-lang.org/clippy/) — Rust project, living. Rank 1. Backs: Catalog `RB-L3`, Lookup notes. [^clippy]
- [Clippy lints, Rust 1.100.0](https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html) — Clippy project, 2026. Rank 1. Backs: Scope, Catalog `RB-L7`, Lookup notes; Lookup notes `RB-L11`, `RB-L12` (groups and default levels; read 2026-12-14). [^clippy-lints]
- [Lint Configuration Options](https://doc.rust-lang.org/clippy/lint_configuration.html) — Clippy documentation, Rust project, living (read 2026-12-14). Rank 1. Backs: Catalog `RB-L12`, Lookup notes `RB-L12` (`allow-dbg-in-tests`, default `false`). [^clippy-conf]
- [Configuration: build.warnings](https://doc.rust-lang.org/cargo/reference/config.html#buildwarnings) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-L6`, Lookup notes. [^build-warnings]
- [Rust version](https://doc.rust-lang.org/cargo/reference/rust-version.html) — The Cargo Book, living. Rank 1. Backs: Lookup notes `RB-L7`. [^rust-version]
- [rustfmt README](https://github.com/rust-lang/rustfmt) — rustfmt project, living. Rank 1. Backs: Catalog `RB-L8`, Lookup notes. [^rustfmt]
- [rustfmt Configurations.md: style_edition](https://github.com/rust-lang/rustfmt/blob/master/Configurations.md) — rustfmt project, living. Rank 1. Backs: Catalog `RB-L8`, Lookup notes. [^rustfmt-config]
- [Rustdoc-specific lints](https://doc.rust-lang.org/rustdoc/lints.html) — The rustdoc book, living. Rank 1. Backs: Catalog `RB-L9`, Lookup notes. [^rustdoc-lints]
- [Lint levels: capping lints](https://doc.rust-lang.org/rustc/lints/levels.html#capping-lints) — The rustc book, living. Rank 1. Backs: Summary, Catalog `RB-L6`, Lookup notes, Cargo passes `--cap-lints allow` for dependencies. [^cap-lints]
- [Allowed-by-default lints: unused_crate_dependencies](https://doc.rust-lang.org/rustc/lints/listing/allowed-by-default.html#unused-crate-dependencies) — The rustc book, living. Rank 1. Backs: Lookup notes `RB-L10`. [^unused-crate-deps]
- [#[deny(warnings)]](https://rust-unofficial.github.io/patterns/anti_patterns/deny-warnings.html) — Rust Design Patterns, living. Rank 3. Backs: Summary, Catalog `RB-L6`, Lookup notes, Takeaways. [^deny-warnings]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the projects, scripts and outputs.
- [dependencies-and-releases.md](dependencies-and-releases.md) — `--locked`, `rust-version` and advisories in the same pipeline.
- [tests-and-documentation.md](tests-and-documentation.md) — what the test and doctest steps of the pipeline should cover.
- [safety-critical-profile.md](safety-critical-profile.md) — a larger set of `restriction` lints for code that must not panic.
- `rust/fundamentals/toolchain-cargo-and-editions.md` — rustup, Cargo, editions, rustfmt and Clippy basics.
- `code-documentation/doc-comments.md` — the `missing_docs` lint and doc comments across languages.

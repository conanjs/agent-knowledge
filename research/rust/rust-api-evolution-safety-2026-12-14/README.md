# Rust API evolution, suppressions and a restriction profile (lab of 2026-12-14)

Experiments behind the practices added on 2026-12-14 to four catalogs under `knowledge/rust/best-practices/`:

| Folder / script | Doc and practices | What it measures |
|---|---|---|
| `deprecation/` (workspace: `oldlib` 1.2.0 and its user `caller`), `scripts/deprecation.sh` | `dependencies-and-releases.md` `RB-D8` | What rustc prints for each kind of `#[deprecated]` item, in the defining crate and in a user crate; `#[allow(deprecated)]` and `#[expect(deprecated, reason)]`; a deprecated `pub use`, type alias, module and macro; `#[deprecated]` on a trait impl; Clippy's `deprecated_semver`; what rustdoc shows; `build.warnings = "deny"` and `-D warnings` in the user crate |
| `semver/base/` (`evolib` 1.0.0), `semver/cases/<case>/` (nine 1.1.0 versions), `scripts/semver.sh` | `dependencies-and-releases.md` `RB-D9`, `RB-D10` | cargo-semver-checks 0.52.0 with `--baseline-root` on each case, once with the release type taken from the version numbers (minor) and once with `--release-type patch`; then `--baseline-rev` in a scratch git repository |
| `suppressions/`, `scripts/suppressions.sh` | `lints-formatting-and-ci.md` `RB-L11`, `RB-L12`; `code-style-and-naming.md` `RB-N11` | `allow_attributes` and `allow_attributes_without_reason` on `allow` and `expect`, with and without a reason; a stale `expect`; where a lint `reason` is printed; `todo`, `unimplemented`, `dbg_macro` and `allow-dbg-in-tests`; rustfmt 1.11.0 and the old `report_todo` / `report_fixme` options |
| `restriction/` (`naive.rs`, `checked.rs`, `gaps.rs`), `scripts/restriction.sh` | `safety-critical-profile.md` `RB-R4`, `RB-R5` | A 16-lint Clippy restriction profile in `[lints.clippy]` on a first version of a small sensor module, on the same module rewritten for the profile, and on code the profile does not flag although it panics; `clippy.toml`'s `allow-*-in-tests` keys; the profile as a CI gate; the old lint name `integer_arithmetic` |
| `scripts/lint_inventory.sh`, `scripts/clippy_explain.sh` | all four | Every lint the docs name, checked against the installed Clippy and rustc (default level, group), and the "What it does" / "Why" text Clippy 0.1.100 prints for each profile lint |

## Machine and toolchain

- Windows 11 x64 native, `x86_64-pc-windows-msvc`, run from Git Bash on 2026-12-14.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, the installed `stable` toolchain, used as `+stable` for builds, tests, rustdoc and cargo-semver-checks.
- Clippy is not installed on that toolchain, and the lab added no component. Clippy and rustfmt came from the installed `1.100.0` toolchain: `clippy 0.1.100 (0ef1bc3860 2026-11-09)` and `rustfmt 1.11.0-stable (0ef1bc3860 2026-11-09)`, as `cargo +1.100.0 clippy`, `clippy-driver +1.100.0` and `rustfmt +1.100.0`. A `cargo +1.100.0 clippy` run also uses that toolchain's Cargo and rustc (`cargo 1.100.0`, `rustc 1.100.0 (0ef1bc386 2026-11-09)`), so every Clippy finding, and the `build.warnings = "deny"` run under Clippy, comes from 1.100.0. Every output header names both toolchains whatever the command used, and the header's `rustc/cargo` line is always the stable one (`out/toolchain.txt` lists the toolchains and components; nightly-2026-12-02 and 1.99.0 have no Clippy either).
- cargo-semver-checks 0.52.0, the newest release on crates.io on 2026-12-14 (`cargo search`), built with the stable toolchain into `.tools/` (gitignored). It read the rustdoc JSON of Rust 1.100.1 without a problem.
- Node.js 24.22.1 runs `scripts/count_lints.mjs`; git 2.56.0 makes the scratch repository for `--baseline-rev`.

## What was downloaded or installed

- `cargo +stable install --locked --root .tools cargo-semver-checks@0.52.0` and the crates it depends on, from crates.io (`out/tools_install.txt`; it took 8 min 37 s). The lab crates have no dependencies.
- Nothing else: no rustup toolchain, component or target, no Docker image.

## Reproduce

From this folder, in Git Bash:

```sh
cargo +stable install --locked --root .tools cargo-semver-checks@0.52.0
scripts/toolchain.sh                 # out/toolchain.txt
scripts/capture.sh lint_inventory.txt scripts/lint_inventory.sh
scripts/capture.sh clippy_explain.txt scripts/clippy_explain.sh
scripts/deprecation.sh               # out/deprecation_*.txt
scripts/semver.sh                    # out/semver_*.txt, out/semver_summary.txt
scripts/suppressions.sh              # out/suppressions_*.txt
scripts/restriction.sh               # out/restriction_*.txt
```

`scripts/capture.sh` writes every output as UTF-8 with LF line ends, with a header (command, date, toolchains), and with the home folder, the repository folder and the user name replaced by `<HOME>`, `<REPO>` and `<USER>`.

## Results in short

- **Deprecation** (`out/deprecation_1_build.txt`): `caller` got 10 `deprecated` warnings, one per use (function, unit struct, enum variant, struct field twice, item of a deprecated module, macro, type alias, and two functions whose `since` is `"99.0.0"` and `"next release"`); `oldlib` itself got one, for its own call of `port` outside `#[allow(deprecated)]`. The uses under `#[allow(deprecated)]` and `#[expect(deprecated, reason = …)]` printed nothing. With `-D warnings` on `caller` the 10 warnings became 10 errors, exit 101 (`2b`); `build.warnings = "deny"` stopped at `oldlib`'s own warning, exit 101 (`2`). `#[deprecated]` on a trait impl was a deny-by-default `useless_deprecated` error, exit 101 (`3`). A `#[deprecated]` `pub use` re-export compiled, and calling through it printed no warning, while a `#[deprecated]` type alias did warn (`4`). Clippy rejected `since = "next release"` with `deprecated_semver` (deny by default, `5`). rustdoc printed "Deprecated since 1.2.0: …" on each item page, "Deprecated since 99.0.0" for the future version, and 7 deprecated badges on the crate index (`6`).
- **cargo-semver-checks** (`out/semver_summary.txt`): with 1.0.0 → 1.1.0 (minor), 208 checks ran and 71 were skipped; removing a `pub fn`, adding a variant to an exhaustive enum, adding a `pub` field to a struct with only public fields and adding a parameter each gave one major failure and exit 100 (`function_missing`, `enum_variant_added`, `constructible_struct_adds_field`, `function_parameter_count_changed`). Adding `#[deprecated]` or `#[must_use]` passed as a minor release; with `--release-type patch` (235 checks, 44 skipped) they failed as `function_marked_deprecated` and `function_must_use_added`, "requires new minor version". Changing `scale(x: u32, …) -> u32` to `scale(x: u64, …) -> u64`, changing return values, and raising `rust-version` from 1.70 to 1.87 passed in both modes ("no semver update required", exit 0). `--baseline-rev v1.0.0` found the same `function_missing` (exit 100) once `GIT_CEILING_DIRECTORIES` was unset; with it set to a folder that does not contain the repository, plain `git` worked but cargo-semver-checks stopped with "None of the passed ceiling directories prefixed the git-dir candidate", exit 101.
- **Suppressions** (`out/suppressions_2_counts.txt`): `allow_attributes` fired on both `allow`s (with and without a reason), `allow_attributes_without_reason` on the `allow` and on the `expect` without a reason; the stale `expect` gave `unfulfilled_lint_expectations` with its reason as a `note:`, under rustc alone too (`5`); `todo`, `unimplemented` and `dbg_macro` fired once each; the `dbg!` in the test was reported only when `clippy.toml` (`allow-dbg-in-tests = true`) was not read (`3`). A `#[warn(unused_variables, reason = …)]` printed its reason as `= note:` when the lint fired (`4`). rustfmt 1.11.0 called `report_todo` and `report_fixme` unknown options and rejected them on the command line (`6`). No rustc or Clippy lint name contains `fixme`; the only one containing `todo` is `clippy::todo`, which checks the macro (`out/lint_inventory.txt`).
- **Restriction profile** (`out/restriction_2_counts.txt`): 17 findings in `naive.rs` (12 lints), 0 in `checked.rs` (which keeps one `#[expect(clippy::float_arithmetic, reason = …)]`) and 0 in `gaps.rs`. `unwrap_in_result` flagged `.unwrap()` on a `Result` inside a function returning `Result`, not `.unwrap()` on an `Option` inside one. With `build.warnings = "deny"` the run failed, exit 101 (`4`). Without `clippy.toml`, one `unwrap()` in a test was reported (`3`). The three `gaps.rs` functions panicked in tests (overflow in `Iterator::sum`, `Vec::with_capacity(usize::MAX)`, a `RefCell` borrowed twice), and in a release build the sum wrapped instead, so its `should_panic` test failed (`5`, `6`). Clippy 0.1.100 answered `-W clippy::integer_arithmetic` with "has been renamed to `clippy::arithmetic_side_effects`" (`7`). All 16 profile lints exist in Clippy 0.1.100, in the `restriction` group, allow by default; the group has 135 lints.

## Notes on the code

- `deprecation/oldlib` has two features that each add one attribute rustc rejects or ignores: `useless-on-impl` (`#[deprecated]` on `impl Default for X`) and `reexport` (`#[deprecated] pub use crate::port_or_zero as old_name;`). `caller`'s `reexport` feature turns on the second and calls `old_name`.
- `semver/cases/*` are copies of `semver/base` with one change each; the first line of each `lib.rs` says what changed, and `out/semver_summary.txt` repeats it. All are version 1.1.0, so cargo-semver-checks treats the release as minor unless `--release-type` says otherwise.
- `scripts/semver.sh` builds the `--baseline-rev` repository under `semver/target/git-demo` (gitignored), commits 1.0.0 there with a throwaway identity, tags it `v1.0.0`, then copies the `remove-fn` case into the working tree. The shell the lab ran in had `GIT_CEILING_DIRECTORIES` set to a folder outside the lab; the script reproduces that with a placeholder folder (`semver_baseline_rev_ceiling.txt`) and then unsets it (`semver_baseline_rev.txt`).
- `scripts/count_lints.mjs` counts each (lint, file, line, column) once, because `--all-targets` reports the library's warnings again for the test target.
- `scripts/restriction.sh` and `scripts/suppressions.sh` run `cargo clean` before and after the run without `clippy.toml`: Cargo does not rebuild when only `CLIPPY_CONF_DIR` changes, so the cached warnings of the previous run came back. That run points `CLIPPY_CONF_DIR` at an empty temporary folder outside the lab; a first attempt with an empty folder under the crate's `target/` still applied the crate's `clippy.toml` (output not kept).
- `restriction/src/gaps.rs` has `#[should_panic]` tests; `cargo test --release` fails one of them on purpose (`restriction_6_tests_release.txt`, exit 101).

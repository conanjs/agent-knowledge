---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.0 (edition 2024)", "Windows 11 x64 native lab of 2026-12-11", "check-cfg / unexpected_cfgs: Rust 1.80 and later", "cfg_select!: Rust 1.95 and later", "cargo:: double-colon build-script syntax: Cargo 1.77 and later"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, cargo, cfg, cfg-attr, cfg-select, check-cfg, unexpected-cfgs, build-rs, build-scripts, out-dir, rerun-if-changed, conditional-compilation]
ranked-sources: true
---

# Conditional compilation and Cargo build scripts

## Summary
**TL;DR:** Rust selects platform-specific and feature-gated code at compile time through `#[cfg(…)]` (which removes items before type checking), `#[cfg_attr(…, …)]` (which applies attributes conditionally), `cfg!(…)` (which evaluates to a boolean while still type-checking every branch) and `cfg_select!` (which picks the first matching branch like a compile-time `match`, stable since Rust 1.95) ✅[^ref-cfg] ✅[^cfg-select]. Every reachable `cfg` is checked against the known configuration set by `rustc`'s `unexpected_cfgs` lint, catching typos such as `#[cfg(feature = "asycn")]` ✅[^check-cfg] ✅[^lab]. When code generation, native-library discovery or custom flags are needed before compilation, a `build.rs` script runs on the **host**, writes generated files only into `OUT_DIR`, and speaks to Cargo via `cargo::` stdout lines (`rustc-check-cfg`, `rustc-cfg`, `rustc-env`, `rerun-if-changed`) ✅[^build-scripts] ✅[^lab].
**Use this when:** you write OS- or architecture-specific code, hit an `unexpected_cfgs` warning, generate Rust source files at build time, wire up a `build.rs`, or debug why a build script reruns (or fails to rerun) on every edit.
**Not this doc:** feature unification across workspace members and build profiles → [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md); Cargo configuration precedence and cross-compilation linkers → [cargo-config-and-cross-compilation.md](cargo-config-and-cross-compilation.md); linking C files through `build.rs` and FFI safety → `rust/unsafe/ffi-and-c-interop.md`.

## Problem
Conditional code breaks in four recurring ways: a typo in `#[cfg(feature = "asycn")]` silently disables an entire module without `check-cfg`; putting platform-only API calls inside `if cfg!(target_os = "macos") { … }` fails to compile on Windows because `cfg!` type-checks both branches; writing `#[cfg(target_os = "linux")]` inside `build.rs` tests the **host** machine instead of the **target** during cross-compilation; and adding one `cargo::rerun-if-changed=data.txt` line stops Cargo from watching the rest of the package, surprising authors when untracked inputs change.

## Mental model
**Analogy:** `#[cfg(…)]` is a pair of scissors used on the blueprint **before** the engineer checks the measurements — cut-out rooms are never type-checked. `cfg!(…)` is a printed sign (`true`/`false`) left on the blueprint — every room stays on the page and must pass inspection. `build.rs` is a pre-fabrication workshop on the builder's own bench (the host) that prints work orders (`cargo::…`) and places custom parts into a single labelled tray (`OUT_DIR`) before the main compiler starts.

**Artifact:** Cargo's exact `rustc` invocation observed under `cargo build -vv` for `lab_cfg_build` (Rust 1.100.0, Windows x64) shows Cargo merging manifest features, `[lints.rust]`, and `build.rs` instructions into `--cfg` and `--check-cfg` flags ✅[^lab]:
```text
rustc --crate-name lab_cfg_build --edition=2024 src\main.rs ...
  --warn=unexpected_cfgs
  --check-cfg cfg(static_flag)
  --cfg "feature=\"default\""
  --check-cfg cfg(docsrs,test)
  --check-cfg "cfg(feature, values(\"async_io\", \"default\"))"
  --cfg has_fast_path
  --cfg "api_ver=\"2\""
  --check-cfg cfg(has_fast_path)
  --check-cfg "cfg(api_ver, values(\"1\", \"2\"))"
```

## How it works

**3 actors:**
- **Cargo** — compiles and runs `build.rs` on the **host**, tracks its fingerprint (`rerun-if-*`), and forwards `cargo::` directives plus manifest features to `rustc`.
- **`build.rs` (build script)** — runs as a normal host Rust binary with `CARGO_CFG_*`, `OUT_DIR`, `TARGET` and `HOST` in its environment; writes generated code only to `OUT_DIR` and prints `cargo::` lines to stdout.
- **`rustc`** — strips inactive `#[cfg]` items during macro/AST expansion, validates every reachable `cfg` against `--check-cfg` (`unexpected_cfgs`), and compiles the surviving AST for the **target**.

```text
Cargo (host)
  ├─ 1. compile & run build.rs on HOST (reads CARGO_CFG_TARGET_*, writes OUT_DIR/generated.rs)
  │     └─ stdout: cargo::rustc-check-cfg=… / cargo::rustc-cfg=… / cargo::rustc-env=… / cargo::rerun-if-changed=…
  └─ 2. invoke rustc for TARGET with --cfg, --check-cfg, OUT_DIR and rustc-env
        ├─ #[cfg] & cfg_select! → strip non-matching branches before type-checking
        ├─ unexpected_cfgs      → warn on unknown cfg names or values
        └─ cfg!()               → expands to true/false; ALL branches are type-checked
```

### 1. `#[cfg]`, `#[cfg_attr]`, `cfg!` and `cfg_select!`
- **Predicates:** bare flags (`unix`, `windows`, `test`, `debug_assertions`), key-value options (`target_os = "linux"`, `target_arch = "x86_64"`, `target_family = "unix"`, `target_pointer_width = "64"`, `feature = "async_io"`), combined with `all(…)`, `any(…)` and `not(…)` ✅[^ref-cfg].
- **`#[cfg(predicate)]`** removes the annotated item, statement, field, or expression from the AST before name resolution and type checking ✅[^ref-cfg]. In the lab, a `#[cfg(target_os = "macos")]` function calling a nonexistent identifier compiled cleanly on Windows ✅[^lab].
- **`#[cfg_attr(predicate, attr1, attr2)]`** attaches attributes only when the predicate holds — useful for conditional derives (`#[cfg_attr(has_fast_path, derive(Debug, Clone))]`) or alternate module files (`#[cfg_attr(windows, path = "win.rs")]`) ✅[^ref-cfg] ✅[^lab].
- **`cfg!(predicate)`** evaluates to a boolean literal `true` or `false` at compile time, so **every** branch is still name-resolved and type-checked ✅[^ref-cfg]. In the lab, `if cfg!(target_os = "macos") { let _: i32 = nonexistent_call(); }` failed on Windows with `error[E0425]: cannot find function nonexistent_call in this scope` ✅[^lab].
- **`cfg_select!`** (in `core`/`std`, stable since Rust 1.95) behaves like a compile-time `match` over predicates, expanding **only** the first matching arm and rejecting unmatched configurations unless a `_ => { … }` fallback arm is present ✅[^ref-cfg] ✅[^cfg-select].

### 2. Configuration checking (`--check-cfg` and `unexpected_cfgs`)
- `rustc` itself maintains the list of well-known names and values (`target_os`, `unix`, `windows`, `debug_assertions`, `panic` and others), so no flag is needed for them ✅[^check-cfg]. Cargo adds the rest: it declares every feature in `[features]` as an expected value of `feature` ✅[^cargo-check-cfg], and in the lab it passed exactly `--check-cfg cfg(docsrs,test)` and `--check-cfg "cfg(feature, values(\"async_io\", \"default\"))"` (see the Artifact) ✅[^lab].
- Any reachable `#[cfg]`, `#[cfg_attr]`, or `cfg!` referencing an unlisted name or value triggers rustc's warn-by-default `unexpected_cfgs` lint ✅[^check-cfg].
- Custom configurations must be registered in one of two places:
  - Dynamically from `build.rs`: `println!("cargo::rustc-check-cfg=cfg(api_ver, values(\"1\", \"2\"))");` (declare **all** possible values, even those inactive in the current build) ✅[^build-scripts].
  - Statically in `Cargo.toml` when no build script is involved: `[lints.rust] unexpected_cfgs = { level = "warn", check-cfg = ['cfg(static_flag)'] }` ✅[^cargo-check-cfg] ✅[^lab].

### 3. Build script (`build.rs`) protocol and caching
- **Double-colon syntax:** modern Cargo prefers `cargo::key=value` over legacy `cargo:key=value` ✅[^build-scripts].
- **Common directives:**
  - `cargo::rustc-cfg=KEY[="VALUE"]` and `cargo::rustc-check-cfg=cfg(…)` — pass and register custom cfgs ✅[^build-scripts].
  - `cargo::rustc-env=VAR=VALUE` — expose compile-time variables read via `env!("VAR")` ✅[^build-scripts].
  - `cargo::warning=MESSAGE` / `cargo::error=MESSAGE` — emit diagnostics ✅[^build-scripts]; in the lab, a cached `warning=` line was printed again on a later build in which `build_script_build` did not run (the replay is also covered in [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md), Edge cases) ✅[^lab].
  - `cargo::rerun-if-changed=PATH` and `cargo::rerun-if-env-changed=VAR` — control Cargo's build-script fingerprint ✅[^build-scripts].
- **`OUT_DIR` rule:** build scripts must write generated files only inside `OUT_DIR` and never modify the source directory, or packaging (`cargo package`) and caching break ✅[^build-scripts]. Source files pull in generated Rust code with `include!(concat!(env!("OUT_DIR"), "/generated.rs"));` ✅[^lab].
- **Host vs target rule:** `build.rs` is compiled and executed for the **host** (`HOST`), not the target (`TARGET`). Inside `build.rs`, `#[cfg(target_os = …)]` reflects the host OS; always read `CARGO_CFG_TARGET_OS`, `CARGO_CFG_TARGET_ARCH`, `CARGO_CFG_TARGET_FAMILY` and `CARGO_CFG_TARGET_POINTER_WIDTH` from `std::env::var` instead ✅[^build-scripts] ✅[^lab].

## Worked example
`lab_cfg_build` combines a manifest `[lints.rust]` check-cfg declaration, a `build.rs` script generating `OUT_DIR/generated.rs`, `#[cfg_attr]`, `cfg!`, and `cfg_select!` (Rust 1.100.0, Windows 11 x64) ✅[^lab]:

```rust
// build.rs (excerpt)
println!("cargo::rustc-check-cfg=cfg(has_fast_path)");
println!("cargo::rustc-check-cfg=cfg(api_ver, values(\"1\", \"2\"))");
println!("cargo::rustc-cfg=has_fast_path");
println!("cargo::rustc-cfg=api_ver=\"2\"");
println!("cargo::rerun-if-changed=data.txt");
println!("cargo::rerun-if-env-changed=LAB_CUSTOM_TAG");
```
```rust
// src/main.rs (excerpt)
include!(concat!(env!("OUT_DIR"), "/generated.rs"));

#[cfg_attr(has_fast_path, derive(Debug, Clone, Copy, PartialEq, Eq))]
struct FastToken(u32);

let family = cfg_select! {
    windows => { "selected: windows" }
    unix => { "selected: unix" }
    _ => { "selected: other" }
};
```

Observed runs in the lab ✅[^lab]:
1. **Initial `cargo run`:** printed `target summary (from build.rs env) = windows/x86_64/windows/64-bit/debug/O0`, `generated data = v1-payload, tag = none`, `has_fast_path active; FastToken = FastToken(7)`, `api_ver = 2`, `static_flag inactive (declared via [lints.rust] unexpected_cfgs)`, `cfg_select! -> selected: windows`.
2. **Touch `src/main.rs` (`cargo build -vv`, `out/lab_cfg_clean.txt` §2c):** Cargo marked only `lab_cfg_build` dirty (`the file src\main.rs has changed`) and did **not** re-run `build_script_build` because `rerun-if-changed=data.txt` narrowed the build-script fingerprint.
3. **Edit `data.txt` (`out/lab_cfg_build.txt` §3, then `cargo build -vv` in `out/lab_cfg_followup.txt` §3b and `out/lab_cfg_clean.txt` §3c):** the program printed `generated data = v2-payload, tag = none`; under `-vv` Cargo marked the build script dirty (`the file data.txt has changed`), re-ran `build_script_build`, regenerated `generated.rs`, and recompiled `main.rs`.
4. **Set `LAB_CUSTOM_TAG=release-42` (`out/lab_cfg_build.txt` §4, and `-vv` in `out/lab_cfg_followup.txt` §2b):** Cargo reported `the env variable LAB_CUSTOM_TAG changed`, re-ran the build script, and the program printed `generated data = v1-payload, tag = release-42`.
5. **Typo check (`out/lab_cfg_clean.txt` §5c, `bad_cfg.rs` with `--check-cfg 'cfg(feature, values("async_io"))'`):**
   - `#[cfg(feature = "asycn")]` → `warning: unexpected cfg condition value: asycn` (`expected values for feature are: async_io`).
   - `#[cfg(my_undeclared_flag)]` → `warning: unexpected cfg condition name: my_undeclared_flag` (`expected names are: feature and 34 more`).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `#[cfg(target_os = "macos")]` on Windows with an invalid identifier inside | Compiles cleanly | `#[cfg]` strips the item before name resolution and type checking ✅[^ref-cfg] ✅[^lab] |
| `if cfg!(target_os = "macos") { nonexistent_call(); }` on Windows | Fails with `E0425` | `cfg!` evaluates to `false` but keeps the branch in the AST for type checking ✅[^ref-cfg] ✅[^lab] |
| Emitting one `cargo::rerun-if-changed=data.txt` | Edits to `src/main.rs` stop rerunning `build.rs` (good), and untracked files are no longer watched ✅[^lab] | Emitting any `rerun-if-*` line replaces Cargo's default whole-package scan with an explicit watch list ✅[^build-scripts]; the default itself is in [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md), Edge cases |
| Calling `#[cfg(target_os = "linux")]` inside `build.rs` when cross-compiling from Windows to Linux | Evaluates to `false` | `build.rs` compiles and runs for `HOST`, not `TARGET`; read `CARGO_CFG_TARGET_OS` instead ✅[^build-scripts] |
| `cargo::rustc-cfg=my_flag` without `cargo::rustc-check-cfg=cfg(my_flag)` | `unexpected_cfgs` warning on every `#[cfg(my_flag)]` | `rustc` checks all reachable cfgs against declared names and values ✅[^check-cfg] ✅[^lab] |
| Cached `cargo::warning=…` line from `build.rs` | Re-printed on later builds of the crate even when `build.rs` stays fresh ✅[^lab] | Same replay as in [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md), Edge cases; use `cargo build -vv` to see whether `build_script_build` actually ran ✅[^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `#[cfg(…)]` / `cfg_select!` | Dead platform branches need not type-check or link against missing OS symbols | Inactive branches can bit-rot until compiled on that target |
| `cfg!(…)` with `if` | Every branch stays type-checked on every target, catching API drift early | Cannot reference target-only types or functions |
| `build.rs` code generation into `OUT_DIR` | Dynamic target probing, schema/table codegen, native library wiring | Extra host compile+run step on clean builds; must maintain accurate `rerun-if-*` lines |
| Static `[lints.rust] unexpected_cfgs` | Zero build script needed for manually passed `--cfg` flags | Must stay in sync with whatever external flags callers pass |

## Takeaways
- Use `cfg!(…)` when both branches share portable types (so the compiler checks both), and `#[cfg(…)]` or `cfg_select!` when branches call OS-specific APIs ✅[^ref-cfg] ✅[^lab]. [rule-candidate]
- Always pair every `cargo::rustc-cfg` in `build.rs` with `cargo::rustc-check-cfg` listing all possible values ✅[^build-scripts] ✅[^lab]. [rule-candidate]
- Inside `build.rs`, inspect `CARGO_CFG_TARGET_*` environment variables rather than `#[cfg(target_*)]` ✅[^build-scripts]. [rule-candidate]
- Emit explicit `cargo::rerun-if-changed` / `cargo::rerun-if-env-changed` directives and write generated files exclusively to `OUT_DIR` ✅[^build-scripts] ✅[^lab]. [rule-candidate]

## Verification status
- Verified: 53 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `lab_cfg_build/` and captured outputs (`out/lab_cfg_build.txt`, `out/lab_cfg_followup.txt`, `out/lab_cfg_clean.txt`; on 2026-12-12 the last two were re-encoded to UTF-8, local paths were redacted and the mislabelled heading of `lab_cfg_followup.txt` §2b was corrected), run on 2026-12-11 natively on Windows 11 x64 (`x86_64-pc-windows-msvc`) with `rustc 1.100.0` and `cargo 1.100.0`. Programs and outputs: [`research/rust/rust-expansion-2026-12-11/`](../../../research/rust/rust-expansion-2026-12-11/README.md). [^lab]
- [Conditional compilation](https://doc.rust-lang.org/reference/conditional-compilation.html) — The Rust Reference, Rust project, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Takeaways (`#[cfg]`, `#[cfg_attr]`, `cfg!`, `cfg_select!`, predicates). [^ref-cfg]
- [Macro `std::cfg_select`](https://doc.rust-lang.org/std/macro.cfg_select.html) — Rust standard library docs, living. Rank 1. Backs: Summary, How it works §1 (`cfg_select!` first-match expansion and `_` fallback). [^cfg-select]
- [Checking Conditional Configurations](https://doc.rust-lang.org/rustc/check-cfg.html) — The rustc book, Rust project, living. Rank 1. Backs: Summary, How it works §2, Edge cases (`--check-cfg`, `unexpected_cfgs`, well-known names kept by `rustc`). [^check-cfg]
- [Cargo Specifics](https://doc.rust-lang.org/rustc/check-cfg/cargo-specifics.html) — The rustc book, Rust project, living. Rank 1. Backs: How it works §2 (Cargo declares every feature as expected; `check-cfg` under `[lints.rust.unexpected_cfgs]`). [^cargo-check-cfg]
- [Build Scripts](https://doc.rust-lang.org/cargo/reference/build-scripts.html) — The Cargo Book, Rust project, living. Rank 1. Backs: Summary, How it works §2–§3, Edge cases, Takeaways (`cargo::` protocol, `OUT_DIR`, `rerun-if-*`, `CARGO_CFG_*`). [^build-scripts]

## Related
- [cargo-workspaces-features-and-profiles.md](cargo-workspaces-features-and-profiles.md) — feature unification, workspaces and build profiles.
- [cargo-config-and-cross-compilation.md](cargo-config-and-cross-compilation.md) — Cargo config precedence, build-script environment variables and cross-compilation.
- `rust/unsafe/ffi-and-c-interop.md` — linking C libraries through `build.rs`.
- `rust/best-practices/lints-formatting-and-ci.md` — configuring `[lints.rust]` across a workspace.

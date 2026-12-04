---
schema: knowledge-doc/v1
type: reference
topic: rust/project-structure
status: verified
applies-to: ["Cargo 1.100.1", "rustc 1.100.1"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [rust/project-structure/cargo-config-build-cache-deep-dive.md]
ranked-sources: true
tags: [rust, cargo, config-toml, cargo-home, environment-variables, rustflags, target-dir, build-dir, build-cache, offline, vendor, source-replacement, cross-compilation, linker]
---

# Cargo configuration, build cache and cross-compilation settings

## Summary
**TL;DR:** Lookup tables for where Cargo reads its settings and which source wins, the configuration keys and environment variables that control the output directory, compiler flags, `[env]`, offline mode, source replacement and cross-compilation, the variables Cargo hands to crates and build scripts, and the build-cache layout of Cargo 1.100. Every precedence row was checked on Cargo 1.100.1 on Windows with a private `CARGO_HOME`.
**Use this when:** you need the exact key, environment variable or flag for a Cargo setting, or which of several conflicting settings applies.
**Not this doc:** manifests, workspaces, features, profiles and `build.rs` basics → `rust/project-structure/cargo-workspaces-features-and-profiles.md`; why each row behaves as it does, with the raw runs and the "always Dirty" case → `rust/project-structure/cargo-config-build-cache-deep-dive.md`; lock files and release practice → `rust/best-practices/dependencies-and-releases.md`.

## Scope
Cargo configuration files, `CARGO_*` environment variables, `--config` and the build flags that overlap them; the target-dir and build-dir layout; offline builds, directory sources and `cargo vendor`; `[target.<triple>]` settings for cross-compilation. Cargo 1.100.1 and rustc 1.100.1 on an `x86_64-pc-windows-msvc` host. Not covered: alternative registries and credentials, `[patch]`, `[alias]`, `[http]`. The actual musl cross-builds were not run: they need `rustup target add` for each target (a download).

## Catalog

### Where settings come from (weakest first)

| # | Source | Example | Lab result for `build.target-dir` |
|---|---|---|---|
| 1 | `$CARGO_HOME/config.toml` (default `$HOME/.cargo`, `%USERPROFILE%\.cargo` on Windows) ✅[^cfg] ✅[^env] | `target-dir = "td-home"` | `build/td-home`, next to `cargo-home` ✅[^lab] |
| 2 | `.cargo/config.toml` in each parent of the current directory, the deeper one winning ✅[^cfg] | `prec/.cargo/config.toml` | `build/prec/td-ws` ✅[^lab] |
| 3 | `.cargo/config.toml` in the current directory ✅[^cfg] | run from `prec/sub/` | `build/prec/sub/td-sub` ✅[^lab] |
| 4 | Environment `CARGO_<KEY>` ✅[^cfg] | `CARGO_BUILD_TARGET_DIR=td-env` | `build/prec/td-env` ✅[^lab] |
| 5 | `--config KEY=VALUE` or `--config <file>`, merged left to right ✅[^cfg] ✅[^cb] | `--config 'build.target-dir="td-cli"'` | `build/prec/td-cli` ✅[^lab] |
| 6 | A dedicated flag ✅[^cfg] | `--target-dir td-flag` | the build wrote `td-flag` ✅[^lab] |

### Merge and path rules

| Rule | Detail |
|---|---|
| Scalars | Numbers, strings, booleans: the deeper directory wins; `$CARGO_HOME` is lowest ✅[^cfg] |
| Arrays | Joined, higher precedence last ✅[^cfg] |
| Env-variable name | Upper-case the key; dots and dashes become `_`: `target.x86_64-unknown-linux-gnu.runner` → `CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUNNER` ✅[^cfg] |
| Path in a config file | Relative to the parent of the directory holding the file ✅[^cfg] ✅[^lab] |
| Path in an env variable | Relative to the current directory ✅[^cfg] |
| `.cargo/config` and `.cargo/config.toml` both present | The file without extension is used ✅[^cfg] |
| String and table for one key in two files | Merge error "expected string, but found table" ✅[^lab] |

### Build keys

| Key | Environment | Flag | Default | Effect |
|---|---|---|---|---|
| `build.target-dir` | `CARGO_TARGET_DIR`, `CARGO_BUILD_TARGET_DIR` ✅[^cfg] | `--target-dir` ✅[^cb] | `target` at the workspace root ✅[^cfg] | Final artifacts; with both env names set, `CARGO_TARGET_DIR` won ✅[^lab] |
| `build.build-dir` | `CARGO_BUILD_BUILD_DIR` ✅[^bc] | — | same as target-dir ✅[^bc] | Intermediate artifacts (internal layout) ✅[^bc] |
| `build.target` | `CARGO_BUILD_TARGET` | `--target` ✅[^cb] | host ✅[^cb] | Platform(s) to build for; `"host-tuple"` means the host ✅[^cfg] |
| `build.rustflags` | `CARGO_BUILD_RUSTFLAGS` ✅[^env] | — | none | Lowest of four `rustflags` sources ✅[^cfg] |
| `net.offline` | `CARGO_NET_OFFLINE` ✅[^cfg] | `--offline`; `--frozen` = `--locked` + `--offline` ✅[^cb] | `false` ✅[^cfg] | No network; resolution may differ from online ✅[^cb] |

### `rustflags` sources (first found is used, the rest ignored)

| Order | Source | Lab |
|---|---|---|
| 1 | `CARGO_ENCODED_RUSTFLAGS` (separated by `0x1f`) ✅[^cfg] ✅[^env] | — |
| 2 | `RUSTFLAGS` (split on whitespace) ✅[^cfg] ✅[^env] | program saw `["from_env"]` only ✅[^lab] |
| 3 | All matching `target.<triple>.rustflags` and `target.<cfg>.rustflags`, joined ✅[^cfg] | `["from_target"]`, not `from_build` ✅[^lab] |
| 4 | `build.rustflags` ✅[^cfg] | used only when 1–3 are absent ✅[^cfg] |

### `[env]`

| Form | Shell already has the variable | Lab |
|---|---|---|
| `NAME = "v"` | Shell value kept ✅[^cfg] | `from-process` ✅[^lab] |
| `NAME = { value = "v", force = true }` | Config value wins ✅[^cfg] | `forced-by-config` ✅[^lab] |
| `NAME = { value = "dir", relative = true }` | Value becomes an absolute config-relative path ✅[^cfg] | — |

### Cross-compilation keys

| Key | Environment | Notes |
|---|---|---|
| `target.<triple>.linker` | `CARGO_TARGET_<TRIPLE>_LINKER` ✅[^env] | Not overridden by default; a `<triple>` entry beats a `<cfg>` one; two matching `<cfg>` linkers are an error ✅[^cfg]. Passed to rustc as `-C linker=…`; the env value replaced the config value ✅[^lab] |
| `target.<triple>.runner` | `CARGO_TARGET_<TRIPLE>_RUNNER` ✅[^cfg] | Wraps executables for `cargo run`, `test`, `bench` ✅[^cfg] |
| `target.<triple>.rustflags`, `target.<cfg>.rustflags` | — | Joined when several match ✅[^cfg] |

| Check on 1.100.1 (no target installed) | Result |
|---|---|
| `rustc --print target-list` | 332 targets, including `x86_64-unknown-linux-musl` and `aarch64-unknown-linux-musl` ✅[^lab] |
| `rustc --print cfg --target aarch64-unknown-linux-musl` | Works without the target: `target_arch="aarch64"`, `target_env="musl"`, `target_os="linux"`, `target_pointer_width="64"` ✅[^lab] |
| `cargo build --target x86_64-unknown-linux-musl` | Build script ran on the host, then E0463 "can't find crate for `std`" with help `rustup target add x86_64-unknown-linux-musl` ✅[^lab] |
| The cross-build itself, `file` on the output | Not run: needs the target download |

### Variables Cargo sets

| For | Variable | Value in the lab |
|---|---|---|
| Crates (`env!`) | `CARGO_PKG_NAME`, `CARGO_PKG_VERSION`, `CARGO_MANIFEST_DIR` ✅[^env] | `cfglab`, `0.3.1` ✅[^lab] |
| Build scripts (`std::env::var`) | `TARGET`, `HOST` ✅[^env] | both `x86_64-pc-windows-msvc` ✅[^lab] |
| Build scripts | `PROFILE` (`release` or `debug`, use discouraged), `OPT_LEVEL` ✅[^env] | `debug`, `0` ✅[^lab] |
| Build scripts | `CARGO_CFG_TARGET_OS`, `CARGO_CFG_TARGET_POINTER_WIDTH` (use these, not `cfg!`, which sees the host) ✅[^env] | `windows`, `64` ✅[^lab] |
| Build scripts | `OUT_DIR`, never cleaned between builds ✅[^env] | `…/debug/build/cfglab/<hash>/out` ✅[^lab] |

### Build-cache layout (Cargo 1.100)

| Path (under the target dir) | Holds |
|---|---|
| `debug/`, `release/`, `<profile>/` | Final artifacts; `dev`/`test` share `debug`, `release`/`bench` share `release` ✅[^bc] |
| `<triple>/debug/` … | Output of `--target` builds, even for the host triple ✅[^bc] ✅[^lab] |
| `debug/<name>.d` | Dep-info, absolute paths by default (`build.dep-info-basedir` makes them relative) ✅[^bc] ✅[^lab] |
| `debug/incremental/` | rustc incremental cache ✅[^bc] ✅[^lab] |
| `debug/build/<pkg>/<hash>/fingerprint/`, `…/out/` | Fingerprints and build-script output; the build-dir layout is internal and changed in 1.100.0 ✅[^bc] ✅[^lab] |
| `cargo-timings/cargo-timing.html` | `--timings` report ✅[^cb], plus a timestamped copy ✅[^lab] |
| `doc/`, `package/` | `cargo doc`, `cargo package` output ✅[^bc] |

### Offline and vendoring

| Situation | Result on 1.100.1 |
|---|---|
| `--offline`, dependency never fetched | "no matching package named `minidep` found" ✅[^lab] |
| `[source.crates-io] replace-with = "<name>"` + `[source.<name>] directory = "…"` | Builds from the directory; the lock file still names crates.io ✅[^sr] ✅[^lab] |
| `cargo vendor` with a replaced source | Ignores `[source]` and fails offline; `--respect-source-config` reads it ✅[^cv] ✅[^lab] |
| `cargo vendor` output | Crates plus `.cargo-checksum.json` each, and the config snippet on stdout ✅[^cv] ✅[^lab] |
| Edited file under `vendor/` | "the listed checksum … has changed"; use `[patch]` ✅[^sr] ✅[^lab] |

## Lookup notes
- `RUSTFLAGS` hides every `rustflags` entry in config files; a `[target.<triple>]` entry hides `build.rustflags` ✅[^cfg] ✅[^lab].
- With `--target`, build scripts and proc macros are built separately and do not receive `RUSTFLAGS` ✅[^bc].
- A custom-named target dir inside the package plus a build script without `cargo::rerun-if-changed` made every build `Dirty … the precalculated components changed`; moving the target dir out, or declaring `rerun-if-changed`, gave `Fresh` ✅[^lab]. Cargo's default `<package>/target`, and a target dir set to `target` with `--config`, also gave `Fresh` on the second build, while `td-ws` was `Dirty` again ✅[^t200] (package copies in a git-ignored folder, as in the lab).
- Changing `RUSTFLAGS` builds a separate unit; switching back was `Fresh` ✅[^lab].
- Source replacement assumes identical code in both sources; it is not for patches or private registries ✅[^sr].
- Use a private `CARGO_HOME` and `CARGO_NET_OFFLINE=true` to test configuration without touching the user's own cache (analysis, ours; this is how the lab ran).

## Takeaways
- Put project build settings in the workspace's `.cargo/config.toml` and keep `RUSTFLAGS` out of CI environments unless it should replace every config entry. [rule-candidate]
- Set `[env]` values with `force = true` when the build must not depend on the caller's shell. [rule-candidate]
- Keep a custom target dir outside the package, or give every build script `cargo::rerun-if-changed`. [rule-candidate]
- For air-gapped builds, commit `vendor/` with the printed `[source]` snippet and build with `--frozen`. [rule-candidate]
- Before a cross-build, install the target's standard library; a `[target.<triple>] linker` alone is not enough.

## Verification status
- Verified: 99 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/rust/cargo-config-2026-12-04/` — packages, private `CARGO_HOME` config, `run.sh` and raw outputs `out/01_precedence.txt` … `out/06_vendor.txt`; Windows 11 x64 native, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, `rustc 1.100.1`, 2026-12-04. [^lab]
- `research/rust/cargo-config-2026-12-04/t200-rerun/` — the T-200 re-run of the fingerprint case: the default `target` dir (`out/R1_default_target.txt:43`), `target` set with `--config` (`out/R1b_named_target.txt:43`) and the original `td-ws` (`out/R1c_control_td_ws.txt:37`); same machine and toolchain, private `CARGO_HOME`, `CARGO_NET_OFFLINE=true`, 2026-12-04. [^t200]
- `rust/project-structure/cargo-config-build-cache-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).
- [Configuration](https://doc.rust-lang.org/cargo/reference/config.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: Catalog, Lookup notes. [^cfg]
- [Environment Variables](https://doc.rust-lang.org/cargo/reference/environment-variables.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: Catalog. [^env]
- [Build Cache](https://doc.rust-lang.org/cargo/reference/build-cache.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: Catalog, Lookup notes. [^bc]
- [Source Replacement](https://doc.rust-lang.org/cargo/reference/source-replacement.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: Catalog, Lookup notes. [^sr]
- [cargo build](https://doc.rust-lang.org/cargo/commands/cargo-build.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: Catalog. [^cb]
- [cargo vendor](https://doc.rust-lang.org/cargo/commands/cargo-vendor.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: Catalog. [^cv]

## Related
- `rust/project-structure/cargo-config-build-cache-deep-dive.md` — mechanisms, raw runs, worked examples.
- `rust/project-structure/cargo-workspaces-features-and-profiles.md` — manifests, features, profiles, `build.rs`.
- `rust/best-practices/dependencies-and-releases.md` — lock files, `--locked` and releases.

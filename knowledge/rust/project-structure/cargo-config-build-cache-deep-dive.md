---
schema: deep-dive/v1
topic: rust/project-structure
status: draft
applies-to: ["Cargo 1.100.1, rustc 1.100.1", "x86_64-pc-windows-msvc host, Windows 11 x64 native", "Cargo source and Cargo Book source at commit 3acc79c0c (Cargo 0.101.0), read 2026-12-04"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: rust/project-structure/cargo-config-and-cross-compilation.md, on: 2026-12-04 }
ranked-sources: true
tags: [rust, cargo, config-toml, cargo-home, environment-variables, rustflags, target-dir, build-dir, build-cache, fingerprint, offline, vendor, source-replacement, cross-compilation, musl, linker]
---

# Cargo configuration, the build cache, offline builds and cross-compilation: a lab deep dive

## Summary
**TL;DR:** Cargo reads settings from `$CARGO_HOME/config.toml` (weakest), then `.cargo/config.toml` files in each parent of the current directory and in the current directory itself (the deeper, the stronger), then `CARGO_*` environment variables, then `--config` arguments, then dedicated flags such as `--target-dir` (strongest). Corrected on 2026-12-04: this sentence used to list the current directory and its parents first and `$CARGO_HOME/config.toml` second under "the later in that list, the stronger", which would make the home config beat the project config; the Configuration page and the lab's §1 table show the opposite. One Windows lab with a private `CARGO_HOME` and Cargo kept offline set `build.target-dir` at six levels and read back which won, then checked `rustflags` sources, `[env]`, what makes a build "Dirty", the 1.100 build-cache layout, vendoring through source replacement, and a cross-compilation config whose build stops only at the missing target standard library.
**Use this when:** a setting "does not take effect", CI and laptops build differently, builds rebuild for no visible reason, you need offline or vendored builds, or you prepare a cross-compiled release.
**Depth:** the config hierarchy and precedence, measured; config-relative paths; the four `rustflags` sources; `[env]` with and without `force`; build-script variables for host and target; fingerprints, including a self-inflicted "always Dirty" case; the target-dir and build-dir layout of Cargo 1.100; `--timings` output location; directory sources, `cargo vendor` and `--frozen`; `[target.<triple>]` linkers and `CARGO_TARGET_<TRIPLE>_LINKER`. Not covered: alternative registries and their authentication, `[patch]`, sccache in practice, the actual musl builds (not run: they need a target download).

## 1. Mental model

**Analogy:** Cargo's settings are notes stuck on top of each other. The note at the bottom is in your home folder (`$CARGO_HOME/config.toml`); each project folder on the way to where you run Cargo adds a note on top, the deepest folder's on top of all of them; an environment variable is a note held in your hand; `--config` and flags are what you say out loud at the moment. For a single value, the top-most note wins; lists are stapled together.

**Artifact:** one key, `build.target-dir`, set at each level and read back with `cargo metadata` (paths shortened to the lab folder) ✅[^lab]:

| Added level | Where Cargo would put the build |
|---|---|
| `$CARGO_HOME/config.toml`: `"td-home"` | `build/td-home` |
| `prec/.cargo/config.toml`: `"td-ws"` | `build/prec/td-ws` |
| run from `prec/sub/`, whose config says `"td-sub"` | `build/prec/sub/td-sub` |
| `CARGO_BUILD_TARGET_DIR=td-env` | `build/prec/td-env` |
| `--config 'build.target-dir="td-cli"'` | `build/prec/td-cli` |
| `--target-dir td-flag` | the build wrote `build/prec/td-flag` |

## 2. Concept architecture

```text
 weakest ─────────────────────────────────────────────────────────────────────► strongest
 $CARGO_HOME/config.toml → /.cargo/config.toml → … → <cwd>/.cargo/config.toml → CARGO_* env → --config → flag
         (merged: deeper directory wins for numbers, strings and booleans; arrays are joined)

 cargo build ──► resolves config ──► fingerprints each unit ──► rustc (+ build scripts on the host)
                                         │                          │
                               Fresh / Dirty / new unit      target-dir: final artifacts (exe, .d, cargo-timings)
                                                             build-dir: internal (build/<pkg>/<hash>/{fingerprint,out}, incremental)
```

**Actors:**

- **Config files** — their job: hold settings per directory and per user, via `.cargo/config.toml` in each ancestor and `$CARGO_HOME/config.toml` ✅[^cfg].
- **Environment** — its job: override files for one shell or CI job, via `CARGO_<KEY>` names and a few special variables (`RUSTFLAGS`, `CARGO_TARGET_DIR`) ✅[^cfg] ✅[^env].
- **Command line** — its job: override everything for one run, via `--config` and flags ✅[^cfg] ✅[^cb].
- **Cargo's fingerprinting** — its job: decide whether each unit is up to date, reported as `Fresh` or `Dirty` with `-v` ✅[^lab].
- **rustc and build scripts** — their job: compile for the target; build scripts and proc macros run on the host ✅[^bc].
- **Sources** — their job: supply dependency code; crates.io can be replaced by a local directory ✅[^sr].

**The lab.** `research/rust/cargo-config-2026-12-04/`: Windows 11 x64 native, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, `rustc 1.100.1`, host `x86_64-pc-windows-msvc`, no other target installed. `run.sh` copies the packages into `build/`, uses `CARGO_HOME=build/cargo-home` and `CARGO_NET_OFFLINE=true`, and records every command with its exit code in `out/` ✅[^lab].

## 3. How it works

### 3.1 Files, merging and precedence

Cargo looks for config files in the current directory and every parent, then `$CARGO_HOME/config.toml` ✅[^cfg]. For numbers, strings and booleans the deeper directory wins and the home directory has the lowest priority; arrays are joined, higher-precedence items last ✅[^cfg]. Environment variables override files, and `--config` overrides environment variables ✅[^cfg]. The lab's table in §1 follows this order exactly ✅[^lab]. `--target-dir` beat both `--config` and the environment ✅[^lab]; the configuration page lists `build.target-dir` as overridden by `--target-dir` ✅[^cfg].

Two names for one key: `CARGO_TARGET_DIR` and `CARGO_BUILD_TARGET_DIR` both set `build.target-dir` ✅[^cfg]. With both exported, `CARGO_TARGET_DIR` won (`td-env2`) ✅[^lab]; the pages do not state an order between them ✅[^cfg] ✅[^env] (analysis, ours: do not set both).

Cargo also reads `.cargo/config` without the extension, and prefers it when both exist ✅[^cfg].

### 3.2 Relative paths

A path in a config file is relative to the parent of the directory holding the file; a path in an environment variable is relative to the current directory ✅[^cfg]. So `$CARGO_HOME/config.toml` with `"td-home"` resolved to a sibling of `cargo-home`, not inside it, and the project config's `"td-ws"` resolved next to `.cargo/` ✅[^lab]. `--config build.target-dir="td-cli"` resolved against the current directory ✅[^lab].

### 3.3 Environment variable names

Each key `foo.bar` can be given as `CARGO_FOO_BAR`: upper-case, dots and dashes become underscores, e.g. `target.x86_64-unknown-linux-gnu.runner` → `CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUNNER` ✅[^cfg]. `CARGO_TARGET_<triple>_LINKER` follows the same rule ✅[^env]; `CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER=lab-linker` replaced the config's `rust-lld` in the rustc command (`-C linker=lab-linker`) ✅[^lab]. `CARGO_HOME` moves the cache of registry index and git checkouts, default `$HOME/.cargo` (`%USERPROFILE%\.cargo` on Windows) ✅[^env].

### 3.4 `rustflags`: four sources, the first one wins

The sources are checked in order and the first found is used: `CARGO_ENCODED_RUSTFLAGS`, `RUSTFLAGS`, all matching `target.<triple>.rustflags` and `target.<cfg>.rustflags` joined, then `build.rustflags` ✅[^cfg]. The lab's config had `build.rustflags = ["--cfg", "from_build"]` and `[target.x86_64-pc-windows-msvc] rustflags = ["--cfg", "from_target"]`: the program saw `["from_target"]` only; with `RUSTFLAGS="--cfg from_env"` it saw `["from_env"]` only ✅[^lab]. Flags do not add up across sources (analysis, ours, from the observed output) ✅[^cfg] ✅[^lab]. With `--target`, build scripts and proc macros are built separately for the host and do not get `RUSTFLAGS` ✅[^bc].

### 3.5 `[env]`

`[env]` sets environment variables, but by default does not override a variable already in the environment; `force = true` does, and `relative = true` makes the value a config-relative absolute path ✅[^cfg]. Observed ✅[^lab]: config value `from-ws-config` used when unset; `LAB_GREETING=from-process` in the shell won; `{ value = "forced-by-config", force = true }` passed with `--config` won over the shell. A plain string in one file and a table for the same key in another cannot be merged: "failed to merge config value … expected string, but found table" ✅[^lab].

### 3.6 Build scripts see the target

Build scripts read `TARGET`, `HOST`, `OUT_DIR`, `PROFILE`, `OPT_LEVEL` and `CARGO_CFG_*` at run time; `cfg!` inside a build script checks the host, so `CARGO_CFG_*` should be used instead ✅[^env]. The lab's build script printed `TARGET=x86_64-pc-windows-msvc`, `HOST=x86_64-pc-windows-msvc`, `PROFILE=debug`, `OPT_LEVEL=0`, `CARGO_CFG_TARGET_OS=windows`, `CARGO_CFG_TARGET_POINTER_WIDTH=64` ✅[^lab]. In the musl builds, Cargo first ran the build script (built for the host) and only then failed compiling the crate for the target ✅[^lab].

### 3.7 Fingerprints: Fresh, Dirty, or a new unit

With `-v`, Cargo prints `Fresh` for an up-to-date unit and `Dirty … <reason>` before rebuilding ✅[^lab]. Observed:

| Step | Result |
|---|---|
| Same build twice, target dir outside the package | second: `Fresh` ✅[^lab] |
| `RUSTFLAGS="--cfg from_env"`, then back to no `RUSTFLAGS` | `Compiling` (no `Dirty` line), then `Fresh`: both variants stayed cached side by side ✅[^lab] |
| `touch src/main.rs` | `Dirty cfglab …: the precalculated components changed` ✅[^lab] |
| Target dir `td-ws` **inside** the package, `build.rs` without `rerun-if-changed`, same build twice | `Dirty … the precalculated components changed` on **every** build ✅[^lab]; the T-200 re-run on a fresh copy reproduced it: second build `Dirty cfglab v0.3.1 (…\build\ws-td): the precalculated components changed` ✅[^t200] (`t200-rerun/out/R1c_control_td_ws.txt:37`) |
| Same, but `build.rs` prints `cargo::rerun-if-changed=build.rs` | second: `Fresh` ✅[^lab] |
| Default `target` directory inside the package, no `rerun-if-changed` | second: `Fresh` ✅[^t200]: with no `target-dir` in any config, `cargo metadata` gave `…\build\ws-default\target` and the second `cargo build --offline -v` printed `Fresh cfglab v0.3.1 (…\build\ws-default)` (`t200-rerun/out/R1_default_target.txt:19, 43`). Corrected on 2026-12-04: this row was marked verified from the lab, but neither `run.sh` nor `out/03_fingerprint.txt` contains a build with the default `target` directory, so it was marked unverified until a re-run; the T-200 re-run the same day settled it |
| A target dir set explicitly to `target` (`--config 'build.target-dir="target"'`), no `rerun-if-changed` | second: `Fresh` ✅[^t200] (`t200-rerun/out/R1b_named_target.txt:19, 43`) |

The mechanism of the "always Dirty" row, from the Cargo Book and Cargo's source at the 1.100.1 commit (`3acc79c0c`):

1. **Build script without `rerun-if`:** Cargo reruns it whenever any file in the package changes, scanning the whole package directory ✅[^bs].
2. **Its fingerprint:** such a script gets a `Precalculated` fingerprint; for a path package that is the mtime (last modification time) and path of the newest file in the package's file list, and when the string differs from the last build Cargo reports "the precalculated components changed" ✅[^cargo-src].
3. **The file list:** when no git repository tracks the package's `Cargo.toml`, Cargo walks the directory. The walk skips names starting with a dot, the manifest's `exclude` entries, sub-directories that hold their own `Cargo.toml`, and a directory named `target` directly in the package root: by that name only, not by the configured target dir ✅[^cargo-src].
4. **The lab, read with steps 1–3:** `td-ws` inside the package was walked, each build wrote newer files into it, so the next build found a newer newest file and was `Dirty` again. A root directory named `target` was skipped whether it was Cargo's default or set with `--config`, which matches the T-200 re-run: both stayed `Fresh` while `td-ws` was `Dirty` ✅[^t200].

Scope: the lab and the re-run built copies in a git-ignored folder, so the copy's `Cargo.toml` was not in git's index and the walk applied. For a package whose `Cargo.toml` git tracks, Cargo lists the files through git instead; that path was neither run nor read here. (Updated on 2026-12-04, T-201: this paragraph read "The likely mechanism of the "always Dirty" row: a build script without `rerun-if-changed` is rerun whenever any file in the package changes, the build itself writes into `td-ws` inside the package, and the default `target` directory is excluded from that scan while a custom name is not", marked unverified, "none of the cited pages states it; the lab shows only the effect and both cures", and said "Cargo's source was not read"; the Build Scripts chapter and Cargo's source now back each step, and step 3 makes "the default `target` directory" exact: any root directory named `target` is skipped.)

### 3.8 The build cache

By default both the target-dir (final artifacts for users) and the build-dir (Cargo's intermediate files) are `target/` at the workspace root; `CARGO_TARGET_DIR`, `build.target-dir` or `--target-dir` move the first, `CARGO_BUILD_BUILD_DIR` or `build.build-dir` the second ✅[^bc]. Profiles get their own directories (`dev` and `test` share `debug/`, `release` and `bench` share `release/`, custom profiles their own name), and a build with `--target` goes under `<triple>/` ✅[^bc]. The build-dir layout is internal, subject to change, and was changed in Cargo 1.100.0 ✅[^bc].

What the lab's `td-ws` held after a dev build, a `--release` build, a `--target x86_64-pc-windows-msvc` build and a `--timings` build ✅[^lab]:

```text
td-ws/CACHEDIR.TAG
td-ws/cargo-timings/cargo-timing.html  (+ cargo-timing-<UTC timestamp>-<hash>.html)
td-ws/debug/cfglab.exe, cfglab.d, build/cfglab/<hash>/{fingerprint/, out/}, incremental/, examples/
td-ws/release/cfglab.exe, …
td-ws/x86_64-pc-windows-msvc/debug/cfglab.exe, …   (explicit --target, even the host's, gets its own tree)
```

There was no `deps/` or `.fingerprint/` directory at the depth listed; fingerprints sat under `build/<package>/<hash>/fingerprint/` ✅[^lab], consistent with the 1.100 layout change ✅[^bc]. The `.d` file listed absolute paths (`…\cfglab.exe: …\build.rs …\src\main.rs`), as the page says dep-info does by default ✅[^bc] ✅[^lab]. `--timings` writes `cargo-timing.html` under `target/cargo-timings` ✅[^cb]; the lab also found a timestamped copy ✅[^lab]. Sharing built dependencies across workspaces is left to sccache via `RUSTC_WRAPPER` ✅[^bc].

### 3.9 Offline builds, source replacement and vendoring

`--offline` (or `net.offline = true`, `CARGO_NET_OFFLINE`) keeps Cargo off the network and may resolve differently from an online run; `--frozen` is `--locked` plus `--offline` ✅[^cb] ✅[^cfg]. With an empty `CARGO_HOME`, `cargo build --offline` for a crate depending on `minidep = "0.1"` failed: "no matching package named `minidep` found, location searched: crates.io index" ✅[^lab].

Source replacement swaps one source for another under the assumption that both hold exactly the same code; a replacement may not add crates the original lacks, so it is not for patching or private registries ✅[^sr]. A directory source holds unpacked crates, each with a `.cargo-checksum.json` that guards against accidental edits, not malicious ones; `cargo vendor` manages them ✅[^sr]. The lab's hand-made directory source, enabled with `[source.crates-io] replace-with = "lab-local"`, built and ran (`minidep says: hello from a directory source`), and `Cargo.lock` still recorded `source = "registry+https://github.com/rust-lang/crates.io-index"` with the directory's `package` checksum ✅[^lab].

`cargo vendor` copies crates.io and git dependencies into a directory and prints the config needed to use it ✅[^cv]. It ignores `[source]` configuration unless `--respect-source-config` is given ✅[^cv]: plain `cargo vendor --offline` failed with "failed to load lockfile … no matching package named `minidep`", and with the flag it vendored and printed the `[source.vendored-sources] directory = "vendor"` snippet ✅[^lab]. Switched to that config, `cargo run --frozen` worked with the original source deleted; after one line was appended to `vendor/minidep/src/lib.rs`, a clean `cargo build --frozen` failed: "the listed checksum of … src/lib.rs has changed … directory sources are not intended to be edited, … `[patch]` is used with a forked copy" ✅[^lab].

### 3.10 Cross-compilation

`--target <triple>` (or `build.target`) builds for another platform and puts the output in a separate directory ✅[^cb] ✅[^bc]. `[target.<triple>]` sets `linker`, `runner` and `rustflags`; a `<triple>` linker beats a `<cfg>` one, and two matching `<cfg>` linkers are an error ✅[^cfg]. The lab's config:

```toml
[target.x86_64-unknown-linux-musl]
linker = "rust-lld"
[target.aarch64-unknown-linux-musl]
linker = "rust-lld"
```

rustc 1.100.1 knows 332 built-in targets, both musl targets among them, and prints their `cfg` without the target installed (`target_arch="aarch64"`, `target_env="musl"`, `target_os="linux"`, `target_pointer_width="64"`) ✅[^lab]. `cargo build --target x86_64-unknown-linux-musl` passed `-C linker=rust-lld` to rustc and stopped at E0463 "can't find crate for `std`", note "the `x86_64-unknown-linux-musl` target may not be installed", help `rustup target add x86_64-unknown-linux-musl`; the aarch64 build and `--config build.target="aarch64-unknown-linux-musl"` failed the same way ✅[^lab].

**Not run:** the cross-builds themselves and checking the binaries with `file` need `rustup target add x86_64-unknown-linux-musl aarch64-unknown-linux-musl`, a download. That the `rust-lld` linker setting is enough to link these static musl binaries on a Windows host is ⚠️ unverified (analysis, ours: Rust's musl targets ship their own C runtime objects, but this lab could not confirm the link step).

## 4. Worked examples

### 4.1 "My setting has no effect"

The project config says `build.rustflags = ["--cfg", "from_build"]`, but the program never sees `from_build` ✅[^lab]. Steps: (1) list the four `rustflags` sources in order ✅[^cfg]; (2) the shell has no `RUSTFLAGS`; (3) the same file also has `[target.x86_64-pc-windows-msvc] rustflags`, which outranks `build.rustflags` ✅[^cfg]; (4) the program printed `["from_target"]` ✅[^lab]. Fix: put shared flags in the `target` table too, or only in one place (analysis, ours).

### 4.2 An air-gapped build

1. With network access once, `cargo vendor` writes `vendor/` and prints the `[source]` snippet ✅[^cv].
2. Commit `vendor/` and add the snippet to `.cargo/config.toml` ✅[^sr].
3. On the build machine, `cargo build --frozen` ✅[^cb]; the lab's equivalent printed `minidep says: hello from a directory source` with the original source removed ✅[^lab].
4. Any edit inside `vendor/` fails the build with a checksum error; use `[patch]` with a fork instead, as the error suggests ✅[^lab].

## 5. Reference & invariants

| Setting | Config key | Environment | Flag | Lab |
|---|---|---|---|---|
| Output directory | `build.target-dir` | `CARGO_TARGET_DIR`, `CARGO_BUILD_TARGET_DIR` | `--target-dir` | ✅[^lab] ✅[^cfg] |
| Internal build directory | `build.build-dir` | `CARGO_BUILD_BUILD_DIR` | — | ✅[^bc] |
| Target platform | `build.target` | `CARGO_BUILD_TARGET` | `--target` | ✅[^cfg] ✅[^lab] |
| Compiler flags | `target.<triple>.rustflags`, `build.rustflags` | `CARGO_ENCODED_RUSTFLAGS`, `RUSTFLAGS`, `CARGO_BUILD_RUSTFLAGS` | — | ✅[^cfg] ✅[^env] ✅[^lab] |
| Linker | `target.<triple>.linker` | `CARGO_TARGET_<TRIPLE>_LINKER` | — | ✅[^cfg] ✅[^env] ✅[^lab] |
| Offline | `net.offline` | `CARGO_NET_OFFLINE` | `--offline`, `--frozen` | ✅[^cfg] ✅[^cb] ✅[^lab] |
| Env for builds | `[env]` (`force`, `relative`) | the variable itself wins unless `force` | — | ✅[^cfg] ✅[^lab] |
| Source replacement | `[source.<name>] replace-with`, `directory` | — | — | ✅[^sr] ✅[^lab] |
| Any key | — | `CARGO_<KEY>` | `--config KEY=VALUE` or a file path | ✅[^cfg] ✅[^cb] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief | What the lab and sources show |
|---|---|
| "`build.rustflags` adds to whatever else is set." | The first source found wins; a `target.<triple>.rustflags` entry or `RUSTFLAGS` silently replaces it ✅[^cfg] ✅[^lab]. |
| "`[env]` sets the variable." | Only when the environment does not already have it, unless `force = true` ✅[^cfg] ✅[^lab]. |
| "A config path is relative to where I run Cargo." | Relative to the parent of the config's directory; only environment values are relative to the current directory ✅[^cfg] ✅[^lab]. |
| "A target dir with a custom name inside the project is harmless." | With a build script lacking `rerun-if-changed`, every build was `Dirty` ✅[^lab]; the default `target` dir in the same package stayed `Fresh` ✅[^t200]. |
| "Changing `RUSTFLAGS` throws away the old build." | The old variant stayed cached and was `Fresh` again on switching back ✅[^lab]. |
| "`cargo vendor` uses my mirror config." | Not unless `--respect-source-config` ✅[^cv] ✅[^lab]. |
| "Vendored code can be patched in place." | Checksums reject it; use `[patch]` ✅[^sr] ✅[^lab]. |
| "`--target` to the host triple is the same as no `--target`." | Output moved to `td-ws/x86_64-pc-windows-msvc/debug/` ✅[^lab]; build scripts and proc macros are then built separately and do not get `RUSTFLAGS` ✅[^bc]. |
| "The `target/` layout is a stable interface." | The build-dir layout is internal and changed in 1.100.0 ✅[^bc]. |
| "A linker setting is all cross-compiling needs." | The target's standard library must be installed first (E0463) ✅[^lab]. |

## References
- `research/rust/cargo-config-2026-12-04/` — packages `ws/` and `vend/` (with the hand-made directory source), `fixtures/cargo-home/config.toml`, `run.sh`, `README.md` (commands, sources, what was not run) and raw outputs `out/01_precedence.txt` … `out/06_vendor.txt`; Windows 11 Pro 10.0.26300 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, private `CARGO_HOME`, `CARGO_NET_OFFLINE=true`, 2026-12-04. [^lab]
- `research/rust/cargo-config-2026-12-04/t200-rerun/` — the T-200 re-run of the fingerprint case (tracker item T-200): copies of `ws/` built twice with `-v` with the default `target` dir (R1), with `--config 'build.target-dir="target"'` (R1b) and with the original `td-ws` (R1c, control); `run.sh`, `README.md` and raw outputs `out/R1_default_target.txt`, `out/R1b_named_target.txt`, `out/R1c_control_td_ws.txt`, `out/summary.txt`; same machine and toolchain as the lab (`out/00_smoke.txt`: `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`), private `CARGO_HOME` without `target-dir`, `CARGO_NET_OFFLINE=true`, 2026-12-04. [^t200]
- [Configuration](https://doc.rust-lang.org/cargo/reference/config.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §2, §3.1–3.5, §3.9, §3.10, §4, §5, §6; for `build.target-dir`, excerpt `research/_audit/t201-sources-2026-12-04/t202/cargo-book-config.txt`, full page text in `research/_audit/t201-sources-2026-12-04/t202/cargo-pages/`. [^cfg]
- [Environment Variables](https://doc.rust-lang.org/cargo/reference/environment-variables.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §2, §3.1, §3.3, §3.6, §5; for the two target-dir variables, excerpt `research/_audit/t201-sources-2026-12-04/t202/cargo-book-environment-variables.txt`, full page text in `research/_audit/t201-sources-2026-12-04/t202/cargo-pages/`. [^env]
- [Build Cache](https://doc.rust-lang.org/cargo/reference/build-cache.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §2, §3.4, §3.8, §3.10, §5, §6. [^bc]
- [Source Replacement](https://doc.rust-lang.org/cargo/reference/source-replacement.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §2, §3.9, §4.2, §5, §6. [^sr]
- [cargo build](https://doc.rust-lang.org/cargo/commands/cargo-build.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §2, §3.1, §3.8–3.10, §4.2, §5. [^cb]
- [cargo vendor](https://doc.rust-lang.org/cargo/commands/cargo-vendor.html) — The Cargo Book (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §3.9, §4.2, §6. [^cv]
- [Build Scripts (Cargo Book source, doc/book/src/reference/build-scripts.md at 3acc79c0c)](https://github.com/rust-lang/cargo/blob/3acc79c0c841844675bc53a605922dbfc441e750/doc/book/src/reference/build-scripts.md) — The Cargo Book (Rust project), commit `3acc79c0c` = Cargo tag 0.101.0 = the `cargo 1.100.1` the lab ran, read 2026-12-04. Rank 1. Backs: §3.7: with no `rerun-if` line Cargo reruns the script when any file in the package changes and scans the whole package directory (lines 51–54, 396–401, 420–423). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/rust-2-cargo-build-script-rerun.txt`. [^bs]
- [Cargo source: src/sources/path.rs at 3acc79c0c](https://github.com/rust-lang/cargo/blob/3acc79c0c841844675bc53a605922dbfc441e750/src/sources/path.rs) — Rust project, commit `3acc79c0c` (Cargo 0.101.0, shipped as `cargo 1.100.1`), read 2026-12-04. Rank 1. Backs: §3.7: the package fingerprint is the newest file's mtime and path (lines 199–206, 973–998); dot-names excluded and git used only when it tracks `Cargo.toml` (lines 583–598, 639–647, 651–654, 685–694); the walk skips sub-packages and a root `target` by name (lines 871–911); and in `src/compiler/fingerprint/mod.rs` a build script without `rerun-if` gets `Precalculated` (lines 268–274, 1874–1892, 2093–2101), compared as "precalculated components changed" (lines 1128–1133; message in `dirty_reason.rs` lines 190–191). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/rust-2-cargo-build-script-rerun.txt`. [^cargo-src]

## Related
- `rust/project-structure/cargo-config-and-cross-compilation.md` — the reference doc synthesized from this dive.
- `rust/project-structure/cargo-workspaces-features-and-profiles.md` — manifests, workspaces, features, profiles and `build.rs`.
- `rust/best-practices/dependencies-and-releases.md` — `--locked`, lock files and release practice.
- `rust/traits-and-generics/const-evaluation-deep-dive.md` — another target-dependent behaviour (`usize` follows the target).

# Cargo configuration, build cache, vendoring and cross-compilation lab (2026-12-04)

Backs `knowledge/rust/project-structure/cargo-config-build-cache-deep-dive.md` and `cargo-config-and-cross-compilation.md` (tracker item T-122). Compile and run checks only; nothing is timed (the `--timings` run only shows where the report is written).

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`; `cargo 1.100.1 (3acc79c0c 2026-11-05)`. Full output: `out/versions.txt`.
- Installed targets: `x86_64-pc-windows-msvc` only. Nothing was downloaded: no crates, no `rustup target add`.
- `run.sh` uses a private `CARGO_HOME` (`build/cargo-home`, its `config.toml` copied from `fixtures/cargo-home/config.toml`) and sets `CARGO_NET_OFFLINE=true`, so the user's own `~/.cargo` is neither read nor written and Cargo never touches the network.

## Layout

| Path | What it is |
|---|---|
| `ws/` | Package `cfglab` 0.3.1: `build.rs` prints the build-script variables as `cargo::warning`s; `src/main.rs` prints `CARGO_PKG_*`, `LAB_GREETING` (from `[env]`) and which `--cfg` flags arrived. `ws/.cargo/config.toml` sets `build.target-dir`, `build.rustflags`, `target.<triple>.rustflags`, musl linkers and `[env]`. `ws/sub/.cargo/config.toml` is a deeper config |
| `fixtures/cargo-home/config.toml` | The `CARGO_HOME`-level config: `build.target-dir = "td-home"`, `net.offline = true` |
| `vend/` | Package `vendlab` depending on `minidep = "0.1"` from crates.io |
| `vend/local-src/minidep-0.1.0/` | A hand-written stand-in for that crate, laid out as a directory source with its own `.cargo-checksum.json` (sha256 of each file; `package` is the sha256 of a fixed string), so no download is needed. `.gitattributes` keeps its line endings unchanged |
| `run.sh` | Copies `ws/` and `vend/` into `build/` (git-ignored) and runs every check there |
| `out/` | Raw outputs, one file per section, each command preceded by `$` and followed by its exit code |

## How to re-run

```bash
bash run.sh          # from this folder, about 20 seconds
```

## What each output shows

| File | Check | Observed |
|---|---|---|
| `01_precedence.txt` | `build.target-dir` set at each level, read back with `cargo metadata` (`tdir` = `cargo metadata --format-version 1 --no-deps --offline \| grep target_directory`) | CARGO_HOME only → `build/td-home`; + project config → `build/prec/td-ws`; from `sub/` → `build/prec/sub/td-sub`; + `CARGO_BUILD_TARGET_DIR=td-env` → `td-env`; + `--config` → `td-cli`; + `--target-dir td-flag` → the build wrote `td-flag`; `CARGO_TARGET_DIR` beat `CARGO_BUILD_TARGET_DIR` (`td-env2`) |
| `02_rustflags_env.txt` | `rustflags` sources and `[env]` | config only → `["from_target"]` (the `target.<triple>` entry, not `build.rustflags`); `RUSTFLAGS` → `["from_env"]` only; `[env]` value used when unset, process value `from-process` wins, `force = true` → `forced-by-config`; a string and a table for the same `[env]` key fail to merge ("expected string, but found table") |
| `03_fingerprint.txt` | Rebuild decisions with `-v` | target dir inside the package and `build.rs` without `rerun-if-changed` → `Dirty … the precalculated components changed` on every build; target dir outside → `Fresh`; `RUSTFLAGS` change → `Compiling`, then back to the old flags → `Fresh`; `touch src/main.rs` → `Dirty`; with `cargo::rerun-if-changed=build.rs` the in-package target dir builds `Fresh` |
| `04_layout.txt` | Build cache after dev, `--release`, `--target x86_64-pc-windows-msvc`, `--timings` | `td-ws/{debug,release}/`, `td-ws/x86_64-pc-windows-msvc/debug/`, `td-ws/cargo-timings/cargo-timing.html` plus a timestamped copy, `CACHEDIR.TAG`, `debug/build/cfglab/<hash>/{fingerprint,out}`, a `.d` dep-info file with absolute paths |
| `05_cross.txt` | Targets known to rustc and the musl builds | 332 built-in targets, both musl targets listed, only the host installed; `aarch64-unknown-linux-musl` cfg printed; each musl build ran the host build script, passed `-C linker=rust-lld` (from config) or `-C linker=lab-linker` (from `CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER`) and stopped at E0463 "can't find crate for `std`" with the hint `rustup target add …` |
| `06_vendor.txt` | Offline builds, source replacement, `cargo vendor` | offline without the crate → "no matching package named `minidep` found"; with `[source.crates-io] replace-with` a directory source → builds and runs; `Cargo.lock` still says `registry+https://github.com/rust-lang/crates.io-index`; `cargo vendor --offline` fails (it ignores `[source]`), `--respect-source-config` vendors and prints the config to use; `cargo run --frozen` from `vendor/` works; an edited vendored file → "the listed checksum … has changed" |

## Not run

- The actual cross-builds to `x86_64-unknown-linux-musl` and `aarch64-unknown-linux-musl`: they need `rustup target add x86_64-unknown-linux-musl aarch64-unknown-linux-musl` (a download of each target's standard library). Checking the result with `file` was therefore not run either.
- `cargo vendor` of real crates.io dependencies: needs a download; the hand-made directory source stands in.
- Build timings were produced but not read or recorded, by design.

## Sources (retrieved 2026-12-04)

| Page | URL | Used for |
|---|---|---|
| The Cargo Book: Configuration | https://doc.rust-lang.org/cargo/reference/config.html | file hierarchy and precedence, env-var naming, `--config`, config-relative paths, `build.target`, `build.target-dir`, `build.rustflags` order, `[target]`, `net.offline`, `[env]`, `[source]` |
| The Cargo Book: Environment Variables | https://doc.rust-lang.org/cargo/reference/environment-variables.html | `CARGO_HOME`, `CARGO_TARGET_DIR`, `RUSTFLAGS`, variables for crates and build scripts, `CARGO_TARGET_<triple>_LINKER` |
| The Cargo Book: Build Cache | https://doc.rust-lang.org/cargo/reference/build-cache.html | target-dir and build-dir, profile directories, `<triple>` directories, dep-info files, layout internal and changed in 1.100.0, sccache |
| The Cargo Book: Source Replacement | https://doc.rust-lang.org/cargo/reference/source-replacement.html | same-source assumption, `replace-with`, directory sources and `.cargo-checksum.json` |
| The Cargo Book: cargo build | https://doc.rust-lang.org/cargo/commands/cargo-build.html | `--target`, `--target-dir`, `--offline`, `--frozen`, `--locked`, `--config`, `--timings` |
| The Cargo Book: cargo vendor | https://doc.rust-lang.org/cargo/commands/cargo-vendor.html | what `cargo vendor` does, the printed config, `--respect-source-config` |

## Re-run

- `t200-rerun/` (2026-12-04, tracker item T-200): the fingerprint case with the default `target` directory (R1), with `target` set by `--config` (R1b) and with `td-ws` again (R1c, control). See its README.

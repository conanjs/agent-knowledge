# T-200 re-run L1 R1/R1b: Cargo fingerprints with the default `target` directory (2026-12-04)

**What.** Re-runs the fingerprint case of this lab (`../out/03_fingerprint.txt`, step 3a) with the target directory left at Cargo's default (`<package>/target`, case R1), with a target directory set explicitly to the same name `target` (case R1b), and, as a control, with the original custom `td-ws` (case R1c). Each package copy has the lab's `build.rs`, which prints no `cargo::rerun-if-changed`.

**Why.** Tracker item T-200, item 1 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §2 and §3 row "L1 Rust"). The row "Default `target` directory inside the package, no `rerun-if-changed` → second: `Fresh`" in `knowledge/rust/project-structure/cargo-config-build-cache-deep-dive.md` §3.7 was marked ⚠️ unverified: neither `../run.sh` nor `../out/03_fingerprint.txt` contains a build with the default directory. R1b separates "the directory is the default" from "the directory is named `target`".

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash; the same machine as the original lab.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5; `cargo 1.100.1 (3acc79c0c 2026-11-05)`: the same versions as `../out/versions.txt` (full output: `out/00_smoke.txt`).
- Private `CARGO_HOME` (`build/cargo-home`) whose `config.toml` (`fixtures/cargo-home/config.toml`) sets only `net.offline = true`, no `build.target-dir`; `CARGO_NET_OFFLINE=true`. Nothing was downloaded.
- The package copies live in `build/`, which `../.gitignore` ignores (`out/00_smoke.txt` records `git check-ignore`), as in the original lab.

## Estimate (written before the main run)

Smoke step under 10 seconds; main stage about 20 seconds (six small debug builds and three `cargo metadata` calls; the original whole lab took about 20 seconds). Durations are not findings here.

## How to re-run

```bash
bash run.sh smoke    # versions; fails fast unless rustc and cargo are 1.100.1
bash run.sh main     # R1, R1b, R1c; writes out/R1*.txt and out/summary.txt
```

## Files

| Path | What it is |
|---|---|
| `run.sh` | The two stages. Copies `../ws` to `build/ws-default`, `build/ws-named` and `build/ws-td`, deletes the `target-dir` line from the first two copies' `.cargo/config.toml`, and logs each command, its output and its exit code (same `run` helper as `../run.sh`) |
| `fixtures/cargo-home/config.toml` | The private `CARGO_HOME` config: `[net] offline = true` only |
| `out/00_smoke.txt` | `rustc -vV`, `cargo -V`, `CARGO_HOME`, `CARGO_NET_OFFLINE`, the `CARGO_HOME` config, `git check-ignore` |
| `out/R1_default_target.txt` | R1: the copy's `.cargo/config.toml` without `target-dir`; `cargo metadata` → `…\build\ws-default\target` (line 19); first build `Compiling` (line 22); second build `Fresh cfglab v0.3.1 (…\build\ws-default)` (line 43); `ls -d */` → `src/ sub/ target/` |
| `out/R1b_named_target.txt` | R1b: `--config 'build.target-dir="target"'`; `cargo metadata` → `…\build\ws-named\target` (line 19); first build `Compiling` (line 22); second build `Fresh` (line 43) |
| `out/R1c_control_td_ws.txt` | R1c control: the original `target-dir = "td-ws"`; `cargo metadata` → `…\build\ws-td\td-ws` (line 20); first build `Compiling` (line 23); second build `Dirty cfglab v0.3.1 (…\build\ws-td): the precalculated components changed` (line 37), then `Compiling` (line 38) |
| `out/summary.txt` | Every `Dirty`, `Fresh` and `Compiling` line of the three files, with file and line |

## Results (main stage run on 2026-12-04, every command exit code 0)

| Case | Target directory | Second `cargo build --offline -v` |
|---|---|---|
| R1 | Cargo's default, `<package>/target` (nothing configured) | `Fresh` (`out/R1_default_target.txt:43`) |
| R1b | `target`, set with `--config 'build.target-dir="target"'` | `Fresh` (`out/R1b_named_target.txt:43`) |
| R1c (control) | `td-ws`, from the project's `.cargo/config.toml`, as in `../out/03_fingerprint.txt` step 3a | `Dirty … the precalculated components changed` (`out/R1c_control_td_ws.txt:37`), the same as the original lab's `../out/03_fingerprint.txt:16` |

The first build of each fresh copy printed `Compiling` with no `Dirty` line, since nothing had been built in that copy yet (the original lab's first 3a build printed `Dirty` because section 2 had already built that copy).

**What this does not show.** Why the custom name is rebuilt and `target` is not: no Cargo source or documentation was read for this re-run. R1b only shows that the result is the same whether `target` is the default or set explicitly. The packages sit in a git-ignored folder inside a git repository; a package tracked by git was not tried.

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

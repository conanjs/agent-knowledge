# T-200 re-run L1 R2: overflow in `const` and `static` initializers and the overflow-checks setting (2026-12-04)

**What.** Four small programs built with `rustc --edition 2024`, like `../run.sh` does:

- `c18`: `const X: u8 = 255 + 1;` (overflow written in the initializer, no `const fn`), debug and `-O`;
- `c19`: the same as a `static`, debug and `-O`;
- `c20`: `../src/c03_overflow_const.rs` unchanged (`const BOOM: u8 = add_one(255);` with `const fn add_one(x: u8) -> u8 { x + 1 }`), debug, `-O`, `-O -C overflow-checks=on`, and debug with `-C overflow-checks=off`;
- `c21`: no overflow; compiled with `--emit=mir` in debug, `-O` and `-O -C overflow-checks=on` to show which bodies get a checked add.

**Why.** Tracker item T-200, item 2 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §2 and §3 row "L1 Rust"). `knowledge/rust/traits-and-generics/const-evaluation-deep-dive.md` §3.4 explains why `c03` built under `-O` with a ⚠️ unverified reading: rustc compiles a `const fn` body with the crate's overflow-check setting, while `const` and `static` initializers are always built with checks; and it notes that a direct `const X: u8 = 255 + 1;` under `-O` was not run.

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash; the same machine as the original lab.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5; `cargo 1.100.1 (3acc79c0c 2026-11-05)`: the same versions as `../out/versions.txt` (full output: `out/00_smoke.txt`).
- Private `CARGO_HOME` (`build/cargo-home`, empty) and `CARGO_NET_OFFLINE=true`, as in `research/rust/cargo-config-2026-12-04/run.sh`; `rustc` alone does not read them. Nothing was downloaded.

## Estimate (written before the main run)

Smoke step under 5 seconds; main stage about 20 seconds (14 `rustc` calls on one-line programs; the original lab's 34 builds took about 10 seconds). Durations are not findings here.

## How to re-run

```bash
bash run.sh smoke    # versions and the debug_assertions cfg with and without -O; fails fast unless rustc is 1.100.1
bash run.sh main     # c18–c21; writes out/<program>.<mode>.txt, the .mir files and out/c21_mir_adds_summary.txt
```

## Files

| Path | What it is |
|---|---|
| `run.sh` | The two stages; each build is logged as in `../run.sh`: the command, the compiler output, `[rustc exit code: N]`, then the program's output and exit code when it built |
| `src/c18_const_item_overflow.rs` … `src/c21_mir_checked_adds.rs` | The four programs |
| `out/00_smoke.txt` | `rustc -vV`, `cargo -V`, `CARGO_HOME`, `CARGO_NET_OFFLINE`; `rustc --print cfg` has `debug_assertions` without `-O` and not with it |

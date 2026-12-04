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
| `out/c18_const_item_overflow.{debug,release}.txt` | `const X: u8 = 255 + 1;`: E0080 in both modes |
| `out/c19_static_overflow.{debug,release}.txt` | `static X: u8 = 255 + 1;`: E0080 in both modes |
| `out/c20_const_fn_overflow_checks.{debug,release,release-checks-on,debug-checks-off}.txt` | `const BOOM: u8 = add_one(255);` under each setting |
| `out/c21_mir_checked_adds.{debug,release}.txt` | `c21` built and run: `8 9 10 2` in both modes |
| `out/c21_mir_checked_adds.{debug,release,release-checks-on}.mir`, `….emit-mir.txt` | The MIR (mid-level intermediate representation) rustc wrote with `--emit=mir`, and the exit code of that call (0 for all three) |
| `out/c21_mir_adds_summary.txt` | Every `AddWithOverflow`, `Add(` and `assert(` line of the three `.mir` files, with its line number and the body it belongs to |

## Results (main stage run on 2026-12-04)

**Overflow in the initializer itself (c18, c19).** Both modes failed with the same message, `` error[E0080]: attempt to compute `u8::MAX + 1_u8`, which would overflow ``, label "evaluation of `X` failed here", `[rustc exit code: 1]` (`out/c18_const_item_overflow.release.txt:2–6, 23`; `out/c19_static_overflow.release.txt:2–6, 11`; the debug files are identical apart from the command line). No `arithmetic_overflow` lint message appeared in any of the four outputs: E0080 alone stopped the build.

**Overflow inside a `const fn` (c20 = c03).**

| Build | rustc exit code | Result | Raw output |
|---|---|---|---|
| debug (overflow checks on by default) | 1 | E0080 "attempt to compute `u8::MAX + 1_u8`, which would overflow", "evaluation of `BOOM` failed inside this call", note "inside `add_one`" | `out/c20_const_fn_overflow_checks.debug.txt:2–12, 29` |
| `-O` | 0 | prints `0`, program exit code 0 | `out/c20_const_fn_overflow_checks.release.txt:2–5` |
| `-O -C overflow-checks=on` | 1 | the same E0080 as debug | `out/c20_const_fn_overflow_checks.release-checks-on.txt:2–12, 29` |
| debug `-C overflow-checks=off` | 0 | prints `0`, program exit code 0 | `out/c20_const_fn_overflow_checks.debug-checks-off.txt:2–5` |

So the outcome follows the `overflow-checks` setting, not `-O`: optimization on with checks on failed, optimization off with checks off built.

**The MIR rustc evaluates (c21).** `--emit=mir` prints each function's normal MIR and, under the heading `// MIR FOR CTFE` (CTFE = compile-time function evaluation), the body the const evaluator runs:

| Body | debug | `-O` | `-O -C overflow-checks=on` |
|---|---|---|---|
| `fn add_one`, `// MIR FOR CTFE` | `_3 = AddWithOverflow(copy _2, const 1_u8);` then `` assert(!move (_3.1: bool), "attempt to compute `{} + {}`, which would overflow", …) `` (`debug.mir:30–31`) | `_0 = Add(move _2, const 1_u8);`, no `assert` (`release.mir:23`) | `AddWithOverflow` + `assert` (`release-checks-on.mir:30–31`) |
| `fn add_one`, run-time MIR | `AddWithOverflow` + `assert` (`debug.mir:10–11`) | `_0 = Add(copy _1, const 1_u8);` (`release.mir:9`) | `AddWithOverflow` + `assert` (`release-checks-on.mir:10–11`) |
| `const DIRECT: u8 = VIA_FN + 1` | `AddWithOverflow` + `assert` (`debug.mir:59–60`) | `AddWithOverflow` + `assert` (`release.mir:47–48`) | `AddWithOverflow` + `assert` (`release-checks-on.mir:59–60`) |
| `static DIRECT_STATIC: u8 = DIRECT + 1` | `AddWithOverflow` + `assert` (`debug.mir:74–75`) | `AddWithOverflow` + `assert` (`release.mir:62–63`) | `AddWithOverflow` + `assert` (`release-checks-on.mir:74–75`) |

(`.mir` paths are `out/c21_mir_checked_adds.<mode>.mir`.) The `const` and `static` initializers carry the checked add and its `assert` under every setting; the `const fn` body, including the copy the const evaluator runs, carries a plain `Add` when overflow checks are off. That matches c18–c20: E0080 comes from the `assert` ("attempt to compute … which would overflow" is the assert's message), and a plain `Add` in `add_one` let `add_one(255)` evaluate to `0`.

**What this does not show.** The rustc source that decides which bodies get checked adds was not read; the evidence is the compiler's own MIR output on 1.100.1. The MIR text format is marked "intended for human consumers only and is subject to change" in the file header.

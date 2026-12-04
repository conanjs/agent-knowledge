# T-206 re-run: the `for` loop in a `const fn` and the wasm32 assertion (2026-12-04)

**What.** Compiler runs, no program output needed:

- `f01`–`f03`, `e01`: the original `../src/c17_for_in_const_fn.rs` again on rustc 1.100.1 (`f01`), the same file on rustc 1.100.0 (`f02`, counter-case), the HIR (high-level intermediate representation) rustc 1.100.1 lowers it to (`f03`), and the two calls a `for` loop desugars to written out by hand (`e01_for_explicit_calls.rs`);
- `f04`, `f05`, `e02`: the original `../src/c05b_wasm_lib.rs` (`const _: () = assert!(usize::BITS == 32);`) built for the host (`f04`) and for `wasm32-unknown-unknown` (`f05`), and the counter-case `e02_wasm_lib_bits64.rs` (the same with `== 64`) for both targets.

**Why.** Tracker item T-206, part 6: the two ⚠️ claims of `knowledge/rust/traits-and-generics/const-evaluation-deep-dive.md` (line numbers at agent-knowledge `main` 8fa7f3b):

| # | Doc:line | Claim (⚠️ unverified before this run) | Runs |
|---|---|---|---|
| 1 | `const-evaluation-deep-dive.md:79` | `for` fails in a `const fn` because it desugars to `IntoIterator` and `Iterator::next` calls, which are not const functions | `f01`–`f03`, `e01` |
| 2 | `const-evaluation-deep-dive.md:124` | `c05b`'s `assert!(usize::BITS == 32)` would pass on wasm32 and fails on the 64-bit host | `f04`, `f05`, `e02` |

The `:243` build-time clause is not part of this run (T-206 part 6b).

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash; the machine of the original lab.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5; `cargo 1.100.1 (3acc79c0c 2026-11-05)`: the default `stable` toolchain, as in `../out/versions.txt`. `f02` uses the installed `1.100.0` toolchain, `rustc 1.100.0 (0ef1bc386 2026-11-09)` (`out/00_smoke.txt`).
- Only the host target is installed (`rustup target list --installed`, `out/00_smoke.txt`). **Nothing was downloaded.** For wasm32, the smoke stage compiles `core` and `compiler_builtins` for `wasm32-unknown-unknown` with rustc 1.100.1 from the `rust-src` component already installed with the 1.100.0 toolchain (`…/1.100.0-x86_64-pc-windows-msvc/lib/rustlib/src/rust/library/`), with `RUSTC_BOOTSTRAP=1` so the stable compiler accepts the unstable features that the library's own source uses. Between the tags 1.100.0 and 1.100.1, `library/core` differs only in four `iter` files and two `slice` files (`research/_audit/t201-sources-2026-12-04/t206-rust/rust-1.100.0-to-1.100.1-compare.txt`); `usize::BITS` is in none of them.
- `RUSTC_BOOTSTRAP=1` is also used for `f03` only, to allow the unstable `-Zunpretty=hir` flag. `f01`, `f02`, `f04`, `f05`, `e01` and `e02` run without it.

## Estimate

Not written down before the main run (a slip in this re-run): both stages are a handful of `rustc` calls on small files plus two library crates. Durations are not findings here.

## How to re-run

```bash
bash run.sh smoke    # versions; builds the wasm32 core and compiler_builtins; fails fast if either fails
bash run.sh main     # f01-f05, e01, e02 into out/
```

## Files

| Path | What it is |
|---|---|
| `run.sh` | The two stages; each step logs the command, its output and `[exit code: N]` |
| `src/e01_for_explicit_calls.rs` | `IntoIterator::into_iter(0..n)` and `Iterator::next(&mut iter)` called by hand in a `const fn` |
| `src/e02_wasm_lib_bits64.rs` | `c05b` with `usize::BITS == 64` |
| `out/00_smoke.txt` | `rustc -vV` (1.100.1 and 1.100.0), `cargo -V`, the library source paths, the installed targets |
| `out/00_smoke_wasm32_core.txt`, `out/00_smoke_wasm32_compiler_builtins.txt` | The two library builds for wasm32, exit code 0 |
| `out/f01_c17_for.rustc-1.100.1.txt`, `out/f02_c17_for.rustc-1.100.0.txt`, `out/f03_c17_for.hir.txt`, `out/e01_for_explicit_calls.txt` | Claim 1 |
| `out/f04_c05b.host.txt`, `out/f05_c05b.wasm32.txt`, `out/e02_wasm_lib_bits64.{host,wasm32}.txt` | Claim 2 |
| `out/superseded/run-1-no-compiler-builtins/` | Run 1 (see "Superseded") |
| `out/superseded/run-2-edit-not-applied/` | Run 2 (see "Superseded") |
| `timing/run.sh`, `timing/heavy/`, `timing/trivial/` | Part 6b: the timing stages and the two crates (sources, `Cargo.toml`, `Cargo.lock`; `target/` is not committed). `heavy/src/main.rs` holds `ROUNDS = 16`, the value of the last stage run |
| `timing/out/calibrate-rounds-4.txt`, `timing/out/calibrate-rounds-16.txt`, `timing/out/main.txt` | Part 6b raw outputs: versions, CPU, every `cargo clean`, load, build output, wall time, program output and binary size |

## Results (run 3, 2026-12-04)

### Claim 1: why `for` is refused in a `const fn`

- `f01`, rustc 1.100.1: `` error[E0015]: cannot use `for` loop on `std::ops::Range<u32>` in constant functions ``, note "calls in constant functions are limited to constant functions, tuple structs and tuple variants" (`out/f01_c17_for.rustc-1.100.1.txt:2–8`), the same as the original `../out/c17_for_in_const_fn.debug.txt`.
- `f03`, the HIR of the same file on 1.100.1: the loop is lowered to `match into_iter(Range { start: 0, end: n }) { mut iter => loop { match next(&mut iter) { None {} => break, Some { 0: i } => { total += i; } } } }` (`out/f03_c17_for.hir.txt:12–19`).
- `e01`, the two calls written by hand: `` error[E0015]: cannot call non-const method `<std::ops::Range<u32> as IntoIterator>::into_iter` in constant functions `` and the same for `` `<std::ops::Range<u32> as Iterator>::next` `` (`out/e01_for_explicit_calls.txt:2, 10`), each with the same note as `f01`.
- `f02`, the counter-case on rustc 1.100.0: `` error[E0658]: cannot use `for` loop on `std::ops::Range<u32>` in constant functions `` with "see issue #143874", plus "`IntoIterator` is not yet stable as a const trait" and "`Iterator` is not yet stable as a const trait" (`out/f02_c17_for.rustc-1.100.0.txt:2–21`). In 1.100.0 the `Iterator` impl for `Range` was an unstable const impl, so the refusal was a feature gate (E0658), not E0015; 1.100.1 reverted that impl ("Revert \"implement const Iterator for Range\"", `rust-1.100.0-to-1.100.1-compare.txt`).

The rustc 1.100.1 source says the same (excerpt `research/_audit/t201-sources-2026-12-04/t206-rust/rustc-const-check-for-loop.txt`): a call to a trait method whose trait is not const is reported as `FnCallNonConst` (`check.rs:756–785`), and when that call comes from a `for` loop's desugaring (`ForLoopIntoIter` or `ForLoopNext`) the message is "cannot use `for` loop on `{ty}` in {kind}s", E0015 (`ops.rs:248–253`, `diagnostics.rs:366–368`).

### Claim 2: the wasm32 assertion

- `f04`, host (`x86_64-pc-windows-msvc`): `error[E0080]: evaluation panicked: assertion failed: usize::BITS == 32`, "evaluation of `_` failed here" (`out/f04_c05b.host.txt:11–15`).
- `f05`, `--target wasm32-unknown-unknown`: built, exit code 0; only the `unused_visibilities` warning about `pub const _` (`out/f05_c05b.wasm32.txt:2–13`).
- `e02`, the counter-case with `== 64`: wasm32 failed with `error[E0080]: evaluation panicked: assertion failed: usize::BITS == 64` (`out/e02_wasm_lib_bits64.wasm32.txt:11–15`), and the host built it, exit code 0 (`out/e02_wasm_lib_bits64.host.txt:13`). So the wasm32 build did evaluate the assertion; `f05` passed because `usize::BITS` was 32 there.

## Superseded

- `out/superseded/run-1-no-compiler-builtins/`: run 1 built only `core` for wasm32. `f05` and the wasm32 `e02` then failed with E0463 "can't find crate for `compiler_builtins`", because a `#![no_std]` crate needs that crate too. The wasm32 `e02` still printed the E0080 for `== 64` beside the E0463, and `f05` printed no E0080, but a build that fails for another reason does not settle the claim. The smoke stage now builds `compiler_builtins` as well.
- `out/superseded/run-2-edit-not-applied/`: run 2 was started after a scripted edit of `run.sh` that did not apply (the script still built only `core`); its files are byte-identical to run 1's except `00_smoke.txt` (checked with `cmp`). `run.sh` was then edited by hand and run 3 is the result above.

## What this does not show

- No wasm32 program was linked or run: `f05` and `e02` build `rlib` libraries, where the constant is evaluated at compile time and nothing is executed.
- The wasm32 `core` came from the 1.100.0 source compiled by rustc 1.100.1, not from the official `rust-std` component for that target.
- The HIR printout (`-Zunpretty=hir`) is an unstable compiler flag; its format can change between versions.

## Part 6b: build time of a heavy const table (`timing/`, 2026-12-04)

**What and why.** T-206 part 6b, the clause at `const-evaluation-deep-dive.md:243` (line at `main` 8fa7f3b): "longer builds for heavy tables (analysis, ours) ⚠️ unverified". The coordinator kept the machine quiet for this stage (no other lab, no containers) and allowed durations as findings for it.

**How.** Two Cargo crates with no dependencies, built with `cargo build --release` (rustc 1.100.1, cargo 1.100.1, private empty `CARGO_HOME`, offline):

- `timing/heavy/`: `static TABLE: [u32; 65_536] = make_table();`, where the `const fn` runs `ROUNDS` rounds of the 8-step CRC-32 bit loop for each entry (`ROUNDS = 16` in the main stage);
- `timing/trivial/`: the same table type and the same `main` (a wrapping sum of the table), with `static TABLE: [u32; 65_536] = [0u32; 65_536];`.

`timing/run.sh main 16` made one warm-up build (`heavy`), then 3 runs alternating `heavy` and `trivial`. Each run: `cargo clean` of that crate, the CPU load (`Get-CimInstance Win32_Processor`, LoadPercentage), the build timed by the shell (`date +%s%3N` before and after), the CPU load again, then the binary run and its size. Before it, `timing/run.sh calibrate 4` and `calibrate 16` each built `heavy` once to pick `ROUNDS`. Machine: Intel Core i7-10750H, 6 cores, 12 logical processors (`timing/out/main.txt:13–15`).

**Results** (`timing/out/main.txt`; wall time in ms, the CPU load in % before → after):

| Run | `heavy` (ROUNDS = 16) | `trivial` |
|---|---|---|
| warm-up | 10,539 (4 → 1), `:44` | — |
| 1 | 10,493 (7 → 11), `:75` | 424 (7 → 6), `:90` |
| 2 | 10,785 (4 → 3), `:121` | 394 (5 → 8), `:136` |
| 3 | 10,743 (0 → 2), `:167` | 399 (2 → 6), `:182` |
| mean of runs 1–3 | 10,674 | 406 |

- Every `heavy` build printed "warning: constant evaluation is taking a long time" pointing into `make_table`'s inner loop, "the const evaluator is currently interpreting this expression", with help "the constant being evaluated" at `static TABLE` (run 1: `timing/out/main.txt:57–69`), and Cargo's own "Finished `release` profile … in 10.41s" (`:73`). The crate allows `long_running_const_eval`, and the warning still printed.
- Both binaries are 392,704 bytes in every run, and print `entries = 65536`; the heavy table's values differ from the trivial one's (`TABLE[1] = 0xae689191` against 0): the extra ~10.3 s bought no extra bytes.
- Calibration, one build each: `ROUNDS = 4` took 3,307 ms (`timing/out/calibrate-rounds-4.txt:20`, no long-evaluation warning), `ROUNDS = 16` 10,240 ms (`timing/out/calibrate-rounds-16.txt:36`). The build time grew with the amount of const-evaluation work while everything else stayed the same (analysis, ours: two points only).
- CPU load stayed between 0 and 11 % before and after every run.

**Slips.** The "summary" block at the end of `timing/out/main.txt` (`:188–195`) pairs each `wall ms` line with the next run's heading, because its `grep` also matched the warm-up's line; read the per-run lines above it, as the table does. `timing/out/` was not rewritten.

**What this does not show.** One machine, one compiler, one table shape and one `ROUNDS` value in the main stage; the debug profile was not timed; how the cost splits between the const evaluator and the rest of rustc was not measured beyond the warning and the calibration pair.

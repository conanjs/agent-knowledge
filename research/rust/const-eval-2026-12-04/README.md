# Const evaluation, const fn and const generics lab (2026-12-04)

Backs `knowledge/rust/traits-and-generics/const-evaluation-deep-dive.md` and `const-evaluation-and-const-generics.md` (tracker item T-123). Compile and run checks only; nothing is timed.

## Machine and toolchain

- Windows 11 Pro 10.0.26300, x64, native (no container), Git Bash.
- `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5; `cargo 1.100.1 (3acc79c0c 2026-11-05)`. Full output: `out/versions.txt`.
- Installed targets: `x86_64-pc-windows-msvc` only. Nothing was downloaded: no crates, no `rustup target add`.

## How to re-run

```bash
bash run.sh          # from this folder; writes out/*.txt, builds into build/ (git-ignored)
```

`run.sh` compiles every `src/c*.rs` with `rustc --edition 2024` twice (debug, and release with `-O`), runs each binary that built, and records the compiler output, the program output and both exit codes in `out/<name>.<debug|release>.txt`. It then prints `rustc --print cfg` for the host and for `wasm32-unknown-unknown` (`out/c05_target_cfg.txt`), tries to build `src/c05b_wasm_lib.rs` for wasm32 (`out/c05b_wasm_lib.txt`), and compares the release assembly of the two CRC-32 table programs (`out/c06_c07_asm_size.txt`, with the full `.s` files beside it). All runs took about 10 seconds.

## Programs and what they show

| File | Expected | Observed (debug and release agree unless noted) |
|---|---|---|
| `c01_nonconst_call.rs` | compile error | E0015 "cannot call non-const function `not_const` in constant functions" |
| `c02_const_fn_both_ways.rs` | runs | `const item: 144, runtime call: 144` |
| `c03_overflow_const.rs` | compile error | E0080 "attempt to compute `u8::MAX + 1_u8`, which would overflow" |
| `c04_overflow_runtime.rs` | runs | debug: panic "attempt to add with overflow", exit 101; release: `result: 0`, exit 0 |
| `c05_target_usize.rs` | runs | 64 bits, `usize::MAX` = 18446744073709551615, pointer size 8 |
| `c05b_wasm_lib.rs` (wasm32) | not run | E0463 "can't find crate for `core`": the target is not installed. Needs `rustup target add wasm32-unknown-unknown` (a download) |
| `c06_table_const.rs`, `c07_table_runtime.rs` | run | both print `crc32("123456789") = 0xcbf43926`; asm: 104 against 254 instruction lines, table in `.rdata` with its values against `.zero 1024` in `.data` |
| `c08_const_block.rs` | runs | `bufs: [[], [], []]`, `size of u64: 8` |
| `c09_const_block_zst.rs` | compile error | E0080 "evaluation panicked: zero-sized type not allowed", "while instantiating `fn checked_size::<()>`" |
| `c10_repeat_noncopy.rs` | compile error | E0277 "the trait bound `Vec<u8>: Copy` is not satisfied" |
| `c11_const_generics.rs` | runs | `a * t = Matrix([[14, 32], [32, 77]])`, default buffer len 4, `_` inferred N = 3, `{ ONE + 1 }` = 2 |
| `c12_mismatch.rs` | compile error | E0308 "expected `3`, found `2`" |
| `c13_generic_expr.rs` | compile error | "generic parameters may not be used in const operations" (no error code), twice |
| `c14_unused_fn_const.rs` | compile error | E0080 "evaluation panicked: this target is not 16-bit" from a function never called |
| `c15_heap_in_const.rs` | compile error | "`Box::<T>::new_uninit` is not yet stable as a const fn" (and one more unstable fn) |
| `c16_dead_const_block.rs` | either | E0080 in both modes: rustc 1.100.1 evaluated the `const { panic!() }` inside `if false` |
| `c17_for_in_const_fn.rs` | compile error | E0015 "cannot use `for` loop on `std::ops::Range<u32>` in constant functions" |

## Sources (retrieved 2026-12-04)

| Page | URL | Used for |
|---|---|---|
| The Rust Reference: Constant evaluation | https://doc.rust-lang.org/reference/const_eval.html | const contexts, constant expressions, const fn rules, overflow is an error in const contexts, target not host |
| The Rust Reference: Constant items | https://doc.rust-lang.org/reference/items/constant-items.html | inlining, `const _`, free constants always evaluated even in an unused function |
| The Rust Reference: Generic parameters | https://doc.rust-lang.org/reference/items/generics.html | const parameter types, standalone use, braces for expressions, inferred `_`, type/const ambiguity |
| The Rust Reference: Block expressions, const blocks | https://doc.rust-lang.org/reference/expressions/block-expr.html#const-blocks | inline const desugaring, generic parameters in scope, evaluation when executed and in dead code |
| Announcing Rust 1.79.0 | https://blog.rust-lang.org/2024/06/13/Rust-1.79.0/ | inline `const { }` stable in 1.79, `[const { None }; 100]` |

## Re-run

- `t200-rerun/` (2026-12-04, tracker item T-200): overflow in `const` and `static` initializers under debug and `-O` (`c18`, `c19`), `c03` under each `-C overflow-checks` setting (`c20`), and the MIR of checked and unchecked adds (`c21`). See its README.
- `t203-rerun/` (2026-12-04, tracker item T-203): an unused `static` table in the linked `.exe` (`d01`, `d02` with `#[used]`, `c06` as control), whether an unused static is evaluated (`d04`), and the address of a `static` against a `const` (`d03`). See its README.

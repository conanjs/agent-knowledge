---
schema: knowledge-doc/v1
type: concept
topic: rust/traits-and-generics
status: verified
applies-to: ["Rust 1.100.1", "edition 2024"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [rust/traits-and-generics/const-evaluation-deep-dive.md]
ranked-sources: true
tags: [rust, const, const-fn, const-eval, const-context, inline-const, const-generics, compile-time, lookup-table, e0015, e0080]
---

# Const evaluation, `const fn` and const generics

## Summary
**TL;DR:** Five places in Rust are *const contexts*: array lengths, repeat lengths, `const`/`static`/discriminant initializers, const generic arguments and `const { }` blocks. Code there is run by an interpreter inside the compiler, with the compilation target's sizes, and a panic becomes a build error (E0080); an integer overflow inside a `const fn` did so only in a debug build, while a `rustc -O` build wrapped it silently; what decides is the `overflow-checks` setting, which `-O` turns off, and an overflow written directly in a `const` or `static` initializer failed in both modes ✅[^t200] (corrected on 2026-12-04: this sentence said "any overflow or panic becomes a build error", which the lab's own `-O` run contradicts; see How it works 4). A `const fn` is merely *allowed* in those places; called from normal code it is a normal function. Const generic parameters (`const N: usize`) put such values into types, so sizes and dimensions are checked by the type checker.
**Use this when:** you see E0015 or E0080, want a compile-time assertion, build a lookup table at compile time, design an API over fixed sizes, or need to know whether something runs when the program is built or when it runs.
**Not this doc:** const generics among the other advanced trait features (GATs, HRTB, the never type) → `rust/traits-and-generics/advanced-traits-and-type-system.md`; build profiles and `overflow-checks` → `rust/project-structure/cargo-workspaces-features-and-profiles.md`; type layout and `size_of` → `rust/unsafe/memory-layout-and-repr.md`; the full lab with every program and output → `rust/traits-and-generics/const-evaluation-deep-dive.md`.

## Problem
"`const`" appears on items, functions, blocks and generic parameters, and the rules differ for each. Common surprises: a `const fn` called in `main` is not computed at compile time; `x + 1` in a `const fn` is, in a debug build, a build error when called from a const context and a run-time panic when called from ordinary code (with `-O` both wrapped silently in the lab); an assertion in a function nobody calls still breaks the build; `[Vec::new(); 3]` does not compile; `[u8; N + 1]` is rejected in a generic function; and a constant involving `usize` may have a different value for another target than on the developer's machine.

## Mental model
**Analogy:** the compiler carries a pocket calculator. Some blanks in the program (an array length, a `const` value, the `N` in `Buffer<N>`) must be filled by that calculator before the program is shipped. Only "calculator-safe" recipes (`const fn`) may be used in those blanks, and the calculator is set to the target machine's word size. If it hits an error, there is no program to crash yet, so the build fails.

**Artifact:** one `const fn` called in a const context and in ordinary code, from the lab ✅[^lab]:

```rust
const fn add_one(x: u8) -> u8 { x + 1 }
const BOOM: u8 = add_one(255);                        // debug: build fails, E0080; -O: builds, BOOM == 0
let r = add_one(std::hint::black_box(255));           // debug: panics; -O: r == 0
```

## How it works
**5 actors** act on a `const` from source to binary:
- **Programmer** — their job: mark functions usable at compile time, via the `const` qualifier.
- **Const checker (rustc)** — its job: reject code a const context may not contain, via the allowed-expression list; a call to a non-const function is E0015 ✅[^ce] ✅[^lab].
- **Const evaluator (rustc)** — its job: run the allowed code for the compilation target, via an interpreter; failures are E0080 ✅[^ce] ✅[^lab].
- **Type checker** — its job: treat const generic arguments as part of the type, via type equality; a mismatch is E0308 ✅[^lab].
- **Code generator** — its job: write evaluated values into the binary, via data sections ✅[^lab].

1. **Const contexts.** Array type lengths, array repeat lengths, `const`/`static`/enum-discriminant initializers, const generic arguments and `const { }` blocks; expressions there are always evaluated at compile time ✅[^ce]. Elsewhere a constant expression may be evaluated early, without a guarantee ✅[^ce].
2. **What may appear.** Literals, const parameters, paths to functions and constants, tuple/array/struct expressions, blocks with `let` and assignment, field and `usize` index access, non-capturing closures, built-in operators on integers, floats, `bool` and `char`, restricted borrows and dereferences, most casts, calls to const functions, `loop`, `while`, `if` and `match`; no `Drop::drop` may run ✅[^ce]. A `for` loop is E0015 "cannot use `for` loop on `std::ops::Range<u32>` in constant functions" on 1.100.1, so use `while` ✅[^lab]. `const V: Vec<u8> = vec![1, 2, 3];` fails with "`Box::<T>::new_uninit` is not yet stable as a const fn" ✅[^lab].
3. **`const fn`.** A function callable from a const context; tuple struct and variant constructors count ✅[^ce]. Its body uses only constant expressions, it cannot be `async`, and outside a const context it behaves as if `const` were absent ✅[^ce]. The call site decides when it runs: in the lab, `const AT_COMPILE_TIME: u32 = square(12)` and `square(n)` at run time both gave 144 ✅[^lab].
4. **Errors move to the build, with one exception measured.** The Reference says overflow and out-of-bounds indexing are compile errors in a const context and run-time behaviour elsewhere ✅[^ce]. For overflow inside a `const fn` body, rustc 1.100.1 followed the build mode instead (more precisely its overflow-checks setting, as the end of this item shows): the debug build of `const BOOM: u8 = add_one(255)` failed with E0080 "attempt to compute `u8::MAX + 1_u8`, which would overflow", but the `rustc -O` build compiled and printed `0`; the run-time call panicked (exit code 101) in debug and returned 0 with `-O` ✅[^lab]. Panics (`assert!`, `panic!`) failed the build in both modes ✅[^lab]. Corrected on 2026-12-04: this item used to say the lab saw E0080 "in both debug and `-O` builds"; `out/c03_overflow_const.release.txt` shows the `-O` build succeeding. The cause, seen in rustc's own MIR output (`--emit=mir`): a `const fn` body is built with the crate's overflow-checks setting, so under plain `-O` the copy the const evaluator runs (headed `// MIR FOR CTFE`) holds a plain `Add` with no check, while `const` and `static` initializers get `AddWithOverflow` followed by an `assert` whose message matches the E0080 text in all three builds tried (debug, `-O`, `-O -C overflow-checks=on`) ✅[^t200]. Consistent with that, `-O -C overflow-checks=on` failed with the same E0080, a debug build with `-C overflow-checks=off` printed `0`, and `const X: u8 = 255 + 1;` and `static X: u8 = 255 + 1;` failed with E0080 in debug and `-O` alike ✅[^t200]. So the Reference's rule holds for overflow written in a `const` or `static` initializer and fails for overflow inside a `const fn` whenever overflow checks are off. The deep dive §3.4 has the raw MIR lines.
5. **Target, not host.** Evaluation happens in the environment of the compilation target: `usize` is 32 bits when compiling for a 32-bit target, even on a 64-bit host ✅[^ce]. On the `x86_64-pc-windows-msvc` host the evaluated `usize::MAX` was 18446744073709551615; `rustc --print cfg` reports `target_pointer_width="32"` for `wasm32-unknown-unknown` (WebAssembly) ✅[^lab]. Building for wasm32 itself was not run: it stops with E0463 "can't find crate for `core`" until the target is downloaded ✅[^lab]. A later re-run built `core` and `compiler_builtins` for wasm32 from the already installed 1.100.0 library source instead: `const _: () = assert!(usize::BITS == 32);` then compiled for `wasm32-unknown-unknown` and failed with E0080 on the host ✅[^t206]. (Added on 2026-12-04, T-206.)
6. **Const items are copied and always checked.** A `const` has no fixed address and is inlined at each use ✅[^ci]. Free constants are evaluated even inside a function nobody calls ✅[^ci]: `const _: () = assert!(usize::BITS == 16, ...)` in an uncalled function failed the build ✅[^lab]. A `static` is one allocation that every reference and raw pointer refers to, and the Reference advises a `static` over a constant when that single address is required ✅[^si]. Use a `static` when the value must exist once (analysis, ours).
7. **Inline `const { }`.** A block evaluated at compile time, with inferred type and access to the surrounding generic parameters ✅[^blk], stable since 1.79 ✅[^r179]. When the block is executed at run time it is guaranteed to have been evaluated ✅[^blk], so `const { assert!(size_of::<T>() > 0) }` checks each instantiation: `T = u64` built, `T = ()` failed with E0080 in both modes, the debug build adding the note "while instantiating `fn checked_size::<()>`" ✅[^lab]. In dead code it "may or may not" be evaluated ✅[^blk]; rustc 1.100.1 did evaluate an `if false { const { panic!() } }` and failed the build ✅[^lab].
8. **Const generic parameters.** Types allowed: integers, `char`, `bool` ✅[^gen]. In a type or repeat length the parameter must stand alone, so `[u8; N + 1]` is rejected ✅[^gen] with "generic parameters may not be used in const operations" ✅[^lab]. At a use site, anything but a literal or single identifier needs braces (`f::<{ C + 1 }>()`), `_` asks for inference, and a name that could be a type resolves as a type ✅[^gen]. Defaults are allowed by the grammar ✅[^gen], and `struct Buffer<const N: usize = 4>` used as plain `Buffer` got N = 4 ✅[^lab].

## Worked example
A CRC-32 (cyclic redundancy check) lookup table built at compile time, against the same table built on first use (lab programs `c06_table_const.rs` and `c07_table_runtime.rs`, release builds) ✅[^lab]:

```rust
const fn make_table() -> [u32; 256] { /* two while loops over 256 entries × 8 bits */ }
static TABLE: [u32; 256] = make_table();                            // c06: computed by rustc
// c07: static TABLE: OnceLock<[u32; 256]>; TABLE.get_or_init(make_table) inside crc32()
```

1. Both programs print `TABLE[1] = 0x77073096, TABLE[255] = 0x2d02ef8d` and `crc32("123456789") = 0xcbf43926` ✅[^lab].
2. In `c06`'s assembly, `TABLE` sits in `.rdata` (read-only) as 1,024 written-out bytes beginning `\000\000\000\000\2260\007w`, which is entry 0 = 0x00000000 and entry 1 = 0x77073096 in little-endian order ✅[^lab].
3. In `c07`'s assembly, `TABLE` is `.zero 1024` in `.data` (writable) plus the `OnceLock` state, and the file has 254 instruction lines in 10 functions against `c06`'s 104 in 7 ✅[^lab].
4. Result: the compile-time version ships the finished table and no code to build it; nothing was timed (analysis, ours) ✅[^lab].

The same lab's `Matrix<const R: usize, const C: usize>` shows the type-level side: `a.mul(a.transpose())` on a `Matrix<2, 3>` gave `Matrix([[14, 32], [32, 77]])`, and `a.mul(b)` with `b: Matrix<2, 3>` was E0308 "expected `3`, found `2`" ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Non-const fn called inside `const fn` | E0015 | Only const functions and constructors are callable ✅[^ce] ✅[^lab] |
| `[empty_vec; 3]` with `Vec<u8>` | E0277 "`Vec<u8>: Copy` is not satisfied" | Repeat copies its operand; `[const { Vec::new() }; 3]` works ✅[^lab] ✅[^r179]; rustc's own help suggests `core::array::from_fn` as the other way out ✅[^lab] |
| `const` item with a destructor | A fresh value, and a drop, at each use | Constants are inlined, not shared ✅[^ci] |
| `fn f<const N: usize>() -> [u8; _]` | Rejected | `_` is not allowed in item signatures ✅[^gen] |
| `Foo<N>` where `N` is also a type alias | Resolves to the type | Ambiguity resolves as a type; write `Foo<{ N }>` ✅[^gen] |
| `const F: f32` parameter | Rejected | Only integers, `char`, `bool` ✅[^gen] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `static T = const_fn()` | Table ready in read-only data; no start-up work ✅[^lab] | The table is computed by the compiler, so its cost is paid at build time ✅[^ce] ✅[^ce-src], even when the static is unused: an unused static whose initializer panics failed the build with E0080 in debug and `-O` ✅[^t203]. An unused table did not reach the linked `.exe` on `x86_64-pc-windows-msvc` (plain `rustc`, MSVC `link.exe`), in debug or `-O`, not even with `#[used]`, while a used one was there once ✅[^t203]; other targets and linkers were not run. Corrected on 2026-12-04 (T-203 re-run): this read "The table is in the binary even if unused; heavy tables lengthen builds (analysis, ours)", marked unverified; the unused table's bytes were in none of the four `.exe` files, and build time was not measured, so the second half now says only where the cost is paid. Timed later on a quiet machine (added on 2026-12-04, T-206): a `cargo build --release` with a 65,536-entry static computed by a `const fn` took about 10.5–10.8 s in 3 runs, against about 0.4 s for the same crate with a zero table and the same binary size ✅[^t206] |
| `OnceLock` built on first use | Normal Rust (any API, `for`, heap) | More code, writable data, a once-check per access ✅[^lab] |
| `const { assert!(..) }` in a generic fn | Checks each type actually used ✅[^blk] ✅[^lab] | Error appears at instantiation, far from the call site's intent |
| `const _: () = assert!(..)` | Checked on every build ✅[^ci] | Cannot mention generic parameters ✅[^blk] |
| Const generic dimensions | Size errors caught by the type checker ✅[^lab] | Parameters cannot be combined in types (`N + 1`) ✅[^gen] |

## Takeaways
- To force compile-time evaluation, put the call in a const context (`const` item or `const { }`); `const fn` alone does not. [rule-candidate]
- Put invariants about sizes and target properties in `const _: () = assert!(...)` or `const { assert!(...) }` so they fail the build. [rule-candidate]
- Expect constants involving `usize`, `size_of` or pointer width to differ per target; check them on every target you ship. [rule-candidate]
- Build fixed lookup tables with a `const fn` into a `static`, using `while` loops. [rule-candidate]

## Verification status
- Verified: 69 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/rust/const-eval-2026-12-04/` — 17 programs, `run.sh`, raw compiler and program outputs, `rustc --print cfg`, the wasm32 attempt and the release assembly of the two table programs; Windows 11 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`, 2026-12-04. [^lab]
- `research/rust/const-eval-2026-12-04/t200-rerun/` — the T-200 re-run of the overflow case: `const`/`static X: u8 = 255 + 1` (`out/c18_const_item_overflow.release.txt:2`, `out/c19_static_overflow.release.txt:2`), `add_one(255)` under `-O -C overflow-checks=on` (`out/c20_const_fn_overflow_checks.release-checks-on.txt:2`) and debug `-C overflow-checks=off` (`out/c20_const_fn_overflow_checks.debug-checks-off.txt:4`), and `--emit=mir` (`out/c21_mir_checked_adds.release.mir:23, 47–48`, `out/c21_mir_checked_adds.debug.mir:30–31`); same machine and toolchain, 2026-12-04. [^t200]
- `research/rust/const-eval-2026-12-04/t203-rerun/` — the T-203 re-run, same machine and toolchain, 2026-12-04: an unused `static TABLE` (`d01`), the same with `#[used]` (`d02`) and the used `c06` as control, searched for the 1,024 table bytes in each linked `.exe` (`out/d_table_presence.txt:3–8`) and for `TABLE` in each `.s` file (`:12–40`); an unused static whose initializer panics (`out/d04_unused_static_evaluated.debug.txt:2–6`, `out/d04_unused_static_evaluated.release.txt:2–6`; corrected on 2026-12-04, T-207: the release lines read `19–23`, but that file has 17 lines). [^t203]
- `research/rust/const-eval-2026-12-04/t206-rerun/` — the T-206 re-run, same machine and rustc 1.100.1, 2026-12-04, nothing downloaded: `core` and `compiler_builtins` built for wasm32 from the 1.100.0 `rust-src` (`out/00_smoke_wasm32_core.txt`, `out/00_smoke_wasm32_compiler_builtins.txt`), `c05b` for wasm32 (`out/f05_c05b.wasm32.txt:13`) and for the host (`out/f04_c05b.host.txt:11–15`); part 6b, release build times of a heavy and a trivial static table, 3 alternating runs after a warm-up, `cargo clean` and the CPU load before and after each (`timing/out/main.txt:75, 90, 121, 136, 167, 182`, binary sizes beside them). [^t206]
- `rust/traits-and-generics/const-evaluation-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).
- [Constant evaluation](https://doc.rust-lang.org/reference/const_eval.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: How it works 1–5, Edge cases. [^ce]
- [Constant evaluation, `src/const_eval.md` at commit `5fcb9cc`](https://github.com/rust-lang/reference/blob/5fcb9cc673aff2248e799ee1cfb7826a3ea62f60/src/const_eval.md) — The Rust Reference (Rust project), 2026-02-20, read 2026-12-04; excerpt `research/_audit/t201-sources-2026-12-04/t203-rust/rust-reference-const-eval.txt` (lines 5, 17, 248–251, 277). Rank 1. Backs: Trade-offs (a static's initializer is evaluated during compilation). [^ce-src]
- [Constant items](https://doc.rust-lang.org/reference/items/constant-items.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^ci]
- [Static items](https://doc.rust-lang.org/reference/items/static-items.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04 (read from `rust-lang/reference` at commit `19330a51e1437f23a9379339902c735093c5b296`; excerpt `research/_audit/t201-sources-2026-12-04/t202/rust-reference-static-items.txt`). Rank 1. Backs: How it works 6. [^si]
- [Generic parameters](https://doc.rust-lang.org/reference/items/generics.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: How it works 8, Edge cases, Trade-offs. [^gen]
- [Block expressions: const blocks](https://doc.rust-lang.org/reference/expressions/block-expr.html#const-blocks) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: How it works 7, Trade-offs. [^blk]
- [Announcing Rust 1.79.0](https://blog.rust-lang.org/2024/06/13/Rust-1.79.0/) — The Rust Release Team, 2024, retrieved 2026-12-04. Rank 1. Backs: How it works 7, Edge cases. [^r179]

## Related
- `rust/traits-and-generics/const-evaluation-deep-dive.md` — every program, output and misconception in full.
- `rust/traits-and-generics/advanced-traits-and-type-system.md` — const generics basics with the other advanced type features.
- `rust/project-structure/cargo-workspaces-features-and-profiles.md` — `overflow-checks` per profile.
- `rust/unsafe/memory-layout-and-repr.md` — `size_of` and layout.

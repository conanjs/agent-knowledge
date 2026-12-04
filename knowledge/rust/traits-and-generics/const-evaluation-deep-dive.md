---
schema: deep-dive/v1
topic: rust/traits-and-generics
status: verified
applies-to: ["Rust 1.100.1, edition 2024", "x86_64-pc-windows-msvc host, Windows 11 x64 native"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: rust/traits-and-generics/const-evaluation-and-const-generics.md, on: 2026-12-04 }
ranked-sources: true
tags: [rust, const, const-fn, const-eval, const-context, inline-const, const-generics, compile-time, lookup-table, overflow, e0015, e0080, cross-compilation]
---

# Const evaluation, `const fn` and const generics: a lab deep dive

## Summary
**TL;DR:** Rust runs a subset of the language inside the compiler. Code in a *const context* (an array length, a `const` or `static` initializer, an enum discriminant, a const generic argument, a `const { }` block) is always evaluated at compile time, and a `const fn` is an ordinary function that is also allowed there. Because the evaluation happens at compile time, a `panic!` or failed `assert!` in a const context becomes a compile error (E0080) in debug and release builds alike. Integer overflow inside a `const fn` became E0080 only in the debug build: with `rustc -O` the constant silently wrapped to 0, as the same function called at run time does (it panics in a debug build). A re-run (T-200) showed that the switch is the `overflow-checks` setting, which `-O` turns off, not optimization itself, and that an overflow written directly in a `const` or `static` initializer fails with E0080 in both modes ✅[^t200]. Corrected on 2026-12-04: this sentence said overflow in a const context is always a compile error; the lab's own `-O` run (§3.4) shows otherwise. The evaluator uses the **target's** sizes, not the host's. Seventeen programs ran on rustc 1.100.1 to show each rule, including a CRC-32 (cyclic redundancy check) lookup table that lands in read-only data ready-made, and a matrix type whose dimensions the type checker enforces.
**Use this when:** you decide what can be computed at compile time, read E0015 or E0080, want a compile-time assertion, build a lookup table or a fixed-size API, or wonder why a `const` value differs on another target.
**Depth:** the five const contexts and the allowed expression list; `const fn` rules and its two lives (compile time and run time); errors at compile time against panics at run time; target-dependent evaluation, with the wasm32 build not run in the lab and run by the T-206 re-run; const items against inline `const { }` blocks and when each is evaluated; const generic parameters, their argument syntax and limits; 17 programs with raw outputs; the misconceptions the runs settle.

## 1. Mental model

**Analogy:** the compiler carries a small calculator. Some blanks in a program can only be filled with a number the calculator works out before the program ships: the length of an array, the value of a `const`, the `N` of a `Buffer<N>`. Anything written into those blanks must be something the calculator can do. A `const fn` is a recipe stamped "calculator-safe": the calculator may follow it, and the running program may follow it too. If the calculator hits an error (overflow, a failed `assert!`), there is no program yet to crash, so the build fails instead.

**Artifact:** one function, two lives (`src/c02_const_fn_both_ways.rs`) ✅[^lab]:

```rust
const fn square(x: u32) -> u32 { x * x }
const AT_COMPILE_TIME: u32 = square(12);            // const context: the compiler computes 144
fn main() {
    let n: u32 = std::env::args().count() as u32 + 11; // known only at run time
    println!("const item: {AT_COMPILE_TIME}, runtime call: {}", square(n));
}
```
```text
const item: 144, runtime call: 144
```

The Reference defines constant evaluation as computing expressions during compilation, for a subset of expressions only ✅[^ce]. Outside a const context a constant expression may be computed early, but that is not guaranteed ✅[^ce].

## 2. Concept architecture

```text
 source code
    │
    ├── const context?  ──yes──► const evaluator (inside rustc, uses the TARGET's layout)
    │      array length [T; N]          │
    │      repeat length [x; N]         ├─ ok    → value baked into the binary / the type
    │      const / static / discriminant├─ error → compile error E0080 (overflow, panic, OOB)
    │      const generic argument       └─ non-const call → E0015 (checked before evaluation)
    │      const { ... } block
    │
    └── ordinary code ─────────► machine code; a `const fn` here is a normal fn
                                   overflow → panic (debug) or wrap (release)
```

The "error → E0080" branch holds for panics and failed assertions in both build modes; for overflow inside a `const fn` it held only in the debug build (§3.4) ✅[^lab], more precisely only with overflow checks on: `-O -C overflow-checks=on` failed too, and a debug build with `-C overflow-checks=off` did not ✅[^t200].

**Actors** and their jobs:

- **The programmer** — their job: mark which functions are allowed in const contexts, via the `const` qualifier on `fn`.
- **The const checker (in rustc)** — its job: reject anything a const context may not contain, before running it, via the allowed-expression list (E0015 for a call to a non-const function) ✅[^ce] ✅[^lab].
- **The const evaluator (in rustc)** — its job: run the allowed code with the compilation target's properties, via an interpreter; its failures are E0080 ✅[^ce] ✅[^lab].
- **The type checker** — its job: compare const generic arguments as part of types, so `Matrix<2, 3>` and `Matrix<3, 2>` are different types, via ordinary type equality (E0308 on a mismatch) ✅[^lab].
- **The code generator** — its job: emit the evaluated value as data, via a read-only section when the item is a `static` with a computed initializer ✅[^lab].

**The lab.** `research/rust/const-eval-2026-12-04/`: Windows 11 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc` (MSVC = Microsoft Visual C++ toolchain ABI), only that target installed. Each `src/c*.rs` is built with `rustc --edition 2024` in debug and with `-O` (release) by `run.sh`, and every compiler message and program output is in `out/` ✅[^lab].

## 3. How it works

### 3.1 The five const contexts

A const context is: an array type length, an array repeat length, the initializer of a `const`, a `static` or an enum discriminant, a const generic argument, and a `const { }` block ✅[^ce]. In an array type length, a repeat length or a const generic argument, an expression that mentions an outer generic parameter must be that parameter alone ✅[^ce] ✅[^gen]. Expressions in a const context are always evaluated at compile time ✅[^ce].

### 3.2 What a const context may contain

The allowed list covers literals, const parameters, paths to functions and constants, tuple, array and struct expressions, blocks with `let` and assignments, field access, indexing with `usize`, closures that capture nothing, built-in arithmetic, logic and comparison on integers, floats, `bool` and `char`, borrows and dereferences with restrictions, casts other than pointer-to-address, calls to const functions, and `loop`, `while`, `if` and `match` ✅[^ce]. Operands must themselves be constant and must not run a `Drop::drop` ✅[^ce]. Mutable borrows cannot escape into the final value: `const C: &u8 = &mut 0;` is rejected ✅[^ce].

A `for` loop is not usable: `for i in 0..n` inside a `const fn` was E0015 "cannot use `for` loop on `std::ops::Range<u32>` in constant functions" ✅[^lab], so the lab's table builders use `while`. The reason is the desugaring: a `for` loop is a `loop` around calls to the standard library's `IntoIterator::into_iter` and `Iterator::next` ✅[^loop], and rustc 1.100.1 lowered `c17`'s loop to exactly those calls, `into_iter(Range { start: 0, end: n })` and then `next(&mut iter)` inside a `loop` ✅[^t206]. Neither is a const function on 1.100.1: written out by hand, the two calls were E0015 "cannot call non-const method `<std::ops::Range<u32> as IntoIterator>::into_iter` in constant functions" and the same for `<std::ops::Range<u32> as Iterator>::next` ✅[^t206], and rustc's const checker reports a call to a method of a trait that is not const as a non-const call, worded "cannot use `for` loop on …" when the call comes from a `for` loop's desugaring ✅[^rustc]. The wording depends on the release: rustc 1.100.0 shipped an unstable const `Iterator` impl for `Range` that 1.100.1 reverted ✅[^rel], and on 1.100.0 the same `c17` was E0658 "cannot use `for` loop …" with "`IntoIterator` is not yet stable as a const trait" and the same for `Iterator`, a feature gate rather than E0015 ✅[^t206]. Settled on 2026-12-04 by the T-206 re-run and rustc 1.100.1 source: this reason was marked unverified, "(analysis, ours: `for` desugars to `IntoIterator` and `Iterator::next` calls, and those trait methods are not const functions)".

### 3.3 `const fn`

A const function is one that may be called from a const context; tuple struct and tuple variant constructors count as const functions ✅[^ce]. Its body may use only constant expressions, it cannot be `async`, and its parameter and return types must fit a const context ✅[^ce]. Called outside a const context, it behaves as if `const` were absent ✅[^ce]. Calling a non-const function from it is E0015, with the note "calls in constant functions are limited to constant functions, tuple structs and tuple variants" ✅[^lab].

So `const` on a function is a **permission**, not a promise of compile-time execution (analysis, ours, from ✅[^ce]): the call site decides. `square(12)` in a `const` initializer runs in the compiler; `square(n)` in `main` compiles to normal code.

### 3.4 Errors at compile time, panics at run time

Overflow and out-of-bounds indexing are compiler errors when the value must be evaluated at compile time; elsewhere they are warnings at most and will likely panic at run time ✅[^ce]. The lab ran one `const fn add_one(x: u8) -> u8 { x + 1 }` both ways ✅[^lab]:

| Where it ran | Result |
|---|---|
| `const BOOM: u8 = add_one(255);`, debug build | E0080 "attempt to compute `u8::MAX + 1_u8`, which would overflow", pointing inside `add_one` |
| same, release build (`-O`) | builds; prints `0`, exit code 0 (the constant wrapped) |
| `add_one(black_box(255))`, debug build | panic "attempt to add with overflow", exit code 101 |
| same, release build (`-O`) | prints `result: 0`, exit code 0 (the addition wrapped) |

The release rows are plain `rustc -O`, which leaves overflow checks off (under `-O` the MIR of `add_one` has a plain `Add`, below ✅[^t200]); Cargo's `overflow-checks` profile key (on in `dev`, off in `release`) is covered in `rust/project-structure/cargo-workspaces-features-and-profiles.md`. The const row **does** depend on the build mode: the `-O` build of `c03` compiled and printed `0` ✅[^lab]. Corrected on 2026-12-04: this paragraph said "The const row does not depend on the build mode: the `-O` build of `c03` failed with the same E0080"; `out/c03_overflow_const.release.txt` shows `[rustc exit code: 0]` and the output `0`.

So the Reference's sentence that overflow is a compiler error in a const context ✅[^ce] did not hold for overflow inside a `const fn` body under `-O` on rustc 1.100.1 ✅[^lab]. The reason: rustc compiles a `const fn` body with the crate's overflow-check setting, so without checks `x + 1` is a wrapping add that the evaluator never flags, while `const` and `static` initializers themselves are always built with checks (in all three builds tried: debug, `-O` and `-O -C overflow-checks=on`) ✅[^t200]. The T-200 re-run on the same toolchain shows it, first in builds, then in the MIR rustc emits:

| Build | Result | Raw output (`research/rust/const-eval-2026-12-04/t200-rerun/out/`) |
|---|---|---|
| `const X: u8 = 255 + 1;` (no `const fn`), debug and `-O` | both fail: `` error[E0080]: attempt to compute `u8::MAX + 1_u8`, which would overflow ``, label "evaluation of `X` failed here"; no `arithmetic_overflow` lint message, E0080 alone stops the build | `c18_const_item_overflow.debug.txt:2–6`, `c18_const_item_overflow.release.txt:2–6` |
| `static X: u8 = 255 + 1;`, debug and `-O` | both fail with the same E0080 | `c19_static_overflow.debug.txt:2–6`, `c19_static_overflow.release.txt:2–6` |
| `const BOOM: u8 = add_one(255);` (the `c03` program), `-O -C overflow-checks=on` | fails with the debug build's E0080, note "inside `add_one`" | `c20_const_fn_overflow_checks.release-checks-on.txt:2–12` |
| same, debug with `-C overflow-checks=off` | builds; prints `0`, exit code 0 | `c20_const_fn_overflow_checks.debug-checks-off.txt:2–5` |

`rustc --emit=mir` (MIR = mid-level intermediate representation) prints each function's MIR and, under the heading `// MIR FOR CTFE` (CTFE = compile-time function evaluation), the copy the const evaluator runs. For a program with `const fn add_one`, `const DIRECT: u8 = VIA_FN + 1` and `static DIRECT_STATIC: u8 = DIRECT + 1` (`c21_mir_checked_adds.rs`, no overflow) ✅[^t200]:

| Body | debug | `-O` | `-O -C overflow-checks=on` |
|---|---|---|---|
| `add_one`, `// MIR FOR CTFE` | `_3 = AddWithOverflow(copy _2, const 1_u8);` then `` assert(!move (_3.1: bool), "attempt to compute `{} + {}`, which would overflow", …) `` (`debug.mir:30–31`) | `_0 = Add(move _2, const 1_u8);`, no `assert` (`release.mir:23`) | `AddWithOverflow` + `assert` (`release-checks-on.mir:30–31`) |
| `const DIRECT`, `static DIRECT_STATIC` | `AddWithOverflow` + `assert` (`debug.mir:59–60, 74–75`) | `AddWithOverflow` + `assert` (`release.mir:47–48, 62–63`) | `AddWithOverflow` + `assert` (`release-checks-on.mir:59–60, 74–75`) |

(Paths are `out/c21_mir_checked_adds.<mode>.mir`.) The E0080 wording matches that `assert`'s message with the values filled in, and the `0` printed without it is `255 + 1` wrapped (analysis, ours, from these outputs) ✅[^t200]. Settled on 2026-12-04 (T-200): this reason was marked unverified, "not checked against the rustc source or docs; a direct `const X: u8 = 255 + 1;` under `-O` was not run". The rustc source is still not checked: the evidence is the compiler's own MIR output on 1.100.1, a format its header calls "intended for human consumers only" and subject to change.

Against the Reference: its sentence that overflow in a const context is a compiler error ✅[^ce] held for every overflow written in a `const` or `static` initializer, under every setting tried, and failed for an overflow inside a `const fn` whenever overflow checks were off, which covers plain `-O` and a debug build with `-C overflow-checks=off` ✅[^t200]. Panics are unaffected: `c09`, `c14` and `c16` failed with E0080 in both modes ✅[^lab].

### 3.5 The target, not the host

The Reference states that the interpretation happens in the environment of the compilation target, so `usize` is 32 bits when compiling for a 32-bit system even on a 64-bit host ✅[^ce]. On the lab host, `const MAX: usize = usize::MAX` printed 18446744073709551615 and `size_of::<*const u8>()` was 8 ✅[^lab]. `rustc --print cfg` reports `target_pointer_width="64"` for `x86_64-pc-windows-msvc` and `target_pointer_width="32"` for `wasm32-unknown-unknown` (WebAssembly, 32-bit) without needing that target's library ✅[^lab].

Building the same constant for wasm32 was **not run** in the lab: `rustc --target wasm32-unknown-unknown` stopped with E0463 "can't find crate for `core`" and the hint `rustup target add wasm32-unknown-unknown`, a download this lab does not make ✅[^lab]. The program `c05b_wasm_lib.rs` carries `const _: () = assert!(usize::BITS == 32);` for that run. Per the Reference it would pass on wasm32 and the same assertion fails on the 64-bit host ✅[^ce] ✅[^t206]. The T-206 re-run, still without a download, compiled `core` and `compiler_builtins` for `wasm32-unknown-unknown` with rustc 1.100.1 from the `rust-src` component already installed with the 1.100.0 toolchain; `c05b` then built for wasm32 (exit code 0), while the host build failed with "error[E0080]: evaluation panicked: assertion failed: usize::BITS == 32"; the counter-case `assert!(usize::BITS == 64)` failed for wasm32 with the same E0080 and built for the host ✅[^t206]. No wasm32 program was linked or run: the constant is evaluated while the library compiles. Settled on 2026-12-04 by the T-206 re-run: this was marked unverified, "(the wasm32 half needs the target download)".

### 3.6 Const items: copied, and always evaluated

A `const` item is a value with no fixed memory location; it is inlined at every use, and two uses need not share an address ✅[^ci]. Each use of a `const` with a destructor makes a fresh value whose destructor runs ✅[^ci]. `const _: () = ...;` is an unnamed constant, and macros may emit it repeatedly in one scope ✅[^ci]. Free constants are always evaluated at compile time to surface panics, even inside a function nobody calls ✅[^ci]; the lab's `never_called` holding `const _: () = assert!(usize::BITS == 16, ...)` failed the build with E0080 "this target is not 16-bit" ✅[^lab].

A `static`, by contrast, has one address; the lab uses `static TABLE: [u32; 256] = make_table();` so the table exists once (analysis, ours: a `const` table would be copied wherever it is used by value) ✅[^si] ✅[^ci]. Settled on 2026-12-04 (T-202): this was marked unverified; the Reference's Static items page says all references and raw pointers to a static refer to the same allocation (`rust-reference-static-items.txt:13`). A run as a second source (T-203): `&TABLE` taken in two `#[inline(never)]` functions gave one address in the debug and the `-O` build ✅[^t203]. In the same program, `&CTABLE` for a `const` with the same value also gave one address from two functions in both builds, and under `-O` it was the static's address ✅[^t203], so equal addresses alone do not tell a static from a constant: the single address is promised for the static only ✅[^si] ✅[^ci].

### 3.7 Inline `const { }` blocks

A const block is a block whose body evaluates at compile time; it is also called an inline const, and unlike a `const` item its type is inferred ✅[^blk]. It desugars to a constant item with the surrounding generic parameters in scope, so it may use `T` and `N` where a free `const` cannot ✅[^blk]. Stable since Rust 1.79 ✅[^r179].

When it is evaluated:
- If the block is executed at run time, the constant is guaranteed to have been evaluated, even if its value is ignored ✅[^blk]. That makes `const { assert!(...) }` a compile-time check **per instantiation** of a generic function: `checked_size::<u64>()` built and printed 8, while `checked_size::<()>()` failed with E0080 "evaluation panicked: zero-sized type not allowed" in both modes, the debug build adding the note "the above error was encountered while instantiating `fn checked_size::<()>`" ✅[^lab].
- If the block is not executed (dead code), it "may or may not" be evaluated ✅[^blk]. rustc 1.100.1 evaluated `if false { const { panic!(..) }; }` and failed the build in both debug and release ✅[^lab]; the Reference does not promise that, so do not rely on either outcome.

A const block also fixes array repeat of non-`Copy` values: `[empty_vec; 3]` was E0277 "`Vec<u8>: Copy` is not satisfied", while `[const { Vec::new() }; 3]` built `[[], [], []]` ✅[^lab] ✅[^r179].

### 3.8 Const generic parameters

A generic parameter can be a value. Allowed types are the integer types, `char` and `bool` ✅[^gen]. Inside the item, the parameter may appear anywhere a const item may, but in a type or an array repeat expression it must stand alone (`N` or `{N}`), never combined, so `[u8; N + 1]` is rejected ✅[^gen]; rustc 1.100.1 says "generic parameters may not be used in const operations … const parameters may only be used as standalone arguments here" ✅[^lab].

Arguments at the use site: a literal, a negative literal or a single identifier may be written bare; anything else needs braces, `f::<{ C + 1 }>()`, so the parser does not need unlimited look-ahead ✅[^gen]. `_` asks the compiler to infer the argument, but not inside braces and not in item signatures ✅[^gen]. An ambiguous name resolves as a type; braces force a const ✅[^gen]. A const parameter may have a default (`struct Buffer<const N: usize = 4>`): the Reference grammar allows it ✅[^gen], and `let d: Buffer = Buffer([0; 4]);` compiled with N = 4 ✅[^lab].

The type checker treats the arguments as part of the type: multiplying a `Matrix<2, 3>` by another `Matrix<2, 3>` through `fn mul<const K: usize>(self, rhs: Matrix<C, K>)` was E0308 "expected `3`, found `2`" ✅[^lab].

The basic syntax (`struct Ring<const N: usize>`, inferring `N` from an array argument, the float rejection) is already in `rust/traits-and-generics/advanced-traits-and-type-system.md` §How it works 11; this dive adds the argument syntax, defaults, `_`, and use with `const fn` and `const { }`.

## 4. Worked examples

### 4.1 A lookup table built by the compiler

`c06_table_const.rs` computes the 256-entry CRC-32 table in a `const fn` with two `while` loops and stores it in `static TABLE: [u32; 256] = make_table();`. `c07_table_runtime.rs` runs the same function on first use through `std::sync::OnceLock` ✅[^lab]. Both print the same values:

```text
TABLE[1] = 0x77073096, TABLE[255] = 0x2d02ef8d
crc32("123456789") = 0xcbf43926
```

Release assembly (`rustc -O --emit=asm`), from `out/c06_c07_asm_size.txt` ✅[^lab]:

| | compile-time table (`c06`) | run-time table (`c07`) |
|---|---|---|
| Lines in the `.s` file | 242 | 783 |
| Instruction lines | 104 | 254 |
| Functions (`.text` sections) | 7 | 10 (adds the `OnceLock` initializer and its closures) |
| Where `TABLE` lives | `.rdata` (read-only), its 1,024 bytes written out: `.ascii "\000\000\000\000\2260\007w…"` | `.data` (writable): `.zero 1024`, plus the `OnceLock` state |

The first eight bytes `00 00 00 00 96 30 07 77` are entries 0 and 1 in little-endian order (`\226` is octal for 0x96, `0` is 0x30, `\007` 0x07, `w` 0x77), so the evaluated table, not code to build it, is in the binary ✅[^lab]. The trade: 1,024 bytes of data are in the file either way, the run-time version adds code, a writable section and a once-check on every `crc32` call (analysis, ours; not timed, by design of this lab) ✅[^lab].

### 4.2 A fixed-size API

`c11_const_generics.rs` ✅[^lab]:

```rust
struct Matrix<const R: usize, const C: usize>([[i32; C]; R]);
impl<const R: usize, const C: usize> Matrix<R, C> {
    fn transpose(self) -> Matrix<C, R> { /* while loops */ }
    fn mul<const K: usize>(self, rhs: Matrix<C, K>) -> Matrix<R, K> { /* three for loops */ }
}
let a = Matrix([[1, 2, 3], [4, 5, 6]]);   // Matrix<2, 3>, both inferred from the literal
println!("a * t = {:?}", a.mul(a.transpose()));
```
```text
a * t = Matrix([[14, 32], [32, 77]])
default buffer len = 4
head = [114, 117, 115]
x = [97, 98]
```

`head` came from `first_n::<_>(b"rustacean")` with the `[u8; 3]` annotation supplying `N = 3`; `x` from `first_n::<{ ONE + 1 }>(b"ab")`, the braces being required because `ONE + 1` is an expression ✅[^lab] ✅[^gen].

### 4.3 Compile-time assertions

Two forms, both seen to fail the build ✅[^lab]:

```rust
const _: () = assert!(usize::BITS == 16, "this target is not 16-bit");   // checked once, always
const { assert!(std::mem::size_of::<T>() > 0, "zero-sized type not allowed") };  // per T used
```

The first is evaluated even in an uncalled function ✅[^ci]; the second only for the instantiations the program uses, so `checked_size::<u64>` passes and `checked_size::<()>` fails ✅[^blk] ✅[^lab].

## 5. Reference & invariants

| Construct | Evaluated at compile time? | Failure shows as | Source |
|---|---|---|---|
| `const X: T = e;` (free) | Always, even if unused or in an uncalled fn | E0080 | ✅[^ci] ✅[^lab] |
| `static S: T = e;` | Always (its initializer is a const context) | E0080 | ✅[^ce] |
| `[T; e]`, `[x; e]`, enum discriminant | Always | E0080 | ✅[^ce] |
| `Foo::<{ e }>` | Always | E0080 | ✅[^ce] |
| `const { e }`, executed at run time | Guaranteed | E0080, per generic instance | ✅[^blk] ✅[^lab] |
| `const { e }`, in dead code | May or may not (1.100.1: did) | E0080 if evaluated | ✅[^blk] ✅[^lab] |
| `const fn` called from ordinary code | Not guaranteed; behaves as a normal fn | run-time panic (debug) or wrap (release) | ✅[^ce] ✅[^lab] |

| Rule | Error seen on 1.100.1 | Source |
|---|---|---|
| A `const fn` calls only const fns, tuple struct and variant constructors | E0015 | ✅[^ce] ✅[^lab] |
| Const parameter types: integers, `char`, `bool` | — | ✅[^gen] |
| A const parameter in a type or repeat length must stand alone | "generic parameters may not be used in const operations" | ✅[^gen] ✅[^lab] |
| A const argument that is not a literal or single identifier needs `{ }` | — | ✅[^gen] |
| Array repeat of a non-`Copy` value needs a `const { }` operand (or, outside repeat syntax, `core::array::from_fn`, which rustc's help suggests) | E0277 without it | ✅[^r179] ✅[^lab] |
| A heap value cannot be a constant's value | "`Box::<T>::new_uninit` is not yet stable as a const fn" for `const V: Vec<u8> = vec![1, 2, 3]` | ✅[^lab] |
| Evaluation uses the target's sizes | — | ✅[^ce] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief | What the lab and sources show |
|---|---|
| "`const fn` runs at compile time." | Only in a const context; elsewhere it is a normal function ✅[^ce] ✅[^lab]. Wrap the call in `const { f(x) }` or a `const` item to force it. |
| "Overflow in a `const fn` is caught the same way everywhere." | Debug build: compile error in a const context, panic at run time. Release (`-O`) build: silent wrap in both places ✅[^lab]. What decides is `overflow-checks`, not `-O`: `-O -C overflow-checks=on` gave E0080, a debug build with `-C overflow-checks=off` wrapped; an overflow written in the `const` or `static` initializer itself failed in every mode ✅[^t200]. (Corrected on 2026-12-04: the old text said "compile error in a const context" without the build-mode condition; the `-O` const build succeeded.) |
| "A `const` computed on my machine is the value users get." | It is computed for the target being compiled, so `usize::MAX` and `size_of` follow the target ✅[^ce]. The wasm32 check was not run in the lab; the T-206 re-run ran it: `assert!(usize::BITS == 32)` built for wasm32 and failed on the host ✅[^t206] (§3.5). Updated on 2026-12-04: this read "The wasm32 check itself was not run here." |
| "An unused `const` costs nothing and is never checked." | Free constants are always evaluated, even in uncalled functions ✅[^ci] ✅[^lab]. |
| "A `const { panic!() }` in dead code is safe to leave." | The Reference allows either outcome ✅[^blk]; 1.100.1 failed the build ✅[^lab]. |
| "`[Vec::new(); 3]` needs `Clone`." | It needs `Copy`, or a `const { }` operand ✅[^lab] ✅[^r179]; rustc's help also points to `core::array::from_fn` ✅[^lab]. |
| "`vec![]` works in a `const`." | Rejected on 1.100.1, with an "unstable const fn" message rather than a dedicated heap error ✅[^lab]. |
| "`[u8; N + 1]` is fine in a generic fn." | Rejected: const parameters must stand alone in types ✅[^gen] ✅[^lab]. |
| "`for` loops work in a `const fn`." | E0015 on 1.100.1; use `while` ✅[^lab]. |

**Costs of moving work to compile time**: longer builds for heavy tables ✅[^t206]. The T-206 re-run timed it on a quiet machine: `cargo build --release` (rustc 1.100.1) of a crate whose `static TABLE: [u32; 65_536]` is computed by a `const fn` running 16 rounds of the CRC-32 bit loop per entry took 10,493, 10,785 and 10,743 ms in 3 runs, against 424, 394 and 399 ms for the same crate with a zero table, alternating, after `cargo clean` each time and with the CPU load between 0 and 11 % before and after every run; both binaries were 392,704 bytes, and each heavy build warned "constant evaluation is taking a long time" at the static ✅[^t206]. The cost follows the work in the initializer: one build with 4 rounds took 3,307 ms ✅[^t206]. The T-203 re-run had shown that rustc evaluates even an unused static's initializer, in debug and `-O` ✅[^t203]; an unused heavy table was not timed. A table that code references is stored in the binary: the T-203 control `c06`, whose `main` and `crc32()` read the table, holds exactly one copy of the 1,024 table bytes in its linked `.exe`, in debug and `-O`, while the same table in a `static` nothing reads (`d01`, and `d02` with `#[used]`) left no copy, with plain `rustc` and MSVC `link.exe` ✅[^t203]. A referenced table on a path that never runs was not tested: `c06`'s path ran. Errors in a `static` initializer surface at the definition, used or not: `d04`'s unused static fails with E0080 pointing at its own initializer (`src/d04_unused_static_evaluated.rs:7:28`) ✅[^t203]; an inline `const { }` in a generic function fails per instantiation instead (§3.7). Settled on 2026-12-04 by the T-206 re-run: this clause was marked unverified, "(not timed: the T-203 re-run could not measure build time while other labs ran on the machine; it showed that rustc evaluates even an unused static's initializer, in debug and `-O`)". Corrected on 2026-12-04 (tracker item T-207): the paragraph was labelled "(analysis, ours)" and ended its list of costs with "a table baked into the file grows the binary even if the code path is cold; errors surface at the definition rather than at the use"; the T-203 re-run backs the second for a `static` initializer, and the first only for a table the code references (a path that never runs was not tested), so each is now stated with its run and scope and the label is dropped. Benefits: no initialization at start-up, read-only placement, and invariants (sizes, dimensions) checked before the program exists.

## References
- `research/rust/const-eval-2026-12-04/` — the 17 programs (`src/`), `run.sh`, `README.md` (commands, sources table) and raw outputs (`out/`: compiler messages with exit codes, program outputs, `rustc --print cfg`, the wasm32 attempt, the two `.s` files and the size summary). Windows 11 Pro 10.0.26300 x64 native, `rustc 1.100.1 (20ddd0171 2026-11-25)`, `cargo 1.100.1 (3acc79c0c 2026-11-05)`, host `x86_64-pc-windows-msvc`, LLVM 23.1.5, 2026-12-04. [^lab]
- `research/rust/const-eval-2026-12-04/t200-rerun/` — the T-200 re-run of the overflow case (tracker item T-200): `c18` `const X: u8 = 255 + 1;` and `c19` the same as a `static` (debug and `-O`), `c20` the `c03` program under `-O`, `-O -C overflow-checks=on` and debug `-C overflow-checks=off`, `c21` built with `--emit=mir` in three modes; `run.sh`, `README.md`, raw outputs and the three `.mir` files in `out/`. Same machine and toolchain as the lab (`out/00_smoke.txt`: `rustc 1.100.1 (20ddd0171 2026-11-25)`, host `x86_64-pc-windows-msvc`), 2026-12-04. [^t200]
- `research/rust/const-eval-2026-12-04/t203-rerun/` — the T-203 re-run (tracker item T-203), same machine and toolchain, 2026-12-04: `d03` prints the address of a `static` and of `&CONST` from two functions each (`out/d03_static_address.debug.txt:4–10`, `out/d03_static_address.release.txt:4–10`); `d04`, an unused static whose initializer panics (`out/d04_unused_static_evaluated.debug.txt:2–6`, `out/d04_unused_static_evaluated.release.txt:2–6`); also `d01`, `d02` (an unused table in the linked `.exe`) and the control `c06` (a read table): one copy in `c06`'s `.exe`, none in `d01`'s or `d02`'s (`out/d_table_presence.txt:3–8`); `d01` and `d02` are also used by the concept doc (corrected on 2026-12-04, T-207: the `d04` release lines read `19–23`, but that file has 17 lines). [^t203]
- `research/rust/const-eval-2026-12-04/t206-rerun/` — the T-206 re-run (tracker item T-206), same machine, rustc 1.100.1 and the installed 1.100.0 (`out/00_smoke.txt`), 2026-12-04, nothing downloaded: `c17` on 1.100.1 (`out/f01_c17_for.rustc-1.100.1.txt:2–8`) and on 1.100.0 (`out/f02_c17_for.rustc-1.100.0.txt:2–21`), its HIR, the high-level intermediate representation printed with the unstable `-Zunpretty=hir` under `RUSTC_BOOTSTRAP=1` (`out/f03_c17_for.hir.txt:12–19`), the two calls by hand (`out/e01_for_explicit_calls.txt:2, 10`); `c05b` for the host (`out/f04_c05b.host.txt:11–15`) and for wasm32 (`out/f05_c05b.wasm32.txt:13`), and the `== 64` counter-case (`out/e02_wasm_lib_bits64.wasm32.txt:11–15`, `out/e02_wasm_lib_bits64.host.txt:13`); the wasm32 `core` and `compiler_builtins` builds (`out/00_smoke_wasm32_core.txt`, `out/00_smoke_wasm32_compiler_builtins.txt`); part 6b, `timing/`: release builds of a heavy and a trivial static table, with the machine kept quiet (wall time `timing/out/main.txt:44, 75, 90, 121, 136, 167, 182`, CPU load before and after each run beside them, the long-evaluation warning `:57–69`, binary sizes; one-build calibrations `timing/out/calibrate-rounds-4.txt:20`, `timing/out/calibrate-rounds-16.txt:36`). [^t206]
- [Constant evaluation](https://doc.rust-lang.org/reference/const_eval.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.1–3.5, §5, §6. [^ce]
- [Constant items](https://doc.rust-lang.org/reference/items/constant-items.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §3.6, §4.3, §5, §6. [^ci]
- [Static items](https://doc.rust-lang.org/reference/items/static-items.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04 (read from `rust-lang/reference` at commit `19330a51e1437f23a9379339902c735093c5b296`; excerpt `research/_audit/t201-sources-2026-12-04/t202/rust-reference-static-items.txt`). Rank 1. Backs: §3.6. [^si]
- [Generic parameters](https://doc.rust-lang.org/reference/items/generics.html) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §3.1, §3.8, §4.2, §5, §6. [^gen]
- [Block expressions: const blocks](https://doc.rust-lang.org/reference/expressions/block-expr.html#const-blocks) — The Rust Reference (Rust project), living, retrieved 2026-12-04. Rank 1. Backs: §3.7, §4.3, §5, §6. [^blk]
- [Announcing Rust 1.79.0](https://blog.rust-lang.org/2024/06/13/Rust-1.79.0/) — The Rust Release Team, 2024, retrieved 2026-12-04. Rank 1. Backs: §3.7, §5, §6, inline const stable and the repeat example. [^r179]
- [Loop expressions, `src/expressions/loop-expr.md` at commit `a7fa544`](https://github.com/rust-lang/reference/blob/a7fa544c62e5b1be5dbf2bb62eaa7628228b2626/src/expressions/loop-expr.md) — The Rust Reference (Rust project), 2026-02-16, read 2026-12-04; excerpt `research/_audit/t201-sources-2026-12-04/t206-rust/rust-reference-for-loop-desugar.txt` (lines 193–224, `expr.loop.for.desugar`). Rank 1. Backs: §3.2, the `for` desugaring. [^loop]
- [rustc const checker, `compiler/rustc_const_eval/src/check_consts/ops.rs` at tag 1.100.1](https://github.com/rust-lang/rust/blob/1.100.1/compiler/rustc_const_eval/src/check_consts/ops.rs) — Rust project, 2026, read 2026-12-04, with `check_consts/check.rs` and `diagnostics.rs` at the same tag; excerpt `research/_audit/t201-sources-2026-12-04/t206-rust/rustc-const-check-for-loop.txt` (`check.rs:756–785`, `ops.rs:248–253`, `diagnostics.rs:366–368`). Rank 1. Backs: §3.2, a non-const trait-method call from a `for` desugaring is reported as "cannot use `for` loop", E0015. [^rustc]
- [Compare 1.100.0...1.100.1](https://github.com/rust-lang/rust/compare/1.100.0...1.100.1) — Rust project, 2026, read 2026-12-04; excerpt `research/_audit/t201-sources-2026-12-04/t206-rust/rust-1.100.0-to-1.100.1-compare.txt` (commit "Revert \"implement const Iterator for Range\"", the 1.100.1 release note, the changed expected output of `tests/ui/consts/const-for-feature-gate.stderr`). Rank 1. Backs: §3.2, the const `Iterator` impl for `Range` in 1.100.0 and its revert in 1.100.1. [^rel]

## Related
- `rust/traits-and-generics/const-evaluation-and-const-generics.md` — the concept doc synthesized from this dive.
- `rust/traits-and-generics/advanced-traits-and-type-system.md` — const generics basics among the other advanced type features.
- `rust/project-structure/cargo-workspaces-features-and-profiles.md` — profiles and `overflow-checks`.
- `rust/unsafe/memory-layout-and-repr.md` — `size_of` and layout, which const evaluation reads.

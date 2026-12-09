---
schema: deep-dive/v1
topic: cpp/undefined-behavior-and-safety
status: draft
applies-to: ["C++ working draft as rendered at eel.is/c++draft on 2026-12-09 (the pages show no N-number or date), including C++26 erroneous behavior", "C++23 (ISO/IEC 14882:2024) as described by cppreference on 2026-12-09", "C++ Core Guidelines as published on 2026-12-09", "SEI CERT C++ Coding Standard wiki as of 2026-12-09 (official release: 2016 Edition)", "Clang documentation (AddressSanitizer, UndefinedBehaviorSanitizer, MemorySanitizer, User's Manual) current on 2026-12-09, no version shown", "GCC online manual (Warning Options, Instrumentation Options) current on 2026-12-09, no version shown", "libc++ Hardening Modes and libstdc++ macros documentation current on 2026-12-09", "No code was run: compiler, sanitizer and library behavior rests on the saved documentation"]
last-updated: 2026-12-09
synthesized-into: []
tags: [cpp, undefined-behavior, unspecified-behavior, implementation-defined, ill-formed, ifndr, erroneous-behavior, lifetime, dangling, use-after-free, bounds, uninitialized, signed-overflow, shift, null-dereference, strict-aliasing, data-race, core-guidelines, profiles, sei-cert, warnings, addresssanitizer, undefinedbehaviorsanitizer, memorysanitizer, libcxx-hardening, glibcxx-assertions, static-analysis]
ranked-sources: true
---

# Undefined behavior in C++: the categories, the common kinds, the rules and the tools that catch them

## Summary

**TL;DR:** Undefined behavior (UB) is behavior for which the C++ standard "imposes no requirements" ✅[^draft-defs]. Because correct programs are free of UB, an optimizing compiler may produce unexpected results for a program that has it ✅[^cppref]. The C++ Core Guidelines and SEI CERT C++ have rules against most of the common kinds (§5.2), and warnings, sanitizers and library hardening each catch some cases (§5.3). As the LLVM project puts it, there are lots of tools to find some bugs but no good way to prove that an application is free of UB ✅[^llvm2].

**Use this when:** you need to tell undefined from unspecified, implementation-defined, ill-formed or erroneous behavior; explain why a compiler deleted a check; pick the rule that forbids a kind of UB; or choose and configure warnings, sanitizers and standard-library hardening, knowing what each misses and costs.

**Depth:** the standard's categories from the working draft; the defined-prefix rule and how optimizers use UB; Annex F's named kinds; Core Guidelines profiles and ES/SL rules, CERT C++ rules; GCC warnings, AddressSanitizer (ASan), UndefinedBehaviorSanitizer (UBSan), MemorySanitizer (MSan), libc++ hardening modes and libstdc++ `_GLIBCXX_ASSERTIONS`, each with what it detects, misses and costs; ten misconceptions; source conflicts. Not run in a lab: no C++ runtime was available.

## 1. Mental model

**The problem.** The working draft defines undefined behavior as behavior for which the standard imposes no requirements, and says permissible UB ranges from ignoring the situation completely with unpredictable results to terminating translation or execution ✅[^draft-defs].

**The thesis.** UB is a promise the programmer makes and the optimizer relies on. The LLVM project's explanation: knowing that `INT_MAX+1` is undefined allows the compiler to optimize `X+1 > X` to `true`, and the post walks through a few specific cases of UB and how each enables better performance ✅[^llvm1]. A program that breaks the promise gets code that was correct only for programs that keep it.

**Analogy.** A contract with a builder that says "the client never puts more than 500 kg on this shelf". The builder uses thinner brackets because of it. Put 600 kg on the shelf and the contract says nothing about what happens: it may hold, bend, or fall on something you placed there earlier. Concrete artifact: `return x + 1 > x;` may compile to `mov eax, 1` (§4.1).

**Which kinds matter most.** No saved source ranks the kinds by defect count. The strongest statements are in §5.2: the Core Guidelines tie invalid pointers to crashes, wrong results and memory corruption, and CERT rates both out-of-lifetime access and invalid container indexes as High severity.

**Scope.** C++ language and library UB and the tools that catch it. Data races appear only as a kind of UB; ThreadSanitizer and synchronization belong to the `cpp/concurrency` run, and ownership rules to `cpp/resource-management`. No code was run: every statement about what a compiler, sanitizer or library does rests on that project's documentation.

## 2. Concept architecture

### 2.1 The standard's categories of behavior

| Category | What it is | What the implementation must do |
|---|---|---|
| Well-formed and ill-formed program | A well-formed program is a C++ program constructed according to the syntax and semantic rules; an ill-formed program is a program that is not well-formed ✅[^draft-defs] | Unless the program also violates a no-diagnostic-required rule, a violation of any diagnosable rule requires a conforming implementation to issue at least one diagnostic message ✅[^draft-compl] |
| Ill-formed, no diagnostic required (IFNDR) | A violation of a rule marked "no diagnostic is required": the standard places no requirement on implementations with respect to that program ✅[^draft-compl] | Nothing |
| Implementation-defined behavior | Behavior of a well-formed construct with correct data that depends on the implementation and that each implementation documents ✅[^draft-defs] | Pick one and document it |
| Unspecified behavior | Behavior of a well-formed construct with correct data that depends on the implementation; the implementation is not required to document which behavior occurs ✅[^draft-defs] | Pick one of the allowed behaviors, no documentation |
| Erroneous behavior | Well-defined behavior the implementation is recommended to diagnose; it is always the consequence of incorrect program code ✅[^draft-defs] | May issue a diagnostic and may terminate the program (§3.1) |
| Undefined behavior | Behavior for which the standard imposes no requirements; it may be expected when the standard omits an explicit definition or a program uses an incorrect construct or invalid data ✅[^draft-defs] | Nothing |

cppreference marks erroneous behavior and its examples "(since C++26)" ✅[^cppref]; §6 explains what it changed for uninitialized reads.

### 2.2 The parts that catch or prevent UB

- **Rule sets.** The Core Guidelines define a profile as a deterministic and portably enforceable subset of rules designed to achieve a specific guarantee, and define three: Pro.type (type safety), Pro.bounds (bounds safety) and Pro.lifetime (lifetime safety) ✅[^cg]. The SEI CERT C++ Coding Standard does not currently expose any recommendations, only rules; mature rules are published as official releases, the 2016 Edition is downloadable as a PDF, and the standard references and relies on the CERT C Coding Standard ✅[^cert].
- **The standard's own list.** Annex F of the draft documents UB explicitly called out in the standard's clauses; implicit UB is not covered ✅[^draft-ub].
- **Tools**, in three families: compiler warnings (static, at compile time), sanitizers (compile-time instrumentation plus a run-time library), and standard-library hardening (precondition assertions inside the library). §3.3 explains how each works and §5.3 lists what each detects, misses and costs.

## 3. How it works

### 3.1 The abstract machine and the defined prefix

1. The standard describes an abstract machine, and conforming implementations are required to emulate only its observable behavior; the *defined prefix* of an execution is the operations O such that, for every undefined operation U, some observable checkpoint C has O happen before C and C happen before U ✅[^draft-abstract].
2. A conforming implementation executing a well-formed program must produce the observable behavior of the defined prefix of one of the possible executions; if the selected execution contains an undefined operation, it "may produce arbitrary additional observable behavior afterwards". For an operation with erroneous behavior, it is permitted to issue a diagnostic and to terminate the program ✅[^draft-abstract].

Older wording went further (§6, misconception 2).

### 3.2 How an optimizer uses UB, step by step

cppreference's null-pointer example:

```cpp
int foo(int* p) {
    int x = *p;
    if (!p)
        return x; // Either UB above or this branch is never taken
    else
        return 0;
}
```

1. `*p` is read first. If `p` is null, that read is UB.
2. So, in any execution with defined behavior, `p` is not null at the test, and the `if (!p)` branch is dead.
3. The compiler removes the test: the page shows `foo` compiled to `xor eax, eax` / `ret` ✅[^cppref].

Whether this happens depends on the compiler, because optimizations run in specific orders, change as the compiler evolves and differ between compilers: in the LLVM project's example, running dead code elimination before redundant null check elimination keeps a null check that runs after `*P` is read, the reverse order deletes it, and both are "perfectly valid optimized forms" according to the standard ✅[^llvm2].

### 3.3 How each tool family sees UB

- **Warnings** analyze the source at compile time (their limits: §5.3).
- **AddressSanitizer** consists of a compiler instrumentation module and a run-time library ✅[^asan]. **UBSan** modifies the program at compile time to catch various kinds of UB during program execution ✅[^ubsan]. Both report only what a run executes (§6, misconception 4).
- **Library hardening** adds precondition checks inside the standard library (§5.3).

## 4. Worked examples

These outputs are the sources' own; none was re-run here.

### 4.1 Signed overflow folded away

`int foo(int x) { return x + 1 > x; }` is "either true or UB due to signed overflow", and cppreference shows it compiled to `mov eax, 1` / `ret` ✅[^cppref].

### 4.2 An uninitialized `bool` that is both true and false

cppreference's program declares `bool p;` without initializing it, then runs `if (p) puts("p is true"); if (!p) puts("p is false");`; its possible output prints both lines ✅[^cppref].

### 4.3 Type punning through a pointer cast (Core Guidelines ES.48)

```cpp
double d = 2;
auto p = (long*)&d;
auto q = (long long*)&d;
*q = 666;
cout << d << ' ' << *p << ' ' << *q << '\n';
```

The author got `3.29048e-321 666 666` and calls it undefined behavior that could also have crashed the program ✅[^cg].

### 4.4 A dangling pointer to a local (CERT EXP54-CPP)

`int *g() { int i = 12; return &i; }`, then `f()` passes the result to `h()`: CERT's noncompliant example, where reading `i` through the pointer results in UB; the page shows no tool output and notes only that some compilers diagnose returning a pointer to a local ✅[^cert-exp54].

### 4.5 What the tools print

- UBSan, built with `clang++ -fsanitize=undefined test.cc`: `test.cc:3:5: runtime error: signed integer overflow: 2147483647 + 1 cannot be represented in type 'int'` ✅[^ubsan].
- ASan on a use-after-free: `ERROR: AddressSanitizer heap-use-after-free on address …`, then `READ of size 4 … thread T0` and the stack, `#0 … in main example_UseAfterFree.cc:4` ✅[^asan].

## 5. Reference & invariants

### 5.1 The kinds of UB, as Annex F names them

| Kind | Annex F entry and wording |
|---|---|
| Lifetime (dangling, use after free) and invalid dereference | `ub:lifetime.outside.glvalue.access`: using a glvalue that refers to an object outside its lifetime to access it; `ub:expr.unary.dereference`: dereferencing a pointer that does not point to an object or function ✅[^draft-ub] |
| Uninitialized read and arithmetic overflow | `ub:basic.indet.value`: an evaluation whose result is an indeterminate value (but not just an erroneous value); `ub:expr.expr.eval`: a result not mathematically defined or not representable in its type ✅[^draft-ub] |
| Bounds and shifts | `ub:expr.add.out.of.bounds`: creating an out of bounds pointer; `ub:expr.shift.neg.and.width`: shifting by a negative amount or by at least the type's bit-width ✅[^draft-ub] |
| Strict aliasing and data races | `ub:expr.basic.lvalue.strict.aliasing.violation`: accessing an object through a glvalue whose type is not similar to its dynamic type (or its corresponding signed or unsigned type); `ub:intro.races.data`: any data race ✅[^draft-ub] |

Use after move has no Annex F entry; CERT covers it (§5.2).

### 5.2 Rules that forbid them

C++ Core Guidelines (the Guidelines' own verbs; "Don't" and "Always" are imperatives):

| Kind | Rules |
|---|---|
| Uninitialized reads | ES.20 "Always initialize an object", first reason: avoid used-before-set errors and their undefined behavior; profile rules Type.5 "Don't use a variable before it has been initialized" and Type.6 "Always initialize a data member" ✅[^cg] |
| Casts and type punning | ES.48 "Avoid casts": casts are a well-known source of errors and make some optimizations unreliable; Type.1 bans `reinterpret_cast` and `static_cast` for arithmetic types ✅[^cg] |
| Bounds | ES.42: use `gsl::span` instead of pointer arithmetic, since span is a bounds-checked, safe type for accessing arrays; Bounds.1–Bounds.4: no pointer arithmetic (use span), only constant-expression array indexes, no array-to-pointer decay, no standard-library functions and types that are not bounds-checked ✅[^cg]; SL.con.3 "Avoid bounds errors": standard types such as `vector` can be modified to perform bounds-checks under the bounds profile, or used with `at()` ✅[^cg] |
| Invalid pointers (null, dangling) | ES.65 "Don't dereference an invalid pointer": dereferencing an invalid pointer such as `nullptr` is UB, typically leading to crashes, wrong results or memory corruption; Lifetime.1 "Don't dereference a possibly invalid pointer: detect or avoid" ✅[^cg] |
| Integer arithmetic | ES.103 "Don't overflow" and ES.104 "Don't underflow" (either can lead to memory corruption and undefined behavior; use unsigned types if you really want modular arithmetic); ES.105 "Don't divide by integer zero" ✅[^cg] |

An implementation of the type-safety profile "shall recognize" the listed patterns as non-conforming and issue a diagnostic, and how a profile is enabled is implementation defined, typically set in the analysis tool used ✅[^cg].

SEI CERT C++:

| Rule | What it requires |
|---|---|
| EXP54-CPP | Do not access an object outside of its lifetime; doing so can let an attacker run arbitrary code. Risk: High severity, Probable, P6, L2 ✅[^cert-exp54] |
| CTR50-CPP | Guarantee that container indices and iterators are within the valid range; `std::vector::at()` checks bounds and throws `std::out_of_range` for an invalid index. Risk: High severity, Likely, P9, L2 ✅[^cert-ctr50] |
| EXP53-CPP, EXP61-CPP, EXP63-CPP | Do not read uninitialized memory; a lambda object must not outlive any of its reference captured objects; do not rely on the value of a moved-from object (rule titles only; their pages were not saved) ✅[^cert-exp54] |

### 5.3 Tools: what each detects, misses and costs

**GCC warnings.**
- `-Wall` turns on, among others, `-Warray-bounds=1` (only with `-O2`), `-Wdangling-pointer=2`, `-Wmaybe-uninitialized`, `-Wstrict-aliasing`, `-Wuninitialized` and `-Wuse-after-free=2`; `-Wextra` adds warnings `-Wall` does not enable, such as `-Wdangling-reference` (C++ only) and `-Wshift-negative-value` (C++11 to C++17) ✅[^gcc-warn].
- Limits the manual states: `-Wmaybe-uninitialized` works only in optimizing compilation and is known to miss many cases; `-Wstrict-aliasing` does not catch all cases; `-Wnull-dereference` is active only when `-fdelete-null-pointer-checks` is, and `-Warray-bounds=2` (pointer arithmetic) is off by default ✅[^gcc-warn].

**AddressSanitizer** (`-fsanitize=address` at compile and link time; add `-O1` or higher, and `-fno-omit-frame-pointer` for nicer stack traces).
- Detects out-of-bounds accesses to heap, stack and globals, use-after-free, use-after-return, use-after-scope, double-free and invalid free, and (experimental) memory leaks; typical slowdown 2x. It exits on the first error by design; it uses more real memory (more for small allocations) and up to 3x more stack, maps 16+ TB of virtual address space on 64-bit platforms, does not support static linking, and its run-time is not meant for production executables ✅[^asan].

**UndefinedBehaviorSanitizer** (`-fsanitize=undefined`).
- Catches, for example, statically bounded array subscripts out of bounds, out-of-bounds shifts, misaligned or null pointer dereferences, signed integer overflow and overflowing floating-point conversions; the checks have small runtime cost and no impact on address space layout or ABI ✅[^ubsan].
- In Clang the `undefined` group excludes `float-divide-by-zero`, `unsigned-integer-overflow`, `implicit-conversion`, `local-bounds`, `vptr` and `nullability-*`; `-fsanitize=bounds` covers only bounds that can be determined statically. Most checks report and continue; `-fno-sanitize-recover=...` exits instead, and `-fsanitize-trap=...` executes a trap instruction with no run-time library; the full runtime is meant for testing, a minimal runtime (`-fsanitize-minimal-runtime`) is offered for production, and for security-sensitive applications the page suggests the minimal runtime or trap mode for all checks ✅[^ubsan].

**MemorySanitizer** (`-fsanitize=memory`, Clang only).
- Detects use of uninitialized memory, such as an uninitialized value used in a conditional branch or an uninitialized pointer used for memory accesses; typical slowdown 3x, plus 1.5x–2x on top with origin tracking. It requires that all program code be instrumented, including libraries and even libc, or it may give false reports; it uses 2x more real memory (3x with origin tracking) and does not support static linking ✅[^msan].

**Combining sanitizers.** Clang cannot combine more than one of `-fsanitize=address`, `-fsanitize=thread` and `-fsanitize=memory` in one program, and the `-fsanitize=` argument must also be given when linking ✅[^clang-manual]. In GCC, `-fsanitize=float-cast-overflow` is not enabled by `-fsanitize=undefined`, `-fsanitize=all` is not allowed, and recovery is on by default for the UBSan suboptions (except `unreachable` and `return`) while for `address` it is experimental ✅[^gcc-instr].

**Static analysis.** In 2011 the LLVM project described the Clang Static Analyzer as a much deeper analysis that tries to find bugs, including use of UB such as null pointer dereferences, but without dynamic information about the program as it runs ✅[^llvm2]. No clang-tidy page was saved (§6).

**libc++ hardening modes** (`-D_LIBCPP_HARDENING_MODE=_LIBCPP_HARDENING_MODE_NONE`, `_FAST`, `_EXTENSIVE` or `_DEBUG`).
- Fast: security-critical checks done with relatively little overhead in constant time, intended for production, recommended for most projects; extensive adds non-security-critical UB checks and costs more (benchmark it); debug enables all checks, including heuristic ones, and is not intended for production ✅[^libcxx].
- Users should consult their vendor for the mode enabled by default; the vendor configuration option `LIBCXX_HARDENING_MODE` defaults to none (unchecked). Enabling hardening has no impact on the ABI, and a per-translation-unit override must come before including any headers to avoid ODR issues. What a failed check does depends on the assertion semantic: by default (`quick-enforce`) fast and extensive modes trap immediately, which minimizes code size but gives no details beyond the stack trace, and debug mode (`enforce`) logs then terminates; `-D_LIBCPP_ASSERTION_SEMANTIC` overrides this, and since continuing after a failed check is UB, the `observe` semantic should not be used outside the adoption period ✅[^libcxx].

**libstdc++ macros.**
- `_GLIBCXX_ASSERTIONS` is defined by default when compiling with no optimization and undefined with optimization; when defined it enables precondition assertions such as bounds checking in strings and null checks when dereferencing smart pointers; `_GLIBCXX_DEBUG` enables debug mode and defines `_GLIBCXX_ASSERTIONS` automatically ✅[^libstdcxx].
- Since GCC 6, its subset of Debug Mode checks has less run-time overhead than `_GLIBCXX_DEBUG` and does not affect the library ABI, so it can be enabled per translation unit ✅[^gcc6].

## 6. Trade-offs, pitfalls & misconceptions

### Misconceptions

1. **"Undefined means implementation-defined."** Wrong. Implementation-defined behavior is the behavior of a well-formed construct with correct data that each implementation documents, while for undefined behavior the standard imposes no requirements ✅[^draft-defs]. The harm, as cppreference states it: implementations need not diagnose UB, and the compiled program is not required to do anything meaningful ✅[^cppref]. Instead: look up which category a construct falls in before relying on what one compiler did.

2. **"UB only matters if the path runs, and only from that point on."** Wrong. In Raymond Chen's example the compiler rewrote a function so that it skipped ringing a bell that the source code rang before the undefined operation, and the standard text he quotes placed no requirement on the implementation "not even with regard to operations preceding the first undefined operation" ✅[^oldnewthing]. The current draft (Rank 1, which governs) narrows this: a conforming implementation executing a well-formed program must produce the observable behavior of the defined prefix of one of the possible executions, and may produce arbitrary additional observable behavior only afterwards ✅[^draft-abstract]. The harm: in a Linux kernel case, dereferencing a pointer before its null check let GCC at `-O2` or higher remove the check, potentially creating an exploitable vulnerability; the fix is to move the use after the check ✅[^regehr2010].

3. **"Passing tests prove there is no UB."** Wrong. In the LLVM project's overflow-check example, someone testing the code "would find no problem unless they specifically tested that error path"; the code seems to work until someone exploits it ✅[^llvm2]. Instead: test the error paths themselves, and use the tools in misconception 4 on those tests.

4. **"Sanitizers find all UB."** Wrong. Sanitizers diagnose UB that is executed during testing; the worst UBs are those testing did not trigger but an attacker does in deployed software, and ASan and Valgrind can also miss UB optimized away before instrumentation runs ✅[^regehr2017]. A 2026 study that ran UBSan on desktop tasks states that UBSan is known to miss a lot of UB ✅[^arxiv]. Instead, Cuoq and Regehr advise using warnings, ASan and UBSan early and often and acting on their findings, and investing in broad-based testing (code coverage, fuzzers) to get the most from dynamic tools ✅[^regehr2017]. A clean run is evidence about the paths it ran, not proof.

5. **"It works on my compiler."** Wrong. The LLVM project has seen applications that appeared to work break with a newer LLVM or when moved from GCC to LLVM, mostly from latent bugs, for example an uninitialized variable that was zero by luck until register allocation changed; just about any UB-based optimization can start firing on buggy code at any time in the future; when something weird is going on, the post suggests building at `-O0` ✅[^llvm2]. Instead: fix the UB, since another compiler or version is a new test, not a guarantee.

6. **"Signed overflow wraps, because the CPU's add instruction wraps."** Wrong: John Regehr answers this belief with "THIS IS WRONG", and notes that in GCC overflow behaved one way for years until the optimizer got smarter and it silently stopped working as expected ✅[^regehr2010]. Signed `int` overflow is undefined, `INT_MAX+1` is not guaranteed to be `INT_MIN`, and Clang and GCC accept `-fwrapv`, which treats signed overflow as defined (other than dividing `INT_MIN` by `-1`) ✅[^llvm1]. Instead of an overflow check that relies on wrapping, the LLVM post's fix compares with `INT_MAX` (`size == INT_MAX`), and it warns that even fully defined arithmetic (`-fwrapv` or unsigned) leaves a different class of integer overflow bug ✅[^llvm2].

7. **"A null pointer dereference reliably traps."** Wrong: "contrary to popular belief", dereferencing a null pointer in C is undefined, not defined to trap, even if a page is mapped at address 0 ✅[^llvm1]. C++ has the same rule (Annex F's `ub:expr.unary.dereference`, §5.1). Instead: put the null check before the first use, as in the kernel fix (misconception 2).

8. **"C (or C++) is a portable or high-level assembler, so the machine's behavior is what counts."** Wrong: Cuoq and Regehr advise knowing what the standards say and dropping maxims such as "C is a portable assembly language" and "trust the programmer" ✅[^regehr2017]. The harm is every case above: the compiler optimizes for the standard's abstract machine (§3.1), not for the hardware.

9. **"`-Wall` turns on all warnings."** Wrong: some warning flags are not implied by `-Wall`; some are enabled by `-Wextra`, but many must be enabled one by one ✅[^gcc-warn]. The harm: an unsequenced-modification program built with `-Wall` printed 0 under gcc-4.8 and 1 under gcc-7, with no warning ✅[^regehr2017]. Instead: add `-Wextra` and the specific warnings from §5.3, and treat warnings as one layer.

10. **"Dereferencing a null pointer is harmless if you never use the result."** Wrong: in Chen's example, `int& i = *p;` with `p` null followed by `foo(&i)` is undefined even though the `&` and `*` seem to cancel out, because a reference to a nonexistent object was created ✅[^oldnewthing]. The harm is that of any UB (§1): the standard imposes no requirements on what follows. Instead: test the pointer, and do not form the reference, when it can be null.

### Conflicts between sources

- ⚖️ open conflict — **signed or unsigned index type.** CERT CTR50-CPP's compliant solution declares the index `pos` as `size_t`, which prevents passing negative arguments (Rank 1) ✅[^cert-ctr50]. Core Guidelines ES.107 says "Don't use unsigned for subscripts, prefer `gsl::index`", to avoid signed/unsigned confusion and enable better error detection (Rank 1) ✅[^cg]. No Rank 1 source settles it.
- **Does IFNDR mean UB only "if executed"?** cppreference (Rank 3) says the behavior is undefined if such a program is executed ✅[^cppref]. The draft (Rank 1, §2.1) places no requirement on implementations with respect to the program, with no condition about execution, so the core sections follow the draft.
- **Uninitialized reads: UB or erroneous?** cppreference's optimization example (Rank 3) labels reading an uninitialized local `bool` UB, with no C++26 note on that example ✅[^cppref]. Under P2795R5 a default-initialized automatic object gets a fixed value defined by the implementation and reading it is an error implementations may diagnose or ignore, and an opt-out attribute, spelled `[[indeterminate]]`, restores the previous behavior ✅[^p2795]. Annex F keeps UB only for indeterminate (not erroneous) values (§5.1).

### Trade-offs and edge cases

- **Sanitizers and `-Werror`.** GCC notes that sanitizers tend to increase the rate of false positive warnings, most notably `-Wmaybe-uninitialized`, and recommends against combining `-Werror` with sanitizers ✅[^gcc-instr].
- **Continuing after a hardening failure** is UB, so the libc++ `observe` semantic is only for the adoption period (§5.3).
- **Strict aliasing has weak tooling.** Debugging tools for strict aliasing violations are weak and compiler warnings catch only easy cases; the mitigation is `-fno-strict-aliasing`, which disables optimizations based on strict aliasing ✅[^regehr2017].
- **Not covered by any saved source:** clang-tidy checks (no page saved), MSan on GCC, and measured overheads for the hardening modes.

## References

- [[intro.defs]](https://eel.is/c++draft/intro.defs) — C++ working draft (eel.is rendering), fetched 2026-12-09. Rank 1. Backs: definitions of undefined, unspecified, implementation-defined and erroneous behavior, ill-formed and well-formed programs. [^draft-defs]
- [[intro.compliance.general]](https://eel.is/c++draft/intro.compliance.general) — C++ working draft (eel.is rendering), fetched 2026-12-09. Rank 1. Backs: diagnosable rules, IFNDR, required diagnostics. [^draft-compl]
- [[intro.abstract]](https://eel.is/c++draft/intro.abstract) — C++ working draft (eel.is rendering), fetched 2026-12-09. Rank 1. Backs: abstract machine, defined prefix, erroneous behavior at run time. [^draft-abstract]
- [[ub]](https://eel.is/c++draft/ub) — C++ working draft, Annex F (eel.is rendering), fetched 2026-12-09. Rank 1. Backs: named UB entries and the Annex's coverage. [^draft-ub]
- [Erroneous behaviour for uninitialized reads (P2795R5)](https://www.open-std.org/jtc1/sc22/wg21/docs/papers/2024/p2795r5.html) — Thomas Köppe, ISO/IEC JTC1 SC22 WG21, 2024-03-22. Rank 1. Backs: erroneous behavior and `[[indeterminate]]`. [^p2795]
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (eds.), isocpp, living document, fetched 2026-12-09. Rank 1. Backs: profiles, ES, SL.con and I rules and the ES.48 example. [^cg]
- [SEI CERT C++ Coding Standard](https://wiki.sei.cmu.edu/confluence/pages/viewpage.action?pageId=88046682) — Software Engineering Institute, Carnegie Mellon University, wiki, fetched 2026-12-09. Rank 1. Backs: status of the standard and its releases. [^cert]
- [EXP54-CPP. Do not access an object outside of its lifetime](https://wiki.sei.cmu.edu/confluence/display/cplusplus/EXP54-CPP.+Do+not+access+an+object+outside+of+its+lifetime) — Software Engineering Institute, Carnegie Mellon University, fetched 2026-12-09. Rank 1. Backs: EXP54-CPP, its example and risk, and the EXP rule titles. [^cert-exp54]
- [CTR50-CPP. Guarantee that container indices and iterators are within the valid range](https://wiki.sei.cmu.edu/confluence/display/cplusplus/CTR50-CPP.+Guarantee+that+container+indices+and+iterators+are+within+the+valid+range) — Software Engineering Institute, Carnegie Mellon University, fetched 2026-12-09. Rank 1. Backs: CTR50-CPP, `at()`, `size_t` solution and risk. [^cert-ctr50]
- [Hardening Modes — libc++ documentation](https://libcxx.llvm.org/Hardening.html) — LLVM project, fetched 2026-12-09. Rank 1. Backs: hardening modes, flags, defaults, ABI, trapping, assertion semantics. [^libcxx]
- [Macros (libstdc++ manual)](https://gcc.gnu.org/onlinedocs/libstdc++/manual/using_macros.html) — GNU Project, fetched 2026-12-09. Rank 1. Backs: `_GLIBCXX_ASSERTIONS` and `_GLIBCXX_DEBUG`. [^libstdcxx]
- [GCC 6 Release Series — Changes, New Features, and Fixes](https://gcc.gnu.org/gcc-6/changes.html) — GNU Project, 2016. Rank 1. Backs: cost and ABI of `_GLIBCXX_ASSERTIONS`. [^gcc6]
- [Warning Options (Using the GNU Compiler Collection)](https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html) — GNU Project, fetched 2026-12-09. Rank 1. Backs: `-Wall`, `-Wextra` and the UB-related warnings. [^gcc-warn]
- [Instrumentation Options (Using the GNU Compiler Collection)](https://gcc.gnu.org/onlinedocs/gcc/Instrumentation-Options.html) — GNU Project, fetched 2026-12-09. Rank 1. Backs: GCC sanitizer groups, recovery, `-Werror` advice. [^gcc-instr]
- [AddressSanitizer — Clang](https://clang.llvm.org/docs/AddressSanitizer.html) — LLVM project, fetched 2026-12-09. Rank 1. Backs: ASan detection, usage, cost, limits, sample report. [^asan]
- [UndefinedBehaviorSanitizer — Clang](https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html) — LLVM project, fetched 2026-12-09. Rank 1. Backs: UBSan checks, groups, recover and trap modes, runtimes, sample report. [^ubsan]
- [MemorySanitizer — Clang](https://clang.llvm.org/docs/MemorySanitizer.html) — LLVM project, fetched 2026-12-09. Rank 1. Backs: MSan detection, cost, instrumentation requirement. [^msan]
- [Clang Compiler User's Manual](https://clang.llvm.org/docs/UsersManual.html) — LLVM project, fetched 2026-12-09. Rank 1. Backs: which sanitizers combine, link-time flag. [^clang-manual]
- [Undefined Behavior in C and C++: An Experiment With Desktop Use Cases](https://arxiv.org/html/2606.12064v1) — arXiv preprint, 2026. Rank 2. Backs: UBSan is known to miss a lot of UB. [^arxiv]
- [Undefined behavior](https://en.cppreference.com/w/cpp/language/ub) — cppreference.com, fetched 2026-12-09. Rank 3. Backs: UB and optimization, the compiled examples, the IFNDR wording. [^cppref]
- [What Every C Programmer Should Know About Undefined Behavior #1/3](https://blog.llvm.org/2011/05/what-every-c-programmer-should-know.html) — Chris Lattner, LLVM Project Blog, 2011. Rank 4. Backs: why UB enables optimizations, `-fwrapv`, null dereference. [^llvm1]
- [What Every C Programmer Should Know About Undefined Behavior #2/3](https://blog.llvm.org/2011/05/what-every-c-programmer-should-know_14.html) — Chris Lattner, LLVM Project Blog, 2011. Rank 4. Backs: interacting optimizations, testing, code breaking across compilers, limits of tools. [^llvm2]
- [Undefined behavior can result in time travel (among other things, but time travel is the funkiest)](https://devblogs.microsoft.com/oldnewthing/20140627-00/?p=633) — Raymond Chen, The Old New Thing (Microsoft), 2014. Rank 4. Backs: time travel, `*nullptr` references. [^oldnewthing]
- [A Guide to Undefined Behavior in C and C++, Part 1](https://blog.regehr.org/archives/213) — John Regehr, Embedded in Academia, 2010. Rank 6. Backs: signed overflow belief, Linux kernel null-check case. [^regehr2010]
- [Undefined Behavior in 2017](https://blog.regehr.org/archives/1520) — Pascal Cuoq and John Regehr, Embedded in Academia, 2017. Rank 6. Backs: limits of sanitizers, strict aliasing tooling, `-Wall` example, maxims. [^regehr2017]

## Related

- [Undefined behavior and safety (subtopic index)](../../../knowledge/cpp/undefined-behavior-and-safety/index.md) — where this doc will live.
- [C++ best practices and style guides](../../../knowledge/cpp/index.md) — parent topic.
- [Unsafe Rust, undefined behaviour and Miri](../../../knowledge/rust/unsafe/unsafe-rust-and-undefined-behavior.md) — the same idea in Rust, for comparison.
- [Fuzzing and sanitizers in Rust](../../../knowledge/rust/best-practices/fuzzing-and-sanitizers.md) — ASan and TSan run in a lab, with real reports.
- [Shared state and data races](../../../knowledge/concurrency/shared-state-and-data-races.md) — data races across languages.
- [IEEE 754 deep dive](../../../knowledge/floating-point/ieee-754-deep-dive.md) — floating-point behavior, out of scope here.

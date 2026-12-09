---
schema: knowledge-doc/v1
type: concept
topic: cpp/undefined-behavior-and-safety
status: verified
applies-to: ["C++ working draft as rendered at eel.is/c++draft, read on 2026-12-09", "C++ Core Guidelines dated Jun 14, 2026", "Clang UndefinedBehaviorSanitizer and AddressSanitizer docs as read on 2026-12-09", "LLVM blog post of May 13, 2011"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, undefined-behavior, unspecified-behavior, implementation-defined, ill-formed, optimization, profiles, sanitizers]
ranked-sources: true
---

# What undefined behavior is and why it is dangerous

## Summary
**TL;DR:** Undefined behaviour (UB) is behaviour for which the C++ standard "imposes no requirements": once an execution contains an undefined operation, the standard only guarantees the part of the run that an observable checkpoint separates from it. Compilers use this freedom to optimize as if UB never happens, so a program with UB can lose checks, loops and results it seems to contain. It is a different category from unspecified, implementation-defined and ill-formed, and no test run or sanitizer proves its absence.
**Use this when:** you need to decide whether a construct is undefined, unspecified, implementation-defined or ill-formed; explain why an optimized build "removed" code; or answer a claim such as "it works on my compiler" or "the sanitizers are clean".
**Not this doc:** the list of UB kinds and the tool that catches each → [kinds-of-undefined-behavior-and-what-catches-them.md](kinds-of-undefined-behavior-and-what-catches-them.md); compiler flags and build setup → [turn-on-warnings-sanitizers-and-hardening.md](turn-on-warnings-sanitizers-and-hardening.md).

## Problem
- C++ code can compile without a diagnostic and still misbehave: implementations are not required to diagnose undefined behaviour ✅[^cppref], and once an execution contains an undefined operation the draft guarantees only the observable behaviour of its defined prefix and allows "arbitrary additional observable behavior afterwards" ✅[^std-abstract].
- "Many seemingly reasonable things in C" have undefined behaviour, which the LLVM blog calls a common source of bugs; it adds that any UB in C gives the implementation (compiler and runtime) license to produce code that does "completely unexpected things". The same post says C++ "directly inherited plenty of issues" from C ✅[^llvm-blog].
- The standard's categories sound alike (undefined, unspecified, implementation-defined, ill-formed) but give very different guarantees, so mixing them up leads to wrong conclusions about what a compiler must do. The Core Guidelines warn that valid ISO C++ does not guarantee portability, "let alone correctness", and say to avoid dependence on undefined behaviour and be aware of constructs with implementation-defined meaning ✅[^cg].

## Mental model
**Analogy:** the standard is a contract between the programmer and the compiler. For each rule the program keeps, the compiler owes a defined result. Some clauses say "if the program does this, the contract says nothing at all". That is UB: not "the result is some odd value", but "no promise covers this run past the last observable checkpoint before the undefined operation": only the defined prefix before that point is still owed (How it works §3) ✅[^std-abstract]. A compiler that plans its work assuming the contract is kept is like a builder who skips a safety net because the contract says nobody will ever walk on that beam.

**Artifact** (quoted from cppreference; not run here):
```cpp
int foo(int x)
{
    return x + 1 > x; // either true or UB due to signed overflow
}
```
cppreference shows that this "may be compiled as" a function that only returns 1 (`mov eax, 1` then `ret`) ✅[^cppref]. The comparison is gone: for every `x` where the addition does not overflow the answer is true, and for the one where it does, the standard asks for nothing. The LLVM blog names the same transformation: knowing that `INT_MAX+1` is undefined "allows optimizing `X+1 > X` to `true`" ✅[^llvm-blog].

## How it works

### 1. The standard describes an abstract machine, and only observable behaviour binds the compiler
- The standard's semantic descriptions define a "parameterized nondeterministic abstract machine". Conforming implementations need not copy its structure; they are required to emulate only its observable behaviour ✅[^std-abstract].
- A footnote calls this the "as-if" rule: an implementation is free to disregard any requirement as long as the result is as if the requirement had been obeyed, as far as the program's observable behaviour can tell ✅[^std-abstract].

### 2. The categories
Each row is a different promise. NDR = no diagnostic required.

| Category | What the working draft says | Must the implementation document it? | Must it diagnose it? | The draft's own example |
|---|---|---|---|---|
| Implementation-defined behaviour | Behaviour, for a well-formed program construct and correct data, that depends on the implementation and that each implementation documents ✅[^std-defs] | Yes: each implementation "shall include documentation" of it ✅[^std-abstract] | n/a (a well-formed construct) | `sizeof(int)` ✅[^std-abstract] |
| Unspecified behaviour | Behaviour, for a well-formed program construct and correct data, that depends on the implementation ✅[^std-defs] | No: the implementation is not required to document which behaviour occurs; the range of possible behaviours is "usually delineated" by the standard ✅[^std-defs] | n/a (a well-formed construct) | Order of evaluation of arguments in a function call ✅[^std-abstract] |
| Undefined behaviour | Behaviour for which the standard "imposes no requirements" ✅[^std-defs] | No requirement | No: rules described as resulting in undefined behaviour are excluded from the set of diagnosable rules ✅[^std-compliance] | The effect of attempting to modify a const object ✅[^std-abstract] |
| Ill-formed program | A program that is not well-formed; a well-formed program is one constructed according to the syntax and semantic rules ✅[^std-defs] | n/a | Yes: for a violation of any diagnosable rule a conforming implementation "shall issue at least one diagnostic message" ✅[^std-compliance] | n/a |
| Ill-formed, no diagnostic required | A violation of a rule that carries the explicit notation "no diagnostic is required": the standard "places no requirement on implementations with respect to that program" ✅[^std-compliance] | n/a | No | n/a |

Two more terms in the working draft sit next to these:
- **Erroneous behaviour:** "well-defined behavior that the implementation is recommended to diagnose". It is always the consequence of incorrect program code; implementations are allowed, but not required, to diagnose it ✅[^std-defs], and are permitted to terminate the execution ✅[^std-abstract].
- **Runtime-undefined behaviour:** behaviour that is undefined except when it occurs during constant evaluation ✅[^std-defs].

### 3. What "no requirements" covers in one run
1. The draft's note lists the permissible range of undefined behaviour: from ignoring the situation completely with unpredictable results, to behaving in a documented manner characteristic of the environment (with or without a diagnostic message), to terminating translation or execution with a diagnostic message ✅[^std-defs].
2. For a well-formed program the implementation shall produce the observable behaviour of the **defined prefix** of one possible execution. The defined prefix comprises the operations O for which, for every undefined operation U, there is an observable checkpoint C such that O happens before C and C happens before U ✅[^std-abstract].
3. If the selected execution contains an undefined operation, the implementation "may produce arbitrary additional observable behavior afterwards" ✅[^std-abstract].
4. The undefined behaviour that arises from a data race occurs on all participating threads ✅[^std-abstract].

### 4. Why a compiler may assume UB never happens (LLVM's account)
The LLVM blog post (by Chris Lattner on the LLVM Project Blog, about C, and stating that C++ has "directly inherited" these issues) gives the reasoning ✅[^llvm-blog]:
- **Why UB exists:** the designers of C wanted an extremely efficient low-level language; languages such as Java gave up undefined behaviour to get safe and reproducible behaviour across implementations and were willing to sacrifice performance for it ✅[^llvm-blog].
- **How to read each case:** either as "optimizations enabled" by that class of UB or as the "overhead avoided" that would be required to make the case defined ✅[^llvm-blog].

| UB class in the post | What the compiler may assume or skip | What defining it would cost, per the post |
|---|---|---|
| Use of an uninitialized variable | Variables need not be zero-initialized when they come into scope | Stack arrays and malloc'd memory would need a memset of storage that is usually completely overwritten ✅[^llvm-blog] |
| Signed integer overflow | `X*2/2` becomes `X`; a `for (i = 0; i <= N; ++i)` loop is assumed to iterate exactly N+1 times | If overflow wrapped, the compiler must assume the loop is possibly infinite (when N is `INT_MAX`), which disables loop optimizations ✅[^llvm-blog] |
| Oversized shift amounts (a `uint32_t` shifted by 32 or more bits) | No masking of the shift amount | An extra operation (like an `and`) for variable shifts ✅[^llvm-blog] |
| Wild pointer dereference and out-of-bounds array access | No range check on each access | Range checks on every array access and an application binary interface (ABI) change so range information follows pointers ✅[^llvm-blog] |
| Null pointer dereference | That a dereferenced pointer is not null, which enables "a broad range of optimizations", among them many simple scalar optimizations exposed by macro expansion and inlining | The post contrasts Java, where the compiler may not move a side-effecting operation across a dereference it cannot prove non-null ✅[^llvm-blog] |
| Violating type rules (casting `int*` to `float*` and dereferencing) | Type-based alias analysis (TBAA): a loop storing `0.0f` 10000 times can become `memset(P, 0, 40000)` | With `-fno-strict-aliasing` Clang must emit 10000 4-byte stores, "several times slower" ✅[^llvm-blog] |

### 5. The Core Guidelines' answer: profiles
- A profile is a set of deterministic, portably enforceable rules (restrictions) designed to achieve a specific guarantee; "deterministic" means they need only local analysis and could be implemented in a compiler ✅[^cg].
- Code that is warning-free under a profile is considered to conform to it and to be "safe by construction" for the targeted property: it will not be the root cause of errors for that property, although other code, libraries or the external environment might introduce such errors ✅[^cg].
- Enabling a profile is implementation defined; typically it is set in the analysis tool used. A `[[suppress("bounds")]]`-style annotation turns a check off, and "suppression should be very rare" ✅[^cg].

| Profile | Property it targets | What it bans or requires |
|---|---|---|
| Type safety (listed as Pro.type, section headed Pro.safety) | A variable is not used in a way that does not obey the rules for the type of its definition ✅[^cg] | Type.1 avoid casts (no `reinterpret_cast`, no `static_cast` for arithmetic types); Type.2 no `static_cast` downcast (use `dynamic_cast`); Type.3 no `const_cast` to cast away const; Type.4 no C-style `(T)expression` or functional `T(expression)` casts; Type.5 no use of a variable before it is initialized; Type.6 always initialize a data member; Type.7 avoid naked union (use `variant`); Type.8 avoid varargs ✅[^cg] |
| Bounds safety (Pro.bounds) | A program does not use an object to access memory outside the range allocated for it ✅[^cg] | Bounds.1 no pointer arithmetic (use `span`); Bounds.2 only index into arrays using constant expressions; Bounds.3 no array-to-pointer decay; Bounds.4 no standard-library functions and types that are not bounds-checked ✅[^cg] |
| Lifetime safety (Pro.lifetime) | No access through a pointer that does not point to anything: uninitialized, `nullptr`, beyond the range of an array, or to a deleted object ✅[^cg] | Lifetime.1 don't dereference a possibly invalid pointer ✅[^cg] |

The guidelines state that type safety "can be complete only if" bounds safety and lifetime safety also hold, and that bounds safety is intended to be complete only when combined with the other two ✅[^cg].

## Worked example
One function from cppreference, followed through the sections above (quoted source and output; not run here).

```cpp
int table[4] = {};
bool exists_in_table(int v)
{
    // return true in one of the first 4 iterations or UB due to out-of-bounds access
    for (int i = 0; i <= 4; i++)
        if (table[i] == v)
            return true;
    return false;
}
```

1. **The bug:** `table` has 4 elements (indexes 0 to 3) and the loop condition `i <= 4` allows a fifth iteration that reads `table[4]`. cppreference lists memory access outside of array bounds among its examples of undefined behaviour ✅[^cppref].
2. **What the compiler may conclude:** as the source comment says, the function either returns true in one of the first 4 iterations or reaches UB. cppreference shows it "may be compiled as" a function that only returns 1 (`mov eax, 1` then `ret`): the loop, the comparison and `return false` are all gone ✅[^cppref].
3. **What the caller sees:** the compiled form cppreference shows returns 1 for every input ✅[^cppref], so `exists_in_table(7)` on the all-zero table may answer true although 7 is not in the table. Nothing crashed and no diagnostic was required, which matches the draft's "ignoring the situation completely with unpredictable results" ✅[^std-defs].
4. **What the bounds profile says:** Bounds.2 allows indexing into arrays only with constant expressions, so `table[i]` with a loop variable is non-conforming code before any run ✅[^cg].
5. **Which run-time tools list this class:** UndefinedBehaviorSanitizer (UBSan) lists "Array subscript out of bounds, where the bounds can be statically determined" ✅[^ubsan]; AddressSanitizer (ASan) lists out-of-bounds accesses to heap, stack and globals ✅[^asan]. Which tool catches which kind is in [kinds-of-undefined-behavior-and-what-catches-them.md](kinds-of-undefined-behavior-and-what-catches-them.md).

## Edge cases
The first five rows are common misconceptions.

| Case | What happens | Why |
|---|---|---|
| "Undefined just means implementation-defined" | Wrong. Implementation-defined behaviour is documented by each implementation and exists only for a well-formed construct and correct data; undefined behaviour has no requirements at all ✅[^std-defs] | The LLVM blog's shift example: x86 truncates a 32-bit shift amount to 5 bits and PowerPC to 6 bits, yet a shift by 32 is "*not* guaranteed to produce zero" on PowerPC, because C leaves it completely undefined ✅[^llvm-blog] |
| "It only matters on the path that runs wrongly" | Wrong. Only the defined prefix is guaranteed, and data-race UB occurs on all participating threads ✅[^std-abstract]. cppreference's summary line that UB "renders the entire program meaningless" ✅[^cppref] (Rank 5) is broader than the draft (Rank 1), which still requires the observable behaviour of the defined prefix ✅[^std-abstract] | In cppreference's example a pointer is dereferenced and then tested with `if (!p)`; the function may be compiled to return 0 with no test, because "Either UB above or this branch is never taken" ✅[^cppref] |
| "The tests pass, so there is no UB" | Not a proof. "Ignoring the situation completely" is a permitted outcome ✅[^std-defs], and the draft notes that correct execution can include undefined behaviour "depending on the data being processed" ✅[^std-compliance] | The Core Guidelines' example of reading an uninitialized built-in member: a compiler might default-initialize local built-in variables where an optimized build will not, so the code "might appear to work, but it relies on undefined behavior" ✅[^cg] |
| "It works on my compiler" | Says nothing about another compiler, version or flag set. Clang and GCC both "nail down a few behaviors" the C standard leaves undefined ✅[^llvm-blog]; cppreference marks one of its outputs as "observed on an older version of gcc" ✅[^cppref] | Unspecified behaviour need not even be documented ✅[^std-defs], and `INT_MAX+1` "is not guaranteed to be `INT_MIN`" ✅[^llvm-blog] |
| "Sanitizers find all of it" | Not what their docs claim. UBSan catches "various kinds" of UB "during program execution" ✅[^ubsan]; ASan lists specific memory bug types (out-of-bounds, use-after-free, use-after-return, use-after-scope, double-free and invalid free, leaks as experimental) ✅[^asan] | Stated limits: UBSan's array check applies where bounds can be statically determined, and its null, alignment, object-size, local-bounds and vptr checks do not apply to pointers to `volatile`-qualified types ✅[^ubsan]. ASan exits on the first detected error, its container-overflow check can give false positives and negatives, and initialization-order checking is not supported on macOS ✅[^asan] |
| A sanitizer reports something that is not UB | Some UBSan checks are for "often unintentional" code: `-fsanitize=unsigned-integer-overflow` and the nullability checks are described as not undefined behaviour ✅[^ubsan] | Unsigned overflow is defined as wrapping, "so you can always use them" ✅[^llvm-blog] |
| "A null dereference always crashes" | Not guaranteed: dereferencing a null pointer in C is undefined, and "It is not defined to trap" ✅[^llvm-blog] | It follows from the rules that forbid dereferencing wild pointers and the use of NULL as a sentinel ✅[^llvm-blog] |
| An ill-formed program compiles | Allowed after a diagnostic. An implementation may have extensions that do not alter the behaviour of any well-formed program; it is required to diagnose ill-formed programs that use them and, having done so, can compile and execute them ✅[^std-compliance] | cppreference's example: GCC compiles a narrowing list-initialization with only a warning unless extensions are disabled via `--pedantic-errors` ✅[^cppref] |
| Ill-formed, no diagnostic required, then executed | cppreference: the behaviour is undefined if such a program is executed; its example is a violation of the one definition rule (ODR) or other errors only detectable at link time ✅[^cppref] | The draft places no requirement on implementations for that program ✅[^std-compliance] |
| UB inside a constant expression | Evaluation of a constant expression never exhibits behaviour explicitly specified as undefined in Clause [intro] through Clause [cpp] ✅[^std-defs] | Stated in the note to the definition of undefined behaviour ✅[^std-defs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Keep the behaviour undefined (the language default) | The optimizations in How it works §4; the LLVM blog notes that saving one cycle in a critical loop can make some codec 10% faster ✅[^llvm-blog] | Any UB gives the implementation license to do unexpected things ✅[^llvm-blog] |
| Define it with a compiler flag: `-fwrapv` (Clang and GCC treat signed overflow as defined, other than dividing `INT_MIN` by -1) or `-fno-strict-aliasing` | Those two classes stop being undefined for that build ✅[^llvm-blog] | The matching optimizations are lost: a common symptom is many sign extensions inside loops on 64-bit targets; the type-rule example becomes 10000 stores ✅[^llvm-blog] |
| Enforce the Core Guidelines profiles | Conforming code is safe by construction for the targeted property ✅[^cg]; once completely enforced, the lifetime profile lists avoiding undefined behaviour and removing redundant "paranoia" checks among its impacts ✅[^cg] | Restrictions such as no pointer arithmetic and no variable array index ✅[^cg]; the guidelines expect gradual adoption in large code bases ✅[^cg] |
| Run sanitizers in testing | UB that an executed path triggers is reported at run time, for example `runtime error: signed integer overflow` ✅[^ubsan] | ASan's typical slowdown is 2x, with more real memory and up to 3x more stack ✅[^asan]; the ASan runtime is not meant to be linked against production executables, and the UBSan runtime is meant for testing (for security-sensitive applications its docs say to consider the minimal runtime or trap mode for all checks) ✅[^asan] ✅[^ubsan] |

## Takeaways
- Name the category before arguing about a construct: implementation-defined (documented), unspecified (depends on the implementation, which is not required to document it; the range is usually delineated by the standard), undefined (no requirements), ill-formed (diagnostic required) or ill-formed with no diagnostic required ✅[^std-defs] ✅[^std-compliance]. [rule-candidate]
- Never accept "the tests pass", "it works on my compiler" or "the sanitizers are clean" as proof that code has no UB; each only covers the runs, compiler and checks that were used ✅[^std-defs] ✅[^ubsan].
- Treat "the optimizer removed my check" as a sign that the run may contain UB, before or after the check: the standard guarantees only the defined prefix, the operations that an observable checkpoint separates from every undefined operation ✅[^std-abstract].
- Prefer removing the cause over hoping for a tool: the type, bounds and lifetime profiles ban the constructs (unsafe casts and unions, pointer arithmetic and indexing arrays with non-constant expressions, dereferencing a possibly invalid pointer) that fall under what the guidelines name as primary or major sources of these errors; Bounds.2 allows only constant-expression indexes, and the guidelines' wording for bounds is "the primary sources of bounds violations: pointer arithmetic and array indexing" ✅[^cg]. [rule-candidate]
- Avoid dependence on undefined behaviour and be aware of constructs with implementation-defined meaning (Core Guidelines P.2 note) ✅[^cg]. [rule-candidate]

## Verification status
- Verified: 100 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ working draft: Terms and definitions \[intro.defs\]](https://eel.is/c++draft/intro.defs) — ISO C++ committee working draft, rendered at eel.is, living. Rank 1. Backs: the definitions of the categories, the permissible range of UB, constant evaluation. [^std-defs]
- [C++ working draft: Abstract machine \[intro.abstract\]](https://eel.is/c++draft/intro.abstract) — ISO C++ committee working draft, rendered at eel.is, living. Rank 1. Backs: abstract machine, as-if rule, defined prefix, the draft's examples per category. [^std-abstract]
- [C++ working draft: Implementation compliance, General \[intro.compliance.general\]](https://eel.is/c++draft/intro.compliance.general) — ISO C++ committee working draft, rendered at eel.is, living. Rank 1. Backs: diagnosable rules, no diagnostic required, extensions. [^std-compliance]
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (dated Jun 14, 2026). Rank 1. Backs: profiles (Pro.type, Pro.bounds, Pro.lifetime), the P.2 note, the uninitialized-member example. [^cg]
- [UndefinedBehaviorSanitizer](https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html) — Clang documentation, LLVM project, living. Rank 1. Backs: what UBSan checks and its stated limits. [^ubsan]
- [AddressSanitizer](https://clang.llvm.org/docs/AddressSanitizer.html) — Clang documentation, LLVM project, living. Rank 1. Backs: what ASan detects, its limitations and security considerations. [^asan]
- [What Every C Programmer Should Know About Undefined Behavior #1/3](https://blog.llvm.org/2011/05/what-every-c-programmer-should-know.html) — Chris Lattner, The LLVM Project Blog, 2011. Rank 4. Backs: why UB exists, the optimizations each UB class enables, `-fwrapv` and `-fno-strict-aliasing`. [^llvm-blog]
- [Undefined behavior](https://en.cppreference.com/w/cpp/language/ub) — cppreference.com (community wiki), living. Rank 5. Backs: the code examples and their possible compiled output, ill-formed programs that compile. [^cppref]

## Related
- [index.md](index.md)
- [../index.md](../index.md)
- [kinds-of-undefined-behavior-and-what-catches-them.md](kinds-of-undefined-behavior-and-what-catches-them.md)
- [turn-on-warnings-sanitizers-and-hardening.md](turn-on-warnings-sanitizers-and-hardening.md)
- [../resource-management/index.md](../resource-management/index.md)
- [../concurrency/index.md](../concurrency/index.md)
- [../templates-and-performance/index.md](../templates-and-performance/index.md)

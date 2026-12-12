---
schema: deep-dive/v1
topic: cpp/error-handling
status: verified
applies-to: ["C++11 and later (noexcept)", "C++17 (std::optional)", "C++23 (std::expected)", "C++26 (contract assertions)", "C++ Core Guidelines, Google C++ Style Guide, LLVM Coding Standards and Programmer's Manual as published on 2026-12-09", "GCC/libstdc++ and clang-tidy documentation as published on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
synthesized-into: []
tags: [cpp, error-handling, exceptions, noexcept, exception-safety, std-expected, std-optional, error-code, assert, contracts, llvm-error, style-guides]
ranked-sources: true
---

# C++ error handling: exceptions, error values, noexcept and assertions, as the major guides state them

## Summary
**TL;DR:** The C++ Core Guidelines tell code to throw an exception to signal that a function cannot perform its assigned task (E.2) ✅[^cg]. The Google C++ Style Guide states "We do not use C++ exceptions." ✅[^gsg], and the LLVM Coding Standards say LLVM does not use exceptions or RTTI, to reduce code and executable size ✅[^llvmcs]. So the guides differ on how a failure travels (thrown, or returned as a value), and each gives a reason of its own kind; § 5 lists each rule with its id, wording, reason and enforcement, and § 6 refutes ten common misconceptions.
**Use this when:** choosing how a C++ function reports failure (exception, `std::expected`, `std::optional`, error code, LLVM `Error`, assertion), looking up what a guide's rule says, reasoning about exception-safety guarantees and `noexcept`, or checking a belief about what exceptions cost.
**Depth:** the error-handling rules of the C++ Core Guidelines (section E with I.10, F.6, C.36, C.66), the Google guide's "Exceptions" and "noexcept" sections, the LLVM Coding Standards and Programmer's Manual; the exception mechanism, the four exception-safety levels, `noexcept` at run time, `assert` and C++26 contract assertions, LLVM's checked `Error`; the cost of exceptions as the sources state it; enforcement with clang-tidy and `-fno-exceptions`; misconceptions. No C++ code was run for this doc (the research harness has no C++ runtime): every claim about language behaviour or cost rests on the saved sources cited.

## 1. Mental model

### The problem
A failure has to get from the place that detects it to a place that can act on it, without leaving objects broken or resources leaked, and some failures cannot be recovered from at all.

### The thesis: two kinds of failure
The LLVM Programmer's Manual splits errors into two categories:
- **Programmatic errors** are violations of program invariants or API contracts, that is, bugs in the program itself; the aim is to document invariants and to abort quickly at the point of failure (with some basic diagnostic) when they are broken at run time ✅[^llvmpm].
- **Recoverable errors** are errors in the program's environment, such as a resource failure (a missing file, a dropped network connection) or malformed input; they should be detected and communicated to a level of the program that can handle them appropriately ✅[^llvmpm].

The Core Guidelines define an error from the function's side: an error means the function cannot achieve its advertised purpose (including establishing postconditions); not being able to connect to a remote server is not by itself an error, but if failing to make a connection is considered an error, then a failure should throw an exception (I.10) ✅[^cg].

The guides then disagree on the *channel* for recoverable errors (thrown exception or returned value); § 5 catalogs the rules and § 6 explains the disagreement.

### Analogy
An exception is a fire alarm: whoever detects the fire pulls it, and the signal reaches the people who can deal with it, however many floors away, while everyone on the way out closes the doors behind them (destructors). A returned error value is a form with a "status" box: it travels one step at a time, and each reader has to look at the box and decide to pass it on. An assertion is a tripwire for things that should never happen: it stops the program instead of reporting.

### Scope
In scope: reporting and handling failure in C++. Out of scope: RAII and smart pointers in depth (the `cpp/resource-management` subtopic), undefined behaviour and sanitizers (`cpp/undefined-behavior-and-safety`), and cross-language error design, which `knowledge/error-handling/` covers.

## 2. Concept architecture

### Channels that report a failure

| Channel | What it is |
|---|---|
| Exception | Exception handling transfers control and information from a point in the execution to a handler associated with a point previously passed, that is, up the call stack; to be caught, the throw expression has to be inside a `try` block that contains a handler matching the type of the exception object ✅[^cpr-exc] |
| `std::optional` (C++17) | A wrapper that may or may not hold an object ✅[^cpr-exp] |
| `std::expected<T, E>` (C++23) | Represents either an expected value of type `T` or an unexpected value of type `E`; it is never valueless ✅[^cpr-exp] |
| `std::error_code`, `std::error_condition`, `std::system_error` (C++11) | `error_code` holds a platform-dependent error code, `error_condition` holds a portable error code, and `system_error` is the exception class used to report conditions that have an `error_code` ✅[^cpr-diag] |
| LLVM `Error` | Represents errors using function return values, similar to C integer error codes or `std::error_code`, but the `Error` class is a lightweight wrapper for user-defined error types, similar to the way C++ exceptions allow throwing user-defined types ✅[^llvmpm] |

### Channels that check a condition
- **`assert`** (header `<cassert>`) stops the program when its condition is false; § 3.3 gives the details.
- **Contract assertions** (C++26) are introduced by function contract specifiers (`pre` for preconditions, `post` for postconditions) and `contract_assert` statements; each has a predicate of type `bool` ✅[^cpr-contracts].

### Exception-safety guarantees
After a function reports an error, it may give further guarantees about the state of the program. cppreference lists four generally recognized levels, each a strict superset of the next:

| Level | What holds |
|---|---|
| Nothrow (or nofail) | The function never throws; nothrow is expected of destructors and other functions that may be called during stack unwinding, and nofail (the function always succeeds) of swaps, move constructors and other functions used by those that give the strong guarantee ✅[^cpr-exc] |
| Strong | If the function throws, the state of the program is rolled back to the state just before the call, for example `std::vector::push_back` ✅[^cpr-exc] |
| Basic | If the function throws, the program is in a valid state: no resources are leaked and all objects' invariants are intact ✅[^cpr-exc] |
| No guarantee | If the function throws, the program may not be in a valid state: resource leaks, memory corruption or other invariant-destroying errors may have occurred ✅[^cpr-exc] |

## 3. How it works

### 3.1 Throw and stack unwinding
1. As control moves up the call stack, destructors run for all automatic objects constructed but not yet destroyed since the matching `try` block was entered, in reverse order of completion of their constructors ✅[^cpr-throw].
2. If a function called directly by the unwinding mechanism exits with an exception (a destructor of an automatic object whose scope is exited, or the copy constructor that initializes a catch-by-value argument), `std::terminate` is called ✅[^cpr-throw].

### 3.2 `noexcept` at run time
- A non-throwing function may call potentially-throwing functions; whenever an exception is thrown and the search for a handler reaches the outermost block of a non-throwing function, `std::terminate` is called ✅[^cpr-noex].
- Unlike the pre-C++17 `throw()`, `noexcept` does not call `std::unexpected`, may or may not unwind the stack, and calls `std::terminate`; as of C++17, `throw()` is an exact equivalent of `noexcept(true)` ✅[^cpr-noex].
- A destructor, user-defined or compiler-generated, is implicitly `noexcept`, whatever its body, if all members of its class have `noexcept` destructors; marking it `noexcept` explicitly guards against it becoming `noexcept(false)` when a member is added or changed (C.37) ✅[^cg].

### 3.3 `assert` and contract assertions at run time
- If `NDEBUG` is defined where `<cassert>` or `<assert.h>` is included, `assert` does nothing; otherwise a failed `assert` writes a diagnostic to the standard error stream and calls `std::abort()` ✅[^cpr-assert].
- For contract assertions, it is implementation-defined which evaluation semantic is used for a given evaluation, and the semantic can differ between evaluations of the same assertion; under the "ignore" semantic an evaluation has no effect ✅[^cpr-contracts].
- On a violation, "quick-enforce" makes the program contract-terminated, while "enforce" and "observe" invoke the contract-violation handler; a contract-terminated program ends by `std::terminate`, `std::abort`, or termination of execution, which one being implementation-defined ✅[^cpr-contracts].

### 3.4 LLVM's checked `Error`
Every `Error`, success or failure, must be either checked or moved from before it is destroyed; discarding an unchecked `Error` aborts the program where its destructor runs, so a call whose result is never tested aborts even if it returned success ✅[^llvmpm].

### 3.5 What exceptions cost, as the sources state it
No measurement was run for this doc; these are the sources' own statements, each with its condition.
- Run time: the Core Guidelines give as a reason for E.3 that C++ implementations tend to be optimized based on the assumption that exceptions are rare ✅[^cg].
- Binary size, GCC: on recent hardware with GNU system software of the same age, the combined code and data size overhead of enabling exception handling is around 7%, and `-Os -fexceptions` may save up to twice that while keeping error checking ✅[^libstdcxx].
- Binary size, Google: turning on exceptions adds data to each binary produced, increasing compile time (probably slightly) and possibly increasing address space pressure ✅[^gsg].
- Binary size, measured: P1640R0 measures a one-time size cost for exceptions of 6KB on MSVC x86 and 382KB on Clang x64, in programs that have no `throw` statements ✅[^p1640]; its benchmarks are very small programs, and on larger programs deduplication optimizations could substantially change the application-level costs ✅[^p1640].

### 3.6 Building without exceptions (GCC)
`-fno-exceptions` breaks exceptions trying to pass through code compiled with it, whether or not that code has any `try` or `catch`; code that might throw should not use the flag ✅[^libstdcxx].

## 4. Worked examples

### 4.1 A value or an error, LLVM style
The Programmer's Manual's idiom: `openFormattedFile(Path)` returns `Expected<FormattedFile>`; inside it, `if (auto Err = checkFormat(Path)) return std::move(Err);` returns the error, otherwise it returns `FormattedFile(Path)`. The caller writes `if (auto FileOrErr = openFormattedFile(Path))` and on success takes the value with `*FileOrErr`; on failure it extracts the `Error` with `takeError()`. `Expected<T>` converts to `bool` with the opposite convention to `Error`: true for success, false for error ✅[^llvmpm].

### 4.2 No spare return value
The isocpp FAQ's case: `int x = my_negate(INT_MIN);` has no possible value to return, because every `int` is the correct answer for some input and there is no correct answer for the most negative number in two's-complement representation; the function would need to return a pair of values, which the caller must remember to test ✅[^faq].

### 4.3 A failed assertion
cppreference's `assert` example ends with `assertm(2 + 2 == 5, "Failed");` and shows as possible output the line ``main.cpp:23: int main(): Assertion `((void)"Failed", 2 + 2 == 5)' failed.`` followed by `Aborted`; the line after the failed assertion does not print ✅[^cpr-assert].

## 5. Reference & invariants

### 5.1 C++ Core Guidelines
The title column keeps each rule's wording as written; the reason is the guide's "Reason" section.

| Rule | Title (as written) | Stated reason, and enforcement as written |
|---|---|---|
| I.10 | Use exceptions to signal a failure to perform a required task | It should not be possible to ignore an error, because that could leave the system or a computation in an undefined (or unexpected) state. Enforcement: not enforceable ("a philosophical guideline"); look for `errno` ✅[^cg] |
| E.2 | Throw an exception to signal that a function can't perform its assigned task | To make error handling systematic, robust, and non-repetitive ✅[^cg] |
| E.3 | Use exceptions for error handling only | To keep error handling separated from "ordinary code" ✅[^cg] |
| E.5 | Let a constructor establish an invariant, and throw if it cannot | Leaving an object without its invariant established is asking for trouble ✅[^cg] |
| E.6 | Use RAII to prevent leaks | Leaks are typically unacceptable, manual resource release is error-prone, and RAII is the simplest, most systematic way of preventing leaks ✅[^cg] |
| E.15 | Throw by value, catch exceptions from a hierarchy by reference | Throwing by value (not by pointer) and catching by reference prevents copying, especially slicing base subobjects. Enforcement: flag catching by value of a type that has a virtual function; flag throwing raw pointers ✅[^cg] |
| E.16 | Destructors, deallocation, swap, and exception type copy/move construction must never fail | We don't know how to write reliable programs if a destructor, a swap, a memory deallocation, or copy/move-constructing an exception object fails. Note: the standard library assumes destructors, deallocation functions and `swap` do not throw; if they do, basic standard-library invariants are broken ✅[^cg] |
| E.25 | If you can't throw exceptions, simulate RAII for resource management | Even without exceptions, RAII is usually the best and most systematic way of dealing with resources ✅[^cg] |
| E.27 | If you can't throw exceptions, use error codes systematically | Systematic use of any error-handling strategy minimizes the chance of forgetting to handle an error ✅[^cg] |
| F.6 | If your function must not throw, declare it `noexcept` | If an exception is not supposed to be thrown, the program cannot be assumed to cope with the error and should be terminated as soon as possible; `noexcept` helps optimizers and speeds up the exit after failure ✅[^cg] |
| C.36 | A destructor must not fail | In general we do not know how to write error-free code if a destructor should fail, and the standard library requires that all classes it deals with have destructors that do not exit by throwing ✅[^cg] |
| C.66 | Make move operations `noexcept` | A throwing move violates most people's reasonable assumptions, and a non-throwing move will be used more efficiently by standard-library and language facilities ✅[^cg] |

### 5.2 Google C++ Style Guide
- **Exceptions:** "We do not use C++ exceptions." The decision says that, on their face, the benefits of using exceptions outweigh the costs, especially in new projects, but that for existing code their introduction has implications on all dependent code, and because most existing C++ code at Google is not prepared to deal with exceptions, it is comparatively difficult to adopt new code that generates them ✅[^gsg].
- **noexcept, decision:** you may use `noexcept` when it is useful for performance if it accurately reflects the intended semantics of your function, that is, if an exception thrown from within the body would represent a fatal error; you can assume `noexcept` on move constructors has a meaningful performance benefit, and if you think another function would benefit significantly, discuss it with your project leads ✅[^gsg].

### 5.3 LLVM Coding Standards and Programmer's Manual
- **Do not use RTTI or Exceptions:** in an effort to reduce code and executable size, LLVM does not use exceptions or RTTI (for example `dynamic_cast<>`) ✅[^llvmcs].
- **Assert Liberally:** use the `assert` macro to its fullest and check all of your preconditions and assumptions, and put some kind of error message in the assertion statement ✅[^llvmcs].
- **`llvm_unreachable`:** with assertions enabled it prints its message and exits if ever reached; with assertions disabled (release builds) it becomes a hint to compilers to skip generating code for the branch, falling back to the "abort" implementation if the compiler does not support that. Use it where reaching a code path is unconditionally a bug not originating from user input; `assert` should always include a testable predicate (as opposed to `assert(false)`) ✅[^llvmcs].
- **User input:** if the error condition can be triggered by user input, the recoverable-error mechanism of the Programmer's Manual should be used instead; in cases where this is not practical, `report_fatal_error` may be used ✅[^llvmcs].

### 5.4 Enforcement tools
- **clang-tidy `bugprone-exception-escape`** finds functions that may throw, directly or indirectly, but should not: destructors, move constructors, move assignment operators, `main()`, `swap()`, `iter_swap()`, `iter_move()`, functions marked `throw()` or `noexcept`, and other functions given as an option. Its reason: a throwing destructor may result in undefined behaviour, resource leaks or unexpected termination of the program ✅[^tidyesc].
- **clang-tidy `performance-noexcept-move-constructor`** flags user-defined move constructors and assignment operators not marked `noexcept`, or marked `noexcept(expr)` where `expr` evaluates to false but is not a `false` literal itself, because move constructors of types used with STL containers should be `noexcept`, or the STL may choose copy constructors instead ✅[^tidymove].

## 6. Trade-offs, pitfalls & misconceptions

### Where the guides disagree, and why
The three guides answer "should a function throw?" differently, and the reasons they give (rows in § 5) are of different kinds: the Core Guidelines give a design reason (an error must not be ignorable, I.10, E.2); the Google guide a practical one about its existing code base; LLVM a size reason. The same split shows on constructor failure (E.5 throws; for the Google guide's view see misconception 2) and on invalid input: I.10 treats a failure to achieve a function's advertised purpose as an error to throw, while LLVM routes errors triggerable by user input to its recoverable-error mechanism (§ 5.3).

### Misconception 1: "Exceptions are always slow"
- **Wrong because:** the isocpp FAQ says that, as a rule of thumb, exception handling is extremely cheap when you don't throw, costs nothing on some implementations, and incurs all its cost when an exception is thrown; it puts the overhead at "a few percent (say, 3%)", compared to no error handling ✅[^faq]. The Core Guidelines (NR.3) add that a comparison must handle the same set of errors equivalently: do not compare a program that immediately terminates on seeing an error to one that carefully cleans up resources before logging an error ✅[^cg].
- **Harm of acting on it:** E.25 says a lot of fear of exceptions is misguided: used for exceptional circumstances, in code not littered with pointers and complicated control structures, exception handling is almost always affordable in time and space and almost always leads to better code, assuming a good implementation, which is not available on all systems ✅[^cg].
- **Where it holds:** binary size is a cost even with no throw (§ 3.5). The FAQ's "costs nothing" (Rank 3) is about run time; the libstdc++ manual (Rank 1) and P1640R0 (Rank 2) measure size, so their figures govern any claim about size.
- **Instead:** measure before making claims about efficiency, as the note on E.2 asks.

### Misconception 2: "Google bans exceptions because exceptions are bad"
- **Wrong because:** the guide's decision says that on their face the benefits of exceptions outweigh the costs, especially in new projects; the obstacle is existing code not prepared for them (§ 5.2). Its advice against exceptions "is not predicated on philosophical or moral grounds, but practical ones", and things "would probably be different if we had to do it all over again from scratch" ✅[^gsg].
- **Harm of acting on it:** copying the ban into a new project takes on the costs the guide itself lists, without its reason. Among them: exceptions are the only way for a constructor to fail, and the substitutes, a factory function or an `Init()` method, require heap allocation or a new "invalid" state ✅[^gsg].
- **Instead:** choose a strategy for your own code base, early: E.1's reason is that a consistent and complete strategy for handling errors and resource leaks is hard to retrofit into a system ✅[^cg].

### Misconception 3: "`noexcept` is only an optimization hint"
- **Wrong because:** if an exception escapes from a function marked `noexcept`, the program crashes via `std::terminate` ✅[^gsg]. (The Google text does not say whether the stack is unwound first; cppreference says it may or may not be, § 3.2.) `noexcept` is also a promise: it is hard, if not impossible, to undo, because it eliminates a guarantee that callers may be relying on, in ways that are hard to detect ✅[^gsg].
- **Harm of acting on it:** in one project (rippled pull request 8584, Rank 6), move constructors not marked `noexcept` made `std::vector` deep-copy each existing element every time it grew; with the fix, one benchmark ("Deserialize AccountRoot SLE") went from about 2968 ns on `develop` to about 2425 ns with the pull request, about −17% ✅[^rippled].
- **Instead:** declare `noexcept` where a function must not throw (F.6) and on move operations (C.66), and let `performance-noexcept-move-constructor` flag the missing ones (§ 5.4).

### Misconception 4: "Error codes are safer than exceptions"
- **Wrong because:** with a returned error indicator, the caller has to remember to test it; to encourage doing so, E.25 says to consider adding `[[nodiscard]]` ✅[^cg].
- **Harm of acting on it:** the isocpp FAQ's example: if an `ofstream` constructor reports failure by setting a "bad" state, your output simply disappears if you forget to check that the open operation succeeded ✅[^faq].
- **Instead:** where exceptions are allowed, throw (I.10); where they are not, use error codes systematically (E.27) and consider `[[nodiscard]]`.

### Misconception 5: "Destructors may throw"
- **Wrong because:** you must never throw an exception from a destructor that is being called during the stack unwinding of another exception; since either choice of exception loses information, the language calls `terminate()`, which kills the process ✅[^faq].
- **Harm of acting on it:** besides that termination, E.16 notes that the standard library assumes destructors do not throw, and basic library invariants break if they do (§ 5.1). The clang-tidy check describes the outcome as undefined behaviour, resource leaks or unexpected termination, without the unwinding condition (§ 5.4).
- **Instead:** if at all possible, consider failure to close or clean up a fundamental design error and terminate, and declare the destructor `noexcept` so it either completes normally or terminates the program (C.36) ✅[^cg].

### Misconception 6: "Rethrowing with `throw e;` is the same as `throw;`"
- **Wrong because:** `throw e;` throws an object with the same type as the *static* type of `e`; when `e` refers to a derived exception through a base type, an outer `catch (MyExceptionDerived&)` is skipped and the `catch (...)` clause is entered instead ✅[^faq]. Use `throw;` (E.15).
- **Condition on "always catch by reference":** E.15 notes that catch by value can be appropriate for a small value type such as an enum value ✅[^cg]; the FAQ's advice to catch by reference (Rank 3) holds for exception class hierarchies.

### Misconception 7: "Every function should catch the exceptions it might see"
- **Wrong because:** E.17 says that catching an exception in a function that cannot take a meaningful recovery action leads to complexity and waste; let an exception propagate until it reaches a function that can handle it, and let RAII handle cleanup on the unwinding path ✅[^cg].

### Misconception 8: "A throw is a handy way to return a value or leave a loop"
- **Wrong because:** the isocpp FAQ says not to use exceptions for control flow: doing so will be slow and will confuse most C++ programmers, and `throw` is not a good way of getting out of a loop ✅[^faq].

### Misconception 9: "A broken invariant should be reported with a throw"
- **Wrong because:** the FAQ says not to use `throw` when you discover an unexpected violation of an invariant of your component, but `assert` or another mechanism that terminates the program; throwing an exception will not cure memory corruption and may lead to further corruption of important user data ✅[^faq]. This matches LLVM's handling of programmatic errors (§ 1).

### Misconception 10: "`noexcept` on a function that can throw is always a bug"
- **When it holds and when not:** a protobuf issue reporter (Rank 6) found generated move operations marked `noexcept` that may still throw (through `CopyFrom`, for example on low memory) and called this bad, because it would cause an immediate program termination ✅[^protobuf]. A protobuf contributor answered that in Google's code base throwing an exception equals program termination, so the `noexcept` has no negative consequences there ✅[^protobuf]. F.6 (Rank 1) governs: if you know your application code cannot respond to an allocation failure, it could be appropriate to add `noexcept` even on functions that allocate ✅[^cg]. The reporter's concern holds for code that must keep running after an exception.

### Conflict: a destructor that throws "only when no other exception is in flight"
The isocpp FAQ (Rank 3) describes a weaker, "clever" rule, never throwing from a destructor while processing another exception, but says the whole solution is harder to write and that the easy way is to never throw from a destructor ✅[^faq]. The Core Guidelines (Rank 1, C.36 and C.37) govern: a destructor must not fail at all.

### ⚖️ open conflict: are error codes a significant burden?
- The Google guide (Rank 1): "We don't believe that the available alternatives to exceptions, such as error codes and assertions, introduce a significant burden." ✅[^gsg]
- The Core Guidelines (Rank 1, E.27): the larger the program becomes, the harder it is to apply an error-indicator-based error-handling strategy systematically; they prefer exception-based error handling ✅[^cg]
- No Rank 1 source settles this; the Google statement is made about Google's existing code.

### Name clash: two different `std::unexpected`
The C++23 `std::unexpected` is the class template for a value represented as an unexpected value, used with `std::expected` ✅[^cpr-exp]. The older `std::unexpected` was a function called when a dynamic exception specification was violated, deprecated in C++11 and removed in C++17 ✅[^cpr-diag].

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (eds.), living. Rank 1. Backs: rules I.10, E.1–E.27, F.6, C.36, C.37, C.66, NR.3, their reasons and enforcement notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: the "Exceptions" and "noexcept" sections, their pros, cons and decisions. [^gsg]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: "Do not use RTTI or Exceptions", "Assert Liberally", `llvm_unreachable`, `report_fatal_error`. [^llvmcs]
- [LLVM Programmer's Manual](https://llvm.org/docs/ProgrammersManual.html) — LLVM Project, living. Rank 1. Backs: programmatic versus recoverable errors, `Error`, `Expected<T>`, checked-ness. [^llvmpm]
- [clang-tidy - bugprone-exception-escape](https://clang.llvm.org/extra/clang-tidy/checks/bugprone/exception-escape.html) — LLVM Project, living. Rank 1. Backs: which functions the check covers and why. [^tidyesc]
- [clang-tidy - performance-noexcept-move-constructor](https://clang.llvm.org/extra/clang-tidy/checks/performance/noexcept-move-constructor.html) — LLVM Project, living. Rank 1. Backs: what the check flags and why. [^tidymove]
- [Exceptions (libstdc++ manual)](https://gcc.gnu.org/onlinedocs/libstdc++/manual/using_exceptions.html) — GNU Project, living. Rank 1. Backs: `-fno-exceptions`, size overhead. [^libstdcxx]
- [P1640R0: Error size benchmarking](https://www.open-std.org/jtc1/sc22/wg21/docs/papers/2019/p1640r0.html) — Ben Craig, ISO/IEC JTC1/SC22/WG21, 2019. Rank 2. Backs: measured size cost of exceptions. [^p1640]
- [Exceptions and Error Handling (C++ FAQ)](https://isocpp.org/wiki/faq/exceptions) — Standard C++ Foundation, living. Rank 3. Backs: cost statement, `my_negate` and `ofstream` examples, destructors during unwinding, rethrow, control flow, invariants. [^faq]
- [Exceptions](https://en.cppreference.com/w/cpp/language/exceptions) — cppreference.com, living. Rank 3. Backs: exception handling, the four exception-safety levels. [^cpr-exc]
- [noexcept specifier](https://en.cppreference.com/w/cpp/language/noexcept_spec) — cppreference.com, living. Rank 3. Backs: non-throwing functions and `std::terminate`, unwinding. [^cpr-noex]
- [std::expected](https://en.cppreference.com/w/cpp/utility/expected) — cppreference.com, living. Rank 3. Backs: `std::expected`, `std::unexpected`, `std::optional`. [^cpr-exp]
- [Contract assertions](https://en.cppreference.com/w/cpp/language/contracts) — cppreference.com, living. Rank 3. Backs: C++26 contract assertions and evaluation semantics. [^cpr-contracts]
- [Diagnostics library](https://en.cppreference.com/w/cpp/error) — cppreference.com, living. Rank 3. Backs: `error_code`, `error_condition`, `system_error`, the old `std::unexpected`. [^cpr-diag]
- [assert](https://en.cppreference.com/w/cpp/error/assert) — cppreference.com, living. Rank 3. Backs: `NDEBUG`, diagnostic and `std::abort()`, the example output. [^cpr-assert]
- [Throwing exceptions](https://en.cppreference.com/w/cpp/language/throw) — cppreference.com, living. Rank 3. Backs: stack unwinding and when `std::terminate` is called. [^cpr-throw]
- [perf: Make STVar, STObject and STArray moves noexcept (pull request 8584)](https://github.com/XRPLF/rippled/pull/8584) — rippled contributors, 2026. Rank 6. Backs: misconception 3, one project's measured effect. [^rippled]
- [Generated move constructors marked as noexcept, but may throw exceptions (issue 3630)](https://github.com/protocolbuffers/protobuf/issues/3630) — protobuf issue participants, 2017. Rank 6. Backs: misconception 10, both sides. [^protobuf]

## Related
- [Error handling (cross-language)](../../error-handling/index.md)
- [Handle errors once](../../error-handling/handle-errors-once.md)
- [Library and application errors](../../error-handling/library-vs-application-errors.md)
- [Result: expected failures as values](../../error-handling/result-type.md)
- [Rust: panic, Result and error propagation](../../rust/errors/panic-result-and-error-propagation.md) — for comparison
- [.NET exceptions](../../dotnet/errors-and-resources/exceptions.md) — for comparison
- [C++ best practices and style guides](../index.md)

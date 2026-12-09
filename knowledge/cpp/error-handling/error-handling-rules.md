---
schema: knowledge-doc/v1
type: reference
topic: cpp/error-handling
status: verified
applies-to: ["C++ Core Guidelines, page dated Jun 14, 2026", "Google C++ Style Guide as read on 2026-12-09", "LLVM Coding Standards and Programmer's Manual, LLVM 24.0.0git docs, last updated 2026-12-09", "clang-tidy check list, Extra Clang Tools 24.0.0git", "cppreference pages as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, error-handling, exceptions, noexcept, raii, core-guidelines, google-style, llvm, expected, assertions, clang-tidy]
ranked-sources: true
---

# C++ error-handling rules: Core Guidelines, Google and LLVM

## Summary
**TL;DR:** Three published guides give three different rule sets for reporting failure. The C++ Core Guidelines' primary guideline is "use exceptions and RAII" (RAII = resource acquisition is initialization) ✅[^cg]; the Google C++ Style Guide says "We do not use C++ exceptions" ✅[^google]; LLVM does not use exceptions or RTTI (run-time type information) and reports recoverable errors through its `Error` and `Expected<T>` return types ✅[^llvm-cs] ✅[^llvm-pm]. The tables below give each rule with its id, its strength as the guide words it, the guide's own reason and the check the guide proposes.
**Use this when:** you need the exact rule, its id and how binding it is before citing it in a review, a team standard or a linter configuration.
**Not this doc:** how the error-reporting models work and the exception-safety guarantees → [error-reporting-models-and-exception-safety.md](error-reporting-models-and-exception-safety.md); picking a reporting style for one function, step by step → [choose-how-a-function-reports-failure.md](choose-how-a-function-reports-failure.md).

## Scope
- **Covered:** every rule of the Core Guidelines' "E: Error handling" section present on the saved page (E.1–E.8, E.12–E.19, E.25–E.28, E.30, E.31; the page has no E.9–E.11 and no E.20–E.24), plus I.10, F.6, C.36, C.37, C.44 and C.66; the Google guide's "Exceptions" and "noexcept" sections; LLVM's "Do not use RTTI or Exceptions" and "Assert Liberally" sections and the "Error handling" section of its Programmer's Manual; the clang-tidy checks on this topic, by name.
- **Strength:** each rule keeps the guide's own wording ("must", "never", "prefer", "consider", "avoid", "may", "should"). A Core Guidelines title is an imperative; the Strength column quotes its key verb.
- **Enforcement column:** what the guide's own "Enforcement" paragraph proposes. It is a proposal for tool writers, not a named tool. "None stated" means the rule has no Enforcement paragraph.
- **Each guide speaks for its own project.** The Google and LLVM rules are those projects' rules, with their stated reasons; neither is presented as a general answer.
- **Abbreviations:** RAII = resource acquisition is initialization; RTTI = run-time type information; GSL = Guidelines Support Library (the helper library the Core Guidelines refer to, for example `gsl::finally`).
- **No code was run for this doc.** Every row was read from a saved page on 2026-12-09.

## Catalog

### C++ Core Guidelines: section E (error handling)

| Id | Rule | Strength | Stated reason | Enforcement the guide proposes |
|---|---|---|---|---|
| E.1 | Develop an error-handling strategy early in a design | imperative | A consistent and complete strategy for errors and resource leaks is hard to retrofit | None stated ✅[^cg] |
| E.2 | Throw an exception to signal that a function can't perform its assigned task | imperative; hard-real-time systems "can use exceptions only if" a tool predicts the maximum time to recover from a throw | Makes error handling systematic, robust and non-repetitive | None stated ✅[^cg] |
| E.3 | Use exceptions for error handling only | "only" | Keeps error handling apart from ordinary code; implementations tend to be optimized on the assumption that exceptions are rare | "Would need to be heuristic": look for exception values leaked out of `catch` clauses ✅[^cg] |
| E.4 | Design your error-handling strategy around invariants | imperative | An object must be in a valid state to be used, and to recover from an error every object not destroyed must be in a valid state | "???" (none) ✅[^cg] |
| E.5 | Let a constructor establish an invariant, and throw if it cannot | imperative | An object left without its invariant "is asking for trouble"; not all member functions can be called | Flag classes with private state without a constructor ✅[^cg] |
| E.6 | Use RAII to prevent leaks | imperative; a note adds "Prefer to use exceptions" over simulated RAII | Leaks are typically unacceptable, manual release is error-prone, RAII is the simplest and most systematic prevention | "???" (none) ✅[^cg] |
| E.7, E.8 | State your preconditions; state your postconditions | imperative | To avoid interface errors | None stated ✅[^cg] |
| E.12 | Use `noexcept` when exiting a function because of a `throw` is impossible or unacceptable | imperative | Makes error handling systematic, robust and efficient | None stated ✅[^cg] |
| E.13 | Never throw while being the direct owner of an object | "never" | "That would be a leak." | None stated ✅[^cg] |
| E.14 | Use purpose-designed user-defined types as exceptions (not built-in types) | imperative | A user-defined type carries more information to the handler and is unlikely to clash with other people's exceptions | Catch `throw` of built-in types and of `std::exception` ✅[^cg] |
| E.15 | Throw by value, catch exceptions from a hierarchy by reference | imperative; catch by value "can be appropriate" for a small value type such as an enum value | Prevents copying, especially slicing of base subobjects | Flag catching by value of a type that has a virtual function; flag throwing raw pointers ✅[^cg] |
| E.16 | Destructors, deallocation, `swap`, and exception type copy/move construction must never fail | "must never" | Nobody knows how to write reliable programs if one of these exits by an exception or does not perform its required action | Catch destructors, deallocation operations and swaps that throw, and those that are not `noexcept` ✅[^cg] |
| E.17 | Don't try to catch every exception in every function | "don't" | Catching where no meaningful recovery is possible leads to complexity and waste; let the exception propagate and let RAII do the cleanup | Flag nested try-blocks; flag source files with a too high ratio of try-blocks to functions (the guide notes "too high" is undefined) ✅[^cg] |
| E.18 | Minimize the use of explicit `try`/`catch` | "minimize" | `try`/`catch` is verbose, non-trivial uses are error-prone, and it can be a sign of unsystematic or low-level resource management or error handling | "??? hard, needs a heuristic" ✅[^cg] |
| E.19 | Use a `final_action` object to express cleanup if no suitable resource handle is available | conditional ("if no suitable resource handle"); a note says "Consider `finally` a last resort" | `finally` from the GSL is less verbose and harder to get wrong than `try`/`catch` | Heuristic: detect `goto exit;` ✅[^cg] |
| E.25 | If you can't throw exceptions, simulate RAII for resource management | conditional | Even without exceptions, RAII is usually the best and most systematic way of dealing with resources | Possible only for specific versions, for example a systematic test of `valid()` after constructing a resource handle ✅[^cg] |
| E.26 | If you can't throw exceptions, consider failing fast | "consider" | If you cannot recover well, at least get out before too much consequential damage is done | "Awkward" ✅[^cg] |
| E.27 | If you can't throw exceptions, use error codes systematically | conditional | Systematic use of any strategy minimizes the chance of forgetting to handle an error | "Awkward." ✅[^cg] |
| E.28 | Avoid error handling based on global state (e.g. `errno`) | "avoid"; a note says C-style handling rests on `errno`, so avoiding it completely is "essentially impossible" | Global state is hard to manage and easy to forget to check | "Awkward." ✅[^cg] |
| E.30 | Don't use exception specifications | "don't"; a note adds: if no exception can be thrown, use `noexcept` | They make error handling brittle, impose a run-time cost and have been removed from the C++ standard | Flag every exception specification ✅[^cg] |
| E.31 | Properly order your `catch`-clauses | imperative | Clauses are evaluated in the order they appear and one clause can hide another | Flag all "hiding handlers" ✅[^cg] |

### C++ Core Guidelines: related rules outside section E

| Id | Rule | Strength | Stated reason | Enforcement the guide proposes |
|---|---|---|---|---|
| I.10 | Use exceptions to signal a failure to perform a required task | imperative; calling traditional interfaces that report through error codes such as `errno` "does not violate the rule"; where exceptions cannot be used, "consider" returning a pair of values | It should not be possible to ignore an error, because that could leave the system or a computation in an undefined or unexpected state | "(Not enforceable)"; look for `errno` ✅[^cg] |
| F.6 | If your function must not throw, declare it `noexcept` | conditional imperative; a note warns "don't just sprinkle `noexcept` all over the place" and says it is most useful for frequently used, low-level functions | If an exception is not supposed to be thrown, the program cannot be assumed to cope and should be terminated as soon as possible; `noexcept` also helps optimizers by reducing the number of alternative execution paths and speeds up the exit after failure | "(hard)" Flag low-level functions that are not `noexcept` yet cannot throw; flag throwing swap, move, destructors and default constructors ✅[^cg] |
| C.36 | A destructor must not fail | "must not" | In general nobody knows how to write error-free code if a destructor should fail; the standard library requires destructors that do not exit by throwing | "(Simple)" A destructor should be declared `noexcept` if it could throw ✅[^cg] |
| C.37 | Make destructors `noexcept` | imperative; "if in doubt, declare a destructor `noexcept`" | A destructor must not fail; one that tries to exit with an exception is a bad design error and the program had better terminate | "(Simple)" A destructor should be declared `noexcept` if it could throw ✅[^cg] |
| C.44 | Prefer default constructors to be simple and non-throwing | "prefer" | Setting a value to "the default" without operations that might fail simplifies error handling and reasoning about move operations | Flag throwing default constructors ✅[^cg] |
| C.66 | Make move operations `noexcept` | imperative | A throwing move violates most people's reasonable assumptions; a non-throwing move is used more efficiently by standard-library and language facilities | "(Simple)" A move operation should be marked `noexcept` ✅[^cg] |

### Google C++ Style Guide

| Section | Rule | Strength | Stated reason |
|---|---|---|---|
| Exceptions | "We do not use C++ exceptions." | flat statement of practice; the guide calls it a "prohibition" and "advice against using exceptions" | Most of the project's existing C++ code is not prepared to deal with exceptions, so adopting code that generates them is comparatively difficult, and converting would be slow and error-prone ✅[^google] |
| Exceptions | The prohibition also covers exception-handling related features such as `std::exception_ptr` and `std::nested_exception` | "also applies" | Same decision ✅[^google] |
| Exceptions | Windows code is an exception to the rule | stated exception | Not given in this section ✅[^google] |
| noexcept | Specify `noexcept` when it is useful and correct | "may use" it when useful for performance and when it accurately reflects the intended semantics: an exception thrown from the body would be a fatal error | Con the guide lists: `noexcept` is hard, if not impossible, to undo because it removes a guarantee callers may rely on ✅[^google] |
| noexcept | `noexcept` on move constructors can be assumed to have a meaningful performance benefit; for a significant benefit claimed on some other function, discuss it with the project leads | "can assume"; "please discuss" | Performance: for example `std::vector<T>::resize()` moves rather than copies when `T`'s move constructor is `noexcept` ✅[^google] |
| noexcept | Prefer unconditional `noexcept` if exceptions are completely disabled; otherwise use conditional `noexcept` specifiers with simple conditions | "prefer" | Prioritize interface simplicity over supporting every possible throwing scenario ✅[^google] |

### LLVM Coding Standards and Programmer's Manual

| Source section | Rule | Strength | Stated reason |
|---|---|---|---|
| Coding Standards, "Do not use RTTI or Exceptions" | LLVM does not use exceptions or RTTI (for example `dynamic_cast<>`) | "Do not use" (heading) | "In an effort to reduce code and executable size" ✅[^llvm-cs] |
| same | LLVM uses its own hand-rolled, opt-in form of RTTI: the templates `isa<>`, `cast<>` and `dyn_cast<>` | statement of practice | Not given ✅[^llvm-cs] |
| Coding Standards, "Assert Liberally" | Use the `assert` macro to its fullest: check all of your preconditions and assumptions | imperative | A bug may be caught early by an assertion, which reduces debugging time dramatically ✅[^llvm-cs] |
| same | Put some kind of error message in the assertion statement | "make sure" | It is printed when the assertion trips and helps whoever debugs it ✅[^llvm-cs] |
| same | Use `llvm_unreachable` to mark a point in code that should never be reached; an `assert` "should always" include a testable predicate, not `assert(false)` | imperative; "should always" | With `assert(0 && ...)` some compilers might not understand the assertion, or warn about a missing return where assertions are compiled out ✅[^llvm-cs] |
| same | If user input can trigger the error condition, the recoverable error mechanism "should be used instead"; where that is not practical, `report_fatal_error` "may be used" | "should"; "may" | `llvm_unreachable` is for a code path whose reaching is unconditionally a bug, not one originating from user input ✅[^llvm-cs] |
| Programmer's Manual, "Programmatic Errors" | Violations of program invariants or API contracts are bugs: document the invariants and abort quickly at the point of failure, using assertions and `llvm_unreachable` | stated aim | These errors represent bugs within the program itself ✅[^llvm-pm] |
| Programmer's Manual, "Recoverable Errors" | Errors in the program's environment (a missing file, a dropped connection, malformed input) "should be" detected and communicated to a level of the program that can handle them, using the `Error` scheme: errors as function return values wrapping user-defined error types | "should" | Handling may be as simple as reporting to the user, or may involve recovery ✅[^llvm-pm] |
| same | Every `Error` instance, success or failure, "must be" either checked or moved from before it is destructed; discarding an unchecked one aborts the program where its destructor runs | "must" | The abort makes violations easy to identify and fix ✅[^llvm-pm] |
| same | A function that can fail but needs to return a value can use `Expected<T>`: it holds a `T` or an `Error`, converts to `true` for success (the opposite of `Error`), and gives the error through `takeError()` | "can be used" | Not given ✅[^llvm-pm] |
| same | `handleAllErrors` "should generally be avoided"; where possible use `handleErrors` and propagate unknown errors up the stack | "should generally be avoided" | A new error type elsewhere can make a formerly exhaustive handler list non-exhaustive, risking unexpected termination ✅[^llvm-pm] |
| same | Calling `reportFatalUsageError` for a non-programmatic error where the `Error` model is not workable "is discouraged" | "discouraged" | The `Error` scheme is the ideal throughout LLVM; some places have not been practical to convert ✅[^llvm-pm] |
| same | Use of the `cantFail` functions "should be rare" in library code | "should be rare" | `cantFail` only asserts success; clients must be certain the wrapped call cannot fail with the given arguments ✅[^llvm-pm] |

### Standard facilities, as these guides describe them

| Facility | What a guide states about it | Stated by |
|---|---|---|
| `noexcept` specifier | If an exception escapes from a function marked `noexcept`, the program crashes via `std::terminate` | Google guide ✅[^google] |
| `noexcept` operator | Performs a compile-time check that returns true if an expression is declared to not throw any exceptions | Google guide ✅[^google] |
| `noexcept` on a function that can throw | Allowed: in the guide's `collect()` example, running out of memory crashes the program, which "might be just the right thing to do" unless the program is crafted to survive memory exhaustion | Core Guidelines F.6 ✅[^cg] |
| Implicit `noexcept` on destructors | A destructor is implicitly `noexcept` if all members of its class have `noexcept` destructors; one member with a throwing destructor makes it implicitly `noexcept(false)` | Core Guidelines C.37 ✅[^cg] |
| Exception specifications (`throw(X, Y)`) | Removed from the C++ standard; in the guide's example, throwing an exception outside the list invokes the unexpected handler, which by default terminates | Core Guidelines E.30 ✅[^cg] |
| Rethrow | To rethrow a caught exception use `throw;` not `throw e;`, which would throw a new copy of `e` sliced to its static type | Core Guidelines E.15 ✅[^cg] |
| Exceptions and constructors | "Exceptions are the only way for a constructor to fail"; a factory function or an `Init()` method can simulate it, at the price of heap allocation or a new "invalid" state | Google guide (listed as a pro of exceptions) ✅[^google] |
| `optional<T>`, `expected<T, error_code>` | "Another option" for returning several values, rather than `pair` or `tuple`; used appropriately they convey more about what the members mean | Core Guidelines F.21 (note) ✅[^cg] |

### clang-tidy checks on this topic, by name

The check list page gives check names and aliases only; it states no rule ids and no descriptions. The last column is a pointer into the tables above made from the check's name, not a statement of the page.

| Check on the list | Alias of (per the list's "Check aliases" table) | Rows above with the same subject, by name |
|---|---|---|
| `cppcoreguidelines-noexcept-destructor` | `performance-noexcept-destructor` ✅[^tidy-list] | C.37 |
| `cppcoreguidelines-noexcept-move-operations` | `performance-noexcept-move-constructor` ✅[^tidy-list] | C.66 |
| `cppcoreguidelines-noexcept-swap` | `performance-noexcept-swap` ✅[^tidy-list] | E.16 |
| `cert-err09-cpp`, `cert-err61-cpp` | `misc-throw-by-value-catch-by-reference` ✅[^tidy-list] | E.15 |
| `cert-err60-cpp` | `bugprone-exception-copy-constructor-throws` ✅[^tidy-list] | E.16 |
| `cert-err58-cpp` | `bugprone-throwing-static-initialization` ✅[^tidy-list] | none |
| `bugprone-exception-escape`, `modernize-use-noexcept`, `cppcoreguidelines-avoid-goto` | not aliases: listed as checks of their own ✅[^tidy-list] | E.16 and F.6; E.30; E.19 |

## Lookup notes
- **Exceptions: three positions, three reasons.** The Core Guidelines call exceptions "the only complete and systematic way of handling non-local errors in C++" and add "We don't consider 'performance' a valid reason not to use exceptions" ✅[^cg]. The Google guide bans them because its existing code is not exception-tolerant, says its advice is "not predicated on philosophical or moral grounds, but practical ones", and concedes that on their face the benefits outweigh the costs, "especially in new projects" ✅[^google]. LLVM's stated reason is code and executable size ✅[^llvm-cs]. The sources pick no common winner; each rule holds for its own code base.
- **The Core Guidelines accept that some code cannot throw.** They name hard-real-time systems without timing tools and code with ill-defined ownership as cases, and E.25–E.27 are written for them (simulate RAII, fail fast, use error codes systematically), and E.28 adds a general rule to avoid global error state such as `errno` ✅[^cg]. So a no-exceptions project still has Core Guidelines rules to follow.
- **How much `noexcept`.** Core Guidelines F.6 says most functions in most programs can throw, so `noexcept` should not be added without considering whether the possible exceptions can be handled ✅[^cg]. The Google guide allows it when it is useful for performance and accurately reflects the function's intended semantics, and asks you to discuss it with your project leads if you think `noexcept` on a function other than a move constructor has a significant performance benefit ✅[^google]. Both agree on move operations (C.66; Google's move-constructor assumption).
- **C.37 has a counter-note.** The same rule that says "if in doubt, declare a destructor `noexcept`" also answers "Why not then declare all destructors noexcept?" with: that would in many cases be "distracting clutter" ✅[^cg]. Its Enforcement asks for `noexcept` only on a destructor that could throw.
- **An ignored error.** The Core Guidelines say "Signaling errors in a way that cannot be ignored requires exceptions" and suggest `[[nodiscard]]` to encourage checking a returned error indicator ✅[^cg]. LLVM's `Error` takes a different route without exceptions: an unchecked `Error` aborts the program at run time when it is destructed, even if it held a success value ✅[^llvm-pm].
- **What changes in release builds.** With assertions disabled, `llvm_unreachable` becomes a hint to the compiler to skip generating code for that branch, or falls back to the "abort" implementation if the compiler does not support the hint ✅[^llvm-cs], and the behaviour of `cantFail` on a failure value is undefined ✅[^llvm-pm]. `reportFatalInternalError` can be used to report an invariant violation even in builds without assertions ✅[^llvm-pm].
- **"???" and "Awkward" in the Enforcement column are the guide's own words**: the Core Guidelines have no check to propose for E.4, E.6, E.18, E.26, E.27 and E.28 ✅[^cg].
- **`std::expected` beyond the one-line mention.** The saved guides say nothing more about it than the F.21 note. cppreference (Rank 3) describes `std::expected` as a class template, marked "(since C++23)" and defined in header `<expected>`, that represents either an expected value of type `T` or an unexpected value of type `E`, and is never valueless ✅[^cppref-expected].
- **`noexcept` and stack unwinding.** cppreference (Rank 3) adds that when the search for a handler reaches the outermost block of a non-throwing function, `std::terminate` is called, and that `noexcept` "may or may not unwind the stack" ✅[^cppref-noexcept]. The Google guide's own wording is only "crashes via `std::terminate`".

## Takeaways
- Cite a rule with its id and its own strength: E.16 and C.36 say "must", E.13 says "never", C.44 says "prefer", E.26 says "consider"; the Google `noexcept` rule says "may". [rule-candidate]
- Decide the error-handling strategy per code base first (E.1); the exception rules (E.2–E.19) and the no-exception rules (E.25–E.28) are two branches of the same guide.
- Whatever the strategy, E.16 (destructors, deallocation, `swap` and exception copy/move "must never fail"), C.36, C.37 and C.66 carry no condition, so they apply with or without exceptions ✅[^cg]. The Google guide says "we believe move constructors should not throw except due to allocation failure" ✅[^google]. [rule-candidate]
- Treat a guide's ban on exceptions as that project's decision with its stated reason (existing code for one, binary size for the other), not as a general verdict on exceptions.

## Verification status
- Verified: 82 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), living (page dated Jun 14, 2026). Rank 1. Backs: Summary; Catalog, both Core Guidelines tables and the standard-facilities table; Lookup notes. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: Summary; Catalog, Google table and standard-facilities table; Lookup notes. [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living (24.0.0git docs). Rank 1. Backs: Summary; Catalog, LLVM table; Lookup notes. [^llvm-cs]
- [LLVM Programmer's Manual](https://llvm.org/docs/ProgrammersManual.html) — LLVM Project, living (24.0.0git docs). Rank 1. Backs: Summary; Catalog, LLVM table; Lookup notes. [^llvm-pm]
- [Clang-Tidy Checks](https://clang.llvm.org/extra/clang-tidy/checks/list.html) — LLVM Project, Extra Clang Tools, living (24.0.0git docs). Rank 1. Backs: Catalog, clang-tidy table. [^tidy-list]
- [std::expected](https://en.cppreference.com/w/cpp/utility/expected) — cppreference.com (community wiki), living. Rank 3. Backs: Lookup notes, `std::expected`. [^cppref-expected]
- [noexcept specifier](https://en.cppreference.com/w/cpp/language/noexcept_spec) — cppreference.com (community wiki), living. Rank 3. Backs: Lookup notes, `noexcept` and unwinding. [^cppref-noexcept]
- `research/cpp/sources-2026-12-09/cache/` — the saved page texts every row was read from.

## Related
- [Error handling subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [error-reporting-models-and-exception-safety.md](error-reporting-models-and-exception-safety.md) — the reporting models, the exception-safety guarantees and common misconceptions.
- [choose-how-a-function-reports-failure.md](choose-how-a-function-reports-failure.md) — choosing a reporting style for one function.
- [Style guides](../style-guides/index.md) — how the three guides relate and when each applies.
- [Resource management](../resource-management/index.md) — RAII and ownership, which E.6, E.13 and E.19 depend on.
- [Functions and classes](../functions-and-classes/index.md) — constructors, destructors and move operations (C.36, C.37, C.44, C.66).
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — assertions, hardening and what an unchecked precondition leads to.

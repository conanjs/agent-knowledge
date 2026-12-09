---
schema: knowledge-doc/v1
type: how-to
topic: cpp/error-handling
status: verified
applies-to: ["C++ Core Guidelines, page dated Jun 14, 2026", "Google C++ Style Guide, LLVM Coding Standards, LLVM Programmer's Manual, isocpp.org exceptions FAQ and clang-tidy check pages as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, error-handling, exceptions, noexcept, assert, preconditions, raii, llvm-error, expected, constructor-failure, destructors]
ranked-sources: true
---

# Choosing how a C++ function reports failure

## Summary
**TL;DR:** First find out whether the project uses exceptions: the C++ Core Guidelines do, while the Google C++ Style Guide and LLVM do not, each for a stated reason ✅[^cg] ✅[^google] ✅[^llvm-cs]. Then separate a bug (a violated invariant or API contract, which LLVM asserts) from a failure the caller can handle ✅[^llvm-pm]; whether an unmet precondition is asserted or thrown differs between the guides (see Troubleshooting). With exceptions, throw a purpose-designed type and let RAII (resource acquisition is initialization) clean up; without them, return an error value and make it hard to ignore: `[[nodiscard]]`, or a type such as LLVM's `Error`, which must be checked ✅[^cg] ✅[^llvm-pm].
**Use this when:** you write or review a C++ function, constructor or destructor that can fail and must decide between an assertion, a `throw`, an error return, or terminating the program.
**Not this doc:** how the reporting models and the exception-safety guarantees work → [error-reporting-models-and-exception-safety.md](error-reporting-models-and-exception-safety.md); the rule-by-rule lookup table → [error-handling-rules.md](error-handling-rules.md); language-neutral error design (result types, handling an error once) → [Error handling](../../error-handling/index.md).

## Goal & prerequisites
**End state:** every way the function can fail is reported by exactly one of three mechanisms: an assertion (a bug), an exception (a failure the caller can handle, in a project that uses exceptions), or a checked error return (the same failure, in a project that does not). Constructors do not leave an invalid object behind, except where the project's guide requires a checked validity flag or an Init() step (step 11), and destructors never fail.

**Prerequisites:**
- The project's own style guide or build flags, to answer step 1. The Core Guidelines ask for this decision early: a consistent and complete strategy for handling errors and resource leaks "is hard to retrofit into a system" (E.1) ✅[^cg].
- The function's contract: what it requires of its arguments (preconditions) and what it promises on return (postconditions). The Core Guidelines tell you to state both (E.7, E.8), "to avoid interface errors" ✅[^cg].
- `clang-tidy` for the Verify checks.

**Terms:** RAII (resource acquisition is initialization) means a resource is owned by an object whose destructor releases it. RTTI is run-time type information. A precondition is a condition the caller must meet before the call.

## Steps
1. **Find out whether the project uses exceptions.** The three guides answer differently, and each gives its own reason; follow the one your project follows.
   - **C++ Core Guidelines: yes.** Their primary guideline for error handling is "use exceptions and RAII" (note under E.25) ✅[^cg]. They list a few reasons they consider good for not using exceptions, among them a system so small that exception support would eat most of its 2K memory, and a hard-real-time system without tools that guarantee an exception is handled within the required time; they call only the first of their listed reasons fundamental (note under E.6) ✅[^cg].
   - **Google C++ Style Guide: no.** "We do not use C++ exceptions." ✅[^google] The stated reason is practical: most existing C++ code at Google is not prepared to deal with exceptions, so adopting code that generates them is comparatively difficult ✅[^google]. The guide also says that, on their face, the benefits of exceptions outweigh the costs, especially in new projects ✅[^google].
   - **LLVM: no.** "In an effort to reduce code and executable size, LLVM does not use exceptions or RTTI" ✅[^llvm-cs].
2. **Classify the failure: a bug, or a failure the caller can handle.** LLVM's Programmer's Manual splits errors into two categories. Programmatic errors are violations of program invariants or API (application programming interface) contracts and are bugs in the program itself ✅[^llvm-pm]. Recoverable errors are errors in the program's environment, such as a missing file, a dropped network connection or malformed input, and should be communicated to a level of the program that can handle them ✅[^llvm-pm]. The Core Guidelines define an error as the function not being able to achieve its advertised purpose, including establishing its postconditions (I.10) ✅[^cg]. Their example of a non-error: failing to connect to a remote server is not by itself an error, so the natural thing is to return a result that the caller should always check (I.10) ✅[^cg].
3. **For a bug, assert the condition (the LLVM and isocpp FAQ position; for an unmet precondition the Core Guidelines differ, see the open conflict in Troubleshooting).**
   - LLVM: "Use the 'assert' macro to its fullest. Check all of your preconditions and assumptions." ✅[^llvm-cs] Put an error message in the assertion statement ✅[^llvm-cs]. If user input can trigger the condition, the recoverable error mechanism should be used instead ✅[^llvm-cs].
   - Core Guidelines: prefer `Expects()` for expressing preconditions (I.6), to make it clear that the condition is a precondition and to enable tool use ✅[^cg].
   - isocpp.org FAQ (frequently asked questions): do not use `throw` when you discover an unexpected violation of an invariant of your component; use `assert` or another mechanism to terminate the program ✅[^faq].

   ```cpp
   // Illustrative, not run. A broken precondition is a bug: assert it.
   double average(const std::vector<double>& xs) {
     assert(!xs.empty() && "average() needs at least one element");
     return std::accumulate(xs.begin(), xs.end(), 0.0) / xs.size();
   }
   ```
4. **With exceptions: throw when the function cannot do its job.** E.2: throw an exception to signal that a function can't perform its assigned task; the reason given is "to make error handling systematic, robust, and non-repetitive" ✅[^cg]. Do not use a `throw` as simply an alternative way of returning a value from a function (note under E.2) ✅[^cg].
5. **Throw a purpose-designed type.** E.14: use purpose-designed user-defined types as exceptions, not built-in types, because a user-defined type can better transmit information about the error to a handler and is unlikely to clash with other people's exceptions ✅[^cg]. E.14 marks `throw 7;`, `throw "something bad";` and `throw std::exception{};` as bad ✅[^cg]. Library types derived from `std::exception` can be used as generic exceptions if no useful information can be added at the point of detection ✅[^cg]. Throw by value and catch exceptions from a hierarchy by reference (E.15) ✅[^cg].
6. **Let RAII do the cleanup instead of `try`/`catch`.** E.6: use RAII to prevent leaks, because manual resource release is error-prone ✅[^cg]. E.13: never throw while being the direct owner of an object, because "that would be a leak" ✅[^cg]. E.17: let an exception propagate until it reaches a function that can handle it ✅[^cg]. The FAQ gives the same rule from the other side: use `catch` only to specify error handling actions when you know you can handle an error ✅[^faq].
   ```cpp
   // Illustrative, not run. A purpose-designed type; RAII owns the buffer.
   struct ParseError : std::runtime_error {
     using std::runtime_error::runtime_error;
   };
   Config load(const std::string& path) {
     auto buf = std::make_unique<char[]>(4096);   // released on every exit path
     if (!read_into(path, buf.get())) throw ParseError{"cannot read " + path};
     return parse(buf.get());
   }
   ```
7. **Mark functions that must not throw `noexcept`.** E.12: use `noexcept` when exiting a function because of a throw is impossible or unacceptable ✅[^cg]. F.6 gives the reasoning: if an exception is not supposed to be thrown, the program cannot be assumed to cope with the error and should be terminated as soon as possible ✅[^cg]. The Google guide's own rule is narrower: "Specify noexcept when it is useful and correct", and it warns that `noexcept` is hard, if not impossible, to undo because it eliminates a guarantee that callers may be relying on ✅[^google].
8. **Make destructors, deallocation and `swap` unable to fail.** E.16: destructors, deallocation, `swap`, and exception type copy/move construction must never fail ✅[^cg]. Deallocation functions and `swap` functions must be `noexcept`, and the same note says to make move operations `noexcept` too ✅[^cg]. C.37: if in doubt, declare a destructor `noexcept` ✅[^cg]. When a destructor cannot release its resource, the FAQ's answer is: "Write a message to a log-file. Terminate the process." but do not throw an exception ✅[^faq].
9. **Without exceptions: choose one alternative and apply it systematically.** The Core Guidelines list three:
   - E.25: simulate RAII for resource management. The note under E.6 spells it out: systematically check that objects are valid after construction, and still release all resources in the destructor ✅[^cg]. Because the caller then has to remember to test the return value, E.25 says to consider adding a `[[nodiscard]]` ✅[^cg].
   - E.26: consider failing fast. If you cannot be systematic about error handling, consider "crashing" as a response to any error that cannot be handled locally: if you cannot recover from an error in the context of the function that detected it, call `abort()`, `quick_exit()`, or a similar function that will trigger some sort of system restart ✅[^cg].
   - E.27: use error codes systematically, because systematic use of any error-handling strategy minimizes the chance of forgetting to handle an error ✅[^cg]. E.28: avoid error handling based on global state such as `errno` ✅[^cg].
10. **In LLVM-style code: return `Error` or `Expected<T>`.** LLVM models recoverable errors with its `Error` scheme, which reports errors through function return values and wraps user-defined error types ✅[^llvm-pm].
    - Return `Error::success()` on success and `make_error<T>(...)` on failure, where `T` inherits from the `ErrorInfo` utility ✅[^llvm-pm].
    - For a function that can fail but needs to return a value, the `Expected<T>` utility can be used; it converts to `true` on success (the opposite of `Error`, which converts to `true` for an error), and the caller extracts the error with `takeError()` ✅[^llvm-pm].
    - The "must be checked" rule: all `Error` instances, whether success or failure, must be either checked or moved from before they are destructed; accidentally discarding an unchecked error aborts the program at the point where the unchecked value's destructor runs ✅[^llvm-pm].
    - Library code should never call `exit` for a recoverable error; in tool code, especially command line tools, calling `exit` can be a reasonable approach, and the `ExitOnError` class supports that pattern ✅[^llvm-pm].
11. **Constructors: throw, or hide the constructor behind a factory.**
    - With exceptions: C.42: if a constructor cannot construct a valid object, throw an exception, because "leaving behind an invalid object is asking for trouble" ✅[^cg]. The FAQ agrees: you should throw an exception from a constructor whenever you cannot properly initialize the object ✅[^faq]. If a constructor throws, the object's destructor is not run, so anything that needs to be undone must be remembered by a data member inside the object; the FAQ's example is a smart-pointer member whose destructor deletes the memory ✅[^faq].
    - Google (no exceptions): avoid initialization that can fail if you can't signal an error; if appropriate for your code, terminating the program may be an appropriate response, otherwise consider a factory function or an `Init()` method, but avoid `Init()` methods on objects with no other states that affect which public methods may be called ✅[^google].
    - LLVM (no exceptions): use the named constructor idiom and return an `Expected<T>`, so that clients receive either a well-formed object or an `Error`, never an object in an invalid state ✅[^llvm-pm].
    - Core Guidelines exception to C.42: in domains such as some hard-real-time systems, where (without additional tool support) exception handling is not sufficiently predictable from a timing perspective, the `is_valid()` technique must be used; check `is_valid()` consistently and immediately ✅[^cg].

## Verify
This section is a checklist, not a worked run: no command in this doc was run, and the checks below are the ones the saved pages name. `-checks=` takes a comma-separated list of positive and negative (prefixed with `-`) globs, and `-*` disables all default checks ✅[^tidy].

| Check | Command or review step | Expected result |
|---|---|---|
| No swallowed exceptions | `clang-tidy file.cpp -checks=-*,bugprone-empty-catch`: the check detects empty catch statements ✅[^tidy-empty] | No warning from this check |
| Nothing throws out of a function that must not throw | `clang-tidy file.cpp -checks=-*,bugprone-exception-escape`: the check finds destructors, move constructors, move assignment operators, `main()`, `swap()` functions, functions marked `noexcept` and a few other kinds of function that may throw directly or indirectly ✅[^tidy-escape] | No warning from this check |
| Throw by value, catch by reference | `clang-tidy file.cpp -checks=-*,misc-throw-by-value-catch-by-reference`: the check finds violations of that rule ✅[^tidy-throw] | No warning from this check |
| Exception types are purpose-designed | Review against E.14's enforcement line: catch any throw of built-in types and of `std::exception` ✅[^cg] | No `throw 7;`, `throw "text";` or `throw std::exception{};` |
| Destructors, deallocation and swaps cannot fail | Review against E.16's enforcement line: catch such operations that throw, and such operations that are not `noexcept` ✅[^cg] | Each is `noexcept` and contains no escaping throw |
| LLVM-style: every `Error` is checked | Run the tests: an unchecked `Error` aborts the program where its destructor runs ✅[^llvm-pm] | No abort |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A failure happens but nothing reports it (exceptions) | An empty `catch` block swallows the exception: the exception is not handled properly and the program continues to run as if nothing happened ✅[^tidy-empty] | Handle the exception, propagate it up the call stack, or at least log it ✅[^tidy-empty]. Do not catch at all in a function that cannot take a meaningful recovery action (E.17) ✅[^cg] |
| A failure happens but nothing reports it (error returns) | The caller ignored the return value; I.10 says it should not be possible to ignore an error, and gives `printf`'s negative return value as its bad example ✅[^cg] | Consider marking the return `[[nodiscard]]` (E.25) ✅[^cg], or use a type that enforces the check, as LLVM's `Error` does ✅[^llvm-pm] |
| The handler sees only the base-class part of an exception | It catches by value: E.15 says throwing by value and catching by reference "prevents copying, especially slicing base subobjects" ✅[^cg]. The FAQ: catching by value makes a copy, and the copy can have different behaviour from what was thrown ✅[^faq] | Catch by reference, and E.15 calls a `const` reference typically better still ✅[^cg]. To rethrow, write `throw;`, not `throw e;` ✅[^cg] |
| The process dies while an exception is being handled | A destructor threw during the stack unwinding of another exception; the language guarantees a call to `terminate()` at that point ✅[^faq] | Do not throw an exception from a destructor; the FAQ calls this a rule of thumb that holds at least 99% of the time ✅[^faq], and E.16 says destructors must never fail ✅[^cg]. C.36: if a destructor uses operations that could fail, it can catch the exceptions itself; if at all possible, consider failure to close or clean up a fundamental design error and terminate ✅[^cg] |
| Standard containers misbehave around a type | Its destructor, deallocation function or `swap` throws: the standard library assumes they do not, and if they do, basic standard-library invariants are broken (E.16) ✅[^cg] | Step 8 |
| The program terminates instead of reaching a `catch` | An exception escaped a `noexcept` function: "If an exception escapes from a function marked noexcept, the program crashes via std::terminate." ✅[^google] F.6's `collect()` example shows the same: marked `noexcept`, it crashes the program when it runs out of memory ✅[^cg] | E.12: use `noexcept` when exiting a function because of a throw is impossible or unacceptable ✅[^cg]. If the crash is not acceptable, handle the failure inside the function or do not mark it `noexcept` |
| Code calls methods on a half-built object | The constructor recorded failure in a flag instead of throwing; C.42 calls relying on users to check `is_valid()` before use "tedious, error-prone, and inefficient" ✅[^cg] | Step 11 |
| LLVM-style code aborts even though the call succeeded | The returned `Error` was dropped: a bare `mayFail();` always aborts, even when it returns success, because the value is not checked ✅[^llvm-pm] | Test the value (`if (auto Err = mayFail()) return Err;`) ✅[^llvm-pm] |
| LLVM-style release build behaves unpredictably after `cantFail` | `cantFail` only asserts success; in release builds its behaviour for failure values is undefined ✅[^llvm-pm] | Use `cantFail` only where the call really cannot fail with the given arguments; it should be rare in library code ✅[^llvm-pm] |
| ⚖️ open conflict: an unmet precondition, assert or throw? | LLVM Coding Standards (Rank 1): "Use the 'assert' macro to its fullest. Check all of your preconditions and assumptions." ✅[^llvm-cs]. C++ Core Guidelines (Rank 1), note under E.2: lists "a precondition that cannot be met" among the exceptional events that exceptions signal ✅[^cg]. No Rank 1 source settles it across projects. | Follow the project's own guide (Step 1); in a Core Guidelines project, state the choice in the project's error-handling strategy (E.1) ✅[^cg] |

## Takeaways
- Decide "exceptions or not" once per project, before choosing how any single function reports failure. [rule-candidate]
- A broken precondition or invariant is a bug: assert it, do not report it to the caller (the LLVM and isocpp FAQ position; the Core Guidelines' E.2 note also counts an unmet precondition as an exceptional event, so in a Core Guidelines project check which of the two the project follows). [rule-candidate]
- With exceptions: throw a purpose-designed type by value, catch by reference, and clean up with RAII, not `try`/`catch`. [rule-candidate]
- Destructors, deallocation functions and `swap` never fail and are `noexcept`. [rule-candidate]
- Without exceptions: make the error return hard to drop silently (`[[nodiscard]]`, or a checked type such as LLVM's `Error`). [rule-candidate]
- A constructor that cannot build a valid object throws, or sits behind a factory that returns the object or an error.

## Verification status
- Verified: 89 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, living (page dated Jun 14, 2026). Rank 1. Backs: rules E.1, E.2, E.6, E.7, E.8, E.12 to E.17, E.25 to E.28, I.6, I.10, F.6, C.36, C.37, C.42 in Summary, Goal & prerequisites, Steps, Verify, Troubleshooting. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Its publisher's own document, used for what Google's own style is. Backs: Summary; Steps 1, 7, 11; Troubleshooting (`noexcept`). [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Its publisher's own document, used for LLVM's own rules. Backs: Summary; Steps 1, 3. [^llvm-cs]
- [LLVM Programmer's Manual](https://llvm.org/docs/ProgrammersManual.html) — LLVM Project, living. Rank 1. Its publisher's own document, used for LLVM's own error model. Backs: Summary; Steps 2, 10, 11; Verify; Troubleshooting. [^llvm-pm]
- [Clang-Tidy](https://clang.llvm.org/extra/clang-tidy/) — LLVM Project, living. Rank 1. Its publisher's own document, used for its own tool. Backs: Verify (`-checks=`). [^tidy]
- [bugprone-empty-catch](https://clang.llvm.org/extra/clang-tidy/checks/bugprone/empty-catch.html) — LLVM Project, clang-tidy documentation, living. Rank 1. Its publisher's own document, used for its own check. Backs: Verify; Troubleshooting. [^tidy-empty]
- [bugprone-exception-escape](https://clang.llvm.org/extra/clang-tidy/checks/bugprone/exception-escape.html) — LLVM Project, clang-tidy documentation, living. Rank 1. Its publisher's own document, used for its own check. Backs: Verify. [^tidy-escape]
- [misc-throw-by-value-catch-by-reference](https://clang.llvm.org/extra/clang-tidy/checks/misc/throw-by-value-catch-by-reference.html) — LLVM Project, clang-tidy documentation, living. Rank 1. Its publisher's own document, used for its own check. Backs: Verify. [^tidy-throw]
- [Exceptions and Error Handling](https://isocpp.org/wiki/faq/exceptions) — Standard C++ Foundation FAQ, living. Rank 3. A curated FAQ, an authoritative secondary source. Backs: Steps 3, 6, 8, 11; Troubleshooting. [^faq]
- `research/cpp/sources-2026-12-09/` — the saved page texts (`cache/`, and `extra/choose-how-a-function-reports-failure/cache/` for the three clang-tidy check pages).

## Related
- [error-reporting-models-and-exception-safety.md](error-reporting-models-and-exception-safety.md) — the reporting models and the exception-safety guarantees behind these steps.
- [error-handling-rules.md](error-handling-rules.md) — the rule-by-rule lookup table.
- [C++ error handling](index.md) and [C++ best practices and style guides](../index.md).
- [Error handling](../../error-handling/index.md) — language-neutral docs: result types, handling an error once, library versus application errors.
- [Resource management](../resource-management/index.md) — RAII and ownership, which steps 6 and 8 rely on.
- [Functions and classes](../functions-and-classes/index.md) — constructors, destructors and `noexcept` on special member functions.
- [Style guides](../style-guides/index.md) — where the Core Guidelines, the Google guide and LLVM's standards differ.
- [Undefined behaviour and safety](../undefined-behavior-and-safety/index.md) — assertions, hardening and what a broken precondition can turn into.

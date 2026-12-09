---
schema: knowledge-doc/v1
type: concept
topic: cpp/error-handling
status: verified
applies-to: ["C++ Core Guidelines dated Jun 14, 2026", "Google C++ Style Guide as read on 2026-12-09", "LLVM Coding Standards as read on 2026-12-09", "isocpp.org exceptions FAQ as read on 2026-12-09", "cppreference pages as read on 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [cpp, exceptions, error-codes, noexcept, exception-safety, raii, core-guidelines, google-style, llvm]
ranked-sources: true
---

# Error-reporting models and exception safety in C++

## Summary
**TL;DR:** C++ has two ways for a function to report failure: throw an exception, or return an error value that every caller tests. The C++ Core Guidelines make "use exceptions and RAII" (resource acquisition is initialization) the primary guideline ✅[^cg]; Google's guide says "We do not use C++ exceptions" because its existing code is not exception-tolerant ✅[^google]; LLVM uses neither exceptions nor RTTI (run-time type information), to reduce code and executable size ✅[^llvm]. The guides split on their code bases and costs, not on whether exceptions work.
**Use this when:** you must explain why two respected guides give opposite rules, judge whether a "no exceptions" rule fits your project, or state what a `noexcept` function or an exception-safety guarantee promises.
**Not this doc:** the full rule list → [error-handling-rules.md](error-handling-rules.md); choosing a mechanism for one function → [choose-how-a-function-reports-failure.md](choose-how-a-function-reports-failure.md); language-neutral error design → [Error handling](../../error-handling/index.md).

## Problem
A reader who meets "throw an exception" in one guide and "we do not use exceptions" in another cannot tell which to follow without each guide's reason. The choice is also hard to change later: the Core Guidelines say a consistent and complete strategy for errors and resource leaks is hard to retrofit into a system ✅[^cg], and Google's guide says that introducing exceptions into existing code has implications for all dependent code ✅[^google]. Three misconceptions make it worse: "exceptions are always slow", "Google bans exceptions because exceptions are bad", and "a destructor may throw like any other function".

## Mental model
**Analogy:** an exception is a building's fire alarm. Whoever sees the fire pulls it; nobody in between has to pass the message on; fire doors close by themselves on the way (destructors releasing resources); the fire brigade (the handler) deals with it. An error value is a paper memo passed up floor by floor: it arrives only if every person on the way reads it and hands it on.

**Artifact 1, the two models side by side** (Illustrative, not run):
```cpp
// Model 1: exception. The failure travels to the nearest handler by itself.
File_handle open_config(const std::string& path);   // throws if it cannot open

// Model 2: error value. Every caller must test the indicator and pass it on.
[[nodiscard]] std::pair<File_handle, error_indicator>
open_config_checked(const std::string& path);
```

**Artifact 2, the exception-safety guarantees.** An exception-safety guarantee is a promise about the program's state after a function has reported an error. cppreference lists four generally recognized levels, which it describes as strict supersets of each other ✅[^cppref-exc]:

| Guarantee | What the function promises |
|---|---|
| Nothrow (or nofail) | It never throws. Expected of destructors and other functions that may be called during stack unwinding; nofail is expected of swaps and move constructors ✅[^cppref-exc] |
| Strong | If it throws, the program state is rolled back to the state just before the call (example given: `std::vector::push_back`) ✅[^cppref-exc] |
| Basic | If it throws, the program is in a valid state: no resources are leaked and all objects' invariants are intact ✅[^cppref-exc] |
| None | If it throws, the program may not be in a valid state: leaks, memory corruption or other invariant-destroying errors may have occurred ✅[^cppref-exc] |

## How it works

### 1. The exception model: three actors
- **Detecting function** — its job: signal that it cannot do its task, via `throw`.
- **Frames in between** — their job: release what they own, via the destructors of their local objects.
- **Handler** — its job: act on the error, via a `catch` clause.

```
caller with catch  <──────────── handler runs
   │ calls                          ▲
   ▼                                │ stack unwinding: locals of each
middle function (owns resources) ───┤ popped frame are destructed
   │ calls                          │
   ▼                                │
detecting function ── throw ────────┘
```

1. **Detecting function → runtime, via `throw`:** the Core Guidelines' rule E.2 is to throw an exception to signal that a function can't perform its assigned task; its listed cases include a precondition that cannot be met, a constructor that cannot construct an object, an out-of-range error and inability to acquire a resource ✅[^cg].
2. **Runtime → frames in between, via stack unwinding:** the stack frames between the `throw` and the matching `catch` are popped, and all local objects in those frames are destructed ✅[^faq].
3. **Frames in between → their resources, via destructors:** rule E.6 says to use RAII to prevent leaks, because manual release is error-prone; a resource held by a handle such as `make_unique` is released even when the throw happens inside a called function ✅[^cg].
4. **Handler, via `catch`:** the FAQ (frequently asked questions) page says to use `catch` only when you know you can handle the error ✅[^faq].

### 2. The error-value model
The function returns an error indicator next to its result, which in general means returning two values; the indicator can be part of the object (a `valid()` member) or one half of a pair ✅[^cg]. The caller has to remember to test it, and the Core Guidelines suggest considering `[[nodiscard]]` to encourage that ✅[^cg].

### 3. The Core Guidelines position
- **E.1:** develop an error-handling strategy early in a design ✅[^cg].
- **E.2:** throw to signal that a function cannot do its job; the stated reason is to make error handling "systematic, robust, and non-repetitive" ✅[^cg].
- **E.3:** use exceptions for error handling only, to keep error handling apart from ordinary code; the rule adds that C++ implementations tend to be optimized on the assumption that exceptions are rare ✅[^cg].
- **Why exceptions:** the guidelines' "fundamental arguments" are that exceptions clearly separate an erroneous return from an ordinary one, cannot be forgotten or ignored, and can be used systematically ✅[^cg].
- **Where exceptions cannot be used:** E.25 says to simulate RAII for resource management, for example by checking a `valid()` member after construction; E.26 says to consider failing fast, calling `abort()`, `quick_exit()` or similar when an error cannot be handled locally; E.27 says to use error codes systematically ✅[^cg].
- **Which cases those are:** the guidelines name systems without an efficient exception implementation, code bases with ill-defined ownership and unsystematic error-code handling where introducing exceptions is infeasible, and some hard-real-time systems ✅[^cg].

### 4. Google's decision
Google's guide lists both sides before deciding.

| Side | Google's listed points ✅[^google] |
|---|---|
| Pros | Higher levels can decide how to handle failures in deeply nested functions without error-code bookkeeping · exceptions are used by most other modern languages · some third-party libraries use them, and turning them off makes integration harder · they are the only way for a constructor to fail (a factory function or `Init()` method needs heap allocation or a new "invalid" state) · they are handy in testing frameworks |
| Cons | Adding a `throw` means you must examine all transitive callers, which must give at least the basic exception-safety guarantee or never catch · control flow becomes hard to evaluate by reading code · exception safety needs RAII plus different coding practices, such as isolating writes to persistent state in a "commit" phase · turning exceptions on adds data to each binary · their availability may encourage throwing when it is not appropriate |

The decision text says that on their face the benefits of exceptions outweigh the costs, especially in new projects, but that most existing C++ code at Google is not prepared to deal with exceptions, so new code that generates them is comparatively difficult to adopt ✅[^google]. The guide extends the advice to Google's open-source projects, because Google wants to use them internally ✅[^google].

### 5. LLVM's rule
The LLVM Coding Standards say LLVM does not use exceptions or RTTI, "in an effort to reduce code and executable size" ✅[^llvm]. LLVM instead uses its own opt-in form of RTTI through templates such as `isa<>`, `cast<>` and `dyn_cast<>` ✅[^llvm].

### 6. The isocpp.org FAQ's argument for exceptions
- Exceptions make code "simpler, cleaner, and less likely to miss errors", while `errno` and `if` statements intertwine error handling with normal code ✅[^faq].
- A constructor has no return type, so an error found in a constructor is reported by throwing; the FAQ calls this the basis of RAII ✅[^faq].
- A return value cannot always carry the error: for a function negating `INT_MIN`, every possible `int` is the correct answer for some input ✅[^faq].
- The FAQ also states costs: exception handling "requires discipline and rigor", and is not one-size-fits-all, since some conditions should still be reported via a return code ✅[^faq].

### 7. What `noexcept` means
- **E.12:** use `noexcept` when exiting a function because of a throw is impossible or unacceptable ✅[^cg].
- **A statement of intent:** on a function that allocates, `noexcept` says the author is not willing or able to handle that failure and accepts crashing the program if it happens ✅[^cg].
- **What happens on a throw:** if an exception escapes a function marked `noexcept`, the program crashes via `std::terminate` ✅[^google].
- **Google's use:** you may use `noexcept` when it is useful for performance and accurately reflects the function's intended semantics; the guide says you can assume `noexcept` on move constructors has a meaningful performance benefit ✅[^google].
- **Guarantees in the two guides:** the Core Guidelines note that the swap technique for copy assignment gives the strong guarantee, while writing directly into the target elements gives only the basic one ✅[^cg]. Neither guide defines the guarantees; the definitions in the Mental model come from cppreference.

## Worked example
One function, called with `i = 5`, in four variants. The first two (code below) are the Core Guidelines' E.6 example (shortened, quoted from the source) ✅[^cg]:

```cpp
void f1(int i)   // Bad: possible leak
{
    int* p = new int[12];
    if (i < 17) throw Bad{"in f()", i};
}

void f3(int i)   // OK: resource management done by a handle
{
    auto p = make_unique<int[]>(12);
    if (i < 17) throw Bad{"in f()", i};
}
```

1. `f1(5)`: 5 is less than 17, so `Bad` is thrown and the 12 `int`s are never deleted. A leak breaks the "no resources are leaked" condition of the basic guarantee as cppreference words it ✅[^cppref-exc].
2. `f3(5)`: the same throw, but the handle releases the array, so nothing leaks.
3. Without exceptions, the E.25 pattern: construct the object, test `valid()`, and return an error indicator, where zero indicates "good" ✅[^cg]. If `Gadget g{arg}` fails to construct, `func(arg)` returns `gadget_construction_error`; otherwise it returns 0 ("good") ✅[^cg]. The caller must now test that return value.
4. With `noexcept`: in cppreference's example, `void g() noexcept { f(); throw 42; }` is valid code, and the `throw 42` is "effectively a call to std::terminate" ✅[^cppref-noexcept]. In the same page's `baz()` example (`void baz() noexcept { throw 42; }`), calling `baz()` compiles, but at run time it calls `std::terminate` ✅[^cppref-noexcept].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Misconception: "exceptions are always slow" | The FAQ answers "Not really": modern C++ implementations reduce the overhead to a few percent (it says 3%) compared with no error handling, and all the cost is incurred when an exception is thrown ✅[^faq]. The Core Guidelines ask "Compared to what?" and tell you to compare programs that handle the same errors equivalently ✅[^cg] | The cost claims are about the throwing path and about poor implementations. Google's and LLVM's stated costs are different ones: data added to each binary ✅[^google] and code and executable size ✅[^llvm] |
| Exceptions used as control flow | The FAQ says this will be slow and will confuse most C++ programmers ✅[^faq] | Implementations are optimized on the assumption that exceptions are used for error handling ✅[^faq] |
| Misconception: "Google bans exceptions because exceptions are bad" | The guide says its advice is "not predicated on philosophical or moral grounds, but practical ones", and that things would probably be different if Google had to start from scratch ✅[^google] | The stated reason is the existing code that is not exception-tolerant |
| Misconception: "destructors may throw" | C.36: a destructor must not fail. E.16: destructors, deallocation, swap, and exception type copy/move construction must never fail ✅[^cg] | The standard library assumes destructors, deallocation functions and swap do not throw; if they do, basic standard-library invariants are broken ✅[^cg] |
| A destructor throws during stack unwinding | The language calls `terminate()` ✅[^faq] | Two exceptions are in flight and either choice of handler loses information ✅[^faq] |
| A destructor's cleanup step fails | C.36: declare the destructor `noexcept`, so it either completes normally or terminates the program ✅[^cg] | The destructor's writer does not know why it is called and cannot refuse to act by throwing ✅[^cg] |
| Hard-real-time system | The Core Guidelines allow exceptions only with tool support that accurately predicts the maximum time to recover from a throw ✅[^cg] | An action must finish in a constant maximum time known before execution starts |
| `noexcept` is not checked by the compiler | A non-throwing function may call potentially-throwing ones; the specification is "not a compile-time check" ✅[^cppref-noexcept] | It informs the compiler; the failure shows at run time as `std::terminate` |
| `noexcept` where exceptions are disabled | Google: prefer unconditional `noexcept` if exceptions are completely disabled; the guide also notes it is hard to ensure the specifier is correct there ✅[^google] | Removing `noexcept` later is hard, because callers may rely on the guarantee ✅[^google] |
| Related features and platforms | Google's prohibition also covers `std::exception_ptr` and `std::nested_exception`, and has an exception for Windows code ✅[^google] | Stated in the guide's decision text |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Exceptions with RAII (Core Guidelines, isocpp.org FAQ) | Errors cannot be forgotten or ignored; constructors can report failure ✅[^cg] | Needs discipline and rigor ✅[^faq]; every transitive caller of a throwing function must be exception-safe or never catch ✅[^google] |
| Error values, no exceptions (Google, LLVM) | New code fits existing exception-free code ✅[^google]; smaller code and executables is LLVM's aim ✅[^llvm] | More code, no implicit propagation, and checks can be forgotten ✅[^cg]; a failing constructor needs a factory function or `Init()` method ✅[^google] |
| Fail fast (E.26) | You get out before too much consequential damage is done ✅[^cg] | The program stops: in systems with many processes or computers, crashing leaves error handling to the next level of the system ✅[^cg] |

## Takeaways
- Decide the error-handling strategy early; the Core Guidelines say it is hard to retrofit ✅[^cg]. [rule-candidate]
- When citing a "no exceptions" rule, cite its reason with it: existing exception-intolerant code for Google ✅[^google], code and executable size for LLVM ✅[^llvm].
- Never let an exception leave a destructor (C.36, E.16) ✅[^cg]. [rule-candidate]
- Use `noexcept` when leaving the function by a throw is impossible or unacceptable (E.12); on a function that can still fail, for example by failing to allocate, `noexcept` states that the author accepts crashing the program instead ✅[^cg]. [rule-candidate]
- Before rejecting exceptions on cost, measure, and compare against error-code code that handles the same errors ✅[^cg].

## Verification status
- Verified: 75 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines) — Bjarne Stroustrup and Herb Sutter (editors), Standard C++ Foundation, 2026. Rank 1. Backs: rules E.1, E.2, E.3, E.6, E.12, E.16, E.25 to E.27, C.36, C.60, NR.3. [^cg]
- [Google C++ Style Guide](https://google.github.io/styleguide/cppguide.html) — Google, living. Rank 1. Backs: the Exceptions and noexcept sections (Google's own rules and reasons). [^google]
- [LLVM Coding Standards](https://llvm.org/docs/CodingStandards.html) — LLVM Project, living. Rank 1. Backs: "Do not use RTTI or Exceptions". [^llvm]
- [Exceptions and Error Handling](https://isocpp.org/wiki/faq/exceptions) — Standard C++ Foundation, living. Rank 3. Backs: the argument for exceptions, stack unwinding, cost claims, destructors. [^faq]
- [Exceptions](https://en.cppreference.com/w/cpp/language/exceptions) — cppreference.com, living. Rank 5. Backs: the four exception-safety guarantees. [^cppref-exc]
- [noexcept specifier](https://en.cppreference.com/w/cpp/language/noexcept_spec) — cppreference.com, living. Rank 5. Backs: `noexcept` is not a compile-time check; the `std::terminate` example. [^cppref-noexcept]

## Related
- [Error handling subtopic](index.md) and [C++ best practices and style guides](../index.md).
- [error-handling-rules.md](error-handling-rules.md) — the full catalog of error-handling rules.
- [choose-how-a-function-reports-failure.md](choose-how-a-function-reports-failure.md) — decision steps for one function.
- [Error handling (language-neutral)](../../error-handling/index.md) — error codes, result types, handling errors once.
- [Resource management](../resource-management/index.md) — RAII and ownership, which exception safety depends on.
- [Functions and classes](../functions-and-classes/index.md) — constructors, destructors and move operations.
- [Style guides](../style-guides/index.md) — how the guides differ overall.

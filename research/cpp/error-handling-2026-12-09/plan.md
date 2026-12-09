# Plan: C++ error handling (research run)

Written 2026-12-09 by the research orchestrator. Status: **awaiting V's approval** (step 1). V's master plan (`research/cpp/research-plan.md`, section 4) treats V's chat message of 2026-12-09 as approval of a run plan that follows its template; this plan follows it, and the caller confirms before step 2.

## Question

How should C++ code report and handle errors? What do the C++ Core Guidelines (section E and F.6, C.36, C.37, C.44, C.66, I.10), the Google C++ Style Guide, the LLVM Coding Standards and Programmer's Manual, and the isocpp.org FAQ say, each with its rule id, modal verb and stated reason; what are the exception-safety guarantees; what `noexcept` means and what happens when a `noexcept` function throws; what `std::optional`, `std::expected` (C++23) and `std::error_code` are for; what `assert` and (if a saved official source covers them) contracts do; what the sources state about the cost of exceptions; and which common beliefs are wrong.

The deep dive feeds three typed docs later: a concept (error-reporting models and the exception-safety guarantees), a reference (the rule catalog: guide, rule id, modal verb, reason, enforcement) and a how-to (choose how a function reports failure). Its sections are shaped so each typed doc can be cut from them.

## Sub-questions per profile

| Profile | Sub-question | Must find |
|---|---|---|
| `taxonomy` | What are the exact terms the standard library reference and the guides use for C++ error handling, and which guide names which rule? | Definitions with their source wording: exception, throw/catch, stack unwinding, exception safety and its levels (the names cppreference and the Core Guidelines use: basic, strong, nothrow/no-throw, and "no guarantee" if stated), `noexcept` specifier vs `noexcept` operator, `std::terminate`, `std::optional`, `std::expected`/`std::unexpected` (C++23), `std::error_code`/`std::error_condition`/`std::system_error`, `assert` and `NDEBUG`, contract assertions (`pre`, `post`, `contract_assert`) only if an official page states them, LLVM's `Error`, `Expected<T>`, `llvm_unreachable`. Also the rule-id scheme of each guide (Core Guidelines `E.n`, `F.6`, `C.36`; Google and LLVM section names). |
| `ground-truth` | What does each guide state about reporting and handling errors, with its rule id, modal verb and stated reason? | Core Guidelines section E (E.1 to E.31 or whatever the page holds: use exceptions for errors only, RAII, throw by value and catch by reference, what to do when exceptions cannot be used) plus F.6, C.36, C.37, C.44, C.66, I.10, each with its exact title and reason. Google guide "Exceptions" (the decision, the pros and cons it lists, why it does not use them) and its `noexcept` section. LLVM Coding Standards (no exceptions or RTTI, assertions, `llvm_unreachable`) and Programmer's Manual (`Error`, `Expected<T>`, checked-ness, recoverable vs programmatic errors). What the standard (via cppreference) states happens when an exception leaves a `noexcept` function. |
| `practitioner` | How are these rules applied and enforced in practice: compiler flags, static-analysis checks, library usage patterns, and what each costs as the sources state it? | How `-fno-exceptions` (and RTTI flags) are documented by the compilers or LLVM; clang-tidy checks that enforce the rules (for example `bugprone-exception-escape`, `performance-noexcept-move-constructor`, `cppcoreguidelines-*`, `hicpp-*` aliases) with what each reports; LLVM's usage patterns (`handleErrors`, `cantFail`, `ExitOnError`, `consumeError`); how `std::expected` and `std::error_code` are used to return a failure; how `assert` behaves with `NDEBUG`; and the cost model of exceptions in the sources' own words (isocpp FAQ, Core Guidelines, Google guide). |
| `pitfall` | What do people believe about C++ error handling that is wrong, what does acting on it break, and what should they do instead? | Sourced refutations, each with its harm, of: exceptions are always slow; Google bans exceptions because exceptions are bad (versus its stated reasons about existing code); `noexcept` is only an optimization hint (versus `std::terminate` and the move-in-containers effect); error codes are safer (ignored return values, constructors and operators that cannot return one); destructors may throw (implicitly `noexcept`, terminate during unwinding). Plus other misconceptions the sources name (catching by value and slicing, `catch(...)` everywhere, exceptions for control flow, `assert` for input validation). |

## Scope

Out of scope:
- RAII and smart pointers in depth: the `cpp/resource-management` run owns them; this doc states only what the error-handling rules need (RAII as the cleanup mechanism, E.6) and links there.
- Undefined behaviour and sanitizers: the `cpp/undefined-behavior-and-safety` run owns them.
- Cross-language error design already covered in `knowledge/`, linked, not repeated:
  - `knowledge/error-handling/handle-errors-once.md` (log or return, once)
  - `knowledge/error-handling/library-vs-application-errors.md` (typed errors for libraries)
  - `knowledge/error-handling/result-type.md` (expected failures as values; the TypeScript/Rust view of what `std::expected` does in C++)
  - for comparison only: `knowledge/rust/errors/panic-result-and-error-propagation.md`, `knowledge/dotnet/errors-and-resources/exceptions.md`, `knowledge/go/errors/errors-and-wrapping.md`
- No code is run: the harness has no C++ runtime (`c` is gcc, not a C++ compiler), so there are no probes. Claims about language behaviour and cost rest on the saved sources, and the doc says so in its Summary.
- MISRA C++, AUTOSAR and the ISO standard text itself (paywalled or PDF): named as not covered.

Terms: `knowledge/` has no C++ error-handling doc yet; the cross-language docs use "expected failure" for a failure returned as a value and "bug" for a thrown programming error. The taxonomy check (step 2) keeps the C++ sources' own terms and notes where they map to those.

## Settings

- `topic: cpp/error-handling` (folder exists, empty index)
- `MODE: full-verified`
- `CAP: 4` sources per profile
- Every seed host is tier B (no rule in `source-ranks.json`): the judge ranks them; the report lists its ranks and proposes rules, adds none.
- A page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it is listed in the report.
- The C++ Core Guidelines are one very large page: a worker saves it once and searches the saved text for the rule it needs (`E.`, `F.6`, `C.36` …), quoting exact lines; it does not read the page whole.

## Seeds per profile (candidates; workers confirm each URL and rank)

| Profile | Seeds |
|---|---|
| `taxonomy` | https://en.cppreference.com/w/cpp/language/exceptions (exception-safety levels); https://en.cppreference.com/w/cpp/language/noexcept_spec; https://en.cppreference.com/w/cpp/utility/expected; https://en.cppreference.com/w/cpp/language/contracts (only if it exists and is an official reference page; otherwise https://en.cppreference.com/w/cpp/error/assert) |
| `ground-truth` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (section E, F.6, C.36, C.37, C.44, C.66, I.10); https://google.github.io/styleguide/cppguide.html (Exceptions, noexcept); https://llvm.org/docs/CodingStandards.html; https://llvm.org/docs/ProgrammersManual.html (error handling) |
| `practitioner` | https://isocpp.org/wiki/faq/exceptions; https://en.cppreference.com/w/cpp/error/error_code; the worker finds 2 more on enforcement (clang-tidy check pages on clang.llvm.org, compiler documentation of `-fno-exceptions`) |
| `pitfall` | https://isocpp.org/wiki/faq/exceptions; https://google.github.io/styleguide/cppguide.html (its stated reasons); https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (C.36, C.37, E.12, E.16 and similar); the worker finds 1 more |

A page saved by two workers counts as one source in the merge (step 4).

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers × about 135k (cap 4) | about 540k |
| Judge, one round, up to 80 claims × about 2,600 | about 210k |
| Orchestrator (reading passages, writing, scripts) | about 200k |
| **Typical total (one judge round)** | **about 0.95M** |
| Worst case (2 patch rounds, 3 judge rounds) | about 1.4M |

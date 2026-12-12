# Plan: templates, concepts, `constexpr` and performance in C++

Run: `research/cpp/templates-and-performance-2026-12-09` · written 2026-12-09 · from V's request in chat on 2026-12-09 and the master plan `research/cpp/research-plan.md` (§4, row `templates-and-performance`).

## Question

How should templates, concepts and `constexpr` be used in C++, and what do the public guides say about performance? What the C++ Core Guidelines (sections T, Per, SL.con, ES.11), the Google C++ Style Guide and the LLVM Coding Standards and Programmer's Manual state, with their modal verbs, rule ids and stated reasons; what `constexpr`, `consteval` and `constinit` each guarantee; container choice; copies, moves and copy elision as a performance matter; the code-size and build-time effects of templates as the sources state them; and the misconceptions, each refuted with its harm.

The doc feeds three typed docs later: a concept (generic code with concepts and compile-time evaluation), a reference (the rule catalog: rule, guide, modal verb, enforcing tool) and a how-to (constrain a template with a concept, or decide whether to optimize a piece of code, whichever the sources support better).

## Sub-questions per profile

| Profile | Must find |
|---|---|
| `taxonomy` | The exact terms the standard and the guides use, and which guide names which rule (with its id): template, function template, class template, generic programming, template metaprogramming (TMP), concept, constraint, *requires-clause*, *requires-expression*, standard concepts (`<concepts>`, `<iterator>`), constant expression, `constexpr` function and variable, `consteval` (immediate function), `constinit`, constant evaluation versus "evaluated at compile time", `if constexpr`, `inline` (the linkage meaning versus inlining), copy elision (mandatory C++17 versus named return value optimization), "premature optimization". Which C++ standard each guide targets (C++17, C++20, C++23) for `applies-to`. |
| `ground-truth` | What each guide states, with modal verb, rule id and stated reason: Core Guidelines T (T.1 abstraction, T.10/T.11 specify concepts and prefer standard concepts, T.12 and related over-constraining, T.120/T.123 metaprogramming only when needed, `constexpr` functions over TMP), Per (Per.1 do not optimize without reason, Per.2 not prematurely, Per.3 not something not performance critical, Per.6 no performance claims without measurement, Per.7 design to enable optimization, Per.10 rely on the static type system, Per.11 move computation to compile time, Per.19 access memory predictably), SL.con.1/SL.con.2 (`std::array` / `std::vector` by default), ES.11 (`auto`); Google guide sections Template Metaprogramming, Concepts and Constraints, Use of constexpr (and `constinit`), Type Deduction (including `auto`), Inline Functions; LLVM Coding Standards (`auto`, `#include` minimization, `std::endl`, early exits) and the Programmer's Manual "Picking the Right Data Structure for a Task"; cppreference on what `constexpr`, `consteval`, `constinit` and constraints guarantee; what the sources state about copy elision and code size or build time of templates. |
| `practitioner` | How the rules are applied and enforced, as the sources report it: clang-tidy checks (for example `performance-*`, `modernize-use-auto`, `cppcoreguidelines-*`, `readability-else-after-return`), compiler diagnostics, the guides' enforcement notes, Abseil Tips and Abseil performance guidance (abseil.io/fast) on measuring, copies, containers and code size; worked examples from these pages (a constrained template, a `constexpr` table, a container choice). |
| `pitfall` | What people believe that is wrong, what it breaks and what to do instead, from the sources: templates always bloat code; `inline` makes code faster; `std::list` is faster for inserts; `constexpr` means the call is evaluated at compile time; optimization should come first in hot-looking code; plus others the sources name (over-constrained or under-constrained templates, `std::endl` flushing, `auto` hiding expensive copies, `std::move` on a return value defeating copy elision). |

## Scope

Out of scope: move semantics and special members in depth (run `cpp/resource-management`); parameter passing (run `cpp/functions-and-classes`); a C++ language course from the basics; build systems. The doc names these and links the subtopic folders.

Already in the knowledge base, linked under `## Related`, not repeated:
- `knowledge/performance/hardware/memory-hierarchy-and-caches.md` (locality, for Per.19), `knowledge/performance/hardware/branch-prediction.md`
- `knowledge/performance/measurement/benchmarking-methodology.md`, `knowledge/performance/measurement/profiling-and-flame-graphs.md` (measure first)
- `knowledge/performance/optimization/optimization-playbook.md`
- `knowledge/algorithms/data-structures/data-structure-catalog.md` (operation costs, for container choice)
- `knowledge/performance/code-review/problem-classes-language-runtimes.md` (already holds C++ `copy-per-iteration`, `missing-capacity-hint` with clang-tidy checks; cite rather than repeat)
- `knowledge/rust/traits-and-generics/generics-and-traits.md` and `knowledge/rust/performance/zero-cost-abstractions-and-optimization.md` (monomorphization and code size, for comparison)

## Settings

- `topic: cpp/templates-and-performance` (folder exists, empty index)
- `MODE: full-verified`, `CAP: 4` sources per profile
- No probes: the harness has no C++ runtime (`c` is gcc 13.2.1 C only), so no behaviour or performance figure is measured; performance claims rest on what the saved sources state, with their conditions, and the doc says so.
- Claim budget: at most 80 ✅ claims. With this many sub-areas, priority goes to the Core Guidelines T and Per rules, the three keywords' guarantees, the Google and LLVM rules with reasons, and the five named misconceptions; container choice and copy elision get a few claims each.

## Seeds (candidates, confirmed by the workers)

| Profile | Seeds |
|---|---|
| `taxonomy` | https://en.cppreference.com/w/cpp/language/constexpr; https://en.cppreference.com/w/cpp/language/constraints; https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (section T intro and terms) |
| `ground-truth` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (T, Per, SL.con, ES.11; saved once, searched, never read whole); https://google.github.io/styleguide/cppguide.html; https://llvm.org/docs/CodingStandards.html; https://llvm.org/docs/ProgrammersManual.html |
| `practitioner` | https://abseil.io/tips/; https://abseil.io/fast/ (if it can be saved); https://llvm.org/docs/CodingStandards.html (enforcement notes); clang-tidy check pages the worker finds |
| `pitfall` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (Per section examples and notes); https://llvm.org/docs/ProgrammersManual.html; https://abseil.io/tips/ |

A page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it is listed in the report. All seed hosts are tier B (no `source-ranks.json` rule): the judge ranks them, the report lists its ranks and proposes rules, none is added.

## Token estimate

- 4 workers × about 135k = about 540k
- orchestrator (reading passages, writing, scripts) about 200k
- judge round: about 80 claims × 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k
- Total: about 0.95M (one judge round) to 1.4M (two patch rounds).

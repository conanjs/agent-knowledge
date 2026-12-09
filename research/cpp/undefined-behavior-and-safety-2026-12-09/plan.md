# Plan: undefined behaviour in C++ and what catches it

Run: `research/cpp/undefined-behavior-and-safety-2026-12-09` · written 2026-12-09 · status: **awaiting V's approval** (the master plan `research/cpp/research-plan.md` takes V's chat message of 2026-12-09 as approval of a plan that follows its section 4; this plan follows it, except the CAP of 5 for `practitioner`, decision P1 below)

## 1. Question

What is undefined behaviour (UB) in C++, which kinds cause the most defects, and which rules and tools catch them?

The deep dive will later be synthesized into a concept (what UB is and why it is dangerous), a reference (each kind of UB with the rule that forbids it and the tool that catches it) and a how-to (turn on warnings, sanitizers and library hardening for a project). It must therefore hold, per kind of UB: the rule (with its id and modal verb), the tool that detects it, what that tool misses, and the tool's stated cost.

## 2. Sub-questions, one per profile

| Profile | Sub-question: what the worker must find |
|---|---|
| `taxonomy` | The exact terms and their definitions, from the C++ standard (working draft, `[intro.defs]` / `[defns.*]`) or a near-official source (cppreference): undefined behaviour, unspecified behaviour, implementation-defined behaviour, ill-formed program, ill-formed no diagnostic required (IFNDR), and erroneous behaviour if the source states it (C++26) with the standard version that introduced it. The names the sources use for the kinds of UB (lifetime / dangling / use after free / use after move, out-of-bounds access, uninitialized read, signed integer overflow, invalid shift, null pointer dereference, strict aliasing / type punning, data race), the Core Guidelines' profile names (type, bounds, lifetime safety profiles), and the libc++ hardening mode names. Which source names which term. |
| `ground-truth` | What the authoritative rules state, each with its rule id, modal verb and stated reason: the C++ Core Guidelines' "Pro: Profiles" section (type, bounds, lifetime) and rules in ES and SL (for example: always initialize an object, avoid casts, do not overflow or shift out of range, prefer `gsl::span` / `std::span`, use `at()` or checked access); the SEI CERT C++ Coding Standard's rules for the same kinds (lifetime, container access, uninitialized memory, moved-from objects, integer and pointer rules), where its pages can be saved; what the standard library hardening modes guarantee (libc++ Hardening modes and what each checks; libstdc++ `_GLIBCXX_ASSERTIONS` and related macros). Plus why a compiler may assume UB never happens, with one sourced example (cppreference's examples, or the standard's own wording on UB). |
| `practitioner` | How UB is caught in practice, per tool, each with what it detects, what it misses and its stated cost (slowdown, memory, build flags, what cannot be combined): GCC warnings (`-Wall`, `-Wextra` and what they do not enable or cannot see), Clang AddressSanitizer, UndefinedBehaviorSanitizer (its check groups, trap versus runtime mode), MemorySanitizer (its requirement that all code be instrumented), and clang-tidy checks relevant to UB (for example `bugprone-use-after-move`, `cppcoreguidelines-*`, the Clang Static Analyzer `clang-analyzer-*` checks). Exact flags and option names as each doc gives them. |
| `pitfall` | What developers believe about UB that is wrong, what acting on it breaks and what to do instead, with a source that refutes each: (a) "undefined means implementation-defined"; (b) "it only matters if the path runs wrongly" (UB affecting code before it, "time travel"); (c) "passing tests prove there is none"; (d) "sanitizers find all of it"; (e) "it works on my compiler". Plus other misconceptions the sources record (for example that signed overflow wraps, or that `-Wall` enables all warnings). |

## 3. Scope

In scope: the five categories of behaviour; why compilers exploit UB; the kinds listed in the taxonomy row; the Core Guidelines and SEI CERT C++ rules for them; warnings, ASan, UBSan, MSan, libc++ and libstdc++ hardening, clang-tidy and the Clang Static Analyzer, each with detects / misses / cost; the five misconceptions.

Out of scope:
- Data races and ThreadSanitizer in depth: the `cpp/concurrency` run. Here only that a data race is UB, with one source, and a link.
- Ownership rules (RAII, smart pointers, the rule of zero and five): the `cpp/resource-management` run. Here only the lifetime UB they prevent.
- IEEE 754 floating-point behaviour: `knowledge/floating-point/`.
- The WG21 (C++ committee) profiles proposals beyond what the Core Guidelines and the sources state; MISRA C++ and AUTOSAR (paywalled); Valgrind, fuzzing, MSVC `/analyze` and commercial analyzers, unless a saved source covers them in passing.
- Running code: the harness has no C++ runtime (its `c` runtime is gcc 13.2.1, not used for C++ claims). Every claim about compiler, sanitizer or library behaviour rests on the saved official docs, and the doc says so in `## 1.`. No probes.

Already in `knowledge/`, linked from `## Related`, not repeated:
- `knowledge/rust/unsafe/unsafe-rust-and-undefined-behavior.md`: UB in Rust and Miri, for comparison.
- `knowledge/rust/best-practices/fuzzing-and-sanitizers.md`: ASan and TSan run in a lab on Rust code (what a sanitizer report looks like).
- `knowledge/concurrency/shared-state-and-data-races.md`: data races across languages.
- `knowledge/floating-point/ieee-754-deep-dive.md`: IEEE 754.
- `knowledge/cpp/index.md`, `knowledge/cpp/undefined-behavior-and-safety/index.md`: parent indexes (the doc's home).

## 4. Settings

| Setting | Value |
|---|---|
| Doc `topic:` | `cpp/undefined-behavior-and-safety` (folder exists, empty index) |
| `MODE` | `full-verified` |
| `CAP` | 4 per profile; **5 for `practitioner`** (decision P1) |
| Probes | none (no C++ runtime) |

**P1 (needs V's yes or no).** The tools V named need six pages (GCC warnings, ASan, UBSan, MSan, clang-tidy, the two hardening pages). The hardening pages go to `ground-truth` (they state guarantees), which leaves five for `practitioner`. With CAP 4 there, clang-tidy and the static analyzer drop out and are listed as not covered. Cost of CAP 5: about 35k tokens more.

## 5. Seeds per profile

V's seeds are marked (V); seeds marked (O) are the orchestrator's candidates from general knowledge, not yet fetched. Workers confirm every URL and rank. A page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it goes in the report.

| Profile | Seeds |
|---|---|
| `taxonomy` | https://en.cppreference.com/w/cpp/language/ub (V); https://eel.is/c++draft/intro.defs (O, the standard's working draft, for the exact definitions); https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (V, section "Pro: Profiles", for the profile names); https://libcxx.llvm.org/Hardening.html (V, for the mode names) |
| `ground-truth` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (V, sections "Pro: Profiles", ES, SL.con; saved once, searched, never read whole); https://wiki.sei.cmu.edu/confluence/pages/viewpage.action?pageId=88046682 (V, SEI CERT C++, and its rule pages for the kinds in scope); https://libcxx.llvm.org/Hardening.html (V); https://gcc.gnu.org/onlinedocs/libstdc++/manual/using_macros.html (V). The cppreference UB page may also be cited for the optimization example. |
| `practitioner` | https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html (V); https://clang.llvm.org/docs/AddressSanitizer.html (V); https://clang.llvm.org/docs/UndefinedBehaviorSanitizer.html (V); https://clang.llvm.org/docs/MemorySanitizer.html (V); https://clang.llvm.org/extra/clang-tidy/checks/list.html (O, with P1) |
| `pitfall` | https://blog.llvm.org/2011/05/what-every-c-programmer-should-know.html (V; parts 2 and 3 of the series are the same publisher's pages, O); https://devblogs.microsoft.com/oldnewthing/20140627-00/?p=633 (O, "Undefined behavior can result in time travel"); https://en.cppreference.com/w/cpp/language/ub (V) |

Rank: none of these hosts has a rule in `source-ranks.json`, so all are tier B and the judge ranks them. The report lists the judge's ranks and proposes rules for single-publisher host and path prefixes; none is added.

## 6. Token estimate

| Part | Estimate |
|---|---|
| 4 workers at about 135k each, plus about 35k for P1 | about 575k |
| Judge: at most 80 claims × about 2,600 per claim, per round | about 210k per round; 1 to 3 rounds = 210k to 630k |
| Orchestrator (reading passages, writing, scripts, patches) | about 150k to 200k |
| **Total** | **about 0.95M** with one judge round, **up to about 1.4M** with two patch rounds |

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The Core Guidelines page is very large | A worker cannot read it whole | Save once, grep the saved text for the rule ids, quote exact lines |
| The SEI CERT wiki or cppreference refuses the fetch tool | Their rules or examples are missing | No retry, no archive; the claims fall back to the other sources or are listed as not covered |
| The `eel.is` draft is not the published standard | Wording may differ from ISO/IEC 14882:2024 | `applies-to` names the draft; the taxonomy worker records which version it read |
| No lab | Behaviour claims rest on documentation | Stated in `## 1.` and in `applies-to` |

# Research plan: C++ best practices and style guides in the knowledge base

Status: **fast pass done 2026-12-09** (section 8); four judged runs still running · written 2026-12-09 · V asked in chat on 2026-12-09: "Similarly, fetch, collect and compile knowledge by topic of C++, best practice, style guide". "Similarly" refers to the software-roles work (`research/software-roles/research-plan.md`): one research run per subtopic, each deep dive judged, then synthesized into typed docs. This plan takes that message as approval of each run's `plan.md` when it follows section 4, as the software-roles plan did.

## 1. Goal

A new topic `knowledge/cpp/`: what the public C++ style guides and guidelines say to do, why, where they disagree, and which tool enforces each rule.

| In scope | Out of scope |
|---|---|
| Rules and their rationale from the C++ Core Guidelines, the Google C++ Style Guide, the LLVM Coding Standards and other public guides | A C++ language course from the basics (the `go/`, `rust/` and `python/` topics are built that way; this one is not) |
| Where the guides disagree (exceptions, RTTI, naming, `auto`) and what each gives as its reason | One company's private style rules (KB-2: company-neutral) |
| Enforcement: compiler warnings, clang-format, clang-tidy, sanitizers | Build-system tutorials (CMake, Bazel), package managers |
| Misconceptions, each refuted with its harm | Rules an agent must follow: those belong in a rules framework that cites these docs |

Already in the knowledge base, to link rather than repeat: `performance/` (caches, false sharing, benchmarking), `concurrency/` (cross-language data races), `error-handling/` (handle errors once), `floating-point/` (IEEE 754, measured in C), `code-documentation/` (doc comments), `rust/` (ownership, for comparison).

## 2. Decisions (defaults taken; V can change any before or after a run)

| Id | Question | Default taken | Why |
|---|---|---|---|
| D1 | Whole language, or best practices and style guides? | **Best practices and style guides only** | That is what V named. A from-the-basics language topic is a separate, larger project |
| D2 | Which C++ standard? | **Whatever each source states**, recorded in `applies-to`; workers confirm the current published standard | Guides differ: each names the standard it targets |
| D3 | Which guides? | **C++ Core Guidelines, Google C++ Style Guide, LLVM Coding Standards** as the three main ones; Chromium, Mozilla, Abseil Tips, SEI CERT C++ and the isocpp.org FAQ where a run needs them. MISRA C++ and AUTOSAR only through free official pages | The three main ones are free, complete and maintained by their originators; MISRA is paywalled |
| D4 | Run code in a lab? | **No**: claims rest on the saved sources | The research harness's runtime table has no C++ entry (`c` is gcc 13.2.1); adding one is a framework change for V. A doc says so where a behaviour was not run |
| D5 | Verification depth | **`full-verified`**, CAP 4 | Same as the software-roles runs |

## 3. Target layout

```
knowledge/cpp/
├── index.md
├── style-guides/                    what the guides decide, how they differ, enforcing a style
├── resource-management/             ownership, RAII, smart pointers, special member functions, move
├── functions-and-classes/           interfaces, parameter passing, const, class design, inheritance
├── error-handling/                  exceptions versus error codes, noexcept, expected and optional, assertions
├── undefined-behavior-and-safety/   undefined behaviour, lifetime and bounds, warnings, sanitizers, hardening
├── concurrency/                     threads, locks, atomics, data races
└── templates-and-performance/       templates and concepts, constexpr, performance rules
```

Each subtopic holds `index.md`, `<subtopic>-deep-dive.md` (deep-dive/v1, `ranked-sources: true`) and typed docs synthesized from it: a concept (the mental model), a reference (the rule catalog: each rule, which guide states it with its modal verb, what enforces it) and a how-to (the subtopic's core workflow).

## 4. Per-run briefs

Each run uses the `research-orchestrator` agent with `RUN = research/cpp/<subtopic>-2026-12-09`, `MODE: full-verified`. Sub-questions follow one template:

| Profile | Template |
|---|---|
| `taxonomy` | The exact terms the guides and the standard use, and which guide names which rule |
| `ground-truth` | What each guide states, with its modal verb, rule id and stated reason |
| `practitioner` | How the rule is applied and enforced: tool checks, flags, reported results |
| `pitfall` | What people believe that is wrong, what it breaks, what to do instead |

Seeds are candidates from general knowledge, not yet fetched; workers confirm each URL and rank.

| Run | Question | Seeds | Misconceptions to target |
|---|---|---|---|
| `style-guides` | What do the main public C++ style guides decide (naming, formatting, headers and includes, language features allowed), where do they differ and why, and how is a style enforced? | isocpp.github.io/CppCoreGuidelines; google.github.io/styleguide/cppguide.html; llvm.org/docs/CodingStandards.html; chromium.googlesource.com C++ style; clang.llvm.org/docs/ClangFormat.html and ClangFormatStyleOptions.html; clang.llvm.org/extra/clang-tidy | A style guide is about formatting only; one guide is "the standard" style; the Google guide suits every project; the Core Guidelines are a style guide like the others |
| `resource-management` | How should C++ code own and release resources: RAII, smart pointers, raw pointers and references, the rule of zero and five, move semantics? | Core Guidelines sections R and C (constructors, copy and move); Google guide (ownership and smart pointers); abseil.io/tips; cppreference pages on RAII, unique_ptr, shared_ptr | `shared_ptr` is the safe default; raw pointers are always wrong; `std::move` moves; every class needs all five special members |
| `functions-and-classes` | How should functions and classes be designed: parameter passing, return values, const, interfaces, constructors, inheritance and virtual functions, operator overloading? | Core Guidelines sections F, I, C, Con, Enum; Google guide (classes, functions); LLVM Coding Standards | Pass everything by const reference; getters and setters make a class encapsulated; inheritance is for code reuse; `const` is only documentation |
| `error-handling` | How should C++ code report and handle errors: exceptions, error codes, `noexcept`, `std::optional` and `std::expected`, assertions and contracts, and why do major guides ban exceptions? | Core Guidelines section E; Google guide (exceptions); LLVM Coding Standards and Programmer's Manual (error handling); isocpp.org/wiki/faq/exceptions; cppreference on noexcept and expected | Exceptions are always slow; Google bans exceptions because they are bad; `noexcept` is an optimization hint only; error codes are safer |
| `undefined-behavior-and-safety` | What is undefined behaviour in C++, which kinds cause most defects (lifetime, bounds, integer, type punning, uninitialized reads), and which rules, warnings, sanitizers and library hardening modes catch them? | cppreference on undefined behaviour; Core Guidelines profiles (type, bounds, lifetime) and sections ES, SL; SEI CERT C++ Coding Standard; clang.llvm.org/docs (AddressSanitizer, UndefinedBehaviorSanitizer); libc++ hardening docs; gcc.gnu.org warning options; LLVM blog "What Every C Programmer Should Know About Undefined Behavior" | Undefined behaviour means "implementation-defined"; it only matters if the code path runs; passing tests proves there is none; sanitizers find all of it |
| `concurrency` | How should C++ code share data between threads: threads and `jthread`, mutexes and lock guards, condition variables, atomics, futures, and how are data races found? | Core Guidelines section CP; cppreference thread support library; Google guide (thread safety, where it has it); abseil.io/docs/cpp/guides/synchronization; clang.llvm.org/docs/ThreadSanitizer.html and ThreadSafetyAnalysis.html | `volatile` makes code thread-safe; atomics make a data structure thread-safe; a data race is only a wrong value; double-checked locking works |
| `templates-and-performance` | How should templates, concepts and `constexpr` be used, and what do the guides say about performance: measuring first, copies and moves, containers, inlining? | Core Guidelines sections T, Per, SL.con; Google guide (templates, `constexpr`, `auto`); LLVM Coding Standards and Programmer's Manual (data structures); abseil.io/tips on performance | Templates always bloat code; `inline` makes code faster; `std::list` is faster for inserts; `constexpr` means compile-time |

## 5. Phases

| Phase | What | Gate |
|---|---|---|
| 1 | Scaffold `knowledge/cpp/` indexes and the row in `knowledge/index.md` | validator green |
| 2 | Wave A: `style-guides`, `resource-management`, `error-handling`, `undefined-behavior-and-safety` | each judge PASS |
| 3 | Wave B: `functions-and-classes`, `concurrency`, `templates-and-performance` | each judge PASS |
| 4 | Promote each deep dive and synthesize its typed docs | validator green, review-knowledge-doc checks |
| 5 | Close-out: indexes, Related links, this plan's outcome section | `pnpm run verify-before-commit` |

## 6. Cost estimate

From the software-roles runs: a run averaged about 0.8M tokens (0.64M to 1.06M) and a synthesis about 0.23M. Seven runs: about 7 × 1.03M ≈ **7.2M tokens**.

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| The C++ Core Guidelines are one very large page | A worker cannot read it whole | Workers search the saved text for the section and quote lines |
| No rank rule exists for isocpp.github.io, google.github.io/styleguide, llvm.org, clang.llvm.org, cppreference | Sources are tier B; the judge ranks them | Each report lists the judge's ranks; rules are proposed to V, none added without V |
| cppreference or the CERT wiki may refuse the fetch tool | Claims fall back to other sources | The doc names what was not read; the built-in browser is a fallback V approved for pmi.org only, so it needs V's word here |
| No lab (D4) | Behaviour claims rest on documentation | Docs state it; a later lab run can upgrade them |
| MISRA C++ and AUTOSAR are paywalled or PDFs | Not read | Named as not covered |

## 8. Fast pass (2026-12-09)

While the first four judged runs were researching, V asked in chat: "Spawn more using Fable subagent to collect, compile faster in 15 minutes maximum". The judged pipeline takes 30 to 40 minutes per run, so the typed docs were written directly instead:

- **Sources:** 41 pages saved once with `fetch-source.mjs` into `research/cpp/sources-2026-12-09/` (all HTTP 200): the C++ Core Guidelines (page dated Jun 14, 2026), the Google C++ Style Guide, the LLVM Coding Standards and Programmer's Manual, Chromium's C++ style, clang-format, clang-tidy, the Clang sanitizer and Thread Safety Analysis docs, libc++ Hardening, GCC warning options, libstdc++ macros, the isocpp.org exceptions FAQ, Abseil pages, 15 cppreference pages and one LLVM blog post. Agents saved 17 more pages under `extra/<doc>/` (clang-tidy check pages, working-draft pages from eel.is, the Clang User's Manual).
- **Agents:** 21 general-purpose agents on the Fable model, one typed doc each (a concept, a reference and a how-to per subtopic), about 5 minutes each, 2,673,906 tokens in all. Each claim was read by its writer in a saved page.
- **Result:** 21 docs in `knowledge/cpp/`, all `status: verified`, 1,821 ✅ markers. `pnpm run verify-before-commit` passes (129 scenarios).
- **Caller's check:** every Core Guidelines rule id cited in the 21 docs (468 doc-level citations) exists as a rule heading on the saved page, except five ids that two docs name only to say the page does not have them (E.9, E.11, E.20, E.24, C.34).
- **Not done:**
  - When section 8 was written no independent judge had read these docs. Section 9 records the judge rounds that followed.
  - Source ranks are the writers' picks (tier B): no `source-ranks.json` rule covers isocpp.github.io, google.github.io/styleguide, llvm.org, clang.llvm.org, gcc.gnu.org, abseil.io, eel.is or cppreference. cppreference was rated Rank 5 and kept out of core sections.
  - The clang-tidy check list page gives check names only, so most rule-to-check pairings are by name and say so.
  - No code was run (decision D4).
  - The judged runs for `error-handling`, `undefined-behavior-and-safety` and `style-guides` were planned (their `plan.md` files exist) but not started.
- **Still running at the time of writing:** the judged runs for `concurrency`, `templates-and-performance`, `functions-and-classes` and `resource-management`. When one passes, its deep dive can be promoted and the three typed docs of that subtopic checked against it and linked with `derived-from`.

## 9. Judge rounds on the fast docs (2026-12-09)

V asked in chat: "tell Judge to run fast in 5 minutes". The four judges already running on the deep dives were sent that request, and each of the 21 fast docs got its own judge on a seeded sample of 15 claims. Result: 18 PASS and 3 FAIL in round 1 (315 claims: 290 supported, 21 overstated, 4 unsupported); the three failing docs, all in `resource-management/`, were patched and passed in round 2 or 3. All 21 docs now have a final verdict of PASS on their sample. The per-doc table and the open wording fixes are in `research/cpp/fast-judge-2026-12-09/report.md`.

Judged deep dives finished so far: `templates-and-performance` (PASS 4.5) and `concurrency` (PASS 4.5); their reports are in the run folders. Neither is promoted to `knowledge/` yet.

After the rounds, V asked for the judges' wording fixes to be applied; they were, in 14 docs, and no judge has read those changes (see the end of the report above). The `functions-and-classes` deep dive also finished: PASS 4.5 in round 2.

## 10. Follow-ups after the merge (2026-12-09)

V asked in chat to promote the judged deep dives and to resolve the caveats left by sections 8 and 9, using Opus or Sonnet agents.

- **Rank rules:** 14 rules added (9 more followed, see the last bullet) to `frameworks/knowledge/tools/classify-source/source-ranks.json` for the C++ source hosts (Core Guidelines, the Google C++ guide, LLVM, Clang, clang-tidy, libc++, GCC and Abseil library docs at Rank 1; the isocpp.org FAQ at Rank 3; Abseil tips, Abseil "fast" pages, the LLVM blog and the two Microsoft blogs at Rank 4). The rules changed six rank labels in three docs (Abseil tips, Rank 1 to Rank 4) and one in `knowledge/performance/code-review/problem-classes-language-runtimes.md` (Core Guidelines, Rank 3 to Rank 1).
- **Deep dives promoted:** `templates-and-performance`, `concurrency`, `functions-and-classes` (PASS 4.5 each) and `resource-management` (PASS 4.25 in round 3) are in `knowledge/cpp/<subtopic>/<subtopic>-deep-dive.md`. The typed docs were not written from them, so they carry no `derived-from` links.
- **Pre-commit read-through:** 21 Sonnet agents, one per typed doc, checked `review-knowledge-doc` rows a, b, c, d, h, i and j. 11 docs needed nothing, 3 needed rank labels, 8 needed a small scope fix (an unscoped "never", "only" or "every" that the same doc contradicted).
- **Full judge round:** every typed doc was judged on all its claims, not a sample. All 21 pass after at most three rounds; see [full-judge-2026-12-09/report.md](full-judge-2026-12-09/report.md).
- **The three missing deep dives:** `error-handling` (PASS 4.5, one round), `style-guides` (PASS 4.75, round 2) and `undefined-behavior-and-safety` (PASS 4.25, round 2) ran as full orchestrator runs and are promoted beside the other four. Each run folder has a `report.md` with the warnings its PASS left in the doc and the rank rules its judge proposed (cppreference, eel.is, open-std.org papers, SEI CERT, Chromium, Firefox Source Docs and others); none of those rules was added.
- **Agents:** read-through and patches on Sonnet, judges on claude-opus-5-5, per V's instruction not to use Fable agents for this work.
- **Nine more rank rules (V approved in chat, 2026-12-09):** the rules the run reports proposed. cppreference at Rank 3; the eel.is rendering of the working draft, the SEI CERT C++ standard, GCC release notes, the Chromium style guide and Firefox Source Docs at Rank 1; WG21 papers at Rank 2 (the judges rated one paper Rank 1 and one Rank 2; the lower is taken); Red Hat Developer articles at Rank 4; blog.regehr.org at Rank 6. The rules changed 16 rank labels in 11 docs (cppreference from Rank 5 to Rank 3 in the typed docs, one draft page from 3 to 1, P2795R5 from 1 to 2); References were re-sorted by rank. No judge has read those label changes.

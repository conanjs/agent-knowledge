# Plan: C++ resource management (ownership, RAII, smart pointers, special members, move)

Written 2026-12-09 for V's request of 2026-12-09 (master plan: `research/cpp/research-plan.md`, run `resource-management`).

## Question

How should C++ code own and release resources, according to the C++ Core Guidelines, the Google C++ Style Guide and the related official sources (cppreference, Abseil Tips of the Week)? Covering: RAII (resource acquisition is initialization) and why the Core Guidelines build on it; owning versus non-owning pointers and references; `std::unique_ptr`, `std::shared_ptr`, `std::weak_ptr`, `std::make_unique`, `std::make_shared` and how smart pointers are passed to functions; the special member functions and the rules of zero, five and three; copy versus move, `std::move`, moved-from objects and copy elision; lifetime mistakes; and four misconceptions. Each rule keeps its guide, rule id, modal verb and stated reason.

The deep dive feeds three typed docs later: a concept (ownership and RAII), a reference (rule catalog: rule, guide, id, modal verb, what enforces it) and a how-to (choose how a function or class holds a resource).

## Sub-questions per profile

| Profile | Must find |
|---|---|
| `taxonomy` | The exact terms the guides and cppreference use, and which guide names which rule: RAII and "resource"; owner, owning and non-owning pointer, `gsl::owner<T>`; the special member functions (which six, which are implicitly declared, defaulted or deleted, and when); rule of zero, rule of three, rule of five (and "rule of four and a half" if a source names it); copy and move constructor and assignment, rvalue reference, xvalue, "moved-from" and "valid but unspecified state"; copy elision, RVO and NRVO (named return value optimization), guaranteed copy elision (C++17). For each term: the source that defines it, and the Core Guidelines section and rule ids (R.*, C.20–C.22, C.ctor, C.copy, C.move, F.7, F.26, F.27, I.11, ES.56) and the Google guide section that use it. |
| `ground-truth` | What each guide states, with rule id, modal verb and stated reason: Core Guidelines section R (R.1 RAII, R.3 raw pointer is non-owning, R.4 raw reference is non-owning, R.5 prefer scoped objects, R.10/R.11 no `malloc`/explicit `new`/`delete`, R.20–R.24 smart pointers and `weak_ptr` for cycles, R.30–R.37 smart-pointer parameters), C.20–C.22 (rule of zero, defining or deleting all, consistent defaults), C.ctor/C.copy/C.move rules including C.64/C.65 (moved-from state, self-move), F.7, F.26, F.27, I.11, ES.56 (`std::move`); the Google C++ Style Guide's "Ownership and Smart Pointers" and "Copyable and Movable Types" sections (what it prefers, permits and forbids, e.g. `std::shared_ptr` and `std::auto_ptr`); cppreference's definitions of `unique_ptr`, `shared_ptr`, `weak_ptr`, `make_unique`/`make_shared`, `std::move` (a cast, does not move) and copy elision, with the standard version each feature arrived in. |
| `practitioner` | How the rules are applied and enforced: Abseil Tips of the Week on `unique_ptr` and `make_unique`, `std::move`, moved-from objects, copy elision and pass-by-value, smart-pointer parameters (each tip's number and title confirmed by the worker); which clang-tidy checks enforce which rule (for example `cppcoreguidelines-owning-memory`, `cppcoreguidelines-special-member-functions`, `modernize-make-unique`, `modernize-make-shared`, `bugprone-use-after-move`, `performance-move-const-arg`), each check's documented behaviour and options; and which Core Guidelines "Enforcement" notes name a check. |
| `pitfall` | What people believe that is wrong, what it breaks and what to do instead, each from a source that says so: "`shared_ptr` is the safe default" (cost, unclear ownership, cycles leak); "raw pointers are always wrong" (R.3/R.4, F.7: raw `T*` and `T&` as non-owning are recommended); "`std::move` moves" (it is a cast; a `const` object is copied; moving a return value can block elision); "every class needs all five special members" (rule of zero, C.20). Plus lifetime mistakes as the guides and cppreference state them: dangling pointers and references (returning a pointer or reference to a local, F.43 if in scope of a source), `shared_ptr` cycles, use after move, R.37 (a pointer obtained from an aliased smart pointer), `make_shared` keeping the memory block alive while a `weak_ptr` exists, and passing `shared_ptr` by value where a reference or raw pointer would do. |

## Out of scope, and docs that cover part of it

- Class design and parameter passing in general (`in`/`out` parameters, `const`, interfaces, inheritance): the `cpp/functions-and-classes` run. This run keeps only the parameter rules that are about ownership (F.7, F.26, F.27, I.11, R.30–R.37).
- Exception safety (basic and strong guarantees, `noexcept` as a contract): the `cpp/error-handling` run. RAII's role in releasing on an exception is kept as far as the sources state it.
- Lifetime errors as undefined behaviour, the Lifetime profile, sanitizers and library hardening: the `cpp/undefined-behavior-and-safety` run. This run states the guides' rules against dangling and use after move, not how tools detect them at run time.
- Thread safety of `shared_ptr` reference counts and `std::atomic<std::shared_ptr>`: the `cpp/concurrency` run.
- Allocators, `std::pmr`, custom memory pools, intrusive reference counting, garbage collection.
- Already in `knowledge/`, linked from `## Related` and not repeated: `knowledge/rust/ownership/` (Rust's ownership, moves and drop, for comparison), `knowledge/rust/smart-pointers/` (`Box`, `Rc`, `Weak` and reference cycles, the Rust counterparts), `knowledge/rust/design-patterns/idioms-and-api-guidelines.md` (RAII guards in Rust). No C++ doc exists yet: `knowledge/cpp/` holds only empty indexes.

## Run settings

| Setting | Value |
|---|---|
| Doc `topic:` | `cpp/resource-management` (folder exists, empty index) |
| `MODE` | `full-verified` |
| `CAP` | 4 sources per profile |
| Probes | None: the harness has no C++ runtime (`c` is gcc, C only). Behaviour claims rest on the saved sources and the doc says so |
| Claim budget | At most 80 ✅ claims; the request is wide, so the core sections favour the rule ids named above over long examples |

### Seeds per profile (candidates, workers confirm each URL and its rank)

| Profile | Seeds |
|---|---|
| `taxonomy` | https://en.cppreference.com/w/cpp/language/raii; https://en.cppreference.com/w/cpp/language/rule_of_three; https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (R intro, C.ctor/C.copy/C.move intros, glossary) |
| `ground-truth` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (R, C.20–C.22, C.ctor, C.copy, C.move, F.7, F.26, F.27, I.11, ES.56); https://google.github.io/styleguide/cppguide.html (Ownership and Smart Pointers; Copyable and Movable Types); https://en.cppreference.com/w/cpp/memory/unique_ptr; https://en.cppreference.com/w/cpp/memory/shared_ptr |
| `practitioner` | https://abseil.io/tips/ (the index; tips on `unique_ptr`/`make_unique`, `std::move`, moved-from, copy elision, smart-pointer parameters); https://clang.llvm.org/extra/clang-tidy/checks/list.html (the checks named in the sub-question) |
| `pitfall` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (R.24, R.37, C.64, ES.56); https://en.cppreference.com/w/cpp/memory/weak_ptr; https://en.cppreference.com/w/cpp/utility/move; https://en.cppreference.com/w/cpp/language/copy_elision; https://abseil.io/tips/ (moved-from and `std::move` tips) |

Rules for every worker: the Core Guidelines are one very large page; save it once and search the saved text for the rule ids, quoting exact lines, never reading it whole. A page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it is listed in the report. None of these hosts has a rule in `source-ranks.json`, so they are tier B; the judge's ranks go into the report with proposed rules, none added.

## Token estimate

| Item | Tokens |
|---|---|
| 4 workers at CAP 4, about 135k each | about 540k |
| Judge, round 1, up to 80 claims at about 2.6k per claim | about 210k |
| Orchestrator (reading passages, writing the doc, scripts) | about 150k |
| **Total with one judge round** | **about 0.9M** |
| Up to 2 patch rounds, each a new judge (about 210k) | up to about 1.3M |

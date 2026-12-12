# Plan: C++ style guides compared, and enforcing a style

Run: `research/cpp/style-guides-2026-12-09` · written 2026-12-09 · status: awaiting V's approval (step 1 of the orchestrator)

## Question

What do the main public C++ style guides decide, where do they differ and why, and how is a style enforced?

The doc compares three main documents: the C++ Core Guidelines (guidelines on safety and design), the Google C++ Style Guide and the LLVM Coding Standards (project style guides). Chromium's and Mozilla's C++ style come in only where a comparison needs them (for example, where Chromium departs from the Google guide it builds on). For each guide the doc records what it decides on:

- naming;
- formatting and line length;
- headers and include order;
- which C++ standard it targets and which language features it allows: exceptions, RTTI (run-time type information), `auto`, lambdas, macros, namespaces, `using`;
- comments.

For each rule it also records the guide's stated goals and its own reason for the rule, with the modal verb kept. The doc then covers how a style is enforced with clang-format, clang-tidy and compiler warnings, and four misconceptions.

The deep dive will later be synthesized into three typed docs: a concept (what style guides decide), a reference (the guides side by side, rule by rule) and a how-to (enforce a style with clang-format and clang-tidy).

## Sub-questions per profile

| Profile | Sub-question: what the worker must find |
|---|---|
| `taxonomy` | The exact terms the sources use, and which tool or guide owns each one. Three groups of terms. (1) What each document calls itself and its parts: "guideline", "rule", "profile", "enforcement" in the Core Guidelines, its rule-id prefixes (`NL`, `SF`, `ES`, `E`, `C`, `R`, `P`, `In`); the sections of the Google guide and the LLVM Coding Standards. (2) clang-format terms: predefined styles (the `BasedOnStyle` values), `.clang-format` / `_clang-format` files, `-style=file`, style options for line length, include sorting and include categories. (3) clang-tidy terms: check, check group or module, the prefixes `cppcoreguidelines-`, `google-`, `llvm-`, `modernize-`, `readability-`, `.clang-tidy`, `Checks:`, `WarningsAsErrors`, `NOLINT`. Each term needs its defining line on an official page. |
| `ground-truth` | What each guide states, with its modal verb, its section or rule id and its stated reason, on these points: stated goals and scope of the guide; naming (types, functions, variables, constants, macros, files); formatting and line length; header files, include guards and include order; the C++ standard it targets; exceptions, RTTI, `auto`, lambdas, macros, namespaces (anonymous, `using namespace`, `using` aliases); comments. Sources: the Core Guidelines (intro and the `NL`, `SF` sections and the rules that touch these points), the Google C++ Style Guide, the LLVM Coding Standards, and Chromium's C++ style where it differs from Google. Each fact quotes the exact line. |
| `practitioner` | How a style is applied and enforced, from the tools' official docs: how clang-format picks a style (predefined styles, `BasedOnStyle`, `.clang-format` lookup, `-style`, `-fallback-style`, `// clang-format off`), which options control line length, include sorting and include grouping; how clang-tidy is configured and run (`-checks`, `.clang-tidy`, check groups, `--fix`, `NOLINT`, compile database), which check groups map to which guide; and which compiler warning flags a project turns on (`-Wall`, `-Wextra`, `-Werror` and their scope, as the GCC or Clang manual states). Behaviour claims rest on the docs; nothing is run. |
| `pitfall` | Four misconceptions, each with a source that refutes it in so many words, the harm of acting on it as the source states it, and what to do instead: (1) a style guide is only formatting; (2) one guide is "the standard" C++ style; (3) the Google guide suits every project; (4) the Core Guidelines are a style guide like the others. Also any further misconception the guides or tool docs name, such as a clang-tidy group enforcing a whole guide, or the stated cost of a rule (Google's own words on why it bans exceptions, for the comparison only). |

## Out of scope, and what already covers part of it

Out of scope (link only):
- The other six C++ subtopics, each with its own run. This run compares the guides and does not restate their individual design rules in depth: `knowledge/cpp/resource-management/`, `knowledge/cpp/functions-and-classes/`, `knowledge/cpp/error-handling/` (the full exceptions debate; here only each guide's decision and stated reason), `knowledge/cpp/undefined-behavior-and-safety/` (sanitizers, hardening, warnings as safety tools), `knowledge/cpp/concurrency/` and `knowledge/cpp/templates-and-performance/`.
- A C++ language course.
- Build systems (CMake, Bazel) beyond the compile database that clang-tidy needs.
- MISRA C++ and AUTOSAR, which are paywalled.
- One company's private style.

Docs in `knowledge/` that already cover part of it; the deep dive links to them instead of repeating them:
- `knowledge/cpp/index.md`, `knowledge/cpp/style-guides/index.md`: the topic and subtopic indexes, which hold no docs yet.
- `knowledge/code-documentation/doc-comments.md`: doc-comment standards in other languages. C++ comment rules are compared here; that doc gives the cross-language view.
- `knowledge/performance/code-review/problem-classes-language-runtimes.md`: already cites two clang-tidy `performance-` checks and Core Guidelines F.16.
- `knowledge/go/tooling/static-analysis-and-linters.md`, `knowledge/go/best-practices/code-style-and-naming.md`, `knowledge/rust/best-practices/lints-formatting-and-ci.md`, `knowledge/python/best-practices/idioms-and-style.md` (PEP 8 puts project consistency above the guide): the same questions in other languages, for comparison.
- `knowledge/software-roles/software-engineer/review-a-change.md`: in Google's code review guide, the style guide is the authority on style.

Terms already in the knowledge base: "check" and "check group" for clang-tidy (the performance doc uses `clang-tidy performance-for-range-copy`); "C++ Core Guidelines" with rule ids like `F.16`; "lint", "linter" and "formatter" in the Go and Rust docs.

## Settings

| Setting | Value |
|---|---|
| `topic:` | `cpp/style-guides` (the folder exists with an empty index) |
| `MODE` | `full-verified` |
| `CAP` | 4 sources per profile |
| Doc | `RUN/doc.md`, `deep-dive/v1`, `ranked-sources: true` |
| Probes | None. The harness has no C++ runtime (`c` is gcc 13.2.1, C only), so behaviour claims about clang-format, clang-tidy and compiler warnings rest on the saved official docs, and the doc says so |

### Seeds per profile

Seeds are candidates the workers must confirm (fetch, then rank). Every host is tier B: no `source-ranks.json` rule exists, so the judge ranks them. A page that refuses `fetch-source.mjs` is not retried and no archived copy is used; it is listed in the report. The Core Guidelines are one very large page: the worker saves it once and searches the saved text for the section it needs, quoting exact lines, and does not read it whole. One page is one source, whichever worker saves it.

| Profile | Seeds |
|---|---|
| `taxonomy` | https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (intro, section list, `NL`); https://clang.llvm.org/docs/ClangFormatStyleOptions.html (`BasedOnStyle`); https://clang.llvm.org/extra/clang-tidy/ (check groups) |
| `ground-truth` | https://google.github.io/styleguide/cppguide.html; https://llvm.org/docs/CodingStandards.html; https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines (`NL`, `SF` and the feature rules); https://chromium.googlesource.com/chromium/src/+/main/styleguide/c++/c++.md |
| `practitioner` | https://clang.llvm.org/docs/ClangFormat.html; https://clang.llvm.org/docs/ClangFormatStyleOptions.html; https://clang.llvm.org/extra/clang-tidy/; https://gcc.gnu.org/onlinedocs/gcc/Warning-Options.html (my addition, for compiler warnings; Clang's diagnostics reference is the alternative) |
| `pitfall` | The Core Guidelines intro (aims and non-aims); the Google guide's background and goals; the LLVM Coding Standards introduction; https://firefox-source-docs.mozilla.org/code-quality/coding-style/coding_style_cpp.html (Mozilla, my addition, unconfirmed URL: a project guide that adapts another guide) |

## Token estimate

| Part | Estimate |
|---|---|
| 4 workers at about 135k each (CAP 4) | about 540k |
| Orchestrator (reading passages, writing, scripts) | about 200k |
| Judge: at most 80 claims at about 2,600 tokens per claim = about 210k per round; 1 to 3 rounds | 210k to 630k |
| **Total** | **about 0.95M (one judge round) to 1.4M (three)** |

The master plan's software-roles runs averaged 0.8M (0.64M to 1.06M).

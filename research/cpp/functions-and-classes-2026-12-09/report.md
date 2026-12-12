# Run report: functions-and-classes (2026-12-09)

Orchestrator's report, saved by the caller.

- **Judge rounds:** round 1 FAIL, 4.25 (citations 5, rank compliance 5, factual grounding 3, structure 4): one wrong claim (the doc said the Core Guidelines use "sink" only as an example function name, but ES.56 also uses it as a term) and eight overstated claims (a dropped "normally", "try to", "can be", or an added "only"). Round 2 PASS, 4.5 (5, 5, 4, 4). Each round checked 72 of the doc's 80 claims (all of sections 1 to 5, a sample of section 6); all 72 checkable. The quote check found every judge quote in both rounds.
- **Tokens per agent:** taxonomy 63,314; ground-truth 87,370; practitioner 124,457; pitfall 118,845; judge round 1 189,676; judge round 2 196,750. Total for the agents the orchestrator started: 780,412 (its own usage not included).
- **Sources (all 25 tier B), judge's ranks, matching the doc's:**
  - Rank 1: Core Guidelines, Google style guide, LLVM Coding Standards, clang-tidy pages, GCC 15.2.0 manual.
  - Rank 3: the isocpp.org FAQ. Rank 4: Abseil tips, Raymond Chen's posts (The Old New Thing). Rank 6: Herb Sutter's blog, Fluent C++.
  - The Core Guidelines count as Rank 3 when cited for how the language behaves rather than for their own rules.
- **Proposed source-ranks.json rules (none added; V decides):**
  - Rank 1: `isocpp.github.io/CppCoreGuidelines/`, `google.github.io/styleguide/`, `llvm.org/docs/`, `clang.llvm.org/extra/clang-tidy/`, `gcc.gnu.org/onlinedocs/`.
  - Rank 3: `isocpp.org/wiki/faq/`. Rank 4: `abseil.io/tips/`, `devblogs.microsoft.com/oldnewthing/`. Rank 6: `herbsutter.com/`, `fluentcpp.com/`.
- **Terms:** none dropped. "sink" replaced with "will-move-from", the Core Guidelines' own name; the doc notes "sink" is colloquial.
- **Conflicts:** none open. Four settled by the higher-ranked source, losing side in section 6.2: deleting through a base pointer with a non-virtual destructor; when a destructor must be virtual; calling a pure virtual function from a constructor; the default way to pass an input parameter. The meaning of `const` under concurrency (FAQ against Sutter) is there too. Seven differences between the guides are in a table in section 6.3, each attributed to its guide.
- **Fetch failures and missing sources:** the Stack Overflow page on slicing returned HTTP 403 (not retried, no archived copy). No source shows a real failure caused by trivial getters and setters. No source covers MSVC warnings. The clang-tidy pages give fixes but no warning text.
- **Warnings left after the PASS:** section 3.3 writes "(N)RVO" as "named return value optimization", narrower than the tip's meaning. Section 4's examples are quoted from the pages, not run.
- **Not covered:** Core Guidelines I.23, I.24, C.4, C.122, C.126, C.127, Con.4, Enum.1, Enum.2, Enum.4, Enum.6, Enum.8; the Google guide's Function Overloading and Default Arguments sections; Clang warnings, `-Weffc++`, and the clang-tidy checks for top-level `const` parameters, `enum class` and non-private members.
- **Files:** `doc.md`, `plan.md`, `verdicts/round-1.json`, `verdicts/round-2.json`, `ledger/`.

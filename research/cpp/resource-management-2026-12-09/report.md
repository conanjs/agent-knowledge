# Run report: resource-management (2026-12-09)

Orchestrator's report, saved by the caller.

- **Verdicts by round** (80 of 80 claims checkable in rounds 2 and 3; 79 of 79 in round 1):
  - Round 1 FAIL, 4.0 (citations 5, ranks 4, facts 3, structure 4): one claim contradicted (the doc said the Core Guidelines name tools only in an appendix; their concurrency section names some too), one unsupported, 11 WARN.
  - Round 2 FAIL, 4.0 (5, 3, 4, 4): one unsettled conflict (KB-17) on the Tip #117 footnote, which is pre-C++17 and which the round-1 judge had asked for. Plus 2 WARN.
  - Round 3 PASS, 4.25 (5, 4, 4, 4): 78 claims hold, 2 WARN. The quote check found every judge quote in every round.
- **Tokens:** workers 83,827 (taxonomy) + 106,255 (ground-truth) + 126,172 (practitioner) + 114,468 (pitfall) = 430,722; judges 197,676 + 196,526 + 205,018 = 599,220. Total for the agents the orchestrator started: 1,029,942 (its own usage not included).
- **Sources (all 27 tier B), ranks confirmed by the judge:** Rank 1: Core Guidelines, Google guide, 7 clang-tidy pages, 2 eel.is pages, timsong-cpp N4659 [class.copy]. Rank 3: 7 cppreference pages. Rank 4: 6 Abseil tips, The Old New Thing. Rank 6: GotW #91 (herbsutter.com).
- **Proposed source-ranks.json rules (none added; V decides):**
  - Rank 1: `isocpp.github.io/CppCoreGuidelines/`, `google.github.io/styleguide/`, `clang.llvm.org/extra/clang-tidy/`.
  - Rank 3: `en.cppreference.com/w/` (a wiki with many editors, so maybe no rule).
  - Rank 4: `abseil.io/tips/`, `devblogs.microsoft.com/oldnewthing/`.
  - Possibly Rank 1: `eel.is/c++draft/` and `timsong-cpp.github.io/cppwp/` (each one person's unofficial rendering of the standard draft).
- **Terms:** none dropped or renamed. "default operations" (Core Guidelines) mapped to "special member functions" (cppreference); "rule of three" appears only on cppreference. No page refused the fetch.
- **Open conflicts:** marked in section 6: F.48 says `return std::move(local)` "always" prevents return value optimization, ES.56 says "on some compilers". Not marked (the judge's SOFT_WARN): C.21 against the Google guide on declaring all special members; both Rank 1, each stated with its source.
- **WARNs left after the PASS:** section 3.6 states the C++17 prvalue claim generally (cppreference says "sometimes"); section 4.5 states Tip #117's storage sharing without its "not required" footnote; the Summary's unmarked "a moved-from object must be left valid" (C.64 says "should"); section 4's examples are quoted code, not compiled runs.
- **Left out:** the `make_shared` and `weak_ptr` versions and a version label on N4659; any `-Wpessimizing-move` warning; no source refutes "shared_ptr is the safe default" in those words. Cut for the 80-claim cap: C.66, R.12, C.33, C.67, `rvalue-reference-param-not-moved`, the cppreference note on what RAII does not cover, `make_shared` versus `new` exception safety beyond R.22/R.23.
- **Not covered (sibling runs):** general parameter passing, exception-safety guarantees, undefined behaviour and sanitizers, `shared_ptr` thread safety, allocators and `std::pmr`.
- **Run notes:** the practitioner worker may have overwritten other workers' scratchpad files (all four ledgers still passed the check). Parallel fetches dropped a `sources.json` entry for an unused page. The round-1 judge received the main session's speed request (relayed from V), which the orchestrator did not send.
- **Files:** `doc.md`, `plan.md`, `verdicts/round-1.json` to `round-3.json`, `ledger/`.

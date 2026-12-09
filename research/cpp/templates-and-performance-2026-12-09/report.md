# Run report: templates-and-performance (2026-12-09)

Orchestrator's report, saved by the caller.

- **Verdict, round 1:** PASS, overall score 4.5 (citation integrity 5, rank compliance 5, factual grounding 4, Diataxis rigor 4). All 80 claims checkable: 73 supported, 6 overstated (WARN), 1 SOFT_WARN. No patches. No probes: the harness has no C++ runtime; the doc says nothing was run.
- **Tokens per agent:** taxonomy 85,858; ground-truth 109,844; practitioner 98,695; pitfall 104,278; judge 173,882. Total for the agents the orchestrator started: 572,557 (its own usage not included).
- **Sources (all tier B), with the judge's ranks:**
  - Rank 1: C++ Core Guidelines, Google C++ Style Guide, LLVM Coding Standards, LLVM Programmer's Manual, two clang-tidy check pages (each for its own project's rules only).
  - Rank 3: four cppreference pages (constexpr, constraints, copy_elision, inline) and eel.is/c++draft/stmt.if (a third-party rendering of the working draft; lowered from the worker's Rank 1).
  - Rank 4: Abseil tips #77 and #232, Abseil Performance Hints, Red Hat Developer (2019), Microsoft C++ Team Blog (2021).
- **Proposed source-ranks.json rules (none added; V decides):**
  - Rank 1: `isocpp.github.io/CppCoreGuidelines/`, `google.github.io/styleguide/`, `llvm.org/docs/`, `clang.llvm.org/extra/clang-tidy/`.
  - Rank 4: `abseil.io/tips/`, `abseil.io/fast/`, `devblogs.microsoft.com/cppblog/`, `developers.redhat.com/blog/`.
  - Not proposed: cppreference (openly edited wiki), eel.is (third party).
- **Open conflict:** Core Guidelines F.48 says `return std::move(local)` is "always a pessimization"; ES.56 says it interferes with return value optimization only "on some compilers". Marked open in section 6.6.
- **Conflicts settled by rank:** the Red Hat post's claim that C++17 made named return value optimization mandatory loses to cppreference; Abseil Hints' "simple now, profile later is often wrong" is kept below Per.1 and Per.2.
- **WARNs left unpatched (a PASS freezes the claims):** six dropped qualifiers: the `inline` row ("for non-static"), T.120 ("there are real-world examples"), F.5 ("and can be declared out of line"), Per.4 to Per.6 ("necessarily", "help"), the Google concepts row ("In general", "when equivalent ones exist"), the LLVM `std::endl` row ("probably"). SOFT_WARN: section 6.5 puts a paraphrase of Abseil Hints in quotation marks.
- **Left out for want of a source:** extern templates and explicit instantiation; a quoted date for `if constexpr`; `consteval`/`constinit` examples; any measured `std::list`-versus-`std::vector` figure; three clang-tidy check pages; Abseil container tips #136 and #144.
- **Other notes:** the Google guide has no "Inline Functions" section any more ("Defining Functions in Header Files" is used). The practitioner worker counted four Abseil pages followed from the index as seeds (8 sources against a cap of 4; kept). Parallel fetches can drop entries from sources.json; restored with `--refresh`, final ledger check passed. The validator was not re-run on the doc after its front matter changed to verified.
- **Files:** `doc.md`, `plan.md`, `verdicts/round-1.json`, `ledger/`.

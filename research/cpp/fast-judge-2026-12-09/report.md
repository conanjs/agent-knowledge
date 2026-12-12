# Fast judge rounds on the 21 C++ docs (2026-12-09)

V asked in chat: "tell Judge to run fast in 5 minutes". Each doc got its own `knowledge-judge` (claude-opus-5-5, prompt af565c2), which checked a seeded sample of 15 of the doc's ✅ claims (`evaluate-research.mjs stage1 --sample 15 --seed 20261209`) against the saved pages. Each judge took 94 to 189 seconds.

- **Round 1:** 18 PASS, 3 FAIL. 315 claims checked: 290 supported, 21 overstated (a qualifier of the source dropped), 4 unsupported (the sentence cited the wrong page or only one of two pages).
- **Patches:** the three failing docs (all in `resource-management/`) were patched with the judge's own instructions and judged again with the patched claims forced into the sample. Two passed in round 2, the third in round 3.
- **Not patched:** the overstated claims in docs that passed (a PASS freezes the claims). They are listed below for V to decide.
- **Limit:** a sample of 15 covers about 17% of the 1,821 claims. At the sampled rate (21 of 315, about 7%), roughly 100 unsampled claims may also have dropped a qualifier.

| Subtopic | Doc | Rounds | Final | Score | Sampled claims: supported / overstated / unsupported (last round) |
|---|---|---|---|---|---|
| concurrency | concurrency-rules-and-facilities | 1 | PASS | 4.75 | 15 / 0 / 0 |
| concurrency | data-races-and-shared-state | 1 | PASS | 4.75 | 15 / 0 / 0 |
| concurrency | protect-shared-state-with-a-mutex | 1 | PASS | 4.5 | 12 / 3 / 0 |
| error-handling | choose-how-a-function-reports-failure | 1 | PASS | 4.75 | 15 / 0 / 0 |
| error-handling | error-handling-rules | 1 | PASS | 4.5 | 13 / 2 / 0 |
| error-handling | error-reporting-models-and-exception-safety | 1 | PASS | 4.75 | 15 / 0 / 0 |
| functions-and-classes | choose-how-to-pass-and-return-a-value | 1 | PASS | 4.75 | 14 / 1 / 0 |
| functions-and-classes | function-and-class-rules | 1 | PASS | 4.75 | 15 / 0 / 0 |
| functions-and-classes | interfaces-and-invariants | 1 | PASS | 4.5 | 14 / 1 / 0 |
| resource-management | choose-how-to-hold-a-resource | 2 | PASS | 4.75 | 15 / 0 / 0 |
| resource-management | ownership-and-raii | 2 | PASS | 4.5 | 15 / 1 / 0 |
| resource-management | smart-pointers-and-special-members | 3 | PASS | 4.75 | 16 / 0 / 0 |
| style-guides | enforce-a-style-with-clang-format-and-clang-tidy | 1 | PASS | 4.5 | 13 / 2 / 0 |
| style-guides | style-guide-comparison | 1 | PASS | 4.5 | 14 / 1 / 0 |
| style-guides | what-style-guides-decide | 1 | PASS | 4.75 | 15 / 0 / 0 |
| templates-and-performance | constrain-a-template-with-a-concept | 1 | PASS | 4.75 | 15 / 0 / 0 |
| templates-and-performance | generic-code-with-concepts-and-constexpr | 1 | PASS | 4.25 | 14 / 1 / 0 |
| templates-and-performance | template-constexpr-and-performance-rules | 1 | PASS | 4.5 | 12 / 3 / 0 |
| undefined-behavior-and-safety | kinds-of-undefined-behavior-and-what-catches-them | 1 | PASS | 4.5 | 14 / 1 / 0 |
| undefined-behavior-and-safety | turn-on-warnings-sanitizers-and-hardening | 1 | PASS | 4.75 | 15 / 0 / 0 |
| undefined-behavior-and-safety | what-undefined-behavior-is | 1 | PASS | 4.5 | 12 / 3 / 0 |

## Open patch instructions (last round of each doc)

The judge's words. "Optional" ones ask for a real run, which decision D4 rules out.

### concurrency/concurrency-rules-and-facilities

- **## Takeaways:** Either trim Takeaways to advice that points to the Catalog rows, or mark its factual statements (the list CP.3, CP.4, CP.31, CP.32, CP.40, CP.41, CP.60, CP.61 with '???' enforcement) with a check mark and [^cg].
- **## Lookup notes:** Optional: label the Abseil deadlock-detector note as an open question within one source (the two passages, overview paragraph and Deadlock Detection section of [^absl], may both hold if the flag defaults to non-zero in debug builds; the page does not give the flag's default).

### concurrency/data-races-and-shared-state

- **## Worked example:** Optional: add one recorded run of the racy get_id() under ThreadSanitizer (compiler, flags, version, and the TSan report excerpt) next to the hand trace, so the role-4 section holds a real input and output; keep the 'not a guaranteed outcome' caveat, citing [^tsan] for what TSan reports.

### concurrency/protect-shared-state-with-a-mutex

- **## Troubleshooting:** Row 'A thread hangs inside a callback...': change 'and then the object's invariant must hold before the call' to 'and if the callback, as is likely, operates on the object, its invariant must hold before the call' [^cg] (CP.22, second example).
- **## Troubleshooting:** Row '-Wthread-safety says a mutex is not held...': change 'it goes on the function definition, not the declaration' to 'the page says it should be placed on the function definition (in the .cc/.cpp file), not on the declaration in the header, because it is not part of the function's interface' [^tsa].
- **## Troubleshooting:** Abseil bullet on deadlock detection: add the condition, e.g. '`absl::Mutex` has its own deadlock detector, enabled only in debug builds with `-synch_deadlock_detection` non-zero: it keeps an acquired-before graph and reports a cycle' [^absl] (Deadlock Detection section).
- **## Steps:** Optional: compile and run the JobQueue/Counter examples (with -Wthread-safety and -fsanitize=thread) and record the real output, with compiler version, so the doc holds at least one observed run.

### error-handling/choose-how-a-function-reports-failure

- **## References:** Change the isocpp.org FAQ entry's "Rank 1" to "Rank 3": it is a curated FAQ (authoritative secondary), not a spec or a project's own docs. Its citations stay valid in Steps (role 3) and Troubleshooting (role 6).
- **## Verify:** Run at least one listed clang-tidy check on a small sample (for example a file with an empty catch block for bugprone-empty-catch) and record the command, tool version and the warning it prints, or say plainly that this section is a checklist, not a worked run.

### error-handling/error-handling-rules

- **## Lookup notes:** In the second bullet, write "E.25–E.27 are written for them (simulate RAII, fail fast, use error codes systematically), and E.28 adds a general rule to avoid global error state such as errno" [^cg].
- **## Lookup notes:** In the 'Assertions vanish in release builds' bullet, replace "`reportFatalInternalError` is the LLVM tool for reporting" with "`reportFatalInternalError` can be used to report" [^llvm-pm].
- **## Takeaways:** Cite [^google] after "the Google guide also believes move constructors should not throw except on allocation failure" (the guide's noexcept section, "we believe move constructors should not throw except due to allocation failure").

### error-handling/error-reporting-models-and-exception-safety

- **## Worked example:** Optionally add a real run of f1/f3 with i = 5 (for example under a leak checker such as AddressSanitizer's LeakSanitizer) with the exact output and compiler version, cited as a probe, so the section shows inputs and observed outputs rather than a trace.

### functions-and-classes/choose-how-to-pass-and-return-a-value

- **## Steps:** Step 11, tip 117 bullet: after 'the copy is elided and the string is only moved once' add 'in practice: the tip notes the compiler is not strictly required to elide the copy, but that a compiler which does not is extremely unlikely' ✅[^tip117].

### functions-and-classes/function-and-class-rules

- **## Lookup notes:** Optional: add a small decision table (point of disagreement | Core Guidelines | Google | LLVM | pick when) summarizing the bullets, keeping each cell's existing citation ([^cg], [^google], [^llvm]).

### functions-and-classes/interfaces-and-invariants

- **## Trade-offs:** In the Google factory/Init() row, Costs cell: change 'A failed constructor without a signal leaves an object in an unusual state that needs an `IsValid()`-style check' to 'A constructor whose work fails may leave an object in an unusual state that needs an `IsValid()`-style check', per [^google] Doing Work in Constructors, Cons ('so it may be an unusual state requiring a bool IsValid() ...').
- **## Worked example:** Optionally compile and run the TemperatureRange example (with a pinned compiler version) and show its actual output, or keep the 'Illustrative, not run' label; no ✅ claim depends on it.

### resource-management/choose-how-to-hold-a-resource

- **## References:** Change the [^tip55] entry's 'Rank 1' to 'Rank 4' (Abseil engineering tip on std::unique_ptr name counting, not Abseil's own API).
- **## Verify:** Optionally run the five commands on the Steps example (or a small widget.cpp) and record the actual output with tool versions, so the section shows observed results rather than documented expectations.

### resource-management/ownership-and-raii

- **## Trade-offs:** In the shared_ptr row, Costs cell, change 'cycles that are never freed' to 'with cyclic references, objects that may never be deleted' to match the Google guide's Cons ([^google]).
- **## Verification status:** Recount the ✅ marks and correct 'Verified: 95 claims' (the sampler found 96).

### resource-management/smart-pointers-and-special-members

- **## Lookup notes:** Optional: add a small decision table (situation, Core Guidelines rule, Google rule, which to cite) for the declare-all-five vs permitted-not-required difference, citing [^cg] C.21 and [^google] Copyable and Movable Types.

### style-guides/enforce-a-style-with-clang-format-and-clang-tidy

- **## Summary:** Reword the last TL;DR sentence so the clang-format half matches [^cf]: e.g. 'clang-tidy prints the configuration used for a given file with --dump-config ✅[^tidy]; clang-format's --dump-config dumps its configuration options to standard output ✅[^cf].' Drop or mark ⚠️ the claim that clang-format's dump shows the file actually picked up, unless a cited page states it.
- **## Troubleshooting:** In the clang-tidy-diff.py row's Fix cell, write 'Consider running clang-tidy on the whole affected files or the whole project with run-clang-tidy.py, especially before merging significant changes ✅[^tidy]'.
- **## Verify:** Optionally add real runs (command, input file, captured output with tool version) for at least --dump-config and --dry-run --Werror, or relabel the table as expected results from the documented help text.

### style-guides/style-guide-comparison

- **## Catalog:** In the Captures row, Core Guidelines cell, replace "Reason: references to locals should not outlive their scope" with "F.52's reason: efficiency and correctness. F.53's reason: pointers and references to locals should not outlive their scope", citing [^cg] (F.52 and F.53 Reason paragraphs).

### style-guides/what-style-guides-decide

- **## Worked example:** Optional: show the result as a concrete artifact (the same failing-open function declared under each guide, with its error path), as the Mental model does for names, so the section holds an input and an output rather than restated rules.

### templates-and-performance/constrain-a-template-with-a-concept

- **## Verify:** Optional: compile the example block (e.g. with a C++20 compiler) and record the command, compiler version and observed output, including one deliberately failing static_assert, so the section shows a real run; keep the T.150 citation [^cg] for the rule itself.

### templates-and-performance/generic-code-with-concepts-and-constexpr

- **## Edge cases:** In the 'Two overloads with different constraints' row, change 'T.23: the compiler determines refinement from the sets of required operations' to 'T.23: the compiler can determine refinement based on the sets of required operations' ([^cg], T.23).
- **## Trade-offs:** Mark the three rows where the guides differ (and the 'Semantic requirements' row in Edge cases) with '⚖️ open conflict', keeping each side's source and rank ([^cg] Rank 1, [^google] Rank 1, each for its own rules).
- **## How it works:** Optional: shorten the rule-by-rule lists toward the mechanism (what a concept check does at instantiation, what forces compile-time evaluation) and leave the full catalog to template-constexpr-and-performance-rules.md.

### templates-and-performance/template-constexpr-and-performance-rules

- **## Scope:** Change '`modernize-` checks that advocate modern language constructs' to '`modernize-` "Checks that advocate usage of modern (currently “modern” means “C++11”) language constructs"' per [^tidy].
- **### Templates: interfaces and definitions (Core Guidelines T.40 to T.69):** In the T.40 row's reason, change 'They carry more information' to 'They can carry more information', and optionally add the note that the performance argument depends on compiler and optimizer technology, per [^cg].
- **### Small performance habits (LLVM and Google):** In the 'Avoid std::endl' row's reason, change 'most of the time there is no reason to flush' to 'most of the time you probably have no reason to flush', per [^llvm-cs].

### undefined-behavior-and-safety/kinds-of-undefined-behavior-and-what-catches-them

- **## Catalog:** In the Uninitialized read row, reword the -Wmaybe-uninitialized cell to: 'for an object with automatic or allocated storage, some paths to a use initialize it and others do not, and the compiler cannot prove the uninitialized paths are not executed' [^gcc] (GCC Warning Options, -Wmaybe-uninitialized).
- **## Lookup notes:** Optionally move the clang-tidy check names and the three-profile split into the Catalog, keeping Lookup notes for pitfalls and conflicts.

### undefined-behavior-and-safety/what-undefined-behavior-is

- **## Problem:** Restore the qualifier: write 'Many seemingly reasonable things in C have undefined behaviour ... any UB in C gives the implementation license ...', and add that the post says C++ 'directly inherited plenty of issues' from C [^llvm-blog].
- **## Takeaways:** Replace 'pointer arithmetic and array indexing' as banned constructs with 'pointer arithmetic and indexing arrays with non-constant expressions (Bounds.2 allows only constant-expression indexes)', keeping 'the primary sources of bounds violations: pointer arithmetic and array indexing' as the guidelines' wording [^cg].
- **## Edge cases:** In the 'UB inside a constant expression' row, write 'explicitly specified as undefined in Clause [intro] through Clause [cpp]' as the draft does [^std-defs], or drop the 'core-language' label.
- **## Worked example:** Optionally add a probe that compiles and runs exists_in_table(7) with a named compiler version and flags, and report the observed output with that version; keep the cppreference quote as the cited expectation.


## Fixes applied after the rounds (2026-12-09)

V said in chat: "Apply the fixes and complete it fastly". One agent per doc applied the wording, citation and rank-label instructions above in 14 docs, re-reading each passage in the saved page first. Instructions that ask for a real run or a section restructure were skipped, and no "⚖️ open conflict" marker was added. The two `resource-management` docs patched in rounds 2 and 3 are not in this batch, except one more wording fix in `ownership-and-raii.md`.

No judge has read these changes: each doc's verdict above is for the text before them.

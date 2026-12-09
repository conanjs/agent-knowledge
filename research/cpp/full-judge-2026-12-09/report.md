# Full judge rounds on the 21 C++ docs (2026-12-09)

V asked in chat to resolve the caveats of the fast pass: the wording fixes were not re-judged, and each PASS covered only a 15-claim sample. Each doc got its own `knowledge-judge` (claude-opus-5-5, prompt af565c2) with no claim sample: the judge's own coverage rule applied (every claim in the Summary and roles 1 to 5, and either all or a fixed-step sample of role 6, the Troubleshooting / Lookup notes / Edge cases sections). Before the round, 21 Sonnet agents did the `review-knowledge-doc` read-through (rows a, b, c, d, h, i, j) of every doc and fixed the rank labels that the new `source-ranks.json` rules changed.

- **Round 1:** 17 PASS, 4 FAIL. 1628 claims checked: 1570 supported, 51 overstated (a qualifier of the source dropped), 7 unsupported (the sentence cited the wrong page or only one of two pages).
- **The four FAILs:** `what-undefined-behavior-is` (two unsupported claims), `error-handling-rules` (a Takeaways sentence cited only the Google guide for Core Guidelines rules), `choose-how-a-function-reports-failure` (a same-rank conflict, assert versus throw for an unmet precondition, stated as settled), `kinds-of-undefined-behavior-and-what-catches-them` (the Summary's opening sentence was not on the cited page).
- **Patches:** Sonnet agents applied every judge instruction that changes wording, a citation, a cross-reference or adds a "⚖️ open conflict" note, in all 21 docs (passing docs too). The four failing docs were judged again: three passed in round 2, `what-undefined-behavior-is` in round 3 (round 2 found all claims supported but a Rank 5 wording stated against the Rank 1 draft).
- **Not applied:** instructions to compile and run an example or a command (nothing was run; the docs keep their "illustrative, not run" labels), and instructions to restructure a section or remove repetition between Takeaways and other sections.
- **Limit:** the wording patches made after a doc's last judge round (round 1 for the 17 docs that passed at once, round 2 or 3 for the other four) were not judged again. Each replaces a sentence with the judge's own wording, which quotes the saved page.
- **Quote check:** `evaluate-research.mjs quotes` on the round-1 verdicts reported 6 judge quotes as missing in 4 docs; all 6 are in the saved pages and differ only by letter case or line breaks (checked with grep).

| Subtopic | Doc | Rounds | Final | Score | Last round: claims checked / supported / overstated / unsupported | Round 1 |
|---|---|---|---|---|---|---|
| concurrency | concurrency-rules-and-facilities | 1 | PASS | 4.25 | 106 / 104 / 2 / 0 | PASS 4.25 |
| concurrency | data-races-and-shared-state | 1 | PASS | 4.5 | 60 / 57 / 3 / 0 | PASS 4.5 |
| concurrency | protect-shared-state-with-a-mutex | 1 | PASS | 4.5 | 57 / 56 / 1 / 0 | PASS 4.5 |
| error-handling | choose-how-a-function-reports-failure | 2 | PASS | 4.5 | 85 / 83 / 2 / 0 | FAIL 4.0 |
| error-handling | error-handling-rules | 2 | PASS | 4.5 | 81 / 80 / 1 / 0 | FAIL 4.25 |
| error-handling | error-reporting-models-and-exception-safety | 1 | PASS | 4.5 | 62 / 59 / 3 / 0 | PASS 4.5 |
| functions-and-classes | choose-how-to-pass-and-return-a-value | 1 | PASS | 4.5 | 77 / 75 / 2 / 0 | PASS 4.5 |
| functions-and-classes | function-and-class-rules | 1 | PASS | 4.5 | 141 / 139 / 1 / 1 | PASS 4.5 |
| functions-and-classes | interfaces-and-invariants | 1 | PASS | 4.5 | 67 / 64 / 2 / 1 | PASS 4.5 |
| resource-management | choose-how-to-hold-a-resource | 1 | PASS | 4.5 | 68 / 64 / 4 / 0 | PASS 4.5 |
| resource-management | ownership-and-raii | 1 | PASS | 4.5 | 70 / 66 / 4 / 0 | PASS 4.5 |
| resource-management | smart-pointers-and-special-members | 1 | PASS | 4.5 | 87 / 84 / 3 / 0 | PASS 4.5 |
| style-guides | enforce-a-style-with-clang-format-and-clang-tidy | 1 | PASS | 4.75 | 58 / 58 / 0 / 0 | PASS 4.75 |
| style-guides | style-guide-comparison | 1 | PASS | 4.5 | 100 / 96 / 4 / 0 | PASS 4.5 |
| style-guides | what-style-guides-decide | 1 | PASS | 4.5 | 68 / 67 / 1 / 0 | PASS 4.5 |
| templates-and-performance | constrain-a-template-with-a-concept | 1 | PASS | 4.5 | 51 / 50 / 1 / 0 | PASS 4.5 |
| templates-and-performance | generic-code-with-concepts-and-constexpr | 1 | PASS | 4.25 | 78 / 74 / 3 / 1 | PASS 4.25 |
| templates-and-performance | template-constexpr-and-performance-rules | 1 | PASS | 4.5 | 96 / 95 / 1 / 0 | PASS 4.5 |
| undefined-behavior-and-safety | kinds-of-undefined-behavior-and-what-catches-them | 2 | PASS | 4.75 | 100 / 100 / 0 / 0 | FAIL 4.25 |
| undefined-behavior-and-safety | turn-on-warnings-sanitizers-and-hardening | 1 | PASS | 4.5 | 62 / 59 / 3 / 0 | PASS 4.5 |
| undefined-behavior-and-safety | what-undefined-behavior-is | 3 | PASS | 4.75 | 73 / 72 / 1 / 0 | FAIL 4.0 |

Verdict files: `<subtopic>/<doc>/verdicts/round-N.json` in this folder, with each round's input beside it.

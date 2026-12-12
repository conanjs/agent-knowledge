# Run report: QA and QC deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks and edits follow.

## Orchestrator's report (2026-12-09)

1. **Verdict:** round 1 PASS, 4.25 (citation integrity 5, rank compliance 4, factual grounding 4, Diátaxis rigor 4). 76 claims (78 ✅ marks); the judge checked 68 (all 47 in Summary and §1–5, 21 of 29 in §6), all checkable; 67 entail, 1 overstates. No patch round.
2. **Tokens of the agents it started:** taxonomy 119,281; ground-truth 115,348; practitioner 108,235; pitfall 83,579; judge 183,921; 610,364 in all.
3. **Warnings left:** §3.6 drops DORA's "typically" (builds "typically made available" for manual testing); §4.5 cites Lisa Crispin's blog, judge Rank 6, References said Rank 1; Vocke's Practical Test Pyramid judge Rank 6, not 4, so §6.6 "separate QA team" is not a tie and DORA governs; §4 has no worked example applying a test plan, exit criteria or defect report to a real case.
4. **Tier B ranks the judge gave:** Rank 1: seven ISTQB pages on tbok.istqb.org, two DDaT role pages, BSI, the GitLab handbook. Rank 3: EU Agency for Railways glossary export (copy of ISO 9000:2015 entries), Software Engineering at Google on abseil.io. Rank 4: DORA, Thoughtworks, Atlassian. Rank 6: Crispin, Vocke, Fowler's Test Coverage. Proposed rules (none added): `tbok.istqb.org/` 1; `ddat-capability-framework.service.gov.uk/` 1; `abseil.io/resources/swe-book/` 3; `dora.dev/` 4.
5. **Terms:** none dropped. "Usability" is "interaction capability" and "portability" is "flexibility" in ISO/IEC 25010:2023; every ISO definition labelled ISO 9000:2015 because BSI says ISO 9000:2026 replaced it and modified some definitions.
6. **Conflicts:** open: separate QA team in a cross-functional team (see 3); "quality assurance" vs "quality assistance". Not contradictions: ISO vs ISTQB definitions of quality, QA, QC, defect; CTFL vs DDaT on whole-team ownership and who coordinates QA (§6.6).
7. **Quote check:** every judge quote found.
8. **Pages cited from outside the workers' fact lists:** CTFL chapter 2, the testing principles, §5.5 defect management (saved by ground-truth, left out of its kept sources by the 2-per-site limit; the orchestrator read the passages).
9. **Left out for want of a source:** a harm from the QA/QC/tester naming itself (§6.5 says none given); how teams write a test strategy, with outcomes; release-readiness figures; defect escape rates; root-cause analysis outcomes. Not covered: ISO 9000:2026 text; ISO's own 25010 pages and 2023 sub-characteristics (iso.org 403); ISO/IEC/IEEE 29119; the DDaT test manager page.

## Caller's checks and edits (2026-12-09)

- `verdicts/round-1.json` final: PASS. Tokens: orchestrator's own 206,765; with its agents, 817,129. Wall clock about 36 minutes.
- **Edits after the PASS** (the judged version is kept as `doc.round1-pass.md`): the Crispin and Vocke References entries relabelled Rank 6 as the judge rated them and moved to the end; §6.6's first conflict rewritten from `⚖️ open conflict` to an arbitrated conflict in which DORA (Rank 4) governs and Vocke (Rank 6) is kept as the lower-ranked view (KB-17). Each claim keeps its wording and footnote; only the arbitration label and one connecting sentence changed. No judge has seen this edit.
- Promoted to `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` with an index row. Validator: one warning, KB-15 (Crispin, Rank 6, in §4 Worked examples).

# Run report: software engineer deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks and edits follow.

## Orchestrator's report (2026-12-09)

1. **Verdicts:** round 1 FAIL, 4.25 (citation 5, rank 5, grounding 3, Diátaxis 4): two expansions not on the cited pages ("Standard Occupational Classification" where BLS says only "SOC Code"; "mean time to restore" where DORA says only "MTTR"), plus seven overstatements, all patched. Round 2 PASS, 4.5 (5, 5, 4, 4). 69 claims checked, all checkable, both rounds. 77 claims, 16 sources. `status: verified`, `last-verified: 2026-12-09`.
2. **Warnings left after the PASS:** §2.2 calls "Programming and build" DDaT's "core" skill (not on the page); §3.2 leaves out that Google suggests a meeting only when consensus is "especially difficult"; the Summary's "programming integrated over time" points to §1, which lacks the phrase; some unmarked sentences in §6.
3. **Tokens of the agents it started:** taxonomy 77,935; ground-truth 95,376; practitioner 67,031; pitfall 89,907; judge round 1 173,826; judge round 2 180,134; 684,209 in all.
4. **Tier B ranks the judge gave (all 16 tier B):** Rank 1: SWEBOK page, SEVOCAB (ISO/IEC/IEEE 24765 online), DDaT role page, Code of Ethics (computer.org), three SFIA pages, BLS handbook page, Google's code review standard, DORA's metrics guide and continuous integration page. Rank 4: chapters 1, 7, 9 of Software Engineering at Google; SEI blog on 10x programmers. Rank 6: the SPACE article (ACM pages 403; read from a third-party reader copy, §6 only). Proposed rules (none added): `sfia-online.org/` 1, `dora.dev/` 1, `google.github.io/eng-practices/` 1, `ddat-capability-framework.service.gov.uk/` 1, `abseil.io/resources/swe-book/` 4.
5. **Terms:** none dropped; SFIA's "Follow … Set strategy" are guiding phrases of numbered levels 1–7, not level names.
6. **Conflicts:** open (§6.10): DDaT and BLS, both Rank 1, disagree on whether writing code is the developer's primary job. Not a conflict (§6.11): two definitions of software engineering are senses (1) and (2) of one vocabulary entry.
7. **Quote check:** every judge quote found (11 then 2).
8. **Left out for want of a saved source:** SWEBOK's own definition text (PDF not saved; the doc uses the vocabulary definition sourced to ISO/IEC TR 19759); "Version 5.2" of the Code (page shows only 1999); that no official vocabulary defines "software engineer" (absence, not a quote); a stated harm of "seniority equals years" (§6.4: none named); McConnell's "Origins of 10x" (cut by the cap); the report year of DORA's fifth metric. Not covered: Google's review-speed, small-CL and what-to-look-for pages; DORA version-control and test-automation capability pages; ISCO-08; SFIA per-level attribute pages; SWE-at-Google testing and productivity results.
9. **Plan approval:** step 2 began on the caller's relayed "APPROVED: yes" (V's chat approval of the master plan, "I accepted. Complete them").

## Caller's checks and edits (2026-12-09)

- Verdicts: round 1 FAIL, round 2 PASS. Tokens: orchestrator's own 237,662; with its agents, 921,871. Wall clock about 40 minutes.
- **Edits after the PASS** (judged version kept as `doc.round2-pass.md`): §2.2 "core" removed; §3.2 meeting suggestion now carries "when consensus is especially difficult". Both make a claim say less, matching its passage. No judge has seen them.
- Promoted to `knowledge/software-roles/software-engineer/software-engineer-deep-dive.md` with an index row; validator reports no finding on it.

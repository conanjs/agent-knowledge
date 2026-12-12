# Run report: project risk, baselines and PMI (T-209)

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks and edits follow.

## Orchestrator's report (2026-12-09)

1. **Verdict:** round 1 PASS, 4.5 (citations 5, ranks 5, grounding 4, structure 4). 78 claims; the judge checked 70 (all 47 in §1–5, 23 of 31 in §6), all checkable: 64 entail, 6 overstate. Probe harness exited 3 (no Docker); no probes in the doc. Only the front matter changed after the PASS.
2. **PMI gap:** every pmi.org page refused the fetch, and web.archive.org answered every request with HTTP 429 (too many requests), although V had approved archived copies. Part (a) of the request (PMBOK principles and performance domains, Talent Triangle, Agile Practice Guide roles, PMI's risk-response names) is not covered.
3. **Tokens of the agents it started:** taxonomy 95,736; ground-truth 87,595; practitioner 125,007; pitfall 84,880; judge 180,118; 573,336 in all.
4. **Tier B ranks the judge gave:** Rank 1: Orange Book, functional standards common glossary, GovS 002 publication page, NISTA Gate 2 workbook, Charity Commission CC26, two Victorian Government toolkit pages. Rank 4: GAO-08-925, NAO lessons-learned page. Proposed rules (none added): `gov.uk/government/publications/orange-book/` 1, `gov.uk/government/publications/functional-standards-common-glossary/` 1, `gao.gov/assets/` 4, `nao.org.uk/reports/` 4.
5. **Terms:** dropped (Wikipedia-only): avoidance, reduction, sharing, retention; exploit, share, enhance; PMBOK 6 process names; PMBOK 8 principles and performance domains; ISO Guide 31073. Renamed "probability and impact" to the Orange Book's "likelihood and consequence".
6. **Open conflicts (§6.8):** what residual risk is measured after (glossary vs Orange Book); risk appetite as risk the organisation will "accept" vs "take"; whether every change needs formal approval (Gate 2 vs the Victorian toolkit).
7. **Warnings left after the PASS:** §2.2 drops "outlined in the contractual documentation"; §3.1 "should" where the page says "can"; §4.3 "is included" where Gate 2 only suggests; §5.3 shows Orange Book D8's treatment-plan items as register fields; §5.6 "ensures" where the page says "will help ensure"; §6.2 omits that GAO blamed the reporting rules of the time; the §4.2 heading goes beyond GAO; §4.2 and §4.3 restate facts rather than work examples.
8. **Left out for want of a source:** all of part (a); GovS 002's own clauses (projectdelivery.gov.uk 403); the Teal Book chapters; ISO 31000 pages; a source measuring the harm of a rarely reviewed register; a source naming "threats only" as a failure. Not covered: quantitative risk analysis, earned value.

## Caller's checks and edits (2026-12-09)

- `verdicts/round-1.json` final: PASS. Tokens: orchestrator's own 177,286 (plan step and run); with its agents, 750,622. Wall clock about 31 minutes.
- **Edits after the PASS** (judged version kept as `doc.round1-pass.md`), each checked against its cached passage: §2.2 "scope, timeframes and cost outlined in the contractual documentation"; §3.1 "which can be updated and reviewed at regular intervals"; §4.3 "the documents the workbook suggests for review include a RAID log"; §5.6 "Effective management of a formal change control process will help ensure". Each makes a claim say less. No judge has seen them. §5.3's register-fields framing is left to the synthesis, which must present the D8 items as treatment-plan items.
- Promoted to `knowledge/software-roles/project-manager/project-risk-and-baselines-deep-dive.md` with an index row; validator reports no finding on it.
- The PMI gap remains open (tracker T-209 stays open for it).

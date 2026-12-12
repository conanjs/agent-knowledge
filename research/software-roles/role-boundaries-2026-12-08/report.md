# Run report: role boundaries deep dive (cross-role run)

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks and edits follow.

## Orchestrator's report (2026-12-09)

1. **Verdicts:** round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4), 71 of 71 checkable: two critical errors in §4 Example 1 (the Scrum Guide's "can do so by trying to convince the Product Owner" turned into a "cannot" rule; an invented "waits for Sprint Planning" rule) and three overstatements, all patched. Round 2 PASS, 4.75 (5, 5, 5, 4), 72 of 72 checkable and backed. Ground-truth cap raised to 5 at the caller's request.
2. **Tokens of the agents it started:** taxonomy 74,899; ground-truth 80,325; practitioner 83,434; pitfall 78,067; judge round 1 185,995; judge round 2 180,852; 683,572 in all.
3. **Tier B ranks the judge gave:** Rank 1: Conway's paper, scrumguides.org, three sfia-online.org pages, three DDaT pages, gov.uk/service-manual, two teamtopologies.com pages, staffeng.com, lethain.com. Rank 4: Thoughtworks podcast. Rank 6: Mountain Goat Software (doc said 4), DevelopSense, ClickUp. Proposed rules (none added): Rank 1 `scrumguides.org/`, `sfia-online.org/en/sfia-9/`, `ddat-capability-framework.service.gov.uk/`, `www.gov.uk/service-manual/`.
4. **Terms:** dropped DACI (out of scope) and the Solver and Right Hand archetypes; renamed Team Topologies "Facilitation" to "Facilitating". RACI terms and QA/QC definitions rest only on Wikipedia (Rank 5): pmi.org 403, ISO/ISTQB pages not saved. "Conway's law" as a name is not in Conway's paper; the doc uses his thesis wording.
5. **Conflicts:** none open; five disagreements explained in §6.4–6.5 as frameworks using a word differently (SM vs delivery manager on team effectiveness; self-managing team vs delivery manager setting cadence; GOV.UK product manager accepts stories while the service owner has final quality responsibility; GitHub requires a human to review and merge agent PRs but administrators can merge without approval; Scrum's whole-team "accountable" vs RACI's single Accountable).
6. **Warnings left after the PASS:** §2 "That is where PMI's own wording sits" unsupported; Summary "Most handoff problems trace back to how teams are drawn" unsourced; §4 Example 2 does not state the total approvals needed; part of §3 (SFIA autonomy list) reads as reference.
7. **Quote check:** every judge quote found.
8. **Left out for want of a saved source:** PMI's RACI wording and Agile Practice Guide team roles (PDFs refused); the project manager role and the cost of holding PO, SM and PM together (only PO plus SM sourced); ISTQB or ISO definitions of QC and tester; a defining source for product manager vs product owner; handoff anti-patterns ("over the wall"); DDaT level pages for architect, developer, tester, designer; SFIA influence and complexity levels; views on AI agents other than GitHub's.

## Caller's checks and edits (2026-12-09)

- Verdicts: round 1 FAIL, round 2 PASS. Tokens: orchestrator's own 187,903; with its agents, 871,475. Wall clock about 40 minutes.
- **Edits after the PASS** (judged version kept as `doc.round2-pass.md`): the two unsourced sentences removed (Summary "Most handoff problems trace back to how teams are drawn:"; §2 "That is where PMI's own wording sits" replaced by "This doc could not save the PMBOK text itself."); Mountain Goat Software relabelled Rank 6 as the judge rated it and moved to the end of References; four Related links rewritten for the doc's place in `knowledge/software-roles/`. No claim was added; no judge has seen these edits.
- Promoted to `knowledge/software-roles/role-boundaries-deep-dive.md` with a row in the topic index; validator reports no finding on it.

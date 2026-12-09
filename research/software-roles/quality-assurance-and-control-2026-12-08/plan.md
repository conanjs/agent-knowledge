# Plan: quality assurance (QA) and quality control (QC) in software, side by side

Run: `research/software-roles/quality-assurance-and-control-2026-12-08/` — written 2026-12-08 — status: awaiting V's approval.

## Question

What do quality assurance (QA) and quality control (QC) mean in software, as the standards define them (ISO 9000:2015, the ISTQB Certified Tester Foundation Level (CTFL) v4.0 syllabus and glossary, ISO/IEC 25010), how do the two roles differ (QA: the process, confidence that requirements will be met; QC: the product, checking that they are met), which test roles, levels, types and artifacts (test strategy, test plan, exit criteria, defect reports) they own, what skills public frameworks expect at each level (UK Government Digital, Data and Technology (DDaT) framework), which practices have reported outcomes, and which common beliefs about QA and QC are wrong, with their harm and what to do instead? Company-neutral.

## Sub-questions per profile

### `taxonomy`
Fix the vocabulary every later worker uses, each term with its defining source and clause:
- ISO 9000:2015 terms: quality, quality management, quality assurance, quality control, quality planning, quality improvement, requirement, conformity, nonconformity, defect (clause numbers, e.g. 3.3.x, 3.6.x), and the parent/child relation the standard gives them (QA and QC as parts of quality management).
- ISTQB glossary (v4.x) terms: testing, quality assurance, quality control (if defined), test management, test manager, tester, test level, test type, test strategy / test approach, test plan, entry criteria, exit criteria, definition of done, defect, failure, error (mistake), root cause, coverage, test basis, test oracle, shift left, whole-team approach.
- ISO/IEC 25010 product quality characteristic names (current edition 2023 and the 2011 names it replaced), from free official pages only.
- For each term: whether the source treats it as process-oriented or product-oriented, and any synonym or near-synonym the sources say is *not* the same thing (QA vs testing, QC vs testing, tester vs QA engineer).

### `ground-truth`
Find the normative text (Rank 1–2) for:
- The ISO 9000:2015 definitions of quality management, QA and QC, word for word (ISO Online Browsing Platform, free terms view).
- CTFL v4.0 syllabus: testing vs quality assurance (QA as process-oriented and preventive, testing as product-oriented and corrective — confirm the exact wording); the test management role and the testing role; test levels and test types; the test plan's content; entry and exit criteria; test strategy / approach; defect management and the defect report's content; the testing quadrants, the test pyramid, shift-left and the whole-team approach as the syllabus states them; the seven testing principles.
- ISO/IEC 25010:2023 (paywalled): the characteristics and sub-characteristics from free official pages (iso.org catalogue page, OBP preview); record exactly which parts were not readable.
- UK DDaT capability framework: the test engineer role (and the QA testing / test analyst role if the framework has one) — role levels (for example associate, test engineer, senior, lead, principal), the skills and the skill level each role level needs, with the framework's own wording.

### `practitioner`
Practices with reported outcomes (what was done, in what context, the measured or reported result):
- test strategy as a practice: how teams write one and what it decides;
- whole-team quality and the agile testing quadrants (Brian Marick, Lisa Crispin and Janet Gregory);
- the test pyramid (Mike Cohn, Martin Fowler / Ham Vocke's practical test pyramid) and its variants;
- shift-left testing and continuous testing (for example DORA (DevOps Research and Assessment) capability pages on test automation, Google Testing Blog posts with numbers);
- release quality checks: exit criteria, release readiness, quality gates in pipelines;
- defect management: triage, severity vs priority, root-cause analysis, defect escape rate.
Prefer pages that report a result (a number, a before/after, a named organisation's experience) over pages that only restate the practice.

### `pitfall`
For each misconception below, find a source that states it is wrong, what holds instead, the harm of acting on it, and what to do instead:
1. "QA equals testing."
2. "Quality is the QA team's job alone."
3. "Testing happens at the end as a gate."
4. "100% code coverage means quality" (for example Martin Fowler's TestCoverage note, Google's code coverage best practices, research on coverage vs test-suite effectiveness).
5. "QA, QC and tester are synonyms."
Also record any other misconception or anti-pattern these sources name (for example the ice-cream-cone test suite, "absence-of-defects fallacy", "exhaustive testing is possible"), and any conflict between sources on the five beliefs.

## Out of scope

- One company's job ladder, org chart, hiring and pay; certification exam preparation.
- Tool tutorials (Selenium, Playwright, Cypress, JUnit and the like) and per-language test-runner and coverage commands.
- Test design techniques in depth (equivalence partitioning, boundary values, decision tables): named only where a role or practice needs them.
- Specialist testing in depth (performance, security, accessibility testing), ISO 9001 certification and audits, maturity models (TMMi, CMMI) beyond a mention.
- Already in `knowledge/`, linked rather than repeated:
  - `knowledge/testing/characterization-tests.md` — characterization tests, Gherkin scenarios, proving coverage by sabotage (relevant to the coverage misconception);
  - `knowledge/testing/index.md`;
  - `knowledge/software-roles/index.md` and the sibling subtopics (`software-engineer/`, `scrum-master/`, `product-owner/`), which have no docs yet;
  - per-language coverage tooling: `knowledge/dotnet/tooling/testing.md`, `knowledge/bun/testing/test-config-coverage-reporters.md`, `knowledge/rust/best-practices/tests-and-documentation.md`.

## Doc

- `topic: software-roles/quality-assurance-and-control` (folder exists with an empty index).
- Shape: `deep-dive/v1`, written to `RUN/doc.md`; later synthesized into role-and-accountabilities (QA, QC; concepts), skills-by-level (reference), practices-and-artifacts (reference), and two how-tos (writing a test strategy; running a release quality check).
- `MODE: full-verified`, `CAP: 4` sources per profile. At most 80 ✅ claims.

## Seeds per profile (candidates; each worker confirms before relying on it)

| Profile | Seeds |
|---|---|
| taxonomy | https://glossary.istqb.org/ |
| ground-truth | https://www.iso.org/obp/ui/#iso:std:iso:9000:ed-4:v1:en ; https://www.istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/ ; https://ddat-capability-framework.service.gov.uk/role/test-engineer |
| practitioner | https://martinfowler.com/articles/practical-test-pyramid.html ; https://testing.googleblog.com/ |
| pitfall | none |

Risks: the ISO OBP and the ISTQB glossary are JavaScript apps and may not save as text; the workers then look for the same text on another official page (the CTFL v4.0 syllabus PDF quotes ISO terms; the glossary may have an export) and say so.

## Token estimate

| Item | Estimate |
|---|---|
| 4 research workers × ~135k (cap 4) | ~540k |
| Judge round, ≤80 claims × ~2.6k | ~210k per round; 1 round expected, up to 3 with 2 patch rounds (~630k) |
| Orchestrator (reading passages, writing, scripts) | ~150–250k |
| **Total** | **~0.9M expected; ~1.4M worst case** |

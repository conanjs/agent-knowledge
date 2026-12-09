---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["ISTQB CTFL syllabus v4.0.1 and ISTQB Glossary"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [test-strategy, test-plan, test-approach, entry-criteria, exit-criteria, risk-register, test-levels, test-types, testing-quadrants, test-independence]
derived-from: [software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md]
ranked-sources: true
---

# Write a test strategy for a project (CTFL test plan shape)

## Summary
**TL;DR:** The ISTQB Glossary defines a test strategy as a description of how to perform testing to reach test objectives under given circumstances, and a test plan as documentation of test objectives, means and schedule ✅[^tbok-glossary]. CTFL v4.0.1 lists what a test plan typically contains, with the test approach (levels, types, techniques, criteria, independence and more) at its centre ✅[^ctfl-5]. Write those parts in order, define entry and exit criteria for every test level, and agree the result with the developers.
**Use this when:** a project or release needs a written answer to "how will we test this, and when are we done?", and no organization-wide template already prescribes the shape.
**Not this doc:** the full content tables → [practices-and-artifacts.md](practices-and-artifacts.md); running the release check the strategy sets up → [run-a-release-quality-check.md](run-a-release-quality-check.md).

## Goal & prerequisites
**End state:** one document for one project that holds the seven typical test plan parts CTFL lists ✅[^ctfl-5], an entry and an exit criterion for every test level it names, and a record that the developers agreed to it.

**Prerequisites:**
- The test objectives and scope are known, or a person who can state them is available.
- The organization's test policy and test strategy, if any: a test plan demonstrates that testing will adhere to them, or explains why it will deviate ✅[^ctfl-5].
- Time with the developers and business representatives: in CTFL's whole-team approach, testers work with developers to agree on the test strategy and test automation approaches, and help business representatives create acceptance tests ✅[^ctfl-1].

**What the steps rest on:** no saved source describes how teams write a test strategy and what outcomes they get. The steps below follow CTFL's own lists of what a test plan and its test approach contain; the order of the steps is this doc's, not CTFL's. For document templates, CTFL points to ISO/IEC/IEEE 29119-3 ✅[^ctfl-5], which was not read.

## Steps
1. **Write the context of testing:** test scope, test objectives and test basis ✅[^ctfl-5].
2. **List assumptions and constraints** of the test project ✅[^ctfl-5].
3. **Name the stakeholders and the communication:** roles, responsibilities, relevance to testing, hiring and training needs; forms and frequency of communication and documentation templates ✅[^ctfl-5].
4. **Start a risk register** with product risks and project risks ✅[^ctfl-5].
5. **Choose the test levels** from CTFL's five (component, component integration, system, system integration, acceptance) and name who performs each: component testing is normally performed by developers, and acceptance testing should ideally be performed by the intended users ✅[^ctfl-2].
6. **Choose the test types per level.** CTFL's four types (functional, non-functional, black-box, white-box) can all be applied at all test levels ✅[^ctfl-2]. For non-functional testing, list the ISO/IEC 25010 characteristics that matter (performance efficiency, compatibility, usability or interaction capability, reliability, security, maintainability, portability or flexibility, safety) ✅[^ctfl-2].
7. **Check the mix against the testing quadrants.** Place each planned test in Q1 (component and component integration tests, automated in CI), Q2 (functional and user story tests), Q3 (exploratory, usability and user acceptance testing) or Q4 (smoke and non-functional tests except usability) ✅[^ctfl-5], and decide on purpose about any quadrant left empty.
8. **Decide the independence of testing** for each level. CTFL: for most projects it is usually best to test with multiple levels of independence ✅[^ctfl-1].
9. **Define entry and exit criteria for each test level.** CTFL: they should be defined for each test level and will differ by test objectives ✅[^ctfl-5]. Pick exit criteria of both kinds CTFL names, measures of thoroughness and binary yes/no criteria ✅[^ctfl-5]; the typical examples of each are in [practices-and-artifacts.md](practices-and-artifacts.md). In an Agile team, write the exit criteria as the Definition of Done and the story entry criteria as the Definition of Ready ✅[^ctfl-5].
10. **Complete the test approach:** test techniques, test deliverables, metrics to be collected, test data requirements, test environment requirements, and any deviations from the test policy and test strategy ✅[^ctfl-5].
11. **Add the budget and schedule** ✅[^ctfl-5].
12. **Agree it with the developers** on the test strategy and the test automation approach ✅[^ctfl-1], and record who agreed and when.

   The test approach after steps 5 to 11, for one level (an illustrative excerpt, invented to show the shape):
   ```text
   Level: system testing          Performed by: test team (high independence)
   Types: functional (black-box); non-functional: performance efficiency, security
   Quadrants: Q2 story tests (automated), Q4 load and smoke tests (automated)
   Entry: build passed component and integration stages; test data loaded
   Exit:  all planned tests executed; 0 open S1/S2 defects; all regression tests automated
   Data/env: anonymized production-shaped data; staging environment
   ```

## Verify
Read the finished document against this table.

| Check | How | Expected result |
|---|---|---|
| All seven typical parts are present | Look for context, assumptions and constraints, stakeholders, communication, risk register, test approach, budget and schedule ✅[^ctfl-5] | Seven headed sections, none empty |
| Every test level has both criteria | List the levels named in step 5; find an entry and an exit criterion for each ✅[^ctfl-5] | No level without either |
| Time or budget as an exit criterion is conditioned | Search for a time or budget exit; if present, look for the stakeholders' recorded risk acceptance ✅[^ctfl-5] | Either no such criterion, or one tied to a named risk acceptance |
| Deviations are explained | Compare with the organization's test policy and strategy ✅[^ctfl-5] | Each difference has a stated reason, or there are none |
| Developers agreed | The agreement record from step 12 | Names and a date |

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| The suite planned is mostly end-to-end tests and runs slowly and unreliably | The ice-cream cone shape: many end-to-end tests and few integration or unit tests tend to give slow, unreliable suites ✅[^swe-book] | Move checks down the pyramid; DORA: find errors with the fastest category of test ✅[^dora] |
| Non-functional testing is planned only for the last weeks | The late discovery of non-functional defects can pose a serious threat to the success of a project ✅[^ctfl-2] | Start non-functional testing at component level where possible (a CTFL shift-left practice) ✅[^ctfl-2] |
| A coverage percentage is the only exit criterion | Code coverage only expresses which part of a system the tests executed, not how effective they are ✅[^pseudo]; Fowler (Rank 6) warns a coverage target is too easy to reach with low-quality testing ✅[^fowler-coverage] | Pair it with binary criteria from step 9; see [quality-control-role.md](quality-control-role.md) for when coverage is a usable signal |
| Developers ignore the strategy | It was written without them | CTFL's whole-team approach has testers agree the test strategy with developers ✅[^ctfl-1]; redo step 12 |
| The team wants a fuller template | CTFL gives typical content only | CTFL points to ISO/IEC/IEEE 29119-3 for more on test plan content ✅[^ctfl-5] |

## Takeaways
- Write the test approach per test level, with an entry and an exit criterion for each. [rule-candidate]
- Never let a coverage number be the only exit criterion; pair it with yes/no criteria.
- Agree the strategy with the developers before testing starts, and record the agreement.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [ISTQB Glossary entries: quality control, test strategy, test plan, entry and exit criteria, test level, test type, testing](https://tbok.istqb.org/search?q=%22quality%20control%22%2C%20%22test%20management%22%2C%20%22test%20level%22%2C%20%22test%20type%22%2C%20%22test%20strategy%22%2C%20%22test%20approach%22%2C%20%22test%20plan%22%2C%20%22entry%20criteria%22%2C%20%22exit%20criteria%22%2C%20%22defect%22%2C%20%22failure%22%2C%20%22error%22%2C%20%22testing%22) — ISTQB, living. Rank 1. Backs: definitions of test strategy and test plan. [^tbok-glossary]
- [CTFL v4.0.1 chapter 1 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-1) — ISTQB, living. Rank 1. Backs: whole-team agreement on the test strategy, levels of independence. [^ctfl-1]
- [CTFL v4.0.1 chapter 2 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-2) — ISTQB, living. Rank 1. Backs: test levels and who performs them, test types, ISO/IEC 25010 characteristics, late non-functional defects, shift left. [^ctfl-2]
- [CTFL v4.0.1 chapter 5 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-5) — ISTQB, living. Rank 1. Backs: test plan purpose and content, test approach, entry and exit criteria, Definition of Done and Ready, quadrants, 29119-3 pointer. [^ctfl-5]
- [Will My Tests Tell Me If I Break This Code?](https://arxiv.org/html/1611.07163) — Niedermayr, Juergens, Wagner (arXiv), 2016. Rank 2. Backs: Troubleshooting, coverage vs effectiveness. [^pseudo]
- [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) — Google, living. Rank 3. Backs: Troubleshooting, ice-cream cone. [^swe-book]
- [Capabilities: Test automation](https://dora.dev/capabilities/test-automation/) — DORA, 2025. Rank 4. Backs: Troubleshooting, fastest category of test. [^dora]
- [Test Coverage](https://martinfowler.com/bliki/TestCoverage.html) — Martin Fowler, 2012. Rank 6. Backs: Troubleshooting, coverage targets. [^fowler-coverage]
- `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [quality-assurance-and-control-deep-dive.md](quality-assurance-and-control-deep-dive.md) — the full investigation.
- [practices-and-artifacts.md](practices-and-artifacts.md) — the content tables these steps follow.
- [run-a-release-quality-check.md](run-a-release-quality-check.md) — using the exit criteria at release time.
- [quality-assurance-role.md](quality-assurance-role.md), [quality-control-role.md](quality-control-role.md) — why the strategy covers both process and product.
- [Quality assurance and quality control](index.md) — this subtopic; [Software delivery roles](../index.md); [project manager](../project-manager/index.md) — risk registers and schedules; [product owner](../product-owner/index.md) — acceptance and the Definition of Done.

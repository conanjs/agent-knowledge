---
schema: knowledge-doc/v1
type: concept
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["ISO 9000:2015 (terms; superseded by ISO 9000:2026, whose text was not read)", "ISTQB CTFL syllabus v4.0.1 and ISTQB Glossary", "UK Government DDaT capability framework, role pages updated 28 August 2026"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [quality-control, qc, testing, istqb, iso-9000, nonconformity, defect, test-independence, code-coverage, pseudo-tested, flaky-tests]
derived-from: [software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md]
ranked-sources: true
---

# Quality control (QC) and testing: the product view of quality

## Summary
**TL;DR:** In ISO 9000:2015, quality control (QC) is the part of quality management focused on fulfilling quality requirements ✅[^iso9000]; the ISTQB Glossary defines it as activities designed to evaluate the quality of a component or system ✅[^tbok-glossary]. The ISTQB Foundation syllabus calls testing a product-oriented, corrective approach and a major form of quality control, alongside formal methods, simulation and prototyping ✅[^ctfl-1]. QC checks what was made; "tester" names one role that performs it, and developers and users perform parts of it too.
**Use this when:** you need the standard definition of QC or testing; you decide who tests at which level; a coverage figure or a green build is offered as proof of quality; someone uses QA, QC and tester as one word.
**Not this doc:** the process view, whole-team ownership and why QA is not testing → [quality-assurance-role.md](quality-assurance-role.md); test levels, types, criteria and defect report fields as lookup tables → [practices-and-artifacts.md](practices-and-artifacts.md).

## Problem
A team can report "all tests pass, 100% coverage" and still ship a fault that a test executed but never checked. It can also call everyone who tests "QA", so nobody can say who checks the product against which requirement. Without the QC definition, pass counts and coverage numbers stand in for evidence that requirements are met.

## Mental model
**Analogy:** the goods-in desk of a warehouse. Each delivery is checked against its purchase order: the order is the requirement, the check is control, and a wrong item is a nonconformity that gets sent back. A desk that only weighs boxes passes a box of the wrong item at the right weight: it executed a check without checking the thing that matters, which is what a high coverage figure can hide.

**Artifact:** one QC check from requirement to finding (an illustrative record, invented to show the shape):

```text
Requirement R-7  "Order total uses the currency's number of decimal places"
Check            system test ST-31: JPY (0 decimals), KWD (3 decimals)
Result           JPY pass; KWD expected 12.345, actual 12.35  -> failure observed
Finding          defect in the rounding code: the requirement is not fulfilled
Action           defect report logged; fix; ST-31 re-run; regression test kept
```

Every line points at the product and one requirement. Why the requirement could be missed in the first place is the QA question in [quality-assurance-role.md](quality-assurance-role.md).

## How it works

### QC in ISO 9000:2015 terms
- **Quality** is the degree to which a set of inherent characteristics of an object fulfils requirements; a **requirement** is a need or expectation that is stated, generally implied or obligatory ✅[^iso9000].
- **QC** is the part of quality management focused on fulfilling quality requirements ✅[^iso9000]. Its counterpart, QA, is focused on providing confidence that they will be fulfilled ✅[^iso9000].
- **What a check finds:** conformity is the fulfilment of a requirement and nonconformity its non-fulfilment; a defect is a nonconformity related to an intended or specified use, and ISO calls the distinction important because it has legal connotations (product and service liability) ✅[^iso9000].
- **Edition:** BSI states that BS EN ISO 9000:2026 supersedes the 2015 edition and modifies some definitions without naming them ✅[^bsi-9000]; the 2026 text was not read, so these are the 2015 wordings.

### QC and testing in ISTQB terms
- **Testing** is the process within the SDLC (software development lifecycle) that evaluates the quality of a component or system and related work products ✅[^tbok-glossary].
- **Testing is one form of QC.** CTFL v4.0.1: testing is a major form of quality control, while others include formal methods (model checking and proof of correctness), simulation and prototyping ✅[^ctfl-1].
- **What testing chases:** human beings make errors (mistakes), which produce defects (faults, bugs), which in turn may result in failures ✅[^ctfl-1].

### Who performs it
1. **The testing role.** CTFL gives it overall responsibility for the engineering (technical) aspect of testing, mainly test analysis, design, implementation and execution ✅[^ctfl-1].
2. **The test management role** takes overall responsibility for the test process, test team and leadership of test activities, mainly planning, monitoring, control and completion; a team leader, a test manager or a development manager can perform it, and one person can hold both roles at once ✅[^ctfl-1].
3. **By test level:** component testing is normally performed by developers, and acceptance testing should ideally be performed by the intended users ✅[^ctfl-2].
4. **By independence:** work products can be tested by their author (no independence), peers in the same team (some), testers from outside the team within the organization (high) or testers from outside the organization (very high); for most projects it is usually best to test with multiple levels of independence ✅[^ctfl-1].
5. **Job titles that do it.** DDaT (the UK Government's Digital, Data and Technology framework) defines a test engineer as someone who designs, builds, automates and executes test suites, applies test engineering standards and performs exploratory testing ✅[^ddat-te], and a quality assurance test analyst as someone who interprets testing needs, creating and executing appropriate tests to ensure quality and alignment with requirements ✅[^ddat-qa]. Their levels are in [skills-by-level.md](skills-by-level.md).

## Worked example
**A delivery pipeline as a chain of QC checks.** DORA (DevOps Research and Assessment) describes a continuous delivery pipeline with these stages ✅[^dora].

| Stage | Check on the product | CTFL testing quadrant |
|---|---|---|
| 1. Every change | A build creates software packages and runs unit tests | Q1: component tests, which should be automated and included in continuous integration ✅[^ctfl-5] |
| 2. Acceptance stage | More comprehensive automated acceptance tests, and likely some non-functional tests, run against automatically deployed running software | Q2 functional and story tests; Q4 non-functional tests except usability ✅[^ctfl-5] |
| 3. Manual stage | Any build that passes the acceptance stage is typically made available for manual exploration and usability testing | Q3: exploratory, usability and user acceptance testing ✅[^ctfl-5] |
| 4. Result | If no errors are found in these manual steps, the app is considered releasable | — |

**Values to hold it to:** developers should be able to get feedback from automated tests in less than ten minutes, both on local workstations and from the continuous integration system ✅[^dora]. Each stage evaluates the product against what it should do, which is the ISTQB definition of QC; none of them changes how the next change is made.

## Edge cases

| Case | What happens | Why |
|---|---|---|
| Misconception: "100% code coverage means quality" | In one study, a single test of a `Calculation` class reaches 100% method, statement and branch coverage, yet would not detect an `add` method with an empty body, because both 0 and 6 are even numbers; the authors call such a method pseudo-tested, and faults in pseudo-tested methods would not be detected and could cause failures ✅[^pseudo] | Code coverage only expresses which part of a system the tests executed, not how effective they are at detecting regression faults ✅[^pseudo] |
| The condition on coverage | About 9% to 19% of test-executed methods were pseudo-tested in projects with unit tests, against 6% to 72% with system tests; so method coverage can approximate unit-test effectiveness but is not a valid indicator for system tests (Rank 2) ✅[^pseudo] | This study's condition governs Fowler's single range in the next row |
| A coverage target | Martin Fowler (Rank 6) writes that high coverage numbers are too easy to reach with low-quality testing, at worst assertion-free tests; he would expect thoughtful testing to give coverage in the upper 80s or 90s and would be suspicious of anything like 100% ✅[^fowler-coverage] | Lower-ranked; by the study above, his range holds at best for unit-test suites. Proving that tests catch breakage by sabotage is in [characterization-tests.md](../../testing/characterization-tests.md) |
| Research on coverage disagrees | The study reports that Wong et al. found coverage correlates with fault detection better than test-set size does, while Inozemtseva and Holmes found that high coverage does not indicate an effective suite ✅[^pseudo] | Neither result alone settles coverage as a quality measure |
| Misconception: "QA, QC and tester are synonyms" | The sources state no harm from the naming itself, only from the role it collapses into: a QA acting as a Quality Controller has to turn new features away because of poor quality ✅[^thoughtworks]; independent testers may be isolated from the development team, may be seen as a bottleneck or blamed for release delays, and developers may lose a sense of responsibility for quality ✅[^ctfl-1] | ISO defines QA and QC as two parts of quality management, CTFL makes testing one form of QC, and CTFL and DDaT name separate roles (How it works). A Thoughtworks author adds that "quality assurance" as a title is a response to the older "Quality Control", from manufacturing, where a Quality Controller checks finished products for flaws ✅[^thoughtworks] |
| Automated checks taken for all of testing | Automated tests check for bugs you already know could exist; manual exploratory testing finds the ones you do not know about ✅[^thoughtworks] | Citing Elisabeth Hendrickson, Thoughtworks writes that testing = checking + exploring ✅[^thoughtworks] |
| Flaky tests: rerun or reject? | Software Engineering at Google (Rank 3, the governing side): automatic reruns trade CPU cycles for engineering time and make sense at low flakiness but only delay fixing the root cause; tests begin to lose value as flakiness approaches 1%, and Google's rate hovers around 0.15% ✅[^swe-book] | DORA (Rank 4) says not to tolerate flaky tests ✅[^dora]. That holds as the goal; the lower-numbered source allows reruns as a stop-gap at low rates |
| ISO and ISTQB definitions side by side | ISO's QC is about fulfilling quality requirements; ISTQB's is about evaluating the quality of a component or system (How it works) | Use ISO's term for an organization's quality management system and ISTQB's for software testing work |

## Takeaways
- Treat a test as QC evidence only when it checks a stated requirement; an executed line is not a checked one. [rule-candidate]
- Read code coverage as a map of untested code for unit tests, never as a quality score for system tests.
- Spread QC across roles: developers at component level, testers at system level, intended users at acceptance.
- Name the accountability (control of the product) separately from the job title that performs it.

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [ISTQB Glossary entries: quality control, test strategy, test plan, entry and exit criteria, test level, test type, testing](https://tbok.istqb.org/search?q=%22quality%20control%22%2C%20%22test%20management%22%2C%20%22test%20level%22%2C%20%22test%20type%22%2C%20%22test%20strategy%22%2C%20%22test%20approach%22%2C%20%22test%20plan%22%2C%20%22entry%20criteria%22%2C%20%22exit%20criteria%22%2C%20%22defect%22%2C%20%22failure%22%2C%20%22error%22%2C%20%22testing%22) — ISTQB, living. Rank 1. Backs: ISTQB definitions of quality control and testing. [^tbok-glossary]
- [CTFL v4.0.1 chapter 1 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-1) — ISTQB, living. Rank 1. Backs: testing as a form of QC, error/defect/failure, the two roles, independence and its drawbacks. [^ctfl-1]
- [CTFL v4.0.1 chapter 2 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-2) — ISTQB, living. Rank 1. Backs: who performs component and acceptance testing. [^ctfl-2]
- [CTFL v4.0.1 chapter 5 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-5) — ISTQB, living. Rank 1. Backs: testing quadrants Q1 to Q4. [^ctfl-5]
- [Test engineer — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/test-engineer) — UK Government, 2026. Rank 1. Backs: test engineer definition. [^ddat-te]
- [Quality assurance test analyst — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/quality-assurance-test-analyst) — UK Government, 2026. Rank 1. Backs: QA test analyst definition. [^ddat-qa]
- [BS EN ISO 9000:2026 Quality management. Fundamentals and vocabulary](https://knowledge.bsigroup.com/products/quality-management-fundamentals-and-vocabulary-2/standard) — BSI, 2026. Rank 1. Backs: the 2026 edition supersedes 2015; some definitions modified. [^bsi-9000]
- [Will My Tests Tell Me If I Break This Code?](https://arxiv.org/html/1611.07163) — Niedermayr, Juergens, Wagner (arXiv), 2016. Rank 2. Backs: pseudo-tested methods, coverage vs effectiveness, unit vs system tests. [^pseudo]
- [EU Agency for Railways glossary export (reproduces ISO 9000:2015(en) entries)](https://www.era.europa.eu/sites/default/files/glossary_export.csv?t=1735084800013) — European Union Agency for Railways, living. Rank 3. Backs: ISO 9000:2015 quality, requirement, QA, QC, conformity, nonconformity, defect. [^iso9000]
- [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) — Google, living. Rank 3. Backs: flaky tests. [^swe-book]
- [Capabilities: Test automation](https://dora.dev/capabilities/test-automation/) — DORA, 2025. Rank 4. Backs: Worked example (pipeline, ten-minute feedback), flaky tests. [^dora]
- [Is QA Dead?](https://www.thoughtworks.com/insights/blog/qa-dead) — Thoughtworks, 2015. Rank 4. Backs: QA vs QC title history, Quality Controller harm, checking vs testing. [^thoughtworks]
- [Test Coverage](https://martinfowler.com/bliki/TestCoverage.html) — Martin Fowler, 2012. Rank 6. Backs: Edge cases, coverage targets. [^fowler-coverage]
- `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [quality-assurance-and-control-deep-dive.md](quality-assurance-and-control-deep-dive.md) — the full investigation.
- [quality-assurance-role.md](quality-assurance-role.md) — the process view: QA, whole-team quality, shift left.
- [skills-by-level.md](skills-by-level.md) — DDaT test engineer and QA test analyst levels.
- [practices-and-artifacts.md](practices-and-artifacts.md) — test levels, types, criteria and defect reports as lookup tables.
- [run-a-release-quality-check.md](run-a-release-quality-check.md) — applying QC at a release.
- [Characterization tests for code that has none](../../testing/characterization-tests.md) — proving tests catch breakage by sabotage.
- [Quality assurance and quality control](index.md) — this subtopic; [Software delivery roles](../index.md); [software engineer](../software-engineer/index.md) — the developer side of component testing.

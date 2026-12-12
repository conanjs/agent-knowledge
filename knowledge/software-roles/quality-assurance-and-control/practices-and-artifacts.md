---
schema: knowledge-doc/v1
type: reference
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["ISTQB CTFL syllabus v4.0.1 and ISTQB Glossary", "ISO/IEC 25010:2023 (as restated by ISTQB syllabi)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [test-strategy, test-plan, test-approach, entry-criteria, exit-criteria, definition-of-done, test-levels, test-types, testing-quadrants, test-pyramid, shift-left, defect-report, triage, iso-25010]
derived-from: [software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md]
ranked-sources: true
---

# QA and QC practices and artifacts: lookup tables

## Summary
**TL;DR:** The ISTQB Glossary and the CTFL v4.0.1 syllabus define the artifacts of QA and QC work: a test strategy says how to test to reach objectives, a test plan documents objectives, means and schedule, and entry and exit criteria open and close each task ✅[^tbok-glossary]. CTFL adds what a test plan typically contains, five test levels, four test types, the testing quadrants, the test pyramid, shift left and the minimum defect management process ✅[^ctfl-5] ✅[^ctfl-2] ✅[^ctfl-defects]. ISTQB restates the ISO/IEC 25010:2023 product quality characteristics, where usability became "interaction capability" and portability "flexibility" ✅[^ctfl-2].
**Use this when:** you need the exact content list of a test plan or a defect report, typical exit criteria, which tests go in which quadrant, or the current ISO/IEC 25010 characteristic names.
**Not this doc:** how to write a test strategy → [write-a-test-strategy.md](write-a-test-strategy.md); how to run a release check → [run-a-release-quality-check.md](run-a-release-quality-check.md); why QA and QC differ → [quality-assurance-role.md](quality-assurance-role.md), [quality-control-role.md](quality-control-role.md).

## Scope
- **Covered:** ISTQB Glossary terms, CTFL v4.0.1 (chapters 1, 2 and 5, the testing principles, §5.5 defect management), ISO/IEC 25010 as ISTQB syllabi restate it ✅[^tbok-25010], and published values from DORA (DevOps Research and Assessment), Google and GitLab, each named in its row.
- **Not covered:** ISO/IEC/IEEE 29119-3, to which CTFL points for more test plan content ✅[^ctfl-5] (not read); ISO's own ISO/IEC 25010 pages and the full list of 2023 sub-characteristics (not read).

## Catalog

### Artifacts and terms (ISTQB Glossary)

| Term | Definition ✅[^tbok-glossary] |
|---|---|
| Test strategy | A description of how to perform testing to reach test objectives under given circumstances |
| Test plan | Documentation that describes test objectives, means and schedule for achieving test coordination |
| Test approach | The manner of implementing test tasks |
| Entry criteria | The set of conditions for officially starting a defined task |
| Exit criteria | The set of conditions for officially completing a defined task |
| Test level | A specific instantiation of a test process |
| Test type | A group of test activities based on specific test objectives aimed at specific characteristics of a component or system |

### Test plan (CTFL §5.1.1)

| Part | Content ✅[^ctfl-5] |
|---|---|
| Purpose | Documents the means and schedule for achieving test objectives; serves as a means of communication with team members and other stakeholders; demonstrates that testing will adhere to the existing test policy and test strategy, or explains why it will deviate |
| Typical content | Context of testing (test scope, objectives, basis); assumptions and constraints; stakeholders (roles, responsibilities, relevance to testing, hiring and training needs); communication (forms, frequency, documentation templates); risk register (product and project risks); test approach; budget and schedule |
| Test approach covers | Test levels, test types, test techniques, test deliverables, entry and exit criteria, independence of testing, metrics to be collected, test data requirements, test environment requirements, deviations from the test policy and test strategy |

### Entry and exit criteria (CTFL §5.1.3)

| Rule | Detail ✅[^ctfl-5] |
|---|---|
| Per level | Entry and exit criteria **should** be defined for each test level, and will differ based on the test objectives |
| Typical exit criteria: thoroughness | Achieved level of coverage, number of unresolved defects, defect density, number of failed test cases |
| Typical exit criteria: binary yes/no | Planned tests executed, static testing performed, all defects found reported, all regression tests automated |
| Time or budget | Running out of time or budget can also be a valid exit criterion, if the stakeholders have reviewed and accepted the risk to go live without further testing |
| Agile names | Exit criteria are often called the Definition of Done; the entry criteria a user story must fulfil to start development or testing are called the Definition of Ready |

### Test levels and test types (CTFL §2.2)

| Item | Detail ✅[^ctfl-2] |
|---|---|
| Five test levels | Component, component integration, system, system integration, acceptance |
| Who | Component testing is normally performed by developers; acceptance testing should ideally be performed by the intended users |
| Four test types | Functional, non-functional, black-box, white-box; all four can be applied at all test levels |

### Testing quadrants (Brian Marick, in CTFL §5.1.7)

Axes: business facing or technology facing; supports the team or critiques the product ✅[^ctfl-5].

| Quadrant | Facing, purpose | Contains ✅[^ctfl-5] |
|---|---|---|
| Q1 | Technology, support the team | Component and component integration tests; should be automated and included in continuous integration (CI) |
| Q2 | Business, support the team | Functional tests, examples, user story tests |
| Q3 | Business, critique the product | Exploratory testing, usability testing, user acceptance testing |
| Q4 | Technology, critique the product | Smoke tests and non-functional tests except usability |

### Test pyramid and its distortions

| Item | Detail |
|---|---|
| Rule (CTFL §5.1.6) | The higher the layer, the lower the granularity and isolation and the higher the execution time: many small tests at the bottom, few end-to-end tests at the top ✅[^ctfl-5] |
| Layers | Number and naming may differ: Cohn's original (2009) has unit, service and UI tests; another popular model has unit, integration and end-to-end tests ✅[^ctfl-5] |
| One published mix | As a very rough guideline, Google aims for about 80% unit, 15% integration and 5% end-to-end tests ✅[^swe-book] |
| Ice-cream cone | Many end-to-end tests, few integration or unit tests: suites tend to be slow, unreliable and difficult to work with ✅[^swe-book] |
| Hourglass | Many end-to-end and unit tests, few integration tests: still many end-to-end failures that medium-scope tests would catch more quickly ✅[^swe-book] |

### Shift left (CTFL §2.1.5)

| Item | Detail ✅[^ctfl-2] |
|---|---|
| Meaning | The early-testing principle: test earlier in the SDLC (software development lifecycle), without neglecting testing later |
| Practices | Review specifications from a tester's perspective; write test cases before the code; use CI and, better, continuous delivery (CD); run static analysis before dynamic testing; start non-functional testing at component level where possible |
| Cost | Might bring extra training, effort or costs earlier; expected to save effort or costs later |

### Feedback values (DORA)

| Value | Detail ✅[^dora] |
|---|---|
| Speed | Developers should be able to get feedback from automated tests in less than ten minutes, on local workstations and from the CI system |
| Done | No one should be able to declare work "dev complete" unless automated acceptance tests are passing |

### Defect management (CTFL §5.5)

| Item | Detail ✅[^ctfl-defects] |
|---|---|
| Minimum process | A workflow from discovery to closure (log, analyze and classify, decide a response such as fix or keep as is, close) and rules for classification |
| Who | The process **must** be followed by all involved stakeholders |
| Not every report is a defect | A reported anomaly may turn out to be a real defect or something else, such as a false positive or a change request |
| Defect report (dynamic testing), typical fields | Unique identifier; title; date, issuing organization and author; test object and test environment; context; description of the failure that allows reproduction; expected and actual results; severity; priority to fix; status; references |

**One published triage scale (GitLab, general bugs)** ✅[^gitlab].

| Severity | Meaning |
|---|---|
| S1 Blocker | Broken feature with no workaround, or any data loss |
| S2 Critical | Broken feature with an unacceptably complex workaround |
| S3 Major | Broken feature with a workaround |
| S4 Low | Functionality is inconvenient |

GitLab keeps priority, which indicates importance and guides scheduling, as a separate label ✅[^gitlab].

### Product quality characteristics (ISO/IEC 25010, as ISTQB lists them)

| Item | Detail |
|---|---|
| The model | The ISO 25000 family defines a product quality model (ISO/IEC 25010, 2023) that evaluates the software itself and has nine quality characteristics, and a quality-in-use model (ISO/IEC 25019, 2023) ✅[^tbok-25010] |
| Functional suitability | Functional testing checks functional completeness, functional correctness and functional appropriateness ✅[^ctfl-2] |
| Non-functional, CTFL v4.0.1 list | Performance efficiency; compatibility; usability (also known as interaction capability); reliability; security; maintainability; portability (also known as flexibility); safety ✅[^ctfl-2] |
| 2023 rename | "Interaction capability" is a new term that replaces usability in the 2023 version ✅[^tbok-25010] |

### The seven testing principles (CTFL §1.3)

Testing shows the presence, not the absence, of defects; exhaustive testing is impossible; early testing saves time and money; defects cluster together; tests wear out; testing is context dependent; absence-of-defects fallacy ✅[^ctfl-principles].

## Lookup notes
- **Which 25010 edition?** An ISTQB test automation syllabus still says the CTFL §2.2.2 characteristics are defined by ISO/IEC 25010:2011 ✅[^tbok-25010]; CTFL v4.0.1 itself lists the 2023 names (interaction capability, flexibility, safety) beside the older ones ✅[^ctfl-2], so read its list as the 2023 edition.
- **Quadrant numbers are not an order.** Lisa Crispin (Rank 6) reports that most projects would start with Q2 tests, but that she has worked on projects that started with Q4 performance testing on an architecture spike, because performance was the most important criterion for the feature ✅[^crispin].
- **Strategy against plan.** The glossary keeps them apart: the plan follows the strategy, or says why it deviates (Test plan table). The content of an organization-level test strategy document is in ISO/IEC/IEEE 29119-3, which was not read.
- **"Must" and "should".** CTFL uses **must** for following the defect management process and **should** for defining entry and exit criteria per level; the tables keep both.

## Takeaways
- Quote CTFL's content lists, not memory, when you check a test plan or a defect report.
- Use the current ISO/IEC 25010:2023 names (interaction capability, flexibility) and say which edition you mean.
- Treat the quadrants as a coverage checklist and the pyramid as a shape to keep, not as a fixed ratio.

## Verification status
- Verified: 31 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [ISTQB Glossary entries: quality control, test strategy, test plan, entry and exit criteria, test level, test type, testing](https://tbok.istqb.org/search?q=%22quality%20control%22%2C%20%22test%20management%22%2C%20%22test%20level%22%2C%20%22test%20type%22%2C%20%22test%20strategy%22%2C%20%22test%20approach%22%2C%20%22test%20plan%22%2C%20%22entry%20criteria%22%2C%20%22exit%20criteria%22%2C%20%22defect%22%2C%20%22failure%22%2C%20%22error%22%2C%20%22testing%22) — ISTQB, living. Rank 1. Backs: artifacts and terms. [^tbok-glossary]
- [CTFL v4.0.1 chapter 2 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-2) — ISTQB, living. Rank 1. Backs: test levels and types, shift left, ISO/IEC 25010 characteristics. [^ctfl-2]
- [CTFL v4.0.1 chapter 5 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-5) — ISTQB, living. Rank 1. Backs: test plan, entry and exit criteria, Definition of Done and Ready, quadrants, pyramid, ISO/IEC/IEEE 29119-3 pointer. [^ctfl-5]
- [CTFL v4.0.1 testing principles (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-) — ISTQB, living. Rank 1. Backs: the seven principles. [^ctfl-principles]
- [Defect report (ISTQB Testing Body of Knowledge: CTFL v4.0.1 §5.5)](https://tbok.istqb.org/search?q=%22defect%20report%22) — ISTQB, living. Rank 1. Backs: defect management process and defect report fields. [^ctfl-defects]
- [Issue Triage](https://handbook.gitlab.com/handbook/product-development/how-we-work/issue-triage/) — GitLab, living. Rank 1. Backs: GitLab's own severity scale and priority label. [^gitlab]
- [ISO/IEC 25010 (ISTQB Testing Body of Knowledge search across syllabi)](https://tbok.istqb.org/search?q=%22ISO%2FIEC%2025010%22) — ISTQB, living. Rank 1. Backs: product quality model, 2023 rename, edition note. [^tbok-25010]
- [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) — Google, living. Rank 3. Backs: 80/15/5 mix, ice-cream cone, hourglass. [^swe-book]
- [Capabilities: Test automation](https://dora.dev/capabilities/test-automation/) — DORA, 2025. Rank 4. Backs: ten-minute feedback, dev-complete rule. [^dora]
- [Using the Agile Testing Quadrants](https://lisacrispin.com/2011/11/08/using-the-agile-testing-quadrants/) — Lisa Crispin, 2011. Rank 6. Backs: Lookup notes, starting quadrant. [^crispin]
- `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [quality-assurance-and-control-deep-dive.md](quality-assurance-and-control-deep-dive.md) — the full investigation.
- [write-a-test-strategy.md](write-a-test-strategy.md) and [run-a-release-quality-check.md](run-a-release-quality-check.md) — these tables applied.
- [quality-assurance-role.md](quality-assurance-role.md), [quality-control-role.md](quality-control-role.md) — the concepts behind the artifacts.
- [skills-by-level.md](skills-by-level.md) — the roles that produce them.
- [Quality assurance and quality control](index.md) — this subtopic; [Software delivery roles](../index.md); [scrum master](../scrum-master/index.md) — Definition of Done in Scrum; [project manager](../project-manager/index.md) — risk registers.
- [testing/](../../testing/index.md) — the testing topic.

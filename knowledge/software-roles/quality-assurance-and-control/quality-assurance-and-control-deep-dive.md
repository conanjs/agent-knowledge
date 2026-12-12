---
schema: deep-dive/v1
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["ISO 9000:2015 (terms; superseded by ISO 9000:2026, not read)", "ISTQB CTFL syllabus v4.0.1 and ISTQB Glossary", "ISO/IEC 25010:2023 (as restated by ISTQB syllabi)", "UK Government DDaT capability framework, role pages updated 28 August 2026"]
last-updated: 2026-12-08
last-verified: 2026-12-09
synthesized-into:
  - { path: software-roles/quality-assurance-and-control/quality-assurance-role.md, on: 2026-12-09 }
  - { path: software-roles/quality-assurance-and-control/quality-control-role.md, on: 2026-12-09 }
  - { path: software-roles/quality-assurance-and-control/skills-by-level.md, on: 2026-12-09 }
  - { path: software-roles/quality-assurance-and-control/practices-and-artifacts.md, on: 2026-12-09 }
  - { path: software-roles/quality-assurance-and-control/write-a-test-strategy.md, on: 2026-12-09 }
  - { path: software-roles/quality-assurance-and-control/run-a-release-quality-check.md, on: 2026-12-09 }
tags: [quality-assurance, quality-control, testing, istqb, iso-9000, iso-25010, ddat, test-strategy, test-plan, exit-criteria, defect-management, test-pyramid, testing-quadrants, shift-left, whole-team, code-coverage]
ranked-sources: true
---

# Quality assurance and quality control in software: definitions, roles, practices and misconceptions

## Summary
**TL;DR:** In ISO 9000:2015, quality assurance (QA) is the part of quality management focused on providing confidence that quality requirements will be fulfilled, and quality control (QC) the part focused on fulfilling quality requirements ✅[^iso9000]. The ISTQB (International Software Testing Qualifications Board) Foundation syllabus calls QA a process-oriented, preventive approach that is the responsibility of everyone on a project, and testing a product-oriented, corrective approach that is a major form of quality control ✅[^ctfl-1]. In short: QA works on how software is made, QC checks what was made, and "tester" names one role inside that picture, not a synonym for either.
**Use this when:** you need the standard definitions of QA, QC and testing; you are defining QA or QC accountabilities, a test strategy, a test plan or release exit criteria; you are placing a tester or QA analyst on a skill ladder; or you meet one of the five misconceptions in §6.
**Depth:** ISO 9000:2015 quality-management terms; ISTQB Glossary and CTFL (Certified Tester Foundation Level) v4.0.1: the two test roles, test levels and types, test plan, entry and exit criteria, defect management, shift left, the whole-team approach, testing quadrants and test pyramid; the ISO/IEC 25010 product quality characteristics as ISTQB syllabi restate them; the UK Government DDaT (Digital, Data and Technology) test engineer and quality assurance test analyst levels; practices with reported outcomes (Google, DORA, GitLab); five misconceptions with their harm and what to do instead. **Not read:** the text of ISO 9000:2026 (which supersedes the 2015 edition), ISO's own ISO/IEC 25010 pages (paywalled; iso.org refused the fetch), ISO/IEC/IEEE 29119, and the DDaT test manager role page.

## 1. Mental model

**The problem and the thesis.** The words "testing", "QA" and "QC" are used as if they meant the same thing. CTFL v4.0.1 says people often use "testing" and "quality assurance" interchangeably but that they are not the same: testing is a product-oriented, corrective approach and a major form of quality control (alongside formal methods, simulation and prototyping), while QA is a process-oriented, preventive approach, working on the basis that a good process followed correctly generates a good product, and applies to both the development and testing processes ✅[^ctfl-1]. ISO 9000:2015 draws the same line inside quality management: QA is focused on *providing confidence* that quality requirements will be fulfilled, QC on *fulfilling* them ✅[^iso9000].

**Analogy.** A restaurant kitchen. QA is the recipes, hygiene rules, staff training and the review after a bad night: the work that makes good plates likely. QC is tasting each plate at the pass before it goes out. Testing is one way of tasting. A kitchen that only tastes at the pass throws food away; a kitchen that only writes rules never learns which plates came back.

**Concrete artifact.** One test result serves both sides. In testing, test results are used to fix defects; in QA, they give feedback on how well the development and test processes are performing ✅[^ctfl-1]. A failed checkout test is QC when it gets the bug fixed, and QA when the team asks why the bug got that far.

**Scope.** Company-neutral definitions, roles, artifacts, skill levels and practices. Characterization tests and Gherkin scenarios are in [characterization-tests.md](../../testing/characterization-tests.md); per-language coverage tools are in the language topics (see Related).

## 2. Concept architecture

### 2.1 Quality management and its four parts (ISO 9000:2015)

| Term (clause) | ISO 9000:2015 definition, in brief |
|---|---|
| Quality (3.6.2), requirement (3.6.4), quality requirement (3.6.5) | Quality is the degree to which a set of inherent characteristics of an object fulfils requirements; a requirement is a need or expectation that is stated, generally implied or obligatory; a quality requirement is a requirement related to quality ✅[^iso9000] |
| Quality management (3.3.4) | Management with regard to quality; it can include quality policies, quality objectives and processes to achieve them through quality planning (3.3.5), quality assurance (3.3.6), quality control (3.3.7) and quality improvement (3.3.8) ✅[^iso9000] |
| Quality planning (3.3.5), quality improvement (3.3.8) | Parts of quality management focused on setting quality objectives and specifying the operational processes and resources to achieve them, and on increasing the ability to fulfil quality requirements ✅[^iso9000] |
| Nonconformity (3.6.9), defect, conformity (3.6.11) | Nonconformity is the non-fulfilment of a requirement; a defect is a nonconformity related to an intended or specified use, a distinction the standard calls important because it has legal connotations (product and service liability); conformity is the fulfilment of a requirement ✅[^iso9000] |

The clause numbers come from cross-references inside these entries; no saved page gives the clause number of "defect". BSI states that BS EN ISO 9000:2026 supersedes the 2015 edition, is identical to ISO 9000:2026, and that some definitions were modified, without saying which ✅[^bsi-9000]. Whether the QA and QC definitions changed in 2026 is not known from the sources read.

### 2.2 The ISTQB vocabulary for software

- **Quality assurance:** activities focused on providing confidence that quality requirements will be fulfilled ✅[^tbok-qa].
- **Quality control and testing:** QC is activities designed to evaluate the quality of a component or system; testing is the process within the software development lifecycle (SDLC) that evaluates the quality of a component or system and related work products ✅[^tbok-glossary].
- **Error, defect, failure, root cause:** human beings make errors (mistakes), which produce defects (faults, bugs), which in turn may result in failures; a root cause is a fundamental reason for the occurrence of a problem, identified through root cause analysis ✅[^ctfl-1].

### 2.3 Roles

- **CTFL's two roles.** The test management role takes overall responsibility for the test process, test team and leadership of test activities (mainly planning, monitoring, control and completion); the testing role takes overall responsibility for the engineering (technical) aspect (mainly analysis, design, implementation and execution); the test management role can be performed by a team leader, a test manager or a development manager, and one person can hold both roles at the same time ✅[^ctfl-1].
- **The UK DDaT "quality assurance testing (QAT)" role family** has three roles, quality assurance test analyst, test engineer and test manager; a test engineer designs, builds, automates and executes test suites, applies test engineering standards and performs exploratory testing ✅[^ddat-te].
- A **quality assurance test analyst** interprets testing needs, creating and executing appropriate tests to ensure quality and alignment with requirements ✅[^ddat-qa].

### 2.4 Artifacts (ISTQB Glossary)

- A **test strategy** is a description of how to perform testing to reach test objectives under given circumstances; a **test plan** is documentation that describes test objectives, means and schedule for achieving test coordination ✅[^tbok-glossary].
- A **test approach** is the manner of implementing test tasks; **entry criteria** and **exit criteria** are the sets of conditions for officially starting and officially completing a defined task ✅[^tbok-glossary].
- A **test level** is a specific instantiation of a test process; a **test type** is a group of test activities based on specific test objectives aimed at specific characteristics of a component or system ✅[^tbok-glossary].

How they nest is in §3.2: the plan follows the strategy, and the approach sits inside the plan.

### 2.5 The product quality model (ISO/IEC 25010)

ISTQB syllabi state that the ISO 25000 family defines a product quality model (ISO/IEC 25010, 2023), which evaluates the software itself and has nine quality characteristics, and a quality-in-use model (ISO/IEC 25019, 2023); and that "interaction capability" is a new term that replaces usability in the 2023 version ✅[^tbok-25010]. CTFL v4.0.1 lists the non-functional characteristics as performance efficiency, compatibility, usability (also known as interaction capability), reliability, security, maintainability, portability (also known as flexibility) and safety, and names functional completeness, functional correctness and functional appropriateness as what functional testing checks ✅[^ctfl-2]. The full list of 2023 sub-characteristics was not read.

## 3. How it works

### 3.1 The QA loop around QC

1. QC activities, testing first among them, evaluate work products and report defects.
2. Testing uses the results to fix defects; QA uses them as feedback on the processes (§1).
3. Root cause analysis (§2.2) turns a defect into a process change.

### 3.2 Planning: from strategy to plan

- A test plan documents the means and schedule for achieving test objectives, serves as a means of communication with stakeholders, and demonstrates that testing will adhere to the existing test policy and test strategy (or explains why it deviates); its typical content is the context of testing, assumptions and constraints, stakeholders, communication, a risk register, the test approach, and budget and schedule ✅[^ctfl-5].
- The test approach covers test levels, test types, test techniques, test deliverables, entry and exit criteria, independence of testing, metrics, test data and test environment requirements, and deviations from the test policy and test strategy; CTFL points to ISO/IEC/IEEE 29119-3 for more on test plan content ✅[^ctfl-5].

### 3.3 Levels and types

CTFL describes five test levels (component, component integration, system, system integration and acceptance testing), says component testing is normally performed by developers and acceptance testing should ideally be performed by the intended users, and addresses four test types (functional, non-functional, black-box, white-box) that can all be applied at all test levels ✅[^ctfl-2].

### 3.4 Shift left, the whole team and independence

- **Shift left** is CTFL's other name for the principle of early testing: test earlier, without neglecting testing later in the SDLC; its practices include reviewing specifications from a tester's perspective, writing test cases before the code, using continuous integration (CI) and better continuous delivery (CD), static analysis before dynamic testing, and non-functional testing from the component level where possible ✅[^ctfl-2].
- Shift left might cost extra training, effort or money earlier in the process, and is expected to save effort or costs later ✅[^ctfl-2].
- **Whole-team approach:** any team member with the necessary knowledge and skills can perform any task and everyone is responsible for quality; testers work with business representatives on acceptance tests and with developers to agree on the test strategy and test automation approaches ✅[^ctfl-1].
- **Independence:** work products can be tested by their author (no independence), peers in the same team (some), testers from outside the team within the organization (high) or testers from outside the organization (very high); for most projects it is usually best to test with multiple levels of independence ✅[^ctfl-1].

### 3.5 Choosing the mix of tests: quadrants and pyramid

- **Testing quadrants** (Brian Marick): tests are business facing or technology facing, and either support the team or critique the product; Q1 holds component and component integration tests, which should be automated and included in CI; Q2 functional tests, examples and user story tests; Q3 exploratory, usability and user acceptance testing; Q4 smoke tests and non-functional tests except usability ✅[^ctfl-5].
- **Test pyramid:** the higher the layer, the lower the granularity and isolation and the higher the execution time, so many small tests sit at the bottom and few end-to-end tests at the top; the number and naming of layers may differ, from Cohn's original unit, service and UI tests (2009) to unit, integration and end-to-end tests ✅[^ctfl-5].

### 3.6 From test result to release

- **Defect management** needs, at a minimum, a workflow from discovery to closure (log, analyze and classify, decide a response such as fix or keep as is, close) and rules for classification; a reported anomaly may turn out to be a real defect or something else, such as a false positive or a change request ✅[^ctfl-defects].
- **A pipeline as a chain of quality checks.** DORA (DevOps Research and Assessment) describes a continuous delivery pipeline: each change builds packages and runs unit tests; more comprehensive automated acceptance tests, and likely some non-functional tests, run against automatically deployed software; builds that pass go to manual exploratory and usability testing; and if no errors are found there, the app is considered releasable ✅[^dora].

## 4. Worked examples

### 4.1 Google Web Server: a process change with a measured result

In 2005, at one point more than 80% of production pushes of the Google Web Server (GWS) contained user-affecting bugs that had to be rolled back; the tech lead then required all new code changes to include tests that run continuously, and within a year the number of emergency pushes dropped by half, despite a record number of new changes every quarter ✅[^swe-book]. In the ISO terms of §2.1, the policy is a change to the process (QA) and the tests it required are checks on the product (QC).

### 4.2 Test Certified: a maturity ladder

Google's Test Certified Level 1 asked a team to set up a continuous build, track code coverage, classify tests as small, medium or large, identify flaky tests and create a fast test set, later levels added rules such as "no releases with broken tests", and by the time it was replaced by an automated approach in 2015 it had helped more than 1,500 projects improve their testing culture ✅[^swe-book].

### 4.3 Two numbers about test suites

- Flake arithmetic: with a 0.1% chance per test of failing when it should not and 10,000 tests run a day, a team investigates about 10 flakes a day (10,000 × 0.001 = 10) ✅[^swe-book].
- Pyramid in practice: as a very rough guideline, Google aims for about 80% narrow-scoped unit tests, 15% medium-scoped integration tests and 5% end-to-end tests ✅[^swe-book].

### 4.4 A published triage policy (GitLab)

GitLab's handbook grades general bugs from S1 Blocker (broken feature with no workaround, or data loss) through S2 Critical (unacceptably complex workaround) and S3 Major (a workaround exists) to S4 Low (functionality is inconvenient), and keeps priority, which indicates importance and guides scheduling, as a separate label ✅[^gitlab].

### 4.5 Starting with a different quadrant

Lisa Crispin reports that most projects would start with Q2 tests, but that she has worked on projects that started with performance testing (Q4) on an architecture spike, because performance was the most important criterion for the feature ✅[^crispin].

## 5. Reference & invariants

### 5.1 Rules from CTFL v4.0.1

- Entry criteria and exit criteria **should** be defined for each test level, and will differ based on the test objectives ✅[^ctfl-5].
- Typical exit criteria are measures of thoroughness (achieved coverage, unresolved defects, defect density, failed test cases) and binary yes/no criteria (planned tests executed, static testing performed, all defects found reported, all regression tests automated); running out of time or budget can also be a valid exit criterion, if the stakeholders have reviewed and accepted the risk to go live without further testing ✅[^ctfl-5].
- In Agile development, exit criteria are often called the Definition of Done, and the entry criteria a user story must fulfil to start development or testing are called the Definition of Ready ✅[^ctfl-5].
- The defect management process **must** be followed by all involved stakeholders; a defect report logged during dynamic testing typically includes a unique identifier, a title, date, issuing organization and author, the test object and environment, context, a description of the failure that allows reproduction, expected and actual results, severity, priority to fix, status, and references ✅[^ctfl-defects].
- The seven testing principles: testing shows the presence, not the absence, of defects; exhaustive testing is impossible; early testing saves time and money; defects cluster together; tests wear out; testing is context dependent; absence-of-defects fallacy ✅[^ctfl-principles].

### 5.2 Values from DORA

Developers should be able to get feedback from automated tests in less than ten minutes, both on local workstations and from the CI system, and no one should be able to declare work "dev complete" unless automated acceptance tests are passing ✅[^dora].

### 5.3 Skill levels in the UK DDaT framework (role pages updated 28 August 2026)

Grades are Civil Service job grades: EO (Executive Officer), HEO (Higher Executive Officer), SEO (Senior Executive Officer), G7 and G6 (Grade 7, Grade 6). Skill levels are four ascending steps: Awareness, Working, Practitioner, Expert. The table gives each role level, its most common grades and the level of its skills ✅[^ddat-te] ✅[^ddat-qa]:

| Level | Test engineer | Quality assurance test analyst |
|---|---|---|
| 1. Associate | EO; all six skills at Awareness | EO; all six skills at Awareness |
| 2. Main level | HEO, SEO; all at Working | HEO, SEO; at Working, except test engineering at Awareness |
| 3. Senior | SEO, G7; all at Practitioner | HEO, SEO; at Practitioner, except test engineering at Awareness |
| 4. Lead | SEO, G7, G6; all at Expert | G7, G6; at Expert, except test engineering at Awareness |

Since 30 May 2025 both roles have the same six skills: communicating between the technical and non-technical; designing and executing tests; managing, reporting and resolving defects; test and quality planning; test engineering; and test analysis ✅[^ddat-te] ✅[^ddat-qa]. What grows with level: a senior test engineer advocates full team ownership of quality testing activities, encouraging early engagement, and a lead test engineer sets the test engineering strategy and leads continuous testing, identifying opportunities to test earlier ✅[^ddat-te].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "QA equals testing"

- **Why it is wrong:** CTFL states plainly that testing and QA are not the same; QA is process-oriented and preventive, testing is product-oriented and corrective (§1).
- **Harm:** treating verification as the whole of quality runs into what CTFL calls the absence-of-defects fallacy: thoroughly testing all the specified requirements and fixing all the defects found could still produce a system that does not fulfil the users' needs and expectations, does not help the customer's business goals, and is inferior to competing systems ✅[^ctfl-principles].
- **Instead:** keep testing as QC and add the QA work testing does not do: use test results as feedback on the processes (§1), and carry out validation in addition to verification ✅[^ctfl-principles].

### 6.2 Misconception: "Quality is the QA team's job alone"

- **Why it is wrong:** CTFL says QA is the responsibility of everyone on a project (§1), and the whole-team approach makes everyone responsible for quality (§3.4).
- **Harm:** a Thoughtworks practitioner writes that quality is not the sole responsibility of a QA, and that if the whole team does not take quality seriously, the release of new features will always be delayed, or buggy software gets released ✅[^thoughtworks].
- **Instead:** DORA's research finds that developers being primarily responsible for creating and maintaining automated test suites, with acceptance test failures easy for them to fix, drives improved performance; when other groups own test automation, suites are frequently broken and developers write code that is hard to test; testers still pair with developers on the suites and do exploratory and usability testing ✅[^dora].

### 6.3 Misconception: "Testing happens at the end, as a gate"

- **Why it is wrong:** CTFL's early-testing principle says defects removed early do not cause subsequent defects in derived work products, and that static and dynamic testing should both start as early as possible ✅[^ctfl-principles].
- **Harm:** defects in work products produced earlier in the SDLC, if undetected, often lead to defective work products later in the lifecycle ✅[^ctfl-1]; and the late discovery of non-functional defects can pose a serious threat to the success of a project ✅[^ctfl-2].
- **Instead:** shift left (§3.4), and find each error with the fastest category of test: when acceptance or exploratory testing finds an error, add a unit test so it is caught faster, earlier and cheaper next time ✅[^dora]. Gates do not disappear: exit criteria still close each test level (§5.1), and shift left does not mean neglecting later testing (§3.4).

### 6.4 Misconception: "100% code coverage means quality"

- **Why it is wrong:** code coverage only expresses which part of a system the tests executed, not how effective they are at detecting regression faults ✅[^pseudo].
- **Example:** in the same study, one test of a `Calculation` class reaches 100% method, statement and branch coverage, yet would not detect an `add` method whose body is empty, because both 0 and 6 are even numbers; the authors call such a method pseudo-tested ✅[^pseudo].
- **Harm:** faults in pseudo-tested methods would not be detected by the covering tests and could cause failures ✅[^pseudo]. Martin Fowler (Rank 6) adds that a coverage target is too easy to reach with low-quality testing, at worst assertion-free tests, and that he would expect thoughtful testing to give coverage in the upper 80s or 90s and be suspicious of anything like 100% ✅[^fowler-coverage].
- **The condition that matters (governs Fowler's single range):** the study found about 9% to 19% of test-executed methods pseudo-tested in projects with unit tests, against 6% to 72% with system tests, so method coverage is a usable approximation for unit tests but not a valid indicator for system tests (Rank 2) ✅[^pseudo]. Fowler's range therefore holds, at best, for unit-test suites.
- **Earlier research disagrees with itself:** the study reports that Wong et al. found coverage correlates with fault detection better than test-set size does, while Inozemtseva and Holmes found that high coverage does not indicate an effective suite ✅[^pseudo].
- **Instead:** run coverage tools every so often to find untested code and ask whether it worries you; Fowler suggests testing is enough when bugs rarely escape into production and people are rarely hesitant to change code for fear of production bugs ✅[^fowler-coverage]. Proving tests by sabotage is covered in [characterization-tests.md](../../testing/characterization-tests.md).

### 6.5 Misconception: "QA, QC and tester are synonyms"

- **Why it is wrong:** ISO 9000:2015 defines QA and QC as two different parts of quality management (§2.1); CTFL makes testing one form of QC among others (§1); and CTFL and DDaT name separate roles (§2.3). The Thoughtworks author adds that "quality assurance" as a job title is a response to the older title "Quality Control", which comes from manufacturing, where a Quality Controller checks finished products for flaws ✅[^thoughtworks].
- **Harm:** the sources state no harm of the naming itself; they state the harm of the role it collapses into. A QA acting as a Quality Controller has to turn new features away because of poor quality ✅[^thoughtworks]; and CTFL warns that independent testers may be isolated from the development team, may be seen as a bottleneck or blamed for release delays, and that developers may lose a sense of responsibility for quality ✅[^ctfl-1].
- **Instead:** name the accountability (assurance of the process, control of the product) separately from the role that performs it, using the definitions in §2.

### 6.6 Other pitfalls, trade-offs and conflicts

- **Checking is not testing.** Citing Elisabeth Hendrickson, Thoughtworks writes that testing = checking + exploring: automated tests check for bugs you already know could exist, and manual exploratory testing finds the ones you do not know about ✅[^thoughtworks].
- **Independence as a wall, and when it is needed.** Atlassian writes that the traditional notion that testers must be independent from developers creates a "wall" that discourages developers from caring about the quality of their work ✅[^atlassian]. CTFL keeps a condition on the alternative: the whole-team approach may not always be appropriate, for instance in safety-critical work that needs a high level of test independence ✅[^ctfl-1].
- **Ice-cream cone and hourglass.** Many end-to-end tests with few integration or unit tests give suites that tend to be slow, unreliable and difficult to work with; many end-to-end and unit tests with few integration tests still cause many end-to-end failures that medium-scope tests would catch more quickly ✅[^swe-book].
- **Flaky tests: rerun or reject?** Software Engineering at Google (Rank 3, the governing side): automatic reruns trade CPU cycles for engineering time and make sense at low flakiness but only delay fixing the root cause; tests begin to lose value as flakiness approaches 1%, and Google's own rate hovers around 0.15% ✅[^swe-book]. DORA (Rank 4) says not to tolerate flaky tests at all ✅[^dora]; that holds as the goal, while the lower-numbered source allows reruns as a stop-gap at low rates.
- **ISO and ISTQB definitions are not interchangeable.** ISTQB's QA entry reuses ISO's wording without "part of quality management", and its QC entry is about evaluating a component or system rather than fulfilling quality requirements (§2.1, §2.2). Use ISO's terms for an organization's quality management system and ISTQB's for software testing work.
- **Which ISO/IEC 25010 edition CTFL uses.** A test automation syllabus still says the CTFL section 2.2.2 characteristics are defined by ISO/IEC 25010:2011 ✅[^tbok-25010]; CTFL v4.0.1 itself lists the 2023 names (interaction capability, flexibility, safety) beside the older ones (§2.5), which settles it for the 2023 edition.
- **Arbitrated conflict: does a QA team belong in a cross-functional team?** DORA (Rank 4) governs: testers and QA teams continue to have an important role: pairing with developers on automated suites, exploratory and usability testing, and curating test suites ✅[^dora]. The Practical Test Pyramid article (Rank 6) calls a centralised QA team a big anti-pattern in a DevOps world of cross-functional teams, and suggests a community of practice or quality guild may own end-to-end tests instead ✅[^vocke]. It is kept here as the lower-ranked view; its target is a centralised team, while DORA describes testers working with developers, so the two need not exclude each other. CTFL lets test management tasks that span teams sit with test managers outside the development team (§2.3) but does not settle whether a separate QA team should exist.
- ⚖️ open conflict: **"quality assurance" or "quality assistance"?** Thoughtworks (Rank 4) keeps the QA title for helping build quality into the development process ✅[^thoughtworks]; Atlassian (Rank 4) says that, because everyone on its development teams is responsible for quality, its QA team provides quality assistance rather than quality assurance ✅[^atlassian].

## References
- [Quality assurance (ISTQB Testing Body of Knowledge search: glossary and CTFL v4.0.1 §1.2.2)](https://tbok.istqb.org/search?q=%22quality%20assurance%22) — ISTQB, living. Rank 1. Backs: ISTQB QA definition. [^tbok-qa]
- [ISTQB Glossary entries: quality control, test strategy, test plan, entry and exit criteria, test level, test type, testing](https://tbok.istqb.org/search?q=%22quality%20control%22%2C%20%22test%20management%22%2C%20%22test%20level%22%2C%20%22test%20type%22%2C%20%22test%20strategy%22%2C%20%22test%20approach%22%2C%20%22test%20plan%22%2C%20%22entry%20criteria%22%2C%20%22exit%20criteria%22%2C%20%22defect%22%2C%20%22failure%22%2C%20%22error%22%2C%20%22testing%22) — ISTQB, living. Rank 1. Backs: §2.2, §2.4. [^tbok-glossary]
- [CTFL v4.0.1 chapter 1 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-1) — ISTQB, living. Rank 1. Backs: testing vs QA, error/defect/failure, the two roles, whole-team approach, independence and its drawbacks. [^ctfl-1]
- [CTFL v4.0.1 chapter 2 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-2) — ISTQB, living. Rank 1. Backs: shift left, test levels, test types, ISO/IEC 25010 characteristics. [^ctfl-2]
- [CTFL v4.0.1 chapter 5 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-5) — ISTQB, living. Rank 1. Backs: test plan, entry and exit criteria, Definition of Done and Ready, quadrants, test pyramid. [^ctfl-5]
- [CTFL v4.0.1 testing principles (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-) — ISTQB, living. Rank 1. Backs: seven principles, early testing, absence-of-defects fallacy. [^ctfl-principles]
- [Defect report (ISTQB Testing Body of Knowledge: CTFL v4.0.1 §5.5)](https://tbok.istqb.org/search?q=%22defect%20report%22) — ISTQB, living. Rank 1. Backs: defect management workflow and defect report content. [^ctfl-defects]
- [Test engineer — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/test-engineer) — UK Government, 2026. Rank 1. Backs: QAT role family, test engineer levels, grades and skills. [^ddat-te]
- [Quality assurance test analyst — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/quality-assurance-test-analyst) — UK Government, 2026. Rank 1. Backs: QA test analyst definition, levels and skills. [^ddat-qa]
- [BS EN ISO 9000:2026 Quality management. Fundamentals and vocabulary](https://knowledge.bsigroup.com/products/quality-management-fundamentals-and-vocabulary-2/standard) — BSI, 2026. Rank 1. Backs: the 2026 edition supersedes 2015; some definitions modified. [^bsi-9000]
- [Issue Triage](https://handbook.gitlab.com/handbook/product-development/how-we-work/issue-triage/) — GitLab, living. Rank 1. Backs: §4.4 (GitLab's own policy). [^gitlab]
- [ISO/IEC 25010 (ISTQB Testing Body of Knowledge search across syllabi)](https://tbok.istqb.org/search?q=%22ISO%2FIEC%2025010%22) — ISTQB, living. Rank 1. Backs: product quality model, 2023 term change, edition note. [^tbok-25010]
- [Will My Tests Tell Me If I Break This Code?](https://arxiv.org/html/1611.07163) — Niedermayr, Juergens, Wagner (arXiv), 2016. Rank 2. Backs: §6.4 pseudo-tested methods, coverage vs effectiveness. [^pseudo]
- [EU Agency for Railways glossary export (reproduces ISO 9000:2015(en) entries)](https://www.era.europa.eu/sites/default/files/glossary_export.csv?t=1735084800013) — European Union Agency for Railways, living. Rank 3. Backs: ISO 9000:2015 definitions and clause numbers. [^iso9000]
- [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) — Google, living. Rank 3. Backs: §4.1–4.3, flaky tests, test-suite anti-patterns. [^swe-book]
- [Capabilities: Test automation](https://dora.dev/capabilities/test-automation/) — DORA, 2025. Rank 4. Backs: pipeline, ten-minute feedback, dev-complete rule, developer-owned suites, fastest test category, flaky tests, role of testers. [^dora]
- [Is QA Dead?](https://www.thoughtworks.com/insights/blog/qa-dead) — Thoughtworks, 2015. Rank 4. Backs: misconceptions 2 and 5, checking vs testing, QA vs QC title history. [^thoughtworks]
- [Inside Atlassian: introducing Atlassian QA](https://www.atlassian.com/blog/developers/introducing-atlassian-qa) — Atlassian, 2013. Rank 4. Backs: quality assistance, independence wall. [^atlassian]
- [Test Coverage](https://martinfowler.com/bliki/TestCoverage.html) — Martin Fowler, 2012. Rank 6. Backs: coverage targets, what to measure instead. [^fowler-coverage]
- [The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html) — Ham Vocke (martinfowler.com), 2018. Rank 6. Backs: centralised QA team as anti-pattern. [^vocke]
- [Using the Agile Testing Quadrants](https://lisacrispin.com/2011/11/08/using-the-agile-testing-quadrants/) — Lisa Crispin, 2011. Rank 6. Backs: §4.5. [^crispin]

## Related
- [Characterization tests for code that has none](../../testing/characterization-tests.md) — pinning behavior with Gherkin scenarios and proving tests by sabotage.
- [testing/](../../testing/index.md) — the testing topic.
- [Software delivery roles](../index.md) — the other roles (software engineer, scrum master, product owner) this one works with.
- Per-language coverage tooling: [.NET testing](../../dotnet/tooling/testing.md), [Bun coverage and reporters](../../bun/testing/test-config-coverage-reporters.md), [Rust tests and documentation](../../rust/best-practices/tests-and-documentation.md).

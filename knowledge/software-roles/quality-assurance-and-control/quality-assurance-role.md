---
schema: knowledge-doc/v1
type: concept
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["ISO 9000:2015 (terms; superseded by ISO 9000:2026, whose text was not read)", "ISTQB CTFL syllabus v4.0.1 and ISTQB Glossary", "UK Government DDaT capability framework, role pages updated 28 August 2026"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [quality-assurance, qa, iso-9000, istqb, whole-team, shift-left, root-cause-analysis, process-improvement, quality-assistance]
derived-from: [software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md]
ranked-sources: true
---

# Quality assurance (QA): the process view of quality

## Summary
**TL;DR:** In ISO 9000:2015, quality assurance (QA) is the part of quality management focused on providing confidence that quality requirements will be fulfilled ✅[^iso9000]. The ISTQB (International Software Testing Qualifications Board) Certified Tester Foundation Level (CTFL) syllabus calls QA a process-oriented, preventive approach that is the responsibility of everyone on a project ✅[^ctfl-1]. A QA role therefore works on how software is made and helps the whole team own quality; checking the finished product is quality control.
**Use this when:** you define what a QA role or QA team is accountable for; someone uses "QA" to mean "the people who test at the end"; you decide where testing sits in the lifecycle.
**Not this doc:** checking the product, testing and who performs it → [quality-control-role.md](quality-control-role.md); role levels and skills → [skills-by-level.md](skills-by-level.md); test plans, exit criteria and defect reports → [practices-and-artifacts.md](practices-and-artifacts.md).

## Problem
CTFL v4.0.1 notes that people often use "testing" and "quality assurance" interchangeably, although they are not the same ✅[^ctfl-1]. When "QA" comes to mean "the testers", three readings follow: QA is the same as testing, quality is one group's job, and testing is a gate just before release. Each one leaves the process that produced a defect unexamined; Edge cases gives the sourced harm of each.

## Mental model
**Analogy:** an airline's safety programme against the walk-around inspection of one aircraft. The programme (checklists, crew training, and the review after every incident that changes the checklists) makes every flight likely to be safe: that is assurance. The walk-around before one take-off checks one aircraft: that is control. The programme's output is confidence in how flights are run, not a verdict on one plane.

**Artifact:** one defect and its two responses (an illustrative record, invented to show the shape):

```text
Defect D-112: order total wrong for currencies with 3 decimal places
Found in:      system testing                 Severity: major
QC response:   fix the rounding; add a regression test for 3-decimal currencies
QA response:   root cause = the user story never stated currency precision
               -> add "currency precision stated" to the Definition of Ready
               -> check how many open stories lack a precision rule
```

CTFL backs both lines: test results are used by testing to fix defects, and by QA as feedback on how well the development and test processes are performing ✅[^ctfl-1].

## How it works

### Where QA sits in quality management (ISO 9000:2015)
1. Quality management can include quality policies, quality objectives and processes to achieve them through four parts: quality planning, quality assurance, quality control and quality improvement ✅[^iso9000].
2. Of these, QA is focused on providing confidence that quality requirements will be fulfilled, while quality control is focused on fulfilling them ✅[^iso9000]. The control side is in [quality-control-role.md](quality-control-role.md).
3. Edition: BSI (the British Standards Institution) states that BS EN ISO 9000:2026 supersedes the 2015 edition, is identical to ISO 9000:2026, and has some definitions modified, without saying which ✅[^bsi-9000]. The 2026 text was not read, so whether the QA definition changed is not known.

### What QA does in software (ISTQB)
- The ISTQB Glossary defines QA as activities focused on providing confidence that quality requirements will be fulfilled ✅[^tbok-qa].
- CTFL: QA focuses on the implementation and improvement of processes, works on the basis that a good process followed correctly generates a good product, and applies to both the development and the testing processes ✅[^ctfl-1].
- **The feedback loop**, in order:
  1. Testing produces results, and the team uses them to fix defects ✅[^ctfl-1].
  2. QA reads the same results as feedback on the development and test processes ✅[^ctfl-1].
  3. Root cause analysis, typically performed when a failure occurs or a defect is identified, finds the fundamental reason for the problem ✅[^ctfl-1].
  4. The team changes the process at that root cause, as in the artifact above: that change, not the fix, is the QA output.

### Who is accountable
- **Everyone, by definition.** CTFL makes QA the responsibility of everyone on a project ✅[^ctfl-1]. In its whole-team approach, any team member with the necessary knowledge and skills can perform any task, and everyone is responsible for quality ✅[^ctfl-1].
- **What testers add in the whole team.** They help business representatives create suitable acceptance tests and work with developers to agree on the test strategy and test automation approaches ✅[^ctfl-1].
- **Who owns the automated suites.** DORA (DevOps Research and Assessment) finds that developers being primarily responsible for creating and maintaining automated test suites drives improved performance, and that testers and QA teams continue to have an important role: pairing with developers on those suites, exploratory and usability testing, and curating test suites ✅[^dora].
- **The role that leads it.** In the UK Government DDaT (Digital, Data and Technology) framework, a senior test engineer advocates for full team ownership of quality testing activities, encouraging early engagement, and a lead test engineer leads continuous testing, identifying opportunities to test earlier ✅[^ddat-te]. The full ladder is in [skills-by-level.md](skills-by-level.md).

### The main process lever: testing earlier
CTFL calls its early-testing principle "shift left": testing is done earlier in the software development lifecycle (SDLC), without neglecting testing later in it ✅[^ctfl-2]. Its practices (reviewing specifications as a tester, test cases before code, continuous integration) are listed in [practices-and-artifacts.md](practices-and-artifacts.md).

## Worked example
**Google Web Server (GWS), 2005**, as Software Engineering at Google tells it ✅[^swe-book].

| Step | What happened |
|---|---|
| Before | At one point, more than 80% of production pushes contained user-affecting bugs that had to be rolled back |
| Process change | The tech lead required all new code changes to include tests, and those tests ran continuously |
| After one year | Emergency pushes had dropped by half, despite a record number of new changes every quarter |

**Reading it as QA:** the change fixed no single defect. It changed how every change is made (a process rule) and was judged by a process outcome (how often emergency pushes were needed). Each test the rule required is a quality-control check on the product; the rule that demands them is assurance.

## Edge cases

| Case | What happens | Why |
|---|---|---|
| Misconception: "QA equals testing" | Thoroughly testing all specified requirements and fixing all defects found could still produce a system that does not fulfil users' needs and expectations, does not help the customer's business goals, and is inferior to competing systems: CTFL's absence-of-defects fallacy ✅[^ctfl-principles] | Testing is product-oriented and corrective, QA process-oriented and preventive ✅[^ctfl-1]; CTFL adds that validation should be carried out in addition to verification ✅[^ctfl-principles] |
| Misconception: "Quality is the QA team's job alone" | A Thoughtworks practitioner writes that if the whole team does not take quality seriously, the release of new features will always be delayed, or buggy software gets released ✅[^thoughtworks]. DORA: when groups other than developers own test automation, test suites are frequently broken ✅[^dora] | CTFL makes QA everyone's responsibility (How it works). The QA role's job becomes making that shared ownership work |
| Misconception: "Testing happens at the end, as a gate" | Defects in work products produced earlier in the SDLC, if undetected, often lead to defective work products later ✅[^ctfl-1]; the late discovery of non-functional defects can pose a serious threat to the success of a project ✅[^ctfl-2] | CTFL's early-testing principle: defects removed early do not cause subsequent defects in derived work products, and static and dynamic testing should both start as early as possible ✅[^ctfl-principles]. Gates do not vanish: exit criteria should still be defined for each test level ([practices-and-artifacts.md](practices-and-artifacts.md)) |
| Safety-critical work | The whole-team approach may not fit | CTFL: depending on the context it may not always be appropriate; in safety-critical situations a high level of test independence may be needed ✅[^ctfl-1] |
| Arbitrated conflict: a separate QA team inside cross-functional teams | DORA (Rank 4) governs: testers and QA teams continue to have an important role, pairing with developers, testing exploratorily and curating suites ✅[^dora] | The Practical Test Pyramid article (Rank 6) calls a centralised QA team a big anti-pattern in a DevOps world of cross-functional teams, and suggests a community of practice or quality guild may own end-to-end tests ✅[^vocke]. It is the lower-ranked view; it targets a centralised team, while DORA describes testers working with developers, so the two need not exclude each other |
| ⚖️ open conflict: "quality assurance" or "quality assistance"? | Thoughtworks (Rank 4) keeps the QA title for helping build quality into the software development process ✅[^thoughtworks] | Atlassian (Rank 4) says that because everyone on its development teams is responsible for quality, its QA team provides quality assistance rather than quality assurance ✅[^atlassian]. No Rank 1 source settles the name |
| ISO 9000:2026 | The QA definition quoted here may have been reworded | BSI says some definitions were modified in 2026 without naming them ✅[^bsi-9000] |

## Trade-offs

| Option | Gains | Costs |
|---|---|---|
| Shift left (test earlier) | Expected to save effort or costs later in the process ✅[^ctfl-2] | Might bring extra training, effort or costs earlier in the process ✅[^ctfl-2] |
| A QA group that stands apart from development | Independence from the author; CTFL says most projects are usually best tested with multiple levels of independence ✅[^ctfl-1] | Atlassian writes that the traditional notion that testers need to be independent from developers to be effective creates a "wall" that discourages developers from caring about the quality of their work ✅[^atlassian]; CTFL's own list of drawbacks is in [quality-control-role.md](quality-control-role.md) |

## Takeaways
- Give every escaped defect two answers: a product fix (control) and a process change at its root cause (assurance). [rule-candidate]
- Make quality a whole-team responsibility; the QA role's job is to make that ownership work, not to be the last check.
- Start static and dynamic testing as early as possible, and still close each test level with exit criteria.
- Quote ISO 9000 definitions with their edition: 2015 is what was read; 2026 supersedes it.

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Quality assurance (ISTQB Testing Body of Knowledge search: glossary and CTFL v4.0.1 §1.2.2)](https://tbok.istqb.org/search?q=%22quality%20assurance%22) — ISTQB, living. Rank 1. Backs: ISTQB definition of QA. [^tbok-qa]
- [CTFL v4.0.1 chapter 1 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-1) — ISTQB, living. Rank 1. Backs: testing vs QA, test results, root cause analysis, whole-team approach, safety-critical exception, levels of independence, early defects. [^ctfl-1]
- [CTFL v4.0.1 chapter 2 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-2) — ISTQB, living. Rank 1. Backs: shift left and its costs, late non-functional defects. [^ctfl-2]
- [CTFL v4.0.1 testing principles (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-) — ISTQB, living. Rank 1. Backs: absence-of-defects fallacy, early testing. [^ctfl-principles]
- [Test engineer — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/test-engineer) — UK Government, 2026. Rank 1. Backs: senior and lead test engineer responsibilities. [^ddat-te]
- [BS EN ISO 9000:2026 Quality management. Fundamentals and vocabulary](https://knowledge.bsigroup.com/products/quality-management-fundamentals-and-vocabulary-2/standard) — BSI, 2026. Rank 1. Backs: the 2026 edition supersedes 2015; some definitions modified. [^bsi-9000]
- [EU Agency for Railways glossary export (reproduces ISO 9000:2015(en) entries)](https://www.era.europa.eu/sites/default/files/glossary_export.csv?t=1735084800013) — European Union Agency for Railways, living. Rank 3. Backs: ISO 9000:2015 quality management, QA and QC definitions. [^iso9000]
- [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) — Google, living. Rank 3. Backs: Worked example (GWS). [^swe-book]
- [Capabilities: Test automation](https://dora.dev/capabilities/test-automation/) — DORA, 2025. Rank 4. Backs: developer-owned suites, role of testers and QA teams, broken suites. [^dora]
- [Is QA Dead?](https://www.thoughtworks.com/insights/blog/qa-dead) — Thoughtworks, 2015. Rank 4. Backs: harm of quality as one group's job; QA title. [^thoughtworks]
- [Inside Atlassian: introducing Atlassian QA](https://www.atlassian.com/blog/developers/introducing-atlassian-qa) — Atlassian, 2013. Rank 4. Backs: quality assistance, independence "wall". [^atlassian]
- [The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html) — Ham Vocke (martinfowler.com), 2018. Rank 6. Backs: Edge cases, centralised QA team as anti-pattern (lower-ranked view). [^vocke]
- `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [quality-assurance-and-control-deep-dive.md](quality-assurance-and-control-deep-dive.md) — the full investigation, with all five misconceptions.
- [quality-control-role.md](quality-control-role.md) — the product view: QC, testing and who performs it.
- [skills-by-level.md](skills-by-level.md) — DDaT test engineer and QA test analyst levels.
- [practices-and-artifacts.md](practices-and-artifacts.md) — test strategy, plan, criteria, quadrants, pyramid, defect reports.
- [Quality assurance and quality control](index.md) — this subtopic.
- [Software delivery roles](../index.md); [software engineer](../software-engineer/index.md), [scrum master](../scrum-master/index.md), [product owner](../product-owner/index.md) — the roles that share whole-team quality.

---
schema: knowledge-doc/v1
type: reference
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["UK Government DDaT capability framework, test engineer and quality assurance test analyst pages updated 28 August 2026", "ISTQB CTFL syllabus v4.0.1 (roles only)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [quality-assurance, testing, roles, skills, levels, career-ladder, ddat, test-engineer, test-analyst, civil-service-grades]
derived-from: [software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md]
ranked-sources: true
---

# Test engineer and QA test analyst levels and skills (DDaT)

## Summary
**TL;DR:** The only public, company-neutral ladder in the saved sources is the UK Government's DDaT (Digital, Data and Technology) capability framework. Its test engineer and quality assurance test analyst roles each have 4 role levels, and since 30 May 2025 both share the same six skills, rated on four ascending skill levels: Awareness, Working, Practitioner, Expert ✅[^ddat-te] ✅[^ddat-qa]. The two roles climb the same way except that the QA test analyst's test engineering skill stays at Awareness at every level ✅[^ddat-qa].
**Use this when:** you need the level names, their usual Civil Service grades, the skill level DDaT expects per role level, or how responsibility grows from associate to lead.
**Not this doc:** what each role does and who performs QC → [quality-control-role.md](quality-control-role.md); the QA accountability → [quality-assurance-role.md](quality-assurance-role.md); the practices behind the skills → [practices-and-artifacts.md](practices-and-artifacts.md).

## Scope
- **Covered:** DDaT's test engineer and quality assurance test analyst, as their role pages stood when read (both last updated 28 August 2026) ✅[^ddat-te] ✅[^ddat-qa]. DDaT groups them with the test manager as its three quality assurance testing (QAT) roles ✅[^ddat-te].
- **Not covered:** the DDaT test manager role page, which was not read; any other ladder. No other company-neutral ladder, such as SFIA (Skills Framework for the Information Age) levels, was among the saved sources, so none is given here.
- **Not a ladder:** the ISTQB Foundation syllabus (CTFL) names two roles, a test management role and a testing role, and says one person can hold both at the same time ✅[^ctfl-1]. It gives them no levels.
- **Grades:** DDaT's grades are UK Civil Service job grades: EO (Executive Officer), HEO (Higher Executive Officer), SEO (Senior Executive Officer), G7 (Grade 7) and G6 (Grade 6) ✅[^ddat-te].

## Catalog

### Skill levels

| Skill level | Position |
|---|---|
| Awareness | first of four ascending levels ✅[^ddat-te] |
| Working | second of four ✅[^ddat-te] |
| Practitioner | third of four ✅[^ddat-te] |
| Expert | fourth of four ✅[^ddat-te] |

### The six skills (both roles, since 30 May 2025)

| # | Skill |
|---|---|
| 1 | Communicating between the technical and non-technical |
| 2 | Designing and executing tests |
| 3 | Managing, reporting and resolving defects |
| 4 | Test and quality planning |
| 5 | Test engineering |
| 6 | Test analysis |

Source for the list and the date: ✅[^ddat-te] ✅[^ddat-qa].

### Role levels, grades and skill levels

| Role level | Test engineer: most common grades | Test engineer: skill level | QA test analyst: most common grades | QA test analyst: skill level |
|---|---|---|---|---|
| 1. Associate | EO | all six at Awareness ✅[^ddat-te] | EO | all six at Awareness ✅[^ddat-qa] |
| 2. Main level (test engineer; quality assurance test analyst) | HEO, SEO | all six at Working ✅[^ddat-te] | HEO, SEO | five at Working; test engineering at Awareness ✅[^ddat-qa] |
| 3. Senior | SEO, G7 | all six at Practitioner ✅[^ddat-te] | HEO, SEO | five at Practitioner; test engineering at Awareness ✅[^ddat-qa] |
| 4. Lead | SEO, G7, G6 | all six at Expert ✅[^ddat-te] | G7, G6 | five at Expert; test engineering at Awareness ✅[^ddat-qa] |

### What grows with level (test engineer)

| Role level | Responsibility DDaT names |
|---|---|
| 3. Senior | Advocates for full team ownership of quality testing activities, encouraging early engagement ✅[^ddat-te] |
| 4. Lead | Sets the strategy for test engineering; leads continuous testing, identifying opportunities to test earlier ✅[^ddat-te] |

## Lookup notes
- **Grades overlap.** SEO appears at three test engineer levels (main, senior, lead), so a grade does not identify a role level; the grades are the ones each level is "most often" performed at ✅[^ddat-te].
- **Test engineering separates the two roles.** Read the QA test analyst column as a test-analysis ladder: its test engineering skill never rises above Awareness ✅[^ddat-qa].
- **The pages change.** Both pages were last updated on 28 August 2026 ✅[^ddat-te] ✅[^ddat-qa]; re-read them before quoting a grade.
- **Mapping to CTFL.** The test management role is mainly focused on test planning, monitoring, control and completion, and the testing role on test analysis, design, implementation and execution ✅[^ctfl-1]. DDaT's "test and quality planning" and "designing and executing tests" skills cover similar ground, but neither source maps one onto the other.

## Takeaways
- Use DDaT's four skill levels as a shared vocabulary when describing a test role's expectations; do not invent levels it does not define.
- Tell a test engineer from a QA test analyst by the test engineering skill, not by grade.
- Expect whole-team quality advocacy from senior level and test-earlier strategy from lead level.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [CTFL v4.0.1 chapter 1 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-1) — ISTQB, living. Rank 1. Backs: the two CTFL roles and their activities. [^ctfl-1]
- [Test engineer — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/test-engineer) — UK Government, 2026. Rank 1. Backs: QAT role family, grades, skill levels, six skills, test engineer levels and responsibilities. [^ddat-te]
- [Quality assurance test analyst — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/quality-assurance-test-analyst) — UK Government, 2026. Rank 1. Backs: QA test analyst levels, grades and skill levels. [^ddat-qa]
- `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [quality-assurance-and-control-deep-dive.md](quality-assurance-and-control-deep-dive.md) — the full investigation.
- [quality-control-role.md](quality-control-role.md) — what testers and test roles do.
- [quality-assurance-role.md](quality-assurance-role.md) — the QA accountability these levels grow into.
- [practices-and-artifacts.md](practices-and-artifacts.md) — the planning, defect and test-design practices behind the skills.
- [Quality assurance and quality control](index.md) — this subtopic; [Software delivery roles](../index.md); [software engineer](../software-engineer/index.md), [architect](../architect/index.md) — other DDaT ladders.

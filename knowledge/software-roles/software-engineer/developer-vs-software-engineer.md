---
schema: knowledge-doc/v1
type: concept
topic: software-roles/software-engineer
status: verified
applies-to: ["UK Government Digital and Data Profession Capability Framework, software developer role (updated 2025-08-29)", "IEEE-CS/ACM Software Engineering Code of Ethics and Professional Practice (1999)", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [software-engineer, software-developer, developer, job-titles, iso-24765, ddat, bls, open-conflict]
derived-from: [software-roles/software-engineer/software-engineer-deep-dive.md]
ranked-sources: true
---

# "Developer" versus "software engineer": what the sources say

## Summary
**TL;DR:** No source in this set draws a firm line between the titles "software developer" and "software engineer". The vocabulary defines a software developer as a "person who creates software" ✅[^sevocab], the UK government framework calls its role "software developer" ✅[^ddat], and only the US Bureau of Labor Statistics relates the two, listing software engineers as one type of software developer ✅[^bls]. A team that uses both titles has to define the difference itself.
**Use this when:** someone asks whether a software engineer outranks a developer, a job ladder uses both titles, or a statement about "what developers do" needs the framework it comes from.
**Not this doc:** what the role is accountable for → [role-and-accountabilities.md](role-and-accountabilities.md); level names and skill levels → [skills-by-level.md](skills-by-level.md).

## Problem
The two titles are used side by side, often as if one were senior to the other or implied a qualification. People then argue about the title instead of the job, or copy a claim about "developers" from one country's framework into a context where it does not hold (Edge cases).

## Mental model
**Analogy:** "cook" and "chef" in restaurants. Each kitchen decides what the words mean on its own staff list; picture a cookery handbook that defines "cooking" and "a person who cooks" but never ranks the two words. The software sources behave the same way: each names its own unit (a person, a government role, an occupation, a set of tasks), and none of them ranks the two titles against each other.

**Artifact:** the entry a team writes in its own role glossary once it accepts that no standard decides for it. The comments show which line borrows from which source.

```yaml
# role-glossary.yaml: the team, not a standard, fixes the difference
software-developer:
  meaning: "person who creates software"        # ISO/IEC/IEEE 24765 wording
  levels: "DDaT role levels 1-9"                 # if the team adopts the UK ladder
software-engineer:
  meaning: "software developer who also plans scope and order of work and may direct others"  # BLS description
  levels: "same ladder; title chosen by the team"
ethics: "IEEE-CS/ACM Code applies to both"       # applies to anyone claiming or aspiring to be a software engineer
```

## How it works
Each source attaches the word to something different:

1. **The vocabulary (a person).** ISO/IEC/IEEE 24765, served online by the IEEE Computer Society as SEVOCAB, defines a software developer as a "person who creates software"; its note says they often work with other developers for a software manufacturer, or in-house for their own organization ✅[^sevocab]. A developer, from ISO/IEC 25000:2014, is an individual or organization that performs development activities, including requirements analysis, design and testing through acceptance ✅[^sevocab]. The vocabulary defines the activity, software engineering, in two senses; they are set out in [role-and-accountabilities.md](role-and-accountabilities.md).
2. **The UK framework (a government role).** The UK Government Digital and Data Profession Capability Framework (DDaT, the short name in its web address) names the role software developer: someone who "designs, runs and improves software that meets user needs" ✅[^ddat]. The word engineering appears in one of its skill names, "Programming and build (software engineering)" ✅[^ddat], not in the title.
3. **The US occupational handbook (an occupation).** The US Bureau of Labor Statistics (BLS) lists software engineers as one type of software developer: they take a broad view of a project's system and software requirements, plan its scope and order of work, and may direct software developers, quality assurance analysts and testers ✅[^bls]. Its projections table gives software developers the SOC Code 15-1252 ✅[^bls]; "SOC Code" is the page's own label, and reading it as the occupation's number in the US classification is this doc's gloss.
4. **The Code of Ethics (anyone doing the work).** The IEEE-CS/ACM Code applies to "anyone claiming to be or aspiring to be a software engineer" ✅[^ethics], so its duties do not depend on the title on the contract. How it defines software engineers by the work they contribute to is in [role-and-accountabilities.md](role-and-accountabilities.md).
5. **Software Engineering at Google (tasks).** The book suggests that "we might need to delineate" programming tasks (development) from software engineering tasks (development, modification, maintenance) ✅[^sweg-1]: a line between tasks over time, hedged, and not between job titles.

**This doc's reading of the five:** only BLS relates the two titles, and it nests software engineer inside the software developer occupation with a broader planning scope. The others separate activities or roles, not titles. So the difference, where a team wants one, is the team's own definition.

## Worked example
One person, three frameworks:

- **UK role.** At DDaT role level 4, a senior developer "delivers and integrates software to form a complete service" ✅[^ddat].
- **US occupation.** The same work falls within BLS's software developers, SOC Code 15-1252 ✅[^bls]. If the person also plans the project's scope and order of work and directs testers, BLS's description of software engineers fits ✅[^bls].
- **Ethics.** Whichever title they hold, the Code applies to them (How it works 4).

Output: "senior developer" (UK role), "software developer, possibly a software engineer" (US occupation), and bound by the Code either way. The three labels do not contradict each other as long as each statement names its framework.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| ⚖️ open conflict: is writing code the developer's primary job? | The two Rank 1 sources answer differently | DDaT: in the role "you will: be responsible for writing clean, secure code following a test-driven approach" ✅[^ddat]. BLS: "Although writing code is not their primary responsibility, developers must have a strong background in computer programming"; developers design the program and work closely with programmers who write code, though some developers write code themselves ✅[^bls]. No Rank 1 source settles it; each describes its own classification (a UK government role, a US occupation), so name the framework when stating what a developer does |
| "A software engineer outranks a developer" | Not supported as a rule | BLS puts software engineers inside the software developer occupation, with broader planning scope ✅[^bls]; DDaT's 9 role levels run from apprentice developer to principal developer - management under the developer title ✅[^ddat]. Seniority sits in the level, not in the word |
| "Engineer means licensed" | No source here states it | Among its purposes, the SWEBOK Guide supports certification and licensing of software engineers ✅[^swebok]; supporting licensing is not the same as making a licence a condition of the title |
| "Google defines developers and engineers differently" | It distinguishes tasks, and only tentatively | "we might need to delineate" programming tasks from software engineering tasks ✅[^sweg-1] |

## Takeaways
- Name the framework (DDaT, BLS, the vocabulary, the Code) whenever you say what a "developer" or "software engineer" does. [rule-candidate]
- If a ladder uses both titles, write down the team's own difference; no standard in this set supplies one.
- Put seniority in the level, not in the choice between "developer" and "engineer".

## Verification status
- Verified: 20 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Software Engineering Body of Knowledge (SWEBOK)](https://www.computer.org/education/bodies-of-knowledge/software-engineering) — IEEE Computer Society, living (Guide V4.0 2024, v4.0a 2025). Rank 1. Backs: Edge cases, licensing. [^swebok]
- [SEVOCAB search results for "software" (ISO/IEC/IEEE 24765 vocabulary)](https://pascal.computer.org/sev_display/search.action?term=software) — IEEE Computer Society and ISO/IEC JTC 1/SC 7, living. Rank 1. Backs: Summary; How it works 1. [^sevocab]
- [Software developer - Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/software-developer) — UK Government, 2020, last updated 2025. Rank 1. Backs: Summary; How it works 2; Worked example; Edge cases. [^ddat]
- [Code of Ethics for Software Engineers](https://www.computer.org/education/code-of-ethics) — IEEE Computer Society and ACM (IEEE-CS/ACM joint task force SEEPP), 1999. Rank 1. Backs: How it works 4. [^ethics]
- [Software Developers, Quality Assurance Analysts, and Testers (Occupational Outlook Handbook)](https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm) — U.S. Bureau of Labor Statistics, living. Rank 1. Backs: Summary; How it works 3; Worked example; Edge cases. [^bls]
- [Software Engineering at Google, chapter 1: What Is Software Engineering?](https://abseil.io/resources/swe-book/html/ch01.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: How it works 5; Edge cases. [^sweg-1]
- `knowledge/software-roles/software-engineer/software-engineer-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/software-engineer-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [software-engineer-deep-dive.md](software-engineer-deep-dive.md) — the full investigation.
- [role-and-accountabilities.md](role-and-accountabilities.md) — what the role answers for, whatever the title.
- [skills-by-level.md](skills-by-level.md) — the DDaT developer ladder and SFIA levels.
- [practices-and-artifacts.md](practices-and-artifacts.md) and [review-a-change.md](review-a-change.md) — the shared practices.
- [Software engineer subtopic](index.md) and [Software delivery roles](../index.md).
- [Architect](../architect/index.md) and [QA and QC](../quality-assurance-and-control/index.md) — roles BLS and DDaT place next to the developer.

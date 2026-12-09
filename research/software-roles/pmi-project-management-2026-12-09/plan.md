# Plan: PMI on project management and the project manager (T-212)

Run: `research/software-roles/pmi-project-management-2026-12-09` · written 2026-12-09 · status: awaiting V's approval

## Question

How does PMI (the Project Management Institute) describe project management and the project manager, in its own public pages: the definition of project management; the PMBOK Guide Eighth Edition (November 2025) structure, with its six principles and seven performance domains as PMI names them; the three delivery approaches (predictive, adaptive, hybrid); the project manager's duties and skills; the PMI Talent Triangle's three areas; the CAPM and PMP certifications as evidence of levels, and the PMP exam domains; the Agile Practice Guide Second Edition (with Agile Alliance, July 2026); PMI's risk-management publications and their view that a risk can be a threat or an opportunity; and the four values of the PMI Code of Ethics and Professional Conduct.

The doc describes what PMI's public pages state. It must say plainly that the PMBOK Guide's full text (a members-only PDF), the Agile Practice Guide's text, the risk practice guide's text and the PMP Exam Content Outline PDF were not read, unless a worker finds and saves a public copy from PMI itself.

## Sub-questions, one per profile

- **taxonomy** — PMI's own names, as its pages spell them, for: project management (its definition) and project manager / "Project Professional"; the PMBOK Guide Eighth Edition and "The Standard for Project Management"; the six principles and the seven performance domains (the PMBOK page phrases the principles as verbs, "adopt a holistic view, focus on value, …": find whether PMI gives them titled names, and the domains' exact names); "focus areas"; the three approaches (predictive, adaptive, hybrid) and how they map to the Agile Practice Guide's "predictive, agile and hybrid life cycles"; the Talent Triangle's three areas (ways of working, power skills, business acumen) and their former names if a source states the rename; the PMP exam domains (the page says "people, processes, and business environment"); CAPM, PMP, PDU (professional development unit), PMI-RMP, GAC (Global Accreditation Center); "threat" and "opportunity". Check each against the terms `knowledge/software-roles/` already uses (`project manager`, `delivery manager`, `life cycle`, `delivery approach`, `tailoring`, `risk register`).
- **ground-truth** — the exact facts, each with its number and date as PMI's page has it: the project management definition; the PMBOK Guide Eighth Edition's page count, publication date, edition changes (retains the Seventh Edition's principles and performance domains, reintroduced non-prescriptive process guidance, AI, PMOs and procurement); the PM's duties and skills lists; the Talent Triangle requirement for renewal (continuing education in all three areas); PMP eligibility (education plus 2 to 5 years of experience managing projects, 35 hours of training, what counts as experience), exam length and time, the exam domains and, if a source gives them, their weights; CAPM eligibility (no experience, 23 hours of education, age 18, secondary degree), exam length and time, the roles it leads to; the Agile Practice Guide Second Edition's date, pages, Agile Alliance collaboration and contents; the risk standard (2019) being replaced by the practice guide (September 2024), and the threats-and-opportunities wording; the Code of Ethics' four values, its effective date (17 November 2025) and who must comply.
- **practitioner** — how others who work with PMI's material describe it in practice: the Agile Alliance's own page on the Agile Practice Guide Second Edition (what each organization contributed); how practitioners choose among predictive, adaptive and hybrid, and tailor; how the certifications are used as evidence of level (CAPM as entry, PMP after experience) and what the PMP Exam Content Outline's tasks say a project manager does, from a source that quotes it; how the risk practice guide's threat-and-opportunity view shows up in practice (opportunity responses).
- **pitfall** — misconceptions about PMI's material, each stated by a source that refutes it: that the PMBOK Guide is a prescriptive methodology; that the Seventh Edition's 12 principles (or the Sixth Edition's process groups and knowledge areas) are still current; that the PMP covers only predictive (waterfall) work; that the PMP needs the same experience for everyone, or that the CAPM needs experience; that a risk is only a threat; that the Talent Triangle still uses its old names; that the Code of Ethics binds only PMI members; and the harm of acting on each, as the source states it.

## Out of scope, and what knowledge/ already covers

Out of scope: PRINCE2, GovS 002, ISO 21502, the UK Government DDaT delivery manager and Wikipedia's PMBOK edition history (beyond a one-line comparison); PMI's other certifications (PgMP, PfMP, PMI-ACP, PMI-RMP beyond naming it); exam preparation, fees and renewal cycles beyond what a level needs; pay and hiring; one company's job ladder.

Docs that already cover part of it, which the doc links to under `## Related` instead of repeating:
- `knowledge/software-roles/project-manager/project-manager-deep-dive.md` — ISO 21502, PRINCE2 7, DDaT, status reporting; PMBOK editions from Wikipedia (Rank 5), including the Eighth Edition's project definition ("temporary initiative in a unique context undertaken to create value"). The new doc checks those PMBOK facts against PMI's own pages; a mismatch goes under `## 6.`.
- `knowledge/software-roles/project-manager/role-and-accountabilities.md`, `skills-by-level.md`, `practices-and-artifacts.md` — the three docs T-212 will add PMI rows to (each says today that PMI could not be read).
- `knowledge/software-roles/project-manager/project-risk-and-baselines-deep-dive.md` and `build-and-maintain-a-risk-register.md` — risk registers and threat/opportunity responses from UK sources; PMI's risk wording was missing.
- `knowledge/software-roles/scrum-master-vs-project-manager.md`, `po-vs-product-manager-vs-project-manager.md`, `role-boundaries-deep-dive.md` — role boundaries; the latter lists "the PMI Agile Practice Guide's team roles" as not covered.
- `knowledge/software-roles/software-engineer/role-and-accountabilities.md` — the IEEE-CS/ACM Code of Ethics, for a one-line comparison with PMI's code at most.

## Settings

- `topic:` `software-roles/project-manager`
- `MODE:` full-verified
- `CAP:` 4 sources per profile (seeds not counted)
- pmi.org: the 10 pages below are already in `cache/` and `sources.json` (read through V's built-in browser) and answer "cached". Workers must not fetch any other pmi.org URL; they list the PMI pages they would want (for example the PMP Exam Content Outline, PMBOK Eighth Edition "what's new" pages, the Code of Ethics PDF) in their ledger notes, for V to save. pmi.org has no rule in `source-ranks.json`, so it is tier B and the judge ranks it.

## Seeds per profile

| Profile | Seeds |
|---|---|
| taxonomy | `https://www.pmi.org/standards/pmbok`, `https://www.pmi.org/about/what-is-project-management`, `https://www.pmi.org/certifications/certification-resources/maintain/earn-pdus`, `https://www.pmi.org/certifications/project-management-pmp`, `https://www.pmi.org/standards/agile` |
| ground-truth | all 10: the five above, plus `https://www.pmi.org/about/what-is-a-project-manager`, `https://www.pmi.org/certifications/certified-associate-capm`, `https://www.pmi.org/standards/risk-management`, `https://www.pmi.org/standards/risk-management-in-portfolios`, `https://www.pmi.org/about/ethics/guidelines` |
| practitioner | `https://www.pmi.org/about/what-is-a-project-manager`, `https://www.pmi.org/about/what-is-project-management`, `https://www.pmi.org/standards/agile`, `https://www.pmi.org/certifications/project-management-pmp` |
| pitfall | `https://www.pmi.org/standards/pmbok`, `https://www.pmi.org/standards/risk-management`, `https://www.pmi.org/certifications/project-management-pmp`, `https://www.pmi.org/certifications/certified-associate-capm`, `https://www.pmi.org/certifications/certification-resources/maintain/earn-pdus`, `https://www.pmi.org/about/ethics/guidelines` |

## Gaps already visible in the seeds (for the workers to try to close)

- The PMBOK page lists the six principles as verb phrases and the seven domains as single words (governance, scope, schedule, finance, stakeholders, resources, risk); PMI's titled names may only be in the PDF.
- The PMP page states "3+ years" and lists 5, 4, 3 years by education, plus 2 years for a GAC-accredited degree: the request's "3 to 5 years" leaves out the GAC path. The page names the exam domains but not their weights; the Exam Content Outline is a separate PMI document.
- The Talent Triangle page gives the three areas, but not their former names.
- The `risk-management` page is the 2019 Standard, now replaced by the September 2024 Practice Guide: the doc must not present the Standard as current.
- PMI's "what is project management" definition ("application of knowledge, skills, tools, and techniques …") may differ from what the existing deep dive quotes from Wikipedia for the Eighth Edition; any difference goes under `## 6.`.

## Token estimate

- 4 workers × about 135k = about 540k (likely less: the seeds are short pages, 1 to 3.6k characters each).
- Judge: at most 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds (about 630k).
- Orchestrator: about 200k.
- Total: about 950k with one judge round; about 1.4M at worst.

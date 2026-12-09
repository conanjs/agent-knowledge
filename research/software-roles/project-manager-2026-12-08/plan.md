# Plan: the project manager in software delivery (deep dive)

- Run: `research/software-roles/project-manager-2026-12-08`
- Date: 2026-12-08
- Status: approved by V in chat (relayed by the coordinator, 2026-12-08)

## Question

What is the project manager in software delivery accountable for, according to the public, company-neutral standards and frameworks (PMI's PMBOK Guide and Talent Triangle, ISO 21502, PRINCE2, the UK Government DDaT delivery manager profile)? What skills does the role need at each level? Which practices (planning and baselines, risk register and risk responses, stakeholder engagement, tailoring for predictive, agile and hybrid delivery) have reported outcomes? And which common misconceptions cause harm, and what should be done instead?

The doc must also say which standard texts were not read in full: PMBOK, ISO 21502 and the PRINCE2 manual are paywalled, so the run relies on their free official pages (abstracts, overviews, the publisher's own summaries).

## Sub-questions, one per profile

### taxonomy
Fix the vocabulary before the other workers search. Find, from PMI, ISO, AXELOS/PeopleCert and GOV.UK pages, the definitions of: project, project management, project manager, program and portfolio (as PMI separates them), project sponsor, project board / executive (PRINCE2), project life cycle, development approach (predictive, adaptive/agile, hybrid), baseline, risk (threat and opportunity), risk register, risk response, stakeholder, tailoring, and delivery manager (DDaT). Record where two frameworks use different terms for the same thing (e.g. PMI "sponsor" vs PRINCE2 "Executive"; PMBOK 7 "principles" and "performance domains" vs PMBOK 6 "knowledge areas" and "process groups"). Confirm which PMBOK edition is current (7th, or an 8th published by 2026) from PMI's own page.

### ground-truth
What the official sources say, as exactly as their free pages allow:
- PMI: the current PMBOK Guide edition and its publication year; its principles and performance domains (names and count); what the standard says the project manager is accountable for; the PMI Talent Triangle (its sides, their current names, and what each covers); what PMI says about the Agile Practice Guide and its relation to PMBOK.
- ISO 21502:2020: its scope from the ISO abstract (what it gives guidance on, who it is for); what it says about the project manager and the sponsor, as far as the abstract or the free preview (ISO OBP) shows.
- PRINCE2: the current edition (7th, 2023 update?) and its principles, practices (formerly themes) and processes as named on the official AXELOS/PeopleCert pages; the project manager's role in PRINCE2 (day-to-day management within tolerances set by the project board).
- UK Government DDaT: the delivery manager role profile, its role levels (associate, delivery manager, senior, lead, head of delivery?), the skills listed for each level with their required level (awareness, working, practitioner, expert), and how DDaT relates it to the project manager / programme delivery roles.
- Record each fact's version and date, and mark each standard as "read in full" or "free summary only".

### practitioner
Practices as practitioners and public bodies apply them, with reported outcomes where any exist:
- planning and baselines: scope, schedule and cost baselines, change control against them, rolling-wave planning;
- risk register and risk responses: the fields a register holds, response strategies for threats and opportunities (avoid, transfer, mitigate, accept, escalate; exploit, share, enhance), owners, review cadence;
- stakeholder engagement: identifying and analysing stakeholders, engagement planning, communication;
- tailoring: choosing predictive, agile or hybrid; what the PMI Agile Practice Guide recommends for project managers in agile settings (servant leadership, where the PM role sits);
- the GOV.UK Service Manual's account of the delivery manager in a service team;
- outcome evidence: PMI Pulse of the Profession or other published studies linking practices (risk management, stakeholder engagement, sponsor support, maturity) to project success, with their sample and method.

### pitfall
Misconceptions and failure modes, each with its harm and what to do instead, from sources that state them:
- "project management equals scheduling" (the PM as a Gantt-chart keeper; ignoring value, risk, stakeholders);
- "agile teams need no project management" (what PMI's Agile Practice Guide and others say about project management work in agile delivery, and who does it);
- "the project manager also owns product decisions" (the boundary with the Product Owner: who decides what to build and its order);
- other documented failure modes: a risk register kept as a compliance artefact and never reviewed, baselines that are never re-baselined or re-baselined to hide variance, watermelon (green-outside, red-inside) status reporting, command-and-control in agile teams.
Each entry needs the source that names the belief, what breaks, for whom and how badly.

## Out of scope

- A full comparison of project manager, scrum master and product owner: a separate cross-role run covers the boundaries in depth; this doc keeps it to a short section and links to the sibling subtopics.
- Programme and portfolio management beyond their definitions.
- Certification exam preparation (PMP, CAPM, PRINCE2 Practitioner), salaries, hiring, one company's job ladder.
- Tool tutorials (Jira, MS Project).
- Earned value management formulas in depth (named as a control technique only, if a source covers it).

Existing `knowledge/` coverage: none on this topic. The `software-roles/` folders are empty indexes. Docs to link under `## Related`:
- `knowledge/software-roles/index.md` (the topic)
- `knowledge/software-roles/scrum-master/index.md` and `knowledge/software-roles/product-owner/index.md` (the roles the PM is most often confused with)
- `knowledge/ai-agents/spec-driven-development-deep-dive.md` uses "stakeholders" only in the ISO/IEC/IEEE 42010 architecture sense; not linked.

## Doc settings

- `topic:` `software-roles/project-manager`
- `MODE:` full-verified
- `CAP:` 4 sources per profile
- Target: at most 80 ✅ claims

## Seeds per profile (each to be confirmed by the worker before use)

| Profile | Seeds |
|---|---|
| taxonomy | https://www.pmi.org/about/learn-about-pmi/what-is-project-management |
| ground-truth | https://www.pmi.org/standards/pmbok ; https://ddat-capability-framework.service.gov.uk/role/delivery-manager ; https://www.iso.org/standard/74947.html (ISO 21502:2020 abstract) |
| practitioner | https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team |
| pitfall | none |

## Token estimate

| Item | Estimate |
|---|---|
| 4 research workers × about 135k (cap 4) | about 540k |
| Judge round 1: up to 80 claims × about 2,600 | about 210k |
| Up to 2 patch rounds, a new judge each | up to about 420k |
| Orchestrator (reading passages, writing, scripts) | about 150k |
| Total | about 900k with one judge round, up to about 1.3M with two patch rounds |

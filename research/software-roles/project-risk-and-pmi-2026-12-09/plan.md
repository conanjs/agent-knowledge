# Plan: project risk management, baselines and change control, and PMI's view of the project manager

Run: `research/software-roles/project-risk-and-pmi-2026-12-09` (tracker item T-209, approved by V on 2026-12-09).

## Question

How does a project manager build, run and review a project risk register, keep baselines and control changes to them, and how does PMI (the Project Management Institute) describe the project manager's role and skills? Every step must have a source, because the doc will be synthesized into a how-to, `build-and-maintain-a-risk-register.md`, and into PMI rows in the existing project-manager docs.

Source rule for this run (approved by V in chat, 2026-12-09): when an official page refuses the fetch tool, a worker may save and cite its archived copy on the Wayback Machine (`web.archive.org`). The References entry cites the archive URL, names the original publisher (for example "PMI, archived copy of 2025-xx-xx") and gives the snapshot date. `classify-source.mjs` gives `web.archive.org` URLs no rank (tier B), so the judge ranks each one. The report will list them; no `source-ranks.json` rule is added without V.

## Sub-questions per profile

### taxonomy
Find the exact terms and their official definitions, so later workers search for the right things:
- risk, threat, opportunity, risk owner, risk register, risk appetite, probability (or likelihood) and impact, inherent and residual risk, risk response, and each response strategy's name for threats (avoid, transfer, mitigate, accept, and escalate if PMI lists it) and for opportunities (exploit, share, enhance, accept), with the source that names each set;
- baseline (scope, schedule, cost, performance measurement), variance, tolerance, change request, change control;
- the PMBOK Guide's current edition (7th or 8th) and the names of its principles and performance domains; the three areas of the PMI Talent Triangle; the team roles of the PMI Agile Practice Guide.
Where the knowledge base already uses a term (tolerance and exception from PRINCE2, delivery manager from DDaT), keep that wording.
Seed: `https://www.iso.org/standard/65694.html` (ISO 31000:2018 abstract); the free ISO Online Browsing Platform (OBP) preview of ISO 31000's terms, if it can be saved.

### ground-truth
Find what Rank 1 sources state, with their modal verbs (shall, should, may):
- the UK Government Orange Book (HM Treasury): its risk-management principles, what it says about risk owners, risk registers or risk records, risk appetite, and review frequency;
- the Government Functional Standard GovS 002 (Project Delivery): its "shall" and "should" statements on risk, issues, baselines, change control and planning;
- the PMBOK Guide's edition, principles and performance domains, from PMI's own pages or their archived copies;
- ISO 31000:2018: only what its free official pages state (abstract, scope, OBP terms).
Seeds: `https://www.gov.uk/government/publications/orange-book`; `https://www.gov.uk/government/publications/project-delivery-functional-standard`; `https://web.archive.org/web/2025/https://www.pmi.org/standards/pmbok`.

### practitioner
Find how practitioners carry out each step, from official guidance first:
- building the register: its fields (description, cause and effect, owner, probability, impact, score, response, actions, status, dates), identification techniques, qualitative analysis with a probability and impact matrix, choosing a response for a threat or an opportunity, assigning owners, and the review cadence;
- setting a baseline, measuring variance against it, and running change control (who raises, assesses, approves, and when a baseline may be changed);
- the PMI Talent Triangle and the Agile Practice Guide's team roles, from PMI's pages or archived copies;
- the UK Government Teal Book chapters on risk and on planning (archived copies allowed).
Seeds: archived copies of PMI's Talent Triangle and Agile Practice Guide pages; the Teal Book risk and planning chapters on gov.uk.

### pitfall
Find each misconception, the harm of acting on it as a source states it, and what to do instead:
- "a risk register is kept for compliance and rarely reviewed";
- "re-baselining is how to deal with variance";
- "risk management only covers threats";
- any other documented failure in project risk practice (for example optimism bias, risks without an owner, scores never updated), preferably from official reviews (National Audit Office, Infrastructure and Projects Authority, PMI).
Seeds: none.

## Out of scope, and docs that already cover part of it

Linked, not repeated:
- `knowledge/software-roles/project-manager/project-manager-deep-dive.md`: ISO 21502 scope, PRINCE2 7 (including tolerances and exceptions), the DDaT delivery manager, stakeholder engagement, status reporting and watermelon reports, the misconceptions about scheduling and agile;
- `knowledge/software-roles/project-manager/role-and-accountabilities.md`: who owns project risk among the roles, decision boundaries;
- `knowledge/software-roles/project-manager/practices-and-artifacts.md`: planning before scheduling, stakeholder heat maps, status-reporting practice (its Lookup notes name risk registers, baselines and PMI as gaps; this run fills them);
- `knowledge/software-roles/project-manager/skills-by-level.md`: DDaT levels (the Talent Triangle is added beside it, not into it);
- `knowledge/software-roles/quality-assurance-and-control/write-a-test-strategy.md`: product and project risks in a test strategy;
- `knowledge/software-roles/decision-rights-raci.md`, `knowledge/software-roles/scrum-master-vs-project-manager.md`, `knowledge/software-roles/po-vs-product-manager-vs-project-manager.md`: role boundaries.

Not covered: enterprise or board-level risk management beyond what a project needs; quantitative risk analysis (Monte Carlo simulation, expected monetary value) beyond a mention if a source gives one; earned value management in depth; certification and exam content; any company's own process; the paywalled text of ISO 31000 and the PMBOK Guide (only free official pages describing them).

## Run settings

- `topic:` `software-roles/project-manager` (existing folder). Proposed file name when V commits it: `project-risk-baselines-and-pmi-deep-dive.md`.
- `MODE`: full-verified. `CAP`: 4 sources per profile. Doc limit: at most 80 ✅ claims.
- Seeds per profile: as listed under each sub-question; each is confirmed by its worker before use.
- Fallback: if an archived PMI page cannot be saved either, the PMI part stays a reported gap; Wikipedia (Rank 5) is not used to fill it, since the existing deep dive already holds that material.

## Token estimate

- 4 workers at about 135k each: about 540k.
- Judge: at most 80 claims at about 2,600 tokens each: about 210k per round; up to 3 rounds (1 plus 2 patch rounds): 210k to 630k.
- Orchestrator (reading passages, writing, scripts): about 250k.
- Total: about 1.0M with one judge round; about 1.4M at most.

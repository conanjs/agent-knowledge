# Plan: Scrum Master deep dive

Run: `research/software-roles/scrum-master-2026-12-08` · Date: 2026-12-08 · Status: awaiting V's approval

## Question

What is the Scrum Master in Scrum, what is it accountable for and to whom, which skills and stances does the work need and how do they grow with experience, which practices (with reported outcomes) does it use, and which common beliefs about it are wrong, with their harm and what to do instead? Company-neutral: no one company's job ladder.

The doc must give material for four later synthesized docs: `role-and-accountabilities` (concept), `skills-by-level` (reference), `practices-and-artifacts` (reference), and a how-to on facilitating a Sprint Retrospective.

## Sub-questions per profile

- **taxonomy**: Which terms does the current Scrum Guide use for the Scrum Master and its context, and what does each mean? Must find: "accountability" (and why the guide stopped saying "role"), Scrum Team, Developers, Product Owner, "true leader who serves" (and what it replaced, "servant leader", per the guide's revision notes), self-managing (vs. the older "self-organizing"), impediment, the five events, the three artifacts and their commitments, the five values. Also: which Scrum Guide version is current on 2026-12-08 (confirm the 2020 edition is still the one served, and whether any later official edition exists), and which terms the Agile Manifesto principles contribute (self-organizing teams, sustainable pace, regular reflection). Rank 1 sources for definitions; the revision notes for term changes.
- **ground-truth**: What exactly does the Scrum Guide say the Scrum Master is accountable for and how it serves the Scrum Team, the Product Owner and the organization, with the guide's own modal verbs and conditions? Must find, with exact wording: the accountability list for the Scrum Team's effectiveness; each "serves the Scrum Team / Product Owner / organization in several ways" bullet; the Scrum Master's part in each event (Daily Scrum, Sprint Planning, Sprint Review, Sprint Retrospective, the timeboxes, who attends and who must); Sprint Retrospective purpose and inputs; the rule that the Scrum Team is self-managing and that the Developers decide how to turn Product Backlog items into Increments (the basis for "the SM does not assign tasks"). Also what the Kanban Guide (kanbanguides.org) states as Kanban's practices and flow measures, if a Scrum Master uses it with Scrum, and whether the Scrum.org "Kanban Guide for Scrum Teams" says who does what.
- **practitioner**: What skills and stances do experienced practitioners and the guide's publishers describe for the Scrum Master (facilitation, coaching, teaching, mentoring, impediment removal, servant / true leadership, change management), and how do they grow with experience? Must find: a published, company-neutral competency or level model (for example Scrum.org's Professional Scrum Master levels and competencies, Scrum Alliance's CSM / A-CSM / CSP-SM path, or the Agile Coaching Competency Framework), with what each level adds; concrete practices with reported outcomes: facilitating a Sprint Retrospective (structure, formats, follow-through on improvements), supporting the Daily Scrum without running it, making work visible (boards, Definition of Done, flow metrics), and using Kanban practices within Scrum. Prefer the originating organizations' own pages and vetted practitioner books over personal blogs.
- **pitfall**: Which beliefs about the Scrum Master are common and wrong, and what harm do they cause? Must find, each with its refutation and harm stated by a source: "the Scrum Master is the team's project manager or secretary", "the Scrum Master assigns tasks", "the Scrum Master role is part-time administrative work"; plus other documented anti-patterns (SM runs the Daily Scrum as a status meeting, SM as the team's only impediment fixer, Retrospectives without follow-up, SM also acting as Product Owner) with what to do instead. Each misconception should, where possible, be refuted by a Rank 1 passage (Scrum Guide), with the harm from a vetted source.

## Out of scope

- One company's job ladder, titles, hiring and pay.
- The Product Owner and Developers in depth (only where they touch the Scrum Master); the Product Owner gets its own run under `software-roles/product-owner`.
- Project-manager practice (PMI, PRINCE2) beyond the contrast needed to refute "SM = project manager"; that has its own run under `software-roles/project-manager`.
- Scaling frameworks (SAFe, LeSS, Nexus) and certification exam preparation, except where a certification path is the published level model.
- Tool tutorials (Jira, Azure Boards).

Existing docs in `knowledge/`: none covers the Scrum Master. `knowledge/software-roles/index.md` and `knowledge/software-roles/scrum-master/index.md` are empty topic indexes (linked under `## Related`). `knowledge/ai-agents/spec-driven-development-deep-dive.md` mentions "retrospective" only for agent workflows and a BMAD "Scrum Master persona" (line 680), so it is linked as related only if the doc mentions AI-agent personas; otherwise left out.

## Settings

- `topic:` `software-roles/scrum-master` (exists).
- `MODE`: full-verified.
- `CAP`: 4 sources per profile.
- Seeds (each to be confirmed by its worker before use):
  - taxonomy: https://scrumguides.org/scrum-guide.html (Scrum Guide 2020, authors are the originators: expected Rank 1 by tier B rule 1); https://agilemanifesto.org/principles.html (originators: expected Rank 1). Suggested, not a seed: the guide's revision notes on scrumguides.org, for the "servant leader" to "true leader who serves" change.
  - ground-truth: https://scrumguides.org/scrum-guide.html.
  - practitioner: https://www.scrum.org/resources/what-is-a-scrum-master (Scrum.org, the guide co-author's organization, but not the guide: expected Rank 4, judge to re-rate); https://kanbanguides.org/ (the Kanban Guide by its authors: Rank 1 for Kanban claims only; note it is not the Scrum.org "Kanban Guide for Scrum Teams").
  - pitfall: none.
- All five seed URLs are tier B (`classify-source.mjs` has no rule for them); ranks are the writer's picks, re-rated by the judge.

## Token estimate

| Item | Estimate |
|---|---|
| 4 research workers at CAP 4 (about 135k each) | about 540k |
| Judge round 1, up to 80 claims at about 2,600 each | about 210k |
| Up to 2 patch rounds, each a new judge (often fewer claims re-checked, worst case all) | 0 to 420k |
| Orchestrator (reading passages, writing, scripts) | about 150k to 250k |
| **Total** | **about 0.9M (no patch round) to 1.4M (two patch rounds)** |

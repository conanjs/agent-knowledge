# Plan: ordering a Product Backlog toward a Product Goal

- **Request:** V asked to gather the skills and best practices of the product owner role into the knowledge base; on 2026-12-09 V approved tracker item T-210: find sources on ordering a Product Backlog toward a Product Goal, so the knowledge base can hold a how-to for it.
- **Run:** `research/software-roles/product-backlog-ordering-2026-12-09`
- **Doc:** `doc.md`, `schema: deep-dive/v1`, `topic: software-roles/product-owner`, company-neutral. It will later be synthesized into a how-to `order-a-product-backlog.md` (the steps a Product Owner follows), so every step the doc describes needs a source.
- **Mode:** `full-verified` (steps 1 to 10, with the knowledge-judge). **Cap:** 4 sources per profile.

## Question
How does a Product Owner order a Product Backlog toward a Product Goal: what the 2020 Scrum Guide requires and leaves open, which ordering techniques exist (MoSCoW, Cost of Delay and CD3, WSJF, value vs risk vs dependencies, Kano), what each one's defining source says its exact rules are, how a calculation runs with real numbers, and which beliefs about ordering are wrong and what harm they do?

Abbreviations: PO = Product Owner; CD3 = Cost of Delay Divided by Duration; WSJF = Weighted Shortest Job First; SAFe = Scaled Agile Framework; DSDM = Dynamic Systems Development Method; MoSCoW = Must have, Should have, Could have, Won't have this time.

## Sub-questions per profile

### taxonomy
Fix the terms and how they relate, before the other workers search. Must find: definitions of Product Backlog, ordering versus prioritizing, Product Backlog item, refinement, Product Goal; and the names of the ordering techniques with what each one is (a categorization such as MoSCoW, an economic measure such as Cost of Delay, a ratio such as CD3 or WSJF, a customer-satisfaction model such as Kano), plus the terms their sources use (urgency profile, job duration or job size, time criticality, risk reduction / opportunity enablement, must-be / one-dimensional / attractive quality). Each term must match the wording already used in `knowledge/software-roles/product-owner/` (for example "ordered", not "prioritized", for the Scrum backlog; "refinement", not "grooming").
Seeds: https://www.agilealliance.org/glossary/backlog/ (Agile Alliance glossary; confirm it before relying on it).

### ground-truth
The defining text of each rule, from the body that owns it. Must find:
- the 2020 Scrum Guide: who orders the Product Backlog and who is accountable for it, refinement (what it adds, who sizes), the Product Goal as the backlog's commitment, how the backlog changes at Sprint Review, and what the guide does not prescribe (no ordering technique named);
- MoSCoW as the DSDM / Agile Business Consortium handbook defines it: the four categories, their exact definitions, the rule on how much effort may be Must Have, contingency, and when categories are reviewed;
- WSJF as SAFe defines it: the formula, the Cost of Delay components, how job size stands in for duration, the relative-estimation scale, and SAFe's own worked example if it has one;
- Cost of Delay and CD3 from their originators (Don Reinertsen for Cost of Delay and WSJF's origin, Black Swan Farming / Joshua Arnold for CD3) when a primary page is freely readable;
- the Kano model from Noriaki Kano's own paper only if a free primary copy exists; otherwise report that none was found.
Seeds: https://scrumguides.org/scrum-guide.html ; https://www.agilebusiness.org/dsdm-project-framework/moscow-prioririsation.html (the slug "prioririsation" looks misspelled: confirm the URL resolves, else find the handbook's MoSCoW chapter on agilebusiness.org).

### practitioner
How ordering is done in practice, with numbers. Must find: a worked CD3 calculation and a worked WSJF calculation with real inputs and the resulting order; how practitioners weigh value against risk, learning and dependencies when ordering; how often and when the order is revisited (refinement, Sprint Review); how a PO orders toward one Product Goal (items that do not serve the goal). Prefer pages by named practitioners (Scrum.org, Mountain Goat Software, Roman Pichler, Black Swan Farming) over anonymous blogs.
Seeds: https://blackswanfarming.com/cost-of-delay/ ; https://framework.scaledagile.com/wsjf (confirm each before relying on it).

### pitfall
Misconceptions about ordering, each with its harm and what to do instead, from a named source. Must find at least: "ordering means sorting by business value only" (risk, learning, dependencies and cost of delay ignored); "every item needs a priority number" (or unique priority labels, or everything marked Must Have); "the backlog is ordered once at the start"; and the known failure modes of each technique (MoSCoW with too many Musts, WSJF with gamed or unnormalized scores, Cost of Delay estimates treated as precise, HiPPO or loudest-stakeholder ordering).
Seeds: none.

## Out of scope
- Backlog basics, user stories, INVEST, story mapping, Definition of Ready and Definition of Done: already in `knowledge/software-roles/product-owner/practices-and-artifacts.md` and `product-owner-deep-dive.md`. The doc links there and does not repeat them.
- Who owns and decides the backlog, the PO's authority, committee and proxy anti-patterns: `knowledge/software-roles/product-owner/role-and-accountabilities.md`.
- PO versus product manager versus project manager: `knowledge/software-roles/po-vs-product-manager-vs-project-manager.md`.
- Estimation techniques (story points, Planning Poker, velocity) beyond what a ratio needs as its denominator; roadmapping and portfolio management beyond SAFe's use of WSJF; any one company's process.

## Existing docs the deep dive links to (## Related)
- `knowledge/software-roles/product-owner/practices-and-artifacts.md` (its Scope says it does not cover a step-by-step ordering method: this run fills that gap)
- `knowledge/software-roles/product-owner/product-owner-deep-dive.md`
- `knowledge/software-roles/product-owner/role-and-accountabilities.md`
- `knowledge/software-roles/po-vs-product-manager-vs-project-manager.md`

## Settings
- `topic: software-roles/product-owner`
- `MODE: full-verified`
- `CAP: 4`
- Seeds: taxonomy 1, ground-truth 2, practitioner 2, pitfall 0 (listed above).
- Probes: none expected. The claims are about practices, not code; a CD3 or WSJF example is quoted from its source, not computed by a probe.

## Token estimate
- Workers: 4 × about 135k = about 540k.
- Judge: at most 80 claims × about 2,600 = about 210k per round; 1 to 3 rounds (up to 2 patch rounds) = about 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 150k to 250k.
- **Total: about 0.9M to 1.4M tokens.**

# Plan: Product Owner deep dive

- **Request (V):** gather the skills and best practices of software delivery roles into the KB; this run covers one role, the **Product Owner** (PO).
- **Doc:** `RUN/doc.md`, `schema: deep-dive/v1`, `topic: software-roles/product-owner` (existing folder, empty index).
- **MODE:** `full-verified`. **CAP:** 4 sources per profile.
- **Later synthesis targets** (not this run): role-and-accountabilities (concept), skills-by-level (reference), practices-and-artifacts (reference), how-to: ordering a Product Backlog toward a Product Goal. The doc's sections should keep these four apart so they split cleanly.

## Question

What is the Product Owner in Scrum (an accountability held by one person, not a committee), what is it accountable for and what may it decide, with the Scrum Guide's own modal verbs; how do public frameworks describe the related product manager role and its skill levels; which PO practices and artifacts have reported outcomes; and which common beliefs about the role are wrong, with their harm and what to do instead? Company-neutral.

## Sub-questions per profile

### taxonomy
Fix the vocabulary the other workers will search with, as the current Scrum Guide words it: Product Owner (and why the guide says "accountability", not "role"), Scrum Team, Product Goal, Product Backlog, Product Backlog item, ordering (versus "prioritizing"), value, Product Backlog refinement, Increment, Definition of Done, Sprint Goal, stakeholder. Record the guide's version and year from the page. Also fix the outside terms the practitioner and pitfall profiles need, each from its originator or a recognized glossary: user story, INVEST (each letter), story mapping, continuous discovery, output versus outcome, velocity. Note where "product manager" and "Product Owner" are used as distinct terms by the sources (one short fact; the full comparison is another run).
Seeds: https://scrumguides.org/scrum-guide.html ; https://www.agilealliance.org/glossary/invest/

### ground-truth
From normative or official sources: (a) the Scrum Guide's text on the Product Owner: accountable for maximizing the value of the product, for effective Product Backlog management (developing and communicating the Product Goal, creating and communicating Product Backlog items, ordering them, keeping the backlog transparent, visible and understood), that the PO may delegate the work but remains accountable, that the PO is one person, not a committee, that the organization must respect the PO's decisions, that those wanting to change the backlog do so by convincing the PO; the PO's part in Sprint Planning, Sprint Review and cancelling a Sprint; the exact modal verbs and conditions. (b) The UK Government Digital, Data and Technology (DDaT) Capability Framework profile of the product manager: its role levels, the skills listed per level and the skill levels each requires.
Seeds: https://scrumguides.org/scrum-guide.html ; https://ddat-capability-framework.service.gov.uk/role/product-manager
Confirm each seed loads and is the current version; record the version or "last updated" date.

### practitioner
How the product manager / PO works in practice, from public-sector service guides and recognized practitioners, with reported outcomes where the source gives them: what the GOV.UK Service Manual says the product manager does in a service team; backlog ordering approaches; user stories and the INVEST criteria; user story mapping (Jeff Patton or an equivalent primary source); continuous discovery (Teresa Torres or equivalent); stakeholder management; measuring outcomes rather than output. Prefer the originator's own page over a summary of it.
Seeds: https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team ; https://www.svpg.com/articles/ (an index page: pick specific articles from it; confirm each is by SVPG and on the topic).

### pitfall
For each of three misconceptions, a source that states it is wrong, what holds instead, and the harm of acting on it (what breaks, for whom, how badly, as the source says), plus what to do instead: (1) "the PO can be a committee"; (2) "the PO is a backlog clerk or a proxy who only relays stakeholder requests"; (3) "velocity equals value delivered". Also record other PO anti-patterns the sources document with their harm (for example an absent or unavailable PO, a PO without decision authority). Prefer a Rank 1 refutation (the Scrum Guide itself) where one exists, plus a practitioner source that describes the harm.
Seeds: none.

## Out of scope
- The full comparison of PO, product manager and project manager: a separate cross-role run covers it. This doc keeps it to a short paragraph that links to that run's doc once it exists.
- The Scrum Master accountability and Scrum events in depth: a separate run (`software-roles/scrum-master`). Events are mentioned only for the PO's part in them.
- One company's job ladder, hiring and pay; tool tutorials (Jira and similar).

## What `knowledge/` already covers
Nothing on the PO itself: `knowledge/software-roles/index.md` and `knowledge/software-roles/product-owner/index.md` are indexes with no docs. Partial overlaps to link, not repeat:
- `knowledge/testing/characterization-tests.md` (Gherkin scenarios, relevant to acceptance criteria on stories).
- `knowledge/ai-agents/spec-driven-development-deep-dive.md` (user stories with acceptance criteria as spec input; BMAD's Product Manager persona).
- `knowledge/software-roles/scrum-master/index.md` (sibling subtopic).

## Tokens (estimate)
- 4 workers at CAP 4: about 4 x 135k = 540k.
- Judge: at most 80 claims x 2,600 = about 210k per round; 1 round expected, at most 3 (2 patch rounds) = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 150k to 250k.
- **Total:** about 0.9M expected, 1.4M worst case.

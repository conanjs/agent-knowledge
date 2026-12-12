# Plan: the software architect role (deep dive)

Run: `research/software-roles/architect-2026-12-08` — written 2026-12-08, approved by V on 2026-12-08 (other DDaT architect pages in scope; ISO/IEC 25010 only through a free official page).

## Question

What is a software architect, as public standards and frameworks define the role: the vocabulary of ISO/IEC/IEEE 42010, the kinds of architect (enterprise, solution, technical/software) and their skill levels, what the architect is accountable for, which practices and artifacts the role uses (with reported outcomes), and which common beliefs about the role are wrong, what harm they do and what to do instead? Company-neutral.

## Sub-questions per profile

- **taxonomy** — Fix the terms the other workers will search with. Must find: the 42010 terms (architecture, architecture description, stakeholder, concern, viewpoint, view, plus model kind / correspondence / rationale if the summary defines them) from the standard editor's free summary, and which edition (2011 vs 2022) each definition comes from; the names and boundaries of the architect kinds (enterprise, solution, technical, software/application, data, security if listed) as the UK Government DDaT framework names them, and how C4 and arc42 name their own parts (C4 levels and "container"; arc42's sections). Output: a checked term list, with the edition or framework each term belongs to. Seeds: `https://c4model.com/`, `https://arc42.org/overview`.
- **ground-truth** — Normative and official definitions. Must find: the 42010 conceptual model and what the standard requires of an architecture description (which items are required, which only recommended; what was not readable because the standard is paywalled); the DDaT role pages for each architect kind with their skill levels (role levels such as associate, architect, lead, principal, chief or as named; the skills and levels each requires); SEI material on quality attributes and quality-attribute scenarios (the six parts of a scenario) and on the Architecture Tradeoff Analysis Method (ATAM) or another SEI review method; the ISO/IEC 25010 quality characteristics only if a free official summary exists. Seeds: `http://www.iso-architecture.org/ieee-1471/`, `https://ddat-capability-framework.service.gov.uk/role/technical-architect`.
- **practitioner** — What architects do and what the practices produced. Must find: Michael Nygard's 2011 ADR post (format, one decision per record, status and superseding, why he proposed it) and reported outcomes of ADR use (for example the UK GDS, AWS, Google Cloud or ThoughtWorks Technology Radar guidance); Fowler's "Who needs an architect?" (architecture as shared understanding and the decisions hard to change; the "Architectus Reloadus" vs "Architectus Oryzus" contrast); fitness functions (Building Evolutionary Architectures, Ford, Parsons, Kua) and a published case of their use; how C4 and arc42 are used in practice (which levels teams draw, how much documentation); architecture reviews in practice with outcomes. Seeds: `https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions`, `https://martinfowler.com/ieeeSoftware/whoNeedsArchitect.pdf`.
- **pitfall** — Misconceptions and anti-patterns, each with its harm and the fix. Must find sources that state and refute: (1) "the architect works in an ivory tower and hands down designs" (harm: decisions disconnected from code and team; fix: architect codes, pairs, decides with the team); (2) "architecture equals diagrams" (harm: diagrams drift, decisions and rationale lost; fix: record decisions and rationale, views chosen per concern, diagrams as one view); (3) "all architecture must be decided up front" (big design up front; harm: costly commitments before the facts are known; fix: decide the hard-to-change parts early, defer the rest to the last responsible moment, evolve under fitness functions). Also: other documented architect anti-patterns (for example the architect as sole decision maker or bottleneck, "astronaut" over-abstraction, undocumented decisions) if a source states harm. No seeds.

## Out of scope, and docs that already cover part of it

- Architecture styles (hexagonal, clean, onion, vertical slice, screaming) and DDD: `knowledge/software-design/architecture-styles/` and `knowledge/software-design/ddd/` — link only.
- Design principles (SOLID, cohesion/coupling): `knowledge/software-design/design-principles/` — link only.
- ADR field-by-field formats (Nygard vs MADR 4.0.0), C4 level table, arc42 section list and the 42010 meta-model as an artifact layer for coding agents: `knowledge/ai-agents/spec-driven-development-deep-dive.md` (§2 "Architecture and decision layers", §5.6 "Decision records", §5.7 "C4 levels", §3.13 quality scenarios). This doc treats them from the architect's angle (why and when the role uses them, with outcomes) and cites the primary sources directly, since a later how-to on recording an ADR will be synthesized from it; it links to the SDD doc rather than repeating its MADR comparison and Mermaid C4 tables.
- One company's job ladder or org chart, hiring and pay, certification marketing, and tool tutorials (Structurizr, diagram tools).
- Specific architecture patterns (microservices, event-driven) and cloud vendor well-architected frameworks, except as examples of a review practice.

## Run settings

- Doc `topic:` `software-roles/architect` (folder exists, empty index).
- `MODE`: full-verified. `CAP`: 4 sources per profile.
- Seeds: as listed per profile above (pitfall: none). Each seed is a candidate; the worker confirms and ranks it before relying on it.
- Planned doc: `RUN/doc.md`, `schema: deep-dive/v1`, at most 80 ✅ claims; later synthesized into role-and-accountabilities (concept), skills-by-level (reference), practices-and-artifacts (reference), and a how-to on recording an ADR.

## Token estimate

- Workers: 4 × about 135k = about 540k.
- Judge: up to 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 (initial + 2 patch rounds) = up to about 630k.
- Orchestrator (reading passages, writing, scripts): about 150k–250k.
- Total: about 0.9M expected; about 1.4M worst case.

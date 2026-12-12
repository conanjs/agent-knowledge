# Plan: how software delivery roles divide decisions and hand off work

Run: `research/software-roles/role-boundaries-2026-12-08`, written 2026-12-08.

## Question

How do software delivery roles (product owner, product manager, project manager, scrum master, architect, tech lead, staff engineer, developer or software engineer, QA, QC, tester, designer) divide decisions and hand work to each other? Specifically: who is Responsible, Accountable, Consulted and Informed at each lifecycle stage; where public sources draw the line between neighbouring roles; what holding several accountabilities at once costs; how public frameworks describe role levels; how team design and handoffs shape this (Conway's law, Team Topologies, the PMI Agile Practice Guide); and how roles change when AI coding agents join the team, only as far as sources support it.

## Sub-questions per profile

- **taxonomy:** the defining sources for the terms the other workers will use. It must find: Mel Conway's own wording of the law ("How Do Committees Invent?", 1968, seed); the RACI terms (Responsible, Accountable, Consulted, Informed) as PMI defines them, including the rule on how many people may be Accountable for one task; the definitions of quality assurance, quality control and tester (ISTQB glossary or ISO 9000 vocabulary); and the defining sources for product owner (Scrum Guide accountability) versus product manager, and for tech lead and staff engineer. Output: a checked term list (for example "accountability" as the Scrum Guide uses it, not "role").
- **ground-truth:** the normative frameworks. It must find: the Scrum Guide 2020 text on the three accountabilities, that the Product Owner is one person, and anything it says about one person holding several accountabilities (seed); SFIA 9 levels of responsibility and their generic attributes (autonomy, influence, complexity, knowledge, business skills) (seed); the UK Government DDaT Capability Framework role families and levels for product manager, delivery manager, technical architect, developer, test or quality roles, and designers (seed); and the PMI Agile Practice Guide's team roles (cross-functional team members, product owner, team facilitator) plus PMI's RACI matrix guidance, where a public PMI page has them.
- **practitioner:** how teams use these boundaries in practice. It must find: Team Topologies' four team types and three interaction modes and what they say about handoffs and cognitive load (seed); the GOV.UK Service Manual's "what each role does in a service team" (seed); a public practitioner source on the staff engineer and tech lead archetypes (such as StaffEng); and a source from a tool vendor, a standards body or a named practitioner on how roles and review responsibilities change when AI coding agents join a team (who reviews, who is accountable for merged code).
- **pitfall:** misconceptions with their harm and the fix. It must find sources that refute, with their harm and what to do instead: "one person can be PO, scrum master and project manager at once at no cost" (conflict of interest, lost focus, as practitioners report it); "QA, QC and tester are synonyms" (quality treated as a final-stage test activity only); "architect and tech lead are the same role" (scope of decisions across teams versus within one team). Also any RACI misuse the sources name (several Accountable people for one task, a matrix nobody reads), and handoff anti-patterns (throw-it-over-the-wall between dev and test).

## Out of scope

- Each role in depth (its skills, practices, anti-patterns): separate runs cover the role subtopics `knowledge/software-roles/{architect,designer,product-owner,project-manager,quality-assurance-and-control,scrum-master,software-engineer}/` (each index has no docs yet). This doc covers only the boundaries and handoffs between them, and will link those subtopics.
- How AI agents work (harnesses, SDD toolkits, AI-DLC stages and approval gates): covered by `knowledge/ai-agents/spec-driven-development-deep-dive.md` and `knowledge/ai-agents/graph-engineering-vs-sdd-ai-dlc-spec-kit.md`. This doc links them and adds only what sources say about human role changes.
- One company's job ladder or org chart, hiring, pay, tool tutorials (per `knowledge/software-roles/index.md`).
- Architecture styles and DDD bounded contexts (`knowledge/software-design/`), except where Conway's law ties them to team structure.

## Docs in `knowledge/` this doc will link (Related)

- `knowledge/software-roles/index.md` and its seven subtopic indexes.
- `knowledge/ai-agents/spec-driven-development-deep-dive.md` (AI-DLC human approval gates; BMAD persona agents named after roles).
- `knowledge/ai-agents/graph-engineering-vs-sdd-ai-dlc-spec-kit.md` (AI-DLC as a methodology for human-AI responsibilities).
- `knowledge/software-design/index.md` (bounded contexts, for Conway's law).

## Settings

- Doc `topic:` `software-roles`; output `RUN/doc.md` (later synthesized into `decision-rights-raci` (reference), `po-vs-product-manager-vs-project-manager` (concept), `scrum-master-vs-project-manager` (concept) at the root of `knowledge/software-roles/`).
- `MODE: full-verified`; `CAP: 4` sources per profile, except ground-truth at `CAP: 5` (raised on approval, 2026-12-08, so both PMI sources fit next to the three seeds).
- Seeds (each confirmed by its worker before use):
  - ground-truth: https://scrumguides.org/scrum-guide.html ; https://sfia-online.org/en/sfia-9/responsibilities ; https://ddat-capability-framework.service.gov.uk/
  - taxonomy: https://www.melconway.com/Home/Committees_Paper.html
  - practitioner: https://teamtopologies.com/key-concepts ; https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team
  - pitfall: none

## Risks

- The PMBOK Guide and the PMI Agile Practice Guide are paywalled. If no public PMI page states RACI or the team roles, those claims rest on a lower-rank source or are left out and listed in the report as points without a source. RACI as PMI describes it may then be thin.
- Ground-truth has 3 seeds against a cap of 4, so only one PMI source fits. If V wants both PMI RACI and the Agile Practice Guide plus all three seeds, raise ground-truth to `CAP: 5` (about +30k tokens).
- Sources on AI agents changing human roles are young and mostly vendor or blog posts (Rank 4 to 5): that section may stay short.
- The RACI-style matrix across lifecycle stages will be assembled from several sources; each cell needs its own citation, and cells no source supports stay empty rather than inferred.

## Token estimate

- Workers: 4 x about 135k = about 540k.
- Judge: at most 80 claims x about 2,600 = about 210k per round; 1 round expected, up to 3 with 2 patch rounds = 210k to 630k.
- Orchestrator (reading passages, writing, checks): about 150k to 200k.
- Total: about 0.9M expected, about 1.4M worst case.

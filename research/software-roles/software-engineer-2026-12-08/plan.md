# Research plan: the software engineer role (and the developer title)

- Run: `research/software-roles/software-engineer-2026-12-08`
- Date: 2026-12-08
- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: software-roles/software-engineer` (existing folder, empty index)
- MODE: `full-verified` (steps 1–10: workers, Stage 1/1.5 scripts, knowledge-judge, at most 2 patch rounds)
- CAP: 4 sources per profile

## Question

What is the software engineer role, as public, company-neutral standards and frameworks define it: what software engineering is and which knowledge areas it covers (SWEBOK Guide v4.0, IEEE Computer Society), whether any official source distinguishes the "developer" title from "software engineer", the ethical obligations the ACM/IEEE-CS Software Engineering Code of Ethics sets, how skill levels are described (UK Government DDaT software developer role, SFIA levels of responsibility), which practices have reported outcomes (code review per Google's Engineering Practices, testing, version control and continuous integration, DORA's delivery metrics and capabilities, the SPACE framework), and which common beliefs about engineers' productivity and seniority are wrong, with the harm of acting on them and what to do instead?

## Sub-questions per profile

### taxonomy
What terms do the authoritative sources use for this role and its parts, and what does each mean? The worker must find and quote:
- SWEBOK v4.0's definition of software engineering (it cites ISO/IEC/IEEE 24765) and its list of knowledge areas, with the exact names and count of the v4.0 edition;
- the definitions, if any, of "software engineer" and "software developer" / "developer" in an official vocabulary (ISO/IEC/IEEE 24765, SWEBOK, DDaT, SFIA, or a government occupational classification such as the US BLS or ISCO-08), and whether any of them states that the two titles differ or are the same;
- the names of the skill-level scales: DDaT's role levels for the software developer role, and SFIA's seven levels of responsibility with their names and the attributes that define a level.
Terms found here are checked against `knowledge/` (step 2) and handed to the other three workers.

### ground-truth
What do the primary standards and frameworks state, in their normative words? The worker must find and quote, from Rank 1–2 pages:
- SWEBOK v4.0: the scope of each knowledge area relevant to daily engineering work (requirements, architecture, design, construction, testing, operations, maintenance, configuration management, quality, professional practice), at the level of the Guide's own summary sentences, and the edition/date;
- the ACM/IEEE-CS Software Engineering Code of Ethics and Professional Practice (version 5.2): its eight principles and the short version's wording, with the modal verbs the Code uses ("shall");
- the DDaT software developer role: its description, its role levels, and the skills each level lists with the skill level (awareness, working, practitioner, expert) the framework assigns;
- SFIA: the definition of the levels of responsibility (autonomy, influence, complexity, business skills / knowledge) and what separates one level from the next; the current SFIA version number;
- whether any of these sources defines seniority by years of experience or by responsibility.

### practitioner
Which practices do engineers follow, as their publishers describe them, and what outcomes are reported? The worker must find and quote:
- Google's Engineering Practices (code review): the standard of code review (when a reviewer should approve a change), what to look for, speed of review, and the CL author's guide (small CLs), with each rule's own modal verb;
- DORA (dora.dev): the delivery performance metrics as DORA currently names them (record the report year and whether the set is four or five metrics, and the names of each), the capabilities DORA lists (for example version control, trunk-based development, continuous integration, test automation), and the outcomes DORA reports for them;
- "Software Engineering at Google" (abseil.io/resources/swe-book): its definition of software engineering versus programming ("programming integrated over time"), and its chapters on code review, testing and measuring engineering productivity, for reported outcomes;
- continuous integration and version control as a primary source defines them (DORA capability pages, or Martin Fowler's "Continuous Integration" article).
Test techniques themselves are out of scope (see `knowledge/testing/`): record only what a source says about testing as a practice of the role and its reported outcome.

### pitfall
Which beliefs about software engineers are wrong, what harm do they cause, and what should be done instead? The worker must find, for each, a source that states the belief, refutes it in its own words and names the harm:
- "Productivity equals lines of code, commits or tickets closed": the SPACE framework (ACM Queue, 2021, Forsgren et al.) and its stated myths, and any DORA or "Software Engineering at Google" statement on measuring individuals or on metrics becoming targets;
- "Seniority equals years of experience": what SFIA and DDaT base levels on instead;
- "The 10x engineer": the origin of the claim (the Sackman, Erikson and Grant 1968 study and later analyses), what the evidence does and does not show, and the harm of hiring or managing by it;
- any other misconception the sources record about code review (for example, review as a gatekeeping step that slows delivery) or about the developer-versus-engineer titles, with its harm.
Reader comments (Rank 6) may back only `## 6.`.

## Out of scope

- Test techniques, test design and characterization tests: covered in `knowledge/testing/index.md` and `knowledge/testing/characterization-tests.md`; link, do not repeat.
- Design principles, architecture styles and domain modeling: covered in `knowledge/software-design/index.md` (design-principles, oop, ddd, architecture-styles, functional-modeling); link, do not repeat.
- Performance problems found in code review: covered in `knowledge/performance/code-review/index.md`; link from the code review section.
- Merging pull requests in git: `knowledge/git/merge-stacked-pull-requests.md`; link only.
- Semantic versioning: `knowledge/versioning/index.md`; link only.
- The other roles (architect, QA and QC, product owner, scrum master, project manager, designer): their own runs and subtopics under `knowledge/software-roles/`; the doc names where the engineer's role meets them, nothing more.
- One company's job ladder, titles or levels, hiring, interviewing and pay; tool tutorials; language-specific practices.

## Related docs in `knowledge/`

- `knowledge/software-roles/index.md` and `knowledge/software-roles/software-engineer/index.md`
- `knowledge/testing/index.md`, `knowledge/testing/characterization-tests.md`
- `knowledge/software-design/index.md`
- `knowledge/performance/code-review/index.md`
- `knowledge/git/merge-stacked-pull-requests.md`
- `knowledge/software-roles/architect/index.md`, `knowledge/software-roles/quality-assurance-and-control/index.md` (neighbouring roles)

## Seeds per profile (candidates; each worker confirms a seed before relying on it)

- taxonomy: https://www.computer.org/education/bodies-of-knowledge/software-engineering
- ground-truth: https://www.computer.org/education/bodies-of-knowledge/software-engineering ; https://ddat-capability-framework.service.gov.uk/role/software-developer ; https://www.acm.org/code-of-ethics/software-engineering-code
- practitioner: https://google.github.io/eng-practices/review/reviewer/ ; https://dora.dev/ ; https://abseil.io/resources/swe-book
- pitfall: https://queue.acm.org/detail.cfm?id=3454124 (SPACE framework)

## Shape and later synthesis

The deep dive (sections `## 1.` to `## 6.`, at most 80 ✅ claims) is later split into: role-and-accountabilities (concept), developer-vs-software-engineer (concept, short), skills-by-level (reference), practices-and-artifacts (reference), and a how-to on reviewing a change (code review). Section `## 5.` holds the Code of Ethics principles, the level scales and the code review rules with their modal verbs; `## 6.` holds the three named misconceptions, each refuted with its harm and what to do instead. Probes: none expected (no claim is about what code does).

## Things to watch

- The DORA metric set changed over the report years (names and count); the doc states the year of the set it uses.
- SWEBOK v4.0 changed the knowledge-area list from v3.0; the doc uses v4.0's list and says so.
- If no official source distinguishes "developer" from "software engineer", the doc says that in so many words rather than inventing a distinction.

## Token estimate

- 4 workers at CAP 4: about 4 × 135k = 540k
- Judge: up to 80 claims × about 2,600 = about 210k per round; 1 round expected, up to 3 (2 patch rounds) = 630k worst case
- Orchestrator (reading passages, writing, scripts): about 150k
- Total: about 900k expected, about 1.3M worst case

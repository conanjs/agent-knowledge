---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Spec Kit main branch at commit be0c8d6 (after v1.4.8)", "arc42 documentation (living)", "C4 model site (living)", "ISO/IEC/IEEE 42010:2022 via public summary", "Nygard, Documenting Architecture Decisions (2011)", "AGENTS.md format (living)", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [constitution, spec-kit, architecture-documentation, arc42, c4, iso-42010, adr, glossary, conventions, governance, versioning]
ranked-sources: true
---

# Project foundation documents: constitution, architecture docs, ADRs, glossary and conventions

## Summary
**TL;DR:** A project keeps five kinds of standing documents: a constitution (rules every feature obeys), architecture documentation (how the system is built), architecture decision records (ADRs: why one option was chosen), a glossary (what each word means) and repo conventions (how code is written in one area). Each answers a different question and changes in a different way: the constitution by versioned amendment, an ADR by a new record that supersedes it, the others by edits in version control. Put a rule in the one document whose change process fits how often the rule will change, and link to it from the others.
**Use this when:** deciding where a new project rule belongs; resolving a conflict between a constitution, an ADR, an architecture doc and a lint rule; setting up amendment and versioning rules for these documents; designing a gate that checks feature work against them.
**Not this doc:** the full Spec Kit pipeline and the general order of authority between spec layers → `ai-agents/spec-driven-development-deep-dive.md` §2; glossary ownership and term renames → `software-engineering/domain-language-and-glossaries.md`; style guides and review → `software-engineering/code-conventions-and-review.md`.

## Problem
The same rule can be written in four places. "Use PostgreSQL" fits the constitution template's example section for "Technology stack requirements" ✅[^ckconst], arc42's section 2 "Constraints" ✅[^arc2], an ADR, since Nygard counts decisions about dependencies as architecturally significant ✅[^nygard], and the plan template's "Primary Dependencies" and "Storage" fields ✅[^ckplan]. When the rule changes, one copy is updated and three go stale. An agent that reads the stale copy then follows a rule the team already dropped. Spec Kit's `analyze` command treats a conflict with the constitution as CRITICAL ✅[^ckanalyze], so a stale copy in the constitution blocks valid work.

## Mental model
**Analogy:** a country's legal system.
- The **constitution** is hard to amend, short, and every law must conform to it.
- **Court rulings** (ADRs) record one decision with its reasons. A ruling is never rewritten; a later ruling overturns it and points back.
- The **map of public institutions** (architecture docs) shows what exists today and is redrawn when things change.
- The **legal dictionary** (glossary) fixes what words mean.
- **Local building codes** (repo conventions) apply to one area and are enforced by inspectors (linters), not by judges.

**Artifact:** one project, one rule per document, each in its own file.
```text
.specify/memory/constitution.md   "IV. Test-First (NON-NEGOTIABLE): no implementation before a failing test."
                                   "Additional Constraints: a new datastore needs an accepted ADR."
docs/architecture/arc42.md         "§7 Deployment view: api, worker, PostgreSQL 16, Redis 7 (ADR-0011)."
docs/adr/0011-redis-job-queue.md   "Status: Accepted. Supersedes ADR-0004. We will use Redis for transient job queues."
docs/glossary.md                   "| Reminder job | A queued request to email a borrower about one overdue loan |"
src/reminders/AGENTS.md + .eslintrc "Only src/reminders/ may import the Redis client."
```
The constitution names a rule about decisions ("needs an ADR"), not the decision itself. That one choice keeps the next datastore change out of the constitution.

## How it works

### What each document holds
| Document | Holds | Does not hold | Source |
|---|---|---|---|
| Constitution (`.specify/memory/constitution.md`) | Core principles, two project-named sections (template examples: additional constraints, development workflow, quality gates), a Governance section, and a version line with ratification and last-amended dates | Feature behaviour, the reasons behind one technology choice | ✅[^ckconst] ✅[^ckcmd] |
| Architecture documentation | Views of the system for its stakeholders' concerns; arc42 gives 12 sections from goals and constraints to risks and glossary; C4 gives hierarchical diagrams of static structure | Rules about how the team works | ✅[^arc42] ✅[^c4] ✅[^iso42010] |
| ADR | One architecturally significant decision: title, context, decision, status, consequences | Current-state description; several decisions in one record | ✅[^nygard] |
| Glossary | The important domain and technical terms stakeholders use, as a term/definition table, with optional translation columns | Rules, decisions | ✅[^arc12] |
| Repo conventions | Programming, versioning, documentation and naming conventions; arc42 files them as a kind of constraint. For agents, `AGENTS.md` files give per-directory instructions | Project-wide principles | ✅[^arc2] ✅[^agentsmd] |

Details the deep dive already covers are not repeated here: the 42010 vocabulary (stakeholder, concern, viewpoint, view, correspondence), C4's four levels, arc42's twelve sections and Nygard's fields compared with MADR (Markdown Architectural Decision Records) are in `ai-agents/spec-driven-development-deep-dive.md` §2 and §5.6–5.7.

Three facts from the sources shape the boundaries:
- **The constitution is a gate, not a description.** The plan template's "Constitution Check" must pass before research and is re-checked after design ✅[^ckplan]. `analyze` extracts the principle names and their MUST/SHOULD statements and reports any requirement or plan element that conflicts with a MUST principle ✅[^ckanalyze]. The constitution command requires principles to be "declarative, testable, and free of vague language" ✅[^ckcmd]. A principle that cannot be checked against a plan does not belong there.
- **Decisions belong with the architecture description.** ISO/IEC/IEEE 42010 counts architecture decisions and their rationale (including alternatives not chosen) as part of an architecture description, which may be a document, a set of models or a repository (via public summary) ✅[^iso42010]. arc42 section 9 holds "important, expensive, large scale or risky" decisions and offers one ADR per important decision as one of its forms ✅[^arc9]. It also tells writers to avoid redundant text and refer to section 4, the solution strategy ✅[^arc9].
- **Diagrams and the template combine.** The C4 FAQ says C4 and arc42 are compatible and maps arc42 sections to C4 diagram types, for example "Context and Scope" to the system context diagram ✅[^c4faq]. C4 is notation-independent and tooling-independent ✅[^c4].

### Which document wins on conflict
`ai-agents/spec-driven-development-deep-dive.md` §2 "Authority between layers" gives the overall order (constitution > requirements > contracts and design > tasks > code) and notes that the ADR log explains decisions without outranking the documents they changed. This table adds the pairs that order does not cover. Rows marked *synthesis* are this doc's reading of the sources, not a statement in them.

| Conflict | Winner and what happens | Basis |
|---|---|---|
| Constitution vs feature spec, plan or tasks | The constitution. The spec, plan or tasks change; a principle changes only through a separate, explicit constitution update | ✅[^ckanalyze] |
| Constitution vs a plan that needs an exception | The plan may proceed only with the violation justified in the plan's "Complexity Tracking" table (why needed, simpler alternative rejected) | ✅[^ckplan] |
| Constitution vs ADR | The constitution, until amended. An ADR that needs a principle changed triggers an amendment; it does not override (*synthesis* from the row above and the template's example governance line "Constitution supersedes all other practices") | ✅[^ckconst] |
| ADR vs a later ADR | The later one, once it marks the earlier one superseded and points to it | ✅[^nygard] |
| Accepted ADR vs architecture doc | Not a precedence question but drift: the doc is stale and gets updated to the accepted decision (*synthesis*) | — |
| Constitution vs a repo convention or `AGENTS.md` | The constitution; a convention may narrow a principle for one area, never contradict it (*synthesis*). `AGENTS.md` precedence only orders agent instruction files: the closest file to the edited file wins, and explicit chat prompts override them all | ✅[^agentsmd] |
| Glossary vs wording in a spec | The glossary for what a term means; the spec is reworded (*synthesis*). Spec Kit's `analyze` flags "terminology drift" only across spec, plan and tasks, at MEDIUM severity; it does not read a glossary | ✅[^ckanalyze] |

`analyze` loads spec, plan, tasks, an optional data model and the constitution, and nothing else ✅[^ckanalyze]. So conflicts with ADRs, architecture docs, the glossary or `AGENTS.md` are not caught by Spec Kit itself; a build harness needs its own check or a reviewer step for them.

### How each document is amended and versioned
| Document | Unit of change | Version marker | Rule | Source |
|---|---|---|---|---|
| Constitution | An amendment, written by the constitution command | Its own semantic version plus `Ratified` and `Last Amended` dates; MAJOR for removing or redefining a principle, MINOR for a new principle or materially expanded guidance, PATCH for wording | The command writes a Sync Impact Report (old → new version, changed, added and removed sections, deferred TODOs) as an HTML comment, meant to be removed before commit, and proposes a commit message | ✅[^ckcmd] |
| Constitution (Spec Kit's own example) | — | — | `spec-driven.md` calls the principles immutable yet shows an amendment process: documented rationale, maintainer review and approval, a backwards-compatibility assessment | ✅[^sdd] |
| ADR | A new record | Status: proposed → accepted → deprecated or superseded; sequential numbers, never reused | A reversed decision is kept and marked superseded, because it "is no longer the decision" but still was one | ✅[^nygard] |
| Architecture doc, glossary, repo conventions | An edit in version control | The commit history | This doc treats them as living documents edited in place (*synthesis*); a term rename is covered in `software-engineering/domain-language-and-glossaries.md` | — |

The SemVer rules themselves are in `versioning/semantic-versioning.md`; the constitution borrows the numbering, with governance-specific meanings for each part.

### Sorting a new rule
Ask the questions in order; the first "yes" decides. The order puts the costliest mistake first: a reversible choice written into the hardest-to-amend document. The questions are this doc's synthesis; each rests on the cited criterion.

1. **Does it define what a word means?** → glossary. arc42's glossary holds the terms stakeholders use when discussing the system ✅[^arc12].
2. **Does it apply to one feature only?** → that feature's spec or plan. The plan template's Technical Context records the language, dependencies and storage for that feature ✅[^ckplan].
3. **Is it a choice among options that a change in context could reverse, affecting structure, non-functional characteristics, dependencies, interfaces or construction techniques?** → an ADR, with the outcome reflected in the architecture doc. Nygard's test for significance is that list, and he expects "the time to change old decisions" to show up as the project's context changes ✅[^nygard].
4. **Can a tool check it file by file, or is it a programming, naming, documentation or versioning convention?** → repo conventions (lint config, formatter config, `AGENTS.md`). arc42 names those four kinds of convention ✅[^arc2].
5. **Does it hold for every feature, survive a change of technology, and deserve to block a plan when violated?** → the constitution. A MUST violation there is always CRITICAL in `analyze` ✅[^ckanalyze].
6. None of the above → it is probably a preference; write it nowhere until it recurs.

A stack choice that the constitution must enforce (question 5) is written there as a rule about decisions, for example "a new datastore needs an accepted ADR", while the concrete choice lives in the ADR (question 3). The constitution template's own governance example points the same way: it delegates runtime development guidance to a separate guidance file ✅[^ckconst].

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's synthesis for a build with an architect, an orchestrator, a test-author, an implementer, a reviewer and a qa role; each row rests on a sourced fact above.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Constitution principles (gate on every plan) | Human owner ratifies; architect drafts | Orchestrator runs the Constitution Check and `analyze`, stops on CRITICAL | `.specify/memory/constitution.md` | Script: no `[ALL_CAPS]` placeholder left, version line and ISO dates well formed; gate fails on any CRITICAL finding in the `analyze` report | Whether a plan element really conflicts with a principle (`analyze` is itself an LLM pass) |
| Constitution amendment | Human owner | Architect runs the constitution command | Constitution version line, commit message | Diff script: a changed constitution body requires a changed version line and `Last Amended` date; no Sync Impact Report comment left at commit | Whether the bump type (MAJOR/MINOR/PATCH) matches the change |
| Exception to a principle | Human owner approves | Architect records it | Plan's Complexity Tracking table | Script: each Constitution Check failure has a Complexity Tracking row | Whether the rejected simpler alternative is honest |
| ADR | Architect with the human owner | Implementer follows; reviewer checks the diff against accepted ADRs | `docs/adr/NNNN-*.md` (example path) | Script: numbers unique and increasing; status in the allowed set; a superseded record links an existing successor; an accepted record's diff touches only its status line | Is the decision significant; are all consequences listed, not only the good ones |
| Architecture doc and C4 diagrams | Architect | Reviewer and qa read it as the current state | arc42 document, diagram sources | Links to ADRs resolve; diagram sources render | Whether the doc still matches the code after an accepted ADR |
| Glossary | Human owner with domain experts (see sibling doc) | Architect uses the terms in specs; reviewer checks names | Glossary per bounded context | Script on the diff: deprecated terms from the glossary do not appear in new specs or identifiers | Whether a term's meaning drifted |
| Repo conventions | Architect proposes; human owner accepts | Implementer and test-author follow; linter enforces | Lint and formatter config, `AGENTS.md`, per-area skills | Linter and formatter in CI | Conventions no tool can express |
| Sorting a rule into its document | Architect | Reviewer rejects a rule placed in the wrong document | This doc's sorting test | Script: the constitution contains no dependency version numbers | Everything else in the sorting test |

## Worked example
A library-loans service, constitution version 1.3.0, ratified 2026-03-02. Its "Additional Constraints" section says: "Persistent state lives only in PostgreSQL." ADR-0004 "PostgreSQL as the only datastore" is accepted.

1. **Feature 012, overdue reminders.** The architect runs `specify` and `plan`. The plan's Technical Context lists "Storage: PostgreSQL 16, Redis 7 (job queue)".
2. **Gate.** The orchestrator runs `analyze`. Finding C1, CRITICAL, Constitution Alignment: the plan adds Redis, which conflicts with "Persistent state lives only in PostgreSQL". The run stops; nobody edits the constitution inside `analyze`.
3. **Decide.** The architect and the human owner weigh a jobs table in PostgreSQL against Redis and choose Redis. The architect writes ADR-0011 "PostgreSQL for records, Redis for transient job queues", status Accepted 2026-12-07, and marks ADR-0004 "Superseded by ADR-0011".
4. **Sort the old rule.** Question 3 of the sorting test says the datastore choice is an ADR, not a constitution rule. The architect runs the constitution command with: replace the constraint by "A new datastore needs an accepted ADR." Removing a rule is a redefinition, so the version goes 1.3.0 → 2.0.0, `Last Amended` 2026-12-07, `Ratified` unchanged. The Sync Impact Report lists one modified section and is deleted before the commit `docs: amend constitution to v2.0.0 (datastore rule moves to ADRs)`.
5. **Update the rest.** arc42 §7 and the C4 container diagram gain a Redis container with a link to ADR-0011. The glossary gains "Reminder job". The lint config gains a rule: only `src/reminders/` may import the Redis client.
6. **Re-run.** The plan's Constitution Check passes; `analyze` reports zero CRITICAL findings. The test-author writes failing tests from the reminder scenarios; the implementer makes them pass.

Had the constitution held the meta-rule from the start, step 4 would not have happened: the next datastore change would touch only an ADR, the architecture doc and the lint rule.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The constitution names a library version | Every upgrade becomes a constitution amendment, and a stale version blocks valid plans as CRITICAL | `analyze` treats MUST conflicts as CRITICAL ✅[^ckanalyze] |
| An accepted ADR is edited in place to reverse it | The history of why the old option was chosen is lost; readers cannot tell it was ever the decision | Nygard keeps reversed records and marks them superseded ✅[^nygard] |
| Two accepted ADRs contradict, neither marked superseded | No rule picks a winner; an agent may follow either | Supersession is declared by the later record with a reference ✅[^nygard] |
| An ADR is accepted but the arc42 doc is not updated | Readers of the doc see the old structure | arc42 §9 refers to section 4 instead of repeating decisions ✅[^arc9]; nothing links the two automatically |
| A subfolder `AGENTS.md` contradicts the constitution | Agents editing that folder follow the closest `AGENTS.md`; the Spec Kit gate never sees it | AGENTS.md precedence ✅[^agentsmd]; `analyze` does not load it ✅[^ckanalyze] |
| A person asks in chat to drop a principle for one feature | The principle still stands; the request becomes a separate constitution update or a Complexity Tracking justification | `analyze` requires a separate, explicit constitution update ✅[^ckanalyze]; the plan template allows a justified exception in Complexity Tracking ✅[^ckplan] |
| The constitution is amended while a feature is mid-plan | The plan's earlier Constitution Check is stale | The gate is re-checked after design ✅[^ckplan]; `analyze` reads the current file |
| "Immutable" principles get a MAJOR bump | Readers disagree whether a principle may change at all; in Spec Kit it may, through a versioned amendment | The methodology text calls principles immutable, while the constitution command removes or redefines them under a MAJOR bump ✅[^sdd] ✅[^ckcmd] |
| Spec and plan use two names for one concept | `analyze` reports terminology drift at MEDIUM, not as a blocker | ✅[^ckanalyze] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Thin constitution: principles plus rules about decisions | Rarely amended; few false CRITICAL findings | Concrete choices must be looked up in ADRs |
| Thick constitution that names the stack | One file tells an agent everything | Every stack change is a MAJOR or MINOR amendment; copies drift from ADRs |
| One ADR per decision (arc42 §9 option one) ✅[^arc9] | Full history; supersession is explicit | Many small files; the current state must be read from the architecture doc |
| Decision table inside arc42 §9 ✅[^arc9] | One place to read | Reversals tend to overwrite rows unless the team keeps old ones |
| Conventions in lint config only | Checked on every commit | Rules a linter cannot express get lost |
| Conventions also in `AGENTS.md` | Agents read them while editing | Two copies unless the file links to the lint config |

## Takeaways
- Write each rule in exactly one foundation document and link to it from the others. [rule-candidate]
- Keep concrete technology choices out of the constitution; write "a new X needs an accepted ADR" instead. [rule-candidate]
- Never edit an accepted ADR's decision; write a new ADR and mark the old one superseded. [rule-candidate]
- Bump the constitution's version and `Last Amended` date on every change to its body. [rule-candidate]
- A constitution conflict blocks the run; fix the feature documents or amend the constitution separately, never inside the check. [rule-candidate]
- Spec Kit's `analyze` reads only feature files and the constitution; checks against ADRs, architecture docs, glossary and `AGENTS.md` need their own gate or reviewer step.
- Sort a new rule with the six-question test before writing it anywhere.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- [Spec Kit: constitution template](https://github.com/github/spec-kit/blob/main/templates/constitution-template.md) — GitHub, 2026. Rank 1. Backs: Problem, How it works (holds, conflicts, sorting). [^ckconst]
- [Spec Kit: constitution command](https://github.com/github/spec-kit/blob/main/templates/commands/constitution.md) — GitHub, 2026. Rank 1. Backs: How it works (holds, amendments), Edge cases. [^ckcmd]
- [Spec Kit: analyze command](https://github.com/github/spec-kit/blob/main/templates/commands/analyze.md) — GitHub, 2026. Rank 1. Backs: Problem, How it works (conflicts, sorting), Edge cases. [^ckanalyze]
- [Spec Kit: plan template](https://github.com/github/spec-kit/blob/main/templates/plan-template.md) — GitHub, 2026. Rank 1. Backs: Problem, How it works (gate, exceptions, sorting), Edge cases. [^ckplan]
- [Spec Kit: spec-driven.md, "The Constitutional Foundation"](https://github.com/github/spec-kit/blob/main/spec-driven.md) — GitHub, 2026. Rank 1. Backs: How it works (amendment), Edge cases. [^sdd]
- [arc42 overview](https://docs.arc42.org/home/) — arc42, living. Rank 1. Backs: How it works (what each document holds). [^arc42]
- [arc42 section 2: Constraints](https://docs.arc42.org/section-2/) — arc42, living. Rank 1. Backs: Problem, How it works (conventions, sorting). [^arc2]
- [arc42 section 9: Architecture Decisions](https://docs.arc42.org/section-9/) — arc42, living. Rank 1. Backs: How it works, Edge cases, Trade-offs. [^arc9]
- [arc42 section 12: Glossary](https://docs.arc42.org/section-12/) — arc42, living. Rank 1. Backs: How it works (glossary, sorting). [^arc12]
- [The C4 model](https://c4model.com/) — Simon Brown, living. Rank 1. Backs: How it works. [^c4]
- [C4 model FAQ](https://c4model.com/faq) — Simon Brown, living. Rank 1. Backs: How it works (C4 with arc42). [^c4faq]
- [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) — Michael Nygard, 2011. Rank 1. Backs: Problem, How it works, Edge cases. [^nygard]
- [AGENTS.md](https://agents.md/) — AGENTS.md project, living. Rank 1. Backs: How it works (conventions, conflicts), Edge cases. [^agentsmd]
- [ISO/IEC/IEEE 42010: Conceptual Model](http://www.iso-architecture.org/42010/cm/) — ISO/IEC/IEEE 42010 users group site, living (public summary; the standard text was not read). Rank 3. Backs: How it works. [^iso42010]

## Related
- `ai-agents/spec-driven-development-deep-dive.md` — Spec Kit pipeline, §2 authority between layers, §5.6 ADR fields, §5.7 C4 levels.
- `software-engineering/domain-language-and-glossaries.md` — who owns terms and how a rename propagates.
- `software-engineering/code-conventions-and-review.md` — style guides, linters and the review standard.
- `software-engineering/testable-requirements.md` — what makes a spec requirement testable.
- `software-design/ddd/bounded-contexts.md` — one glossary per bounded context.
- `versioning/semantic-versioning.md` — the numbering the constitution borrows.

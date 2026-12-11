---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["ISO/IEC/IEEE 29148:2018 via public summary", "EARS as published on its author's site (first published 2009)", "GitHub Spec Kit main at commit be0c8d6 (2026-12-04); latest tag v1.4.8", "Cucumber Gherkin reference (living)", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [requirements, testability, ears, gherkin, acceptance-criteria, traceability, spec-kit, clarify, success-criteria, iso-29148]
ranked-sources: true
---

# Testable requirements: from wording to traced tests

## Summary
**TL;DR:** A requirement is testable when it names one behaviour, states an outcome someone outside the system can observe, puts a number on every threshold, and uses no word two readers could size differently. Ambiguity is found by a structured scan and closed by a few capped questions whose answers are written back into the spec. Each requirement then gets a stable ID (identifier) that an acceptance scenario and a test both carry, so a script can prove nothing was dropped.
**Use this when:** writing or reviewing the Requirements, Success Criteria or Acceptance Scenarios of a feature spec; designing the gate between "spec written" and "plan started"; deciding what a script can check in a spec and what needs a human or LLM (large language model) reviewer.
**Not this doc:** which test level (unit, integration, end-to-end) a scenario becomes → `software-engineering/test-strategy.md`; the full spec-driven pipeline, the EARS pattern table and the 29148 characteristics table → `ai-agents/spec-driven-development-deep-dive.md` (§5.1, §5.2); terms and glossaries → `software-engineering/domain-language-and-glossaries.md`.

## Problem
Requirements are usually written in free natural language, which is imprecise by nature, and the problems it causes travel down into design and code, adding cost and schedule risk ✅[^ears]. A requirement such as "members can renew loans quickly" gives a test author nothing to assert: how quick, measured where, for which loans? An implementer guesses one answer and a test author guesses another, and the disagreement surfaces only when a test fails, or worse, when no test exists for it at all.

Ambiguity, incompleteness and inconsistency fixed while requirements are written usually cost orders of magnitude less than the same defects found later ✅[^wikireq]. With coding agents the cost moves rather than disappears: an agent that meets a vague requirement fills the gap with a plausible guess and writes code and tests that agree with each other, so the gap is invisible to every check that compares code against tests.

## Mental model
**Analogy:** a recipe. "Bake until nice" cannot be checked; "bake at 180 °C for 25 minutes, until a skewer comes out clean" can, because it names one step, a measurable setting and an outcome anyone in the kitchen can observe. A testable requirement is the second kind of recipe line, and an acceptance scenario is the skewer test written down in advance.

**Artifact:** one requirement followed through its three forms, with the shared ID that links them.

| Form | Text | Who reads it |
|---|---|---|
| Raw request | "Members should be able to renew loans quickly." | human owner |
| Requirement (EARS-shaped) | **FR-001**: When a member renews a loan whose item has no reservation, the library system MUST move the due date 14 days later. | architect, reviewer |
| Acceptance scenario | **Given** a loan due 2026-12-10 with no reservation, **When** the member renews it, **Then** the new due date shown is 2026-12-24 (FR-001) | test-author |
| Test | `@FR-001 Scenario: Renew an unreserved loan` in a `.feature` file | CI (continuous integration) |

Here FR-001 means "functional requirement number 1"; SC-001 later means "success criterion number 1", the two ID prefixes the GitHub Spec Kit spec template uses ✅[^tpl].

**The standards behind the idea, in one paragraph each:**
- **ISO/IEC/IEEE 29148:2018** is the current international requirements-engineering standard; it defines what a good requirement is and gives attributes and characteristics of requirements ✅[^ieee29148]. Its text is sold, so this doc relies on public summaries: individual requirements should be necessary, appropriate and unambiguous; a set should be complete, consistent, feasible and comprehensible; and comparative phrases, non-verifiable terms and terms implying totality should be avoided ✅[^srs]. The full list of characteristics, with clause numbers, is tabulated in `ai-agents/spec-driven-development-deep-dive.md` §5.2 (not repeated here).
- **EARS** (Easy Approach to Requirements Syntax) gently constrains natural-language requirements with a few keywords whose clauses always appear in the same order ✅[^ears]. It was developed at Rolls-Royce and first published in 2009 ✅[^ears]; Alistair Mavin is its lead author ✅[^mavcv]. The five patterns plus complex combinations are tabulated in `ai-agents/spec-driven-development-deep-dive.md` §5.1.
- **Gherkin** writes each acceptance example as an initial context (`Given`), an event (`When`) and an expected outcome (`Then`), and each example is both documentation and a test ✅[^gherkin].

A requirement is verified by one of four methods: inspection, demonstration, test or analysis ✅[^wikireq]. "Testable" in this doc means the stricter case: an automated test can decide pass or fail.

## How it works

### 1. Four properties that make a requirement testable

| Property | What it means | Where the sources say it |
|---|---|---|
| One behaviour | One trigger and one system per requirement, so one test can cover it | EARS ruleset: zero or many preconditions, zero or one trigger, exactly one system name, one or many responses ✅[^ears] |
| Observable outcome | The result is something that leaves the system: a screen, a report, a message, not a database row | Gherkin: a `Then` outcome should be observable output, not a behaviour buried inside the system such as a database record ✅[^gherkin] |
| Measurable thresholds | Every quantity has a number and a unit | Spec Kit: success criteria must be measurable, with a time, percentage, count or rate ✅[^specify] |
| No vague words | No adjective whose size depends on the reader | Spec Kit `clarify` scans for ambiguous adjectives such as "robust" and "intuitive" that lack quantification ✅[^clarify]; `analyze` flags "fast, scalable, secure, intuitive, robust" without measurable criteria ✅[^analyze] |

Spec Kit's `specify` command states the bar directly: each functional requirement must be testable, and the agent writing it should "think like a tester" so that every vague requirement fails the checklist item "testable and unambiguous" ✅[^specify]. Each user story in the template must also be independently testable, with its own "Independent Test" line ✅[^tpl].

**How EARS and Gherkin fit together (this doc's synthesis):** the EARS clauses map one-to-one onto Gherkin steps. The `While` precondition becomes `Given`, the `When` or `If` trigger becomes `When`, and the `shall` response becomes `Then`. An EARS requirement with one trigger therefore yields scenarios with one `When`, which is what makes one requirement equal one test.

### 2. Finding and closing ambiguity

Two Spec Kit commands do this in sequence.

**`specify` writes the first draft and marks what it cannot decide.**
1. For an unclear point the agent makes an informed guess and records it under `## Assumptions` ✅[^specify].
2. It writes a `[NEEDS CLARIFICATION: <question>]` marker only when the choice changes scope or user experience a lot, several reasonable readings lead to different results, and no reasonable default exists ✅[^specify].
3. **Cap:** at most 3 markers in the whole spec, prioritised scope > security/privacy > user experience > technical details. If more remain, the 3 most critical stay and the rest become guesses ✅[^specify].
4. It writes a quality checklist at `checklists/requirements.md` with items such as "No [NEEDS CLARIFICATION] markers remain", "Requirements are testable and unambiguous" and "Success criteria are measurable", re-validating up to 3 times ✅[^specify].
5. Remaining markers are asked as up to 3 numbered questions (Q1–Q3), each with a table of suggested answers, and each marker is replaced by the chosen answer ✅[^specify].

**`clarify` scans the written spec and asks the questions that matter.**
1. It loads the spec and rates each category of a fixed taxonomy as Clear, Partial or Missing. The categories include functional scope, data model, user-interface flow, non-functional quality attributes, integrations, edge cases, terminology, completion signals (acceptance-criteria testability) and placeholders ✅[^clarify].
2. **Cap:** at most 5 questions per session, asked one at a time. Each is answerable with a 2–5 option multiple choice or a short answer of at most 5 words, and only questions that change architecture, data model, task split, test design, user experience, operations or compliance qualify ✅[^clarify].
3. Each accepted answer is recorded as `- Q: <question> → A: <answer>` under `## Clarifications` / `### Session YYYY-MM-DD`, then applied to the matching section. A non-functional answer turns a vague adjective into a metric under Success Criteria, and any contradicting older statement is replaced, not kept ✅[^clarify].
4. When the quota runs out with high-impact categories still open, they are reported as Deferred ✅[^clarify].
5. `clarify` is expected to finish before `plan`; skipping it is allowed for an exploratory spike, with a warning that rework risk goes up ✅[^clarify].

So both caps bound the human's effort: at most 3 marker questions during `specify` and 5 questions per `clarify` session. Everything else is decided by the agent and must be visible in `## Assumptions` for a human to overrule.

### 3. Traceability: requirement → acceptance scenario → test

Traceability means that from any requirement you can find the scenario that illustrates it and the test that checks it, and back.

- **What Spec Kit gives:** functional requirements are a numbered list (`FR-001`…), and acceptance scenarios are numbered `Given/When/Then` lines grouped under prioritised user stories; the template has no field that links a scenario to a requirement ID ✅[^tpl]. `tasks.md` labels each task with its user story (`[US1]`) ✅[^tasks], and `analyze` maps tasks to requirements and reports coverage as the share of requirements with at least one task ✅[^analyze]. Nothing in these templates checks requirement → test.
- **What Gherkin gives:** tags can carry IDs from external systems such as requirement-management tools, and a tag placed on a `Feature` is inherited by its rules, scenarios and examples ✅[^cuctags]. A `Rule` holds one business rule and the examples that illustrate it ✅[^gherkin].
- **The convention that closes the gap (this doc's synthesis):** every acceptance scenario line in `spec.md` ends with the IDs it illustrates, e.g. `(FR-001)`, and every executable scenario carries the matching tag, e.g. `@FR-001`. A script then compares three ID sets: requirements defined, IDs named by scenarios, tags on tests.

### 4. Functional requirements versus success criteria

| | Functional requirement (FR) | Success criterion (SC) |
|---|---|---|
| States | One capability or behaviour: "System MUST …" ✅[^tpl] | A measurable outcome, technology-agnostic, user-focused, verifiable without knowing the implementation ✅[^specify] |
| Example | FR-003: If a loan was already renewed 2 times, the system MUST refuse the renewal and show "Renewal limit reached". | SC-001: 95% of renewal requests show their result within 2 seconds. |
| Bad form | "System MUST be fast" | "API response time under 200 ms", which Spec Kit rejects as too technical ✅[^specify] |
| Verified by | An acceptance test per scenario | A load test or analysis before release, or a measurement after launch |

`analyze` keeps in its requirement inventory only success criteria that need buildable work, such as load-testing or security tooling, and excludes post-launch business KPIs (key performance indicators) such as "reduce support tickets by 50%" ✅[^analyze]. So success criteria fall into two kinds: those a pre-release test can check, and those only production data can confirm. Service-level objectives for running systems are the subject of `software-engineering/operations-and-observability.md`.

### 5. What a script can check, and what it cannot

| Check | How a script does it | Rule it enforces |
|---|---|---|
| No open markers | Search for `[NEEDS CLARIFICATION:`; fail on any match | Checklist item "No [NEEDS CLARIFICATION] markers remain" ✅[^specify] |
| No placeholders | Search for `TODO`, `TKTK`, `???`, `<placeholder>` | `analyze` ambiguity pass ✅[^analyze] |
| IDs well-formed and unique | Collect `FR-\d{3}` and `SC-\d{3}` definitions; fail on duplicates | Stable keys per requirement in `analyze` ✅[^analyze] |
| Each requirement has a scenario | Every defined FR ID appears in at least one `Given/When/Then` line | Traceability convention (§3) |
| Each requirement has a test | Every defined FR ID appears as a `@FR-…` tag in the test files; every tag names a defined ID | Gherkin tags carry external IDs ✅[^cuctags] |
| Vague words | Match FR and SC lines against a word list (fast, quickly, robust, intuitive, scalable, secure, …) | `clarify` and `analyze` vague-adjective rules ✅[^clarify] ✅[^analyze] |
| Number present in each SC | Each SC line contains a digit and a unit or percentage | "Measurable: include specific metrics" ✅[^specify] |
| Clarify quota kept | Count `- Q:` bullets per `### Session` heading; fail above 5 | Clarify validation "total asked questions ≤ 5" ✅[^clarify] |

A word list is a smell detector, not a judge. In a study of automatic requirements-smell detection on industrial and university requirements, the prototype reached an average precision of 59% at a recall of 82%, with high variation, and the authors recommend it as a supplement to reviews ✅[^smells]. What stays with a reviewer: whether the requirement is the right one, whether a `Then` step asserts the outcome the requirement names, and whether an agent's guess in `## Assumptions` is acceptable.

### Roles, documents and checks in a multi-agent build

The role assignment below is this doc's own synthesis, not a sourced fact; each row rests on a sourced fact cited in the sections above.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Wording rule: one behaviour, observable outcome, numbers, EARS-shaped (§1) | Architect, agreed with the human owner; the rule itself in the constitution | Architect while running `specify` | Constitution (rule); feature spec `## Requirements` (requirements) | Vague-word list, ID format, "one `When`/`If` per FR" lint | Is this the right behaviour? (human owner, qa) |
| Ambiguity markers and assumptions (§2) | Human owner answers; architect asks | Architect via `specify` and `clarify` | Feature spec: markers, `## Assumptions`, `## Clarifications` | Orchestrator gate before `plan`: zero `[NEEDS CLARIFICATION:` markers, ≤ 5 `- Q:` per session, checklist boxes all ticked | Are the agent's guesses in `## Assumptions` acceptable? (human owner) |
| Acceptance scenarios (§1, §3) | Architect | Test-author turns each into a failing test first | Feature spec `### User Story …` scenarios; test `.feature` files | Every FR ID named by ≥ 1 scenario | Does each `Then` assert an observable outcome? (reviewer) |
| Trace IDs requirement → scenario → test (§3) | Architect sets the ID and tag scheme | Test-author tags tests; implementer keeps them | Repo conventions (tag format); feature spec; tests | Script: FR set = scenario IDs = test tags, no orphan tags | Does the tagged test really check that requirement? (reviewer) |
| Success criteria (§4) | Architect with the human owner | Test-author for pre-release ones; qa for post-launch ones | Feature spec `## Success Criteria`; quality goals in architecture docs | Each SC has a number and unit; no technology names | Is the threshold the right one? Post-launch KPIs (qa, human owner) |
| Tests are mandatory | Human owner, in the constitution | Orchestrator schedules test tasks | Constitution | Gate: every FR has a test tag before implementation starts | Exceptions agreed by the human owner |

The last row exists because Spec Kit's tasks template treats test tasks as optional, generated only when the spec asks for them ✅[^tasks].

## Worked example
One feature, "renew a library loan", from raw request to a traced, passing check. The check script is 25 lines of Node.js, run on 2026-12-07 with Node 24.22.1; the script, both spec versions, the feature file and the captured outputs are in `research/software-engineering/check-spec-2026-12-07/`.

**Step 1, raw request:** "Members should be able to renew loans quickly, unless the book is reserved, and get a friendly error. There should be a limit on renewals."

**Step 2, `specify` draft** (excerpt of `spec.md`):
```markdown
1. **Given** a loan due 2026-12-10 with no reservation, **When** the member renews it, **Then** the renewal succeeds
- **FR-001**: System MUST let members renew loans quickly
- **FR-002**: System MUST refuse renewal of reserved items with a friendly error
- **FR-003**: System MUST limit renewals to [NEEDS CLARIFICATION: how many renewals per loan?]
```

**Step 3, the check script** (`check-spec.mjs <spec.md> [features-dir]`, core lines):
```js
for (const m of text.matchAll(/\[NEEDS CLARIFICATION:[^\]]*\]/g)) problems.push(`marker left: ${m[0]}`);
const ids = [...text.matchAll(/^- \*\*(FR-\d{3})\*\*/gm)].map((m) => m[1]);
const scenarios = text.split("\n").filter((l) => /\*\*Given\*\*/.test(l));
for (const id of ids) if (!scenarios.some((s) => s.includes(id))) problems.push(`${id}: no acceptance scenario`);
const vague = /\b(fast|quickly|instantly|user-friendly|friendly|intuitive|robust|scalable|secure|easy|efficient|appropriate)\b/i;
// plus: every FR ID must appear as an @FR-… tag in features-dir/*.feature
```
Output on the draft (exit code 1):
```text
marker left: [NEEDS CLARIFICATION: how many renewals per loan?]
FR-001: no acceptance scenario
FR-002: no acceptance scenario
FR-003: no acceptance scenario
vague word "quickly" in: - **FR-001**: System MUST let members renew loans quickly…
vague word "friendly" in: - **FR-002**: System MUST refuse renewal of reserved items w…
```

**Step 4, `clarify`:** one question closes the marker, recorded as `- Q: How many times may one loan be renewed? → A: 2` under `### Session 2026-12-07`. "Quickly" moves out of FR-001 into SC-001 with a number, and "friendly error" becomes an exact message.

**Step 5, final requirements and scenarios:**
```markdown
1. **Given** a loan due 2026-12-10 with no reservation and 0 renewals, **When** the member renews it, **Then** the new due date shown is 2026-12-24 (FR-001)
2. **Given** a loan whose item another member has reserved, **When** the member renews it, **Then** the message "Reserved by another member: renewal not possible" is shown and the due date stays 2026-12-10 (FR-002)
3. **Given** a loan already renewed 2 times, **When** the member renews it, **Then** the message "Renewal limit reached" is shown (FR-003)
- **FR-001**: When a member renews a loan whose item has no reservation, the library system MUST move the due date 14 days later.
- **FR-002**: If the loaned item is reserved by another member, then the library system MUST refuse the renewal and show "Reserved by another member: renewal not possible".
- **FR-003**: If a loan has already been renewed 2 times, then the library system MUST refuse the renewal and show "Renewal limit reached".
- **SC-001**: 95% of renewal requests show their result to the member within 2 seconds.
```
The due-date arithmetic: 2026-12-10 plus 14 days is 2026-12-24.

**Step 6, the test-author writes `renew.feature`** with `@FR-001` and `@FR-002` scenarios but forgets FR-003. Script output (exit code 1):
```text
FR-003: no test tagged @FR-003
```
After the `@FR-003` scenario is added (exit code 0):
```text
OK: 3 requirements, all traced
```
The script proved coverage of IDs only. Whether scenario 2 really checks that the due date stays 2026-12-10 is the reviewer's call.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A success criterion written as Spec Kit's own suggested replacement, "Users see results instantly" | The vague-word check flags it (run on 2026-12-07: `vague word "instantly"`) | Spec Kit offers that wording as the user-facing alternative to "API response time is under 200ms" ✅[^specify], yet it has no number; add one ("within 1 second") |
| Requirement says "always" or "never" | No finite test run can prove it | Such requirements are unverifiable by structure and must be rewritten, e.g. with a time window or a sample size ✅[^wikireq] |
| One EARS requirement with two responses ("refuse and show a message and send an email") | Legal EARS, but one ID now needs two independent tests | EARS allows one or many responses ✅[^ears]; the atomic characteristic asks for one thing per requirement ✅[^wikireq]. Split when each response could fail on its own |
| More than 3 unclear points during `specify` | Only 3 become questions; the rest become guesses | The cap keeps the 3 most critical and guesses the rest ✅[^specify]; a marker check passes on a spec full of guesses, so the human must read `## Assumptions` |
| `clarify` quota used up with open high-impact categories | Reported as Deferred, not silently dropped | Clarify rules ✅[^clarify]; the orchestrator should treat Deferred high-impact items as a stop, a choice this doc recommends |
| Tasks generated with no test tasks | The test-author has nothing scheduled | Test tasks are optional unless the spec requests them ✅[^tasks]; put "tests mandatory" in the constitution |
| A `Then` step checks a database row | The test passes, but nothing a user sees was checked | `Then` should verify observable output, not a database record ✅[^gherkin] |
| A success criterion is a business KPI ("reduce support tickets by 50%") | No pre-merge test can check it | `analyze` excludes post-launch KPIs from buildable coverage ✅[^analyze]; it belongs to qa after launch |
| A vague word inside an exact quoted message, e.g. a button labelled "Easy renew" | False positive | A word list cannot read context; automatic smell detection averages 59% precision ✅[^smells]; allow an inline waiver |
| Requirements renumbered after an edit | Every tag silently points at a different requirement | IDs are the join key of the trace (§3); never renumber, retire an ID instead |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Free prose requirements | Fast to write; no training | Imprecise by nature ✅[^ears]; ambiguity found late |
| EARS-shaped requirements | Fixed clause order; light, no special tool needed ✅[^ears]; maps onto Given/When/Then | Writers must learn 5 patterns; long conditions get awkward |
| Gherkin scenarios as the only spec | One artifact is both spec and test ✅[^gherkin] | Examples illustrate a rule but do not state it; the general rule can get lost without a `Rule` line |
| Strict gate: zero markers before `plan` | No open question reaches design | Blocks on a human; guesses in `## Assumptions` still pass |
| Word-list lint for vague words | Cheap, runs on every commit | False positives and misses ✅[^smells]; needs a waiver mechanism |
| LLM or human review of wording | Reads context and intent | Slower; results vary between runs and reviewers |
| ID tags on tests (`@FR-001`) | Trace lives next to the code; a script checks it | Tags drift if IDs are renumbered; a tag proves presence, not correctness |
| Separate trace matrix file | One table to audit | A second copy of the links that goes stale |

## Takeaways
- Write each functional requirement as one EARS-shaped sentence with at most one trigger, and give it a permanent ID. [rule-candidate]
- Put a number and unit on every threshold; move speed and scale wording into Success Criteria with a metric. [rule-candidate]
- Assert only observable outcomes in `Then` steps, never database state. [rule-candidate]
- Block `plan` while any `[NEEDS CLARIFICATION:` marker remains, and have a human read `## Assumptions` before approving. [rule-candidate]
- End every acceptance scenario with the FR IDs it illustrates, tag every executable test with the same IDs, and fail CI when the three ID sets differ. [rule-candidate]
- State in the constitution that tests are mandatory; the Spec Kit tasks template treats them as optional. [rule-candidate]
- Treat a vague-word lint as a smell detector with waivers, not as proof of quality.
- Split success criteria into pre-release checkable ones (test-author) and post-launch ones (qa).

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- `research/software-engineering/check-spec-2026-12-07/` ([README](../../research/software-engineering/check-spec-2026-12-07/README.md)) — lab of 2026-12-07, Node.js 24.22.1: `check-spec.mjs`, draft and final `spec.md`, `renew.feature`, outputs `out-draft.txt` (exit 1) and `out-final.txt` (exit 0). Backs: Worked example, Edge cases ("instantly" flagged).
- [Spec Kit: spec-template.md](https://github.com/github/spec-kit/blob/main/templates/spec-template.md) — GitHub, living (main at be0c8d6, 2026-12-04). Rank 1. Backs: Mental model, How it works §1, §3, §4. [^tpl]
- [Spec Kit: specify command](https://github.com/github/spec-kit/blob/main/templates/commands/specify.md) — GitHub, living (main at be0c8d6). Rank 1. Backs: How it works §1, §2, §4, §5; Edge cases. [^specify]
- [Spec Kit: clarify command](https://github.com/github/spec-kit/blob/main/templates/commands/clarify.md) — GitHub, living (main at be0c8d6). Rank 1. Backs: How it works §1, §2, §5; Edge cases. [^clarify]
- [Spec Kit: analyze command](https://github.com/github/spec-kit/blob/main/templates/commands/analyze.md) — GitHub, living (main at be0c8d6). Rank 1. Backs: How it works §1, §3, §4, §5; Edge cases. [^analyze]
- [Spec Kit: tasks-template.md](https://github.com/github/spec-kit/blob/main/templates/tasks-template.md) — GitHub, living (main at be0c8d6). Rank 1. Backs: How it works §3, Roles table; Edge cases. [^tasks]
- [EARS: Easy Approach to Requirements Syntax, official guide](https://alistairmavin.com/ears/) — Alistair Mavin, living. Rank 1. Backs: Problem, Mental model, How it works §1; Edge cases, Trade-offs. [^ears]
- [Alistair Mavin: curriculum vitae](https://alistairmavin.com/about/curriculum-vitae/) — Alistair Mavin, living. Rank 1. Backs: Mental model (lead author of EARS). [^mavcv]
- [ISO/IEC/IEEE 29148-2018](https://standards.ieee.org/ieee/29148/6937/) — IEEE Standards Association, 2018. Rank 1. Backs: Mental model (scope; active standard). The clause text is sold and was not read. [^ieee29148]
- [Gherkin reference](https://cucumber.io/docs/gherkin/reference/) — Cucumber, living. Rank 1. Backs: Mental model, How it works §1, §3; Edge cases, Trade-offs. [^gherkin]
- [Cucumber API: Tags](https://cucumber.io/docs/cucumber/api/) — Cucumber, living. Rank 1. Backs: How it works §3, §5. [^cuctags]
- [Rapid quality assurance with Requirements Smells](https://arxiv.org/abs/1611.08847) — Henning Femmer, Daniel Méndez Fernández, Stefan Wagner, Sebastian Eder, 2016 (preprint of the Journal of Systems and Software article). Rank 2. Backs: How it works §5; Edge cases, Trade-offs. [^smells]
- [Easy Approach to Requirements Syntax (EARS)](https://ieeexplore.ieee.org/document/5328509) — Alistair Mavin et al., 2009. Rank 2. The original paper; its page served no readable text to automated fetches on 2026-12-07, so no claim here rests on it.
- [Software requirements specification](https://en.wikipedia.org/wiki/Software_requirements_specification) — Wikipedia, living. Rank 5. Backs: Mental model (public summary of ISO/IEC/IEEE 29148). [^srs]
- [Requirement](https://en.wikipedia.org/wiki/Requirement) — Wikipedia, living. Rank 5. Backs: Problem, Mental model, Edge cases. [^wikireq]

## Related
- `ai-agents/spec-driven-development-deep-dive.md` — full spec-driven development (SDD) pipeline; §5.1 EARS patterns, §5.2 ISO/IEC/IEEE 29148 characteristics, §5.3 Spec Kit commands.
- `software-engineering/test-strategy.md` — which test level each acceptance scenario becomes, test-first in a split test-author/implementer flow.
- `software-engineering/project-foundation-documents.md` — constitution versus ADRs (architecture decision records) versus repo conventions, where the "tests mandatory" rule lives.
- `software-engineering/domain-language-and-glossaries.md` — canonical terms that requirements and scenarios must use.
- `software-engineering/operations-and-observability.md` — service-level objectives, the production side of success criteria.
- `software-engineering/security-in-the-sdlc.md` — security requirements in specs.
- `testing/characterization-tests.md` — Gherkin scenarios for code that already exists without tests.

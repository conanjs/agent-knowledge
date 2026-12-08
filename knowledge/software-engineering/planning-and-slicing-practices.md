---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Scrum Guide 2020", "Kanban Guide (May 2025 edition)", "INVEST (Wake 2003)", "Humanizing Work story-splitting guide (living)", "DORA capabilities (living)", "sources read 2026-12-08"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [user-stories, invest, story-splitting, vertical-slice, walking-skeleton, spike, definition-of-ready, definition-of-done, small-batches, wip-limits, work-cards, multi-agent]
ranked-sources: true
---

# Planning and slicing work: stories, slices, readiness and done

## Summary
**TL;DR:** A user story is a card that stands for a requirement, a conversation that conveys it, and an acceptance test that confirms it ✅[^jeffries]. INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable) names what a good story looks like ✅[^wake], and a story too big for that is split vertically, through every layer, with named splitting patterns ✅[^hw]. For coding agents the unit of work is a card: one testable vertical slice that one agent run can finish, carrying its own failing acceptance tests. DoR (Definition of Ready) and DoD (Definition of Done) become entry and exit gates a script runs, a spike is a time-boxed card that buys an answer rather than code, and the WIP (work in progress) limit is set by the slowest stage, usually review, not by how many agents can run.
**Use this when:** turning a spec into work cards for agents, deciding whether a card is small enough, writing the ready and done checks an orchestrator runs, deciding when to spike instead of build, or setting how many cards may be in flight at once.
**Not this doc:** vertical slice *architecture* (code layout, one folder per request) → `software-design/architecture-styles/vertical-slice-architecture.md`; spikes, tracer bullets and walking skeletons inside existing systems → `ai-sdlc/sdd-brownfield-and-iteration.md`; finding the examples and rules behind a story → `discovery-and-specification-practices.md`; wording acceptance scenarios → `testable-requirements.md`; trunk, CI (continuous integration) and feature flags → `delivery-release-and-configuration.md`; one-line definitions of every term → `delivery-practices-reference.md`.

## Problem
Work units cut the wrong way fail in predictable ways, and agents make each failure faster:
- **Layer cards.** "Build the database table", then "build the API", then "build the screen": a split by layer "may satisfy small, but it fails at independent and valuable" ✅[^hw]. Nothing is usable or testable end to end until the last card lands.
- **Big batches.** Large batches delay feedback on defects and on whether users want the change; DORA (DevOps Research and Assessment) treats any batch that takes more than a week to finish and check as too big ✅[^dbatch]. DORA also notes that AI tools often raise delivery instability and that machine-generated code can be harder to review per line ✅[^dbatch].
- **Long agent runs fail more.** A 2025 study measured the 50 % time horizon: the length of task, in the time humans typically take, that a model completes with 50 % success; the best model then reached about 50 minutes ✅[^metr]. A card sized for a human week is far past that horizon.
- **"Looks done."** A coding agent stops when the work looks done; without a pass/fail check to run, the human becomes the test suite ✅[^cc].
- **Too much in flight.** People splitting their time across tasks is the sign that WIP limits are too high ✅[^wip]; agents in parallel pile finished-but-unreviewed work in front of the one human who accepts it.

## Mental model
**Analogy:** a restaurant kitchen. Each order ticket is one whole dish (a vertical slice), never "chop all the onions for tonight" (a layer). The cook checks the ticket names everything needed before starting (ready), the pass has room for only a few plates (WIP limit), and the head chef checks each plate against a fixed standard before it leaves (done). When the cook does not know whether a sauce will hold, they make a tasting spoonful and throw it away (spike) instead of a full pot.

**Artifact:** one work card as the orchestrator stores it (`gwt` = Given/When/Then). The field names and limits are this doc's design; each field maps to a practice in How it works.

```yaml
id: CARD-11
story: US-1          # As a customer, I want to cancel an unshipped order within 30 minutes, so that I am not charged for it
slice: "POST /orders/{id}/cancel → order status CANCELLED → refund requested from payments"
split-pattern: Business Rule Variations   # Humanizing Work pattern 3
acceptance: [AS-1, AS-3]                  # scenario IDs from spec.md
red-tests: tests/integration/cancel-order.test.ts @ a1b2c3d   # fail before any code
depends-on: []
size: { files-planned: 5, files-max: 8 }
ready: [story-fields, scenarios-gwt, no-open-questions, deps-done, red-tests-fail, size-under-max]
done:  [suite-green, test-files-untouched, lint-clean, coverage-floor, scenario-ids-in-tests, reviewer-approved, merged]
```

## How it works

### 1. User stories: card, conversation, confirmation
- The "As a … I want … so that …" template has three parts: who wants something, what they want, and why. The Agile Alliance glossary dates this "role-feature-reason" format to 2001 at Connextra in the UK, and calls it an aid for novice teams that experienced teams often drop ✅[^aastory].
- Ron Jeffries (2001) splits a story into three parts ✅[^jeffries]:
  1. **Card:** "The card is a token representing the requirement." It holds just enough text to identify the story and is used in planning.
  2. **Conversation:** the requirement itself passes from customer to programmers by talking, over time; the best supplements are examples, and the best examples are executable.
  3. **Confirmation:** the acceptance test. The customer says at the start of the iteration how she will confirm the story; programmers implement the tests with the story and show them running at the end.
- Jeffries' point is that the card can stay small because the tests carry the detail: "The confirmation provided by the acceptance test is what makes possible the simple approach of card and conversation." ✅[^jeffries]
- In a spec-driven build the three map onto artifacts: the card is the story line and work card; the conversation is discovery and clarification (`discovery-and-specification-practices.md`, `testable-requirements.md`); the confirmation is the acceptance scenarios and the failing tests written from them (`test-strategy.md`).

### 2. INVEST: six checks on a story
Bill Wake's 2003 article ✅[^wake]; the last column is this doc's reading for agent cards.

| Letter | Wake's meaning | What it means for an agent card |
|---|---|---|
| Independent | Stories do not overlap and can ideally be built in any order | `depends-on` is empty or every dependency is done; two parallel cards do not touch the same files |
| Negotiable | It captures the essence, not the details; details are co-created | The card links to the spec; it does not freeze an implementation |
| Valuable | Valuable to the customer, not only to developers | The slice changes behaviour someone outside the code can observe |
| Estimable | Can be estimated well enough to rank and schedule | No open question blocks it; otherwise it needs a spike first |
| Small | At most a few person-weeks; some teams cap at a few person-days | Fits one agent run (§9) |
| Testable | The writer "could write a test for it" | Its acceptance tests exist and fail before work starts |

- Wake pairs INVEST for stories with SMART for tasks: Specific, Measurable (the team can mark it done), Achievable, Relevant, Time-boxed ✅[^wake].
- DORA's small-batches guidance uses INVEST to shape each batch ✅[^dbatch].

### 3. Vertical slices, not horizontal layers
- Wake compares a story to a layered cake (network, persistence, logic, presentation): a slice of one layer gives the customer little, so slice "vertically through the layers" ✅[^wake].
- Humanizing Work defines a vertical slice as a work item that delivers a valuable change in behaviour and usually touches several layers; a horizontal slice changes one layer and needs others before anyone sees value ✅[^hw].
- DORA adds an ordering hint: start development at the service or API (application programming interface) layer rather than the UI (user interface), and check in changes users do not see yet ✅[^dbatch]. That is still a vertical slice through the back end, kept hidden until the screen exists; hiding work is covered in `delivery-release-and-configuration.md`.
- Story slicing is about *work units*. How code is laid out in folders per request is a separate decision: `software-design/architecture-styles/vertical-slice-architecture.md`.

### 4. Splitting a story: patterns and how to choose
Humanizing Work's guide (Richard Lawrence and Peter Green) is a three-step process ✅[^hw]:
1. **Prepare the input story.** Check it meets INVEST except Small. If it is a task or component rather than value, combine it with other pieces until it is an increment of value.
2. **Apply the patterns, in order:** Workflow Steps; Operations (for example CRUD = create, read, update, delete); Business Rule Variations; Variations in Data; Data Entry Methods; Major Effort; Simple/Complex; Defer Performance; Break Out a Spike. Behind them sits a meta-pattern: find the core complexity, list its variations, and reduce to one variation first.
3. **Evaluate the split** with two rules: choose the split that lets you deprioritize or throw away a story, and choose the split that gives more equally sized small stories.

- **Target size:** small enough that a team can fit "6 to 10 into a sprint" when the story reaches the top of the backlog ✅[^hw].
- Wake's "Twenty Ways to Split Stories" (2005) gives the same idea as pairs of a simpler and a fuller version, in four groups ✅[^twenty]:

| Wake's group | Example pairs |
|---|---|
| The big picture | Research / Action; Spike / Implementation; Manual / Automated |
| User experience | Batch / Online; API only / User Interface; Generic UI / Custom UI |
| "Ilities" | Ignore errors / Handle errors; Transient / Persistent; Small scale / Large scale |
| Features | Main flow / Alternate flows; 0 / 1 / Many; Base case / General case |

### 5. Walking skeleton: the first slice of a new system
- Alistair Cockburn: "A Walking Skeleton is a tiny implementation of the system that performs a small end-to-end function. It need not use the final architecture, but it should link together the main architectural components." ✅[^skeleton]
- He found the strategy around 1994 and named it between then and 1997; architecture and function then grow in parallel ✅[^skeleton].
- What counts depends on the system: one screen-to-database-and-back path for client-server, one working connection between tiers, one token through a compiler, one simple business transaction ✅[^skeleton].
- It is permanent code, built with production habits and regression tests, and it stays running for the rest of the project ✅[^skeleton]. Cockburn lists Hunt and Thomas' "tracer bullets" as a similar idea ✅[^skeleton]; both in existing systems → `ai-sdlc/sdd-brownfield-and-iteration.md`.
- For agents, the skeleton is the first card of a greenfield feature that crosses new components: once it is green, every later card adds flesh to a path that already runs end to end.

### 6. Spikes: buy an answer, not code
- Cockburn's page contrasts the two. It quotes a definition of a spike as "the smallest implementation that demonstrates plausible technical success": a spike takes a few hours to a few days and is thrown away, because it was built with non-production habits ✅[^skeleton].
- Humanizing Work puts "Break Out a Spike" last: it is a time-boxed investigation for a poorly understood implementation, "your last resort" after the other eight patterns, and only as long as it takes to answer its questions ✅[^hw].
- **When to spike a card:** a card fails the Estimable check because of a *technical* unknown that the product owner cannot answer (does the payment provider support partial refunds? can this library stream?). A business unknown goes back to the product owner as a question instead.
- **What a spike card produces:** the answer, written down (a note on the story, or a decision record when it fixes a design choice, see `project-foundation-documents.md`), plus the now-estimable story. Its code is deleted, and the gate checks that no spike branch merges.

### 7. Definition of Ready and Definition of Done
**Done (Scrum Guide 2020)** ✅[^scrum]:
- "The Definition of Done is a formal description of the state of the Increment when it meets the quality measures required for the product."
- When a backlog item meets it, an Increment is born; an item that does not meet it cannot be released or even presented at the Sprint Review, and returns to the Product Backlog.
- An organization's DoD is the minimum for every team; otherwise the Scrum Team creates one; several teams on one product share one DoD.

**Ready:**
- The Scrum Guide 2020 has no Definition of Ready. It says items "that can be Done by the Scrum Team within one Sprint are deemed ready for selection", that refinement breaks items into "smaller more precise items", and that Sprint Planning often decomposes them into work items of one day or less ✅[^scrum].
- The Agile Alliance glossary describes DoR as explicit, visible criteria a story must meet before entering the next iteration, generally based on INVEST, giving the team an agreement to push back on ill-defined work; it dates the first formal description to October 2008 ✅[^aador]. Its known critique (a DoR drifting into a stage gate) is under Edge cases and Trade-offs.

**As gate checks.** Most items of both lists can be a script over the card, the spec and the repo; the rest stay with a reviewer:

| Gate | Item | Script checks | Left to review |
|---|---|---|---|
| Ready | Story has role, goal, reason | Three fields non-empty | Whether the reason is a real user need |
| Ready | Acceptance scenarios | ≥ 1 scenario ID; each has Given, When, Then | Whether the scenarios cover the story |
| Ready | No open questions | Open-question count for the story is 0 | — |
| Ready | Dependencies done | Every `depends-on` card is in Done | Hidden dependencies (shared files) |
| Ready | Red tests | Suite on the test commit fails, and only the new tests fail | The tests fail for the asserted reason |
| Ready | Size | `files-planned` ≤ `files-max`; scenarios ≤ 3 | Whether the slice is really one behaviour |
| Done | Suite green, lint clean | Exit codes 0 | — |
| Done | Tests not bent | Diff leaves the test-author's files unchanged | Weak assertions |
| Done | Traceability | Every scenario ID appears in a test name | The test asserts the scenario's Then |
| Done | Integrated | Merged to trunk; flag state recorded | — |
| Done | Accepted | — | Product owner accepts the behaviour |

### 8. Small batches and WIP limits
- **Small batches.** DORA: batches should take "hours to a couple days", a batch over a week is too big, and a batch counts as done only once it is deployed and feedback has started ✅[^dbatch]. Merging to trunk daily is in `delivery-release-and-configuration.md`.
- **WIP.** The Kanban Guide defines WIP as "the number of work items started but not finished" and says members "must explicitly control" that number from started to finished ✅[^kanban]. Its other flow metrics are throughput (items finished per unit of time), work item age (time since an item started) and cycle time (start to finish) ✅[^kanban].
- **Setting the limit.** DORA bases limits on capacity: with four pairs of developers, no more than four cards "in development"; never more WIP in a stage than people to work it ✅[^wip].
- **At the limit.** A full column takes no new card; the team pulls the next highest-priority item only when one moves on. Idle people help elsewhere in the value stream instead of the limit being relaxed, and limits that are easy to meet are lowered to expose the next obstacle ✅[^wip].
- **For parallel agents** (this doc's application of the above): an agent is not a person who gets tired, but the stages after it are people or scarce reviewers. Set the "in build" limit to the number of agents with their own checkout (a coding-agent tool's docs give each parallel session its own worktree so edits cannot collide ✅[^cc]), and set the "in review" and "awaiting acceptance" limits to what the reviewer and the product owner clear in a day. When review is full, an idle agent is not given a new card.

### 9. Sizing a card for one agent run
This subsection is this doc's synthesis from §2–§8.
- **Why a run, not a day.** The 50 % time horizon was about 50 minutes for the best model of early 2025 and has doubled roughly every seven months since 2019 ✅[^metr]. The authors caution that generalising to real-world tasks is uncertain ✅[^metr], so measure your own: record per card whether the run finished green on the first attempt, and shrink `files-max` when the first-pass rate drops.
- **The card rule:** one vertical slice (§3), one story, one to three acceptance scenarios, red tests already present, dependencies done, planned files under the cap. Scrum's "one day or less" work items ✅[^scrum] is a sensible human-time ceiling.
- **A check it can run.** A pass/fail check lets the agent close the loop itself ✅[^cc]; the red tests on the card are that check.
- **When a run ends unfinished**, do not hand the half-done card to a second run: split it again with the patterns of §4 and discard or park the partial branch.

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis; each row rests on a sourced fact earlier in the doc.

| Practice | Owner (decides) | Applies it | Produces | Automated check | Left to review |
|---|---|---|---|---|---|
| User story (card, conversation, confirmation) | Human product owner | Architect agent, in conversation with the owner | Story; acceptance scenarios | Story has role, goal, reason; ≥ 1 scenario ID | Whether the story states a real need |
| INVEST | Human product owner with architect | Architect agent | Story marked pass/fail per letter | Dependencies done; open questions 0; red tests exist | Valuable and Negotiable: judgement |
| Story splitting | Human product owner (which split to keep) | Architect agent | Smaller stories, each naming its pattern | Each story names a pattern; ≤ 3 scenarios per story | Whether the split lets the owner drop a story |
| Vertical slice | Architect agent | Architect agent (plan), orchestrator (cards) | Task; work card | Card's planned files span the layers its scenarios need | That no card is a layer in disguise |
| Walking skeleton | Architect agent | Test-author, then implementer | First card; end-to-end test | End-to-end test green before any other card starts | Whether it links the main components |
| Spike | Architect agent (question, time box) | Implementer agent on a throwaway branch | Answer note or decision record | Time box enforced; spike branch never merged | Whether the answer settles the question |
| Definition of Ready | Human product owner with architect | Orchestrator | Ready / not ready per card | Ready items of §7 | Scenario coverage of the story |
| Definition of Done | Human product owner (constitution rule) | Orchestrator; reviewer agent | Done / returned per card | Done items of §7 | Reviewer reading; owner acceptance |
| Small batches | Human product owner | Architect agent; orchestrator | Cards of hours, not weeks | Card age above a threshold raises an alert | Whether a large card should be split |
| WIP limits | Human product owner | Orchestrator | Board state per stage | Orchestrator refuses to start a card when a stage is full | Whether limits should be lowered |

## Worked example
One epic, from story to done cards, with three implementer agents, one test-author, one reviewer agent and one human product owner. The numbers are illustrative, not measured. IDs: US = user story, AS = acceptance scenario, Q = open question, CARD = work card.

**1. Input (product owner and architect).** Epic E-ORD: "As a customer, I want to cancel an order and get my money back, so that I am not charged for things I no longer want." The architect's first plan touches 23 files across checkout, payments, email and admin: it fails Small.

**2. Split (architect, owner chooses).** Patterns applied, in Humanizing Work order ✅[^hw]:

| Story | Text (short) | Pattern used |
|---|---|---|
| US-1 | Cancel an unshipped order within 30 minutes, full refund | Business Rule Variations + Simple/Complex (simple core) |
| US-2 | Reject a cancel after 30 minutes or after shipping | Business Rule Variations |
| US-3 | Email a cancellation confirmation | Workflow Steps |
| US-4 | Cancel the unshipped lines of a partly shipped order | Simple/Complex (complex variant) |
| US-5 | Staff cancel orders in bulk | Operations; deprioritized |
| SPIKE-1 | Does the payment provider accept a partial refund amount? | Break Out a Spike |

The owner drops US-5 from this release: the split allowed throwing a story away, which is the first evaluation rule ✅[^hw]. US-1 to US-3 are similar in size (4 to 6 planned files each), which is the second.

**3. INVEST check (architect, script for the checkable letters).**

| Story | I | N | V | E | S | T | Verdict |
|---|---|---|---|---|---|---|---|
| US-1 | ✓ | ✓ | ✓ | ✓ | ✓ (5 files) | ✓ AS-1, AS-3 | ready to card |
| US-2 | ✓ | ✓ | ✓ | ✓ | ✓ (4 files) | ✓ AS-2, AS-4 | ready to card |
| US-3 | needs US-1's event | ✓ | ✓ | ✓ | ✓ (4 files) | ✓ AS-5 | card after US-1 |
| US-4 | ✓ | ✓ | ✓ | ✗ open question Q-3 | ? | ✓ AS-6, AS-7 | spike first |

**4. Spike (implementer, time box one run of 30 minutes).** SPIKE-1 calls the provider's sandbox with a partial amount on a throwaway branch. Answer: partial refunds are accepted with an `amount` field. The architect records it as a decision record, closes Q-3, deletes the branch; US-4 becomes estimable at 6 planned files.

**5. Ready gate on CARD-11 (US-1), orchestrator output:**
```text
CARD-11 ready-check
  story-fields         ok   role=customer goal="cancel unshipped order" reason="not charged"
  scenarios-gwt        ok   AS-1, AS-3 (2 ≤ 3)
  no-open-questions    ok   0 open (Q-1 "exactly 30:00 allowed?" answered: yes)
  deps-done            ok   none
  red-tests-fail       ok   commit a1b2c3d: 2 failing (AS-1, AS-3), 140 passing
  size-under-max       ok   5 ≤ 8 files
READY
```
CARD-14 (US-4) had failed `no-open-questions` the day before; it passed after SPIKE-1.

**6. WIP.** Limits: in build 3 (one per agent checkout), in review 2, awaiting acceptance 2. CARD-11, CARD-12 and CARD-14 are in build; CARD-13 (US-3) waits for CARD-11. When CARD-11 and CARD-12 both sit in review, the first free implementer is not handed CARD-13 even though it is ready. It helps at the bottleneck instead, writing the evidence summary (commands run and their output) that the owner reads for CARD-11, and CARD-13 starts when review clears a slot ✅[^wip].

**7. Done gate on CARD-11:** suite 148 passing; `git diff --name-only a1b2c3d HEAD -- tests/integration` prints nothing; lint 0 errors; coverage on changed lines 91 % against an 80 % floor; AS-1 and AS-3 appear in test names; reviewer agent approved; merged to trunk behind flag `order-cancel` (off in production). The product owner watches AS-1 run on staging and accepts. Elapsed: ready to merged in 3 hours, within DORA's "hours to a couple days" ✅[^dbatch].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A card is a pure layer ("add the `refunds` table") | It fails Independent and Valuable and cannot be accepted on its own | A horizontal split "fails at independent and valuable" ✅[^hw]; combine it with the pieces that make it an increment of value ✅[^hw] |
| DoR grows into "design 100 % done before start" | Work turns sequential; overlap between analysis and build disappears | Mike Cohn calls this "a large and perilous step backwards toward a waterfall approach" and prefers guidelines to rules (Rank 6, a practitioner's blog) ✅[^cohn]. For agents keep only items a script can decide, and route judgement items to review |
| Spike code gets merged | Throwaway code with non-production habits enters trunk | Cockburn: spikes are thrown away ✅[^skeleton]; Don Wells' XP (Extreme Programming) rules page: most spikes are not good enough to keep, so expect to throw them away (Rank 6) ✅[^wells] |
| Spike length: sources differ | Wells (1999) puts a pair on a hard problem "for a week or two" (Rank 6) ✅[^wells]; Wake (Rank 1) says "an hour, or a day, rarely longer" ✅[^twenty]; Cockburn says hours to days ✅[^skeleton] | The Rank 1 sources govern: time-box in hours. For an agent, the time box is one run |
| An agent run ends with the card half done | A second run inherits a partial diff and context it did not build | The card was likely past the model's time horizon ✅[^metr]; split it again instead of continuing |
| Two parallel cards edit the same file | Merge conflicts, or one agent's change undoes the other's | Violates Independent ✅[^wake]; give each run its own checkout ✅[^cc] and keep overlapping cards sequential |
| The card meets DoD but the owner rejects it | It does not ship | DoD is a quality floor; an item failing it returns to the backlog ✅[^scrum], but meeting it does not prove the behaviour is wanted. Acceptance stays a human step |
| Several agent teams on one product | Different done rules make "done" mean different things | Scrum: teams on one product share one DoD ✅[^scrum]; keep it in one constitution rule set |
| WIP limits are never hit | Obstacles stay hidden | DORA: lower limits that are easy to meet ✅[^wip] |
| Story template on every card | Ritual text with an empty "so that" | The glossary calls the template a novice aid often dropped later ✅[^aastory]; keep the reason field only where it informs the check |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| DoR as a hard scripted gate | Agents never start on ill-defined work; the team can push back ✅[^aador] | Drifts toward a stage gate if items need "fully done" upstream work ✅[^cohn] |
| DoR as guidelines (Cohn) ✅[^cohn] | Analysis and build can overlap | A script cannot enforce a guideline; review carries it |
| Very small cards (1 scenario each) | Fast feedback on defects ✅[^dbatch]; runs stay well inside the model's time horizon ✅[^metr] | More hand-offs, more review passes, more cards to order |
| Larger cards (whole story) | Fewer hand-offs | Runs can pass the model's time horizon ✅[^metr]; bigger diffs to review ✅[^dbatch] |
| Walking skeleton first ✅[^skeleton] | Architecture risk shows in the first card; later cards grow a running system | The first card delivers little visible function |
| Spike before building | Converts an unknown into an estimate cheaply ✅[^twenty] | Its code is thrown away; overuse replaces splitting ✅[^hw] |
| WIP limit = number of agents | Simple; uses all compute | Unreviewed work queues in front of the reviewer and owner |
| WIP limit = review and acceptance capacity ✅[^wip] | Short cycle time; problems surface | Agents sit idle at times |

## Takeaways
- One card = one vertical slice of one story, one to three acceptance scenarios, failing tests already committed. [rule-candidate]
- Reject any card that changes one layer only; merge it into the slice that gives it value. [rule-candidate]
- Split with named patterns and record the pattern on each story; prefer the split that lets the owner drop a story. [rule-candidate]
- Start a new multi-component feature with a walking skeleton card whose end-to-end test is green before other cards start. [rule-candidate]
- Spike only for technical unknowns that block Estimable; time-box it to one run and never merge its branch. [rule-candidate]
- Keep in the DoR only what a script can decide; send judgement items to review. [rule-candidate]
- Set WIP limits per stage from review and acceptance capacity, not from agent count, and lower them when they are never hit. [rule-candidate]
- Track first-pass success per card and shrink the card size cap when it drops.

## Verification status
- Verified: 71 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [Essential XP: Card, Conversation, Confirmation](https://ronjeffries.com/xprog/articles/expcardconversationconfirmation/) — Ron Jeffries, 2001. Rank 1. Backs: Summary, How it works §1. [^jeffries]
- [INVEST in Good Stories, and SMART Tasks](https://xp123.com/articles/invest-in-good-stories-and-smart-tasks/) — Bill Wake, 2003. Rank 1. Backs: Summary, How it works §2 §3, Edge cases. [^wake]
- [Twenty Ways to Split Stories](https://xp123.com/articles/twenty-ways-to-split-stories/) — Bill Wake, 2005. Rank 1. Backs: How it works §4, Edge cases, Trade-offs. [^twenty]
- [The Humanizing Work Guide to Splitting User Stories](https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/) — Richard Lawrence and Peter Green, Humanizing Work, living. Rank 1. Backs: Summary, Problem, How it works §3 §4 §6, Worked example, Edge cases, Trade-offs. [^hw]
- [Walking skeleton (archived 2015)](https://web.archive.org/web/20150213112042/http://alistair.cockburn.us/Walking+skeleton) — Alistair Cockburn, page dated 1996, quoting *Crystal Clear* (2004). Rank 1. Backs: How it works §5 §6, Edge cases, Trade-offs. [^skeleton]
- [The Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: How it works §7 §9, Edge cases. [^scrum]
- [Capabilities: Working in small batches](https://dora.dev/capabilities/working-in-small-batches/) — DORA, living. Rank 1. Backs: Problem, How it works §2 §3 §8, Worked example, Trade-offs. [^dbatch]
- [Capabilities: Work in process limits](https://dora.dev/capabilities/wip-limits/) — DORA, living. Rank 1. Backs: Problem, How it works §8, Worked example, Edge cases, Trade-offs. [^wip]
- [The Kanban Guide](https://kanbanguides.org/english/) — John Coleman, Daniel Vacanti et al., May 2025. Rank 1. Backs: How it works §8. [^kanban]
- [Best practices for Claude Code](https://code.claude.com/docs/en/best-practices) — Anthropic, living. Rank 1. Backs: Problem, How it works §8 §9, Edge cases. [^cc]
- [Measuring AI Ability to Complete Long Software Tasks](https://arxiv.org/abs/2503.14499) — Thomas Kwa, Ben West, Joel Becker et al., 2025. Rank 2. Backs: Problem, How it works §9, Edge cases, Trade-offs. [^metr]
- [Definition of Ready](https://www.agilealliance.org/glossary/definition-of-ready/) — Agile Alliance glossary, living. Rank 3. Backs: How it works §7, Trade-offs. [^aador]
- [User Story Template](https://www.agilealliance.org/glossary/user-story-template/) — Agile Alliance glossary, living. Rank 3. Backs: How it works §1, Edge cases. [^aastory]
- [The Dangers of a Definition of Ready](https://www.mountaingoatsoftware.com/blog/the-dangers-of-a-definition-of-ready) — Mike Cohn, Mountain Goat Software, updated 2023. Rank 6. Backs: Edge cases, Trade-offs. [^cohn]
- [Spike Solution](http://www.extremeprogramming.org/rules/spike.html) — Don Wells, 1999. Rank 6. Backs: Edge cases. [^wells]

## Related
- `software-engineering/delivery-practices-reference.md` — one-line definitions and origins of every delivery practice term.
- `software-engineering/discovery-and-specification-practices.md` — Example Mapping, story mapping and BDD (behaviour-driven development) discovery, which produce the stories and examples this doc slices.
- `software-engineering/design-and-code-craft-practices.md` — XP craft practices, refactoring as its own card, and the reviewer's design checks.
- `software-engineering/testable-requirements.md` — wording acceptance scenarios and tracing requirement → scenario → test.
- `software-engineering/test-strategy.md` — the test-author / implementer split and the red and green gates a card passes through.
- `software-engineering/delivery-release-and-configuration.md` — trunk-based development, the CI gate and feature flags that let small slices merge daily.
- `software-engineering/code-conventions-and-review.md` — change size for review and what the reviewer may block on.
- `software-engineering/project-foundation-documents.md` — where a spike's answer is recorded (decision records) and where the DoD lives (constitution).
- `software-design/architecture-styles/vertical-slice-architecture.md` — vertical slices as a code layout, not a work unit.
- `ai-sdlc/sdd-brownfield-and-iteration.md` — spikes, tracer bullets and walking skeletons in existing systems, and the change-size ladder.
- `ai-sdlc/spec-driven-development.md` — the spec-driven pipeline that compiles tasks into cards.

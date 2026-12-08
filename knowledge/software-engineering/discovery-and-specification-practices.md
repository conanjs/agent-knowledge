---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Introducing BDD (Dan North, 2006)", "Cucumber BDD docs (living)", "Example Mapping introduction (Matt Wynne, 2015)", "The New User Story Backlog is a Map (Jeff Patton, 2008)", "Introducing Event Storming (Alberto Brandolini, 2013), his book page and his 2024 slides", "Agile Alliance glossary (living)", "sources read 2026-12-08"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [bdd, example-mapping, three-amigos, specification-by-example, atdd, story-mapping, event-storming, discovery, acceptance-criteria, multi-agent]
ranked-sources: true
---

# Discovery and specification practices: from workshop to scenarios

## Summary
**TL;DR:** Behaviour-driven development (BDD) runs three practices in order: discovery (agree on concrete examples in a conversation), formulation (write them down so people and tools can read them) and automation (turn each into a test that fails until the behaviour exists) ✅[^cuke]. Story mapping chooses which stories to discuss first, Event Storming finds the domain's events and open issues, and Example Mapping turns one story into rules, examples and questions in about 25 minutes ✅[^patton] ✅[^brando] ✅[^wynne]. In a team of a human product owner (PO) plus agents, the PO answers and decides, the architect agent asks and writes the map and the scenarios, and the test-author agent automates them; a script can check that every rule has an example, every example became a scenario and no question is still open.
**Use this when:** running discovery for a new story or feature with a PO and agents; deciding which practice produces which spec artifact (story, rule, example, scenario); designing the gate between "example map done" and "plan started"; explaining how BDD, acceptance test-driven development (ATDD) and Specification by Example (SbE) relate.
**Not this doc:** Gherkin syntax, EARS (Easy Approach to Requirements Syntax) wording and requirement IDs (identifiers) → `testable-requirements.md`; test-driven development (TDD) and test levels → `test-strategy.md`; story size, INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable), splitting and the walking skeleton as a slicing practice → `planning-and-slicing-practices.md`; ubiquitous language and glossaries → `domain-language-and-glossaries.md`; one-line definitions and origins of every practice → `delivery-practices-reference.md`.

## Problem
A spec written by one person from a one-line request misses what nobody asked about:
- **Examples arrive too late.** Without a discovery conversation, the first concrete case ("what if the shopper checks out at 18:30?") shows up in a failing test or a bug report. Cucumber treats discovery done by one person alone as not BDD, because discovery "needs to be done collaboratively" ✅[^myths].
- **Tests written after the code describe the code.** Automating checks after implementation is reasonable test automation, "but it's not BDD" ✅[^myths]; such tests confirm what was built, not what was wanted.
- **A flat backlog hides the whole.** Patton calls a backlog ordered only by build sequence "a bag of context-free mulch": it does not explain what the system does ✅[^patton].
- **The tool replaces the talk.** The Agile Alliance names the main ATDD risk as a tool that hinders the conversation between developers and product owners instead of helping it ✅[^atdd].

An agent makes all four easier to fall into: it can produce rules, examples and scenarios alone, fast, and without asking the person who knows the answers.

## Mental model
**Analogy:** building a house with its future owner. Event Storming walks through a day in the residents' lives along a long wall, sticking up what happens and where people disagree. Story mapping lays out the rooms in the order a resident moves through them, and draws a line under the smallest house you could live in (one room, a kitchen, a bathroom). Example Mapping is the meeting where each building rule ("counters are 90 cm high") is tried on real cases ("the owner is 1.95 m tall"), and anything the owner cannot answer goes on a red list. Formulation is the inspector's checklist; automation is the inspector's instruments, which fail every check until the house is built.

**Artifact:** what each practice's output becomes in a spec. The card colours are Wynne's ✅[^wynne]; the "becomes" column is this doc's mapping.

| Practice | Output in the room | Becomes in the spec | Written by (multi-agent build) |
|---|---|---|---|
| Event Storming | Orange domain events on a timeline; hot spots | Glossary candidates; open questions; later aggregates and bounded contexts in the plan | Architect agent, from the PO's and experts' answers |
| Story mapping | Activities and tasks left to right; release lines | User stories; the slice each story belongs to | Architect agent with the PO; the PO places the lines |
| Example Mapping, yellow card | The story under discussion | One user story | Architect agent |
| Example Mapping, blue card | A rule (acceptance criterion) | A requirement, worded per `testable-requirements.md` | Architect agent |
| Example Mapping, green card | A concrete example of one rule | One acceptance scenario | Architect agent writes; PO reviews |
| Example Mapping, red card | A question nobody in the room could answer | An open clarification that blocks planning | PO answers; architect writes the answer back |
| Automation | A test bound to each scenario | A failing (red) test | Test-author agent |

## How it works

### BDD: discovery, formulation, automation
- Dan North introduced BDD in "Introducing BDD" (2006), after noticing that people's misunderstandings of TDD "almost always came back to the word 'test'" ✅[^north]. He replaced test vocabulary with a behaviour vocabulary, and wrote JBehave to remove any reference to testing ✅[^north].
- With business analyst Chris Matts, North began describing a story's acceptance criteria as scenarios in the form Given (initial context) / When (event) / Then (outcomes) ✅[^north]. North's heading states the consequence: "Acceptance criteria should be executable", because a story's behaviour is its acceptance criteria ✅[^north].
- Cucumber's docs describe BDD as a way of working that "closes the gap between business people and technical people", built from three practices ✅[^cuke]:
  1. **Discovery** (what the system *could* do): structured conversations, called discovery workshops, around real examples from the user's side ✅[^cuke].
  2. **Formulation** (what it *should* do): the examples written as documentation that both humans and computers can read ✅[^cuke].
  3. **Automation** (what it *actually* does): each example connected to the system as a test, which fails first because the behaviour is not implemented yet ✅[^cuke].
- The process is iterative: a team goes back up a level when it needs more information ✅[^cuke]. The order is not optional: Cucumber quotes Liz Keogh, "having conversations is more important than capturing conversations is more important than automating conversations" ✅[^myths]. Using Cucumber does not by itself mean a team does BDD ✅[^myths].
- **Who does each step (Cucumber's guidance):** discovery needs at least the PO, a tester and a developer talking together; formulation is first done by the whole team while the style settles, later by a developer and a tester in a pair; the developer adds most automation steps; the PO actively reviews what is written ✅[^who].

**BDD, TDD and ATDD.** TDD is the developer's unit-level loop of one failing test at a time (see `test-strategy.md`). BDD grew out of TDD by changing its vocabulary and moving the examples up to a story's acceptance criteria ✅[^north]. The Agile Alliance defines ATDD as people with different perspectives (customer, development, testing) writing acceptance tests together, tests that act both as requirements and as checks, and calls it analogous to TDD at the acceptance level ✅[^atdd]. It lists BDD, SbE and story test-driven development as names that stress different approaches but reach similar outcomes ✅[^atdd]. This doc's summary: TDD drives a unit's design; ATDD and SbE drive a story's acceptance tests from collaboration; BDD names both the collaboration and the behaviour vocabulary.

### Three Amigos: who must be in the conversation
- The Agile Alliance defines the three amigos as the primary perspectives for examining an increment of work before, during and after development: business ("What problem are we trying to solve?"), development ("How might we build a solution?") and testing ("What about this, what could possibly happen?") ✅[^amigos]. It credits George Dinwiddie with first using the term this way in 2009 ✅[^amigos].
- It lists three pitfalls: limiting the talk to exactly three people, expanding it to the whole team, and turning it into a regularly scheduled meeting instead of a guide to who must be involved ✅[^amigos].
- Cucumber describes the three amigos meeting as turning user stories into scenarios: the PO speaks for scope, the tester raises edge cases, the developer covers implementation detail ✅[^who].
- A discovery workshop should take about 25–30 minutes per story with 3–6 people; longer usually means the story is too large or information is missing ✅[^disco]. Hold it as close to development as possible, so details are not lost ✅[^disco]. Example Mapping and Feature Mapping are among the techniques named ✅[^disco].

### Example Mapping: rules, examples, questions
Matt Wynne, project lead of Cucumber, introduced Example Mapping in December 2015 ✅[^wynne].
1. **Cards.** Yellow: the story, at the top. Blue: each known rule (acceptance criterion), under the story. Green: each example, under the rule it illustrates. Red: each question nobody can answer now, so the talk moves on ✅[^wynne].
2. **People and time.** The minimum is the three amigos, a developer, a tester and a product person; a well-understood, well-sized story takes about 25 minutes ✅[^wynne]. Examples get short "friends episode" names, such as "the one where the product is damaged" ✅[^wynne].
3. **Reading the map.** Many red cards: the team still has a lot to learn. Many blue cards: the story is big and may need slicing. A rule with many examples: the rule may be over-complex ✅[^wynne]. The map can also hold assumptions and new stories found or deferred out of scope ✅[^exmap].
4. **Deciding.** At the end of the timebox a thumb vote decides whether the story is ready for development, even if small questions remain ✅[^wynne].
5. **Afterwards.** Examples are not written as Gherkin during the session; in established teams the product person hands that writing to the other two amigos and gives feedback on their draft ✅[^wynne]. The examples are "a great basis for our acceptance tests" ✅[^exmap].

Each blue card becomes a requirement and each green card a scenario under it; `testable-requirements.md` shows how a rule and its examples are written and traced with IDs.

### Specification by Example and ATDD: the examples are the spec
- Gojko Adzic's *Specification by Example* (2011) presents case studies of over 50 projects; its book page places it alongside agile acceptance testing and BDD ✅[^gojko].
- Via the publisher's chapter page: the book defines SbE as "a set of process patterns that facilitate change in software products", and names seven key process patterns ✅[^sbe]: deriving scope from goals, specifying collaboratively, illustrating using examples, refining the specification, automating validation without changing specifications, validating frequently, and evolving a documentation system ✅[^sbe].
- This doc's reading of the names alone (the chapter bodies were not readable online): the automated examples are the specification itself, left unchanged by automation and validated on every run, so the scenarios in the spec and the tests stay one document.
- ATDD came earlier: Kent Beck mentioned it in his 2003 TDD book but dismissed it as impractical, and the popularity of the Fit and FitNesse tools in 2003–2004 made it accepted practice anyway ✅[^atdd]. The Agile Alliance's advice is to adapt the tool to the PO's needs, not the reverse ✅[^atdd].

### Story mapping: which stories, in which order
Jeff Patton described story maps in "The New User Story Backlog is a Map" (2008) ✅[^patton].
- **Backbone.** Big stories, the user activities, run across the top; the smaller user tasks hang beneath them ✅[^patton].
- **Two axes.** Left to right follows the order in which a user moves through the system ("time moving left to right"); top to bottom is priority, high meaning absolutely necessary ✅[^patton].
- **Walking skeleton row.** The top row of tasks under each activity forms the smallest system that works end to end; Patton uses Alistair Cockburn's name for it, the walking skeleton, and builds it first ✅[^patton].
- **Release slices.** Tape lines divide the map into horizontal swim lanes, one per release, and stories move into lanes by priority ✅[^patton].
- How to size and split the stories in a slice is the subject of `planning-and-slicing-practices.md`.

### Event Storming: events, then design
- Alberto Brandolini introduced Event Storming in 2013 as "a workshop format for quickly exploring complex business domains", able to model a complete business flow "in hours instead of weeks" ✅[^brando]. He warns the format has since evolved and has no single form ✅[^brando]; his site now calls it a "flexible workshop format" ✅[^esite].
- **The 2013 steps:** orange domain events (something meaningful happened in the domain) on a timeline; blue commands, the user actions that cause events; purple external triggers from other systems or time; then aggregates, the parts that receive commands and decide whether to carry them out ✅[^brando]. Hot spots mark conflict or ambiguity ✅[^brando].
- **Room and people:** 6–8 people mixing those who know the questions with those who know the answers, unlimited modelling space (a paper roll), many stickies and a facilitator ✅[^brando]. Bonus outputs include subdomains, bounded contexts, key acceptance tests and read models; Brandolini advises against chasing completeness ✅[^brando].
- **Three formats** (his book's chapters): Big Picture, Process Modeling (building blocks include hotspots, policies and read models) and Design-Level, with a chapter on modelling aggregates ✅[^esbook].
- **What each is for** (his 2024 slides): Big Picture is for discovery, where issues are visualised, not resolved, and disagreement is fine; Process Modelling is for "making sure we're doing the right thing"; Software Design goes from business need to implementation with aggregates, policies and read models ✅[^esslides]. Hot spots are "open issues in our flow"; aggregates are explored for behaviour, not data ✅[^esslides].
- For a spec: Big Picture events give glossary candidates (`domain-language-and-glossaries.md`) and hot spots give open questions; design-level aggregates and bounded contexts feed the plan (`software-design/ddd/aggregates.md`, `software-design/ddd/bounded-contexts.md`).

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis, not a sourced fact; each row rests on a sourced fact earlier in the doc.

| Practice | Owner (decides) | Applies it | Produces | Automated check | Left to review |
|---|---|---|---|---|---|
| Event Storming, Big Picture | Human PO, with domain experts | Architect agent asks and records; the PO and experts answer | Event timeline; hot spots; glossary candidates | Each hot spot is linked to an open question or a decision record; event names are past tense (word-list lint) | Is the timeline the real business flow? (PO) |
| Event Storming, design level | Architect agent | Architect agent; reviewer agent reads the result | Commands, aggregates, policies, read models in the plan | Every command names at least one event it causes | Are the aggregate boundaries right? (reviewer, PO for business rules) |
| Story mapping | Human PO (priority and slice lines) | Architect agent drafts backbone and stories with the PO | Story map; user stories tagged with their slice | Every activity has at least one story in slice 1 (walking skeleton spans the backbone) | Is slice 1 the smallest useful release? (PO) |
| Three Amigos discovery | Human PO (business view) | Architect agent takes the development view, test-author agent the testing view; the PO answers | Questions and answers in the spec's clarification log | No story enters planning without a recorded session | Did anyone raise the "what could possibly happen?" cases? (reviewer) |
| Example Mapping | Human PO decides readiness (the thumb vote) | Architect agent writes the cards; test-author agent proposes edge-case examples | Example map: story, rules, examples, questions | Every rule has ≥ 1 example; zero open questions before planning; warn on > 5 rules or > 4 examples per rule | Are these the right rules, and are any missing? (PO) |
| Formulation | Architect agent | Architect agent writes scenarios; the PO reviews them | Acceptance scenarios with rule and example IDs | Every example ID appears in exactly one scenario | Does each scenario read in business language and assert the example's outcome? (PO, reviewer) |
| Automation (ATDD, SbE) | Architect agent (test levels) | Test-author agent writes failing tests; implementer agent makes them pass | Failing tests bound to scenarios; living documentation | Red gate: the new tests fail before implementation; every scenario ID has a test | Does each test check its example, not something nearby? (reviewer) |

The two warning thresholds (5 rules, 4 examples per rule) are this doc's choice, standing in for Wynne's "many blue cards" and "many examples" signals.

## Worked example
One feature, a click-and-collect shop's slot booking, from a story-map slice to tests. Today is Tuesday 2026-12-08.

**1. Story map (PO and architect agent).** The backbone, left to right: *Find products → Fill basket → Choose collection → Pay → Collect order*. The PO draws the slice 1 line under one task per activity: search by name; add an item; pick a collection slot; pay by card; show an order code at the counter. The script confirms every activity has a slice 1 story. The architect writes the slice 1 story under *Choose collection*:

> US-3: As a shopper, I want to pick a one-hour collection slot so that I collect my order when I am free.

**2. Example Mapping (architect asks, PO answers, test-author adds edge cases).** First draft of the map:

| Card | Text |
|---|---|
| Yellow US-3 | Pick a one-hour collection slot |
| Blue R1 | Slots run on the hour from 09:00 to 20:00; the last slot is 19:00–20:00 |
| Blue R2 | The earliest slot starts at least 2 hours after checkout |
| Green E2 | The one where checkout is at 10:15 → first slot 13:00–14:00 |
| Green E3 | The one where checkout is at 11:00 → first slot 13:00–14:00 (exactly 2 hours counts) |
| Green E4 | The one where checkout is at 18:30 → no slot today; first slot Wed 2026-12-09 09:00–10:00 |
| Blue R3 | A slot holds at most 10 orders |
| Green E5 | The one where 9 orders are booked at 15:00 → the shopper can book it |
| Green E6 | The one where 10 orders are booked at 15:00 → shown "Full", not selectable |
| Blue R4 | Slots can be booked up to 7 days ahead |
| Red Q1 | Is day 7 included: can a shopper checking out on 2026-12-08 book Tue 2026-12-15? |
| Red Q2 | Are there slots on Sunday 2026-12-13, and on 2026-12-25? |
| Red Q3 | If the slot fills while the shopper is paying, what happens? |

E3 and E4 came from the test-author agent (a boundary and an end-of-day case). The script reports: *R1 has no example; R4 has no example; 3 open questions → planning blocked.*

**3. Closing the questions (PO answers in chat; architect writes back).**
- Q1 → "Day 7 is included." New E7: checkout on 2026-12-08 → slots on 2026-12-15 offered, 2026-12-16 not.
- Q2 → "Closed on Sundays; public holidays are a later story." New rule R5 (no slots on Sundays) with E8: Sun 2026-12-13 shows no slots. A new yellow card, US-9 *Holiday opening hours*, goes to slice 2, as a deferred story ✅[^exmap].
- Q3 → "Hold the slot for 10 minutes while paying." That adds a sixth rule with its own examples. Six blue cards trip the "story is big" warning ✅[^wynne], so the architect proposes moving it to its own story, US-10 *Hold a slot during payment*; the PO agrees and puts it in slice 1 after US-3.
- The missing R1 example → E1: on Wed 2026-12-09 the list shows 11 slots, 09:00–10:00 through 19:00–20:00.

Final map for US-3: 5 rules, 8 examples (E1–E8), 0 questions. The script passes, and the PO marks the story ready (the thumb vote, here one person's yes).

**4. Formulation (architect writes, PO reviews).** One scenario per example, tagged with its story, rule and example; one rule shown:

```gherkin
Rule: R2 The earliest slot starts at least 2 hours after checkout

  @US-3 @R2 @E3
  Scenario: Checkout exactly 2 hours before a slot
    Given the time is 2026-12-08 11:00
    When the shopper opens the slot list at checkout
    Then the first slot offered is 2026-12-08 13:00-14:00

  @US-3 @R2 @E4
  Scenario: Checkout too late for any slot today
    Given the time is 2026-12-08 18:30
    When the shopper opens the slot list at checkout
    Then the first slot offered is 2026-12-09 09:00-10:00
```

The script checks that E1–E8 each appear in exactly one scenario tag: 8 of 8.

**5. Automation (test-author, then implementer).** The test-author binds the 8 scenarios to steps with a controllable clock and commits them with no production code. The orchestrator's red gate runs the suite: the 8 new tests fail because no slot service exists, which is the expected first state ✅[^cuke]. The implementer then builds the slot rules until all 8 pass, without editing the test-author's files (the split and its gates are in `test-strategy.md`).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The architect agent fills in all three perspectives alone and never asks the PO | Rules and examples look complete but encode the agent's guesses | Discovery done by one party is not BDD ✅[^myths]; the questions must reach the person who decides |
| Scenarios written after the code | The tests describe what was built | Automating after implementation "is not BDD" ✅[^myths]; keep the red gate before implementation |
| Many red cards at the end of the timebox | The story is not ready; planning waits | Many questions mean much still to learn ✅[^wynne] |
| Many blue cards | The story is too big | Wynne reads it as a sign to slice ✅[^wynne]; see `planning-and-slicing-practices.md` |
| One rule with many examples | Scenarios multiply, and the rule may hide two rules | A rule with many examples may be over-complex ✅[^wynne] |
| A green card fits no blue card | An orphan example: a rule nobody named, or a duplicate | Every example sits under the rule it illustrates ✅[^wynne]; the script flags it so a rule is written or the example dropped |
| A question the PO cannot answer yet but does not block the story | The thumb vote may still pass; the question becomes a new story or an assumption on the map | Readiness is the group's decision even with minor questions open ✅[^wynne]; the map can hold assumptions and deferred stories ✅[^exmap] |
| An Event Storming board treated as the complete model | Effort goes into filling gaps instead of learning | Brandolini advises embracing incompleteness ✅[^brando] |
| Three Amigos becomes a weekly fixed meeting | Stories wait for the slot; attendance grows | The Agile Alliance lists scheduled meetings and a growing group as pitfalls ✅[^amigos] |
| The team chooses the BDD tool before the conversation | The tool's format drives what gets discussed | The tool hindering the conversation is the main ATDD risk ✅[^atdd] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Example Mapping per story | Short (about 25 minutes), shows readiness at a glance ✅[^wynne] | Needs the PO present for every story; no view of the whole flow |
| Event Storming Big Picture before stories | Shows the whole business flow and its disagreements ✅[^esslides] | A session of hours; most events will not become software this release |
| Story map instead of a flat backlog | Explains the system; slice 1 is end to end ✅[^patton] | Another artifact to keep current as stories change |
| PO writes the scenarios | The business words are the PO's own | Wynne's teams hand writing to the developer and tester and let the PO review ✅[^wynne]; with agents, the architect drafting and the PO reviewing is cheaper |
| Automate every example (SbE, ATDD) | The spec is checked on every run ✅[^sbe] | Beck dismissed ATDD as impractical in 2003 ✅[^atdd]; slow tests if all run through the user interface |
| Keep some examples as unautomated documentation | Faster; fewer brittle tests | The spec and the code can drift apart without anyone noticing |

## Takeaways
- Run the three BDD practices in order: discovery, then formulation, then automation; never automate a scenario after its code. [rule-candidate]
- Every Example Mapping question goes to the human PO; an agent's guess is recorded as an assumption, never as an answer. [rule-candidate]
- Gate planning on the example map: every rule has at least one example, every example is one scenario, zero open questions. [rule-candidate]
- Read the map's shape: many red cards means not ready, many blue cards means split the story, many examples on one rule means split the rule.
- Tag each scenario with its story, rule and example IDs so a script can trace map → scenario → test. [rule-candidate]
- Use a story map to choose slice 1 as a walking skeleton across every activity before mapping examples for any story in it.
- Use Event Storming hot spots as the first list of open questions, and its events as glossary candidates.

## Verification status
- Verified: 80 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [Introducing BDD](https://dannorth.net/blog/introducing-bdd/) — Dan North, 2006. Rank 1. Backs: How it works (BDD). [^north]
- [Behaviour-Driven Development](https://cucumber.io/docs/bdd/) — Cucumber, living. Rank 1. Backs: Summary, How it works (BDD), Worked example. [^cuke]
- [Who does what?](https://cucumber.io/docs/bdd/who-does-what) — Cucumber, living. Rank 1. Backs: How it works (BDD, Three Amigos). [^who]
- [Discovery workshop](https://cucumber.io/docs/bdd/discovery-workshop) — Cucumber, living. Rank 1. Backs: How it works (Three Amigos). [^disco]
- [Myths about BDD](https://cucumber.io/docs/bdd/myths) — Cucumber, living. Rank 1. Backs: Problem, How it works (BDD), Edge cases. [^myths]
- [Introducing Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) — Matt Wynne, 2015. Rank 1. Backs: Summary, Mental model, How it works (Example Mapping), Worked example, Edge cases, Trade-offs. [^wynne]
- [Example Mapping](https://cucumber.io/docs/bdd/example-mapping) — Cucumber, living. Rank 1. Backs: How it works (Example Mapping), Worked example, Edge cases. [^exmap]
- [Specification by Example](https://gojko.net/books/specification-by-example/) — Gojko Adzic, 2011. Rank 1. Backs: How it works (SbE). [^gojko]
- [Specification by Example, chapter 2: Key process patterns](https://livebook.manning.com/book/specification-by-example/chapter-2) — Gojko Adzic, Manning, 2011. Rank 1. Backs: How it works (SbE), Trade-offs. [^sbe]
- [The New User Story Backlog is a Map](https://jpattonassociates.com/the-new-backlog/) — Jeff Patton, 2008. Rank 1. Backs: Summary, Problem, How it works (story mapping), Trade-offs. [^patton]
- [Introducing Event Storming](https://ziobrando.blogspot.com/2013/11/introducing-event-storming.html) — Alberto Brandolini, 2013. Rank 1. Backs: Summary, How it works (Event Storming), Edge cases. [^brando]
- [EventStorming](https://www.eventstorming.com/) — Alberto Brandolini, living. Rank 1. Backs: How it works (Event Storming). [^esite]
- [Introducing EventStorming (book page and contents)](https://leanpub.com/introducing_eventstorming) — Alberto Brandolini, Leanpub, living. Rank 1. Backs: How it works (Event Storming). [^esbook]
- [1 million orange stickies later (Devoxx Poland 2024 slides)](https://speakerdeck.com/ziobrando/1-million-orange-stickies-later-devoxx-poland-2024) — Alberto Brandolini, 2024. Rank 1. Backs: How it works (Event Storming), Trade-offs. [^esslides]
- [Acceptance Test Driven Development (ATDD)](https://www.agilealliance.org/glossary/atdd/) — Agile Alliance, living. Rank 3. Backs: Problem, How it works (BDD, SbE), Edge cases, Trade-offs. [^atdd]
- [Three Amigos](https://www.agilealliance.org/glossary/three-amigos/) — Agile Alliance, living. Rank 3. Backs: How it works (Three Amigos), Edge cases. [^amigos]

## Related
- `software-engineering/delivery-practices-reference.md` — one-line definitions and origins of every delivery practice, by lifecycle stage.
- `software-engineering/planning-and-slicing-practices.md` — user stories, INVEST, story splitting, walking skeleton and Definition of Ready/Done as gates.
- `software-engineering/design-and-code-craft-practices.md` — XP (Extreme Programming) practices, refactoring and design principles when agents write the code.
- `software-engineering/testable-requirements.md` — Gherkin, EARS, requirement IDs and requirement → scenario → test tracing.
- `software-engineering/test-strategy.md` — TDD, test levels and the test-author / implementer split with red and green gates.
- `software-engineering/domain-language-and-glossaries.md` — turning Event Storming words into a glossary of one bounded context.
- `software-design/ddd/aggregates.md` — what a design-level Event Storming aggregate becomes in code.
- `software-design/ddd/bounded-contexts.md` — the boundaries Event Storming helps find.
- `ai-sdlc/sdd-discovery-before-specify.md` — the questions to ask before the first spec.
- `ai-sdlc/spec-driven-development.md` — the spec-driven pipeline these artifacts feed.

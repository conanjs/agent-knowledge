---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Ron Jeffries, What is Extreme Programming? (2011)", "Agile Alliance XP glossary (living)", "ESLint rules docs (living)", "lab: Node v24.22.1", "sources read 2026-12-08"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [xp, extreme-programming, simple-design, refactoring, two-hats, yagni, solid, hexagonal-architecture, design-by-contract, pair-programming, mob-programming, collective-code-ownership, small-releases, multi-agent]
ranked-sources: true
---

# Design and code craft practices: XP, simple design, refactoring and their agent forms

## Summary
**TL;DR:** Extreme Programming (XP) is a set of team practices that Kent Beck brought to the C3 (Chrysler Comprehensive Compensation) project, resting on five values ✅[^aaxp]. Its code-craft core is a simple but always adequate design, kept that way by continuous refactoring under tests, with pair programming, collective code ownership and small releases around it ✅[^jeffxp]. Refactoring is a step of its own: change structure only while every test is green, and never in the same change that adds behaviour ✅[^hats] ✅[^beckprs]. When agents write the code, the pair becomes a test-author / implementer / reviewer split, the refactor becomes its own commit with the test files unchanged, and Beck's four rules of simple design become reviewer checks; only their measurable parts (tests pass, test files untouched, import direction, a complexity ceiling) go to scripts.
**Use this when:** deciding how XP's design practices carry over to a build where agents write the code; splitting a card into feature and refactor commits; writing a reviewer checklist for simple design, YAGNI (You Aren't Gonna Need It) or SOLID (Single responsibility, Open-closed, Liskov substitution, Interface segregation, Dependency inversion); deciding what a linter can enforce and what stays judgement.
**Not this doc:** the TDD (test-driven development) loop, test levels and the red and green gates → `test-strategy.md`; each principle explained (SOLID, DRY = Don't Repeat Yourself, KISS = Keep It Simple, YAGNI) → `software-design/design-principles/`; ports and adapters mechanics → `software-design/architecture-styles/hexagonal-architecture.md`; preconditions, postconditions and invariants → `software-design/oop/design-by-contract.md`; review standard, linters and change size → `code-conventions-and-review.md`; trunk, CI (continuous integration) and releases → `delivery-release-and-configuration.md`; sizing cards → `planning-and-slicing-practices.md`; discovery → `discovery-and-specification-practices.md`; one-line definitions of every practice term → `delivery-practices-reference.md`.

## Problem
Without these practices, code that passes its tests still decays, and agents speed the decay up:
- **Nobody cleans up.** Beck's TDD loop makes the refactor step optional, and he names mixing refactoring into making a test pass a mistake: "Make it run, then make it right." ✅[^canon] An implementer that stops at green leaves every shortcut in place.
- **Mixed changes cannot be reviewed.** Beck put tidyings into his behaviour changes and got pull requests (PRs) reviewers found too long; his rule became one kind of change per PR ✅[^beckprs].
- **Speculative code.** Each feature built for a guessed future costs build effort, delays real work, adds complexity that slows everything else, and often needs repair when the guess turns out wrong ✅[^yagni].
- **Owners become bottlenecks.** Under strong code ownership a change that crosses modules waits for each owner, and developers copy code rather than wait ✅[^owner].
- **No second pair of eyes.** XP builds all production code in pairs ✅[^jeffxp]; a single agent run has no partner unless the process supplies one.

## Mental model
**Analogy:** a restaurant kitchen. A cook either cooks (adds function) or cleans the station (refactors), never both at the same moment, and cleans only when every dish so far has passed the taster (green tests). The station belongs to the whole brigade, not to one cook (collective ownership). Dishes leave the pass one at a time, not in a single banquet at the end (small releases). The taster at the pass is the reviewer.

**Artifact:** one card's commit log in a multi-agent build, and the hat each commit wears.

```
3f1a9c0  test(discount): S-7.1..S-7.4 failing        test-author   red    tests/ only
8b27d41  feat(discount): SAVE10 code                  implementer   green  src/ only
5d0e7b3  feat(discount): drop unspecified SAVE20      implementer   green  src/ only (behaviour change)
c40e5d2  refactor(discount): rule table, named values implementer   green  src/ only, tests/ unchanged
```

| Hat | May add or change tests? | May change behaviour? | Gate on the commit |
|---|---|---|---|
| Test-author (red) | Yes: adds failing tests | No production code | Suite fails, only on the new tests |
| Adding function (green) | No, in the split flow: the test-author's files are frozen | Yes | Suite passes |
| Refactoring | No | No | Suite passes before and after; test files unchanged |

## How it works

### 1. XP: five values, twelve practices
- XP was first used on the C3 payroll program in the mid-1990s, after Kent Beck joined it and Ron Jeffries was added ✅[^aaxp]. Its values are communication, simplicity, feedback, courage and respect ✅[^aaxp].
- The originally published twelve practices: Planning Game, Small Releases, Metaphor, Simple Design, Testing, Refactoring, Pair Programming, Collective Ownership, Continuous Integration, 40-hour week, On-site Customer, Coding Standard ✅[^aaxp]. The second edition regroups them (for example Sit Together, Weekly Cycle, Ten-Minute Build, Test-First Programming, Incremental Design) and folds refactoring into Incremental Design ✅[^aaxp]; collective ownership becomes "Shared Code" ✅[^owner].
- Jeffries' description of the practices ✅[^jeffxp]:
  - **Simple design:** "XP teams build software to a simple but always adequate design", kept that way by testing and design improvement.
  - **Design improvement:** refactoring, continuous, removing duplication and improving cohesion and coupling.
  - **Pair programming:** all production software is built by two programmers at one machine.
  - **Collective code ownership:** any pair can improve any code at any time, with tests and pairing as the safety net.
  - **Small releases:** running, tested software every iteration, and releases to end users from daily to quarterly depending on the product.
- The practices reinforce each other, so they work best together, though teams adopt some alone ✅[^aaxp]. This doc covers the design and code-craft group; planning practices are in `planning-and-slicing-practices.md`, TDD in `test-strategy.md`, CI in `delivery-release-and-configuration.md`.

### 2. Simple design: Beck's four rules
- Beck devised the rules in the late 1990s while developing XP ✅[^rules]. In priority order, a design is simple when it ✅[^rules]:
  1. runs all the tests;
  2. has no duplicated logic (including hidden duplication such as parallel class hierarchies);
  3. states every intention important to the programmer;
  4. has the fewest possible classes and methods.
- Passing the tests comes first; the order of rules 2 and 3 is debated. Fowler treats it as unimportant because the two feed each other, and Beck lets empathy for the reader win in the rare real conflict ✅[^rules].
- Rule 2 is DRY in Beck's words "Once and only Once" ✅[^rules]; what counts as the same knowledge is in `software-design/design-principles/dry.md`.
- Rule 4 is the brake: it removes elements the first three do not need. YAGNI is another name for the practice of simple design ✅[^yagni].

### 3. Refactoring: the second hat
- **Definition.** Refactoring restructures existing code "without changing its external behavior", as a series of small behaviour-preserving transformations ✅[^refcom].
- **Two hats.** Fowler's metaphor goes back to the earliest days of refactoring: adding function and refactoring are different activities, and "You can only wear one hat at a time." ✅[^hats] "You only refactor with green tests, and any test failing indicates a mistake." ✅[^hats] Adding function is any other change: it adds tests and may break existing ones ✅[^hats]. A programmer may swap hats every few minutes ✅[^hats]. Beck uses the same name for the mistake of refactoring while making a test pass ✅[^canon].
- **Separate changes.** Beck: "Constrain PRs to _only_ contain one kind of change or the other. Never both." ✅[^beckprs] The review standard in `code-conventions-and-review.md` §5 asks for the same separation.
- **When to refactor** (Fowler's workflows ✅[^hats]):
  - *TDD refactoring:* the refactor step of red-green-refactor.
  - *Litter-pickup:* the camp-site rule, leave the code better than you found it.
  - *Preparatory:* restructure the existing code first when it makes the coming feature easy.
  - *Planned:* a scheduled refactoring task. If most refactoring happens only in planned work, Fowler calls that a bad smell.
- **What a green suite does not prove.** Without tool-supported refactorings, refactoring.com relies on small steps and frequent testing to detect mistakes ✅[^refcom], and a test detects only what it exercises. The Worked example shows a "refactoring" that keeps every test green and still changes behaviour.

### 4. YAGNI and SOLID as working habits
- **YAGNI.** Jeffries' rule: "Always implement things when you **actually** need them, never when you just **foresee** that you need them." ✅[^jeffyagni] Fowler reports that Beck coined the phrase on C3, answering a list of features the system would "soon" need ✅[^yagni].
  - Fowler's four costs of a presumptive feature: cost of build, cost of delay, cost of carry, cost of repair ✅[^yagni].
  - Limits: YAGNI "does not apply to effort to make the software easier to modify", and "Yagni is only a viable strategy if the code is easy to change", which is what refactoring, self-testing code and continuous delivery provide ✅[^yagni].
  - How YAGNI and Open-closed interact for new code → `software-design/design-principles/kiss-and-yagni.md`.
- **SOLID.** Robert C. Martin traces his object-oriented design principles to a comp.object article of March 1995 ✅[^ood]. Five are class-design principles: Single Responsibility (one reason to change), Open Closed (extend behaviour without modifying it), Liskov Substitution (derived classes substitutable for base classes), Interface Segregation (fine-grained, client-specific interfaces), Dependency Inversion (depend on abstractions) ✅[^ood]. Six more are about packages ✅[^ood]. Martin presents them all as dependency management, not modelling ✅[^ood]. Each class principle has its own doc in `software-design/design-principles/`; the criticisms are in Edge cases.
- **As a practice** SOLID is a set of review questions applied when a change hurts, not a template applied up front; Martin's own defence is that simplicity needs principles, not the instruction "just be simple" ✅[^solidrel].

### 5. Hexagonal architecture and Design by Contract: when to reach for them
- **Hexagonal architecture.** Alistair Cockburn's 2005 intent: let an application be "driven by users, programs, automated test or batch scripts", and be developed and tested in isolation from its run-time devices and databases ✅[^hex]. Reach for it when business logic leaks into the user interface, when the system must run tests without a UI (user interface) or database, or when one port must serve several technologies (an SQL (Structured Query Language) database, a flat file, an in-memory fake) ✅[^hex]. Mechanics and costs: `software-design/architecture-styles/hexagonal-architecture.md`.
- **Design by Contract (DbC).** Eiffel's DbC puts the specification into the software, "which makes it checkable at runtime"; a failed precondition or postcondition raises a violation exception ✅[^eiffel]. Reach for it on domain objects with rules that must always hold, where a requirement can be stated as what a caller must give and what a routine promises. Mechanics, and the line between a business denial and a contract violation: `software-design/oop/design-by-contract.md`.

### 6. Pairing, mobbing, collective ownership, small releases
- **Pair programming styles** (Böckeler and Siessegger ✅[^pair]):
  - *Driver and navigator:* one types, the other reviews and keeps the larger picture; they swap often.
  - *Ping-pong:* one writes a failing test, the other makes it pass; it embraces TDD.
  - *Strong-style:* the experienced person navigates and the novice drives, for knowledge transfer.
- They list knowledge sharing, reflection, focus, review while coding and collective ownership as benefits; exhaustion, intensity and power imbalance as costs; and suggest pairing as a "sensible default", with PRs for the exceptional cases ✅[^pair].
- **Evidence.** A 2009 meta-analysis found a small positive effect of pairing on quality, a medium positive effect on duration and a medium negative effect on effort, with task complexity as the main moderator ✅[^meta].
- **Mob programming.** Woody Zuill's definition: "the whole team works on the same thing, at the same time, in the same space, and on the same computer." ✅[^mob] His team rotated the driver every 15 minutes, starting at 4 to 5 ✅[^mob].
- **Collective code ownership.** Fowler distinguishes strong ownership (only the owner changes a module), weak ownership (anyone may change it, the owner watches) and collective ownership (the team owns all code); he dislikes strong ownership most ✅[^owner].
- **Small releases.** Running, tested software every iteration ✅[^jeffxp]; how a trunk stays releasable → `delivery-release-and-configuration.md`.

### 7. What each practice becomes when agents write the code
This mapping is this doc's design; each line rests on the sourced fact named in it.

| Practice (human team) | Agent form | Rests on |
|---|---|---|
| Ping-pong pairing | Test-author writes the failing test, implementer makes it pass, and neither edits the other's files | Ping-pong's test/code alternation ✅[^pair]; the split flow in `test-strategy.md` |
| Navigator reviewing as code is typed | Reviewer agent reads each commit against the spec and the four rules; review comes after, so cards stay small | Pairing as review while coding ✅[^pair] |
| Refactor step | A `refactor:` commit on the same card (litter-pickup) or a refactor card ahead of the feature card (preparatory); gate: test files unchanged, suite green before and after | Two hats ✅[^hats]; one kind of change per PR ✅[^beckprs] |
| Four rules of simple design | Reviewer checklist; rule 1 is the CI exit code, the rest are judgement with scripted hints | The rules ✅[^rules] |
| YAGNI | Every new public element traces to a requirement or scenario ID; anything else goes back | Jeffries' rule ✅[^jeffyagni] |
| SOLID | Dependency direction in an import lint; the other four as reviewer questions | Dependency management focus ✅[^ood] |
| Hexagonal architecture | Test-author drives the application through its ports; a lint forbids the domain importing adapters | Driven by automated tests ✅[^hex] |
| Design by Contract | Architect states pre- and postconditions with the requirement; implementer asserts them; test-author tests the violations | Specification checkable at run time ✅[^eiffel] |
| Collective ownership | Any agent may change any file a card's scope allows; no per-module owner gates a change | Collective ownership ✅[^owner] |
| Mob programming | No direct agent form; the closest is the human owner and the architect agent working one question together in discovery | Whole team on one thing ✅[^mob] |
| Small releases | Every accepted card merges to a releasable trunk | Running, tested software every iteration ✅[^jeffxp] |

**Script or judgement, rule by rule:**
- *Runs all the tests:* script. The suite's exit code.
- *No duplication:* partly. A copy-paste detector finds repeated text; whether two pieces encode the same knowledge is judgement (`dry.md`).
- *Reveals intention:* judgement. No tool reads intent from names.
- *Fewest elements:* partly. ESLint's `complexity` rule caps cyclomatic complexity, the number of independent paths through code, default 20 ✅[^eslintcx]; it does not say an element is unneeded.
- *Refactor commit changes no tests:* script. `git diff --name-only <before> <after> -- tests/` must print nothing.
- *Domain does not import adapters:* script. ESLint's `no-restricted-imports` blocks import patterns, with a custom message per pattern ✅[^eslintimp].

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis; each row rests on a sourced fact earlier in the doc.

| Practice | Owner (decides) | Applies it | Produces | Automated check | Left to review |
|---|---|---|---|---|---|
| Pairing as test-author / implementer split | Architect (scenarios) | Test-author, then implementer | Test commit; code commit | Red gate, green gate; implementer's diff leaves the test-author's files unchanged | Misreadings a live pair would have talked through |
| Simple design (four rules) | Human product owner with architect, as a constitution rule | Implementer; reviewer checks | Constitution rule; review comments | Suite passes; complexity ceiling; copy-paste detector | Same knowledge in two shapes; intention; unneeded elements |
| Refactoring as its own step | Architect (refactor card) or implementer (litter-pickup commit) | Implementer, refactoring hat | `refactor:` commit or refactor card | Test files unchanged; suite green before and after | Behaviour change on paths the tests do not cover |
| YAGNI | Human product owner (what is needed) | Implementer; reviewer | Requirement and scenario IDs in the spec | New exported symbols reached by a scenario's test | Speculative parameters, options and branches |
| SOLID | Architect | Implementer; reviewer | Constitution rule or ADR (architecture decision record) for dependency direction | Import lint for dependency direction | Responsibilities, substitutability, interface size |
| Hexagonal architecture | Architect | Implementer; test-author drives ports | Ports listed in the plan; ADR | `no-restricted-imports` patterns per layer | Whether a port sits at the right level |
| Design by Contract | Architect (conditions from requirements) | Implementer (assertions); test-author (violation tests) | Requirement → precondition and postcondition | Assertion failures in the suite | Business denial or contract violation |
| Collective ownership | Architect (card scope) | Any agent the card names | Card file scope | Diff stays inside the card's scope | Conventions kept across modules |
| Small releases | Human product owner | Orchestrator merges each accepted card | Release from trunk | CI gate on trunk | What is worth releasing to users |

## Worked example
Card C-7 "discount code SAVE10" through the agents, red → green → refactor. Commit IDs and test counts are illustrative; the behaviour comparison in step 6 was run (Node v24.22.1, 2026-12-08).

1. **Architect, spec:** requirement R-7: code SAVE10 takes 10 % off carts of at least 50.00 EUR until 2026-12-31 23:59:59 UTC. Scenarios: S-7.1 cart 60.00 → total 54.00; S-7.2 cart 40.00 → `BELOW_MINIMUM`; S-7.3 cart 60.00 on 2027-01-01 → `CODE_EXPIRED`; S-7.4 code `BOGUS` → `UNKNOWN_CODE`. Precondition (DbC): `totalCents` is a non-negative integer.
2. **Test-author, `3f1a9c0`:** four tests named after S-7.1 to S-7.4 in `tests/discount.test.ts`, for example:
   ```ts
   test("S-7.1 SAVE10 takes 10% off a 60.00 cart", () => {
     expect(applyDiscount({ totalCents: 6000 }, "SAVE10", DEC_8)).toEqual({ ok: true, totalCents: 5400 });
   });
   ```
   Red gate: 4 fail, 212 older tests pass.
3. **Implementer, `8b27d41`:** makes them pass, and adds a SAVE20 branch "while it was there".
   ```ts
   export function applyDiscount(cart: Cart, code: string, now: Date): DiscountResult {
     if (code === "SAVE10") {
       if (now > new Date("2026-12-31T23:59:59Z")) return { ok: false, error: "CODE_EXPIRED" };
       if (cart.totalCents < 5000) return { ok: false, error: "BELOW_MINIMUM" };
       return { ok: true, totalCents: Math.round(cart.totalCents * 0.9) };
     }
     if (code === "SAVE20") { /* same three checks with 0.8 */ }
     return { ok: false, error: "UNKNOWN_CODE" };
   }
   ```
   Green gate: 216 pass; `tests/` unchanged since `3f1a9c0`.
4. **Reviewer, four rules plus YAGNI:** rule 1 passes. SAVE20 traces to no requirement (YAGNI) and duplicates SAVE10's checks (rule 2). `5000` and `0.9` hide the rule's intent (rule 3). Card returned with two items: drop SAVE20; then refactor.
5. **Implementer, `5d0e7b3` (adding-function hat):** deleting SAVE20 changes behaviour (SAVE20 now answers `UNKNOWN_CODE`), so it is not a refactoring and goes in its own `feat` commit. Tests stay green because no test covered SAVE20, which is itself the YAGNI signal.
6. **Implementer, `c40e5d2` (refactoring hat):**
   ```ts
   const DISCOUNTS = new Map<string, DiscountRule>([
     ["SAVE10", { percentOff: 10, minimumCents: 50_00, expiresAt: new Date("2026-12-31T23:59:59Z") }],
   ]);
   export function applyDiscount(cart: Cart, code: string, now: Date): DiscountResult {
     const rule = DISCOUNTS.get(code);
     if (!rule) return reject("UNKNOWN_CODE");
     if (now > rule.expiresAt) return reject("CODE_EXPIRED");
     if (cart.totalCents < rule.minimumCents) return reject("BELOW_MINIMUM");
     return { ok: true, totalCents: percentOff(cart.totalCents, rule.percentOff) };
   }
   ```
   - Gate: `git diff --name-only 5d0e7b3 c40e5d2 -- tests/` prints nothing; 216 pass before and after.
   - Cyclomatic complexity, counted by hand (1 + one per `if`), is 4 before and 4 after: the metric did not move although rule 3 improved, which is why intent stays a review question.
   - **Lab, run:** a Node script called both versions for every cart total from 0 to 1,000,000 cents with SAVE10, plus the four scenarios: 0 differing results. The same script with a plain object (`DISCOUNTS[code]`) instead of the `Map` returned `{ ok: true, totalCents: NaN }` for the codes `toString`, `constructor` and `__proto__`, inherited object properties, while all four scenario tests stayed green.
7. **Reviewer:** approves; the orchestrator merges the four commits to trunk as one small release.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A `refactor:` commit edits a test | It is not a refactoring; split it, or reclassify as adding function | Refactoring happens only with green tests, and a failing test means a mistake ✅[^hats] |
| A refactoring passes every test but changes behaviour | Shipped as "safe"; the lab's plain-object lookup did this for `toString` | Refactoring relies on frequent testing to detect mistakes ✅[^refcom], and tests catch only what they exercise; run the old and new code side by side on generated inputs, or add the missing test first |
| Removing speculative code | Behaviour change, so the adding-function hat, its own commit | Refactoring keeps external behaviour ✅[^refcom] |
| Rules 2 and 3 conflict | Pick clarity in the rare real conflict | Fowler sees the order as unimportant; Beck favours the reader ✅[^rules] |
| YAGNI applied to hard-to-change code | Deferral becomes expensive rework | YAGNI is viable only when code is easy to change ✅[^yagni] |
| YAGNI used to refuse a refactoring | Misapplied | YAGNI does not cover effort that makes software easier to modify ✅[^yagni] |
| SOLID critique, Rank 1 record: Open-closed matters less with small services, Liskov substitution is outdated, "just write simple code" | Martin answers that services still tangle, Liskov substitution is about subtyping not inheritance, and simplicity needs principles ✅[^solidrel] | The originator's Rank 1 account governs this doc's body; the critiques stay here |
| SOLID critique, Rank 6: Single Responsibility is "an arbitrary constraint that is often a premature segregation with negative consequences" ✅[^cupid] | North proposes CUPID instead (Composable, Unix philosophy, Predictable, Idiomatic, Domain-based) ✅[^cupid] | Holds where content and format change together, so a split adds seams with no benefit; Martin's actor reading (`single-responsibility.md`) governs elsewhere |
| Pairing on simple tasks | Faster, but lower quality | "The reduced completion time for the simpler tasks comes at a price of noticeably lower quality." ✅[^meta] |
| Pairing all day | Fatigue | Böckeler and Siessegger advise breaks and about six hours of pairing at most ✅[^pair] |
| Citing mob programming's productivity gain | Zuill reports about ten times more projects delivered in a year, and does not claim it is repeatable ✅[^mob] | One team's experience report, other factors possible |
| Refactoring only on scheduled cards | Code decays between them | Fowler calls refactoring mostly in planned work a bad smell ✅[^hats] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Pair programming | Small quality and medium duration gains ✅[^meta]; review while coding ✅[^pair] | Medium extra effort ✅[^meta]; tiring ✅[^pair] |
| Pull-request review instead of pairing | Asynchronous, cheaper per hour | Böckeler and Siessegger find reviews no adequate substitute: superficial, and they break flow ✅[^pair] |
| Agent split (test-author, implementer, reviewer) | Tests come from the spec; every commit has one hat and one gate | Hand-offs per card; no live conversation, so misreadings surface only at review |
| Refactor as a commit in the feature card | Continuous cleanup (litter-pickup) ✅[^hats] | Reviewer must check the commit boundary |
| Refactor as its own card | Scheduled and visible; fits preparatory refactoring ✅[^hats] | Becomes "planned refactoring" if it is the only kind ✅[^hats] |
| SOLID as review questions | Shared vocabulary for dependency problems ✅[^ood] | Applied up front, risks premature segregation ✅[^cupid] |
| Hexagonal ports from day one | Tests without UI or database ✅[^hex] | More interfaces and mapping code (`hexagonal-architecture.md`) |
| Collective ownership | No owner waits; renames are cheap ✅[^owner] | Fowler finds weak and collective ownership about equal; the choice depends on team dynamics ✅[^owner] |

## Takeaways
- Wear one hat per commit: a `refactor:` commit changes no test file and leaves the suite green before and after. [rule-candidate]
- Deleting speculative code is a behaviour change, not a refactoring; commit it as such. [rule-candidate]
- A reviewer checks Beck's four rules in order; CI settles rule 1, scripts only hint at rules 2 and 4, rule 3 is judgement.
- Every new public element traces to a requirement or scenario ID, or it goes back as YAGNI. [rule-candidate]
- Enforce dependency direction (hexagonal, Dependency Inversion) with an import lint, not with review. [rule-candidate]
- When tests are thin, check a refactoring by comparing old and new code on generated inputs; green tests prove only what they cover.
- Put refactoring mostly inside cards (litter-pickup, preparatory); a backlog of refactor-only cards is a warning sign.

## Verification status
- Verified: 89 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [What is Extreme Programming?](https://ronjeffries.com/xprog/what-is-extreme-programming/) — Ron Jeffries, 2011. Rank 1. Backs: Summary, Problem, How it works §1, §6, §7. [^jeffxp]
- [You're NOT gonna need it!](https://ronjeffries.com/xprog/articles/practices/pracnotneed/) — Ron Jeffries, 1998. Rank 1. Backs: How it works §4, §7. [^jeffyagni]
- [Canon TDD](https://newsletter.kentbeck.com/p/canon-tdd) — Kent Beck, 2023. Rank 1. Backs: Problem, How it works §3. [^canon]
- [Structure and behavior PRs](https://newsletter.kentbeck.com/p/structure-and-behavior-prs) — Kent Beck, 2021. Rank 1. Backs: Summary, Problem, How it works §3, §7. [^beckprs]
- [Workflows of Refactoring](https://martinfowler.com/articles/workflowsOfRefactoring/fallback.html) — Martin Fowler, 2014. Rank 1. Backs: Summary, How it works §3, §7, Edge cases, Trade-offs. [^hats]
- [The Principles of OOD](http://butunclebob.com/ArticleS.UncleBob.PrinciplesOfOod) — Robert C. Martin, undated. Rank 1. Backs: How it works §4, §7, Trade-offs. [^ood]
- [Solid Relevance](https://blog.cleancoder.com/uncle-bob/2020/10/18/Solid-Relevance.html) — Robert C. Martin, 2020. Rank 1. Backs: How it works §4, Edge cases, Trade-offs. [^solidrel]
- [Hexagonal architecture](https://alistair.cockburn.us/hexagonal-architecture/) — Alistair Cockburn, 2005. Rank 1. Backs: How it works §5, §7, Trade-offs. [^hex]
- [Design by Contract and Assertions](https://www.eiffel.org/doc/solutions/Design_by_Contract_and_Assertions) — Eiffel Software, living. Rank 1. Backs: How it works §5, §7. [^eiffel]
- [Mob Programming: A Whole Team Approach](https://www.agilealliance.org/resources/experience-reports/mob-programming-agile2014/) — Woody Zuill, 2014. Rank 1. Backs: How it works §6, §7, Edge cases. [^mob]
- [ESLint rule: complexity](https://eslint.org/docs/latest/rules/complexity) — ESLint, living. Rank 1. Backs: How it works §7. [^eslintcx]
- [ESLint rule: no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint, living. Rank 1. Backs: How it works §7. [^eslintimp]
- [The effectiveness of pair programming: A meta-analysis](https://doi.org/10.1016/j.infsof.2009.02.001) — Hannay, Dybå, Arisholm, Sjøberg, Information and Software Technology, 2009. Rank 2. Backs: How it works §6, Edge cases, Trade-offs. [^meta]
- [Refactoring](https://refactoring.com/) — Martin Fowler, living. Rank 3. Backs: How it works §3, Edge cases. [^refcom]
- [Extreme Programming (XP)](https://www.agilealliance.org/glossary/xp/) — Agile Alliance glossary, living. Rank 3. Backs: Summary, How it works §1. [^aaxp]
- [BeckDesignRules](https://martinfowler.com/bliki/BeckDesignRules.html) — Martin Fowler, 2015. Rank 4. Backs: How it works §2, §7, Edge cases. [^rules]
- [Yagni](https://martinfowler.com/bliki/Yagni.html) — Martin Fowler, 2015. Rank 4. Backs: Problem, How it works §2, §4, Edge cases. [^yagni]
- [CodeOwnership](https://martinfowler.com/bliki/CodeOwnership.html) — Martin Fowler, 2006. Rank 4. Backs: Problem, How it works §1, §6, §7, Trade-offs. [^owner]
- [On Pair Programming](https://martinfowler.com/articles/on-pair-programming.html) — Birgitta Böckeler and Nina Siessegger on martinfowler.com, 2020. Rank 4. Backs: How it works §6, §7, Edge cases, Trade-offs. [^pair]
- [CUPID — for joyful coding](https://dannorth.net/blog/cupid-for-joyful-coding/) — Dan North, 2022. Rank 6. Backs: Edge cases, Trade-offs (criticism of SOLID). [^cupid]

## Related
- `software-engineering/test-strategy.md` — TDD red-green-refactor, the test-author / implementer split, red and green gates, mutation testing.
- `software-engineering/code-conventions-and-review.md` — the reviewer's approval standard, linters and formatters, refactorings in their own change.
- `software-engineering/delivery-release-and-configuration.md` — trunk-based development, the CI gate and releases from trunk.
- `software-engineering/planning-and-slicing-practices.md` — sizing cards so one agent run finishes one slice.
- `software-engineering/discovery-and-specification-practices.md` — where scenarios and examples come from before the test-author starts.
- `software-engineering/delivery-practices-reference.md` — one-line catalog of every practice term and its origin.
- `software-engineering/project-foundation-documents.md` — constitution and ADRs, where design rules are recorded.
- `software-design/design-principles/kiss-and-yagni.md` — KISS and YAGNI, and why YAGNI wins over Open-closed until a second variant.
- `software-design/design-principles/single-responsibility.md` — Single Responsibility as one actor to satisfy (the other SOLID principles have sibling docs).
- `software-design/design-principles/dry.md` — DRY as one authority per piece of knowledge.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters mechanics.
- `software-design/oop/design-by-contract.md` — preconditions, postconditions, invariants; denials versus violations.
- `testing/characterization-tests.md` — pinning behaviour before refactoring code with no tests.

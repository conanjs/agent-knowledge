---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Spec Kit templates and spec-driven.md on main (read 2026-12-07)", "Pact docs (living)", "StrykerJS configuration docs (living)", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [test-strategy, tdd, test-pyramid, testing-trophy, acceptance-tests, contract-testing, pact, coverage, mutation-testing, spec-kit, multi-agent]
ranked-sources: true
---

# Test strategy: levels, test-first and who writes which test

## Summary
**TL;DR:** Test-first means a failing test exists before the code that makes it pass ✅[^beck]. Put each test at the cheapest level that can catch the fault, keep end-to-end tests few, check service boundaries with contract tests, and judge the tests themselves by mutation score rather than by coverage alone ✅[^vocke] ✅[^contract] ✅[^stryker]. In a build split between agents, the test-author turns each acceptance scenario into a failing test and the implementer makes it pass without editing it.
**Use this when:** deciding what to test at which level, splitting test-writing and implementation between two agents or people, deciding where a project records its testing rules, or choosing CI gates for test quality.
**Not this doc:** writing requirements and acceptance scenarios that a test can check → `testable-requirements.md`; adding tests to code that has none → `testing/characterization-tests.md`; CI and release gates in general → `delivery-release-and-configuration.md`.

## Problem
A team without a recorded test strategy gets tests at the wrong level and tests that prove little:
- **Tests that confirm the code instead of the requirement.** Beck lists copying computed values into a test's expected values, and deleting assertions so a test "pretends to pass", as TDD mistakes ✅[^beck]. An implementer that writes its own tests after the code is exposed to both.
- **A top-heavy suite.** UI-driven end-to-end tests are "brittle, expensive to write, and time consuming to run" ✅[^pyramid], so a suite built mostly from them is slow and distrusted.
- **A gamed number.** Coverage made into a target gets reached with weak tests ✅[^coverage].
- **No tests at all.** Spec Kit's tasks template treats tests as optional, included only when the feature specification asks for them ✅[^sktasks]. If no project document asks, the task list has no test tasks.

## Mental model
**Analogy:** a driving examination. The examiner (test-author) plans the route from the licence rules (the spec) before the lesson. The learner (implementer) practises until the route is driven cleanly, and is not allowed to redraw it. Most of the practice happens in a car park (unit tests: cheap, many), some on quiet streets (integration), and only one drive goes through the city centre (end to end: slow, few).

**Artifact:** the level map a plan can carry. The `contract`, `integration` and `unit` folders are those of Spec Kit's plan template ✅[^skplan]; the author column is this doc's split-flow design (see "Test-first split between two agents" below).

| Level | What a pass proves | Cost per test | Written by (split flow) | Folder |
|---|---|---|---|---|
| Static (types, lint) | The code is well-formed | Lowest | Nobody: tool config | lint and type config |
| Unit | One unit's logic is right | Low | Implementer, inside its own TDD loop | `tests/unit/` |
| Contract | Both sides of one service boundary agree on requests and responses | Low to medium | Test-author (consumer side) | `tests/contract/` |
| Integration / service | Units work together with real infrastructure | Medium | Test-author, one per acceptance scenario | `tests/integration/` |
| End to end / UI | The whole system works through its interface | High | Test-author, a few critical journeys only | `tests/e2e/` |

## How it works

### TDD: one behaviour at a time
- Kent Beck developed test-driven development (TDD) in the late 1990s as part of Extreme Programming ✅[^fowlertdd].
- Beck's own statement of the workflow ("Canon TDD", 2023) ✅[^beck]:
  1. Write a test list: the behaviours the change must cover.
  2. Turn exactly one item into a concrete, runnable, automated test.
  3. Change the code until that test and all earlier tests pass, adding new items to the list as they appear.
  4. Optionally refactor the design.
  5. Repeat from step 2 until the list is empty.
- Red-green-refactor is the same loop in three words: a failing test (red), code that makes it pass (green), then restructuring ✅[^fowlertdd].
- Writing the test first yields self-testing code, and it "forces us to think about the interface to the code first" ✅[^fowlertdd].
- Fowler names skipping the refactor step as the most common way to get TDD wrong ✅[^fowlertdd].
- Beck's mistake list also includes tests without assertions written for coverage, mixing refactoring into making a test pass, and converting the whole test list into concrete tests before making any pass ✅[^beck].

### Test levels: pyramid and trophy
- **Pyramid.** Mike Cohn's test automation pyramid has unit tests at the base, service tests in the middle and UI tests at the top. He calls the service layer the forgotten one and wants as little UI testing as possible ✅[^cohn]. Fowler traces it to Cohn's book *Succeeding with Agile* (2009) ✅[^pyramid].
- **Vocke's rules.** Write tests with different granularity, and the higher the level, the fewer tests ✅[^vocke]. "Push your tests as far down the test pyramid as you can." ✅[^vocke] When a higher-level test finds an error that no lower-level test catches, write the lower-level test ✅[^vocke].
- **Trophy.** Kent C. Dodds' testing trophy has four layers: static, unit, integration and end to end, with integration the widest ✅[^trophy]. Its guiding principle: "The more your tests resemble the way your software is used, the more confidence they can give you." ✅[^trophy]
- **What both agree on:** many cheap tests, few end-to-end tests, and a reason for every test's level. They differ on where the bulk sits (unit for the pyramid, integration for the trophy); see Trade-offs.

### Acceptance tests: the spec's scenarios, executed
- Cucumber describes behaviour-driven development (BDD) as three practices: discovery (agree on concrete examples), formulation (write them in a form people and computers can both read) and automation ✅[^cucumber].
- In the automation step the example becomes a test that fails first, because the behaviour is not implemented yet; the code is then written to make it pass ✅[^cucumber].
- "Acceptance test" names a purpose, not a level: acceptance tests check the software from the user's side, come in different granularities, and are orthogonal to the pyramid ✅[^vocke].
- How to word a scenario so a test can check it (Given/When/Then, EARS) is in `testable-requirements.md`.

### Contract tests: one boundary, both sides
- Fowler's contract test checks that the calls made against a test double return the same results as calls to the real service ✅[^contract]. Against a service another team runs, a failure should not necessarily break the build; it should trigger a task to get things consistent again, and running once a day is often enough ✅[^contract].
- Consumer-driven contracts go one step further: the supplier team runs the consumer's contract tests in its own build pipeline ✅[^contract].
- Pact is a "code-first consumer-driven contract testing tool", working by "contract by example": each entry is one concrete request/response pair ✅[^pact].
  1. **Consumer side:** the consumer's tests run against a mock provider; when they pass, Pact writes the interactions to a pact file ✅[^pactworks].
  2. **Provider side:** Pact replays each request against the real provider and compares the response with the minimal expected one; provider states set up the data an interaction needs ✅[^pactworks].
  3. **Before deploy:** `can-i-deploy` asks the broker whether this version has a successful verification with the versions already in the target environment; exit code 0 means yes, 1 means no ✅[^candeploy]. After deploying, `record-deployment` tells the broker which version runs where ✅[^candeploy].
- Pact fits integrations where one organisation controls both sides. It is not for public APIs whose consumers are unknown, for functional testing of the provider, or for performance tests ✅[^pactfit].

### Measuring the tests: coverage and mutation score
- **Coverage** finds untested code, but is of little use as a number for how good the tests are ✅[^coverage]. Fowler expects the upper 80s or 90s from thoughtful testing, distrusts 100 %, and warns that a coverage target gets chased ✅[^coverage].
- **Mutation testing** inserts small faults (mutants) into the production code and runs the tests against each one: a mutant the tests catch is killed, one they miss survived, and a survivor points to a missing test ✅[^stryker]. Stryker's point is that code coverage does not tell you how effective the tests are ✅[^stryker].
- **As a gate:** StrykerJS's `thresholds` default to `{ high: 80, low: 60, break: null }`; with `break` set, a mutation score below it exits with code 1, a build failure ✅[^strykercfg]. Its `incremental` mode stores results in a file and reuses them on the next run ✅[^strykercfg].

### Test-first split between two agents
This subsection is this doc's design; its rules rest on the sources cited in it.

**Spec Kit's rule.** Spec Kit's example constitution principle reads "Tests written → User approved → Tests fail → Then implement" ✅[^skconst]. Its `spec-driven.md` requires the tests to be confirmed to fail ("Red phase") before implementation, and orders test files contract → integration → e2e → unit before any source file ✅[^skdriven]. The tasks template repeats that tests, if included, must be written and fail before implementation ✅[^sktasks].

**5 actors:**
- **Architect** — its job: write the acceptance scenarios and the plan's test levels, via `spec.md` and `plan.md`.
- **Orchestrator** — its job: issue the test card first and run the gates, via the task list and CI.
- **Test-author** — its job: turn each scenario into a failing test, via files under `tests/`.
- **Implementer** — its job: make those tests pass, running its own TDD loop for unit tests, via source files and `tests/unit/`.
- **Reviewer** — its job: judge the tests against the spec and the code against the tests, via the diff.

```
spec.md scenarios ──► test-author ──► commit A: new tests, no code
                                          │
                        orchestrator: red gate (suite on A must fail, only new tests failing)
                                          │
                       implementer ──► commit B: code + unit tests, test-author's files untouched
                                          │
                        orchestrator: green gate (suite passes, diff check, coverage, mutation, contracts)
                                          │
                                       reviewer ──► approve or return the card
```

1. **Architect:** writes scenarios with IDs in `spec.md` and the levels per scenario in `plan.md`.
2. **Test-author:** writes one test per scenario at the level the plan names, plus consumer contract tests, and commits them with no production code.
3. **Orchestrator (CI):** runs the suite on that commit. The gate passes only if the run fails and the failing tests are exactly the new ones, so no older test broke.
4. **Implementer:** works through Beck's loop for the units it needs, adding unit tests as it goes, until the whole suite passes. It does not edit the test-author's files: deleting an assertion or pasting a computed value into an expected value are the mistakes the split exists to prevent ✅[^beck].
5. **Orchestrator (CI):** runs the green gate (below).
6. **Reviewer:** checks that each test asserts its scenario's outcome, and reads the surviving mutants.

The split differs from Beck's canon in one way: the test-author writes all acceptance tests of a card at once, which Beck lists as a mistake for the unit-level loop ✅[^beck]. The implementer keeps the one-test-at-a-time loop for unit tests.

### Where the test strategy is recorded
| Decision | Document | Why there |
|---|---|---|
| Tests come first; which boundaries always get contract tests; real dependencies over mocks | Constitution | Spec Kit's example principles include Test-First (non-negotiable) and integration tests for contract changes, inter-service communication and shared schemas ✅[^skconst]; `spec-driven.md` has "Prefer real databases over mocks" ✅[^skdriven] |
| Test framework and the levels for this feature | `plan.md` | The plan template has a Technical Context "Testing" field and a Constitution Check gate that must pass before research and again after design ✅[^skplan] |
| Test tasks and their order | `tasks.md` | The tasks template places test tasks before implementation tasks ✅[^sktasks] |
| Pyramid or trophy shape; contract tool | ADR | A choice with reasons that may later be superseded (see `project-foundation-documents.md`) |
| Coverage floor, mutation `break`, folder layout, naming | Repo conventions: tool config files and CI config | Numbers a tool reads, such as Stryker's `thresholds` ✅[^strykercfg] |

A sorting test: a rule that would be a defect in any feature goes in the constitution; a rule that names a tool or a number goes in config, with the reasoning in an ADR; a rule for one feature goes in `plan.md` or `tasks.md`.

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis; each row rests on a sourced fact earlier in the doc.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Red before green (Spec Kit Article III) | Human owner with architect | Test-author (red), implementer (green) | Constitution; order in `tasks.md` | CI on the test-author's commit: suite exits non-zero and the failing set equals the new tests; on the implementer's commit: exits 0 | The test fails for the right reason: an assertion, not an import or syntax error |
| Test levels (pyramid or trophy) | Architect | Test-author, implementer | ADR; levels per feature in `plan.md` | Script counts tests per folder against the plan's levels | Whether a test sits at the lowest level that can catch the fault (Vocke) |
| Acceptance tests from scenarios | Architect (scenarios) | Test-author | `spec.md`; `tests/integration/` or `tests/e2e/` | Script: every scenario ID appears in at least one test name | The test asserts the scenario's Then, not something nearby |
| Unit tests (TDD loop) | Implementer | Implementer | Repo conventions | Suite passes; diff of the implementer's commit leaves the test-author's files unchanged; assertion count does not drop | Beck's mistakes: computed values pasted as expected, assertion-free tests |
| Contract tests | Architect (which boundaries) | Test-author (consumer side); provider's CI (verification) | Constitution principle; `plan.md` contracts; CI config | Pact provider verification in CI; `can-i-deploy` before deploy, `record-deployment` after | The contract holds only what the consumer uses; no provider functional testing in it (Pact docs) |
| Coverage | Human owner | Orchestrator runs the gate | CI config | Coverage floor on changed lines | Coverage as a floor that finds gaps, never as the goal (Fowler) |
| Mutation score | Architect | Orchestrator runs the gate; reviewer reads survivors | Stryker config | `thresholds.break` fails the build; `incremental` keeps it fast | Whether a survivor is a missing test |
| Fit to what the user needs | Human owner | QA | `spec.md` user stories | None | All of it |
| Legacy code without tests | Architect | Test-author | Feature `plan.md` | Sabotage check (see `testing/characterization-tests.md`) | Which pinned behaviour is a bug |

## Worked example
One feature, "cancel an order within 30 minutes", through the split flow. The values are illustrative, not measured.

1. **Architect, `spec.md`:**
   - AS-1: Given order ORD-1001 placed at 10:00, when the customer cancels at 10:20, then its status is `CANCELLED` and a refund of 25.00 EUR is requested from the payment service.
   - AS-2: Given the same order, when the customer cancels at 10:31, then the request is rejected with `CANCEL_WINDOW_CLOSED`.
2. **Architect, `plan.md`:** Testing: Vitest and Pact. AS-1 and AS-2 at integration level against `POST /orders/{id}/cancel` with a real database; one consumer contract for `POST /refunds` on the payment service.
3. **Test-author, commit `a1b2c3d`:** `tests/integration/cancel-order.test.ts` (2 tests named `AS-1 …` and `AS-2 …`) and `tests/contract/payments-refund.pact.test.ts` (1 test). No production code.
4. **Red gate:** the suite exits 1. Failing: those 3 tests (the route answers 404, the refund client does not exist). The 140 older tests pass. Gate passes.
5. **Implementer, commit `d4e5f6a`:** unit tests first for `isWithinCancelWindow(placedAt, now)` at 10:20 and 10:31, then the code; then the route and the refund client. `git diff --name-only a1b2c3d d4e5f6a -- tests/integration tests/contract` prints nothing.
6. **Green gate:** 146 tests pass; line coverage on changed files is 92 % against an 80 % floor. Stryker on changed files: 24 mutants, 22 killed, 2 survived, score 91.7 % against `break: 75`.
7. **Reviewer:** one survivor turned `minutes <= 30` into `minutes < 30` and no test noticed. Is a cancel at exactly 10:30 allowed? The spec does not say, so the card goes back to the architect, who adds AS-3 (10:30 is allowed). The test-author adds its failing test, the implementer is already green on it, and the mutant is now killed (23 of 24, 95.8 %).
8. **Before deploy:** the orders pact is published; the payment service's CI verifies it; `pact-broker can-i-deploy --pacticipant orders --version d4e5f6a --to-environment production` exits 0, and `record-deployment` runs after the release ✅[^candeploy].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The new test fails with an import or syntax error | The red gate passes but proves nothing about the behaviour | A failing exit code does not say why it failed; only the failure message shows that the assertion was reached |
| The implementer deletes an assertion or pastes the computed value as expected | The suite goes green with the behaviour unchecked | Beck lists both as TDD mistakes ✅[^beck]; the diff check on the test-author's files blocks the first, mutation testing and review catch the second |
| Tests with no assertions, written for coverage | Coverage rises, mutation score does not | Beck lists them as a mistake ✅[^beck]; mutants survive tests that assert nothing ✅[^stryker] |
| An end-to-end test fails and no lower test does | The fault is hard to find and may come back | Write the lower-level test that reproduces it ✅[^vocke] ✅[^pyramid] |
| The constitution says nothing about tests | `tasks.md` gets no test tasks | The tasks template includes tests only when the spec asks for them ✅[^sktasks] |
| The contract test of a third-party service fails | Do not block the build; open a task to realign doubles, tests and code | Fowler's advice for services you do not control ✅[^contract] |
| The API is public and its consumers are unknown | Pact does not fit | Pact needs identifiable consumers ✅[^pactfit] |
| Coverage at 100 % | Treat it as a warning sign | Fowler suspects tests written for the number ✅[^coverage] |
| Mutation testing takes too long on every push | Run it incrementally, on changed code | StrykerJS `incremental` reuses earlier results ✅[^strykercfg] |
| Code with no tests at all | Pin current behaviour before changing it | See `testing/characterization-tests.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Pyramid: most tests at unit level ✅[^cohn] | Fast feedback, precise failure location | Units can pass while their wiring is wrong |
| Trophy: most tests at integration level ✅[^trophy] | Tests resemble real use, so a pass gives more confidence | Slower runs; a failure points less precisely |
| Test-author and implementer split | The tests come from the spec, not from the code; red is proven before code exists | Two hand-offs per card; acceptance tests are written up front, against Beck's one-at-a-time loop ✅[^beck] |
| One agent does both, test-first | Beck's canon loop as written | Nothing stops the same agent from bending a test to its code |
| Real dependencies over mocks (Spec Kit Article IX ✅[^skdriven]) | Catches wiring and schema faults | Slower, needs containers or test databases |
| Coverage gate | Cheap, every tool reports it | Measures execution, not checking; gets gamed when a target ✅[^coverage] |
| Mutation gate | Measures whether tests catch faults ✅[^stryker] | Run time grows with code size; survivors need human reading |
| Consumer-driven contracts (Pact) | Breaking changes caught before deploy ✅[^candeploy] | Both teams must adopt it ✅[^pactfit], and `can-i-deploy` needs a broker ✅[^candeploy] |

## Takeaways
- Write the failing test before the code, and prove it fails in CI before any implementation commit lands. [rule-candidate]
- In a split build the implementer never edits the test-author's test files; a script on the diff enforces it. [rule-candidate]
- Every acceptance scenario ID appears in at least one test name. [rule-candidate]
- Put each test at the lowest level that can catch the fault; when a higher test finds a bug, add the lower test. [rule-candidate]
- Record "tests first" and the always-tested boundaries in the constitution, the levels per feature in `plan.md`, and thresholds in tool config.
- Use coverage to find untested code and mutation score to judge the tests; gate on mutation score when the run time allows. [rule-candidate]
- Gate deploys between services you own on `can-i-deploy`. [rule-candidate]

## Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- [Canon TDD](https://newsletter.kentbeck.com/p/canon-tdd) — Kent Beck, 2023. Rank 1. Backs: Summary, Problem, How it works (TDD, split), Edge cases, Trade-offs. [^beck]
- [The Forgotten Layer of the Test Automation Pyramid](https://www.mountaingoatsoftware.com/blog/the-forgotten-layer-of-the-test-automation-pyramid) — Mike Cohn, last updated 2023. Rank 1. Backs: How it works (levels), Trade-offs. [^cohn]
- [The Testing Trophy and Testing Classifications](https://kentcdodds.com/blog/the-testing-trophy-and-testing-classifications) — Kent C. Dodds, 2021. Rank 1. Backs: How it works (levels), Trade-offs. [^trophy]
- [Behaviour-Driven Development](https://cucumber.io/docs/bdd/) — Cucumber, living. Rank 1. Backs: How it works (acceptance tests). [^cucumber]
- [Pact docs: introduction](https://docs.pact.io/) — Pact Foundation, living. Rank 1. Backs: How it works (contract tests). [^pact]
- [How Pact works](https://docs.pact.io/getting_started/how_pact_works) — Pact Foundation, living. Rank 1. Backs: How it works (contract tests). [^pactworks]
- [What is Pact good for?](https://docs.pact.io/getting_started/what_is_pact_good_for) — Pact Foundation, living. Rank 1. Backs: How it works (contract tests), Edge cases, Trade-offs. [^pactfit]
- [Can I Deploy](https://docs.pact.io/pact_broker/can_i_deploy) — Pact Foundation, living. Rank 1. Backs: How it works (contract tests), Worked example, Trade-offs. [^candeploy]
- [Stryker: introduction](https://stryker-mutator.io/docs/) — Stryker Mutator, living. Rank 1. Backs: Summary, How it works (measuring), Edge cases, Trade-offs. [^stryker]
- [StrykerJS configuration](https://stryker-mutator.io/docs/stryker-js/configuration/) — Stryker Mutator, living. Rank 1. Backs: How it works (measuring, recorded), Edge cases. [^strykercfg]
- [spec-driven.md](https://github.com/github/spec-kit/blob/main/spec-driven.md) — GitHub Spec Kit, living. Rank 1. Backs: How it works (split, recorded), Trade-offs. [^skdriven]
- [constitution-template.md](https://github.com/github/spec-kit/blob/main/templates/constitution-template.md) — GitHub Spec Kit, living. Rank 1. Backs: How it works (split, recorded). [^skconst]
- [tasks-template.md](https://github.com/github/spec-kit/blob/main/templates/tasks-template.md) — GitHub Spec Kit, living. Rank 1. Backs: Problem, How it works (split, recorded), Edge cases. [^sktasks]
- [plan-template.md](https://github.com/github/spec-kit/blob/main/templates/plan-template.md) — GitHub Spec Kit, living. Rank 1. Backs: Mental model, How it works (recorded). [^skplan]
- [The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html) — Ham Vocke on martinfowler.com, 2018. Rank 4. Backs: Summary, How it works (levels, acceptance tests), Edge cases. [^vocke]
- [TestPyramid](https://martinfowler.com/bliki/TestPyramid.html) — Martin Fowler, 2012. Rank 4. Backs: Problem, How it works (levels), Edge cases. [^pyramid]
- [TestDrivenDevelopment](https://martinfowler.com/bliki/TestDrivenDevelopment.html) — Martin Fowler, 2005, updated 2023. Rank 4. Backs: How it works (TDD). [^fowlertdd]
- [ContractTest](https://martinfowler.com/bliki/ContractTest.html) — Martin Fowler, 2011. Rank 4. Backs: Summary, How it works (contract tests), Edge cases. [^contract]
- [TestCoverage](https://martinfowler.com/bliki/TestCoverage.html) — Martin Fowler, 2012. Rank 4. Backs: Problem, How it works (measuring), Edge cases, Trade-offs. [^coverage]

## Related
- `software-engineering/testable-requirements.md` — writing requirements and Given/When/Then scenarios a test can check, and tracing them to tests.
- `software-engineering/project-foundation-documents.md` — which document wins on conflict, and how to sort a rule into constitution, ADR or repo convention.
- `software-engineering/code-conventions-and-review.md` — the reviewer's approval standard and what a linter takes off review.
- `software-engineering/delivery-release-and-configuration.md` — CI as the integration point and release gates.
- `testing/characterization-tests.md` — pinning the behaviour of code that has no tests before changing it.
- `ai-agents/spec-driven-development-deep-dive.md` — the Spec Kit pipeline, its gates and the authority between layers.

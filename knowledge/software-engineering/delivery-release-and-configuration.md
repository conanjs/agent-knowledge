---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["DORA software delivery performance metrics (dora.dev guide, updated 2026-01-05) and DORA capability pages", "trunkbaseddevelopment.com (2017-2026)", "Fowler, Continuous Integration (2024 revision)", "SemVer 2.0.0", "SWEBOK v4 (2024), via public summary", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [delivery, trunk-based-development, continuous-integration, feature-flags, release-management, configuration-management, dora, change-fail-rate, rework-rate, multi-agent]
ranked-sources: true
---

# Delivery, release and configuration management

## Summary
**TL;DR:** Keep one always-releasable trunk, integrate every small piece of work into it within hours through a CI gate, hide unfinished features behind flags, keep everything needed to rebuild the system in version control, and cut immutable versions from that trunk. DORA now measures delivery with five metrics: three for throughput (change lead time, deployment frequency, failed deployment recovery time) and two for instability (change fail rate, deployment rework rate) ✅[^dmetrics]. A multi-agent harness can compute all five from its own run records, provided the records reach production deploys.
**Use this when:** choosing a branching model for several agents working on one feature, deciding what the CI gate checks and who may merge, assigning release and version ownership, or designing run records from which delivery metrics can be computed.
**Not this doc:** the SemVer bump rules and pinning → `versioning/semantic-versioning.md`; reading runtime config at process start → `operations/config-at-startup.md`; which test goes at which level → `test-strategy.md`; error budgets as a release gate → `operations-and-observability.md`; what the reviewer checks in a diff → `code-conventions-and-review.md`.

## Problem
Five agents can each finish a work card in an hour and still leave the feature unshippable for a week, if their work waits on branches and only meets at the end. DORA names the symptoms: large infrequent merges cause bugs and regressions, which push teams into code freezes and separate stabilisation phases ✅[^dtbd]. Fowler calls pulling the mainline into a branch "semi-integration": the work is only integrated once it is pushed back ✅[^fowlerci]. Two more gaps follow. Without configuration management, nobody can rebuild exactly what is running; configuration management is the practice of "tracking and controlling changes to a software system" ✅[^wscm]. And without an agreed owner, a release becomes whatever happened to be on the branch when someone ran the deploy.

## Mental model
**Analogy:** a shop's shared ledger. Each clerk (an agent) writes on a slip (a short-lived branch) and must post it to the ledger (trunk) the same day. The auditor at the posting desk (the CI gate) refuses any slip that does not add up, so the ledger always balances. A monthly statement (a release) is printed from the ledger and never altered afterwards; a correction appears in the next statement. Anything not yet ready for customers is written in pencil behind a curtain (a feature flag).

**Artifact:** the branch picture of one feature built by four cards, with the gate on every arrow into trunk:

```text
trunk  ──●────────●───────●──────●──────●──▶   always releasable; tags v1.4.0, v1.4.1
         │        ▲       ▲      ▲      ▲
         │   [CI gate][CI gate][CI gate][CI gate]   build + tests, < 10 min, required to merge
         │        │       │      │      │
card/042-c1 ──●──●┘       │      │      │     1 h 40 min, then deleted
card/042-c2 ──●──────●────┘      │      │     2 h 25 min
card/042-c3 ─────────●───────●───┘      │     3 h 05 min
card/042-c4 (fix)                ●──────┘     1 h 10 min
flag invoice_csv_export: off ......... on (Fri 10:00) .. off (10:40) .. on (14:30)
```

SWEBOK v4 (2024) keeps Software Configuration Management as one of its 18 knowledge areas, via public summary ✅[^wswebok]. Its classic activities, also via public summary, are identification of configuration items and baselines, change control, status accounting and auditing that a configuration matches its specifying documents ✅[^wscm]. In the picture, the trunk commit and the tag are the baseline, the gate is change control, and the run record is status accounting.

## How it works

### 1. Trunk and short-lived branches
- Trunk-based development is a branching model where developers "collaborate on code in a single branch called 'trunk'" and resist creating other long-lived development branches ✅[^tbd]. Very small teams may commit straight to trunk; larger teams use short-lived feature branches for code review and CI, not for building release artifacts ✅[^tbd].
- DORA's version: merge small batches into trunk at least once a day, keep branches to "no more than a few hours", hold three or fewer active branches, and avoid code freezes ✅[^dtbd].
- A short-lived feature branch should last about two days at most, and time waiting for review counts toward that life ✅[^tbdslfb]. It belongs to one developer or a pair; Hammant adds that with agentic coding "the unit is one developer and their coding agents", and that other developers or their agents joining the branch is not allowed ✅[^tbdslfb]. The branch merges to trunk only when it is closed out, after review, and is then deleted ✅[^tbdslfb].
- Batch size: DORA says "Any batch of code that takes longer than a week to complete and check is too big", and work should be finishable in hours to a couple of days ✅[^dbatch]. Fowler's rule of thumb is that every developer commits to the mainline every day ✅[^fowlerci].

### 2. Branching for many agents on one feature
Six actors take part:
- **Architect** — its job: cut the feature into cards small enough to merge in hours, via `tasks.md`.
- **Orchestrator** — its job: open, merge and delete card branches, via the code host and the CI gate.
- **Test-author** — its job: write the failing tests for a card, via commits on the card branch.
- **Implementer** — its job: make those tests pass, via further commits on the same card branch.
- **Reviewer** — its job: approve the card's diff, via a recorded review on the pull request.
- **CI** — its job: build and test the merge result, via the required status check.

Steps for one card (the doc's own synthesis of §1 and §3):
1. Orchestrator (local, git): creates `card/<feature>-<card>` from the current trunk in its own worktree.
2. Test-author (local): commits failing tests on that branch. They never land on trunk alone, because a red trunk is the one state CI exists to prevent (§3).
3. Implementer (local): commits code until the tests pass locally.
4. Orchestrator (network, code host): opens a pull request to trunk; the code host starts CI.
5. CI (remote): builds and tests the branch merged with the latest trunk; reviewer (remote) approves.
6. Orchestrator (remote): merges only when the required check is green and the approval exists, then deletes the branch.

Two models fit this. **Card → trunk** keeps every merge a real integration, so a feature longer than one card needs a flag (§4). **Card → feature branch → trunk** spares the flag but adds a second merge; it stays within trunk-based rules only if the feature branch itself closes within about two days, because the lifetime limit is about time, not about the branch's name ✅[^tbdslfb]. A feature branch that lives a week is the case Fowler calls mutually exclusive with CI, except for features under a day's work ✅[^fowlerci].

### 3. The CI gate as the integration point
- CI means developers "integrate all their work into the main version of the code base" regularly, so that software "is always in a working state" ✅[^dci]. Each commit triggers a build and automated tests that give feedback within a few minutes; DORA suggests about 10 minutes as the upper limit, and Fowler cites the XP ten-minute build ✅[^dci] ✅[^fowlerci].
- A broken build is fixed before any other work, and reverted if the fix is not quick ✅[^dci]. Fowler quotes Kent Beck: "nobody has a higher priority task than fixing the build" ✅[^fowlerci].
- The gate is enforced by the code host, not by goodwill: a protected branch can require status checks to pass, a number of approving reviews, and a merge queue that re-checks each pull request against the latest target branch ✅[^ghprot]. The merge queue is what catches two cards that are green alone but broken together.
- Pre-integration review is a known brake on CI, because waiting adds delay ✅[^fowlerci]; DORA lists heavy and asynchronous review among the pitfalls of trunk-based development ✅[^dtbd]. Agents review fast, so the risk in a harness is a queue waiting for a human approval.
- DORA found no evidence that external change approval lowers change fail rates; it recommends peer review recorded in the development platform plus automated checks ✅[^dcab].

### 4. Hiding unfinished work
- A feature toggle is "a conditional statement based on configuration settings" that lets incomplete features ship to production hidden ✅[^dbatch]. Fowler lists keystone interfaces, feature flags, branch by abstraction and parallel change as ways to hide work in progress ✅[^fowlerci].
- CI should test the reasonable permutations of flags, and flags should be removed about a month after release, tracked with a "review for delete" date ✅[^tbdflags].
- Branch by abstraction does a long change on trunk: add an abstraction, build the new implementation behind it switched off, flip the switch, remove the old implementation, then the abstraction; no commit may stop the software from being released ✅[^tbdbba].

### 5. Configuration management: everything in version control
- DORA lists what belongs in version control: application code and dependencies, database schema scripts, environment and container definitions, test scripts, deployment and provisioning scripts, network configuration, release notes, and AI artifacts such as prompts and agent configuration files ✅[^dvc]. Any environment must be provisionable automatically from that configuration with identical results ✅[^dvc].
- Deployment automation uses the same deployment process and the same packages for every environment, keeps environment-specific settings out of the package, and can "recreate the state of any environment from information stored in version control" ✅[^ddeploy].
- A build is reproducible when, given the same source, build environment and instructions, anyone can recreate bit-by-bit identical artifacts ✅[^repro]. For a harness this means the lockfile, toolchain version and agent instructions are part of the commit the card was built from.

### 6. Release and versioning
- Release branches, when used, are cut from trunk just in time; developers keep committing to trunk, a fix is reproduced and fixed on trunk with a test first and then cherry-picked, release branches are never merged back, and a tag is created before the branch is deleted ✅[^tbdrel]. Continuous delivery teams usually skip release branches and release from trunk ✅[^tbdrel].
- SemVer requires a declared public API, and once a version is released "the contents of that version MUST NOT be modified" ✅[^semver]. The bump rules and what consumers pin are in `versioning/semantic-versioning.md`.
- Who decides a release is not fixed by these sources. Trunk-based development says hardening a release branch is not a team activity and names a single "Merge Meister" for cherry-picks ✅[^tbdrel]; DORA wants self-service deployment by anyone with the right credentials ✅[^ddeploy]. The doc's synthesis: the human owner decides when and under which version a release ships; the orchestrator runs the pipeline that does it.

### 7. Measuring delivery from run records
The five DORA metrics and their definitions ✅[^dmetrics]:

| Metric | Group | Definition (DORA) | Run-record fields needed |
|---|---|---|---|
| Change lead time | Throughput | Time from a change committed to version control to deployed in production | card's commit time; deploy id and time that first contains it |
| Deployment frequency | Throughput | Deployments over a period, or time between them | deploy events |
| Failed deployment recovery time | Throughput | Time to recover from a deployment that fails and needs immediate intervention | failed-deploy time; recovery time |
| Change fail rate | Instability | Ratio of deployments that need immediate intervention | per deploy: `needed_intervention` |
| Deployment rework rate | Instability | Ratio of deployments that are unplanned and caused by a production incident | per deploy: `planned`, `incident` link |

DORA's measurement advice: apply the metrics to one application or service at a time, do not set them as goals, and read several together rather than one ✅[^dmetrics]. A harness that stops at "merged to trunk" has no production deploy events, so it can report only proxies (card commit to merge), not DORA metrics.

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis for a multi-agent harness, not a sourced fact; each row rests on the facts cited in §1–§7.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| Trunk always releasable; branches live hours, at most about two days (§1) | Architect with the human owner | Orchestrator | Constitution (principle); repo conventions (branch naming) | Script: list open branches older than N hours, count active branches | Whether a card is a sensible slice |
| One card = one branch = one unit of work (§2) | Architect | Orchestrator | Feature `tasks.md`; repo conventions | Script: one card id per branch name; branch deleted after merge | Card boundaries in `tasks.md` |
| CI gate: build + tests green before merge, about 10 min (§3) | Human owner (what the gate runs) | Orchestrator runs it; CI enforces | CI config; branch protection settings | Required status check, merge queue, build-time alert | Whether the tests prove the scenario (reviewer) |
| Fix or revert a red trunk first (§3) | Constitution | Orchestrator stops scheduling; implementer fixes or reverts | Constitution; orchestrator runbook | Trunk status check before each new card | Root cause of the break |
| Recorded peer review, no external approval board (§3) | Human owner | Reviewer | Constitution; branch protection | Required approving review | The review itself |
| Feature flags with removal date (§4) | Architect, per feature in `plan.md` | Implementer adds and removes | `plan.md`; a flag registry file in the repo | Script: flags past their review date; CI over flag permutations | Whether the flag can go |
| Branch by abstraction for long changes (§4) | Architect, as an ADR when it spans features | Implementer | ADR | Every step merges green (CI) | Whether the switch is safe to flip |
| Everything to rebuild is in version control (§5) | Constitution | Implementer | Constitution; repo conventions | Script: build from a clean clone with pinned toolchain; lockfile present | Whether a manual step crept in |
| Build once, same deploy everywhere (§5) | Architect | Orchestrator | Architecture doc / ADR; CI config | Deploy reuses the artifact digest built by CI | Environment-specific exceptions |
| Release timing and version number (§6) | Human owner | Orchestrator tags and deploys | Constitution (versioning policy); ADR for a breaking change | Tag immutability; API diff against the declared public API | Whether a change is breaking |
| Fix on trunk, then cherry-pick (§6) | Human owner | Implementer, orchestrator | Repo conventions | Script: every cherry-pick has a trunk commit with a test | Which fixes are backported |
| DORA metrics (§7) | Human owner reads them | Orchestrator writes run and deploy records | Run records (L5) | Script computes the five metrics per service | Interpretation; never a target |

## Worked example
Feature `specs/042-invoice-csv-export/` ("export invoices as CSV") has four cards in `tasks.md`; the model is card → trunk with flag `invoice_csv_export` (default off, review-for-delete date 2027-01-08). All times are on Thursday 2026-12-03 and Friday 2026-12-04.

1. **C1 CSV writer.** Orchestrator opens `card/042-c1` at 09:05. Test-author commits failing tests at 09:20, implementer commits the code at 10:10, CI runs 6 min green, reviewer approves 10:40, merged 10:45, branch deleted. Lifetime 1 h 40 min.
2. **C2 endpoint behind the flag**, in parallel: opened 09:05, merged 11:30. **C3 export button**, flag-guarded: opened 10:05, merged 13:10. The merge queue re-ran C3's tests against trunk with C2 in it.
3. **Deploys.** D1 Thu 11:00 ships C1 with the flag off. D2 Thu 14:00 ships C2 and C3, still off. D3 Fri 10:00 flips the flag on through a versioned config change and is tagged `v1.4.0` (a MINOR bump: new behaviour, nothing old breaks).
4. **Incident.** Fri 10:25 exports over 10,000 rows time out. D4 Fri 10:40 is an unplanned config deploy that turns the flag off: service recovered.
5. **Fix.** C4 is reproduced on trunk with a failing test at 11:20, fixed and merged at 12:30. D5 Fri 13:00 ships it as `v1.4.1`; `v1.4.0` is not touched. D6 Fri 14:30 turns the flag on again.

Run records for the deploys (excerpt):

```jsonl
{"deploy":"D3","at":"2026-12-04T10:00","planned":true, "tag":"v1.4.0","needed_intervention":true}
{"deploy":"D4","at":"2026-12-04T10:40","planned":false,"incident":"INC-17","needed_intervention":false}
{"deploy":"D5","at":"2026-12-04T13:00","planned":false,"incident":"INC-17","tag":"v1.4.1","needed_intervention":false}
```

Metrics over the six deploys of the two days, using the DORA definitions in §7:

| Metric | Computation | Value |
|---|---|---|
| Deployment frequency | 6 deploys / 2 days | 3 per day |
| Change lead time, C1 | first commit 09:20 → D1 11:00 | 1 h 40 min |
| Change fail rate | D3 needed immediate intervention: 1 / 6 | 17 % |
| Failed deployment recovery time | D3 10:00 → recovered by D4 10:40 | 40 min |
| Deployment rework rate | D4 and D5 unplanned, caused by INC-17: 2 / 6 | 33 % |

The flag turned the incident into a 40-minute config rollback instead of a code revert, and the fix still went trunk first.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Five cards run in parallel | Five active branches, above DORA's target | DORA's measure is three or fewer active branches ✅[^dtbd]; the doc's synthesis: cap parallel cards, or keep each branch to hours so the count drops quickly |
| Two agents of different owners write on one card branch | Not trunk-based any more | Others or their agents joining a short-lived branch is prohibited; two developers' agents count as two units ✅[^tbdslfb] |
| A card waits three days for a human approval | Branch has become long-lived | Review waiting time counts toward the two-day limit ✅[^tbdslfb] |
| Two green cards break trunk together | Red trunk after the second merge, unless a merge queue re-checks | Merge queue checks each pull request against the latest target ✅[^ghprot]; otherwise fix or revert first ✅[^dci] |
| Test-author's failing tests merged alone | Trunk goes red | CI keeps software always working ✅[^dci]; tests and code share one card branch |
| Bug found in a released version | Fix on trunk with a test, cherry-pick to the release branch | Fixes flow trunk → release only ✅[^tbdrel]; the released version itself is immutable ✅[^semver] |
| Flags never removed | Dead branches in code and untested permutations | Flags get forgotten; remove about a month after release ✅[^tbdflags] |
| Harness merges but does not deploy | Lead time and fail rate cannot be computed | DORA metrics are defined on production deployments ✅[^dmetrics] |
| A card rejected by the reviewer and redone | Not DORA rework | Deployment rework rate counts unplanned deploys after a production incident ✅[^dmetrics] |
| Metrics compared across projects or set as targets | Misleading numbers, gaming | DORA warns against blending across teams and against using them as goals ✅[^dmetrics] |
| A heavy change-control board approves every change | Slower delivery, no fewer failures | DORA found heavyweight approval hurts performance with no drop in change fail rate ✅[^dcab]; classic SCM's change control board is the same idea ✅[^wscm] |
| Old API must be supported for years | Branch by abstraction does not fit | It suits changes completed on trunk, not long parallel support ✅[^tbdbba] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Commit straight to trunk | No branch or merge overhead ✅[^tbd] | No pre-merge CI or review per change; only for very small teams ✅[^tbd] |
| Card branch → trunk, feature behind a flag | Integration every few hours; trunk always releasable | Flag code, CI over flag permutations, flag removal work ✅[^tbdflags] |
| Card branches → feature branch (≤ 2 days) → trunk | No flag for a small feature | A second merge and stacked-branch handling; must close within about two days ✅[^tbdslfb] |
| Long-lived feature branch | Trunk never sees half a feature | Integration happens late; Fowler: mutually exclusive with CI ✅[^fowlerci]; leads to freezes ✅[^dtbd] |
| Release from a trunk tag | Simplest flow; roll forward | A fix needs a new release from current trunk ✅[^tbdrel] |
| Just-in-time release branch | Hardening without stopping trunk work | Cherry-pick discipline and a branch to delete later ✅[^tbdrel] |
| Peer review + automated checks | Fast, recorded segregation of duties ✅[^dcab] | Needs strong automated checks to be safe ✅[^dcab] |

## Takeaways
- Trunk is always releasable; a red trunk is fixed or reverted before any new card starts. [rule-candidate]
- One card, one branch, one owner unit; the branch merges to trunk within hours and at most about two days, waiting time included, and is then deleted. [rule-candidate]
- Tests and the code that makes them pass travel on the same card branch; failing tests never land on trunk alone. [rule-candidate]
- The CI gate (build plus tests, about 10 minutes) and a recorded review are enforced by branch protection and a merge queue, not by convention. [rule-candidate]
- A feature longer than one card ships behind a flag with a removal date; CI tests the flag permutations. [rule-candidate]
- Everything needed to rebuild the system, including agent instructions and prompts, is in version control; the artifact built once is the one deployed everywhere. [rule-candidate]
- The human owner decides release and version; a released version is never edited; fixes go trunk first. [rule-candidate]
- Record deploys with `planned`, `incident` and `needed_intervention` so all five DORA metrics can be computed per service; read them, never target them.

## Verification status
- Verified: 65 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics/) — DORA, updated 2026. Rank 1. Backs: Summary, How it works §7, Edge cases. [^dmetrics]
- [Capabilities: Trunk-based development](https://dora.dev/capabilities/trunk-based-development/) — DORA, living. Rank 1. Backs: Problem, How it works §1 §3, Edge cases, Trade-offs. [^dtbd]
- [Capabilities: Continuous integration](https://dora.dev/capabilities/continuous-integration/) — DORA, living. Rank 1. Backs: How it works §3, Edge cases. [^dci]
- [Capabilities: Deployment automation](https://dora.dev/capabilities/deployment-automation/) — DORA, living. Rank 1. Backs: How it works §5 §6. [^ddeploy]
- [Capabilities: Version control](https://dora.dev/capabilities/version-control/) — DORA, living. Rank 1. Backs: How it works §5. [^dvc]
- [Capabilities: Working in small batches](https://dora.dev/capabilities/working-in-small-batches/) — DORA, living. Rank 1. Backs: How it works §1 §4. [^dbatch]
- [Capabilities: Streamlining change approval](https://dora.dev/capabilities/streamlining-change-approval/) — DORA, living. Rank 1. Backs: How it works §3, Edge cases, Trade-offs. [^dcab]
- [Trunk Based Development](https://trunkbaseddevelopment.com/) — Paul Hammant, 2017–2026. Rank 1. Backs: How it works §1, Trade-offs. [^tbd]
- [Short-Lived Feature Branches](https://trunkbaseddevelopment.com/short-lived-feature-branches/) — Paul Hammant, living. Rank 1. Backs: How it works §1 §2, Edge cases, Trade-offs. [^tbdslfb]
- [Branch By Abstraction](https://trunkbaseddevelopment.com/branch-by-abstraction/) — Paul Hammant, living. Rank 1. Backs: How it works §4, Edge cases. [^tbdbba]
- [Feature Flags](https://trunkbaseddevelopment.com/feature-flags/) — Paul Hammant, living. Rank 1. Backs: How it works §4, Edge cases, Trade-offs. [^tbdflags]
- [Branch for Release](https://trunkbaseddevelopment.com/branch-for-release/) — Paul Hammant, living. Rank 1. Backs: How it works §6, Edge cases, Trade-offs. [^tbdrel]
- [Semantic Versioning 2.0.0](https://semver.org/) — Tom Preston-Werner, 2013. Rank 1. Backs: How it works §6, Edge cases. [^semver]
- [Definitions: reproducible builds](https://reproducible-builds.org/docs/definition/) — Reproducible Builds project, living. Rank 1. Backs: How it works §5. [^repro]
- [About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) — GitHub Docs, living. Rank 1. Backs: How it works §3, Edge cases. [^ghprot]
- [Continuous Integration](https://martinfowler.com/articles/continuousIntegration.html) — Martin Fowler, 2024 revision (first 2000; CI itself was developed by Kent Beck, so not the originator's page). Rank 4. Backs: Problem, How it works §1 §2 §3 §4, Trade-offs. [^fowlerci]
- [Software configuration management](https://en.wikipedia.org/wiki/Software_configuration_management) — Wikipedia, living. Rank 5. Backs: Problem, Mental model, Edge cases (public summary of SCM activities). [^wscm]
- [Software Engineering Body of Knowledge](https://en.wikipedia.org/wiki/Software_Engineering_Body_of_Knowledge) — Wikipedia, living. Rank 5. Backs: Mental model (SWEBOK v4 knowledge areas, via public summary; the IEEE Computer Society page returned 403). [^wswebok]

## Related
- `versioning/semantic-versioning.md` — SemVer bump rules, immutability of releases, what consumers pin.
- `operations/config-at-startup.md` — runtime configuration in environment variables, validated at start.
- `git/merge-stacked-pull-requests.md` — merging a card branch stacked on a feature branch.
- `ai-agents/spec-driven-development-deep-dive.md` — the Spec Kit pipeline whose `tasks.md` produces the cards.
- `software-engineering/project-foundation-documents.md` — what belongs in the constitution vs an ADR vs repo conventions.
- `software-engineering/code-conventions-and-review.md` — the reviewer's standard for approving a card.
- `software-engineering/test-strategy.md` — the tests the CI gate runs and who writes them.
- `software-engineering/operations-and-observability.md` — SLOs and error budgets as a release gate.

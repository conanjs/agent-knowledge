---
schema: knowledge-doc/v1
type: reference
topic: software-roles/software-engineer
status: verified
applies-to: ["Google eng-practices code review guide (living)", "DORA software delivery performance metrics guide (updated 2026-01-05)", "SWEBOK Guide V4.0 (2024), revised as v4.0a (2025-09-25)", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [software-engineer, code-review, continuous-integration, ci, trunk-based-development, dora, delivery-metrics, version-control]
derived-from: [software-roles/software-engineer/software-engineer-deep-dive.md]
ranked-sources: true
---

# Engineering practices: code review, continuous integration, DORA metrics, version control

## Summary
**TL;DR:** Four practices, with the modal verbs their sources use. Code review exists to make sure the overall code health of the code base improves over time ✅[^gcr]. In continuous integration (CI), each commit should trigger a build and a series of automated tests that give feedback in a few minutes ✅[^dora-ci]. DORA names five software delivery performance metrics, three for throughput and two for instability ✅[^dora-metrics]. Everything needed to build and configure the application and the system should be in the repository ✅[^dora-ci].
**Use this when:** you need the exact rule, number or modal verb behind one of these practices: how small a change Google aims for, how fast CI tests must run, what each DORA metric measures, or what belongs in version control.
**Not this doc:** how to review one change, step by step → [review-a-change.md](review-a-change.md); what problems to look for in a review → [Performance code review](../../performance/code-review/index.md); test techniques → [Testing](../../testing/index.md); merging stacked pull requests → [Merging stacked pull requests](../../git/merge-stacked-pull-requests.md).

## Scope
- **Code review:** the purpose and standard from Google's eng-practices page "The Standard of Code Review" (living) ✅[^gcr], and the parameters Google reports for its own reviews in Software Engineering at Google, chapter 9 (2020) ✅[^sweg-9]. The decision rules a reviewer applies are in [review-a-change.md](review-a-change.md).
- **Continuous integration:** DORA's capability page on CI ✅[^dora-ci]. DORA is a program run by Google Cloud ✅[^dora-metrics]; the pages do not spell out the name.
- **Delivery metrics:** DORA's guide to its software delivery performance metrics, dated "Last updated: January 5, 2026" ✅[^dora-metrics].
- **Version control:** what the same sources say about the repository, trunk and branches; the nearest SWEBOK V4.0 knowledge area by name is chapter 8, Software Configuration Management ✅[^swebok] (placing version control there is this doc's reading).
- **Modal verbs** are kept as each source writes them: "must", "should", "can". **Not covered:** Google's pages on review speed, small changes and what to look for, and DORA's version control and test automation capability pages (not saved for this doc).

## Catalog

### Code review

| Item | Rule or number | Source |
|---|---|---|
| Purpose | Make sure the overall code health of the code base is improving over time | ✅[^gcr] |
| The standard | Reviewers should, in general, favor approving a change once it definitely improves the overall code health, even if it is not perfect; the page calls this the senior principle among its code review guidelines. Exact wording and the rules around it: [review-a-change.md](review-a-change.md) | ✅[^gcr] |
| Size of a change (at Google) | "Small" changes should generally be limited to about 200 lines of code | ✅[^sweg-9] |
| Review latency (at Google) | Most changes are expected to get initial review feedback within about a day | ✅[^sweg-9] |
| Number of reviewers | Extra reviewers and unanimous consent give diminishing returns: the first LGTM ("looks good to me") is the most important, and the cost of additional reviewers quickly outweighs their value | ✅[^sweg-9] |
| When several reviewers are useful | In certain cases a change can usefully be reviewed by several people, but even then they should focus on different aspects of it | ✅[^sweg-9] |
| What review is not | Neither a panacea nor the only correctness check: one element of a defense-in-depth, so it does not need to be "perfect" to achieve results | ✅[^sweg-9] |
| Why it pays | Bugs caught by static analysis and code review before they are committed are much cheaper than bugs that reach production | ✅[^sweg-1] |

CL is the guide's own word and it does not spell it out; read it as "the change under review" (this doc's gloss).

### Continuous integration (DORA)

| Element | Rule | Modal | Source |
|---|---|---|---|
| Integration | Developers integrate all their work into the main version of the code base (trunk, main or mainline) on a regular basis; the 2015 State of DevOps Report shows teams perform better when developers merge into trunk at least daily | finding | ✅[^dora-ci] |
| Tests around the merge | A set of automated tests runs before and after the merge; if they fail, the team stops what it is doing and fixes the problem immediately | statement | ✅[^dora-ci] |
| Per commit | Each commit should trigger a build of the software, and a series of automated tests that give feedback in a few minutes | should | ✅[^dora-ci] |
| Builds | Builds should be numbered and repeatable; you should run the build process successfully at least once a day | should | ✅[^dora-ci] |
| Unit test duration | The automated unit tests must run in a few minutes or less | must | ✅[^dora-ci] |
| Slow tests (pitfall) | Tests should not take more than a few minutes, with an upper limit of about 10 minutes according to DORA's research | should | ✅[^dora-ci] |
| Broken build (pitfall) | If the build cannot be fixed in a few minutes, the change that broke it should be identified and reverted | should | ✅[^dora-ci] |
| CI as Kent Beck and Extreme Programming defined it | Also includes trunk-based development (merging into a shared trunk at least daily instead of long-lived feature branches) and an agreement that fixing a broken build takes priority over any other work | definition | ✅[^dora-ci] |
| Reported outcome | Research cited by DORA shows CI leads to higher deployment frequency, more stable systems and higher quality software | finding | ✅[^dora-ci] |

### DORA's five software delivery performance metrics

The set: change lead time, deployment frequency, failed deployment recovery time, change fail rate, deployment rework rate ✅[^dora-metrics]. "Measures" is this doc's summary of the guide's definitions.

| Metric | Group | Measures |
|---|---|---|
| Change lead time | throughput | time from a change being committed to version control to its deployment in production |
| Deployment frequency | throughput | deployments per period, or the time between deployments |
| Failed deployment recovery time | throughput | time to recover from a deployment that fails and needs immediate intervention |
| Change fail rate | instability | share of deployments that need immediate intervention afterwards, likely a rollback or "hotfix" |
| Deployment rework rate | instability | share of deployments that are unplanned and happen because of an incident in production |

| Property | What the guide says | Source |
|---|---|---|
| Speed versus stability | DORA's research has repeatedly shown they are not trade-offs: the metrics are correlated for most teams; top performers do well on all five, low performers poorly | ✅[^dora-metrics] |
| Unit of measurement | The metrics work for any technology but are best suited to measuring one application or service at a time | ✅[^dora-metrics] |
| History | The set moved from the original four keys to the current five-metric model, including the move from MTTR to failed deployment recovery time; the guide names no year for that change | ✅[^dora-metrics] |

### Version control

| Item | Rule | Source |
|---|---|---|
| What goes in the repository | Everything needed to build and configure the application and the system should be in the repository | ✅[^dora-ci] |
| Merge cadence | Not enforcing a daily merge into trunk leads to long-lived branches that are much harder to integrate, and to long feedback loops for developers | ✅[^dora-ci] |
| Branch per team or feature | Separate development branches per team or per feature have built-in scaling problems: the overhead grows as the organization and the number of branches grow | ✅[^sweg-1] |
| Where lead time starts | Change lead time is counted from the commit to version control (metrics table above) | ✅[^dora-metrics] |

## Lookup notes
- **"Must" is rare.** In DORA's CI page only the unit-test duration is a "must"; the build and test rules around it are "should". Keep the difference when turning them into team rules.
- **MTTR is written as the guide writes it.** The guide uses the abbreviation without spelling it out (History row), so this doc does not expand it either. When a text reports MTTR, check which definition it used before comparing it with failed deployment recovery time.
- **Do not turn the metrics into goals.** DORA lists setting metrics as a goal as a pitfall: a statement like "Every application must deploy multiple times per day by year's end" ignores Goodhart's law and makes gaming likelier ✅[^dora-metrics]. It also lists "having one metric to rule them all"; teams should identify multiple metrics, some in healthy tension ✅[^dora-metrics].
- **Reading the instability ratios, by example.** A service with 40 deployments in a month, 4 of which needed a rollback or hotfix right away and 2 of which were unplanned deployments caused by a production incident: change fail rate 4 / 40 = 10%, deployment rework rate 2 / 40 = 5%, deployment frequency 40 per month. Compare these with the same service over time, not with an unrelated system.
- **Review friction and slow reviews.** Causes and fixes (process, reviewer count, batching) are in the Troubleshooting table of [review-a-change.md](review-a-change.md).
- **"At Google" numbers are Google's.** The 200-line and one-day figures describe Google's own practice; a team adopting them is choosing them, not following a standard.

## Takeaways
- Approve a change once it definitely improves code health; do not hold it for perfection.
- Make each commit trigger a build and tests that report in minutes, and revert a breaking change that cannot be fixed in a few minutes. [rule-candidate]
- Measure delivery with all five DORA metrics per application or service, and never set one as a target.
- Keep everything needed to build and configure the system in the repository, and merge to trunk at least daily.

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Software Engineering Body of Knowledge (SWEBOK)](https://www.computer.org/education/bodies-of-knowledge/software-engineering) — IEEE Computer Society, living (Guide V4.0 2024, v4.0a 2025). Rank 1. Backs: Scope, Software Configuration Management. [^swebok]
- [The Standard of Code Review](https://google.github.io/eng-practices/review/reviewer/standard.html) — Google (eng-practices), living. Rank 1. Backs: Summary; Scope; Catalog, code review purpose and standard. [^gcr]
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics/) — DORA (Google Cloud), Nathen Harvey, 2026. Rank 1. Backs: Summary; Scope; Catalog, metrics and version control; Lookup notes. [^dora-metrics]
- [Capabilities: Continuous integration](https://dora.dev/capabilities/continuous-integration/) — DORA (Google Cloud), living. Rank 1. Backs: Summary; Scope; Catalog, CI and version control. [^dora-ci]
- [Software Engineering at Google, chapter 1: What Is Software Engineering?](https://abseil.io/resources/swe-book/html/ch01.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: Catalog, why review pays and branch scaling. [^sweg-1]
- [Software Engineering at Google, chapter 9: Code Review](https://abseil.io/resources/swe-book/html/ch09.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: Scope; Catalog, code review parameters. [^sweg-9]
- `knowledge/software-roles/software-engineer/software-engineer-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/software-engineer-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [software-engineer-deep-dive.md](software-engineer-deep-dive.md) — the full investigation.
- [review-a-change.md](review-a-change.md) — applying the code review standard to one change.
- [role-and-accountabilities.md](role-and-accountabilities.md) — why review and measurement sit with the role, and how not to measure people.
- [skills-by-level.md](skills-by-level.md) — the skill levels behind these practices.
- [Software engineer subtopic](index.md) and [Software delivery roles](../index.md).
- [Testing](../../testing/index.md), [Performance code review](../../performance/code-review/index.md), [Merging stacked pull requests](../../git/merge-stacked-pull-requests.md).
- [QA and QC](../quality-assurance-and-control/index.md) — the quality roles CI and review feed.

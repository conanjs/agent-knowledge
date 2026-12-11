---
schema: knowledge-doc/v1
type: concept
topic: software-engineering
status: verified
applies-to: ["Google SRE book (2016) and The Site Reliability Workbook (2018), read on sre.google", "arc42 template documentation, sections 1 and 10 (docs.arc42.org)", "Spec Kit spec and plan templates (main branch)", "Prometheus promtool (latest docs)", "SWEBOK Guide v4 (2024), via public summary", "sources read 2026-12-07"]
last-verified: 2026-12-07
last-updated: 2026-12-07
tags: [sre, slo, sli, sla, error-budget, release-gate, observability, monitoring, alerting, golden-signals, burn-rate, arc42, spec-kit, multi-agent]
ranked-sources: true
---

# Operations and observability: SLOs, error budgets and monitoring in the SDLC

## Summary
**TL;DR:** An SLI (service level indicator) is a measurement, an SLO (service level objective) is the target for that measurement, and an SLA (service level agreement) is a contract with consequences when the target is missed ✅[^slo]. The gap between 100% and the SLO is the error budget, and a written error-budget policy turns a spent budget into a halt on changes other than urgent and security fixes ✅[^ebp]. In a spec-driven project the target sits with the architecture's quality requirements and an SLO document, and each feature's spec and plan say what to measure, so the SLI exists, and its alert is tested, before the first deploy.
**Use this when:** deciding where SLOs are written and who approves them, adding a release gate tied to reliability, writing the observability part of a feature spec or plan, or choosing which operations checks can run in CI (continuous integration).
**Not this doc:** how to emit log events → `operations/structured-logging.md`; why percentiles beat averages → `performance/fundamentals/latency-percentiles-and-tail.md`; pipelines, DORA (DevOps Research and Assessment) metrics and versioning → `delivery-release-and-configuration.md` in this topic.

## Problem
Reliability is often written as adjectives ("fast", "highly available") that nobody can test, and the first sign that nothing measures what users feel is an outage. Without an agreed number, product development wants more releases and operations wants fewer, with no referee; the SRE book presents the error budget as the objective metric that both sides share ✅[^risk]. A multi-agent build sharpens the gap: an implementer is done when tests pass, and no test fails because a feature emits no latency metric or no alert covers it. SWEBOK v4 (2024) lists software engineering operations as one of 18 knowledge areas, an area missing from the 15 of v3 (via public summary) ✅[^swebok].

## Mental model
**Analogy:** a household budget. The SLI is the bank statement (what actually happened), the SLO is the monthly spending limit the family agreed on, and the SLA is a loan contract whose penalty a bank enforces. The error budget is what is left before the limit: while some remains, the family can take a risk (ship a release); when it is gone, spending stops until older spending drops out of the window.

**Artifact:** the three terms on one checkout service.

| Term | Answers | Example | What a miss triggers |
|---|---|---|---|
| SLI | What did users get? | good requests ÷ valid requests over the last 30 days = 99.93% | nothing by itself |
| SLO | What must they get? | SLI ≥ 99.9% over a rolling 30 days, so the error budget is 0.1% | the error-budget policy (for example a release freeze) |
| SLA | What was promised to outsiders? | 99.5% per month, service credits below it | a contractual, often financial, consequence ✅[^slo] |

The SLA is the loosest of the numbers on purpose: the SRE book advises an internal SLO tighter than the advertised one, as a safety margin ✅[^slo].

## How it works

### SLI, SLO and SLA
- An SLI is a carefully defined quantitative measure of some aspect of the service provided, such as latency or error rate ✅[^slo]. The workbook recommends writing every SLI as a ratio, good events ÷ valid events, so it runs from 0% to 100% and the error budget is 100% minus the SLO ✅[^impl].
- The workbook separates the **SLI specification** (the outcome users care about, stated without saying how it is measured) from the **SLI implementation** (the specification plus a concrete measurement method); one specification can have several implementations with different cost and coverage ✅[^impl].
- An SLO is a target value or range for a service level measured by an SLI ✅[^slo]. An SLA is a contract that includes consequences of meeting or missing its SLOs; the book's test is to ask "what happens if the SLOs aren't met?" ✅[^slo].
- Choosing targets: start from what users care about, not from what is easy to measure; keep few SLOs; do not copy current performance, which may lock in heroic effort; start loose and tighten later ✅[^slo]. Prefer percentiles to averages (`performance/fundamentals/latency-percentiles-and-tail.md` explains why) ✅[^slo].
- Typical SLI types by kind of component: request-driven services use availability, latency and quality; pipelines use freshness, correctness and coverage; storage uses durability; the workbook advises five or fewer SLI types ✅[^impl].

### Where SLOs live
- arc42 section 1.2 holds the top three (at most five) quality goals of the architecture, for the major stakeholders, and points to section 10 for the full picture ✅[^arc1].
- arc42 section 10 holds all quality requirements; its quality scenarios make them concrete so one can decide whether they are met, and each scenario has a response measure, the metric by which the response is judged ✅[^arc10]. arc42 asks for scenarios that are specific and measurable ✅[^arc10].
- The workbook's SLO document records authors, reviewers and approvers (approvers make the business decision), approval and next review dates, the service, the SLOs and SLI implementations, how the budget is calculated and spent, and the rationale for the numbers ✅[^impl]. The error-budget policy is a separate document with the same metadata, the actions when the budget is exhausted, and an escalation path ✅[^impl].

This doc's synthesis of those facts: the **goal** goes in arc42 §1.2 (one line), the **quality scenario** goes in §10 with a response measure that names an SLO identifier, and the **number and its SLI implementation** live once, in the SLO document, because they change at review time. The constitution (L1) states only the principle; the SLA lives in contracts, outside the repo.

```text
constitution.md          "Every user-facing service has an approved SLO; releases obey the error-budget policy."
architecture §1.2        Q1 Availability of checkout (scenario QS-07)
architecture §10 QS-07   stimulus: customer submits an order; response measure: SLO-CHK-1
slo/checkout.md          SLO-CHK-1: 99.9% good/valid over 30 days; SLI implementation; approvers; next review
policy/error-budget.md   miss rule, outage rule, escalation
specs/042/plan.md        metric and log-event names that implement the SLI
```

### Who defines them
- Choosing SLOs is not purely technical, because of the product and business implications; SRE (site reliability engineering) helps define SLIs and advises on risk, and SLAs are business decisions it does not construct ✅[^slo].
- Once a target is below 100%, the workbook says its owner should be someone who can trade feature velocity against reliability, normally the product owner or product manager ✅[^impl].
- The workbook lists three agreements: product managers agree the threshold is good enough for users, developers agree to reduce risk when the budget runs out, and the team running the service agrees the SLO is defensible without excessive toil ✅[^impl].
- In the SRE book's version, product management sets the SLO and a neutral monitoring system measures actual uptime ✅[^risk].

So the human owner approves the number; the architect drafts the SLI specification and implementation and records them.

### The error budget and the policy that makes it a release gate
- The error budget is one minus the SLO: a 99.999% SLO leaves a 0.001% failure rate per quarter, and a problem that fails 0.0002% of queries spends 20% of it ✅[^risk].
- While measured uptime stays above the SLO, releases can go out; when violations exhaust the budget, releases are temporarily halted, and gentler options (slowing or rolling back releases) exist as the budget nears zero ✅[^risk].
- The workbook's example policy: if the service has spent its budget over the trailing four weeks, "we will halt all changes and releases other than P0 issues or security fixes until the service is back within its SLO" ✅[^ebp]. One incident that spends more than 20% of the four-week budget requires a postmortem with at least one P0 (top priority) action item ✅[^ebp]. Disagreements about the calculation or the actions go to the top technical executive ✅[^ebp]. Its non-goals say it is not a punishment for missing SLOs ✅[^ebp], and its background notes changes cause roughly 70% of outages ✅[^ebp].
- The error-budget approach only works once the organization commits to use the budget for decisions, written down as a policy ✅[^impl].

### Monitoring: golden signals, symptoms and burn-rate alerts
- The four golden signals are latency, traffic, errors and saturation; with only four metrics for a user-facing system, measure these ✅[^mon]. Track latency of successful and failed requests separately ✅[^mon]; many systems degrade before 100% saturation ✅[^mon]. Bucket request counts by latency to see the tail instead of a mean ✅[^mon].
- Monitoring answers "what's broken, and why?"; the what (symptom) and the why (cause) are different questions ✅[^mon]. Black-box monitoring tests behaviour as a user sees it; white-box monitoring reads metrics exposed by the system's internals ✅[^mon].
- Pages (alerts that wake a person) must be actionable, need intelligence to handle, and deserve urgency ✅[^mon].
- Alerting on SLOs is judged on precision, recall, detection time and reset time ✅[^alert]. **Burn rate** is how fast, relative to the SLO, the service consumes its budget; burn rate 1 spends exactly the whole budget by the end of the window ✅[^alert]. The workbook's starting point: page at 2% of the budget spent in 1 hour (burn rate 14.4) or 5% in 6 hours (burn rate 6), ticket at 10% in 3 days (burn rate 1), each with a short window 1/12 of the long one so the alert stops soon after errors end ✅[^alert].

### Observability requirements in the feature spec
- Spec Kit's spec template has mandatory Success Criteria that must be measurable and technology-agnostic, with examples like "Users can complete account creation in under 2 minutes" ✅[^spec]. It has no observability or SLO section; logging appears only as an example functional requirement ✅[^spec].
- The plan template's Technical Context has Performance Goals and Constraints fields, with examples such as `<200ms p95`, and does not mention metrics or monitoring ✅[^plan].

This doc's synthesis: the SLI **specification** fits a spec.md success criterion (technology-agnostic, user-facing), and the SLI **implementation** fits plan.md (metric names, log events, which requests count as valid). For each new user-facing operation, the plan says which SLO covers it (or proposes a new one for the owner to approve), which golden signals it emits, and which log events it writes and what they must not contain (`operations/structured-logging.md`). tasks.md then holds one task per instrumentation point, so the test-author can write a failing test for it.

### What can be checked before deploy
| Check | How | Catches | Misses |
|---|---|---|---|
| Alert rule files parse | `promtool check rules <file>` prints the parsed rules and exits 0, or prints an error and exits 1 ✅[^promrec] | a broken rule file | a rule that is valid but wrong |
| Alerts fire when they should | `promtool test rules test.yml` feeds synthetic input series and compares the alerts firing at each `eval_time` with `exp_alerts` ✅[^promtest] | a burn-rate threshold or window typo | real traffic shape, alert precision |
| Each SLI is instrumented | a test that drives the operation and asserts the counter or histogram moved; a script that greps each metric name in plan.md in code and rule files | a feature shipped without its SLI | a metric that counts the wrong events |
| SLO document complete | a script checks approvers, SLI implementation and a next-review date not in the past | stale or unapproved targets | whether the number suits users |
| Dashboards as code | a script checks one dashboard file per service with panels for the four signals | a service nobody can see | whether the dashboard helps in an incident |
| Budget gate | at release time, query the remaining budget and block non-exempt releases | releasing into a spent budget | the judgement of what is P0 or security |

Whether the target matches what users feel cannot be checked before deploy: the workbook checks SLOs against user-visible signals such as manually found outages and support tickets, reviewing roughly monthly at first and quarterly later ✅[^impl].

### Roles, documents and checks in a multi-agent build
The role assignment below is this doc's own synthesis for a multi-agent build, not something the cited sources prescribe; each row rests on the sourced facts in the subsections above.

| Practice | Owner (decides) | Applies it | Lives in | Automated check | Left to review |
|---|---|---|---|---|---|
| SLO target (SLI specification + number) | human owner (product owner); the workbook gives ownership to whoever trades velocity against reliability | architect drafts and records | architecture doc §1.2 and §10 scenario; SLO document | script: every §10 scenario names an SLO ID that exists; SLO doc has approvers and a future review date | is the number good enough for users |
| SLI implementation | architect | implementer emits; test-author asserts | feature plan.md, code | instrumentation test; metric names in plan.md found in code and rules | right events counted as good/valid |
| Error-budget policy | human owner and approvers; escalation to the top technical executive | orchestrator, as a release gate | policy document; the constitution states the principle | gate reads remaining budget and holds non-exempt release cards | whether a held change is really P0 or security |
| Burn-rate alerts | architect | implementer | alert rule files in the repo | `promtool check rules` and `promtool test rules` in CI | precision and recall once real traffic exists |
| Golden-signal dashboards | architect | implementer | dashboard files in the repo | script: file per service, four signals present | usefulness during an incident |
| Page only on symptoms | architect | reviewer | repo conventions for alerts | script: `severity: page` only on SLO burn-rate rules | is each page actionable |
| Feature observability requirements | architect | test-author, implementer, reviewer | spec.md success criteria; plan.md SLI implementation; tasks.md | script: every success criterion with a reliability or latency number maps to an SLO or SLI in plan.md | signals missing from the diff; personal data in logs |
| SLO review against users | human owner | qa | SLO document review date | script flags a past review date | support tickets and outages found by hand |
| Postmortem after a large incident | human owner | orchestrator opens the card | error-budget policy | script: one incident above 20% of the budget opens a postmortem card | quality of the root-cause analysis |

## Worked example
Feature 042 adds order checkout to a web shop. The product owner approves **SLO-CHK-1: 99.9% of valid checkout requests succeed over a rolling 30 days**. At about 1,000,000 valid requests per 30 days (about 1,389 per hour), the budget is 1,000 failed requests.

1. **Spec and architecture (architect, owner approves).** spec.md gets `SC-004: 99.9% of order submissions succeed, measured over any 30 days`. Architecture §1.2 lists "availability of checkout"; §10 scenario QS-07 names SLO-CHK-1 as its response measure. `slo/checkout.md` records the SLI implementation: server-side counter `checkout_requests_total{outcome}`, where 5xx responses and timeouts are bad and 4xx responses are not valid events (this project's choice).
2. **Plan and tasks.** plan.md lists the counter, a latency histogram `checkout_request_duration_seconds` (golden signal: latency) and the log event `checkout.completed` with a request id. tasks.md has one task per item.
3. **Tests first (test-author).** An integration test submits one good and one failing order and asserts the counter's `ok` and `error` series each grew by 1.
4. **Alert rule (implementer).** Following the workbook's expression shape ✅[^alert]:
   ```yaml
   groups:
   - name: slo-checkout
     rules:
     - alert: CheckoutErrorBudgetFastBurn
       expr: |
         job:slo_errors_per_request:ratio_rate1h{job="checkout"} > (14.4*0.001)
         and
         job:slo_errors_per_request:ratio_rate5m{job="checkout"} > (14.4*0.001)
       labels:
         severity: page
   ```
   A promtool unit test feeds both ratio series a constant 0.05 and expects the alert; a second test feeds 0.001 (burn rate 1) and expects none.
5. **CI gate (orchestrator).** `promtool check rules` exits 0, both rule tests pass, the instrumentation test passes, and the metric-name script finds all three names. The feature ships on day 0.
6. **Day 12, 14:00.** A bad deploy fails 5% of checkouts: burn rate 0.05 ÷ 0.001 = 50. The 5-minute ratio is above 1.44% at once; the 1-hour ratio passes 1.44% after about 17 minutes (5% × 17.3/60 ≈ 1.44%), so the page fires around 14:17. Rollback lands at 17:00: 3 h × 1,389 × 5% ≈ 208 failed requests, about 21% of the budget. That is above 20%, so the policy's outage rule applies and the orchestrator opens a postmortem card with a P0 action item ✅[^ebp].
7. **Day 25.** After a second, smaller incident on day 20 and normal background failures, the rolling 30-day count reaches 1,040 (measured 99.896%, below 99.9%). The budget is spent: the gate holds the next release card (feature 045, a coupon field), while a card labelled security passes once the human owner confirms the label ✅[^ebp].
8. **Day 28.** The P0 fix has cut background failures to about 5 a day, while older days with about 20 failures age out, so the count falls by about 15 a day: 1,040 − 3 × 15 = 995 ≤ 1,000. The service is back within its SLO and the gate releases feature 045.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Low-traffic service | One failed request produces a huge burn rate and a noisy page | Few requests per window; the workbook suggests synthetic traffic, combining services, client retries or a lower SLO ✅[^alert] |
| Service far more reliable than its SLO | Other services start to depend on that excess reliability | The book's lock-service example: it is kept to meet, not greatly exceed, its SLO, with planned outages when needed ✅[^slo] |
| Target copied from today's dashboard | The team must keep up whatever effort produced today's number | Current performance may rely on heroics ✅[^slo] |
| Fast errors hide inside a good latency SLI | Mean latency drops while users fail | Failed and successful latency must be tracked apart ✅[^mon] |
| Security fix while the budget is spent | It still ships | The example policy exempts P0 issues and security fixes ✅[^ebp] |
| Team reads the freeze as blame | Pressure to game the SLI | The example policy states it is not a punishment ✅[^ebp] |
| Spec says "fast" with no number | No SLI can be derived; the gap appears only in production | Spec Kit success criteria must be measurable ✅[^spec] |
| Older process models without an operations area | Operations work has no home in the lifecycle docs | SWEBOK v3 had no operations knowledge area; v4 added one (via public summary) ✅[^swebok] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| SLO number kept only in the SLO document, §10 names its ID | One canonical copy; reviews change one file | Architecture readers follow a link to see the number |
| SLO number written in arc42 §10 as well | Architecture doc reads alone | Two copies drift at the monthly review |
| Hard freeze when the budget is spent | Simple, checkable gate | Feature work stops; needs a human-run exemption path |
| Slow releases or roll back as the budget nears zero ✅[^risk] | Softer impact on roadmaps | Harder to automate; more judgement calls |
| Multiwindow burn-rate paging ✅[^alert] | High precision and fast reset | More rules to write and test |
| Paging on raw error-rate thresholds | Easy to write | Pages on blips that do not threaten the SLO |
| Black-box probes | See what users see ✅[^mon] | Miss imminent problems that retries hide ✅[^mon] |
| Many SLIs per service | Fine-grained view | Workbook advises five or fewer types; more dilutes attention ✅[^impl] |

## Takeaways
- An SLO is a product decision with an engineering measurement: the human owner approves the number, the architect writes the SLI ✅[^slo]. [rule-candidate]
- Keep the SLO number in one SLO document with approvers and a next-review date; arc42 §1.2 and §10 point to it by ID. [rule-candidate]
- Write the SLI specification as a measurable success criterion in spec.md and its implementation (metric names, valid events) in plan.md. [rule-candidate]
- Adopt a written error-budget policy before using the budget as a release gate; exempt only P0 and security fixes ✅[^ebp]. [rule-candidate]
- Page only on SLO burn rate (symptoms); send causes to dashboards and tickets ✅[^mon]. [rule-candidate]
- Keep alert rules in the repo and run `promtool check rules` and `promtool test rules` in CI ✅[^promtest]. [rule-candidate]
- Plan operations work (SLOs, instrumentation, alerts) inside the feature lifecycle, as SWEBOK v4 now treats operations as a knowledge area of its own ✅[^swebok].

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-07

## References
- [Service Level Objectives (SRE book, ch. 4)](https://sre.google/sre-book/service-level-objectives/) — Chris Jones, John Wilkes, Niall Murphy, Cody Smith; Google, 2016. Rank 1. Backs: Summary, Mental model, How it works (SLI/SLO/SLA, who defines them), Edge cases, Takeaways. [^slo]
- [Embracing Risk (SRE book, ch. 3)](https://sre.google/sre-book/embracing-risk/) — Marc Alvidrez; error-budget section by Mark Roth; Google, 2016. Rank 1. Backs: Problem, How it works (who defines, error budget), Trade-offs. [^risk]
- [Monitoring Distributed Systems (SRE book, ch. 6)](https://sre.google/sre-book/monitoring-distributed-systems/) — Rob Ewaschuk; Google, 2016. Rank 1. Backs: How it works (monitoring), Edge cases, Trade-offs, Takeaways. [^mon]
- [Implementing SLOs (SRE workbook, ch. 2)](https://sre.google/workbook/implementing-slos/) — Steven Thurgood, David Ferguson, with Alex Hidalgo and Betsy Beyer; Google, 2018. Rank 1. Backs: How it works (SLI ratio, specification vs implementation, SLO document, ownership, review cadence), Trade-offs. [^impl]
- [Example Error Budget Policy (SRE workbook, appendix)](https://sre.google/workbook/error-budget-policy/) — Steven Thurgood; Google, 2018. Rank 1. Backs: Summary, How it works (release gate), Worked example, Edge cases, Takeaways. [^ebp]
- [Alerting on SLOs (SRE workbook, ch. 5)](https://sre.google/workbook/alerting-on-slos/) — Google, 2018. Rank 1. Backs: How it works (burn rate), Worked example, Edge cases, Trade-offs. [^alert]
- [arc42 section 1: Introduction and Goals](https://docs.arc42.org/section-1/) — arc42 (Gernot Starke, Peter Hruschka), living. Rank 1. Backs: How it works (where SLOs live). [^arc1]
- [arc42 section 10: Quality Requirements](https://docs.arc42.org/section-10/) — arc42 (Gernot Starke, Peter Hruschka), living. Rank 1. Backs: How it works (where SLOs live), Takeaways. [^arc10]
- [Spec Kit spec template](https://github.com/github/spec-kit/blob/main/templates/spec-template.md) — GitHub, living. Rank 1. Backs: How it works (observability in the spec), Edge cases, Takeaways. [^spec]
- [Spec Kit plan template](https://github.com/github/spec-kit/blob/main/templates/plan-template.md) — GitHub, living. Rank 1. Backs: How it works (observability in the spec). [^plan]
- [Unit testing for rules](https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/) — Prometheus project, living. Rank 1. Backs: How it works (pre-deploy checks), Takeaways. [^promtest]
- [Defining recording rules (syntax-checking rules)](https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/) — Prometheus project, living. Rank 1. Backs: How it works (pre-deploy checks). [^promrec]
- [Software Engineering Body of Knowledge](https://en.wikipedia.org/wiki/Software_Engineering_Body_of_Knowledge) — Wikipedia, living. Rank 5. Backs: Problem, Edge cases, Takeaways (SWEBOK v4 knowledge areas, via public summary). [^swebok]

## Related
- `operations/structured-logging.md` — event names, correlation fields and redaction for the log events a plan lists.
- `performance/fundamentals/latency-percentiles-and-tail.md` — percentiles, tails and fan-out behind latency SLIs.
- `performance/fundamentals/queueing-and-littles-law.md` — why latency rises before saturation reaches 100%.
- `ai-agents/spec-driven-development-deep-dive.md` — the Spec Kit pipeline and which document layer wins on conflict.
- `software-engineering/project-foundation-documents.md` — constitution, arc42 and ADRs as documents.
- `software-engineering/testable-requirements.md` — making success criteria measurable and traceable to tests.
- `software-engineering/delivery-release-and-configuration.md` — the CI gate and release management the budget gate plugs into.
- `software-engineering/test-strategy.md` — where instrumentation tests sit among the test levels.

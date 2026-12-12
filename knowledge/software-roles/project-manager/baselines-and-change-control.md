---
schema: knowledge-doc/v1
type: reference
topic: software-roles/project-manager
status: verified
applies-to: ["Functional Standards common glossary, updated 2024-09-26", "NISTA Gate 2 review workbook, updated 2026-08-20", "Victorian Government TAFE toolkit pages, updated 2024-09-18 and 2025-12-31", "GAO-08-925 (2008)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [project-manager, baseline, rebaselining, change-control, change-request, tolerance, gate-review, gao, software-roles]
derived-from: [software-roles/project-manager/project-risk-and-baselines-deep-dive.md]
ranked-sources: true
---

# Project baselines, tolerances and change control: definitions, steps and rules

## Summary
**TL;DR:** A baseline is the basis that progress is compared with, such as a schedule, cost or scope baseline ✅[^gloss]; a tolerance is how far the work may deviate from the plan's target without escalating to the next level of management ✅[^gloss]. Changes to scope, budget and schedule go through a change control process, which the Victorian Government's toolkit says you should develop and implement ✅[^vicchg]. GAO (the US Government Accountability Office) lists five practices for a rebaselining policy, the first being that it should require valid reasons for a new baseline ✅[^gao].
**Use this when:** you need the exact definition of a baseline or tolerance, the steps of a change-control process, the elements of a rebaselining policy, or the strength (must, should, will) of each rule as its source states it.
**Not this doc:** setting up and reviewing a risk register → [build-and-maintain-a-risk-register.md](build-and-maintain-a-risk-register.md); PRINCE2's tolerances and management by exception → [practices-and-artifacts.md](practices-and-artifacts.md) (Lookup notes).

## Scope
- **Covered:** the UK functional standards glossary's definitions; what NISTA's (National Infrastructure and Service Transformation Authority) Gate 2 review workbook expects of baselines; the Victorian Government's example change-control process for TAFE (Technical and Further Education institute) building projects; GAO report GAO-08-925 (2008) on rebaselining US federal IT projects.
- **Analogy:** a baseline is the zero mark on a bathroom scale set on the first day of a diet. Re-baselining is re-zeroing the scale. Done once because the scale was wrong, it helps; done every week, the scale always shows no weight gained. GAO describes the same effect: rebaselining resets the measurement of cost growth to zero ✅[^gao]. The concrete artifacts are the change request form and the change control log in the change-control steps table.
- **Modal column:** the source's own verb. In UK functional standards, "shall" denotes a mandatory requirement and "should" an advisory recommendation ✅[^gloss]; that convention belongs to the standards, not to the Victorian or GAO texts.
- **Not covered:** no Project Management Institute (PMI) material: PMI's pages, including the PMBOK Guide (Project Management Body of Knowledge), could not be fetched, so PMI's baseline and change-control terms are not used. The clause text of GovS 002, the UK Project Delivery Functional Standard, was not saved. Earned value analysis is not covered.

## Catalog

### Terms
| Term | Definition | Source |
|---|---|---|
| Baseline | A measurement, calculation or location used as a basis for comparison; in project delivery, baselines typically apply to plans and to data about the solution, e.g. schedule, cost, requirements or design baselines ✅[^gloss] | Glossary |
| Baseline (GAO) | A project's cost, schedule and performance goals ✅[^gao] | GAO |
| Rebaselining | Modifying those goals to reflect new circumstances ✅[^gao] | GAO |
| Tolerance | The permissible deviation above and below a plan's target for time and cost without escalating the deviation to the next level of management; there can also be tolerances for quality, scope, benefit and risk, applied at project, stage and team levels ✅[^gloss] | Glossary |
| Risk tolerance | A threshold of risk exposure that, with appropriate approvals, can be exceeded, but which when exceeded will trigger some form of response, such as reporting to senior management ✅[^gloss] | Glossary |
| Change control | The process through which all requests to change the scope, timeframes and cost of the project outlined in the contractual documentation are captured, evaluated, and then approved, rejected or deferred ✅[^vicchg] | Victorian toolkit |
| Issue | A relevant event that has happened, was not planned and requires management action; a change request is one kind ✅[^gloss] | Glossary |

### Baselines a gate review expects (NISTA Gate 2)
| Baseline | What the workbook says | Modal |
|---|---|---|
| Scope | Every business case and Project Execution Document should include a section on scope, which should be baselined and reviewed at each stage gate ✅[^gate2] | should |
| Schedule | Should be baselined at each business case stage; changes to the baseline should be reflected in the project's costs and benefits ✅[^gate2] | should |
| Cost | Evidence: an appropriate cost baseline including an assured, resource-loaded schedule that shows cost by component of the work breakdown structure ✅[^gate2] | evidence example |
| Reporting | Evidence: a plan for reporting on the baseline elements cost, schedule, risk and scope ✅[^gate2] | evidence example |
| Risk register | Among the documents suggested for review: a RAID (risks, assumptions, issues and dependencies) log whose risk register is baselined at each gate, with updates showing changes since the last gate ✅[^gate2] | suggested document |

### Change-control steps (Victorian toolkit's example process)
"Program" in these pages is the Australian word for the schedule (this doc's gloss).

| # | Step | What the toolkit says | Modal |
|---|---|---|---|
| 1 | Complete the change request form | The form should identify the options for proceeding, with both costs and potential benefits, and any impact on the planned program or resource assignments clearly identified ✅[^vicchg] | should |
| 2 | Log the request | All change requests should be logged as the forms are formally submitted, creating a central tracker; a simple spreadsheet is suitable ✅[^vicchg] | should |
| 3 | Assign for analysis | Requests will require investigation and analysis of whether the change is required, its impacts and any viable alternatives; generally the project director performs this role. At the end of this step, a decision may be reached to reject the request ✅[^vicchg] | will; may |
| 4 | Decide or recommend | Decisions or recommendations will be made in accordance with the project governance structure; some changes may be cancelled or deferred ✅[^vicchg] | will; may |
| 5 | Obtain the approvals | From approving bodies that fall in line with the governance structure for the project's size and complexity ✅[^vicchg]. Whether every change needs formal approval: see Lookup notes | see Lookup notes |
| 6 | Log the action, communicate the decision | The log should be updated with the decision and the decision formally communicated to the requester and other interested parties; the log should be maintained on an ongoing basis and reviewed on an established basis, e.g. weekly ✅[^vicchg] | should |
| 7 | Update plans and budgets | Once changes are approved, the program, project budget and other relevant documentation should be revised to show the change's impact ✅[^vicchg] | should |

### Rules for baselines and change
| Rule | Source | Modal |
|---|---|---|
| You should develop and implement a change control process to help ensure changes to scope, budget and program are formally documented, tracked and approved before the project deviates from the contract ✅[^vicchg] | Victorian toolkit | should |
| The process, templates and forms should be set up during project definition, funding and approvals, with all relevant stakeholders ✅[^vicchg] | Victorian toolkit | should |
| The process should be applicable to all change requests, including to scope, budget and program ✅[^vicchg] | Victorian toolkit | should |
| Effective management of a formally established change control process "will help ensure" that work is not undertaken on unplanned tasks and modifications are not made to approved outputs without an approved change request ✅[^vicchg] | Victorian toolkit | will help ensure |
| Uncontrolled changes may lead to an increase in project costs, user dissatisfaction, alteration of the overall quality and significant delays in the program ✅[^vicchg] | Victorian toolkit | may |
| The purpose of rebaselining is to ensure that project managers have realistic benchmarks for tracking the project's status ✅[^gao] | GAO | none |
| Rebaselining can be done for valid reasons, such as changes in a project's objectives, scope, requirements or funding stream, but can also be used to mask cost overruns and schedule delays ✅[^gao] | GAO | can |

### GAO's five rebaselining practices
From GAO's draft Cost Assessment Guide, as GAO-08-925 lists them; each is something "a rebaselining policy should" do ✅[^gao].

| # | Practice | The policy should |
|---|---|---|
| 1 | Describe reasons when a rebaseline is warranted | Require valid reasons, such as the baseline no longer being useful as a management tool (e.g. cost or schedule variances so high they lose meaning, or a significantly changed scope) ✅[^gao] |
| 2 | Describe the process for developing a new baseline | Describe developing a new cost estimate and a new plan detailing the scope of the remaining work, with schedule and resource allocation ✅[^gao] |
| 3 | Require validating the new baseline | Identify who can validate the new baseline and how ✅[^gao] |
| 4 | Require management review | Identify the authority that decides whether the rebaseline is warranted and the plan acceptable, and the decision criteria it uses ✅[^gao] |
| 5 | Require that the process is documented | Document the decisions, and require an explanation of why the current plan is no longer feasible, the problems that led to the need for a new plan, and the measures in place to prevent recurrence ✅[^gao] |

### Warning signs that a programme may need rebaselining (GAO's cost guide)
| Indicator | Example ✅[^gao] |
|---|---|
| Cost | A significant difference between the estimated cost to complete and the budget for remaining work |
| Schedule | Unrealistic activity durations |
| Project execution risk | A risk management analysis that shows significant changes in risk levels |
| Data accuracy | Frequent or significant current or retroactive changes |

## Lookup notes
- **⚖️ open conflict: does every change need formal approval?** NISTA's Gate 2 workbook (Rank 1), in its evidence for reviewing approved programme, project and business case structures at each gate: any changes must have gone through formal change controls ✅[^gate2]. The Victorian toolkit (Rank 1), step 5: in most cases you will require formal approvals before the change is instructed, especially for larger and more complex change requests ✅[^vicchg]. The two speak of different things (approved structures at a gate review, versus change requests under a works contract), and this doc takes no side.
- **Gate 2's evidence is indicative.** The workbook says its topics and evidence examples should be regarded as indicative and not prescriptive ✅[^gate2], so its "must" and "should" sit inside guidance for reviewers, not a standard's clause.
- **Within tolerance, no escalation.** The glossary defines tolerance as the deviation allowed without escalating to the next level of management ✅[^gloss]; for risk, exceeding the risk tolerance triggers a response ✅[^gloss]. Neither definition names re-baselining as the response to a deviation.
- **GAO's figures are US federal IT, 2008.** GAO estimated that 48 percent of major federal IT projects had been rebaselined, and about 51 percent of those two or more times; after rebaselining, the US Coast Guard's Rescue 21 system was projected to have cost increases of 184 percent and schedule delays of 5 years ✅[^gao]. GAO gives Rescue 21 as an example of significant cost and schedule changes after rebaselining ✅[^gao], not as a rebaseline that hid them.
- **What GAO blamed.** In US Department of Defense programmes, GAO found that the then-existing reporting requirements gave Congress limited oversight information, because rebaselining shortens the reported period of performance and resets the measurement of cost growth to zero ✅[^gao]. Congress then established an "original baseline estimate", which is now required, along with the current baseline, in reporting program cost growth ✅[^gao]. GAO concluded that without specific and comprehensive policies, new baselines may be inaccurate and fail to provide the necessary transparency to agency officials, the Office of Management and Budget (OMB) and other oversight organizations ✅[^gao].
- **The Victorian process is written for building works.** It assumes a works contract, a contractor, specialised consultants and a project director ✅[^vicchg]; map those to your own contract and governance before copying the steps.

## Takeaways
- Baseline scope, schedule and cost, and report against them; Gate 2 expects scope and schedule baselines at each stage. [rule-candidate]
- Route every change request through one logged process; the Victorian toolkit says the process should apply to all change requests.
- Re-baseline only under a written policy with GAO's five elements, and keep the original baseline in reports beside the current one. [rule-candidate]
- Quote the verb: change control "will help ensure" work stays planned; it does not guarantee it.

## Verification status
- Verified: 50 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Functional Standards Common Glossary](https://www.gov.uk/government/publications/functional-standards-common-glossary/functional-standards-common-glossary) — Cabinet Office, 2024. Rank 1. Backs: baseline, tolerance, risk tolerance, issue, shall and should. [^gloss]
- [Gate Review 2: Delivery Strategy](https://www.gov.uk/government/publications/gate-review-2-delivery-strategy/gate-2-review-delivery-strategy) — National Infrastructure and Service Transformation Authority (NISTA), 2026. Rank 1. Backs: scope, schedule and cost baselines, reporting plan, RAID log, formal change control, indicative evidence. [^gate2]
- [TAFE toolkit: managing project scope and change](https://www.vic.gov.au/tafe-toolkit-managing-project-scope-and-change) — Victorian Government, 2024. Rank 1. Backs: change control definition, seven steps, rules, harm of uncontrolled change, approval side of the conflict. [^vicchg]
- [GAO-08-925: Agencies Need to Establish Comprehensive Policies to Address Changes to Projects' Cost, Schedule, and Performance Goals](https://www.gao.gov/assets/a279194.html) — US Government Accountability Office, 2008. Rank 4. Backs: baseline and rebaselining, purpose, misuse, five practices, warning signs, survey figures, Rescue 21, oversight finding, original baseline. [^gao]
- `knowledge/software-roles/project-manager/project-risk-and-baselines-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/project-risk-and-pmi-2026-12-09/report.md` — the run report: judge warnings and what was left out for want of a source (all PMI material, GovS 002's clauses).

## Related
- [project-risk-and-baselines-deep-dive.md](project-risk-and-baselines-deep-dive.md) — the full investigation, with the risk cycle and misconceptions.
- [build-and-maintain-a-risk-register.md](build-and-maintain-a-risk-register.md) — the risk register, step by step.
- [practices-and-artifacts.md](practices-and-artifacts.md) — planning before scheduling, PRINCE2 tolerances, status reporting.
- [role-and-accountabilities.md](role-and-accountabilities.md) — who decides what among the delivery roles.
- [Project manager subtopic](index.md) and [Software delivery roles](../index.md).
- [Product owner](../product-owner/index.md) — the product side of scope and priority decisions.
- [Scrum master](../scrum-master/index.md) — Scrum's events and artifacts, the agile counterpart of these controls.

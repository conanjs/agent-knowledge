---
schema: deep-dive/v1
topic: software-roles/project-manager
status: verified
applies-to: ["HM Treasury Orange Book, principles and concepts page updated 2026-11-18 (builds on the 2020 version)", "Functional Standards common glossary, updated 2024-09-26", "GovS 002 Project Delivery Functional Standard v2.1 (2025-09-17), publication page only", "NISTA Gate 2 review workbook, updated 2026-08-20", "Charity Commission CC26, updated 2026-09-16", "Victorian Government TAFE toolkit pages, updated 2024-09-18 and 2025-12-31", "GAO-08-925 (2008)"]
last-updated: 2026-12-09
last-verified: 2026-12-09
synthesized-into:
  - { path: software-roles/project-manager/build-and-maintain-a-risk-register.md, on: 2026-12-09 }
  - { path: software-roles/project-manager/baselines-and-change-control.md, on: 2026-12-09 }
tags: [project-manager, risk-management, risk-register, risk-appetite, likelihood, impact, heat-map, risk-treatment, opportunity, baseline, rebaselining, change-control, tolerance, orange-book, govs-002, gate-review, software-roles]
ranked-sources: true
---

# Project risk registers, baselines and change control: how they work, the rules, and the misconceptions

## Summary
**TL;DR:** A project risk register records each risk as a cause, an event and its consequences, rates it by likelihood and consequence, and records the chosen treatment, who owns it and when it is reviewed. UK Government guidance makes this a cycle: identify, assess, treat, monitor and report, with risks that can be positive (opportunities) as well as negative. A baseline is the fixed plan that progress is compared against. Changes to it go through change control, and a new baseline is set only for a valid reason, under a documented policy, because re-baselining can hide overruns.
**Use this when:** you set up or review a project risk register, choose a scoring scale or treatment, decide how often to review risks, set a scope, schedule or cost baseline, run change requests, or have to answer "just re-baseline it", "the register is only for the auditors" or "risk means threats".
**Depth:** risk vocabulary from the UK functional standards glossary and the Orange Book; the risk cycle step by step (set-up, identification, statement, analysis, evaluation, treatment, ownership, monitoring and reporting); a 1-to-5 scoring scale and heat map with a worked score; baselines, a seven-step change-control process and a re-baselining policy; three misconceptions with their harm and what to do instead; and the conflicts between the sources.

**Sources note (what was and was not read):** every page of the Project Management Institute (PMI) refused the fetch tool, and the archived copies on the Wayback Machine answered "too many requests" (HTTP 429) throughout the run. So this doc has **no PMI material**: not the PMBOK Guide's principles and performance domains, the Talent Triangle, the Agile Practice Guide's team roles, or PMI's names for risk responses. The text of GovS 002 (the Project Delivery Functional Standard), the Teal Book chapters and ISO 31000's own pages could not be saved either. GovS 002 is used only through its publication page and the shared glossary. The PMBOK edition facts already in the knowledge base are in [project-manager-deep-dive.md](project-manager-deep-dive.md).

## 1. Mental model

**The problem.** A project runs on forecasts: what it will cost, when it will finish, what it will deliver. Forecasts go wrong. The National Audit Office (NAO, the UK's public spending auditor) states that government programmes often take longer and cost more than planned and do not deliver their intended aims, with significant and high-profile consequences ✅[^nao]. Risk management and baseline control are the two tools for this. The first looks forward, at what might happen. The second looks back, at how far the project has drifted from what was agreed.

**The thesis.** HM Treasury's Orange Book says risk management must be an integral part of informed decision-making, from policy or project inception through implementation. It also says public sector organisations cannot be risk averse and be successful. A risk is "the effect of uncertainty on objectives" ✅[^gloss], and its consequences can have positive or negative effects on objectives ✅[^ob]. So the definition takes in opportunities as well as threats (see `## 6.3`).

**Analogy** (this doc's own, not a source's): a ship's navigator. The baseline is the course plotted before leaving port. The risk register is the chart of rocks, currents and favourable winds ahead, each with a note on what the crew will do about it. Change control decides when the course itself may be re-plotted. A navigator who redraws the plotted course every time the ship drifts can always report being "on course", which is exactly the failure in `## 6.2`.

**Scope.** This doc covers one project's risk register, baselines and change control. The guidance comes from the UK Government (HM Treasury, the Cabinet Office functional standards, and the National Infrastructure and Service Transformation Authority, NISTA), the Charity Commission for England and Wales, the Victorian Government in Australia, and the US Government Accountability Office (GAO). The Orange Book applies to all UK government departments and arm's length public bodies. Its principles are written for boards, so this doc applies them at project level only where the Orange Book itself mentions projects: it says opportunity and risk should be part of evaluating options and delivering programmes, projects or policy initiatives ✅[^ob]. Who owns risk among the project roles, and PRINCE2's tolerances and exceptions, are in [role-and-accountabilities.md](role-and-accountabilities.md) and [project-manager-deep-dive.md](project-manager-deep-dive.md).

## 2. Concept architecture

### 2.1 Risk vocabulary
- **Risk:** expressed in terms of causes, potential events and their consequences. A cause can give rise to risk alone or with others; an event is an occurrence or a change of circumstances, including something expected that does not happen ✅[^ob].
- **Issue:** a relevant event that has happened, was not planned and requires management action. It can be a problem, a benefit, a query, a concern, a change request or a risk that has occurred ✅[^gloss].
- **Level of risk:** based on the likelihood of the risk occurring and the consequences should the event happen. Likelihood may be stated in general terms or mathematically, as a probability or a frequency over a period ✅[^ob].
- **Risk appetite and risk tolerance:** appetite is the amount of risk the organisation is willing to carry; the two official wordings differ (`## 6.8`). Risk tolerance is a threshold of risk exposure that can be exceeded with approvals, but triggers a response, such as reporting to senior management, when exceeded ✅[^gloss].
- **Risk owner:** in the Orange Book's three lines model, management in the "first line role" own the risks and carry out the response through day-to-day internal controls and corrective actions ✅[^ob].
- **Risk register:** a document that identifies, analyses and evaluates project risks and presents treatment options ✅[^vicrisk].

### 2.2 Baseline vocabulary
- **Baseline:** a measurement, calculation or location used as a basis for comparison. In project delivery, baselines typically apply to plans and to data about the solution, for example a schedule, cost, requirements or design baseline ✅[^gloss].
- **Tolerance:** the permissible deviation above and below a plan's target for time and cost before the deviation is escalated to the next level of management. There can also be tolerances for quality, scope, benefit and risk, at project, stage and team levels ✅[^gloss].
- **Change control:** the process through which every request to change the project's scope, timeframes and cost outlined in the contractual documentation is captured, evaluated, and then approved, rejected or deferred ✅[^vicchg].

### 2.3 How the parts relate
A risk that has occurred, and a change request, are both kinds of issue ✅[^gloss]. A request to change scope, timeframes or cost is decided through change control, and progress is measured against the baselines, with tolerances setting how far it may drift before escalation (`## 2.2`). The RAID log that ties these registers together is shown in `## 4.3`.

## 3. How it works

The Orange Book's main principle D: risk management processes shall include identification and assessment, the selection and implementation of treatment options, monitoring, and reporting. It adds that, although these processes are often presented as sequential, in practice they are iterative ✅[^ob]. The steps below follow that order.

### 3.1 Set up the register early
The Victorian Government's toolkit says you should establish a risk register when defining the project and applying for funding and approvals, which can be updated and reviewed at regular intervals. It suggests workshops with key project stakeholders to develop it. On a project with contractors and consultants, the project manager (or equivalent) should make sure the register is consolidated and maintained through the whole of delivery and the defects liability period ✅[^vicrisk].

### 3.2 Identify risks
- **Who:** the Charity Commission says identification is best done by involving those with a detailed knowledge of how the organisation operates, and that internal workshops with management, staff and volunteers are often used ✅[^cc26]. NISTA's Gate 2 workbook expects project risks to be identified through engagement with stakeholders ✅[^gate2].
- **What to look at:** the Orange Book says identification should consider, among other factors, changes in the external and internal context, uncertainties and assumptions within plans, indicators of emerging risks, and any potential biases and beliefs of those involved. Risks should be identified whether or not their sources are under the organisation's direct control ✅[^ob].
- **How to state a risk:** state it as cause, event and consequence (`## 2.1`). The Orange Book warns against stating consequences as the risks themselves, and against stating a risk as the converse of an objective ✅[^ob].

### 3.3 Analyse: likelihood and consequence
The Orange Book says risk analysis should use a common set of risk criteria, so that the level of risk is defined consistently from likelihood and consequence. Analysis can be qualitative, quantitative or both. When assigning a consequence rating, the rating for the highest, most credible worst-case scenario should be assigned ✅[^ob]. The Charity Commission's guidance gives one scheme: score likelihood and impact from 1 to 5 each, then combine them (`## 5.2`, worked in `## 4.1`) ✅[^cc26].

### 3.4 Evaluate and choose a treatment
Risk evaluation should compare the results of the analysis with the organisation's risk appetite, to decide where and what additional action is required. The Orange Book's options may involve one or more of: avoiding the risk, taking or increasing it to pursue an opportunity, retaining it by informed decision, changing the likelihood, changing the consequences, or sharing it. Choosing among them means balancing the potential benefits against the costs, efforts or disadvantages of the proposed actions ✅[^ob].

### 3.5 Specify the treatment and its owner
For each chosen treatment, the Orange Book says the organisation should specify how it will be implemented, including the proposed actions, those accountable and responsible for approving and implementing it, the resources required, early warning indicators, when actions are expected to be undertaken and completed, and the basis for routine reporting and monitoring ✅[^ob]. The Victorian toolkit says the register should be shared between project stakeholders, so that they understand their responsibilities and the mitigation actions required ✅[^vicrisk].

### 3.6 Monitor, review and report
- The outcome of risk evaluation should be recorded, communicated and validated, and regularly reviewed and revised as the risks change. Monitoring should take place before, during and after a treatment is implemented, to show whether the risk profile is changing and whether controls work as intended ✅[^ob].
- The Victorian toolkit says project risk reporting should track the identified risks and any change in their likelihood or consequence, and identify new risks and whether a treatment or tolerance needs refining or escalating ✅[^vicrisk].
- How often: the Orange Book sets no fixed interval for individual risks. The board should agree how often it reviews management's response to the principal risks, and the risk management framework itself should be reviewed at least annually ✅[^ob]. The intervals other sources give are in `## 6.8`.

### 3.7 Set the baselines
NISTA's Gate 2 workbook says every business case and Project Execution Document should include a section on scope, which should be baselined and reviewed at each stage gate. The schedule should be baselined at each business case stage, and changes to that baseline should be reflected in the project's costs and benefits. It lists as evidence a cost baseline that includes an assured, resource-loaded schedule showing cost by work breakdown structure component, and a plan for reporting on the baseline elements cost, schedule, risk and scope. The workbook calls its evidence examples indicative, not prescriptive ✅[^gate2].

### 3.8 Run change control
The Victorian toolkit says you should develop and implement a change control process, so that changes to scope, budget and programme (schedule) are formally documented, tracked and approved before the project deviates from the contract. Its example process has seven steps ✅[^vicchg]:
1. The person who initiates the change completes a change request form, which identifies the options for proceeding, with costs, potential benefits and any impact on the schedule or resources.
2. Every change request is logged when it is submitted, which creates a central tracker; a simple spreadsheet is suitable.
3. The request is analysed for need, impact and alternatives, generally by the project director; it may be rejected at this step.
4. A decision or recommendation is made according to the project's governance structure; some changes may be cancelled or deferred.
5. The approvals are obtained from the approving bodies that the governance structure sets for the project's size and complexity. (Whether every change needs formal approval is an open conflict, `## 6.8`.)
6. The log is updated with the decision, the decision is communicated, and the log is reviewed on an established basis, for example weekly.
7. After approval, the schedule, budget and other documents are revised to show the change's impact.

### 3.9 Handle variance, and re-baseline only by policy
A deviation within tolerance stays at the current level; beyond it, it is escalated ✅[^gloss]. GAO states that the purpose of rebaselining is to give project managers realistic benchmarks for tracking the project's status. GAO's cost guide lists warning signs that a programme may need rebaselining, including unrealistic activity durations and a risk analysis that shows significant changes in risk levels. A rebaselining policy should require a valid reason, such as the baseline no longer being useful as a management tool ✅[^gao]. The full policy is in `## 5.5`, and the harm of skipping it in `## 6.2`.

## 4. Worked examples

### 4.1 Scoring a risk on the Charity Commission heat map
The Charity Commission's register template shows a risk "lack of return/diversity of investment portfolio" with likelihood "probable (4)", impact "major (4)" and an overall or gross risk of "high (20)". Its heat map scores a risk as xy+y, where x is likelihood and y is impact: 4 × 4 + 4 = 20, the value in the heat map's cell for Probable (4) and Major (4). A score of 15 or more falls in the red band. The template then records the control procedures (an investment policy set by trustees, written instructions to an authorised adviser, quarterly reviews), a retained or "net" risk of medium, the monitoring process, the people responsible, the further action required and a quarterly date of review ✅[^cc26].

### 4.2 A re-baseline that hid the size of the change
GAO estimated that 48 percent of the US federal government's major IT projects had been rebaselined, and that about 51 percent of those had been rebaselined two or more times. Its example is the US Coast Guard's Rescue 21 system, projected to have cost increases of 184 percent and schedule delays of 5 years after rebaselining ✅[^gao].

### 4.3 A gate review's RAID log
At NISTA's Gate 2, the documents the workbook suggests for review include a RAID log whose risk register categorises risks by the five-case business case model and is baselined at each gate, with updates showing the changes since the last gate. Each register should show which level of the project structure an item relates to, and whether it has been included in Project Board reporting or escalated ✅[^gate2].

## 5. Reference & invariants

### 5.1 How strong the rules are
- The Orange Book's main principles are mandatory requirements that the board shall consider; its supporting principles are advisory; departures may be justified if good risk management is achieved by other means ✅[^ob].
- In the UK functional standards, "shall" denotes a mandatory requirement and "should" an advisory recommendation ✅[^gloss].
- GovS 002, the Project Delivery Functional Standard, is the approved reference for all UK government departments and arm's length bodies, and one of its eight main elements is "planning and control practices". Its version 2.1 was published on 17 September 2025 ✅[^govs002]. Its clause text was not saved, so none of its "shall" statements are quoted here.

### 5.2 A 1-to-5 scoring scale and heat map (Charity Commission CC26)
The Charity Commission's scales ✅[^cc26]:

| Score | Likelihood descriptor | Impact descriptor |
|---|---|---|
| 1 | Remote: may only occur in exceptional circumstances | Insignificant |
| 2 | Unlikely | Minor |
| 3 | Possible | Moderate |
| 4 | Probable | Major |
| 5 | Highly probable: expected to occur frequently and in most circumstances | Extreme/Catastrophic |

Score = xy+y (x likelihood, y impact), which gives extra emphasis to impact; the Commission's earlier method multiplied impact by likelihood, giving them equal weight. The colour bands are red for 15 or more, yellow for 8 to 14, and blue or green for 7 or less, and the Commission notes that risk scoring often involves a degree of judgement or subjectivity ✅[^cc26].

### 5.3 What a register entry holds
| Field | Source |
|---|---|
| Risk identified; likelihood (score); severity of impact (score); gross risk; control procedure; net risk; monitoring process; responsibility; further action required; date of review | Charity Commission template ✅[^cc26] |
| Risk title and status; risk rating; description; proposed treatment (what the project manager typically reports for each risk) | Victorian toolkit ✅[^vicrisk] |
| For each treatment: rationale, proposed actions, who is accountable and responsible, resources (including contingencies), performance measures and early warning indicators, constraints, timing, reporting basis | Orange Book D8 ✅[^ob] |

### 5.4 Treatment options
| Orange Book D6 (the governing list) ✅[^ob] | Charity Commission's examples ✅[^cc26] |
|---|---|
| avoid; take or increase to pursue an opportunity; retain by informed decision; change the likelihood; change the consequences (including contingency plans); share | avoid by ending the activity; transfer to a third party; share; limit exposure; reduce by control procedures; insure; accept as unlikely or low impact and review annually |

### 5.5 Rebaselining policy (GAO's five practices)
A rebaselining policy should ✅[^gao]:
1. require valid reasons, such as the baseline no longer being useful as a management tool;
2. describe how the new baseline is developed: a new cost estimate and a plan for the remaining work;
3. identify who validates the new baseline and how;
4. identify the authority that decides whether the rebaseline is warranted, and its decision criteria;
5. document the decision, including why the current plan is no longer feasible, the problems that led to it, and the measures to prevent them recurring.

### 5.6 Rules for baselines and change
- You should develop and implement a change control process, set up during project definition, funding and approvals, and apply it to all change requests, including to scope, budget and schedule. Effective management of a formal change control process will help ensure that work is not done on unplanned tasks and approved outputs are not modified without an approved change request ✅[^vicchg].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "a risk register is kept for compliance and rarely reviewed"
- **What is wrong:** the Orange Book says the outcome of risk evaluation should be regularly reviewed and revised as the risks change ✅[^ob], and the Charity Commission says risk management is not a one-off event ✅[^cc26]. Compliance obligations are real: Victorian TAFEs (Technical and Further Education institutes) must attest compliance with the state's financial management requirements every year. The same toolkit still asks for the register to be maintained throughout delivery ✅[^vicrisk].
- **Harm:** the Orange Book says risks can crystallise quickly, which is why boards should have clear processes and agreed triggers for raising significant issues faster ✅[^ob]. None of the saved sources measures the damage done by an unreviewed register.
- **Do instead:** review the register at intervals your governance agrees, track changes in likelihood and consequence, add new risks, and escalate what exceeds tolerance (`## 3.6`).

### 6.2 Misconception: "re-baselining is how to deal with variance"
- **What is wrong:** GAO says rebaselining can be done for valid reasons, such as changes in a project's objectives, scope, requirements or funding, but can also be used to mask cost overruns and schedule delays ✅[^gao]. Variance within tolerance is managed at the current level, and variance beyond it is escalated ✅[^gloss].
- **Harm:** in a review of US Department of Defense programmes, GAO found that rebaselining shortens the reported period of performance and resets the measurement of cost growth to zero, which left Congress with limited oversight information. GAO concluded that without specific and comprehensive policies, new baselines may be inaccurate and fail to give transparency to agency officials, the Office of Management and Budget (OMB) and other oversight bodies ✅[^gao].
- **Do instead:** re-baseline only under the policy in `## 5.5`. Keep the original baseline in reporting: Congress established an "original baseline estimate" that is now required, along with the current baseline, in reporting cost growth ✅[^gao].

### 6.3 Misconception: "risk management only covers threats"
- **What is wrong:** the Orange Book defines a risk's consequences as able to have positive or negative effects on objectives, lists taking or increasing a risk to pursue an opportunity as a treatment option, and says even seemingly insignificant risks can cause great damage or create significant opportunity ✅[^ob].
- **Harm:** the Orange Book says public sector organisations cannot be risk averse and be successful ✅[^ob]. The Charity Commission gives a concrete case: without a reserves policy that ensures adequate funds, a charity may not be able to take advantage of technological change ✅[^cc26].
- **Do instead:** identify upside consequences alongside downside ones, and consider the "take or increase" option at evaluation (`## 3.4`). PMI's names for opportunity responses could not be confirmed (see `## 6.8`).

### 6.4 Pitfall: risks stated as symptoms or as failed objectives
The Orange Book warns against stating the consequences as the risks themselves, which identifies the symptoms without their causes, and against stating a risk as simply the converse of an objective ✅[^ob]. For example (this doc's own), "we miss the go-live date" is the converse of an objective, not a risk statement.

### 6.5 Pitfall: optimistic forecasts
Flyvbjerg names inaccurate forecasts of cost, demand and other impacts as a major source of project risk, and explains them by optimism bias and strategic misrepresentation. His remedy, reference class forecasting, bases a forecast on the actual performance of comparable past projects ✅[^flyv]. The Orange Book likewise says appraisal should consider optimism or status quo bias ✅[^ob].

### 6.6 Pitfall: change without control
The Victorian toolkit says uncontrolled changes may lead to an increase in project costs, user dissatisfaction, changes to the overall quality and significant delays to the schedule ✅[^vicchg].

### 6.7 Trade-offs
- **Cost of control versus residual impact:** the Charity Commission says a balance has to be struck between the cost of further action and the potential impact of the residual risk ✅[^cc26].
- **Controls create risks too:** the Orange Book notes that internal control might not produce the intended outcomes, and can introduce new risks that need managing ✅[^ob].

### 6.8 Where the sources disagree
- ⚖️ open conflict, **what residual risk is measured after.** The functional standards glossary (Rank 1): the risk remaining after the risk response has been applied ✅[^gloss]. The Orange Book (Rank 1): deciding whether the remaining risk after internal controls are implemented is acceptable ✅[^ob]. The Charity Commission (Rank 1) speaks of a "net" risk that remains after appropriate action is taken ✅[^cc26].
- ⚖️ open conflict, **the wording of risk appetite.** The glossary (Rank 1): the amount of risk the organisation, or a subset of it, is willing to accept ✅[^gloss]. The Orange Book (Rank 1): the principal risks the organisation is exposed to and is willing to take to achieve its objectives ✅[^ob].
- ⚖️ open conflict, **whether every change needs formal approval.** NISTA's Gate 2 workbook (Rank 1): changes to approved structures must have gone through formal change control ✅[^gate2]. The Victorian toolkit (Rank 1): formal approval is required in most cases, especially for larger and more complex changes ✅[^vicchg].
- **Which dimensions a risk is rated on.** The Orange Book (Rank 1) governs: likelihood and consequence ✅[^ob]. Gate 2 also expects risks articulated by severity, proximity and likelihood ✅[^gate2]. That holds as gate-review evidence, not as a replacement for the Orange Book's criteria.
- **How often to review.** The Orange Book governs: regularly, at a frequency the board agrees (`## 3.6`). The intervals elsewhere hold in their own contexts. The Charity Commission says annual monitoring with interim reports is likely to be enough for most charities in stable conditions, and that more frequent monitoring might be advisable depending on the risk profile ✅[^cc26]. The Victorian framework requires the TAFE's organisational risk profile to have been reviewed within the past 12 months ✅[^vicrisk]. Gate 2's infrastructure evidence asks for the quantitative cost risk assessment (QCRA) to be updated regularly for monthly progress meetings ✅[^gate2].
- **Is risk only adverse?** Wikipedia (Rank 5) defines risk as the possibility that an event will adversely affect an objective ✅[^wrisk]. The Rank 1 definitions govern (`## 1.`): consequences can be positive or negative.
- **Names of the responses.** Wikipedia (Rank 5) names threat strategies as avoidance, reduction, sharing and retention, and opportunity strategies as exploit, share, enhance or ignore ✅[^wrisk]. The Orange Book's list governs (`## 5.4`). PMI's own wording could not be saved, so the names often taught for PMI (for example "escalate" and "accept") are not confirmed here.

## References
- [The Orange Book: Management of Risk – Principles and Concepts](https://www.gov.uk/government/publications/orange-book/the-orange-book-management-of-risk-principles-and-concepts) — HM Treasury, 2026 (builds on the 2020 version). Rank 1. Backs: risk definition and consequences, principles A, B, D and E, treatment options, treatment specification, monitoring, three lines model, stating risks, internal control, comply or explain. [^ob]
- [Functional Standards Common Glossary](https://www.gov.uk/government/publications/functional-standards-common-glossary/functional-standards-common-glossary) — Cabinet Office, 2024. Rank 1. Backs: risk, issue, risk appetite, risk tolerance, residual risk, baseline, tolerance, shall and should. [^gloss]
- [Project Delivery Functional Standard (GovS 002)](https://www.gov.uk/government/publications/project-delivery-functional-standard) — Government Project Delivery and Cabinet Office, 2025. Rank 1. Backs: status of GovS 002, its eight elements, version 2.1. [^govs002]
- [Gate Review 2: Delivery Strategy](https://www.gov.uk/government/publications/gate-review-2-delivery-strategy/gate-2-review-delivery-strategy) — National Infrastructure and Service Transformation Authority (NISTA), 2026. Rank 1. Backs: scope, schedule and cost baselines, formal change control, RAID log, risk rating dimensions, QCRA, indicative evidence. [^gate2]
- [Charities and risk management (CC26)](https://www.gov.uk/government/publications/charities-and-risk-management-cc26/charities-and-risk-management-cc26) — Charity Commission for England and Wales, 2026. Rank 1. Backs: identification, scoring scales, heat map and bands, treatment examples, gross and net risk, register template, review frequency, opportunities. [^cc26]
- [TAFE toolkit: managing project scope and change](https://www.vic.gov.au/tafe-toolkit-managing-project-scope-and-change) — Victorian Government, 2024. Rank 1. Backs: change control definition, seven-step process, harm of uncontrolled change, approval conflict. [^vicchg]
- [TAFE toolkit: managing risk](https://www.vic.gov.au/tafe-toolkit-managing-risk) — Victorian Government, 2025. Rank 1. Backs: when to set up the register, workshops, register definition and maintenance, risk reporting, mandatory requirements, attestation. [^vicrisk]
- [From Nobel Prize to Project Management: Getting Risks Right](https://arxiv.org/abs/1302.3642) — Bent Flyvbjerg, arXiv (published in PMI's Project Management Journal, 2006). Rank 2. Backs: optimism bias, strategic misrepresentation, reference class forecasting. [^flyv]
- [GAO-08-925: Agencies Need to Establish Comprehensive Policies to Address Changes to Projects' Cost, Schedule, and Performance Goals](https://www.gao.gov/assets/a279194.html) — US Government Accountability Office, 2008. Rank 4. Backs: rebaselining definition, purpose, misuse, survey figures, Rescue 21, oversight harm, original baseline, warning signs, five policy practices. [^gao]
- [Lessons learned from major programmes](https://www.nao.org.uk/reports/lessons-learned-from-major-programmes/) — National Audit Office, 2020. Rank 4. Backs: programmes overrunning, recurring root causes. [^nao]
- [Risk management](https://en.wikipedia.org/wiki/Risk_management) — Wikipedia, living. Rank 5. Backs: the losing sides on adverse-only risk and response names. [^wrisk]

## Related
- [Project manager](index.md) — this subtopic.
- [project-manager-deep-dive.md](project-manager-deep-dive.md) — ISO 21502, PRINCE2 7 (tolerances and exceptions), the DDaT delivery manager, status reporting, and the PMBOK edition facts from secondary sources.
- [role-and-accountabilities.md](role-and-accountabilities.md) — who owns project risk among the roles.
- [practices-and-artifacts.md](practices-and-artifacts.md) — planning before scheduling, stakeholder engagement, status reporting.
- [skills-by-level.md](skills-by-level.md) — the DDaT delivery manager's risk skill by level.
- [../quality-assurance-and-control/write-a-test-strategy.md](../quality-assurance-and-control/write-a-test-strategy.md) — product and project risks in a test strategy.
- [../decision-rights-raci.md](../decision-rights-raci.md) — who decides what across delivery roles.

---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/project-manager
status: verified
applies-to: ["HM Treasury Orange Book, principles and concepts page updated 2026-11-18 (builds on the 2020 version)", "Functional Standards common glossary, updated 2024-09-26", "NISTA Gate 2 review workbook, updated 2026-08-20", "Charity Commission CC26, updated 2026-09-16", "Victorian Government TAFE toolkit pages, updated 2024-09-18 and 2025-12-31", "GAO-08-925 (2008)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [project-manager, risk-register, risk-management, likelihood, consequence, heat-map, risk-appetite, risk-treatment, opportunity, orange-book, cc26, software-roles]
derived-from: [software-roles/project-manager/project-risk-and-baselines-deep-dive.md]
ranked-sources: true
---

# Build and maintain a project risk register

## Summary
**TL;DR:** Set the register up while the project is being defined and funded ✅[^vicrisk], state each risk as a cause, an event and its consequences ✅[^ob], rate it by likelihood and consequence on one common set of criteria ✅[^ob], compare the result with the organisation's risk appetite to choose a treatment ✅[^ob], specify that treatment with its owner and dates ✅[^ob], then monitor, review and report it for the life of the project ✅[^vicrisk]. The Charity Commission's guidance CC26 supplies a ready 1-to-5 scale and a heat map ✅[^cc26].
**Use this when:** you start a project's risk register, take over one that nobody reviews, choose a scoring scale, or have to show a gate reviewer or sponsor that risks are being managed rather than listed.
**Not this doc:** scope, schedule and cost baselines, change requests and re-baselining → [baselines-and-change-control.md](baselines-and-change-control.md); who owns project risk among the roles → [role-and-accountabilities.md](role-and-accountabilities.md).

## Goal & prerequisites
**End state:** one register for the project in which every risk is written as cause, event and consequence, carries a likelihood score, an impact score and a combined score from one stated scale, has a chosen treatment with a named owner, and has a review date that has not passed.

**Analogy:** a hospital patient chart. Each entry names a problem, how serious it is, what treatment was chosen, who is responsible, and when the next check is due. A chart nobody updates after admission is worse than none, because it looks current. The concrete artifact is one register row, shown in step 4.

**Sources and their reach:**
- The steps follow the UK Government's Orange Book (HM Treasury), whose main principle D says risk management processes "shall be structured to include" identification and assessment, treatment, monitoring and reporting, and which adds that, although these processes are often presented as sequential, in practice they are iterative ✅[^ob].
- The Orange Book applies to all government departments and arm's length public bodies, and its main principles are mandatory requirements that their boards shall consider ✅[^ob]. It names projects where it says the assessment and management of opportunity and risk should be an embedded part of evaluating options and delivering programmes, projects or policy initiatives ✅[^ob]. Applying its principles to a single project's register is this doc's reading.
- The scale and the register template come from CC26, written for charities ✅[^cc26]; the set-up and reporting steps from the Victorian Government's toolkit for TAFE (Technical and Further Education institute) building projects ✅[^vicrisk].
- **No Project Management Institute (PMI) material.** PMI's pages, including the PMBOK Guide (Project Management Body of Knowledge), could not be fetched, so PMI's process and its names for risk responses are not used here.

**Prerequisites:**
- The organisation's risk appetite, or someone who can state it for this project. Step 5 compares every rated risk with it.
- Time with the people who know the work, for a workshop (step 2).
- A shared place for the register that every stakeholder named in it can open (step 6).

**Wording:** the Orange Book rates risks by "likelihood" and "consequence" ✅[^ob]; CC26 says "likelihood" and "impact" ✅[^cc26]. Other guides say "probability and impact" (a gloss, not a source's term). This doc uses the Orange Book's pair and CC26's "impact" only inside CC26's scale.

## Steps
1. **Set up the register while defining the project and applying for funding and approvals.** The Victorian toolkit: "You should establish a risk register at this stage, which can be updated and reviewed at regular intervals to ensure the risk register is accurate and relevant." ✅[^vicrisk] Use as columns the ten fields of CC26's register template: risk area or risk identified; likelihood of occurrence (score); severity of impact (score); overall or "gross" risk; control procedure; retained or "net" risk; monitoring process; responsibility; further action required; date of review ✅[^cc26]. For progress reports, the Victorian toolkit says the project manager typically should include each risk's title or status, rating, description and proposed treatment ✅[^vicrisk]; these map onto the same columns. No saved source lists further fields.

2. **Identify risks with the people who know the work.** CC26 says identification is best done by involving those with a detailed knowledge of the way the charity operates, and that internal workshops with management, staff and volunteers are often used ✅[^cc26]. The Victorian toolkit says it may be useful to hold workshops with key project stakeholders to develop the project risk register ✅[^vicrisk]; NISTA's (National Infrastructure and Service Transformation Authority) Gate 2 workbook lists, as evidence, project risks identified through engagement with stakeholders ✅[^gate2]. In the workshop, the Orange Book says these factors, among others, should be considered: changes in the external and internal context, uncertainties and assumptions within plans, indicators of emerging risks, and any potential biases and beliefs of those involved. Risks should be identified whether or not their sources are under the organisation's direct control ✅[^ob].

3. **Write each risk as cause, event and consequence.** In the Orange Book, a cause is an element that alone or in combination can give rise to risk; an event is an occurrence or change of circumstances, including something expected that does not happen; consequences are the event's outcome on objectives ✅[^ob]. It warns against stating consequences as the risks themselves (the symptoms without their causes) and against risks that are simply the converse of an objective ✅[^ob].
   ```text
   Not a risk (converse of an objective):  "We miss the go-live date."
   Risk:  Because the payment provider's API is still in beta (cause),
          it may change incompatibly during our integration (event),
          delaying go-live and adding rework cost (consequence).
   ```
   (This example is this doc's own.)

4. **Rate likelihood and consequence on one scale.** The Orange Book says risk analysis should use a common set of risk criteria, so that the level of risk is defined consistently from the likelihood of the risk occurring and the consequences should the event happen. Analysis can be qualitative, quantitative or both, and when assigning a consequence rating, the rating for the highest, most credible worst-case scenario should be assigned ✅[^ob]. CC26 scores both from 1 to 5. Its likelihood examples run from Remote (1), "may only occur in exceptional circumstances", through Unlikely (2), Possible (3) and Probable (4), expected in a few, some and many circumstances, to Highly probable (5), "expected to occur frequently and in most circumstances" ✅[^cc26]. Impact runs Insignificant (1), Minor (2), Moderate (3), Major (4), Extreme/Catastrophic (5) ✅[^cc26].

   Combine them with CC26's heat-map score **xy+y**, where x is likelihood and y is impact: it multiplies the two, then adds impact again, which gives extra emphasis to impact ✅[^cc26]. Worked: likelihood Probable (x = 4), impact Major (y = 4) gives 4 × 4 + 4 = 20. The full grid and bands ✅[^cc26]:

   | Impact ↓ / Likelihood → | Remote 1 | Unlikely 2 | Possible 3 | Probable 4 | Highly probable 5 |
   |---|---|---|---|---|---|
   | Insignificant 1 | 2 | 3 | 4 | 5 | 6 |
   | Minor 2 | 4 | 6 | 8 | 10 | 12 |
   | Moderate 3 | 6 | 9 | 12 | 15 | 18 |
   | Major 4 | 8 | 12 | 16 | 20 | 24 |
   | Extreme/Catastrophic 5 | 10 | 15 | 20 | 25 | 30 |

   Bands: red for 15 or more, yellow for 8 to 14, blue or green for 7 or less ✅[^cc26]. CC26's own register example rates "lack of return/diversity of investment portfolio" as probable (4), major (4), gross risk high (20) ✅[^cc26]:
   ```text
   Risk identified:     lack of return/diversity of investment portfolio
   Likelihood (score):  probable (4)       Severity of impact (score): major (4)
   Gross risk:          high (20)
   Control procedure:   investment policy set by trustees; written instructions to an
                        authorised investment adviser; quarterly reviews by trustees
   Net risk:            medium
   Monitoring process:  performance reports reviewed quarterly by trustees
   Responsibility:      trustees and treasurer
   Further action:      quarterly agenda item for trustee meetings
   Date of review:      quarterly
   ```

5. **Evaluate against risk appetite and choose a treatment.** The Orange Book: risk evaluation should involve comparing the results of the analysis with the nature and extent of risks the organisation is willing to take, to determine where and what additional action is required ✅[^ob]. The options may involve one or more of: avoiding the risk, if feasible, by not starting or continuing the activity; taking or increasing the risk to pursue an opportunity; retaining it by informed decision; changing the likelihood; changing the consequences, including planning contingency activities; sharing it ✅[^ob]. Choosing among them involves balancing the potential benefits against the costs, efforts or disadvantages of the proposed actions ✅[^ob]. CC26's examples add transferring the risk to a third party and insuring against it ✅[^cc26], and say a balance will need to be struck between the cost of further action and the potential impact of the residual risk ✅[^cc26].

6. **Specify the treatment and name its owner.** For each chosen option, the Orange Book (supporting principle D8, the eighth under main principle D) says the organisation should specify how it will be implemented, and that this should include: the rationale for the choice, with the expected benefits; the proposed actions; those accountable and responsible for approving and implementing it; the resources required, including contingencies; the key performance measures and control indicators, including early warning indicators; the constraints; when the actions are expected to be undertaken and completed; and the basis for routine reporting and monitoring ✅[^ob]. These are the contents of the treatment plan, not register columns: in CC26's template the register row carries only the control procedure, the responsibility and the further action required ✅[^cc26], so link each row to its plan. For the owner, the Orange Book's three lines model says management in the first line role "own" the risks and carry out the response through day-to-day internal controls and corrective actions ✅[^ob]. Share the register: the Victorian toolkit says it should be shared between project stakeholders, so that they understand their responsibilities and the required mitigation actions ✅[^vicrisk].

7. **Monitor, review and report until the project closes.**
   - The outcome of risk evaluation should be recorded, communicated and validated, and regularly reviewed and revised as the risks change ✅[^ob]. Monitoring should play a role before, during and after a treatment is implemented, to show whether the risk profile is changing and whether controls work as intended ✅[^ob].
   - Re-rate each treated risk as its net risk, which CC26 describes as the risk that remains after appropriate action is taken ✅[^cc26].
   - Report: the Victorian toolkit says reporting on project risks should include tracking against the identified risks and any changes to their likelihood or consequence, and should also identify new risks and whether the treatment or tolerance needs to be refined or escalated through the project's governance structure ✅[^vicrisk]. Escalate by the risk tolerance: in the UK functional standards glossary, a threshold of risk exposure that, with appropriate approvals, can be exceeded, but which when exceeded will trigger some form of response, such as reporting to senior management ✅[^gloss].
   - Keep it whole: where contractors and consultants also enter risks, the Victorian toolkit says the project manager (or equivalent) should ensure the register is consolidated and maintained through the whole project delivery and the defects liability period ✅[^vicrisk].
   - Interval: the Orange Book sets no fixed interval for individual risks; it says the board should agree the frequency of its reviews of how management responds to the principal risks, and that the risk management framework should be reviewed at least annually ✅[^ob]. Write the interval your governance agrees into the "date of review" column.

## Verify
Read the register against this table.

| Check | How | Expected result |
|---|---|---|
| Set up early | Find the register's creation date and the project's funding or approval date | The register exists at or before the funding and approval stage ✅[^vicrisk] |
| Risks are stated, not symptoms | Read each "risk identified" for a cause, an event and a consequence ✅[^ob] | No row that is only a consequence, or only "we fail to achieve objective X" |
| Scores add up | For each row, recompute x × y + y from its two scores ✅[^cc26] | Every gross score matches; e.g. Probable (4) and Major (4) give 20 |
| One scale | Look for the scale's definition beside the register | One stated scale, used by every row ✅[^ob] |
| Every red risk is treated | Filter gross scores of 15 or more ✅[^cc26] | Each has a control procedure, a responsibility and a further action, and a treatment plan holding the eight D8 items ✅[^ob] |
| Upside is recorded | Search for consequences that help an objective, or a "take or increase" treatment ✅[^ob] | At least one considered, or a note that none was found |
| Reviews happen | Compare every "date of review" with today | No date in the past without a review record |
| Reports track change | Read the latest risk report ✅[^vicrisk] | Changes in likelihood or consequence, new risks, and treatments or tolerances to refine or escalate are listed |
| Stakeholders can see it | Ask each person named under "responsibility" to open it ✅[^vicrisk] | All can |

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| The register was filled in for an approval and has not changed since | It is treated as a compliance document. Compliance duties are real (Victorian TAFEs must provide an annual attestation of compliance with the state's financial management requirements), yet the same toolkit asks for the register to be maintained throughout delivery ✅[^vicrisk]. CC26: risk management is not a one-off event ✅[^cc26] | Agree a review interval in governance (step 7) and keep to it. CC26 finds annual monitoring with interim reports likely to be sufficient for most charities in stable conditions, adding that, depending on the risk profile, more frequent monitoring might be advisable ✅[^cc26]. The Orange Book warns that risks can crystallise quickly, so boards should have clear processes and agreed triggers for raising significant issues faster ✅[^ob]. No saved source measures the damage done by an unreviewed register |
| Every entry is a threat; nothing records an opportunity | Risk is read as "something bad". In the Orange Book, consequences can have positive or negative effects on objectives, and even seemingly insignificant risks can cause great damage or create significant opportunity ✅[^ob] | Ask for upside consequences in the workshop (step 2) and consider "taking or increasing the risk to pursue an opportunity" at step 5 ✅[^ob]. CC26's case: without a reserves policy that ensures adequate funds, a charity may not be able to take advantage of technological change ✅[^cc26] |
| Variance stops showing in reports after the plan is re-baselined | GAO (the US Government Accountability Office) says rebaselining can be done for valid reasons but can also be used to mask cost overruns and schedule delays ✅[^gao]. Reviewing US Department of Defense programmes, GAO found that the then-existing reporting requirements gave Congress limited oversight information, because rebaselining shortens the period of performance reported and resets the measurement of cost growth to zero ✅[^gao]. The fault GAO named was the reporting rules of the time, not one project | Keep the original baseline in reports beside the current one, as Congress later required for those programmes' cost-growth reporting ✅[^gao]; re-baseline only under a written policy ([baselines-and-change-control.md](baselines-and-change-control.md)) |
| Risks read like "budget overrun" or "project fails" | Consequences or the converse of an objective are written as risks ✅[^ob] | Rewrite as cause, event and consequence (step 3) |
| A rare but severe risk scores no higher than a frequent trivial one | Plain likelihood × impact gives the two equal importance: CC26's earlier method did that, and under it such risks would have scored the same ✅[^cc26] | Use xy+y, or CC26's note that some use xy+2y for even more weight on impact ✅[^cc26] |
| People dispute the scores | Scoring often involves a degree of judgement or subjectivity ✅[^cc26] | CC26: where data on past events or patterns is available, it helps make the judgements more evidence-based ✅[^cc26] |
| Reviewers disagree on what "risk appetite" means | ⚖️ open conflict. The functional standards glossary (Rank 1): the amount of risk the organisation, or a subset of it, is willing to accept ✅[^gloss]. The Orange Book (Rank 1): the nature and extent of the principal risks the organisation is exposed to and is willing to take to achieve its objectives ✅[^ob] | Write down which wording the project uses beside the register |
| Reviewers disagree on when "residual" or "net" risk is measured | ⚖️ open conflict. Glossary (Rank 1): after the risk response has been applied ✅[^gloss]. Orange Book (Rank 1): the remaining risk after internal controls are implemented ✅[^ob]. CC26 (Rank 1): after appropriate action is taken ✅[^cc26] | State in the register's notes which point the net score is taken at |

## Takeaways
- Start the register while the project is being defined and funded, not after delivery starts. [rule-candidate]
- Write every risk as cause, event and consequence; reject rows that are only a consequence or a failed objective. [rule-candidate]
- Rate all risks on one stated scale; CC26's xy+y weights impact over likelihood.
- A treatment is not done until its plan names the actions, who is accountable and responsible, the resources, early warning indicators and dates.
- Give every row a review date and hold the reviews; quote the source's verb, for example the Victorian register "can be updated and reviewed at regular intervals".

## Verification status
- Verified: 75 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The Orange Book: Management of Risk – Principles and Concepts](https://www.gov.uk/government/publications/orange-book/the-orange-book-management-of-risk-principles-and-concepts) — HM Treasury, 2026 (builds on the 2020 version). Rank 1. Backs: principle D, B1, A5, D2, D4–D8, D10, E1, stating risks, three lines model, risk appetite, remaining risk. [^ob]
- [Functional Standards Common Glossary](https://www.gov.uk/government/publications/functional-standards-common-glossary/functional-standards-common-glossary) — Cabinet Office, 2024. Rank 1. Backs: risk tolerance, risk appetite, residual risk. [^gloss]
- [Gate Review 2: Delivery Strategy](https://www.gov.uk/government/publications/gate-review-2-delivery-strategy/gate-2-review-delivery-strategy) — National Infrastructure and Service Transformation Authority (NISTA), 2026. Rank 1. Backs: step 2, risks identified through engagement with stakeholders. [^gate2]
- [Charities and risk management (CC26)](https://www.gov.uk/government/publications/charities-and-risk-management-cc26/charities-and-risk-management-cc26) — Charity Commission for England and Wales, 2026. Rank 1. Backs: identification, 1-to-5 scales, xy+y heat map and bands, register template and example, treatment examples, net risk, review frequency, opportunities. [^cc26]
- [TAFE toolkit: managing risk](https://www.vic.gov.au/tafe-toolkit-managing-risk) — Victorian Government, 2025. Rank 1. Backs: when to set up the register, workshops, reported fields, sharing, consolidation, risk reporting, attestation. [^vicrisk]
- [GAO-08-925: Agencies Need to Establish Comprehensive Policies to Address Changes to Projects' Cost, Schedule, and Performance Goals](https://www.gao.gov/assets/a279194.html) — US Government Accountability Office, 2008. Rank 4. Backs: Troubleshooting, rebaselining misuse and the oversight finding. [^gao]
- `knowledge/software-roles/project-manager/project-risk-and-baselines-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/project-risk-and-pmi-2026-12-09/report.md` — the run report: judge warnings and what was left out for want of a source (all PMI material).

## Related
- [project-risk-and-baselines-deep-dive.md](project-risk-and-baselines-deep-dive.md) — the full investigation, including the sources' conflicts.
- [baselines-and-change-control.md](baselines-and-change-control.md) — baselines, tolerances, change control and the rebaselining policy.
- [role-and-accountabilities.md](role-and-accountabilities.md) — who owns project risk among the roles.
- [practices-and-artifacts.md](practices-and-artifacts.md) — planning, stakeholder engagement and status reporting.
- [Project manager subtopic](index.md) and [Software delivery roles](../index.md).
- [Quality assurance and control](../quality-assurance-and-control/index.md) — product and project risks in a test strategy.
- [Product owner](../product-owner/index.md) — the product side of scope and priority decisions.

---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/quality-assurance-and-control
status: verified
applies-to: ["ISTQB CTFL syllabus v4.0.1", "DORA test automation capability page (2025)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [release, exit-criteria, definition-of-done, defect-management, triage, severity, priority, risk-acceptance, quality-control]
derived-from: [software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md]
ranked-sources: true
---

# Run a release quality check against exit criteria

## Summary
**TL;DR:** A release check is a quality-control step: compare the release candidate with the exit criteria the test plan set, which CTFL v4.0.1 says should be defined for each test level ✅[^ctfl-5]. Confirm the automated stages passed, measure the thoroughness and yes/no criteria, triage every open anomaly through the defect workflow ✅[^ctfl-defects], and release only when the criteria hold or the stakeholders have reviewed and accepted the risk of going live without further testing ✅[^ctfl-5].
**Use this when:** a build is a release candidate and someone has to say go or no-go, with reasons a later reader can check.
**Not this doc:** writing the exit criteria in the first place → [write-a-test-strategy.md](write-a-test-strategy.md); the full lists of criteria and defect report fields → [practices-and-artifacts.md](practices-and-artifacts.md).

## Goal & prerequisites
**End state:** a written go or no-go decision for one release candidate, listing each exit criterion with its measured value, every open anomaly with a triage outcome, and, when releasing with unmet criteria, the stakeholders' recorded risk acceptance.

**Prerequisites:**
- A test plan, or an Agile Definition of Done, with exit criteria for each test level ✅[^ctfl-5].
- A defect tracker whose process includes a workflow from discovery to closure and rules for classification, the minimum CTFL sets ✅[^ctfl-defects].
- The stakeholders who can accept release risk, reachable on the day.

**What the steps rest on:** CTFL's exit criteria and defect management sections and DORA's description of a delivery pipeline. No saved source gives release-readiness figures or defect escape rates, so the thresholds in the examples are illustrative.

## Steps
1. **Confirm the automated stages passed.** In DORA's pipeline every change builds packages and runs unit tests, then more comprehensive automated acceptance tests, and likely some non-functional tests, run against automatically deployed software ✅[^dora]. DORA's rule: no one should be able to declare work "dev complete" unless automated acceptance tests are passing ✅[^dora].
2. **Run the manual stage.** A build that passes the acceptance stage is typically made available for manual exploration and usability testing ✅[^dora]. Record what was explored and what was found.
3. **Measure the thoroughness criteria** your plan names: achieved level of coverage, number of unresolved defects, defect density, number of failed test cases ✅[^ctfl-5].
4. **Check the yes/no criteria** your plan names: planned tests executed, static testing performed, all defects found reported, all regression tests automated ✅[^ctfl-5].
5. **Triage every open anomaly** through the workflow: log it, analyze and classify it, decide a response (such as fix, or keep it as it is), and close the report ✅[^ctfl-defects]. Expect some to turn out not to be defects: a reported anomaly may be a false positive or a change request ✅[^ctfl-defects]. Classify by your own rules; GitLab's published scale, for example, runs from S1 Blocker (broken feature with no workaround, or data loss) to S4 Low (functionality is inconvenient), with priority kept as a separate label ✅[^gitlab].
6. **Check the reports carry what triage needs.** A defect report logged during dynamic testing typically includes, among other fields, a description of the failure that allows reproduction, expected and actual results, severity, priority to fix and status ✅[^ctfl-defects]. Send back any report that lacks them.
7. **Decide.**
   - All exit criteria met: go. In DORA's pipeline, if no errors are found in the manual steps, the app is considered releasable ✅[^dora].
   - Criteria not met, but time or budget has run out: this can be a valid exit criterion only if the stakeholders have reviewed and accepted the risk to go live without further testing ✅[^ctfl-5]. Record who accepted which risk.
   - Otherwise: no-go, with the unmet criteria listed.
8. **Feed the findings back.** For every error that acceptance or exploratory testing found, add a unit test so that it is caught faster, earlier and cheaper next time ✅[^dora]. Pass the results on as feedback on how well the development and test processes are performing, which is how QA uses test results ✅[^ctfl-1].

   The decision record after step 7 (an illustrative record, invented to show the shape):
   ```text
   Release candidate 4.2.0-rc3                     Decision: GO with accepted risk
   Exit criteria (system level)
     planned tests executed ........ 412/412     met
     regression tests automated .... yes         met
     open S1/S2 defects ............ 0 / 1       not met: D-87 (S2, export > 10 MB)
   Anomalies triaged: 9 -> 6 defects, 2 false positives, 1 change request
   Risk acceptance: product owner and support lead accept D-87 for 4.2.0, fix due in 4.2.1
   Follow-up: unit test added for D-81 (found in exploratory testing)
   ```

## Verify

| Check | How | Expected result |
|---|---|---|
| Every exit criterion has a value | Compare the decision record with the plan's exit criteria list ✅[^ctfl-5] | One measured value per criterion, none blank |
| No anomaly is left untriaged | Filter the tracker for reports still in their first workflow state | Empty list; each report has a response or is closed ✅[^ctfl-defects] |
| Reports are actionable | Sample the open defect reports for reproduction steps, expected and actual results, severity and priority ✅[^ctfl-defects] | Every sampled report has all of them |
| A risk-based release is backed | If any criterion is unmet and the decision is go, look for the stakeholders' recorded acceptance ✅[^ctfl-5] | Named people, the accepted risk and a date |

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| A test fails, passes on rerun, and the team wants to ignore it | A flaky test. Software Engineering at Google (Rank 3, governing): reruns make sense at low flakiness but only delay fixing the root cause, and tests begin to lose value as flakiness approaches 1% ✅[^swe-book] | Treat a rerun as a stop-gap; DORA's goal is not to tolerate flaky tests ✅[^dora] |
| Coverage is high but defects still escape | Coverage shows which code the tests executed, not whether they would detect a fault ✅[^pseudo] | Weigh the yes/no criteria and exploratory findings above the coverage figure; see [quality-control-role.md](quality-control-role.md) |
| Release goes out with unmet criteria and nobody owns the risk | Time or budget was treated as an exit criterion without the condition CTFL sets ✅[^ctfl-5] | Stop at step 7 until named stakeholders accept the risk in writing |
| Triage stalls because people dispute the process | Not everyone follows the same defect workflow | CTFL: the defect management process **must** be followed by all involved stakeholders ✅[^ctfl-defects] |
| The check finds the same kind of error every release | Results are used only to fix defects, not to change the process | Do step 8 and hand the pattern to the QA work in [quality-assurance-role.md](quality-assurance-role.md) |

## Takeaways
- Release only against written exit criteria, each with a measured value. [rule-candidate]
- Release with unmet criteria only after named stakeholders accept the risk, and record it. [rule-candidate]
- Triage every open anomaly before deciding; some will be false positives or change requests.
- Turn each error found late into a faster test for next time.

## Verification status
- Verified: 27 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [CTFL v4.0.1 chapter 1 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-1) — ISTQB, living. Rank 1. Backs: step 8, test results as process feedback. [^ctfl-1]
- [CTFL v4.0.1 chapter 5 (ISTQB Testing Body of Knowledge)](https://tbok.istqb.org/search?q=FL-5) — ISTQB, living. Rank 1. Backs: exit criteria per level, typical exit criteria, time-or-budget condition, Definition of Done. [^ctfl-5]
- [Defect report (ISTQB Testing Body of Knowledge: CTFL v4.0.1 §5.5)](https://tbok.istqb.org/search?q=%22defect%20report%22) — ISTQB, living. Rank 1. Backs: defect workflow, anomaly outcomes, defect report fields, "must be followed". [^ctfl-defects]
- [Issue Triage](https://handbook.gitlab.com/handbook/product-development/how-we-work/issue-triage/) — GitLab, living. Rank 1. Backs: step 5, GitLab's own severity scale. [^gitlab]
- [Will My Tests Tell Me If I Break This Code?](https://arxiv.org/html/1611.07163) — Niedermayr, Juergens, Wagner (arXiv), 2016. Rank 2. Backs: Troubleshooting, coverage. [^pseudo]
- [Software Engineering at Google: Testing Overview](https://abseil.io/resources/swe-book/html/ch11.html) — Google, living. Rank 3. Backs: Troubleshooting, flaky tests. [^swe-book]
- [Capabilities: Test automation](https://dora.dev/capabilities/test-automation/) — DORA, 2025. Rank 4. Backs: pipeline stages, dev-complete rule, releasable build, fastest test category, flaky tests. [^dora]
- `knowledge/software-roles/quality-assurance-and-control/quality-assurance-and-control-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [quality-assurance-and-control-deep-dive.md](quality-assurance-and-control-deep-dive.md) — the full investigation.
- [write-a-test-strategy.md](write-a-test-strategy.md) — where the exit criteria come from.
- [practices-and-artifacts.md](practices-and-artifacts.md) — the full criteria and defect report tables.
- [quality-control-role.md](quality-control-role.md), [quality-assurance-role.md](quality-assurance-role.md) — the release check as QC, and its feedback into QA.
- [Quality assurance and quality control](index.md) — this subtopic; [Software delivery roles](../index.md); [product owner](../product-owner/index.md), [project manager](../project-manager/index.md) — the stakeholders who accept release risk.

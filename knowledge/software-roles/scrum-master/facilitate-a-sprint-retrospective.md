---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/scrum-master
status: verified
applies-to: ["Scrum Guide, November 2020 edition (the official current version on 2026-12-08)"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [scrum, scrum-master, sprint-retrospective, facilitation, experiments, hypotheses, roti, software-roles]
derived-from: [software-roles/scrum-master/scrum-master-deep-dive.md]
ranked-sources: true
---

# Facilitate a Sprint Retrospective

## Summary
**TL;DR:** Run the retrospective inside the Scrum Guide's rules (purpose, timebox, what the team inspects) using Marc Loeffler's six phases: set the stage, check hypotheses, gather data, generate insights, define experiments, close ✅[^sg] ✅[^loeffler]. The output is one or two experiments, each with a testable hypothesis and one responsible person, taken into the next Sprint Planning ✅[^loeffler].
**Use this when:** you are the Scrum Master (SM) or another facilitator preparing a Sprint Retrospective, or retrospectives keep producing actions that change nothing.
**Not this doc:** the rules of the other Scrum events → [practices-and-artifacts.md](practices-and-artifacts.md); why the SM facilitates rather than decides → [role-and-accountabilities.md](role-and-accountabilities.md).

## Goal & prerequisites
**End state:** the Scrum Team has inspected the last Sprint, found causes rather than symptoms, and chosen one or two experiments with testable hypotheses and an owner each, ready for the next Sprint Planning.

**What the Scrum Guide fixes:**
- Purpose: to plan ways to increase quality and effectiveness ✅[^sg].
- Scope of inspection: how the last Sprint went with regard to individuals, interactions, processes, tools and the Definition of Done (DoD) ✅[^sg].
- Timebox: at most three hours for a one-month Sprint; for shorter Sprints the event is usually shorter ✅[^sg].
- The SM's service: ensuring the event takes place and is positive, productive and kept within the timebox ✅[^sg].

**What you need:** the hypotheses recorded at the previous retrospective, a space or board where everyone can see the collected data, and a time plan. Loeffler's six phases expand Esther Derby and Diana Larsen's original phase model: he adds "Check Hypothesis" and extends "Define Experiments" with hypotheses ✅[^loeffler].

## Steps
1. **Plan the time.** Split the total time by phase. Loeffler's split for a 60-minute retrospective: set the stage 5 minutes, check hypotheses 5, gather data 10, generate insights 20, define experiments 15, close 5 ✅[^loeffler]. Keep the total inside the guide's timebox ✅[^sg].
2. **Set the stage.** Explain the reason for and the aim of the retrospective, its timeframe and its agenda ✅[^loeffler].
3. **Get every voice in early.** Have everyone in the room say something brief; someone who is silent at this stage is likely to remain so ✅[^loeffler].
4. **Set the working agreement.** Agree the team's rules for cooperation, which Loeffler calls the "working agreement" ✅[^loeffler].
5. **Check hypotheses.** Review each hypothesis set at the last retrospective and ask whether the experiment had the desired effect, not only whether it was carried out; in Loeffler's view, only checking for the desired effect actually creates improvement ✅[^loeffler].
6. **Gather data.** Collect data on a clearly defined period, here the last Sprint, to build a common understanding of it ✅[^loeffler]. Cover the elements the guide names: individuals, interactions, processes, tools and the DoD ✅[^sg].
7. **Generate insights.** Look for root causes; teams that skip this phase treat only symptoms ✅[^loeffler]. Loeffler sees no sense in working on more than three topics in the next iteration ✅[^loeffler].
8. **Choose experiments.** Choose one or two actions ✅[^loeffler].
9. **Write a hypothesis for each.** Make it testable, for example "Current questions will now be answered in less than 24 hours" ✅[^loeffler].
10. **Name an owner for each.** Make one person responsible for each experiment ✅[^loeffler].
11. **Close.** Review and celebrate the results, then hold a short retrospective on the retrospective, for example a ROTI (Return on Time Invested) graph on which each participant scores the session from 1, "a total waste of time", to 5 ✅[^loeffler].
12. **Carry the experiments into the Sprint.** Include them in the next planning session as part of the normal workload ✅[^loeffler]. The guide says the most impactful improvements are addressed as soon as possible and may even be added to the Sprint Backlog for the next Sprint ✅[^sg].

## Verify
| Check | Expected result |
|---|---|
| Duration of the event | At or under three hours for a one-month Sprint, shorter for shorter Sprints ✅[^sg] |
| Number of experiments chosen | One or two ✅[^loeffler] |
| Each hypothesis | States a threshold someone can test at the next retrospective, like the "less than 24 hours" example ✅[^loeffler] |
| Each experiment | Has exactly one named responsible person ✅[^loeffler] |
| Next Sprint Planning | The experiments appear in the plan as normal work, not extra tasks ✅[^loeffler] |
| Next retrospective, phase 2 | Each previous hypothesis is marked met or not met, with the measured value |
| ROTI graph | One score per participant on the scale from 1, "a total waste of time", to 5 ✅[^loeffler] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Actions get done, but nothing improves | The team checks whether last time's measures were implemented, not whether they had the desired effect ✅[^loeffler] | Run step 5 with the recorded hypotheses |
| Actions treat symptoms | The generate-insights phase was skipped ✅[^loeffler] | Reserve the largest time slice for step 7 (20 of 60 minutes in Loeffler's split) ✅[^loeffler] |
| Nobody follows up an experiment | No one was made responsible, so no one feels responsible ✅[^loeffler] | One owner per experiment (step 10) |
| A hypothesis was not met: in Loeffler's example, response times improved but stayed far from the 24-hour mark ✅[^loeffler] | The cause of the problem is still unknown | Use the next phases to look for the cause, then adapt the experiment or define a new one ✅[^loeffler] |
| Someone stays silent all session | They were not drawn in at the start; someone silent then is likely to remain so ✅[^loeffler] | Step 3: a brief word from everyone at the start |
| The team believes every retrospective must put an improvement into the Sprint Backlog | That was the 2017 guide's wording ("at least one high priority way in which the team works"); the 2020 revision softened the language around retrospective items ✅[^sg-rev] | Follow the 2020 rule: improvements "may" be added (step 12) ✅[^sg] |

## Takeaways
- Every retrospective experiment gets a testable hypothesis and one responsible person, and the next retrospective checks the effect, not only the action. [rule-candidate]
- Spend the most time on causes (generate insights), and keep to one or two experiments and at most three topics.
- Keep the event within the Scrum Guide's timebox: three hours at most for a one-month Sprint.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1, 6 and 10; Verify, duration; Troubleshooting, the 2020 rule. [^sg]
- [Scrum Guide Revision History](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), living. Rank 1. Backs: Troubleshooting, the superseded 2017 rule. [^sg-rev]
- [1.3 The Retrospective Phase Model (Agile Retrospectives 101)](https://www.informit.com/articles/article.aspx?p=2916288&seqNum=3) — Marc Loeffler, excerpt from *Improving Agile Retrospectives*, 2018. Rank 3. Backs: Summary; Goal & prerequisites, the phase model; Steps 1–10; Verify; Troubleshooting. [^loeffler]
- `knowledge/software-roles/scrum-master/scrum-master-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/scrum-master-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [scrum-master-deep-dive.md](scrum-master-deep-dive.md) — the full investigation, including the anti-pattern of retrospectives without follow-through.
- [practices-and-artifacts.md](practices-and-artifacts.md) — the retrospective's place among the other events and its modal verbs.
- [role-and-accountabilities.md](role-and-accountabilities.md) — why the SM facilitates and the team decides.
- [skills-by-level.md](skills-by-level.md) — facilitation as an SM skill.
- [Scrum master subtopic](index.md) and [Software delivery roles](../index.md).

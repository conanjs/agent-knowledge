---
schema: knowledge-doc/v1
type: reference
topic: software-roles/scrum-master
status: verified
applies-to: ["Scrum Guide, November 2020 edition (the official current version on 2026-12-08)", "Kanban Guide v2025.5 (May 2025)"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [scrum, scrum-master, scrum-events, timebox, artifacts, definition-of-done, transparency, kanban, wip, flow-metrics, software-roles]
derived-from: [software-roles/scrum-master/scrum-master-deep-dive.md]
ranked-sources: true
---

# Scrum Master practices: events, artifacts, visibility and Kanban rules

## Summary
**TL;DR:** The Scrum Master (SM) ensures that all Scrum events take place and are positive, productive and kept within the timebox ✅[^sg]. This catalog lists each event's rule and timebox, each artifact's commitment, the visibility rules, and the Kanban Guide rules a Scrum Team can add, each with the source's own modal verb (must, should, may, or a plain statement).
**Use this when:** you need the exact rule and its strength before facilitating an event, checking a timebox, or adding Kanban practices to a Scrum Team.
**Not this doc:** why the SM owns these and who decides what → [role-and-accountabilities.md](role-and-accountabilities.md); running a retrospective step by step → [facilitate-a-sprint-retrospective.md](facilitate-a-sprint-retrospective.md).

## Scope
- **Scrum rules** from the November 2020 Scrum Guide, the official current version ✅[^sg-dl]. "Statement" in the tables means the guide states the rule as fact ("is", "are") without must, should or may.
- **Kanban rules** from the Kanban Guide v2025.5. They are Kanban's rules, not the Scrum Guide's: they bind a team only if it adopts Kanban.
- **Abbreviations:** PO = Product Owner; DoD = Definition of Done; DoW = Definition of Workflow; WIP = work in progress; SLE = service level expectation.
- **Not covered:** scaling frameworks, and Scrum.org's Kanban Guide for Scrum Teams (its page could not be fetched in the research run).

## Catalog

### Scrum events
| Event | Rule | Source wording | Timebox (one-month Sprint) |
|---|---|---|---|
| Sprint | Fixed length of one month or less; the next Sprint starts immediately after the previous one ends ✅[^sg] | Statement | One month or less ✅[^sg] |
| Sprint | No changes are made that would endanger the Sprint Goal, and quality does not decrease ✅[^sg] | Statement | — |
| Sprint Planning | The entire Scrum Team creates the plan around three topics: why the Sprint is valuable, what can be Done, how the chosen work will get done ✅[^sg] | Statement | 8 hours ✅[^sg] |
| Sprint Planning | The Sprint Goal must be finalized prior to the end of Sprint Planning ✅[^sg] | must | — |
| Daily Scrum | For the Developers; inspects progress toward the Sprint Goal and adapts the Sprint Backlog as necessary ✅[^sg] | Statement | 15 minutes, every working day ✅[^sg] |
| Daily Scrum | The Developers can select whatever structure and techniques they want, as long as it focuses on progress toward the Sprint Goal and produces an actionable plan for the next day ✅[^sg] | can | — |
| Daily Scrum | If the PO or SM are actively working on Sprint Backlog items, they participate as Developers ✅[^sg] | Statement | — |
| Sprint Review | Inspects the outcome of the Sprint and determines future adaptations; the Scrum Team should avoid limiting it to a presentation ✅[^sg] | should | 4 hours ✅[^sg] |
| Sprint Retrospective | Plans ways to increase quality and effectiveness; the most impactful improvements are addressed as soon as possible ✅[^sg] | Statement | 3 hours ✅[^sg] |
| Sprint Retrospective | Those improvements may even be added to the Sprint Backlog for the next Sprint ✅[^sg] | may | — |

### Artifacts and their commitments
| Artifact | Commitment | Rule | Source wording |
|---|---|---|---|
| Product Backlog | Product Goal ✅[^sg] | The Developers who will do the work are responsible for sizing backlog items ✅[^sg] | Statement |
| Sprint Backlog | Sprint Goal ✅[^sg] | A plan by and for the Developers, and a highly visible, real-time picture of the work they plan for the Sprint ✅[^sg] | Statement |
| Increment | Definition of Done ✅[^sg] | If the DoD is an organizational standard, all Scrum Teams must follow it as a minimum; otherwise the Scrum Team must create one; the Developers are required to conform to it ✅[^sg] | must; required |

### Visibility and team shape
| Rule | Source wording |
|---|---|
| The emergent process and work must be visible to those performing the work and those receiving it ✅[^sg] | must |
| A Scrum Team is typically 10 or fewer people; teams that become too large should consider reorganizing into multiple cohesive Scrum Teams ✅[^sg] | Statement (size); should (reorganize) |
| The Scrum Team is self-managing: it internally decides who does what, when, and how ✅[^sg] | Statement |

### Kanban practices a Scrum Team can add (Kanban Guide v2025.5)
| Rule | Source wording |
|---|---|
| Kanban is three practices working in tandem: defining and visualizing a workflow, actively managing items in a workflow, improving a workflow ✅[^kg] | Statement |
| Many value-oriented approaches share Kanban's theory, so Kanban "can and should be used to augment those delivery techniques" ✅[^kg] | can and should |
| Kanban system members must create their DoW using all minimum elements: work items as units of value; when items start and finish; one or more states between those points; how WIP is controlled; explicit flow policies; an SLE ✅[^kg] | must |
| The visualization of a DoW is a Kanban board ✅[^kg] | Statement |
| Items in the workflow must be managed actively, and members must explicitly control the number of work items from started to finished ✅[^kg] | must |
| Controlling WIP should create a pull system: members should start an item only when there is a clear signal of capacity ✅[^kg] | should |
| An SLE has two parts, a period of elapsed time and a probability (e.g. "85% of work items will be finished in eight days or less"); it should be based on historical cycle time, and with no history a best guess will do until there is enough data ✅[^kg] | should |
| Four mandatory flow metrics: WIP (started, not finished), Throughput (finished per unit of time), Work Item Age (start to the current date), Cycle Time (start to finish); they are meaningless unless they inform one or more of the three practices ✅[^kg] | mandatory |
| No formal meeting at a regular cadence is required before changing the workflow: members can and should make just-in-time alterations as the context dictates ✅[^kg] | can and should |

## Lookup notes
- **Every event counts.** The guide warns that failure to operate any events as prescribed results in lost opportunities to inspect and adapt ✅[^sg].
- **Shorter Sprints.** The timeboxes in the Events table are maximums for a one-month Sprint; for shorter Sprints, Planning, Review and Retrospective are usually shorter ✅[^sg]. The guide gives no formula for scaling them down.
- **The SM's own duties carry no modal verb.** The guide writes the accountabilities as "is accountable for" and the services as "serves ... in several ways, including", with no must or should ✅[^sg]. The musts in the Scrum tables bind the team and its artifacts, and those in the Kanban table bind Kanban system members.
- **2017 retrospective rule is superseded.** The 2017 guide said the Sprint Backlog "includes at least one high priority way in which the team works, identified in the previous Retrospective meeting", and the 2020 revision softened the language around retrospective items in the Sprint Backlog ✅[^sg-rev]. The 2020 "may" (Events table) governs.
- **DoW is not DoD.** The two abbreviations differ by one letter: the DoW comes from the Kanban Guide (Kanban table), the DoD from the Scrum Guide (Artifacts table).
- **Daily Scrum participation, a settled conflict.** Mike Cohn (Rank 6) writes that it is important for the SM to participate and give an update, but not to conduct the meeting, for example by calling on people to speak ✅[^cohn]. The guide (Rank 1) governs: the Daily Scrum is for the Developers, and the SM participates as a Developer when actively working on Sprint Backlog items ✅[^sg]. Read under that rule, Cohn's "give an update" holds only in that case.
- **Stepping back from the Daily Scrum.** Cohn leads a new team's first two or three Daily Scrums, then only says "OK, everyone, it's time to start", perhaps prompting "Who wants to go first?", and soon stops saying even that ✅[^cohn]. He does not go silent: he may prompt someone to share more or politely interrupt when discussion veers off track ✅[^cohn]. His aim is that an outsider should not be able to tell at once who the SM is ✅[^cohn]. One practitioner's practice (Rank 6), not a guide rule.

## Takeaways
- Check the modal verb before enforcing a rule: the Sprint Goal and the DoD are musts, a non-presentation Sprint Review is a should, adding retrospective improvements to the Sprint Backlog is a may.
- Timeboxes are maximums for a one-month Sprint: 8 h Planning, 15 min Daily Scrum, 4 h Review, 3 h Retrospective.
- If the team adopts Kanban, its musts apply in full: a complete DoW, active management of items, explicit WIP control and the four flow metrics. [rule-candidate]

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Catalog, events, artifacts, visibility and team shape; Lookup notes. [^sg]
- [Scrum Guide Revision History](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), living. Rank 1. Backs: Lookup notes, the superseded 2017 retrospective rule. [^sg-rev]
- [Download the official Scrum Guide](https://scrumguides.org/download.html) — scrumguides.org, living. Rank 1. Backs: Scope, November 2020 is the official current version. [^sg-dl]
- [The Kanban Guide](https://kanbanguides.org/the-kanban-guide/) — John Coleman and Daniel Vacanti, 2025 (v2025.5). Rank 1. Backs: Catalog, Kanban practices (Kanban claims only). [^kg]
- [Four Common Scrum Master Mistakes–and How to Fix Them](https://www.mountaingoatsoftware.com/blog/three-mistakes-scrum-masters-make-and-how-to-correct-them) — Mike Cohn, Mountain Goat Software, 2025. Rank 6. Backs: Lookup notes, Daily Scrum participation and stepping back. [^cohn]
- `knowledge/software-roles/scrum-master/scrum-master-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/scrum-master-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [scrum-master-deep-dive.md](scrum-master-deep-dive.md) — the full investigation.
- [role-and-accountabilities.md](role-and-accountabilities.md) — the accountability behind these practices.
- [facilitate-a-sprint-retrospective.md](facilitate-a-sprint-retrospective.md) — the retrospective event, run step by step.
- [skills-by-level.md](skills-by-level.md) — the facilitation and coaching skills these practices need.
- [Scrum master subtopic](index.md) and [Software delivery roles](../index.md).

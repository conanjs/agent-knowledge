---
schema: knowledge-doc/v1
type: concept
topic: software-roles/scrum-master
status: verified
applies-to: ["Scrum Guide, November 2020 edition (the official current version on 2026-12-08)"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [scrum, scrum-master, accountability, decision-rights, self-management, product-owner, developers, project-manager, software-roles]
derived-from: [software-roles/scrum-master/scrum-master-deep-dive.md]
ranked-sources: true
---

# The Scrum Master accountability: purpose, decision rights and interfaces

## Summary
**TL;DR:** Under the 2020 Scrum Guide, the Scrum Master (SM) is one of three accountabilities inside one Scrum Team, next to the Product Owner (PO) and the Developers. The SM is accountable for establishing Scrum as the guide defines it and for the Scrum Team's effectiveness, and serves the team, the PO and the organization ✅[^sg]. The SM does not decide the team's work: the team decides who does what, when and how ✅[^sg].
**Use this when:** you need to state what an SM owns and what it does not, settle who decides what between the SM, the PO and the Developers, or answer "is the SM our project manager, our task assigner, our secretary?".
**Not this doc:** event timeboxes, artifact rules and Kanban rules → [practices-and-artifacts.md](practices-and-artifacts.md); skills and certification levels → [skills-by-level.md](skills-by-level.md); running a retrospective → [facilitate-a-sprint-retrospective.md](facilitate-a-sprint-retrospective.md).

## Problem
Scrum Masters are frequently handed a second, managerial job. In a literature review by Noll et al., nine of fifteen papers reported the SM also taking on some kind of management role, six of them naming "Project Manager" or "Project Lead" ✅[^noll]. The authors found that this combination creates tension and a conflict of interest that could harm the performance of the whole team ✅[^noll]. Without a clear picture of what the accountability covers, an SM can end up planning and reporting for the team instead of improving how it works, as the Worked example below shows.

## Mental model
**Analogy** (this doc's own, not a source's): the SM is like the facilitator of a planning workshop. The facilitator makes sure the session happens, keeps it on time, teaches the method and clears obstacles out of the room; the participants decide what goes on the plan. If the facilitator starts writing the plan, nobody is facilitating any more.

**Artifact:** a decision map for one Scrum Team. Each line names a decision and who holds it under the 2020 guide; the claims are sourced in How it works below.

```text
Decision                                      Held by          SM's part
--------------------------------------------  ---------------  -----------------------------------------
Who does what, when, how                      Scrum Team       coach self-management
How backlog items become Increments           Developers       none: "no one else tells them"
Sizing of backlog items                       Developers       none
The Sprint Backlog plan                       Developers       none: a plan by and for the Developers
Ordering the Product Backlog                  Product Owner    help find backlog-management techniques
Whether events happen, stay productive        (SM service)     ensure: take place, positive, productive,
  and stay inside the timebox                                    kept within the timebox
How Scrum is understood in the organization   (SM accountable) lead, train, coach the adoption
```

Read it by column: the left two columns are where decisions live; the SM's column is almost all "help", "coach" or "ensure", never "decide the work".

## How it works
**1. Two accountabilities.** The guide makes the SM accountable for establishing Scrum as defined in the guide, which it does by helping everyone understand Scrum theory and practice in the team and the organization ✅[^sg]. It also makes the SM accountable for the Scrum Team's effectiveness, which it does by enabling the team to improve its practices within the Scrum framework ✅[^sg]. The guide calls SMs "true leaders who serve the Scrum Team and the larger organization" ✅[^sg].

**2. Where the SM sits.** A Scrum Team has one SM, one PO and Developers, with no sub-teams or hierarchies ✅[^sg]. The team is self-managing: it internally decides who does what, when and how ✅[^sg]. So the guide gives the SM no place in a hierarchy above the Developers.

**3. The decision rights the SM does not hold.**
- How Product Backlog items become Increments is at the sole discretion of the Developers, and no one else tells them how ✅[^sg].
- The Sprint Backlog is a plan by and for the Developers ✅[^sg].
- The Developers who will do the work are responsible for the sizing ✅[^sg].
- The PO is accountable for effective Product Backlog management, which includes ordering Product Backlog items ✅[^sg].

**4. Interface with the Developers.** The SM serves the team by coaching members in self-management and cross-functionality, helping the team focus on high-value Increments that meet the Definition of Done (DoD), causing the removal of impediments, and ensuring that all Scrum events take place and are positive, productive and kept within the timebox ✅[^sg]. The Daily Scrum is an event for the Developers; an SM who is actively working on Sprint Backlog items takes part as a Developer ✅[^sg].

**5. Interface with the Product Owner.** The SM helps the PO find techniques for defining the Product Goal and managing the Product Backlog, helps the team understand why backlog items need to be clear and concise, helps establish empirical product planning for a complex environment, and facilitates stakeholder collaboration when it is requested or needed ✅[^sg].

**6. Interface with the organization.** The SM leads, trains and coaches the organization in its Scrum adoption, plans and advises Scrum implementations, helps employees and stakeholders understand and enact an empirical approach for complex work, and removes barriers between stakeholders and Scrum Teams ✅[^sg].

**7. How binding these are.** Each list of services opens with "in several ways, including", so the lists are not closed ✅[^sg]. The guide writes the accountabilities as "is accountable for" and attaches no must or should to the services ✅[^sg]. The event and artifact rules the SM upholds, with their modal verbs, are catalogued in [practices-and-artifacts.md](practices-and-artifacts.md).

**8. Why "accountabilities".** The guide's revision notes say the 2020 edition aimed to eliminate a separate team within a team, which had led to "proxy" or "us and them" behavior between the PO and the Development Team; there is now one Scrum Team with three sets of accountabilities: PO, SM and Developers ✅[^sg-rev].

## Worked example
One run from Noll et al.'s embedded case study of a commercial team, read against the decision map ✅[^noll]:

1. The client wants a plan with dates for five change requests whose requirements are still being discussed, so none has an estimate yet.
2. The SM, who also carries project-management duties, goes back to the team and presses the Developers to track and estimate the change requests first.
3. The SM names the cost: "If they do, they are missing out something else they are supposed to do."
4. Against the map: sizing belongs to the Developers who will do the work ✅[^sg]. The SM stepped into it because of a duty to report a plan upward, which is the conflict of interest the authors describe: the SM is supposed to insulate the team and remove impediments, but as project manager also answers for objectives set higher in the organization ✅[^noll].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "The SM is the team's project manager" | The SM answers upward for objectives while being meant to insulate the team; citing Stray and colleagues, Noll et al. note that when the SM is seen as a manager, the daily scrum becomes a management reporting exercise ✅[^noll] | The guide has no hierarchy inside the team and makes the team self-managing ✅[^sg] |
| "The SM assigns tasks" | The SM may facilitate prioritizing and estimation but is not supposed to perform them ✅[^noll] | Scrum relies on a balance of power between "business" and "technical" interests to set realistic sprint goals ✅[^noll]; the guide warns that adaptation becomes more difficult when people are not empowered or self-managing ✅[^sg] |
| SM gives too much or too little advice | Too much, and the team relies on the SM for every decision; too little, and the team's growth stalls ✅[^cohn] | One practitioner's observation (Rank 6); the guide's matching service is coaching the team members in self-management and cross-functionality ✅[^sg] |
| SM fixes every impediment personally | The team may start expecting the SM to fix every issue; ignore some, and they may stop reporting impediments ✅[^cohn] | The guide words this service "Causing the removal of impediments to the Scrum Team's progress" ✅[^sg] |
| "It is a part-time admin job" | A team member who also holds the SM accountability often "downgrades to a 'team & tool secretary'", which Steffens marks as not recommended ✅[^steffens] | The services are coaching, training, facilitating, leading, advising and causing impediment removal, up to the organization's adoption ✅[^sg]; the guide does not say whether the accountability needs a full-time person ✅[^sg] |
| SM is actively working on Sprint Backlog items | The SM joins the Daily Scrum as a Developer ✅[^sg] | The Daily Scrum is an event for the Developers ✅[^sg] |
| Reading a pre-2020 text | The 2017 guide called the SM a "role", "responsible for promoting and supporting Scrum" and "a servant-leader for the Scrum Team" ✅[^sg-rev] | The 2020 guide uses "accountable for establishing Scrum" and "true leaders who serve" ✅[^sg]; November 2020 is the official current version ✅[^sg-dl] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Dedicated SM | Steffens recommends it; he suggests trying a dedicated SM against your current combination, reflecting after 2 to 6 Sprints and adapting, or adopting the Large-Scale Scrum (LeSS) rule "The Scrum Master is a dedicated role" ✅[^steffens] | None stated by the cited sources |
| A team member also acts as SM | None stated by the cited sources | Secretary drift; the Scrum implementation might suffer from lack of attention, with a conflict between team tasks and work with the organization ✅[^steffens] |
| The PO also acts as SM | None stated by the cited sources | Too many roles for one person (facilitator, contributor, decision-maker); protecting the team from the PO's interruptions "might be difficult"; the PO might become the team leader and keep the team from becoming self-managed ✅[^steffens] |
| The team's line manager acts as SM | None stated by the cited sources | Rewarding and coercive power typically makes team members less open to discuss problems ✅[^steffens] |
| SM and PO roles shared among several people | Noll et al. report Gupta et al.'s finding that, for a globally distributed team moving from Waterfall to Scrum, the challenges of adapting Scrum were helped by this sharing ✅[^noll] | The finding comes from that setting; Steffens' warnings concern one person holding two roles, so the two sources do not describe the same situation |
| Existing project managers become POs instead of SMs | Noll et al. assign only process management to the SM, of Schwaber's five project-management activities, and suggest assigning existing project managers to the PO role ✅[^noll] | Their abstract frames this as a hypothesis, not a tested result ✅[^noll] |

## Takeaways
- The SM is accountable for Scrum being established and for the team's effectiveness, not for the team's plan or output; the team decides who does what, when and how.
- Do not combine the SM accountability with project-manager duties: it creates the conflict of interest Noll et al. describe. [rule-candidate]
- Read the guide's service lists as open ("including") and unmodalized: they describe the job, they are not a checklist of musts.
- When a source says "servant-leader" or "role", it is using pre-2020 wording.

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-08

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; How it works 1–7; Worked example step 4; Edge cases. [^sg]
- [Scrum Guide Revision History](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), living. Rank 1. Backs: How it works 8; Edge cases, 2017 wording. [^sg-rev]
- [Download the official Scrum Guide](https://scrumguides.org/download.html) — scrumguides.org, living. Rank 1. Backs: Edge cases, November 2020 is the official current version. [^sg-dl]
- [A Study of the Scrum Master's Role](https://arxiv.org/html/1712.01177v1) — John Noll, Mohammad Abdur Razzak, Julian M. Bass, Sarah Beecham, 2017. Rank 2. Backs: Problem; Worked example; Edge cases; Trade-offs, shared roles and project managers as POs. [^noll]
- [The harmfulness of Scrum Master double roles and what you can do about it](https://less.works/blog/2022/01/05/the-harmfulness-of-scrum-master-double-roles) — Wolfgang Steffens, LeSS blog, 2022. Rank 4. Backs: Edge cases, secretary drift; Trade-offs, combined roles and the dedicated SM. [^steffens]
- [Four Common Scrum Master Mistakes–and How to Fix Them](https://www.mountaingoatsoftware.com/blog/three-mistakes-scrum-masters-make-and-how-to-correct-them) — Mike Cohn, Mountain Goat Software, 2025. Rank 6. Backs: Edge cases, advice and impediment balance. [^cohn]
- `knowledge/software-roles/scrum-master/scrum-master-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/scrum-master-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [scrum-master-deep-dive.md](scrum-master-deep-dive.md) — the full investigation, with the 2017-to-2020 term changes and every anti-pattern.
- [practices-and-artifacts.md](practices-and-artifacts.md) — the event, artifact and Kanban rules the SM upholds.
- [skills-by-level.md](skills-by-level.md) — the skills behind the services, and the one certification ladder found.
- [facilitate-a-sprint-retrospective.md](facilitate-a-sprint-retrospective.md) — the retrospective, step by step.
- [Scrum master subtopic](index.md) and [Software delivery roles](../index.md).

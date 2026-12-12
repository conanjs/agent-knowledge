---
schema: knowledge-doc/v1
type: concept
topic: software-roles
status: verified
applies-to: ["Scrum Guide, November 2020", "GOV.UK Service Manual, as published on 2026-12-08", "Government Digital and Data Profession Capability Framework (formerly DDaT), as published on 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [scrum-master, delivery-manager, project-manager, self-management, team-effectiveness, cadence, product-owner, role-boundaries]
derived-from: [software-roles/role-boundaries-deep-dive.md]
ranked-sources: true
---

# Scrum Master versus delivery manager and project manager

## Summary
**TL;DR:** The Scrum Master (SM) is accountable for establishing Scrum and for the Scrum Team's effectiveness, inside a team that decides for itself who does what, when and how ✅[^scrum]. The UK government's delivery manager is a job accountable for the delivery of products and services and, at its main level, for the performance of the team; its entry level lists setting the team's cadence and tempo as a skill ✅[^ddat-dm]. The two describe different frameworks, so a team that uses both titles has to choose one owner for how well the team works. None of the sources used here defines the project manager.
**Use this when:** a team adopting Scrum keeps a delivery or project manager, someone asks "is the Scrum Master just our project manager?", or a manager wants to set the pace or assign tasks for a self-managing team.
**Not this doc:** decision tables per stage → [decision-rights-raci.md](decision-rights-raci.md); the product side (PO, product manager, project manager) → [po-vs-product-manager-vs-project-manager.md](po-vs-product-manager-vs-project-manager.md); the SM and the project manager in depth → [Scrum master](scrum-master/index.md) and [Project manager](project-manager/index.md).

## Problem
A team that adopts Scrum often keeps its delivery or project manager and treats the SM as the same job renamed. Then two people each think they own how well the team works, or the manager keeps handing out tasks to a team that Scrum makes self-managing, deciding internally who does what, when and how ✅[^scrum]. Inside a Scrum Team there are no sub-teams or hierarchies ✅[^scrum], so a manager who directs the team's daily work sits awkwardly inside it.

## Mental model
**Analogy** (this doc's own, not a source's): a football club. The coach makes sure the team plays the agreed system and gets better at it, while the players decide on the pitch who takes which pass (the SM and a self-managing team). The club's team manager is a graded career post that answers for results and draws up the training calendar (the capability framework's delivery manager). Both care how well the team plays; if both are on the touchline, the club must say which one the team answers to.

**Artifact:** a side-by-side card. Each line is sourced in How it works below; "not stated" means the source says nothing.

```text
Question                        Scrum Guide 2020                     Capability framework / GOV.UK
------------------------------  -----------------------------------  ------------------------------------------
Job title or accountability?    Accountability (Scrum Master)        Job title with 4 levels (delivery manager)
Accountable for                 establishing Scrum; the Scrum        delivery of products and services; at
                                Team's effectiveness                 level 2, the performance of the team
Who decides who does what,      the Scrum Team itself                GOV.UK: the delivery manager helps the team
when and how                    (self-managing)                      get better at organising its own work
Cadence and tempo               not given to one role                associate delivery manager skill: set it,
                                                                     keep it sustainable
Improving how the team works    the Scrum Team, at the Retrospective delivery manager facilitates continuous
                                                                     improvement
Project manager                 not one of the 3 accountabilities    not in the GOV.UK role lists
```

## How it works
1. **The SM's accountability.** The SM is accountable for establishing Scrum as the Scrum Guide defines it, and for the Scrum Team's effectiveness ✅[^scrum].
2. **The team manages itself.** A Scrum Team is one SM, one Product Owner (PO) and Developers, with no sub-teams or hierarchies. It is cross-functional and self-managing: its members decide internally who does what, when and how ✅[^scrum].
3. **The Developers own their plan.** They are always accountable for creating the Sprint Backlog (the plan for the Sprint), instilling quality by adhering to a Definition of Done, adapting their plan each day toward the Sprint Goal, and holding each other accountable as professionals ✅[^scrum].
4. **The team improves itself.** At the Sprint Retrospective, the Scrum Team identifies the most helpful changes to improve its effectiveness ✅[^scrum].
5. **An SM who builds.** If the PO or the SM is actively working on Sprint Backlog items, they take part in the Daily Scrum as a Developer ✅[^scrum].
6. **The capability framework's delivery manager.** It is accountable for the delivery of products and services, with four role levels from associate delivery manager to head of (agile) delivery management ✅[^ddat-dm]. At the delivery manager level it is accountable for the performance of the team: it builds and maintains teams, identifies obstacles and helps the team overcome them, focuses the team on what matters most, and encourages and facilitates continuous improvement ✅[^ddat-dm]. The associate level's skills include setting the team cadence and tempo, ensuring it is sustainable ✅[^ddat-dm]. The same product and delivery family also has an agile coach role ✅[^ddat].
7. **The GOV.UK delivery manager.** It is responsible for setting up the agile environment the team needs, removing blockers to progress, and helping the team get better at autonomously organising its own work ✅[^govuk].
8. **Where the project manager is.** No source used here defines it. The Scrum Guide's three accountabilities are the Developers, the PO and the SM ✅[^scrum]. The GOV.UK role lists name no project manager, and give the project approval processes and project risks to the service owner ✅[^govuk].

**The boundary, as this doc reads it:** the SM's accountability is stated in terms of Scrum, the delivery manager's in terms of delivering products and services. Both cover how well the team works, so on one team they overlap; they do not contradict each other, because each framework speaks only for itself.

## Worked example
**Input:** a team of six Developers and a PO adopts the Scrum Guide 2020 with two-week Sprints. Its delivery manager, at level 2 of the capability framework, is asked to be the SM.

1. **Morning task assignment stops.** The delivery manager has assigned tickets each morning. A Scrum Team decides internally who does what ✅[^scrum], and the Developers adapt their own plan each day ✅[^scrum]. The six Developers now pick their own items.
2. **The accountabilities line up.** The delivery manager's accountability for the team's performance (building the team, clearing obstacles, focus, continuous improvement) ✅[^ddat-dm] overlaps the SM's accountability for the team's effectiveness ✅[^scrum]. One person holds both, and the team now answers to one owner for how it works.
3. **Cadence becomes a team topic.** The framework lists setting the cadence and tempo as a delivery manager skill ✅[^ddat-dm]; a self-managing team decides "when" itself ✅[^scrum]. The GOV.UK delivery manager's duty to help the team organise its own work ✅[^govuk] points the same way, so the SM raises the pace question at the Retrospective, where the Scrum Team identifies its own improvements ✅[^scrum].
4. **The SM picks up an item.** In week two the SM fixes one defect from the Sprint Backlog, and for those days takes part in the Daily Scrum as a Developer ✅[^scrum].

**Output:** one person holds the SM accountability and the delivery manager title. The six Developers assign their own work, the pace is agreed at the Retrospective, and nobody on the team needs the title project manager.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A team has both an SM and a delivery manager | Both are accountable for how well the team works, in different words | The SM for the Scrum Team's effectiveness ✅[^scrum]; the delivery manager for the performance of the team ✅[^ddat-dm]. Different frameworks, no contradiction; the team has to choose one owner |
| The delivery manager sets the cadence for a self-managing team | Two framework readings meet | Scrum Teams decide who does what, when and how ✅[^scrum]; the associate delivery manager's skills include setting the cadence and tempo ✅[^ddat-dm]; the GOV.UK delivery manager helps the team organise its own work ✅[^govuk], which is closer to the Scrum view |
| "The whole team is accountable" meets a RACI chart's single Accountable | Looks like a conflict, is not one | The Scrum Guide makes the entire Scrum Team accountable for the Increment ✅[^scrum]; Wikipedia hedges the one-Accountable rule of RACI (Responsible, Accountable, Consulted, Informed) as what some theories of project management require ✅[^raci-wiki]. Details in [decision-rights-raci.md](decision-rights-raci.md), Lookup notes |
| One person is both SM and PO | The Scrum Guide has no rule for or against it | Its only related line: a PO or SM actively working on Sprint Backlog items takes part in the Daily Scrum as a Developer ✅[^scrum] |
| One person is both SM and PO: the practitioner view (Rank 6) | Mountain Goat Software calls it, in general, a very bad idea and wants two different people | The jobs differ and so do the skills: one decides what gets built, the other helps the team work well enough to build it. Each is probably close to a full-time job, so whoever holds both will almost certainly neglect one ✅[^mgs] |
| The same double role, the lost balance (Rank 6) | The healthy pull between the two roles is gone | The article pictures the PO always asking for more and the SM watching for a team pushed too hard; kept apart, the PO can push freely because the SM acts as the brake ✅[^mgs] |
| The same double role, the exceptions (Rank 6) | Sometimes acceptable, never for long | A small organization that cannot pay for two people is one of the article's exceptions. It says no exception should be permanent, and that the person holding both should understand the difficulties and what the double role may cost them ✅[^mgs] |
| One person is SM, PO and project manager | No saved source covers it | Only the PO-plus-SM double role is sourced; the costs above should not be extended to a third role |

## Takeaways
- When a team uses both the SM and the delivery manager titles, name one owner for how well the team works. [rule-candidate]
- Under Scrum, let the Developers assign their own work; a manager who hands out daily tasks is taking a decision the Scrum Guide gives the team.
- Treat cadence as a team decision raised at the Retrospective, even when a delivery manager's skill list includes setting it.
- Keep the PO and SM in separate people where you can; do not quote the double-role costs for a PO who is also a project manager.

## Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Problem; How it works 1–5 and 8; Worked example; Edge cases. [^scrum]
- [Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/) — Government Digital Service, living. Rank 1. Backs: How it works 6, the agile coach role. [^ddat]
- [Delivery manager (capability framework)](https://ddat-capability-framework.service.gov.uk/delivery-manager.html) — Government Digital Service, living. Rank 1. Backs: Summary; How it works 6; Worked example; Edge cases. [^ddat-dm]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual, living. Rank 1. Backs: How it works 7–8; Worked example step 3; Edge cases, cadence. [^govuk]
- [Responsibility assignment matrix](https://en.wikipedia.org/wiki/Responsibility_assignment_matrix) — Wikipedia, living. Rank 5. Backs: Edge cases, the hedged one-Accountable rule. [^raci-wiki]
- [Can the Product Owner and the Scrum Master Be the Same Person?](https://www.mountaingoatsoftware.com/agile/scrummasters-should-not-also-be-product-owners) — Mountain Goat Software, living. Rank 6. Backs: Edge cases, the PO-plus-SM double role. [^mgs]
- `knowledge/software-roles/role-boundaries-deep-dive.md` — the verified deep dive this doc was synthesized from (not a fact source).
- `research/software-roles/role-boundaries-2026-12-08/` — the research run: saved page text and the judge's verdicts.

## Related
- [How software delivery roles divide decisions and hand off work](role-boundaries-deep-dive.md) — the full deep dive.
- [decision-rights-raci.md](decision-rights-raci.md) — who decides, does, takes part and is told at each stage.
- [po-vs-product-manager-vs-project-manager.md](po-vs-product-manager-vs-project-manager.md) — the product-side boundaries.
- [Software delivery roles](index.md) — the topic index.
- Role subtopics: [Scrum master](scrum-master/index.md), [Project manager](project-manager/index.md), [Product owner](product-owner/index.md), [Architect](architect/index.md), [Software engineer](software-engineer/index.md), [Quality assurance and control](quality-assurance-and-control/index.md), [Designer](designer/index.md).
- [Spec-driven development, end to end](../ai-agents/spec-driven-development-deep-dive.md) — how agent toolkits model team roles such as the Scrum Master.

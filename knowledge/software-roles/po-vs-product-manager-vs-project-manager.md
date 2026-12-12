---
schema: knowledge-doc/v1
type: concept
topic: software-roles
status: verified
applies-to: ["Scrum Guide, November 2020", "GOV.UK Service Manual, as published on 2026-12-08", "Government Digital and Data Profession Capability Framework (formerly DDaT), as published on 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [product-owner, product-manager, project-manager, service-owner, scrum, product-backlog, decision-rights, role-boundaries]
derived-from: [software-roles/role-boundaries-deep-dive.md]
ranked-sources: true
---

# Product Owner, product manager and project manager: where the sources draw the lines

## Summary
**TL;DR:** In Scrum, the Product Owner (PO) is an accountability held by one person, not a committee: it owns the Product Goal and the order of the Product Backlog ✅[^scrum]. The UK government's product manager is a job with five levels that makes priority decisions for its teams ✅[^ddat-pm]; in a GOV.UK service team it defines the product vision, prioritises user stories each sprint and accepts them when complete ✅[^govuk]. No source saved for this doc defines product manager against Product Owner, and the project-manager side is thin: none of these sources defines the role, and in a GOV.UK team the project duties (approval processes, project risks) sit with the service owner ✅[^govuk].
**Use this when:** a team has a PO, a product manager and a project manager (or two of them) and nobody is sure who orders the work, who accepts it, or who owns approvals and risk; or a team that runs Scrum has to name its PO from people who hold other titles.
**Not this doc:** decision tables for every Scrum and GOV.UK stage → [decision-rights-raci.md](decision-rights-raci.md); Scrum Master versus delivery or project manager → [scrum-master-vs-project-manager.md](scrum-master-vs-project-manager.md); the PO and the project manager in depth → [Product owner](product-owner/index.md) and [Project manager](project-manager/index.md).

## Problem
Organizations hire a "product owner", a "product manager" and a "project manager" and expect the three titles to split the work between them. The sources do not define three parallel jobs. The Scrum Guide defines no job titles at all, only three accountabilities inside one Scrum Team: the Developers, the PO and the Scrum Master ✅[^scrum]. The GOV.UK Service Manual lists the product manager and the service owner among the roles a service team must have, and names no project manager in its required or optional roles ✅[^govuk]. When the titles meet on one team, two people may each believe they order the backlog, or nobody may own approvals and risk.

## Mental model
**Analogy** (this doc's own, not a source's): building a house for a client. The client's single representative decides which rooms get built first and has the final say on the order (the PO). A property company's product lead is a career post: at one level it looks after one house, at a higher level a whole estate (the capability framework's product manager). The person who holds the permits and keeps the risk register is a third job again (the GOV.UK service owner). Nothing stops one person from wearing two of these hats, but each hat is answerable for different things.

**Artifact:** a side-by-side card of who holds what. Each line is sourced in How it works below; "not stated" means the source says nothing.

```text
Question                      Scrum Guide 2020                  GOV.UK service team / capability framework
----------------------------  --------------------------------  ---------------------------------------------
Job title or accountability?  Accountability (Product Owner)    Job title with 5 levels (product manager)
How many people?              One person, not a committee       not stated
Sets the goal                 PO: the Product Goal              product manager, with the team: product vision
Orders the work               PO: Product Backlog order         product manager: user stories each sprint
Accepts finished work         no acceptance step; DoD is the    product manager accepts user stories
                              quality bar the Developers meet
Approvals and project risk    not assigned                      service owner
Scope above one team          not stated                        lead product manager: portfolio or
                                                                end-to-end service
Project manager               not one of the 3 accountabilities not in the GOV.UK role lists
```

DoD = Definition of Done, the Scrum Team's shared quality standard for finished work.

## How it works
1. **The PO's accountability.** The PO is accountable for maximizing the value of the product that results from the Scrum Team's work, and for effective Product Backlog management. That includes developing and explicitly communicating the Product Goal, and creating and ordering Product Backlog items ✅[^scrum].
2. **How a PO decision binds others.** For Product Owners to succeed, the entire organization must respect their decisions, which show in the content and ordering of the Product Backlog. The PO is one person, not a committee, and may represent the needs of many stakeholders. Those wanting to change the Product Backlog can do so by trying to convince the PO ✅[^scrum].
3. **Delegation.** The PO may do the backlog work or delegate it to others, and remains accountable either way ✅[^scrum]. A product manager or analyst can therefore write and order items without becoming the PO.
4. **Two more PO powers.** Only the PO has the authority to cancel a Sprint, which could happen if the Sprint Goal becomes obsolete ✅[^scrum]. At Sprint Planning the PO proposes how the product could increase its value, and the whole Scrum Team then defines the Sprint Goal ✅[^scrum].
5. **No acceptance step in Scrum.** The Scrum Guide gives the PO no step for accepting finished work. The Developers are accountable for instilling quality by adhering to a Definition of Done and are required to conform to it ✅[^scrum].
6. **The capability framework's product manager.** A product manager makes sure products provide value and achieve the right outcomes by balancing user and business needs, and makes decisions on priorities for their teams ✅[^ddat-pm]. There are five role levels, from associate product manager to head of product, and a lead product manager is responsible for a product portfolio or an end-to-end service ✅[^ddat-pm].
7. **The GOV.UK product manager.** It works with the delivery team to define the future goal of the service (the "product vision"), prioritise user stories for each sprint, and accept user stories when complete ✅[^govuk].
8. **The GOV.UK service owner.** It must have the decision-making authority to deliver on all aspects of a project. It makes sure the necessary project and approval processes are followed, and identifies and mitigates risks to the project ✅[^govuk]. Quality is the responsibility of the entire team, and the final responsibility lies with the service owner ✅[^govuk].
9. **Where the project manager is.** Not in the Scrum Guide, whose three accountabilities are the Developers, the PO and the Scrum Master ✅[^scrum]. Not in the GOV.UK role lists ✅[^govuk]. Not in the capability framework's product and delivery family either, which lists agile coach, business analyst, delivery manager, digital portfolio manager, product manager, programme delivery manager and service owner ✅[^ddat]. The run behind this doc could not save the Project Management Institute (PMI) pages, so no source here defines the role.

**The lines, as this doc reads them** (a reading of two frameworks, not a published comparison): the GOV.UK product manager's vision and sprint priorities cover the ground the Scrum Guide gives the PO. The capability framework's product manager can scale beyond one team, up to a portfolio. The project-type duties that teams often give a project manager (approvals, risk) sit with the service owner in the GOV.UK model.

## Worked example
**Input:** a GOV.UK-style service team adopts the Scrum Guide 2020 with two-week Sprints. It already has a product manager, a service owner and a delivery manager, and a Product Backlog of 40 items. It must name its PO.

1. **Rule out a shared PO.** The PO is one person, not a committee ✅[^scrum], so "the product manager and the service owner together" is not an option.
2. **Match the duties.** The product manager defines the product vision and prioritises user stories for each sprint ✅[^govuk]. Those match the PO's Product Goal and backlog order ✅[^scrum]. The product manager becomes the PO.
3. **Handle acceptance.** The product manager has accepted stories when complete ✅[^govuk]. Under Scrum, the quality bar is the Definition of Done, which the Developers are required to conform to ✅[^scrum]. The team keeps the habit of showing work to the PO, but a story that misses the Definition of Done is not finished, whoever accepts it.
4. **Place the service owner.** The service owner keeps the decision-making authority over the project, the approval processes and the project risks ✅[^govuk]. When it wants the backlog reordered, it does what anyone else does: it tries to convince the PO ✅[^scrum], because the entire organization must respect the PO's decisions ✅[^scrum].
5. **Delegate without moving the accountability.** The PO asks a colleague to write 10 of the 40 items. The PO remains accountable for them ✅[^scrum].

**Output:** one PO (the former product manager), who orders all 40 items. The service owner keeps approvals, project risk and the final responsibility for quality. Nobody on the team holds the title project manager, and no source used here says one is needed.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A committee, or two managers, act as PO | Not Scrum as the Guide defines it | The PO is one person, not a committee ✅[^scrum] |
| A senior manager reorders the backlog directly | Bypasses the PO; under Scrum the route is to convince the PO | The entire organization must respect the PO's decisions ✅[^scrum] |
| The product manager is a lead product manager with several teams | Its scope is a portfolio or an end-to-end service, wider than one Scrum Team | Lead level is responsible for a product portfolio or an end-to-end service ✅[^ddat-pm]; a Scrum Team has one PO ✅[^scrum]; the sources do not say how the two fit |
| The product manager accepts a story, the service owner disagrees on quality | No rule decides it | The Service Manual gives acceptance to one role and final quality responsibility to the other without linking them ✅[^govuk]; see [decision-rights-raci.md](decision-rights-raci.md), Lookup notes |
| Someone cites "the definition" of product manager versus PO | No such source was saved for this doc | The overlap above is this doc's reading of the GOV.UK and Scrum texts, not a published comparison |
| One person is asked to be PO and project manager, or PO, Scrum Master and project manager | No saved source covers the cost | Only the PO-plus-Scrum Master double role is sourced, from a Rank 6 practitioner article; see [scrum-master-vs-project-manager.md](scrum-master-vs-project-manager.md), Edge cases. Its costs should not be extended to the project manager |

## Takeaways
- Name exactly one person as PO; everyone else, managers included, changes the backlog by convincing that person. [rule-candidate]
- When a product manager becomes PO, write down that approvals, project risk and the final say on quality stay with the service owner (or whoever holds them), so the two do not collide over acceptance.
- Do not quote a framework for "product manager versus product owner": none of the sources here compares the two directly.
- For what a project manager owns, go to the [project manager subtopic](project-manager/index.md); this doc's sources do not define it.

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Problem; How it works 1–5 and 9; Worked example; Edge cases. [^scrum]
- [Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/) — Government Digital Service, living. Rank 1. Backs: How it works 9, the product and delivery family. [^ddat]
- [Product manager (capability framework)](https://ddat-capability-framework.service.gov.uk/product-manager.html) — Government Digital Service, living. Rank 1. Backs: Summary; How it works 6; Edge cases, lead product manager. [^ddat-pm]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual, living. Rank 1. Backs: Summary; Problem; How it works 7–9; Worked example; Edge cases. [^govuk]
- `knowledge/software-roles/role-boundaries-deep-dive.md` — the verified deep dive this doc was synthesized from (not a fact source).
- `research/software-roles/role-boundaries-2026-12-08/` — the research run: saved page text and the judge's verdicts.

## Related
- [How software delivery roles divide decisions and hand off work](role-boundaries-deep-dive.md) — the full deep dive.
- [decision-rights-raci.md](decision-rights-raci.md) — who decides, does, takes part and is told at each stage.
- [scrum-master-vs-project-manager.md](scrum-master-vs-project-manager.md) — the team-process side, and the PO-plus-Scrum Master double role.
- [Software delivery roles](index.md) — the topic index.
- Role subtopics: [Product owner](product-owner/index.md), [Project manager](project-manager/index.md), [Scrum master](scrum-master/index.md), [Architect](architect/index.md), [Software engineer](software-engineer/index.md), [Quality assurance and control](quality-assurance-and-control/index.md), [Designer](designer/index.md).
- [Spec-driven development, end to end](../ai-agents/spec-driven-development-deep-dive.md) — how agent toolkits name agents after roles such as product manager.

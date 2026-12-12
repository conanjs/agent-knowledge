---
schema: knowledge-doc/v1
type: reference
topic: software-roles
status: verified
applies-to: ["Scrum Guide, November 2020", "GOV.UK Service Manual, as published on 2026-12-08", "Government Digital and Data Profession Capability Framework (formerly DDaT), as published on 2026-12-08", "GitHub Copilot cloud agent docs, as published on 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [raci, decision-rights, scrum, product-owner, scrum-master, developers, service-owner, product-manager, delivery-manager, ai-agents, pull-requests]
derived-from: [software-roles/role-boundaries-deep-dive.md]
ranked-sources: true
---

# Decision rights by delivery stage: who decides, does, takes part and is told

## Summary
**TL;DR:** The tables below list, decision by decision, who decides, who does the work, who takes part and who is told. They use the sources' own words: the Scrum Guide 2020, the GOV.UK Service Manual, the UK Government Digital and Data capability framework, and GitHub's docs for its Copilot cloud agent. The columns follow RACI (Responsible, Accountable, Consulted, Informed), but that mapping is this doc's: none of the four sources uses RACI letters. Scrum makes the entire Scrum Team accountable for each Increment ✅[^scrum], while the single-Accountable rule of RACI is something only "some theories of project management" require ✅[^raci-wiki].
**Use this when:** you need to say who holds a decision at one stage of delivery, build a RACI chart for a team that runs Scrum or a GOV.UK-style service team, or settle who may approve a pull request (PR) that an AI coding agent opened.
**Not this doc:** where the Product Owner, product manager and project manager differ → [po-vs-product-manager-vs-project-manager.md](po-vs-product-manager-vs-project-manager.md); Scrum Master versus delivery or project manager → [scrum-master-vs-project-manager.md](scrum-master-vs-project-manager.md); each role in depth → the role subtopics under [Software delivery roles](index.md).

## Scope
**What the catalog covers.** Four tables: one Scrum Team under the Scrum Guide 2020; a GOV.UK service team; the decision statements of two roles in the UK Government Digital and Data Profession Capability Framework, whose name until 1 December 2023 was "Digital, Data and Technology (DDaT) Profession Capability Framework" ✅[^ddat]; and the steps of a PR opened by GitHub's Copilot cloud agent. Versions are those in `applies-to`.

**RACI terms, as Wikipedia (Rank 5) gives them.** A RACI matrix (the article's title calls it a responsibility assignment matrix) is a project management technique: it assigns each stakeholder one of four participation types for each task or deliverable ✅[^raci-wiki].
- **Responsible (R):** the people who do the task. Every task has at least one, and more people can be delegated to help them ✅[^raci-wiki].
- **Accountable (A):** the one person who finally answers for the task being done correctly. They hand the work to the Responsible people and sign off what those people deliver ✅[^raci-wiki].
- **Consulted (C):** people asked for their opinion, such as subject-matter experts; the exchange runs both ways ✅[^raci-wiki].
- **Informed (I):** people told how the task is going, often only once it is finished; the message runs one way ✅[^raci-wiki].

**How the columns map.** "Decides" stands for A, "Does" for R, "Takes part" for C and "Told" for I. Each cell keeps its source's verb (accountable, responsible, final responsibility). A dash (—) means the source names nobody for that cell.

**Analogy.** Think of a recipe card that says who picks the dish, who cooks it, who tastes it before it goes out, and who is told it is ready. Each framework fills in the same card with its own staff.

**Not covered.** The Project Management Institute's (PMI) own RACI wording: the run that produced this doc could not save the Project Management Body of Knowledge (PMBOK) text. Also not covered: decisions assigned to a project manager, because none of these sources assigns any; the [project manager subtopic](project-manager/index.md) covers that role from other sources.

## Catalog

**Scrum Team (Scrum Guide 2020).** PO = Product Owner, SM = Scrum Master.

| Stage | Decision | Decides | Does | Takes part | Told | Source |
|---|---|---|---|---|---|---|
| Product planning | Product Goal | PO: accountable for developing and explicitly communicating it | PO, or others the PO delegates to; the PO remains accountable | Stakeholders, whose needs the PO may represent in the Product Backlog | — | ✅[^scrum] |
| Product planning | Order of Product Backlog items | PO: accountable for ordering them | PO or a delegate; the PO remains accountable | Anyone wanting a change, by trying to convince the PO | The entire organization, which must respect the PO's decisions; they show in the backlog's content and order | ✅[^scrum] |
| Refinement | Size of backlog items | The Developers who will do the work are responsible for sizing | Developers | PO, who may influence them by helping them understand and select trade-offs | — | ✅[^scrum] |
| Sprint Planning | Sprint Goal | Whole Scrum Team, which collaborates to define it; it must be finalized before Sprint Planning ends | Whole Scrum Team | PO, who proposes how the product could increase its value | — | ✅[^scrum] |
| Sprint Planning | Items selected for the Sprint | Developers | Developers | PO, through discussion | — | ✅[^scrum] |
| Sprint Planning and Sprint | How to turn items into an Increment | Developers, at their sole discretion; no one else tells them how | Developers | — | — | ✅[^scrum] |
| During the Sprint | Change of scope | No change is made that would endanger the Sprint Goal; scope may be clarified and renegotiated with the PO | — | PO | — | ✅[^scrum] |
| Every day | The plan for the day | Developers, always accountable for adapting their plan toward the Sprint Goal | Developers | A PO or SM actively working on Sprint Backlog items, who takes part in the Daily Scrum as a Developer | — | ✅[^scrum] |
| Quality | Definition of Done | The organization, if its standards include one (all Scrum Teams must follow it as a minimum); otherwise the Scrum Team must create one | Developers, who are required to conform to it | — | — | ✅[^scrum] |
| Any time | Cancel the Sprint | Only the PO has the authority; a Sprint could be cancelled if its Sprint Goal becomes obsolete | PO | — | — | ✅[^scrum] |
| Sprint Review | What to do next | Attendees collaborate; the Product Backlog may be adjusted | Scrum Team | Stakeholders who attend | — | ✅[^scrum] |
| Sprint Retrospective | Changes to how the team works | Scrum Team, which identifies the most helpful changes to improve its effectiveness | Scrum Team | — | — | ✅[^scrum] |
| Throughout | Scrum adoption and team effectiveness | SM: accountable for establishing Scrum as the Guide defines it, and for the Scrum Team's effectiveness | — | — | — | ✅[^scrum] |
| Every Sprint | A valuable, useful Increment | The entire Scrum Team is accountable | — | — | — | ✅[^scrum] |

**GOV.UK service team (Service Manual).**

| Area | Decision or duty | Holder (source's wording) | Works with | Source |
|---|---|---|---|---|
| Direction | The future goal of the service (the "product vision") | Product manager defines it | The delivery team | ✅[^govuk] |
| Sprint priorities | Which user stories come first in each sprint | Product manager prioritises them | The delivery team | ✅[^govuk] |
| Acceptance | Whether a user story is complete | Product manager accepts it | The delivery team | ✅[^govuk] |
| Authority | Delivering on all aspects of a project | Service owner, who must have the decision-making authority | — | ✅[^govuk] |
| Approvals and risk | Following project and approval processes; project risks | Service owner makes sure the processes are followed, and identifies and mitigates the risks | — | ✅[^govuk] |
| Quality | Quality of the service | The entire team; the final responsibility lies with the service owner | A quality assurer, who can work short term to build quality in and should leave the team able to manage quality itself | ✅[^govuk] |
| Ways of working | The agile environment, blockers, self-organisation | Delivery manager is responsible for setting up the environment, removing blockers, and helping the team get better at autonomously organising its own work | Whole team | ✅[^govuk] |
| Technical direction | Technical requirements and improvements | Technical architects decide on them | Delivery teams and third parties; developers advise on the technical feasibility of designs | ✅[^govuk] |
| Design and build | Designing, building and iterating the service on user needs | The whole team must work together, in particular designers, user researchers, content designers and developers | — | ✅[^govuk] |

**Capability framework: what two roles decide or answer for.**

| Role and level | Decision or accountability | Source |
|---|---|---|
| Product manager | Makes decisions on priorities for their teams | ✅[^ddat-pm] |
| Lead product manager | Responsible for a product portfolio or an end-to-end service | ✅[^ddat-pm] |
| Delivery manager (the role) | Accountable for the delivery of products and services | ✅[^ddat-dm] |
| Delivery manager (level 2 of 4) | Accountable for the performance of the team | ✅[^ddat-dm] |

**A PR opened by GitHub's Copilot cloud agent.**

| Step | Who may | Who does | Who may not | Source |
|---|---|---|---|---|
| Start the agent | Users with write access to the repository | The agent | Users without write access | ✅[^gh-agent] |
| Write the commits | — | The agent: commits are authored by Copilot, with the developer who assigned the issue marked as co-author; each commit message links to the agent session logs | — | ✅[^gh-agent] |
| Run GitHub Actions workflows | By default, a user with write access, who clicks "Approve and run workflows" after the code is reviewed; workflows can instead be configured to run automatically | — | — | ✅[^gh-agent] |
| Mark ready, approve, merge | A human must review and merge the agent's draft PRs | — | The agent cannot mark its PRs ready for review, approve them or merge them | ✅[^gh-agent] |
| Approve | Another reviewer | — | The user who asked the agent to create the PR; PR authors cannot approve their own PRs, and a user who assigned Copilot to an issue cannot approve the PR Copilot raised for it | ✅[^gh-agent] ✅[^gh-review] |
| Extra approval | When the agent opens the PR under its own app identity, one more approval is required before merge, as long as the repository already requires at least one; on by default in rulesets, where administrators can turn it off, and always applied by branch protection rules | — | — | ✅[^gh-agent] |
| Count Copilot's own review | — | — | Approvals by GitHub Copilot appear in the approvals list but do not count toward merge requirements | ✅[^gh-review] |
| Merge without approval | Repository owners and administrators can merge a PR even if it has not received an approving review | — | — | ✅[^gh-review] |

## Lookup notes
- **Scrum's "accountable" is not RACI's single A.** The Scrum Guide uses the word for a whole team and for several holders at once: the entire Scrum Team is accountable for the Increment, the Developers are always accountable for four things, and the PO and the SM each have their own accountabilities ✅[^scrum]. Wikipedia hedges the one-Accountable rule as what some theories of project management require ✅[^raci-wiki]. A ClickUp guide (Rank 6) makes it a hard rule of one A per task. Its reason: two people who share the A each assume the other is following up, so in practice the task has no A at all ✅[^clickup]. When two people really do share authority, it sends the question up to their common manager, who picks one of them as the decision-maker and moves the other to Consulted ✅[^clickup]. Read together, the two frameworks do not contradict each other: Scrum's unit is a team outcome, RACI's is one task. The nearest Scrum comes to a single A is the PO, who is one person, not a committee ✅[^scrum].
- **Delegation keeps the A in place.** The PO may delegate backlog work but remains accountable ✅[^scrum], the same split as RACI's Accountable delegating work to those Responsible ✅[^raci-wiki].
- **Two GOV.UK cells meet without a rule.** Acceptance of each story sits with the product manager, the last word on quality with the service owner, and the Service Manual page leaves open what happens when they disagree ✅[^govuk].
- **"A human must merge" has an exception.** The agent docs require a human to review and merge the agent's PRs ✅[^gh-agent], yet repository owners and administrators can merge without an approving review ✅[^gh-review]. So the guarantee binds the agent, not the people with admin rights on the repository.
- **One vendor only.** The PR table covers GitHub's Copilot cloud agent; other agents and code hosts are not covered by these sources.
- **How RACI charts go wrong** (ClickUp, Rank 6) ✅[^clickup]:
  - **Too many C's.** The guide calls this the most common way a chart swells: list twelve people as Consulted where two would do, and consulting them becomes a source of delay.
  - **Too many rows.** It recommends 10 to 30 rows, since nobody reads a 200-row chart while the work is under way.
  - **Rank on display.** When senior executives are marked Accountable for everything to show status, the chart stops clarifying anything.
  - **Built too late.** A chart drawn up only after people have argued over who was accountable records the dispute instead of preventing it.

## Takeaways
- Next to any RACI letter you assign from a framework, keep the framework's own verb (accountable, responsible, final responsibility), so a reader can check the mapping. [rule-candidate]
- Name one person per decision row even on a Scrum Team; the PO's backlog decisions are the model the Scrum Guide itself gives.
- For an AI agent's PR on GitHub, the person who assigned the work is not an approver: plan for a second human, and remember that administrators can bypass the review.
- Leave cells empty (—) where the source assigns nobody, rather than filling them from habit.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Catalog, Scrum Team table; Lookup notes, Scrum's "accountable" and delegation. [^scrum]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual, living. Rank 1. Backs: Catalog, GOV.UK service team table; Lookup notes, acceptance versus final quality responsibility. [^govuk]
- [Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/) — Government Digital Service, living. Rank 1. Backs: Scope, the framework's former name. [^ddat]
- [Product manager (capability framework)](https://ddat-capability-framework.service.gov.uk/product-manager.html) — Government Digital Service, living. Rank 1. Backs: Catalog, capability framework table. [^ddat-pm]
- [Delivery manager (capability framework)](https://ddat-capability-framework.service.gov.uk/delivery-manager.html) — Government Digital Service, living. Rank 1. Backs: Catalog, capability framework table. [^ddat-dm]
- [Risks and mitigations for GitHub Copilot cloud agent](https://docs.github.com/en/copilot/concepts/agents/cloud-agent/risks-and-mitigations) — GitHub Docs, living. Rank 1. Backs: Catalog, PR table; Lookup notes, human merge. [^gh-agent]
- [Approving a pull request with required reviews](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) — GitHub Docs, living. Rank 1. Backs: Catalog, PR table; Lookup notes, administrator merge. [^gh-review]
- [Responsibility assignment matrix](https://en.wikipedia.org/wiki/Responsibility_assignment_matrix) — Wikipedia, living. Rank 5. Backs: Summary; Scope, RACI terms; Lookup notes, the hedged one-Accountable rule and delegation. [^raci-wiki]
- [RACI Matrix: How to Build One](https://clickup.com/learn/topic/project-management/terms/raci-matrix/) — ClickUp, living. Rank 6. Backs: Lookup notes, the one-A rule and how charts go wrong. [^clickup]
- `knowledge/software-roles/role-boundaries-deep-dive.md` — the verified deep dive this doc was synthesized from (not a fact source).
- `research/software-roles/role-boundaries-2026-12-08/` — the research run: saved page text and the judge's verdicts.

## Related
- [How software delivery roles divide decisions and hand off work](role-boundaries-deep-dive.md) — the full deep dive, with Conway's law, Team Topologies, levels and misconceptions.
- [po-vs-product-manager-vs-project-manager.md](po-vs-product-manager-vs-project-manager.md) — the product-side boundaries behind the Scrum and GOV.UK tables.
- [scrum-master-vs-project-manager.md](scrum-master-vs-project-manager.md) — who owns how the team works.
- [Software delivery roles](index.md) — the topic index.
- Role subtopics: [Scrum master](scrum-master/index.md), [Product owner](product-owner/index.md), [Project manager](project-manager/index.md), [Architect](architect/index.md), [Software engineer](software-engineer/index.md), [Quality assurance and control](quality-assurance-and-control/index.md), [Designer](designer/index.md).
- [Spec-driven development, end to end](../ai-agents/spec-driven-development-deep-dive.md) — human approval gates between stages in agent toolkits.

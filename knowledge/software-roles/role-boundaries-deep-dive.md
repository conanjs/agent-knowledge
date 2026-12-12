---
schema: deep-dive/v1
topic: software-roles
status: verified
applies-to: ["Scrum Guide, November 2020", "SFIA 9", "Government Digital and Data Profession Capability Framework (formerly DDaT), as published on 2026-12-08", "GOV.UK Service Manual, as published on 2026-12-08", "Team Topologies key concepts, as published on 2026-12-08", "GitHub Copilot cloud agent docs, as published on 2026-12-08"]
last-updated: 2026-12-09
last-verified: 2026-12-09
synthesized-into:
  - { path: software-roles/decision-rights-raci.md, on: 2026-12-09 }
  - { path: software-roles/po-vs-product-manager-vs-project-manager.md, on: 2026-12-09 }
  - { path: software-roles/scrum-master-vs-project-manager.md, on: 2026-12-09 }
tags: [roles, raci, decision-rights, scrum, product-owner, product-manager, delivery-manager, scrum-master, quality-assurance, quality-control, tester, architect, tech-lead, staff-engineer, conways-law, team-topologies, sfia, ddat, ai-agents]
ranked-sources: true
---

# How software delivery roles divide decisions and hand off work

## Summary

**TL;DR:** Each public framework gives decisions to named accountabilities, not to job titles. In Scrum, the Product Owner, one person, decides what the product does next. The Developers decide how to do the work. The Scrum Master is accountable for how well the team works. The GOV.UK service team model splits similar decisions between a product manager, a service owner and a delivery manager. Conway's 1968 paper argues that a design copies the communication structure of the organization that produced it, so where you draw role and team boundaries shapes the system.
**Use this when:** you need to say who decides, who does the work and who is only consulted at a stage of delivery; when two roles (product owner and product manager, scrum master and delivery or project manager, QA and tester, architect and tech lead) seem to overlap; when one person is asked to hold several roles; or when an AI coding agent starts opening pull requests on a team.
**Depth:** a decision matrix built from the Scrum Guide 2020 and the GOV.UK Service Manual. The boundaries between neighbouring roles. Role levels in SFIA 9 and the UK Government Digital and Data Capability Framework. Conway's law in Conway's own paper, and Team Topologies' team types and interaction modes. One vendor's rules on who must review an AI agent's pull request. Three misconceptions, with their harm and what to do instead, and the ways RACI is misused. PMI's own RACI text, the PMI Agile Practice Guide and the project manager role are not covered: no public copy of those could be saved (see §1, Scope).

## 1. Mental model

### The problem

A delivery team makes the same few decisions over and over: what to build next, how to build it, whether it is good enough, whether to ship it, and how the team itself should work. When two people both believe they own one of those decisions, the work stalls. When nobody believes they own it, the decision goes unmade. Role names do not settle it, because frameworks use the same title for different scopes (§6).

### The thesis

Frameworks assign *decisions*, not titles. The Scrum Guide does not define job titles. It defines three accountabilities inside one Scrum Team (the Developers, the Product Owner and the Scrum Master), and it makes the entire Scrum Team accountable for creating a valuable, useful Increment every Sprint ✅[^scrum]. A RACI matrix (Responsible, Accountable, Consulted, Informed) is the project management technique that records this kind of split. It assigns one of the four participation types to each stakeholder for each task or deliverable ✅[^raci-wiki].

The structure of the teams matters as much as the roles inside them. Conway's own informal statement is that any organization that designs a system will inevitably produce a design whose structure is a copy of the organization's communication structure ✅[^conway].

### An analogy

Think of a newspaper. The editor decides which stories run and in what order (what to build). The reporter decides how to write the story (how to build it). The copy desk checks the finished text (quality control). The managing editor keeps the newsroom running and removes obstacles (how the team works). If the editor starts rewriting sentences, or the reporter picks the front page, the paper still comes out, but nobody can say who is answerable for a bad front page. The section desks also shape the paper: a paper with a sports desk ends up with a sports section, which is Conway's law in miniature.

### Scope

In scope:
- who decides, who does the work and who is consulted, per delivery stage;
- the boundaries between neighbouring roles;
- what holding two accountabilities costs;
- role levels across roles;
- how team design creates or removes handoffs;
- what one vendor's docs say about who must review an AI agent's pull request.

Out of scope:
- each role in depth (the role subtopics under `software-roles/` cover that);
- how AI agents work (`ai-agents/` covers that);
- any one company's ladder.

Not covered for want of a saved source:
- PMI's own wording of RACI;
- the PMI Agile Practice Guide's team roles;
- the project manager role itself.

The pmi.org pages refused automated fetches, and the guides are PDFs that could not be saved. The closest roles that public sources describe are the GOV.UK delivery manager and service owner (§5.2).

## 2. Concept architecture

### RACI's four participation types

Wikipedia summarizes the four types as follows ✅[^raci-wiki].

| Letter | Meaning |
|---|---|
| R, Responsible | Those who complete the task. At least one role is Responsible, and others can be delegated to assist |
| A, Accountable | The one ultimately answerable for the correct completion of the task or deliverable, who delegates the work to those responsible. Accountable stakeholders sign off and approve the work that Responsible stakeholders provide |
| C, Consulted | Those whose opinions are sought, such as subject-matter experts, with two-way communication |
| I, Informed | Those kept up to date on progress, often only on completion, with one-way communication |

The article cites section 9.1.2.1, "Organization Charts and Position Descriptions", of the PMBOK Guide, 5th edition (PMI, 2013, p. 262) ✅[^raci-wiki]. This doc could not save the PMBOK text itself.

### The Scrum Team: three accountabilities

- **Composition and self-management.** A Scrum Team consists of one Scrum Master, one Product Owner and Developers, with no sub-teams or hierarchies. Scrum Teams are cross-functional (the members have all the skills needed to create value each Sprint) and self-managing: they decide internally who does what, when and how ✅[^scrum].
- **Product Owner.** Accountable for maximizing the value of the product that results from the Scrum Team's work, and for effective Product Backlog management. That management includes developing and communicating the Product Goal, and creating and ordering Product Backlog items ✅[^scrum].
- **Developers and Scrum Master.** The Developers are always accountable for:
  - creating the Sprint Backlog (the plan for the Sprint);
  - instilling quality by adhering to a Definition of Done;
  - adapting their plan each day toward the Sprint Goal;
  - holding each other accountable as professionals.

  The Scrum Master is accountable for establishing Scrum as the Scrum Guide defines it, and for the Scrum Team's effectiveness ✅[^scrum].

### The GOV.UK service team: named roles

The GOV.UK Service Manual says a team building a government service needs these roles or skills, either in the team or available to it: product manager, service owner, delivery manager, user researcher, content designer, designer and developer. Depending on the service's size and complexity, the team might also need a performance analyst, a technical architect, a DevOps engineer, a business analyst, and quality assurers and testers ✅[^govuk].

The capability framework behind those roles groups them into families. Its former name, until 1 December 2023, was "Digital, Data and Technology (DDaT) Profession Capability Framework" ✅[^ddat]. The families:
- architecture roles, among them solution architect and technical architect;
- product and delivery roles: agile coach, business analyst, delivery manager, digital portfolio manager, product manager, programme delivery manager and service owner;
- quality assurance testing (QAT) roles: quality assurance test analyst, test engineer and test manager;
- software development roles;
- user-centred design roles.

### Quality assurance versus quality control

ISO 9000 defines quality assurance as the "part of quality management focused on providing confidence that quality requirements will be fulfilled". The Wikipedia article quotes this definition and contrasts QA's defect *prevention* with quality control's defect *detection*. It describes QA as process measurement and monitoring in a feedback loop that prevents errors, while quality control is focused on process output ✅[^qa-wiki]. In everyday terms, QA asks whether the way we work will produce a good product, and QC asks whether this product is good. A tester performs testing, which feeds both (§6.2).

### Technical leadership: Staff-plus archetypes

Will Larson's StaffEng guide names four common archetypes of Staff-plus roles. Two of them, and one related role, matter for role boundaries ✅[^staffeng].
- **Tech Lead:** guides the approach and execution of a particular team, and partners closely with a single manager (sometimes two or three in a focused area);
- **Architect:** responsible for the direction, quality and approach within a critical area;
- **Tech Lead Manager:** some companies have this role. It is similar to the Tech Lead archetype, but sits on the engineering manager ladder and includes people management.

### Teams: four types, three interaction modes

Team Topologies names four team types ✅[^tt].
- **stream-aligned:** aligned to a flow of work, usually from a segment of the business domain;
- **enabling:** helps a stream-aligned team overcome obstacles, and also detects missing capabilities;
- **complicated subsystem:** used where significant mathematical, calculation or technical expertise is needed;
- **platform:** a grouping of other team types that provides a compelling internal product to speed up delivery by stream-aligned teams.

It says there are only three ways teams should interact ✅[^tt].
- **Collaboration:** working together for a defined period to discover new things;
- **X-as-a-Service:** one team provides something as a service and another consumes it;
- **Facilitating:** one team helps and mentors another. The same page also calls this mode "Facilitation".

### Levels: SFIA and the capability framework

SFIA 9 defines seven levels of responsibility and accountability ✅[^sfia]. Autonomy, influence and complexity, together with knowledge and business skills and behavioural factors, define each level ✅[^sfia-attrs]. The capability framework instead attaches a list of required skills to each role level. Each skill has one of four levels: awareness, working, practitioner or expert ✅[^ddat].

## 3. How it works

### Conway's mechanism: interfaces follow negotiations

Conway's argument runs from the design team to the design ✅[^conway].

1. **Organizing is already designing.** Organizing a design team means some design decisions have already been made. For any team organization, some design alternatives cannot be pursued effectively because the communication paths for them do not exist, so no design group is both organized and unbiased.
2. **Every interface was negotiated, so the system mirrors the organization.** If two parts of a system communicate, the groups that designed them must have negotiated and agreed on an interface specification. If they do not communicate, there was nothing to negotiate. Conway calls this structure-preserving relationship a homomorphism, from the graph of the system to the graph of its design organization.
3. **Rigid organizations stamp their image.** To the extent that an organization's communication structure is not completely flexible, it will stamp an image of itself on every design it produces. The larger the organization, the less flexible it is and the stronger the effect.
4. **Conway's prescription.** A design effort should be organized according to the need for communication.

The practical consequence for roles: a handoff between two roles or teams becomes an interface in the product, whether or not anyone designed it.

### How handoffs cost time

The Team Topologies key-concepts page describes how handoffs and team boundaries cost time ✅[^tt].
- **No handoffs in a stream-aligned team.** Stream-aligned teams own an entire slice of the business domain end to end, as "You Built It, You Run It" teams, with no hand-offs to other teams for any purpose.
- **Load.** Each new tool, responsibility or domain given to a team taxes its mental bandwidth.
- **Cost of each mode.** Collaboration is high bandwidth and high cost. X-as-a-Service is minimal interaction, with low cost and clear boundaries. Facilitating is temporary and focused.

The project's "fast flow" page adds two more costs ✅[^tt-flow].
- **Siloed organizations hand over a lot.** In functionally siloed organizations there are plenty of handovers on the path to production, adding delays and waiting times, even when they practise DevOps.
- **Software too big to hold in one's head** takes more time to switch context and causes more bugs and rework.

So moving a decision across a team boundary has a price, and the interaction mode says how high.

### How a Product Owner's decision travels

The Scrum Guide sets three rules for the Product Owner's decisions ✅[^scrum].
- **Others must respect them.** The entire organization must respect the Product Owner's decisions, which are visible in the content and ordering of the Product Backlog and in the Increment inspected at the Sprint Review.
- **One person, not a committee.** The Product Owner may represent many stakeholders in the Product Backlog. Those wanting to change the Product Backlog can do so by trying to convince the Product Owner.
- **Delegation keeps accountability.** The Product Owner may do the backlog work or delegate it, but remains accountable.

That last rule is the Scrum form of RACI's split between the one who answers for the result and those who do the work.

### How autonomy grows with level (SFIA)

SFIA describes autonomy as a progression from following instructions to setting organisational strategy. It covers the direction received, independent decisions, accountability for outcomes, and delegation ✅[^sfia-auto]. Across the levels ✅[^sfia-auto].
- **Level 3:** works under general direction, has work reviewed at agreed milestones, and delegates routine tasks within their own team when required.
- **Level 5:** works under broad direction, initiates their own work consistent with agreed operational and budgetary requirements for meeting allocated objectives, and defines tasks and delegates them to teams and individuals within their area of responsibility.
- **Level 7:** fully accountable for actions and decisions, both their own and those of others to whom they assigned responsibilities.

## 4. Worked examples

### Example 1: a stakeholder wants a feature added mid-Sprint (Scrum)

Input: halfway through a two-week Sprint, a sales director asks a developer to add a new export format "this week".

1. **Who orders the work.** Those wanting to change the Product Backlog can do so by trying to convince the Product Owner, who is accountable for ordering Product Backlog items and may delegate that work but remains accountable ✅[^scrum].
2. **If the Sprint Goal no longer makes sense,** only the Product Owner has the authority to cancel the Sprint. A Sprint could be cancelled if its Sprint Goal becomes obsolete ✅[^scrum].
3. **Otherwise the Sprint Goal is protected.** During the Sprint, no changes are made that would endanger the Sprint Goal, and scope may be clarified and renegotiated with the Product Owner as more is learned ✅[^scrum]. At Sprint Planning, the Developers select items for the Sprint through discussion with the Product Owner, and how they turn them into an Increment is at the sole discretion of the Developers ✅[^scrum].

Output: the director's route runs through the Product Owner, who orders the backlog. A change that would endanger the current Sprint Goal is not made during the Sprint; the Product Owner can renegotiate scope, cancel an obsolete Sprint, or leave the item for a later Sprint Planning.

### Example 2: an AI coding agent opens a pull request (GitHub Copilot cloud agent)

Input: a developer assigns an issue to GitHub's Copilot cloud agent in a repository whose rules require one approving review.

1. **Start and attribution.** Only users with write access to the repository can trigger the agent. The agent's commits are authored by Copilot, with the developer who assigned the issue marked as co-author, and each commit message links to the agent session logs for review and auditing ✅[^gh-agent].
2. **Checks wait for a person.** By default, workflows are not triggered until the agent's code is reviewed and a user with write access clicks "Approve and run workflows". This can be configured to run automatically ✅[^gh-agent].
3. **Neither the agent nor the requester can approve.** The agent's draft pull requests must be reviewed and merged by a human, and the agent cannot mark them ready for review, approve or merge them. The user who asked the agent to create the pull request cannot approve it either, which keeps the "Required approvals" rule and branch protection meaningful. When the agent opens the pull request under its own app identity, one more approval is required before merge, as long as the repository already requires at least one. In rulesets this is on by default and administrators can turn it off. It always applies to branch protection rules ✅[^gh-agent].
4. **Copilot reviews do not count.** Approvals by GitHub Copilot appear in the approvals list but do not count toward merge requirements ✅[^gh-review].

Output: in role terms, the developer who assigned the work is not the one who can approve it. A second human with the right permissions is the approver. This resembles RACI's split between Responsible and Accountable, here enforced by the tool's rules. Other agents and hosts are not covered by these docs. For how agents run, see `ai-agents/` (Related).

## 5. Reference & invariants

### 5.1 Decision matrix by delivery stage

Each row keeps its source's own verb. Reading "accountable" or "final responsibility" as RACI's A, and "does" as R, is this doc's mapping, not the sources'.

**Scrum (Scrum Guide 2020):**

| Stage and decision | Who holds it (source's wording) | Who else takes part | Source |
|---|---|---|---|
| Product Goal and backlog order | The Product Owner is accountable for developing and communicating the Product Goal and for ordering Product Backlog items. They may delegate the work but remain accountable | Others can change the backlog by trying to convince the Product Owner | ✅[^scrum] |
| Sprint Goal | The Product Owner proposes how the product could increase its value. The whole Scrum Team collaborates to define the Sprint Goal, which must be finalized before Sprint Planning ends | Whole Scrum Team | ✅[^scrum] |
| Which items enter the Sprint, and their size | The Developers select items, through discussion with the Product Owner. The Developers who will do the work are responsible for sizing | The Product Owner may influence sizing by helping them understand and select trade-offs | ✅[^scrum] |
| How to build it | At the sole discretion of the Developers: no one else tells them how to turn backlog items into Increments | None | ✅[^scrum] |
| Quality standard (Definition of Done) | If the organization has a Definition of Done standard, all Scrum Teams must follow it as a minimum. Otherwise the Scrum Team must create one. The Developers are required to conform to it | Organization | ✅[^scrum] |
| Stopping the Sprint | Only the Product Owner has the authority to cancel the Sprint | None | ✅[^scrum] |
| What to do next, and how to work | At the Sprint Review, attendees collaborate on what to do next and the Product Backlog may be adjusted. At the Retrospective, the Scrum Team identifies the most helpful changes to improve its effectiveness | Stakeholders (review) | ✅[^scrum] |
| Team effectiveness | The Scrum Master is accountable for the Scrum Team's effectiveness | Whole team | ✅[^scrum] |

**GOV.UK service team (Service Manual):**

| Stage and decision | Who holds it (source's wording) | Who else takes part | Source |
|---|---|---|---|
| Vision, priorities, acceptance | The product manager works with the delivery team to define the future goal of the service (the "product vision"), prioritise user stories for each sprint, and accept user stories when complete | Delivery team | ✅[^govuk] |
| Authority, approvals, risk, quality | The service owner must have the decision-making authority to deliver on all aspects of a project, makes sure the project and approval processes are followed, and identifies and mitigates project risks. Quality is the responsibility of the entire team, and the final responsibility lies with the service owner | Whole team | ✅[^govuk] |
| How the team works | The delivery manager is responsible for setting up the agile environment, removing blockers, and helping the team get better at autonomously organising its own work | Whole team | ✅[^govuk] |
| Technical direction | Technical architects work with delivery teams and third parties to decide on technical requirements and improvements. Developers advise on the technical feasibility of designs | Delivery team, third parties, designers | ✅[^govuk] |

For an AI agent's pull request, see §4, example 2.

### 5.2 Role boundaries

**Product Owner, product manager, project manager.**
- **Product Owner:** a Scrum accountability, held by one person, not a committee ✅[^scrum].
- **Product manager (capability framework):** a product manager makes sure products provide value and achieve the right outcomes by balancing user and business needs, and makes decisions on priorities for their teams. There are five product manager role levels, from associate product manager to head of product, and at the lead level the role is responsible for a product portfolio or an end-to-end service ✅[^ddat-pm].
- **Overlap.** The GOV.UK product manager duties (product vision, prioritising stories each sprint, accepting stories) cover ground the Scrum Guide gives the Product Owner (§5.1). At the lead level the product manager's scope grows to a portfolio or an end-to-end service.
- **Project manager:** not covered (§1, Scope).

**Scrum Master versus delivery manager.**
- **Scrum Master:** accountable for establishing Scrum and for the Scrum Team's effectiveness (§2).
- **Delivery manager (capability framework):** accountable for the delivery of products and services, with four role levels, from associate delivery manager to head of (agile) delivery management. At the delivery manager level it is accountable for the performance of the team: it builds and maintains teams, identifies obstacles, focuses the team on what matters most, and facilitates continuous improvement ✅[^ddat-dm].
- **Different scope.** The Scrum Master's accountability is stated for Scrum. The delivery manager's is stated for delivering products and services (§6.5).

**QA, QC, tester.**
- The capability framework's QAT family puts "quality assurance test analyst", "test engineer" and "test manager" under one heading (§2).
- GOV.UK lists "quality assurers and testers" as one optional role. A quality assurer can work short term with a team to build quality into everything it does, and should leave the team able to manage quality as part of its normal work ✅[^govuk].
- Definitions: §2 and §6.2.

**Architect, tech lead, staff engineer.**
- StaffEng treats Tech Lead and Architect as two archetypes of Staff-plus roles: team-scoped approach and execution versus direction within a critical area (§2).
- Tech Leads lead one team or a cluster of teams in their approach and execution, and are a close partner to the team's product manager. Some companies use Tech Lead as a title and others as a role, and performing the Tech Lead role is common without the impact expected of a Staff-level engineer ✅[^staffeng].

### 5.3 Levels across roles

SFIA 9 names and summarizes its seven levels as follows ✅[^sfia].

| SFIA 9 level | Name | Essence (abridged) |
|---|---|---|
| 1 | Follow | Routine tasks under close supervision |
| 2 | Assist | Assists others, under routine supervision |
| 3 | Apply | (for autonomy at this level, see §3) |
| 4 | Enable | Works autonomously under general direction, guides others, delegates when appropriate |
| 5 | Ensure, advise | Works under broad direction; accountable for delivering significant work outcomes |
| 6 | Initiate, influence | Makes high-level decisions, accepts accountability in key areas |
| 7 | Set strategy, inspire, mobilise | Determines organisational vision and strategy, accountable for overall success |

In the capability framework, product manager has 5 role levels and delivery manager has 4 (§5.2). The Civil Service grade shown for each role level is not mandatory across government ✅[^ddat].

### 5.4 Rules a team must follow (with the source's modal verb)

- **Scrum:** the Product Owner is one person, not a committee. The entire organization must respect the Product Owner's decisions. The Sprint Goal must be finalized before the end of Sprint Planning. Only the Product Owner has the authority to cancel a Sprint. All Scrum Teams must follow an organizational Definition of Done as a minimum, and the Developers are required to conform to the Definition of Done ✅[^scrum].
- **GOV.UK:** the service owner must have the decision-making authority to deliver on all aspects of a project. The whole team, in particular designers, user researchers, content designers and developers, must work together to design, build and iterate the service based on user needs ✅[^govuk].
- **GitHub:**
  - Draft pull requests created by the Copilot cloud agent must be reviewed and merged by a human ✅[^gh-agent].
  - Pull request authors cannot approve their own pull requests. A user who assigned Copilot to an issue cannot approve the pull request Copilot raised for it ✅[^gh-review].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "One person can be Product Owner, Scrum Master and project manager at once, at no cost"

- **What is wrong.** The Scrum Guide neither allows nor forbids combining accountabilities in so many words. It only says that a Product Owner or Scrum Master who is actively working on Sprint Backlog items participates in the Daily Scrum as a Developer ✅[^scrum].
- **The cost.** A Mountain Goat Software article calls filling the Product Owner and Scrum Master roles with one person "a very bad idea" in general, and says different people should fill them. Its reasons ✅[^mgs].
  - **Different skills.** The two roles carry very different accountabilities and need very different skills. The Product Owner determines what to build, while the Scrum Master helps the team work together so it can.
  - **Not enough time.** Each role likely needs full or near full-time attention.
  - **Lost balance.** A natural tension should exist between the two: Product Owners want "more, more, more", and Scrum Masters are attuned to a team under undue pressure.
- **The harm.** Putting one person in both roles will almost certainly shortchange one of the two. The balance is also lost: with separate roles, the Product Owner can ask for more because the Scrum Master will prevent pushing too hard ✅[^mgs].
- **What to do instead.** Use separate people. The article names exceptions, such as small organizations that cannot afford separate individuals. None of them should last long term, and anyone holding both roles should know the challenges and what they may lose ✅[^mgs].
- **Not covered.** No saved source covers the project manager part of this belief.

### 6.2 Misconception: "QA, QC and tester are synonyms"

- **Why people believe it.** Wikipedia notes that "quality assurance" and "quality control" are often used interchangeably ✅[^qa-wiki]. The same article separates QA's defect prevention from QC's defect detection (§2), so this is everyday usage, not the definition.
- **What is wrong.** Michael Bolton (DevelopSense) writes that using "QA" for testing is a misnomer. Testing is not quality assurance, though it can inform it, just as diagnosis does not assure good health ✅[^devsense].
- **The harm.** He quotes Keith Klain calling "Why didn't we catch this in QA?" possibly the most psychologically terrorizing and dysfunctional testing culture an organization can have, one seen to destroy good people and careers ✅[^devsense].
- **Who assures quality instead, and what to do.** According to Bolton ✅[^devsense].
  - Everyone who performs work has an implicit responsibility to assure its quality.
  - Management is ultimately responsible for assuming the risk of unknown problems, can ask testers to learn about the product on its behalf, and assures quality by creating the conditions in which people can assure their own work.
  - Do not mistake testing for quality assurance. A tester asked "why didn't testers assure quality?" should reframe the question toward the team's own work or management's responsibility. Testers should also stop calling themselves "QA".
- **GOV.UK agrees.** The GOV.UK model reaches the same split: quality is the whole team's responsibility, with final responsibility on the service owner (§5.1).

### 6.3 Misconception: "Architect and tech lead are the same role"

The evidence comes from a Thoughtworks podcast ✅[^tw].
- **Why people believe it.** Host Neal Ford notes that many companies make no real distinction between tech lead and architect, although the distinction is important.
- **What is wrong: scope.** Pat Kua sees most tech leads connected to a single team more or less full time. Architects often look across different systems and product teams, although some companies use "architect" as a synonym for tech lead.
- **What is wrong: focus.** Co-host Rebecca Parsons describes the tech lead as an inward-facing role responsible for the team. An architect, even when full time on a team, can be its outward face toward operations and other interfaces.
- **The harm of merging them.** Kua says being a good bridge builder to other teams takes a lot of time, and a person doing it cannot focus their time within the team. He describes teams that split the work between co-tech leads, one of whom faces outward.

Will Larson adds two points ✅[^lethain].
- **In practice the archetypes blur.** Many tech leads spend some time on architect work, and he knows of no company that successfully runs a separate career ladder per archetype.
- **What to do instead.** He recommends titles that show seniority (Staff, Principal, Distinguished engineer), with the archetype documented separately as solver, architect, tech lead or right hand.

The title then says how senior someone is, and the archetype says how they operate.

### 6.4 RACI misuse

- **How many Accountables.** Wikipedia hedges the single-Accountable rule as what "some theories of project management" require ✅[^raci-wiki]. A ClickUp guide (Rank 6) states it outright: there must be exactly one A per task. When two people share the A, each assumes the other is watching, so a task with two A's effectively has none. Its fix for genuinely shared authority: escalate to the common manager to designate one decision-maker, and list the other person as Consulted ✅[^clickup]. This is a practitioner's rule, not PMI's, which this doc could not check.
- **Inflated, oversized or political matrices.** The same guide gives four more warnings ✅[^clickup].
  - Over-assigning C is the most common inflation: twelve people consulted on a task that needs input from two turns consultation into a delay mechanism.
  - A 200-row RACI is a documentation artifact no one consults during execution, so it suggests 10 to 30 rows.
  - A RACI used to signal seniority, with every senior executive Accountable for everything, loses its practical value.
  - One built after accountability disputes is a documentation exercise rather than a management tool.
- **Scrum's "accountable" is not RACI's A.** The Scrum Guide makes the entire Scrum Team accountable for the Increment (§1). This does not contradict a one-A rule, because the two frameworks use the word for different units: a team outcome in Scrum, one task in RACI.

### 6.5 Framework differences that look like conflicts

- **Who owns how well the team works.**
  - In Scrum, the Scrum Master is accountable for the Scrum Team's effectiveness (§2).
  - In the capability framework, the delivery manager is accountable for the performance of the team (§5.2).
  - The two describe different frameworks, so they do not contradict each other. A team that uses both titles has to choose one owner.
- **Who sets the pace.**
  - Scrum Teams are self-managing and decide internally who does what, when and how (§2).
  - The capability framework lists "set the team cadence and tempo, ensuring it is sustainable" among the associate delivery manager's skills ✅[^ddat-dm].
  - The GOV.UK delivery manager is also responsible for helping the team get better at autonomously organising its own work (§5.1), which leans toward the Scrum reading.
- **Who signs off quality in a GOV.UK team.** The product manager accepts user stories when complete, while the final responsibility for quality lies with the service owner (§5.1). The page does not say how the two interact.
- **Is human review of agent code guaranteed?** The agent docs say a human must review and merge the agent's pull requests (§5.4). However, repository owners and administrators can merge a pull request even if it has not received an approving review ✅[^gh-review]. Both hold: the agent itself cannot merge, but an administrator can skip the review step.

### 6.6 Team design trade-offs

- **Coupling and collaboration.** Team Topologies says a badly coupled architecture will always win over high-performing software teams. It calls collaboration between teams expensive: it slows down productivity and needs to be purposeful ✅[^tt-flow]. Fixing roles inside a team does not fix handoffs that the architecture forces.
- **Fix the handoffs, and let boundaries move.** Nothing kills productivity faster than one team waiting on another, so fix the handoffs, not just the teams. Team boundaries should not be fixed permanently, and teams should be able to negotiate boundary changes directly ✅[^tt].
- **Titles do not show scope.** Staff-plus career ladders often paper over several distinct roles behind one name ✅[^staffeng].

## References

- [How Do Committees Invent?](https://www.melconway.com/Home/Committees_Paper.html) — Melvin E. Conway, 1968 (Datamation, April 1968; reprint with author's note). Rank 1. Backs: §1 thesis, §3 Conway's mechanism. [^conway]
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: §1, §2 Scrum Team, §3 Product Owner decisions, §4 example 1, §5.1, §5.2, §5.4, §6.1. [^scrum]
- [SFIA 9: Levels of responsibility](https://sfia-online.org/en/sfia-9/responsibilities) — SFIA Foundation, living. Rank 1. Backs: §2 levels, §5.3. [^sfia]
- [SFIA 9 generic attributes A–Z](https://sfia-online.org/en/sfia-9/generic-attributes-a-z) — SFIA Foundation, living. Rank 1. Backs: §2 levels. [^sfia-attrs]
- [SFIA 9 generic attributes: Autonomy](https://sfia-online.org/en/sfia-9/responsibilities/generic-attributes-business-skills-behaviours/autonomy) — SFIA Foundation, living. Rank 1. Backs: §3 autonomy by level. [^sfia-auto]
- [Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/) — Government Digital Service, living. Rank 1. Backs: §2 role families and skill levels, §5.3. [^ddat]
- [Product manager (capability framework)](https://ddat-capability-framework.service.gov.uk/product-manager.html) — Government Digital Service, living. Rank 1. Backs: §5.2 product manager. [^ddat-pm]
- [Delivery manager (capability framework)](https://ddat-capability-framework.service.gov.uk/delivery-manager.html) — Government Digital Service, living. Rank 1. Backs: §5.2 delivery manager, §6.5. [^ddat-dm]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual, living. Rank 1. Backs: §2 service team, §5.1, §5.2, §5.4. [^govuk]
- [Team Topologies key concepts](https://teamtopologies.com/key-concepts) — Team Topologies, living. Rank 1. Backs: §2 team types and modes, §3 handoffs, §6.6. [^tt]
- [Team Topologies for Fast Flow of value](https://teamtopologies.com/fast-flow-with-team-topologies) — Team Topologies, living. Rank 1. Backs: §3 handoffs, §6.6. [^tt-flow]
- [Staff archetypes](https://staffeng.com/guides/staff-archetypes/) — Will Larson (StaffEng), living. Rank 1. Backs: §2 archetypes, §5.2, §6.6. [^staffeng]
- [Mailbag: Should we just call them architects?](https://lethain.com/mailbag-should-we-call-them-architects/) — Will Larson, 2021. Rank 1. Backs: §6.3. [^lethain]
- [Risks and mitigations for GitHub Copilot cloud agent](https://docs.github.com/en/copilot/concepts/agents/cloud-agent/risks-and-mitigations) — GitHub Docs, living. Rank 1. Backs: §4 example 2, §5.4. [^gh-agent]
- [Approving a pull request with required reviews](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) — GitHub Docs, living. Rank 1. Backs: §4 example 2, §5.4, §6.5. [^gh-review]
- [Talking with tech leads with Pat Kua](https://www.thoughtworks.com/en-us/insights/podcasts/technology-podcasts/talking-tech-leads) — Thoughtworks Technology Podcast, 2021. Rank 4. Backs: §6.3. [^tw]
- [Responsibility assignment matrix](https://en.wikipedia.org/wiki/Responsibility_assignment_matrix) — Wikipedia, living. Rank 5. Backs: §1, §2 RACI types, §6.4. [^raci-wiki]
- [Quality assurance](https://en.wikipedia.org/wiki/Quality_assurance) — Wikipedia, living. Rank 5. Backs: §2 QA versus QC, §6.2. [^qa-wiki]
- [Why Didn't We Catch This in QA?](https://developsense.com/blog/2020/08/why-didnt-we-catch-this-in-qa) — Michael Bolton, DevelopSense, 2020. Rank 6. Backs: §6.2. [^devsense]
- [RACI Matrix: How to Build One](https://clickup.com/learn/topic/project-management/terms/raci-matrix/) — ClickUp, living. Rank 6. Backs: §6.4. [^clickup]
- [Can the Product Owner and the Scrum Master Be the Same Person?](https://www.mountaingoatsoftware.com/agile/scrummasters-should-not-also-be-product-owners) — Mountain Goat Software, living. Rank 6. Backs: §6.1. [^mgs]

## Related

- [Software delivery roles](index.md): the topic index, with one subtopic per role (architect, designer, product owner, project manager, QA and QC, scrum master, software engineer) for each role in depth.
- [Spec-driven development, end to end](../ai-agents/spec-driven-development-deep-dive.md): how agent toolkits put human approval gates between stages (AI-DLC) and name agents after roles (BMAD).
- [Graph Engineering, SDD, AWS AI-DLC, and GitHub Spec Kit](../ai-agents/graph-engineering-vs-sdd-ai-dlc-spec-kit.md): AI-DLC as a methodology for organizing human and AI responsibilities.
- [Software design](../software-design/index.md): bounded contexts and architecture styles, the design side of Conway's law.

---
schema: deep-dive/v1
topic: software-roles/scrum-master
status: verified
applies-to: ["Scrum Guide, November 2020 edition (the official current version on 2026-12-08)", "Kanban Guide v2025.5 (May 2025)", "Scrum Alliance scrum master track pages as fetched on 2026-12-08"]
last-updated: 2026-12-08
last-verified: 2026-12-08
synthesized-into:
  - { path: software-roles/scrum-master/role-and-accountabilities.md, on: 2026-12-08 }
  - { path: software-roles/scrum-master/skills-by-level.md, on: 2026-12-08 }
  - { path: software-roles/scrum-master/practices-and-artifacts.md, on: 2026-12-08 }
  - { path: software-roles/scrum-master/facilitate-a-sprint-retrospective.md, on: 2026-12-08 }
tags: [scrum, scrum-master, accountability, facilitation, coaching, sprint-retrospective, daily-scrum, kanban, anti-patterns, software-roles]
ranked-sources: true
---

# The Scrum Master accountability: what it owns, how it works, and how it goes wrong

## Summary

**TL;DR:** In the 2020 Scrum Guide, the Scrum Master is one of three accountabilities within a single Scrum Team. It is accountable for establishing Scrum as the guide defines it and for the Scrum Team's effectiveness, and it serves the Scrum Team, the Product Owner and the organization ✅[^sg]. A literature review found Scrum Masters often also acting as project managers, a combination its authors say creates a conflict of interest ✅[^noll].

**Use this when:** you need what the Scrum Guide says about the Scrum Master, word for word and with its modal verbs; a public level model for the skills; how to run a Sprint Retrospective or step back from a Daily Scrum; Kanban's rules for making work visible; or the refutation of beliefs such as "the Scrum Master is the team's project manager", "the Scrum Master assigns tasks" or "it is part-time admin work".

**Depth:** the 2020 guide's Scrum Master text (two accountabilities, the twelve listed services, the event rules and timeboxes); the terms that changed between the 2017 and 2020 guides; one public certification ladder (CSM, A-CSM, CSP-SM) as a level model; a six-phase retrospective with timings and a worked experiment; the Kanban Guide's practices, Definition of Workflow and four flow metrics; three misconceptions and four anti-patterns, each with its harm and what to do instead. Not covered: scaling frameworks, Scrum.org's own level model and its Kanban Guide for Scrum Teams (their pages could not be fetched), any one company's job ladder, hiring and pay.

Abbreviations used below: SM = Scrum Master, PO = Product Owner, DoD = Definition of Done, DoW = Definition of Workflow, WIP = work in progress, SLE = service level expectation, CSM = Certified ScrumMaster, A-CSM = Advanced Certified ScrumMaster, CSP-SM = Certified Scrum Professional ScrumMaster.

## 1. Mental model

### The problem

The Scrum Guide says Scrum requires a Scrum Master to foster an environment in which a Product Owner orders the work for a complex problem into a Product Backlog, the Scrum Team turns a selection of that work into an Increment of value during a Sprint, and the team and its stakeholders inspect the results and adjust for the next Sprint ✅[^sg].

### The thesis

The Scrum Master is accountable for the Scrum Team's effectiveness, which it achieves by enabling the Scrum Team to improve its practices, within the Scrum framework; the guide calls Scrum Masters "true leaders who serve the Scrum Team and the larger organization" ✅[^sg]. Deciding the work stays with the team: Scrum Teams are self-managing, meaning they internally decide who does what, when, and how ✅[^sg].

### Analogy

An analogy of this doc's own, not taken from a source: the Scrum Master is like the facilitator of a planning workshop. The facilitator makes sure the session happens, keeps it on time, teaches the method and clears obstacles out of the room, while the participants decide what goes on the plan. A concrete case is the Daily Scrum: the Developers choose its structure, and the Scrum Master's service is that it takes place, is productive and stays within its 15 minutes (§3).

### Scope

This doc covers the Scrum Master and brings in the Developers and the Product Owner only where they set limits on the Scrum Master's work. It follows the November 2020 guide, which scrumguides.org lists as "English (November 2020) - Official Current Version" ✅[^sg-dl].

## 2. Concept architecture

### One team, three accountabilities

| Part | What the 2020 guide says |
|---|---|
| Scrum Team | One Scrum Master, one Product Owner, and Developers, with no sub-teams or hierarchies, typically 10 or fewer people ✅[^sg] |
| Developers | Always accountable for creating the Sprint Backlog, instilling quality by adhering to a Definition of Done, adapting their plan each day toward the Sprint Goal, and holding each other accountable as professionals ✅[^sg] |
| Product Owner | Accountable for maximizing the value of the product and for effective Product Backlog management; one person, not a committee ✅[^sg] |
| Scrum Master | Accountable for establishing Scrum as defined in the guide, by helping everyone understand Scrum theory and practice in the team and the organization; and accountable for the Scrum Team's effectiveness ✅[^sg] |

The revision notes give the reason for the word "accountabilities": the 2020 guide aimed to remove the separate "team within a team" that had led to "proxy" or "us and them" behavior between the PO and the Development Team, leaving one Scrum Team with three sets of accountabilities ✅[^sg-rev].

### The three parties the Scrum Master serves

The guide introduces each list with "in several ways, including", so the lists below are not a closed set.

| Served party | Services the guide lists |
|---|---|
| Scrum Team | Coaching the team members in self-management and cross-functionality; helping the team focus on creating high-value Increments that meet the DoD; causing the removal of impediments to the team's progress; ensuring that all Scrum events take place and are positive, productive, and kept within the timebox ✅[^sg] |
| Product Owner | Helping find techniques for effective Product Goal definition and Product Backlog management; helping the Scrum Team understand the need for clear and concise Product Backlog items; helping establish empirical product planning for a complex environment; facilitating stakeholder collaboration as requested or needed ✅[^sg] |
| Organization | Leading, training, and coaching the organization in its Scrum adoption; planning and advising Scrum implementations; helping employees and stakeholders understand and enact an empirical approach for complex work; removing barriers between stakeholders and Scrum Teams ✅[^sg] |

### What the Scrum Master establishes

- **Events and artifacts:** the Sprint contains four formal events for inspection and adaptation, and each of the three artifacts carries a commitment: the Product Goal for the Product Backlog, the Sprint Goal for the Sprint Backlog, the DoD for the Increment ✅[^sg].
- **Pillars and values:** the events implement the pillars of transparency, inspection, and adaptation, and successful use of Scrum depends on living five values: Commitment, Focus, Openness, Respect, and Courage ✅[^sg].
- **Roots in the Agile Manifesto:** one of its principles reads "At regular intervals, the team reflects on how to become more effective, then tunes and adjusts its behavior accordingly" ✅[^am-principles].

## 3. How it works

### The Sprint, event by event

The guide ties the Scrum Master to every event through one service, ensuring that all Scrum events take place and are positive, productive, and kept within the timebox, and it warns that failure to operate any events as prescribed results in lost opportunities to inspect and adapt ✅[^sg]. The binding rules for each event are collected in §5.

1. **Sprint.** A fixed-length event of one month or less; a new Sprint starts immediately after the previous one, and during it no changes are made that would endanger the Sprint Goal and quality does not decrease ✅[^sg].
2. **Sprint Planning.** The entire Scrum Team creates the plan together, around three topics: why the Sprint is valuable, what can be Done, and how the chosen work will get done ✅[^sg].
3. **Daily Scrum.** Its purpose is to inspect progress toward the Sprint Goal and adapt the Sprint Backlog as necessary; the Developers can select whatever structure and techniques they want, as long as it focuses on progress toward the Sprint Goal and produces an actionable plan for the next day ✅[^sg].
4. **Sprint Review.** It inspects the outcome of the Sprint and determines future adaptations, as a working session with key stakeholders ✅[^sg].
5. **Sprint Retrospective.** Its purpose is to plan ways to increase quality and effectiveness: the team inspects individuals, interactions, processes, tools, and its DoD, and the most impactful improvements are addressed as soon as possible ✅[^sg].

### Facilitating a Sprint Retrospective: a six-phase model

Marc Loeffler's six phases expand Esther Derby and Diana Larsen's original phase model: he adds "Check Hypothesis" and extends "Define Experiments" with hypotheses ✅[^loeffler].

1. **Set the stage.** The facilitator explains the reason for and the aim of the retrospective, its timeframe and its agenda; everyone in the room says something brief, because someone silent at this stage is likely to remain so; the team agrees its rules for cooperation, the "working agreement" ✅[^loeffler].
2. **Check hypotheses.** Review the hypotheses set at the last retrospective: in Loeffler's view, only checking for the desired effect actually creates improvement ✅[^loeffler].
3. **Gather data.** Collect data on a clearly defined period, such as the last Sprint, to create a common understanding of it ✅[^loeffler].
4. **Generate insights.** Look for root causes, since teams that skip this phase treat only symptoms; Loeffler sees no sense in working on more than three topics in the next iteration ✅[^loeffler].
5. **Define experiments.** Choose one or two actions with testable hypotheses, include them in the next planning session as part of the normal workload, and make one person responsible for each ✅[^loeffler].
6. **Close.** Review and celebrate the results, then hold a short retrospective on the retrospective, for example a ROTI (Return on Time Invested) graph scored from 1, "a total waste of time", to 5 ✅[^loeffler].

### Making work visible: the Scrum Guide and Kanban

The Scrum Guide requires the emergent process and work to be visible to those performing the work and those receiving it, and describes the Sprint Backlog as a highly visible, real-time picture of the work the Developers plan for the Sprint ✅[^sg].

The Kanban Guide defines Kanban as three practices working in tandem (defining and visualizing a workflow, actively managing items in a workflow, improving a workflow), and the visualization of a Definition of Workflow is a Kanban board ✅[^kg]. Controlling WIP should create a pull system: members should start work on an item only when there is a clear signal that there is capacity to do so ✅[^kg]. Because many existing value-oriented approaches share the theory Kanban rests on, the guide says Kanban "can and should be used to augment those delivery techniques" ✅[^kg].

## 4. Worked examples

### 4.1 Timeboxes for a one-month Sprint

For a one-month Sprint, the guide's maximums are eight hours for Sprint Planning, four hours for the Sprint Review and three hours for the Sprint Retrospective, with a 15-minute Daily Scrum every working day; for shorter Sprints the three longer events are usually shorter ✅[^sg]. The guide gives no formula for scaling them down.

### 4.2 A 60-minute retrospective with one experiment

Loeffler's phase timings for a 60-minute retrospective: set the stage 5 minutes, check hypotheses 5, gather data 10, generate insights 20, define experiments 15, close 5 ✅[^loeffler].

His example experiment: a team suffers from slow answers by its product manager, so it agrees that the product manager will be available for a fixed time slot every day, with the hypothesis "Current questions will now be answered in less than 24 hours". At the next retrospective, response times have improved but remain far from the 24-hour mark, so the team looks for the cause and then adapts the experiment or defines a new one ✅[^loeffler].

### 4.3 Handing the Daily Scrum over to the team

Mike Cohn leads the first two or three Daily Scrums of a new team, then only says "OK, everyone, it's time to start", perhaps prompting "Who wants to go first?", and soon stops saying even that; his goal is that an outsider watching should not be able to tell straight away who the Scrum Master is ✅[^cohn].

### 4.4 A service level expectation

An SLE has two parts, a period of elapsed time and a probability, for example "85% of work items will be finished in eight days or less"; it should be based on historical cycle time, and with no history a best guess will do until there is enough data ✅[^kg].

### 4.5 A Scrum Master pulled into project management

In Noll et al.'s embedded case study, a Scrum Master facing client demands for a plan described going back and pressuring the team to estimate change requests first, adding: "If they do, they are missing out something else they are supposed to do" ✅[^noll].

## 5. Reference & invariants

### Rules from the Scrum Guide 2020

| Rule | Modal force | |
|---|---|---|
| How Product Backlog items become Increments is at the sole discretion of the Developers, and no one else tells them; the Sprint Backlog is a plan by and for the Developers; the Developers who will do the work are responsible for the sizing | statement of rule | ✅[^sg] |
| The Daily Scrum is a 15-minute event for the Developers; if the PO or SM are actively working on items in the Sprint Backlog, they participate as Developers | statement of rule | ✅[^sg] |
| The Sprint Goal must be finalized prior to the end of Sprint Planning | MUST | ✅[^sg] |
| If the DoD is an organizational standard, all Scrum Teams must follow it as a minimum; otherwise the Scrum Team must create one; the Developers are required to conform to it | MUST | ✅[^sg] |
| Scrum Teams that become too large should consider reorganizing into multiple cohesive Scrum Teams; the Scrum Team should avoid limiting the Sprint Review to a presentation | SHOULD | ✅[^sg] |
| The most impactful retrospective improvements may even be added to the Sprint Backlog for the next Sprint | MAY | ✅[^sg] |

The guide states the Scrum Master's accountabilities as "is accountable for" and its services as "serves ... in several ways, including"; it attaches no MUST or SHOULD to them ✅[^sg].

### Rules from the Kanban Guide v2025.5

| Rule | Modal force | |
|---|---|---|
| Members must create their DoW using all of the minimum elements: units of value (work items); when items start and finish; one or more states between those points; how WIP is controlled; explicit policies for how items flow; an SLE | MUST | ✅[^kg] |
| Items in the workflow must be managed actively, and members must explicitly control the number of work items in the workflow from started to finished | MUST | ✅[^kg] |
| The four mandatory flow metrics are WIP (items started but not finished), Throughput (items finished per unit of time), Work Item Age (time from start to the current date) and Cycle Time (time from start to finish), and they are meaningless unless they inform one or more of the three practices | mandatory | ✅[^kg] |
| No formal meeting at a regular cadence is required before changing the workflow: members can and should make just-in-time alterations | SHOULD | ✅[^kg] |

### A public level model: the Scrum Alliance scrum master track

This is one certification body's ladder, given here as a level model for skills, not as a job ladder.

| Level | Prerequisite | What the level adds |
|---|---|---|
| CSM (foundational) | None | Learn the framework and apply it with your team; understand accountabilities, events and artifacts; improve leadership skills and influence organizational change ✅[^sa-track] |
| A-CSM (advanced) | CSM | Accountability and buy-in when scaling beyond a single team; better dialogue between team members and stakeholders; addressing disengagement and resistance to change ✅[^sa-track] |
| CSP-SM (professional) | A-CSM | Lean thinking in Scrum; optimizing organizational Scrum adoption; stronger facilitation, coaching and team formation ✅[^sa-track] |

- The A-CSM certification needs 12 months of work experience as a scrum master within the last five years, and the CSP-SM is the highest level in the track ✅[^sa-acsm].
- The A-CSM page lists the capabilities its course builds: facilitating discussions between the PO, the Scrum Team, customers, stakeholders and executives; coaching, teaching and mentoring teams and the whole organization; addressing resistance to change, low motivation and lack of engagement ✅[^sa-acsm].

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: "The Scrum Master is the team's project manager"

- **The belief is wrong.** The guide puts no sub-teams or hierarchies inside the Scrum Team, makes the team self-managing, and makes the Scrum Master accountable for the team's effectiveness by enabling it to improve its practices ✅[^sg].
- **How common it is.** In Noll et al.'s literature review, nine of fifteen papers reported the Scrum Master also taking on some kind of management role, six of them naming "Project Manager" or "Project Lead" ✅[^noll].
- **Harm.** Overloading the Scrum Master role with project management creates a conflict of interest: the Scrum Master is meant to insulate the team and remove impediments, but as project manager also answers for objectives set higher in the organization; and, citing Stray and colleagues, when the Scrum Master is viewed as a manager the daily scrum becomes a management reporting exercise ✅[^noll].
- **Do instead.** Of Schwaber's five project management activities, Noll et al. give only process management to the Scrum Master, and suggest that existing project managers be assigned to the Product Owner role, which their abstract frames as a hypothesis ✅[^noll].

### Misconception: "The Scrum Master is the team's secretary, a part-time admin job"

- **The belief is wrong.** The services the guide lists are coaching, helping, facilitating, leading, training, planning and advising, and causing the removal of impediments and barriers, and they reach beyond the team to the organization's Scrum adoption ✅[^sg]. The guide does not say whether the accountability needs a full-time person ✅[^sg].
- **Harm.** Steffens marks "a team member also has the SM role" as not recommended, because that person often "downgrades to a 'team & tool secretary'", and the Scrum implementation might suffer from lack of attention, with a conflict between doing team tasks and working with the organization ✅[^steffens].
- **Do instead.** Steffens recommends a dedicated Scrum Master: try one against your current combination, reflect after 2 to 6 Sprints and adapt, or adopt the LeSS rule "The Scrum Master is a dedicated role" ✅[^steffens].

### Misconception: "The Scrum Master assigns tasks"

- **The belief is wrong.** Under the guide, the team internally decides who does what, no one else tells the Developers how to turn items into Increments, and the Sprint Backlog is a plan by and for the Developers (§5) ✅[^sg].
- **Harm.** The guide warns that adaptation becomes more difficult when the people involved are not empowered or self-managing ✅[^sg]. Noll et al. note that the Scrum Master may facilitate prioritizing and estimation but is not supposed to perform them, because Scrum relies on a balance of power between "business" and "technical" interests to set realistic sprint goals ✅[^noll]. Cohn warns that a Scrum Master who gives too much advice gets a team that relies on them for every decision, while too little stalls the team's growth ✅[^cohn].
- **Do instead.** Coach the team members in self-management and cross-functionality, the first service the guide lists to the Scrum Team (§2). Example 4.5 shows what pressing work onto the team displaced.

### Anti-pattern: running the Daily Scrum as a status meeting

- **Harm.** Cohn sees Scrum Masters "running" the Daily Scrum, for example by calling on people to speak, and says they should not take on the role of conducting it: the discussion becomes too directed at the Scrum Master, and a daily scrum is not a status meeting solely for the Scrum Master's benefit ✅[^cohn].
- **Do instead.** Withdraw step by step, as in example 4.3, and leave the structure to the Developers (§3).
- **Arbitrated conflict.** Cohn (Rank 6) also writes that it is important for the Scrum Master to participate and give an update ✅[^cohn]. The guide (Rank 1) governs, through the Daily Scrum rule in §5: the event is for the Developers, and the PO or SM participate as Developers if they are actively working on Sprint Backlog items. Read under that rule, Cohn's advice holds only in that case.

### Anti-pattern: the Scrum Master as the team's only impediment fixer

- **What the guide says.** The service is worded "Causing the removal of impediments to the Scrum Team's progress" ✅[^sg].
- **Harm.** Cohn: solve too many problems yourself and the team may start expecting you to fix every issue; ignore some and they might not even inform you about impediments ✅[^cohn].

### Anti-pattern: retrospectives without follow-through

- **Harm.** Loeffler observes that some teams only check whether last time's measures were implemented, few check whether they had the desired effect, and an experiment with no one made responsible is likely to be one no one feels responsible for ✅[^loeffler].
- **Do instead.** Run the check-hypotheses phase, choose one or two experiments, put them into the next Sprint Planning and give each one owner (§3, example 4.2).
- **Superseded rule.** The 2017 guide said the Sprint Backlog "includes at least one high priority way in which the team works, identified in the previous Retrospective meeting", and the 2020 revision softened the language around retro items in the Sprint Backlog ✅[^sg-rev]. The 2020 text says improvements "may even be added" (§5), and the 2020 guide is the official current version (§1), so the 2017 requirement no longer applies.

### Trade-off: one person as both Scrum Master and Product Owner, or a line manager as Scrum Master

- **Against.** Steffens (Rank 4) marks PO-as-SM "not recommended": one person then holds too many roles (facilitator, contributor, decision-maker), protecting the team from the PO's interruptions becomes difficult, and the PO might become the team leader and keep the team from becoming self-managed; a line manager as SM brings rewarding and coercive power, which typically makes team members less open to discuss problems ✅[^steffens].
- **When sharing helped.** Noll et al. (Rank 2) report Gupta et al.'s finding that, for a globally distributed team moving from Waterfall to Scrum, the challenges of adapting Scrum were helped by more than one person sharing the SM and PO roles ✅[^noll]. The finding comes from that setting; the two sources do not describe the same situation, so this doc does not treat one as refuting the other.

### Lookup notes: superseded terms

| Older term (2017 or earlier) | 2020 term | Source |
|---|---|---|
| Scrum Master "role", "responsible for promoting and supporting Scrum", "a servant-leader for the Scrum Team" | "accountable for establishing Scrum", "true leaders who serve" | The 2017 wording as quoted in the revision notes ✅[^sg-rev] |
| self-organizing Development Team, choosing who and how | self-managing Scrum Team, choosing who, how, and what to work on | Revision notes ✅[^sg-rev] |

## References

- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary, §1 to §6: accountabilities, services, event rules, timeboxes and rules. [^sg]
- [Scrum Guide Revision History](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), living. Rank 1. Backs: §2 reason for "accountabilities"; §6 superseded terms and the 2017 retrospective rule. [^sg-rev]
- [Download the official Scrum Guide](https://scrumguides.org/download.html) — scrumguides.org, living. Rank 1. Backs: §1, November 2020 is the official current version. [^sg-dl]
- [Principles behind the Agile Manifesto](https://agilemanifesto.org/principles.html) — the Agile Manifesto authors, 2001. Rank 1. Backs: §2 regular reflection. [^am-principles]
- [The Kanban Guide](https://kanbanguides.org/the-kanban-guide/) — John Coleman and Daniel Vacanti, 2025 (v2025.5). Rank 1. Backs: §3 Kanban practices; §4.4 SLE; §5 Kanban rules (Kanban claims only). [^kg]
- [Scrum master track](https://www.scrumalliance.org/get-certified/scrum-master-track) — Scrum Alliance, living. Rank 1. Backs: §5 level model (claims about its own certifications only). [^sa-track]
- [Advanced Certified ScrumMaster (A-CSM)](https://www.scrumalliance.org/get-certified/scrum-master-track/advanced-certified-scrummaster) — Scrum Alliance, living. Rank 1. Backs: §5 A-CSM experience requirement, capabilities and the top level of the track (claims about its own certifications only). [^sa-acsm]
- [A Study of the Scrum Master's Role](https://arxiv.org/html/1712.01177v1) — John Noll, Mohammad Abdur Razzak, Julian M. Bass, Sarah Beecham, 2017. Rank 2. Backs: Summary; §4.5; §6 project-manager conflation, conflict of interest, estimation, shared roles. [^noll]
- [1.3 The Retrospective Phase Model (Agile Retrospectives 101)](https://www.informit.com/articles/article.aspx?p=2916288&seqNum=3) — Marc Loeffler, excerpt from *Improving Agile Retrospectives*, 2018. Rank 3. Backs: §3 six-phase retrospective; §4.2; §6 follow-through. [^loeffler]
- [The harmfulness of Scrum Master double roles and what you can do about it](https://less.works/blog/2022/01/05/the-harmfulness-of-scrum-master-double-roles) — Wolfgang Steffens, LeSS blog, 2022. Rank 4. Backs: §6 secretary drift, dedicated Scrum Master, PO or line manager as SM. [^steffens]
- [Four Common Scrum Master Mistakes–and How to Fix Them](https://www.mountaingoatsoftware.com/blog/three-mistakes-scrum-masters-make-and-how-to-correct-them) — Mike Cohn, Mountain Goat Software, 2025. Rank 6. Backs: §4.3; §6 Daily Scrum, impediments, advice. [^cohn]

## Related

- [Software delivery roles](../index.md): the topic index for the other roles (Product Owner, project manager and others).
- [Scrum master subtopic](index.md): where the docs synthesized from this deep dive will be listed.

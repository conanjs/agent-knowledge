---
schema: deep-dive/v1
topic: software-roles/project-manager
status: verified
applies-to: ["PMBOK Guide 8th edition (2025), described from secondary sources", "ISO 21502:2020 (Scope clause only)", "PRINCE2 7 (PeopleCert certification summaries)", "UK Government Digital and Data Profession Capability Framework, delivery manager page last updated 2026-08-28", "GOV.UK Service Manual, service team roles page last updated 2023-11-06"]
last-updated: 2026-12-08
last-verified: 2026-12-09
synthesized-into:
  - { path: software-roles/project-manager/role-and-accountabilities.md, on: 2026-12-09 }
  - { path: software-roles/project-manager/skills-by-level.md, on: 2026-12-09 }
  - { path: software-roles/project-manager/practices-and-artifacts.md, on: 2026-12-09 }
tags: [project-manager, delivery-manager, pmbok, prince2, iso-21502, ddat, risk, stakeholders, status-reporting, agile]
ranked-sources: true
---

# The project manager in software delivery: accountabilities, skills by level, practices and misconceptions

## Summary
**TL;DR:** A project manager runs a temporary piece of work for an organization within limits that someone senior sets: they plan it, track it, handle its risks, issues and dependencies, and report its real status. PMI, ISO 21502 and PRINCE2 describe this role. The product decisions (what to build, and in what order) belong to the product owner or product manager. In UK Government digital teams the nearest role is the delivery manager, which comes in four levels with nine skills each. The failures best documented here are reducing planning to a Gantt chart, status reports kept green on the surface while the project is red underneath, and project-manager work moved onto a Scrum Master.
**Use this when:** you need to know what a project or delivery manager is accountable for, what skills each level needs, how planning differs from scheduling, how stakeholder engagement is planned, or why status reports go wrong. Also when you are deciding who owns risk, priorities and status in an agile team.
**Depth:** framework map (PMBOK editions, ISO 21502 scope, PRINCE2 7 principles, practices and processes), the delivery manager's four levels and nine skills, planning versus scheduling, stakeholder-engagement planning, tailoring, three sourced cases, and five misconceptions or failure modes with their harm and fix.

**Sources note (what was and was not read):** the UK Government capability framework page, the GOV.UK Service Manual page and the cited articles were read in full. The PMBOK Guide was not read at all: PMI's own pages could not be fetched, so the edition and structure facts come from Wikipedia (Rank 5). ISO 21502:2020 was read only as its Scope clause, reproduced on a national standards body's store page. PRINCE2 7 was read only through PeopleCert's certification summaries, not the manual. This doc does not cover the PMI Talent Triangle, the PMI Agile Practice Guide's content, risk-register fields and risk-response strategies, baselines, or published outcome studies: no reachable source for them was saved in this run.

## 1. Mental model

**The problem.** Software is often delivered as a project: work that starts and ends, has a budget and a deadline, and needs many people to agree. Someone has to keep the work on track, see trouble coming, and tell the people who fund it the truth. That someone is the project manager. In UK Government digital teams, the role that does much of this is the delivery manager.

**The thesis.** The eighth edition of the PMBOK Guide (the Project Management Body of Knowledge, published by the Project Management Institute, PMI) defines a project as a "temporary initiative in a unique context undertaken to create value" ✅[^wpmbok]. ISO 21502:2020 (from the International Organization for Standardization) gives guidelines for project management. It applies to any organization (public, private or charitable) and to any type of project, whatever its delivery approach, life cycle model, complexity, size, cost or duration ✅[^iso]. The guidance is meant to hold for predictive and agile teams alike. Deciding what the product is remains someone else's job, as `## 2.` shows.

**Analogy.** Think of a road trip with a hired driver. The person paying sets the destination, the budget and the latest arrival time. A passenger who knows the guests picks the stops and their order. The driver plans the route, watches for road works, refuels, and phones ahead when the arrival time slips. In this analogy the payer is the sponsor (PRINCE2's Executive, or a GOV.UK service owner), the passenger is the product owner, and the driver is the project manager. A driver who only redraws the itinerary and never looks at the road is doing scheduling, not project management.

**Scope.** This doc covers how PMI, ISO 21502, PRINCE2 7 and the UK Government Digital and Data Profession Capability Framework (called DDaT here, after its web address) describe the role, and what goes wrong in practice. It does not compare the project manager, Scrum Master and product owner in depth: a separate cross-role study does that, and `## Related` links the sibling roles. The GOV.UK Service Manual lists the roles a team building a government service needs, either in the team or available to it: product manager, service owner, delivery manager, user researcher, content designer, designer and developer ✅[^svcman]. No role called project manager is on that list.

## 2. Concept architecture

### 2.1 The frameworks and how they are structured

| Framework | What it is | Structure |
|---|---|---|
| PMBOK Guide (PMI) | The guide that presents PMI's body of knowledge, now in its eighth edition (2025) | 8th edition (2025): six principles, and seven performance domains that hold the technical ways of working. 7th edition (2021): replaced the 10 knowledge areas with 12 principles and covered agile practices more comprehensively. 6th edition (2017): the first to include agile practices; 49 processes in five process groups and ten knowledge areas, each process in exactly one of each ✅[^wpmbok] |
| ISO 21502:2020 | "Project, programme and portfolio management — Guidance on project management", approved 22 December 2020, 52 pages | High-level descriptions of practices considered to work well and produce good results. No guidance on managing programmes or portfolios; general management only in a project context ✅[^iso] |
| PRINCE2 7 | A project management method owned by PeopleCert since 2021, when PeopleCert acquired AXELOS ✅[^wp2] | Seven principles, seven practices and seven processes ✅[^p2en], applied through tailoring (2.3) |
| DDaT delivery manager | The UK Government's role profile for "delivery manager", a role accountable for the delivery of products and services ✅[^ddat] | Four role levels, each with a skill level for nine skills (`## 5.`) |

### 2.2 PRINCE2 7's parts

- **Principles.** PeopleCert's French certification page names the seven Version 7 principles: continued business justification, manage by stages, manage by exception, clearly defined roles and responsibilities, focus on products, learn from experience, and tailor to the project ✅[^p2fr].
- **Practices.** PeopleCert describes the practices as recurring aspects of project management that should be addressed continuously throughout the project ✅[^p2en]. Wikipedia names them business case, organizing, quality, plans, risk, issues and progress, each with its management products (the risk register belongs to the risk practice). Version 7 renamed the former "themes" to "practices", and the "change" practice is now called "issues" ✅[^wp2].
- **Processes and roles.** PeopleCert describes the processes as a step-by-step method for managing a project from initiation to closure ✅[^p2en]. Wikipedia lists them: starting up a project (which appoints an executive and a project manager), initiating a project, directing a project (the project board directs the project manager), controlling a stage, managing product delivery, managing stage boundaries, and closing a project. It places the roles on four levels: corporate or programme management, project board, project manager, and team ✅[^wp2].
- **Tolerances.** A tolerance is a limit of authority that a higher management level delegates to a lower one. A forecast to exceed it is an exception, which goes to the level that set it; this way of managing is called management by exception ✅[^wp2]. Analogy: a pilot on autopilot keeps flying within the altitude band the tower assigned, and calls the tower only when the plane must leave that band.

### 2.3 Tailoring and delivery approaches

- PeopleCert describes tailoring as applying and adapting the PRINCE2 method to suit a project's specific needs, size, complexity and context ✅[^p2en].
- ISO 21502's Scope notes that a delivery approach can be any method suited to the outputs: predictive, incremental, iterative, adaptive or hybrid, including agile approaches ✅[^iso].

### 2.4 Who decides what (short version)

| Decision | GOV.UK service team | Scrum (as summarised by Noll et al.) |
|---|---|---|
| What to build and in what order | The product manager prioritises user stories for each sprint and accepts them when complete ✅[^svcman] | Prioritizing is the Product Owner's responsibility; estimation is the Scrum Team members' ✅[^noll] |
| Authority over the project, its processes and risks | The service owner must have the decision-making authority to deliver on all aspects of a project. They also make sure project and approval processes are followed, and identify and mitigate risks to the project ✅[^svcman] | See 6.2 for how Schwaber splits project-management activities across the Scrum roles |
| How the team works | The delivery manager sets up the agile environment, removes blockers, and helps the team organise its own work ✅[^svcman] | See 6.2 |

The scrum-master and product-owner subtopics (`## Related`) cover these boundaries in depth.

## 3. How it works

### 3.1 Planning first, scheduling second

1. **Define planning, then decide how before when.** The Association for Project Management (APM) quotes its own *Planning, Scheduling, Monitoring and Control* (2015): planning is "the process of identifying the methods, resources and activities necessary to accomplish the project's objectives". Listing activities, estimating their durations and ordering them is only the scheduling part of planning. Before scheduling, the team must first decide how the project's outputs will be achieved ✅[^apmgantt].
2. **Cover the whole plan.** Planning includes researching the contract documents, understanding the scope, identifying stakeholders and their requirements, defining the project's structure, identifying the resources needed, and defining the processes the work requires. Contract documents can reveal risks and opportunities to log and address during planning ✅[^apmgantt].
3. **Produce the schedule last.** Scheduling leans to the "what" and "when"; planning is more about the "how" and "why". Knowing that a new system must be commissioned over two weeks is scheduling; knowing how commissioning works and how it affects the wider project is planning. Schedules are a byproduct of planning ✅[^apmgantt].

### 3.2 Planning stakeholder engagement

APM's fourth principle of stakeholder engagement is to plan it. The steps it gives:

1. Understand and evaluate stakeholders' expectations and aspirations, their influence and their commitment, then plan carefully before engaging them ✅[^apmstake].
2. Identify the priority stakeholders against the project phases (for example, those with high influence but low support). Map their influence as a heat map and keep it updated ✅[^apmstake].
3. Write a tactical action plan to bring them on board, for example by explaining what they do not understand, resolving their concerns, and reconciling differing views. Assign the actions to team members, engage, record feedback, and review it as a team ✅[^apmstake].
4. Keep stakeholder strategies up to date. APM warns that stakeholder tools can easily become "tick box" exercises ✅[^apmstake].

### 3.3 Running delivery in an agile team (the delivery manager)

- The GOV.UK Service Manual makes the delivery manager responsible for four things: setting up the agile environment the team needs, removing obstacles or "blockers" to progress, helping the team get better at organising its own work, and making sure accessibility is factored into each feature or activity ✅[^svcman].
- At the DDaT "delivery manager" level, the role is accountable for the performance of the team. Its duties: build and maintain motivated teams, identify obstacles and help overcome them, focus the team on what matters most to delivery, encourage continuous improvement, and coach people in Agile and Lean tools and techniques ✅[^ddat].
- Risk handling widens with seniority. An associate addresses internal risks and issues and knows when to escalate them. A delivery manager also addresses external risks, issues and dependencies, including those owned outside the team. A senior delivery manager handles the most complicated ones, including those with no clear owner ✅[^ddat].

### 3.4 Tailoring the approach

At Expert level in "Agile and Lean practices", DDaT expects the practitioner to create and tailor the right approach for a team, and to keep challenging, evaluating and iterating it through the life cycle ✅[^ddat]. PRINCE2's tailoring (2.3) does the same for the method.

## 4. Worked examples

### 4.1 A PRINCE2 tolerance and an exception

Wikipedia's example sets project-level tolerances for a printer project: timescale, "delivered within 2–3 months"; cost, "between £100,000 and £150,000" ✅[^wp2]. Suppose the project manager forecasts that a management stage will take longer than estimated. Under manage by exception, that forecast is escalated to the next management level, which decides how to proceed ✅[^wp2]. Inside the tolerances, the lower level manages on its own; outside them, the level above decides.

### 4.2 HealthCare.gov: green reports, red project

- **Input.** Some lawmakers reported that Congress had been told as late as September 2013 that the implementation project was on track. An outside consulting firm reportedly gave a clear warning in late March 2013, and some high-ranking White House officials were reportedly briefed on it in April 2013 ✅[^sloan].
- **What the teams reported, and the output.** Every team reported its own status as green, although nobody had successfully run a full end-to-end test. The site crashed on day one, and the project's eventual cost has been estimated at over $1.7bn ✅[^apmspeak].

### 4.3 A buried risk

In a case APM reports, a risk was buried because people feared raising it. About six months later it had become a significant issue that almost made the project fail, through reputation damage and financial implications. The team later found that the risk had been spotted up to nine months earlier, but it never reached the project board, because the junior team members who found it did not feel safe to speak up ✅[^apmspeak].

### 4.4 A Scrum Master acting as manager

Moe et al. observed a Scrum Master who also did the estimates and did not involve the whole team. Developers then worked alone, team cohesion was poor, and problems emerged at the end of the sprint instead of the beginning ✅[^noll].

## 5. Reference & invariants

### 5.1 DDaT delivery manager levels

| Level | Accountability and duties | Most common Civil Service grades |
|---|---|---|
| 1. Associate delivery manager | Works on a small or mature Agile team, learns on the job, may shadow a delivery manager on a larger team | EO (Executive Officer), HEO (Higher Executive Officer) ✅[^ddat] |
| 2. Delivery manager | Accountable for the performance of the team | SEO (Senior Executive Officer), G7 (Grade 7) ✅[^ddat] |
| 3. Senior delivery manager | Accountable for the effective delivery of complex, high-risk products and services, and the main point of escalation | G7 ✅[^ddat] |
| 4. Head of (Agile) delivery management | Leads the role's community of practice, is responsible for recruiting the right people to the right teams, and works with other heads of roles on cross-functional delivery | G6 (Grade 6) ✅[^ddat] |

The role family as a whole is accountable for delivering products and services (2.1), while level 2 states its accountability as the team's performance. The two statements sit at different levels of the same page and do not contradict each other.

### 5.2 Skills by level

DDaT's skill levels, in ascending order, are Awareness, Working, Practitioner and Expert. Each role level sets one of them for each of nine skills, as in this table ✅[^ddat].

| Skill | Associate | Delivery manager | Senior | Head |
|---|---|---|---|---|
| Agile and Lean practices | Working | Practitioner | Expert | Expert |
| Commercial management | Working | Working | Practitioner | Expert |
| Communicating between the technical and non-technical | Working | Practitioner | Expert | Expert |
| Financial management | Awareness | Working | Practitioner | Practitioner |
| Life cycle management | Awareness | Working | Practitioner | Expert |
| Maintaining delivery momentum | Working | Practitioner | Expert | Expert |
| Making a process work | Working | Expert | Expert | Expert |
| Planning | Awareness | Practitioner | Expert | Expert |
| Team dynamics and collaboration | Awareness | Working | Practitioner | Expert |

- **Planning at Practitioner:** use data to inform planning, manage complex internal and external dependencies, provide delivery confidence, and make sure teams plan appropriately for their capacity ✅[^ddat].
- **Planning at Expert:** lead a continual planning process in a very complex environment, plan beyond product delivery, and identify dependencies in plans across services and coordinate delivery ✅[^ddat].
- **Shared skills:** the delivery manager shares eight skills with the programme delivery manager: every skill above except team dynamics and collaboration ✅[^ddat].
- **Versions:** the page was first published on 7 January 2020 and last updated on 28 August 2026. On 28 February 2025 the skill "life cycle perspective" was renamed "life cycle management" ✅[^ddat].

### 5.3 Rules the sources state

- A service team **must** include people doing a variety of different roles, and may need other roles depending on the service's size ✅[^svcman].
- The service owner **must** have the decision-making authority to deliver on all aspects of a project ✅[^svcman].
- PRINCE2 7's practices **should** be addressed continuously throughout the project ✅[^p2en].
- PRINCE2 Version 7 includes a people element in the method and integrates sustainability into project performance ✅[^p2en].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "project management equals scheduling"

- **The belief.** Planning a project means producing the Gantt chart, so the project manager's job is to keep the schedule. The author of an APM article finds that, on hearing "project planning", most people think first of the Gantt chart, and commonly observes a misunderstanding of the chart's role in planning ✅[^apmgantt].
- **Why it is wrong.** Ordering and timing activities is only the scheduling part of planning. Planning first decides how the outputs will be achieved, covers scope, stakeholders, structure, resources and processes, and produces the schedule as a byproduct ✅[^apmgantt]. DDaT's delivery manager profile likewise spans nine skills, including commercial and financial management and team dynamics, not planning alone ✅[^ddat].
- **The harm.** Identifying stakeholders is part of planning (3.1), and APM lists the risks of not planning stakeholder engagement. Influential stakeholders' agendas and expectations can be overlooked or misunderstood. "Working blind", the team wastes time and client money, and significant surprises can hit the project. Without a formal stakeholder plan, stakeholders can make their own arrangements and undermine others, leading to unsuccessful delivery ✅[^apmstake].
- **Do instead.** Plan the how and why first (3.1), plan stakeholder engagement (3.2), and treat the Gantt chart as the output of that planning.

### 6.2 Misconception: "agile teams need no project management"

- **The belief.** Self-organising teams make the project-management work disappear.
- **Why it is wrong.** Schwaber defines five project management activities that must be carried out when developing with Scrum, and splits them across the Scrum roles. A survey by Shastri and Hoda found that 67% of the organisations surveyed still had the Project Manager role ✅[^noll]. The GOV.UK Service Manual says a team building a government service needs people with the delivery manager role or skills, in the team or available to it ✅[^svcman]. ISO 21502 applies whatever the delivery approach, agile included (`## 1.`).
- **The harm.** When the project-management work lands on the Scrum Master instead, it creates a conflict of interest: the Scrum Master is supposed to insulate the team, but as project manager must also meet objectives set by higher levels of the organization. Noll et al. say this tension could hurt the performance of the whole team ✅[^noll]. When the Scrum Master is viewed as a manager, the daily scrum becomes a management reporting exercise instead of a team communication meeting ✅[^noll].
- **Do instead.** Name who does each project-management activity. Schwaber gives process management to the Scrum Master, development iteration management to the development team, and vision, return-on-investment and release management to the Product Owner ✅[^noll]. In UK Government teams, use the delivery manager role (3.3).

### 6.3 Misconception: "the project manager also owns product decisions"

- **The belief.** Because the project manager runs the project, they also decide what the product does and in what order.
- **Why it is wrong.** In a GOV.UK service team, the product manager prioritises the user stories and accepts them, and the delivery manager's listed responsibilities include no product decisions ✅[^svcman]. In Scrum, prioritizing is the Product Owner's responsibility; a Scrum Master may facilitate it but is not supposed to perform it ✅[^noll].
- **The harm.** Noll et al. studied Scrum Masters who also act as project managers. They explain why the Scrum Master is not supposed to perform prioritizing: Scrum relies on a balance of power between "business" and "technical" interests to set realistic sprint goals ✅[^noll]. A project manager who facilitates the team and also orders its work holds both sides of that balance.
- **Do instead.** Leave the ordering of work with the product owner or product manager. When an organization adopts Scrum, Noll et al. hypothesise that its project managers might be better off becoming Product Owners, because that role is more consistent with a project manager's traditional responsibilities. They base this on one team and one Scrum Master/Project Manager, and warn against generalising it ✅[^noll]. Read this as a change of role, not as holding both.

### 6.4 Failure mode: watermelon status reporting

- **What it is.** APM calls it the "watermelon effect": a dashboard looks uniformly green while the project is blood red beneath the surface ✅[^apmspeak]. In one study of 56 experienced software project managers, reports were biased 60% of the time, and the bias was more than twice as likely to be optimistic as pessimistic ✅[^sloan].
- **Why it happens.** People responsible for the events behind bad news, or who expect to be held accountable, tend to postpone it or downplay its severity, hoping the problem can be resolved before its seriousness is discovered ✅[^sloan]. A programme manager quoted by APM says that where a project cannot be seen to fail, everything has to be good and green ✅[^apmspeak].
- **The harm.** Complex IT projects do not fail overnight: they fail one day at a time, generally after numerous warning signs. Yet leaders are all too frequently caught by surprise when such projects run into trouble ✅[^sloan]. HealthCare.gov is the worked case (4.2).
- **Do instead.**
  - Executives should not take a status report at face value: they should ask others close to the project, at different levels of the organization ✅[^sloan].
  - The authors recommend that project managers report not only to the senior sponsors but also to a project management office, whose leader mentors them and reduces the power distance ✅[^sloan].
  - When raising a problem, avoid emotional terms and expressions of panic, stick to the language of risk management, and frame it as a shared puzzle ✅[^apmspeak].

### 6.5 Trade-offs in oversight

- **Aggressive auditing backfires.** Relying on auditors to make status reports accurate is a flawed assumption: adding them can start a dysfunctional cycle with even less openness, and in several cases the authors studied, an audit team led to growing distrust and deception. When trust is low, they advise promoting trust between those who report status and those who receive it ✅[^sloan].
- **A powerful sponsor cuts both ways.** A senior executive as sponsor helps with resources and visibility. But the stronger the perceived power of the sponsor or project leader, the less inclined subordinates are to report accurately ✅[^sloan].
- **Command-and-control is the wrong reflex in agile teams.** Conventional wisdom holds that project managers use a command-and-control style, while Scrum Masters lead and coach. Scrum Masters are not line managers and do not assign work items, because the teams organise themselves ✅[^noll]. Section 4.4 shows what happened when a Scrum Master estimated alone.
- **Who owns project risk differs by framework.** The GOV.UK Service Manual gives the service owner the job of identifying and mitigating risks to the project ✅[^svcman]. DDaT expects delivery managers to actively address risks, issues and dependencies (3.3). Write down which person owns which risks.

### 6.6 PRINCE2 tailoring: what may not be tailored

Wikipedia (Rank 5) states that PRINCE2's seven principles cannot be tailored, that a project not following them is not managed with PRINCE2, and that tailoring can drop essential elements, producing a "PINO" project (PRINCE in Name Only) ✅[^wp2]. PeopleCert's page (Rank 1) speaks of tailoring the method to the project, and says nothing either way about the principles ✅[^p2en]. The two do not conflict, but the rule that the principles cannot be tailored rests only on Rank 5 here.

## References
- [Delivery manager — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/delivery-manager) — UK Government, 2026. Rank 1. Backs: role levels, grades, skills by level, shared skills, risk handling by level, page history. [^ddat]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual (Government Digital Service), 2023. Rank 1. Backs: roles a service team needs; delivery manager, product manager and service owner responsibilities. [^svcman]
- [PRINCE2 Project Management Foundation (Version 7)](https://www.peoplecert.org/browse-certifications/project-programme-and-portfolio-management/PRINCE2-2/PRINCE2-7-foundation-3579) — PeopleCert, living. Rank 1. Backs: seven principles, practices and processes; tailoring; people element and sustainability. [^p2en]
- [PRINCE2 Project Management Foundation (Version 7), French certification page](https://www.peoplecert.org/france-competences/prince2-project-management-foundation-fr) — PeopleCert, 2024. Rank 1. Backs: names of the seven PRINCE2 7 principles. [^p2fr]
- [ISO 21502:2020 — Project, programme and portfolio management — Guidance on project management (store page with the Scope clause)](https://bsmd.moic.gov.bh/store/standards/iso:pub:std:IS:74947/ISO%2021502:2020?lang=en) — ISO, reproduced by Bahrain's national standards body, 2020. Rank 1. Backs: title, approval date, Scope and delivery-approach note. [^iso]
- [A Study of the Scrum Master's Role](https://arxiv.org/html/1712.01177v1) — John Noll, Mohammad Abdur Razzak, Julian M. Bass, Sarah Beecham, arXiv, 2017. Rank 2. Backs: Scrum role split, Scrum Master acting as project manager, the 67% survey figure, the Moe et al. example. [^noll]
- [Plan it — 4th principle of stakeholder engagement](https://www.apm.org.uk/resources/find-a-resource/stakeholder-engagement/key-principles/plan-it/) — Association for Project Management, living. Rank 3. Backs: stakeholder engagement planning and the risks of skipping it. [^apmstake]
- [The Pitfalls of Project Status Reporting](https://sloanreview.mit.edu/article/the-pitfalls-of-project-status-reporting) — Mark Keil, H. Jeff Smith, Charalambos L. Iacovou, Ronald L. Thompson, MIT Sloan Management Review, 2014. Rank 4. Backs: status-report bias, HealthCare.gov warnings, recommendations, oversight trade-offs. [^sloan]
- [How to speak up the right way](https://www.apm.org.uk/blog/how-to-speak-up-the-right-way/) — Dave Waller, APM Project magazine, 2026. Rank 4. Backs: watermelon effect, HealthCare.gov green reports and cost, the buried-risk case, how to raise problems. [^apmspeak]
- [Planning beyond the Gantt chart](https://www.apm.org.uk/blog/planning-beyond-the-gantt-chart/) — Association for Project Management, 2023. Rank 4. Backs: planning versus scheduling. [^apmgantt]
- [Project Management Body of Knowledge](https://en.wikipedia.org/wiki/Project_Management_Body_of_Knowledge) — Wikipedia, living. Rank 5. Backs: PMBOK editions and structure, 8th-edition project definition. [^wpmbok]
- [PRINCE2](https://en.wikipedia.org/wiki/PRINCE2) — Wikipedia, living. Rank 5. Backs: ownership, practice and process names, role levels, tolerances, the tolerance example, tailoring limits. [^wp2]

## Related
- [Software delivery roles](../index.md) — the topic and the other roles.
- [Scrum master](../scrum-master/index.md) — the role most often merged with project management in agile teams.
- [Product owner](../product-owner/index.md) — who owns product decisions.

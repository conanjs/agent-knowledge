---
schema: knowledge-doc/v1
type: concept
topic: software-roles/project-manager
status: verified
applies-to: ["ISO 21502:2020 (Scope clause only)", "PRINCE2 7 (PeopleCert certification summaries)", "UK Government Digital and Data Profession Capability Framework, delivery manager page last updated 2026-08-28", "GOV.UK Service Manual, service team roles page last updated 2023-11-06", "PMI's public pages on project management and the project manager, as read on 2026-12-09", "PMBOK Guide Eighth Edition (November 2025), from PMI's public product page; its project definition from Wikipedia", "PMI Code of Ethics and Professional Conduct effective 17 November 2025, from PMI's ethics guidelines page only"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [project-manager, delivery-manager, accountability, decision-rights, iso-21502, prince2, ddat, gov-uk-service-manual, pmi, pmbok, predictive, adaptive, hybrid, code-of-ethics, risk-ownership, status-reporting, stakeholders, software-roles]
derived-from: [software-roles/project-manager/project-manager-deep-dive.md, software-roles/project-manager/pmi-project-management-deep-dive.md]
ranked-sources: true
---

# The project manager and delivery manager: accountabilities, decision boundaries and status reporting

## Summary
**TL;DR:** ISO 21502:2020 (a standard from the International Organization for Standardization, ISO) gives project management guidance for any organization and any type of project, agile delivery included ✅[^iso]. In UK Government digital teams the nearest role is the delivery manager, which the government's capability framework makes accountable for the delivery of products and services ✅[^ddat]; in a GOV.UK service team the product manager orders the work and the service owner holds the decision-making authority over the project ✅[^svcman]. A failure the sources document well is biased status reporting: in one study of 56 experienced software project managers, reports were biased 60% of the time ✅[^sloan].
**Use this when:** you need to state what a project or delivery manager is accountable for and what they do not decide, quote the Project Management Institute's (PMI) definition, duties, approaches or ethics values, settle who owns project risk, explain why "everything is green" reports go wrong, or answer the claim that agile teams need no project management.
**Not this doc:** the delivery manager's four levels and nine skills, and PMI's CAPM and PMP certifications → [skills-by-level.md](skills-by-level.md); planning, stakeholder-engagement and status-reporting practices and their artifacts → [practices-and-artifacts.md](practices-and-artifacts.md); the Scrum Master's side of the boundary → [../scrum-master/role-and-accountabilities.md](../scrum-master/role-and-accountabilities.md).

**Sources note:** PMI's public pages on project management, the project manager, the PMBOK Guide (A Guide to the Project Management Body of Knowledge) and its Code of Ethics were read through a browser on 2026-12-09 and their text saved, because PMI's site refuses the research fetch tool. The full texts of the PMBOK Guide, the Agile Practice Guide and PMI's risk practice guide were not read. The Eighth Edition's definition of a project is on none of the saved PMI pages, so it still comes from Wikipedia (Rank 5), in the Mental model only.

## Problem
Without a clear statement of what the project manager owns, two things go wrong. First, the work lands on the wrong person: Noll et al. found that Scrum Masters also perform other roles, most importantly as project managers, and that this results in tension and a conflict of interest that could hurt the performance of the whole team ✅[^noll]. Second, the people who fund the project stop hearing the truth: in a study of 56 experienced software project managers, reports were biased 60% of the time, and the bias was more than twice as likely to be optimistic as pessimistic ✅[^sloan]. Titles do not settle it either: the GOV.UK Service Manual's list of the seven roles a government service team needs includes a delivery manager, a product manager and a service owner, but no role called project manager ✅[^svcman].

## Mental model
**Analogy** (this doc's own, not a source's): a theatre production. The producer funds the show and fixes the budget and the opening night. The director decides what appears on stage and in what order. The stage manager runs rehearsals to the timetable, clears whatever blocks the cast, and tells the producer early when opening night is at risk. The project or delivery manager is the stage manager: accountable for the show getting delivered and for the truth about its state, not for what the show is.

What is being managed: per Wikipedia (Rank 5; no saved PMI page states it), the PMBOK Guide's eighth edition defines a project as a "temporary initiative in a unique context undertaken to create value" ✅[^wpmbok]. What managing it means, in PMI's own words: "Project management is the application of knowledge, skills, tools, and techniques to project activities to meet project requirements" ✅[^pm].

**Artifact:** a decision map for a UK Government service team, with Schwaber's Scrum split (as Noll et al. cite it) beside it. Each row is sourced in How it works and Edge cases below.

```text
Decision or duty                              UK Government team               Scrum (Schwaber, via Noll et al.)
--------------------------------------------  -------------------------------  ---------------------------------
Authority over all aspects of the project     service owner (must have it)     -
Project and approval processes followed       service owner                    -
Identify and mitigate risks to the project    service owner                    -
Order of the work (user stories, backlog)     product manager                  Product Owner
Agile environment, blockers, self-organising  delivery manager                 Scrum Master (process management)
Performance of the team                       delivery manager (DDaT level 2)  -
Estimation                                    -                                Scrum Team members
```

Read it by row: the delivery manager's rows are about how the team works and performs. What gets built, and the authority over the project, sit with other roles.

## How it works
**1. What the guidance covers.** ISO 21502:2020, "Project, programme and portfolio management — Guidance on project management", gives guidelines for project management. It applies to any organization, public, private or charitable, and to any type of project, regardless of purpose, delivery approach, life cycle model, complexity, size, cost or duration ✅[^iso]. Its Scope note says a delivery approach can be any method suited to the outputs, such as predictive, incremental, iterative, adaptive or hybrid, including agile approaches ✅[^iso]. It gives high-level descriptions of practices considered to work well, gives no guidance on managing programmes or portfolios, and treats general management only within the context of project management ✅[^iso].

**2. The PRINCE2 7 frame.** PeopleCert's PRINCE2 7 Foundation page describes seven principles that guide project management decisions and actions, seven practices that should be addressed continuously throughout the project, and seven processes that give a step-by-step method from initiation to closure ✅[^p2en]. Its syllabus includes key project roles and their responsibilities, but the page does not name the roles ✅[^p2en]. PeopleCert's French certification page names the seven principles: continued business justification, manage by stages, manage by exception, clearly defined roles and responsibilities, focus on products, learn from experience, and tailor to the project ✅[^p2fr]. The practices, processes and tailoring are catalogued in [practices-and-artifacts.md](practices-and-artifacts.md).

**3. The delivery manager's accountability (DDaT).** The UK Government Digital and Data Profession Capability Framework (DDaT, after its web address) states the role family's accountability as the delivery of products and services ✅[^ddat]. At its second level, "delivery manager", the stated accountability is the performance of the team. The duties: build and maintain teams that are motivated and collaborating, identify obstacles and help the team overcome them, focus the team on what is most important to delivery, encourage and facilitate continuous improvement, and coach and mentor people to apply the most appropriate Agile and Lean tools and techniques ✅[^ddat]. A senior delivery manager is accountable for the effective delivery of complex, high-risk products and services and is the main point of escalation ✅[^ddat]. All four levels and their skills are in [skills-by-level.md](skills-by-level.md).

**4. The delivery manager inside a service team (GOV.UK).** The Service Manual makes the delivery manager responsible for setting up the agile environment the team needs, removing obstacles or "blockers" to progress, helping the team get better at organising its own work, and making sure accessibility is factored into each feature or activity ✅[^svcman]. The product manager prioritises user stories for each sprint and accepts them when complete ✅[^svcman]. The service owner must have the decision-making authority to deliver on all aspects of a project, makes sure the necessary project and approval processes are followed, and identifies and mitigates risks to the project ✅[^svcman].

**5. Risks, issues and dependencies.** DDaT widens the delivery manager's reach on risk at each level, from internal risks and issues (with knowing when to escalate) at associate level to the most complicated risks, issues and dependencies, including those with no clear owner, at senior level ✅[^ddat]. The per-level wording is in [skills-by-level.md](skills-by-level.md), under "Maintaining delivery momentum".

**6. Stakeholder engagement.** The Association for Project Management (APM) makes planning stakeholder engagement its fourth principle: understand and evaluate stakeholders' expectations and aspirations, their influence and their commitment, then plan carefully before engaging them ✅[^apmstake]. APM's planning article counts identifying stakeholders and their requirements as part of planning the project itself ✅[^apmgantt]. The engagement steps and the heat map are in [practices-and-artifacts.md](practices-and-artifacts.md).

**7. Status reporting: why the truth is lost on the way up.**
- **Delay and downplay.** A person responsible for the events behind bad news, or who expects to be held accountable, tends to postpone delivering it or to downplay its severity, hoping the problem can be resolved before its seriousness is discovered ✅[^sloan].
- **Culture.** A programme manager quoted by APM says that where a project cannot be seen to fail, everything has to be good and green ✅[^apmspeak]. APM calls the result the "watermelon effect": a dashboard that looks uniformly green while the project is blood red beneath the surface ✅[^apmspeak].
- **Slow failure, late surprise.** Complex IT projects do not fail overnight: they fail one day at a time, generally after numerous warning signs ✅[^sloan]. Leaders are nonetheless all too frequently caught by surprise when such projects run into trouble ✅[^sloan].

The responses the sources recommend are listed, with their modal verbs, in [practices-and-artifacts.md](practices-and-artifacts.md).

**8. PMI's frame: duties, approaches and ethics.** PMI describes its PMBOK Guide as defining "the global standard for project management" ✅[^pmbok]; the Eighth Edition's principles and performance domains are catalogued in [practices-and-artifacts.md](practices-and-artifacts.md).
- **Key aspects of the work.** PMI names defining project scope, identifying deliverables, managing risks and effective communication across teams ✅[^pm].
- **The project manager's duties.** PMI says Project Managers are responsible for various things on the job, "including" these eight: identifying project goals and scope; planning and documenting project tasks; ensuring deliverables are delivered on time; managing all project resources; communicating effectively with stakeholders; eliminating blockers and potential risks; documenting the project's process with project management tools; and ensuring top-quality results and project success ✅[^pmgr]. The word "including" makes the list open, not complete.
- **Three approaches.** Because every project needs to be tailored to its unique needs, PMI says Project Managers "often rely on one of three primary approaches" ✅[^pm]. Predictive is best when project and product requirements are well-defined and stable at the beginning, and completes each phase before the next begins. Adaptive is ideal when requirements face high uncertainty and volatility and are likely to change; it works iteratively and incrementally. Hybrid combines the two, for projects with varying degrees of certainty and flexibility ✅[^pm].
- **Who chooses the approach.** "It's up to Project Managers and their teams to decide" which approach will lead to the most effective and successful completion of their project ✅[^pm].
- **The Code of Ethics.** PMI members have determined that honesty, responsibility, respect and fairness are the four values that drive ethical conduct for the profession ✅[^ethics]. The updated Code of Ethics and Professional Conduct is effective from 17 November 2025, and "All PMI members, volunteers, certification holders, and certification applicants must comply with the Code" ✅[^ethics].

## Worked example
HealthCare.gov in 2013, read as one status-reporting chain from warning to launch:

1. **Late March 2013.** An outside consulting firm reportedly gave a clear warning. In April 2013, some high-ranking White House officials were reportedly briefed on its contents ✅[^sloan].
2. **Run-up to launch.** Everyone reported their own individual status as green, even though nobody had successfully run a full end-to-end test ✅[^apmspeak].
3. **September 2013.** According to some lawmakers, Congress had been told as late as this month that the implementation project was on track ✅[^sloan].
4. **Launch.** The site crashed on day one, and the project's eventual cost has been estimated at over $1.7bn ✅[^apmspeak].
5. **Reading it against How it works 7.** The warning in step 1 was about six months old when Congress heard "on track" in step 3 (late March to September). Each green covered only one person's or team's own part, and no report covered the end-to-end test that nobody had passed: the watermelon effect of How it works 7.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "Project management is scheduling" | On hearing "project planning", most people think first of the Gantt chart, and the APM author commonly observes a misunderstanding of the chart's role in planning ✅[^apmgantt] | Listing activities, timing them and ordering them is only the scheduling part of planning; before scheduling, the team must first decide how the outputs will be achieved ✅[^apmgantt]. DDaT's profile also spans nine skills, among them commercial and financial management and team dynamics, not planning alone ✅[^ddat] |
| "Agile teams need no project management" | A survey by Shastri and Hoda found that 67% of the organisations surveyed still had the Project Manager role ✅[^noll]. A GOV.UK service team needs people with the delivery manager role or skills, in the team or available to it ✅[^svcman] | Schwaber defines five project management activities that must be carried out when developing with Scrum, and splits them across the Scrum roles ✅[^noll] |
| The Scrum Master takes on the project management work | A conflict of interest: the Scrum Master is supposed to insulate the team and remove impediments, but as project manager must also achieve objectives set by higher levels of the organization ✅[^noll]. When the Scrum Master is viewed as a manager, the daily scrum becomes a management reporting exercise instead of a team communication meeting ✅[^noll] | Of Schwaber's five activities, only process management is the Scrum Master's; development iteration management is the development team's, and vision, return-on-investment and release management are the Product Owner's ✅[^noll] |
| The project manager also decides the order of the work | One person holds both sides of the balance between "business" and "technical" interests | In Scrum, prioritizing is supposed to be the Product Owner's responsibility; a Scrum Master may facilitate it but is not supposed to perform it, because Scrum relies on that balance of power to set realistic sprint goals ✅[^noll]. In a GOV.UK team the product manager prioritises the user stories ✅[^svcman] |
| A Scrum Master acting as manager estimates alone | Moe et al. observed a Scrum Master who also did the estimates without involving the whole team: developers worked alone, team cohesion was poor, and problems emerged at the end of the sprint instead of the beginning ✅[^noll] | Estimation is supposed to be performed by the Scrum Team members ✅[^noll] |
| A junior team member spots a risk | In a case APM reports, a risk was buried out of fear of raising it; about six months later it had become a significant issue that almost made the project fail, through reputation damage and financial implications ✅[^apmspeak] | The risk had been spotted up to nine months earlier but never reached the project board, because the junior team members who found it did not feel safe to speak up ✅[^apmspeak] |
| Tension: who owns project risk? | The GOV.UK Service Manual gives the service owner the job of identifying and mitigating risks to the project ✅[^svcman]. DDaT expects delivery managers at every level to actively address risks, issues and dependencies (How it works 5) ✅[^ddat]. PMI lists eliminating blockers and potential risks among the Project Manager's duties ✅[^pmgr] | All three are Rank 1 and none of the pages refers to the others, so they do not settle which role owns a given risk. Fix: write down the owner of each risk |
| A certification holder or applicant who is not a PMI member | Still bound by PMI's Code of Ethics ✅[^ethics] | PMI's ethics page presents the Code under "PMI members' ethics commitments", but the same page says members, volunteers, certification holders and certification applicants must all comply ✅[^ethics]. The page does not state the consequence of a breach |
| Tension: can PRINCE2's principles be tailored? | Wikipedia (Rank 5) states that the seven principles cannot be tailored and that a project not adhering to them is not managed using PRINCE2 ✅[^wp2]. It adds that tailoring can omit many essential elements, sometimes producing a "PINO" project (PRINCE in Name Only) ✅[^wp2] | PeopleCert (Rank 1) speaks of applying and tailoring the method to a project's specific needs, size, complexity and context, and says nothing either way about tailoring the principles ✅[^p2en]; its French page lists "tailor to the project" as one of the principles ✅[^p2fr]. The two do not conflict, but the "cannot be tailored" rule rests only on Rank 5 here |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| An aggressive audit team to police status reports | None shown by the cited source | Adding auditors can start a dysfunctional cycle with even less openness; in several cases the authors studied, an audit team led to growing distrust and deception ✅[^sloan]. When trust is low, aggressive auditing may produce more misreporting, not less ✅[^sloan] |
| A senior executive as sponsor | Senior executives can be very helpful in maintaining support and visibility for projects ✅[^sloan] | The stronger the perceived power of the sponsor or project leader, the less inclined subordinates are to report accurately ✅[^sloan] |
| A command-and-control project manager over a self-organising team | None shown by the cited source | Conventional wisdom holds that project managers command and control while Scrum Masters lead and coach; Scrum Masters are not line managers and do not assign work items, because the teams are self-organising ✅[^noll]. The Edge case of a Scrum Master estimating alone shows the cost |
| Existing project managers become Product Owners when Scrum is adopted | Noll et al. hypothesise that this fits better, because aspects of the Product Owner role are more consistent with a project manager's traditional responsibilities ✅[^noll] | A hypothesis from observing one team and interviewing one Scrum Master/Project Manager; the authors say they must be extremely cautious about generalising it ✅[^noll]. It is a change of role, not holding both |

## Takeaways
- Name the holder of each decision before work starts: authority over the project, the order of the work, and how the team works. [rule-candidate]
- Write down the owner of each project risk; GOV.UK, DDaT and PMI assign risk work to different roles. [rule-candidate]
- Choose predictive, adaptive or hybrid from how stable the requirements are, and record that the project manager and the team made the choice, as PMI's page puts it.
- Agile delivery does not remove project-management work; it spreads it across roles, so check that every activity has an owner.
- Treat a uniformly green status report as a question to verify, not an answer.
- Do not hand project-manager duties to the Scrum Master: Noll et al. document the conflict of interest it creates.

## Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Delivery manager — Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/delivery-manager) — UK Government, 2026. Rank 1. Backs: Summary; How it works 3 and 5; Edge cases, nine skills and risk ownership. [^ddat]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual (Government Digital Service), 2023. Rank 1. Backs: Summary; Problem; How it works 4; Edge cases. [^svcman]
- [PRINCE2 Project Management Foundation (Version 7)](https://www.peoplecert.org/browse-certifications/project-programme-and-portfolio-management/PRINCE2-2/PRINCE2-7-foundation-3579) — PeopleCert, living. Rank 1. Backs: How it works 2; Edge cases, tailoring. [^p2en]
- [PRINCE2 Project Management Foundation (Version 7), French certification page](https://www.peoplecert.org/france-competences/prince2-project-management-foundation-fr) — PeopleCert, 2024. Rank 1. Backs: How it works 2, principle names; Edge cases, tailoring. [^p2fr]
- [ISO 21502:2020 — Project, programme and portfolio management — Guidance on project management (store page with the Scope clause)](https://bsmd.moic.gov.bh/store/standards/iso:pub:std:IS:74947/ISO%2021502:2020?lang=en) — ISO, reproduced by Bahrain's national standards body, 2020. Rank 1. Backs: Summary; How it works 1. [^iso]
- [What Is Project Management](https://www.pmi.org/about/what-is-project-management) — Project Management Institute, living (read 2026-12-09). Rank 1. Backs: Mental model, PMI's definition; How it works 8, key aspects, the three approaches and who chooses. [^pm]
- [What is a Project Manager?](https://www.pmi.org/about/what-is-a-project-manager) — Project Management Institute, living (read 2026-12-09). Rank 1. Backs: How it works 8, duties; Edge cases, risk ownership. [^pmgr]
- [PMBOK® Guide](https://www.pmi.org/standards/pmbok) — Project Management Institute, living (read 2026-12-09). Rank 1. Backs: How it works 8, the guide as PMI's standard. [^pmbok]
- [Ethics Guidelines](https://www.pmi.org/about/ethics/guidelines) — Project Management Institute, living (read 2026-12-09). Rank 1. Backs: How it works 8, the Code's four values, effective date and who must comply; Edge cases, non-members. [^ethics]
- [A Study of the Scrum Master's Role](https://arxiv.org/html/1712.01177v1) — John Noll, Mohammad Abdur Razzak, Julian M. Bass, Sarah Beecham, arXiv, 2017. Rank 2. Backs: Problem; Edge cases; Trade-offs, command and control and project managers as Product Owners. [^noll]
- [Plan it — 4th principle of stakeholder engagement](https://www.apm.org.uk/resources/find-a-resource/stakeholder-engagement/key-principles/plan-it/) — Association for Project Management, living. Rank 4. Backs: How it works 6. [^apmstake]
- [The Pitfalls of Project Status Reporting](https://sloanreview.mit.edu/article/the-pitfalls-of-project-status-reporting) — Mark Keil, H. Jeff Smith, Charalambos L. Iacovou, Ronald L. Thompson, MIT Sloan Management Review, 2014. Rank 4. Backs: Summary; Problem; How it works 7; Worked example steps 1 and 3; Trade-offs, auditing and sponsors. [^sloan]
- [How to speak up the right way](https://www.apm.org.uk/blog/how-to-speak-up-the-right-way/) — Dave Waller, APM Project magazine, 2026. Rank 4. Backs: How it works 7; Worked example steps 2 and 4; Edge cases, the buried risk. [^apmspeak]
- [Planning beyond the Gantt chart](https://www.apm.org.uk/blog/planning-beyond-the-gantt-chart/) — Association for Project Management, 2023. Rank 4. Backs: How it works 6; Edge cases, planning versus scheduling. [^apmgantt]
- [Project Management Body of Knowledge](https://en.wikipedia.org/wiki/Project_Management_Body_of_Knowledge) — Wikipedia, living. Rank 5. Backs: Mental model, the eighth-edition project definition, which none of the saved PMI pages states. [^wpmbok]
- [PRINCE2](https://en.wikipedia.org/wiki/PRINCE2) — Wikipedia, living. Rank 5. Backs: Edge cases, tailoring limits and PINO. [^wp2]
- `knowledge/software-roles/project-manager/project-manager-deep-dive.md` — the verified deep dive this doc was first synthesized from (local artifact, not a fact source).
- `knowledge/software-roles/project-manager/pmi-project-management-deep-dive.md` — the verified deep dive the PMI material was synthesized from (local artifact, not a fact source).
- `research/software-roles/project-manager-2026-12-08/` — the first research run: saved page texts (`cache/`), the fact ledgers and the run report.
- `research/software-roles/pmi-project-management-2026-12-09/` — the PMI research run: the saved pmi.org page texts (`cache/`, read through a browser), the ledgers and the run report.

## Related
- [project-manager-deep-dive.md](project-manager-deep-dive.md) — the full investigation, with the framework map and every misconception.
- [pmi-project-management-deep-dive.md](pmi-project-management-deep-dive.md) — PMI's own pages in full: publications, certifications, risk, ethics and misconceptions.
- [skills-by-level.md](skills-by-level.md) — the delivery manager's levels, grades and skills.
- [practices-and-artifacts.md](practices-and-artifacts.md) — planning, stakeholder engagement, status reporting and PRINCE2 7's parts.
- [Project manager subtopic](index.md) and [Software delivery roles](../index.md).
- [Scrum master](../scrum-master/index.md) — the role most often merged with project management in agile teams.
- [Product owner](../product-owner/index.md) — who owns product decisions in Scrum.
- [Architect](../architect/index.md), [Software engineer](../software-engineer/index.md), [Quality assurance and control](../quality-assurance-and-control/index.md), [Designer](../designer/index.md) — the other delivery roles.

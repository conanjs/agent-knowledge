---
schema: deep-dive/v1
topic: software-roles/software-engineer
status: verified
last-verified: 2026-12-09
applies-to: ["SWEBOK Guide V4.0 (2024), revised as v4.0a (2025-09-25)", "IEEE-CS/ACM Software Engineering Code of Ethics and Professional Practice (1999)", "UK Government Digital and Data Profession Capability Framework, software developer role (updated 2025-08-29)", "SFIA 9", "DORA software delivery performance metrics guide (updated 2026-01-05)", "Google eng-practices code review guide (living)"]
last-updated: 2026-12-09
synthesized-into:
  - { path: software-roles/software-engineer/role-and-accountabilities.md, on: 2026-12-09 }
  - { path: software-roles/software-engineer/developer-vs-software-engineer.md, on: 2026-12-09 }
  - { path: software-roles/software-engineer/skills-by-level.md, on: 2026-12-09 }
  - { path: software-roles/software-engineer/practices-and-artifacts.md, on: 2026-12-09 }
  - { path: software-roles/software-engineer/review-a-change.md, on: 2026-12-09 }
tags: [software-engineer, developer, swebok, code-of-ethics, ddat, sfia, code-review, continuous-integration, dora, space, productivity, seniority, 10x]
ranked-sources: true
---

# The software engineer role (and the developer title): discipline, levels, practices and misconceptions

## Summary
**TL;DR:** Software engineering is "programming integrated over time": writing code plus the policies, practices and tools that keep it useful for a team for as long as it is used (§1). SFIA sets levels by responsibility, not by years: it says it does not align years of work experience to its levels ✅[^sfia-self]. The practices with reported outcomes are code review held to a "does this improve code health" bar, continuous integration (CI) into trunk at least daily, and DORA's five delivery metrics applied to one application or service at a time.
**Use this when:** you need to explain what a software engineer or developer owns, whether the two titles differ, how levels are described (UK DDaT, SFIA), which ethical duties apply, which practices to adopt (code review, CI, delivery metrics), or why lines of code, years of experience and "10x engineers" are poor guides.
**Depth:** the discipline (SWEBOK V4.0 and its 18 knowledge areas, the ISO/IEC/IEEE 24765 definitions); the titles (developer, software developer, software engineer); the Code of Ethics' eight principles; the DDaT software developer role levels and SFIA's seven levels of responsibility; code review rules from Google's guide; CI rules and DORA's metrics from DORA's guides; and eight misconceptions with their harm and what to do instead. Test techniques and design principles are out of scope (see Related).

## 1. Mental model

**The problem.** "Developer", "software developer", "software engineer" and "programmer" are used loosely, and people judge engineers by visible activity (lines of code, tickets) or by years in the job. The public frameworks describe the role differently.

**The thesis.** The difference between programming and software engineering is time, scale and trade-offs ✅[^sweg-1]. Programming is the immediate act of producing code; software engineering is the set of policies, practices and tools that make that code useful for as long as it needs to be used and allow collaboration across a team ✅[^sweg-1]. Code life spans differ by a factor of at least 100,000, so the same best practices do not apply at both ends ✅[^sweg-1].

**Analogy.** Cooking one meal for yourself versus running a restaurant kitchen for ten years: the knife skills are the same, but the kitchen also needs shared recipes, hygiene rules, stock rotation and a way for many cooks to work without spoiling each other's dishes. The knife skills are programming; the kitchen's rules are software engineering.

**Concrete artifact.** A one-off script that renames files for an afternoon is a programming task. A payment service that a team changes every week for a decade needs version control, review, automated tests and CI: that is the software engineering problem.

**Scope.** This doc covers the role as public, company-neutral sources describe it: what the discipline contains, what the titles mean, the ethical duties, how levels are defined, and the practices of code review, CI and delivery measurement. It does not cover test techniques or design principles (linked under Related), one company's job ladder, hiring or pay.

## 2. Concept architecture

### 2.1 The discipline: SWEBOK

- The Guide to the Software Engineering Body of Knowledge (SWEBOK Guide), published by the IEEE Computer Society (IEEE CS), reflects generally accepted, consensus-driven knowledge, organized in 18 knowledge areas (KAs). Its citation is Version 4.0, IEEE Computer Society, 2024, edited by H. Washizaki; on 25 September 2025 the document received minor revisions and is now identified as SWEBOK v4.0a. V4.0 integrates Agile and DevOps into several KAs and adds three new KAs: Software Architecture, Software Engineering Operations and Software Security ✅[^swebok]. The full list is in §5.1.
- Among its stated purposes, the Guide clarifies the boundaries of software engineering in relation to other disciplines and supports certification and licensing of software engineers. It aims to identify the core of software engineering, not everything a software engineer should know, and keeps a clear distinction between the body of knowledge and the contents of curricula ✅[^swebok].

**Definition of software engineering.** The ISO/IEC/IEEE 24765 vocabulary (served online as SEVOCAB by IEEE CS) records two senses:
1. "systematic application of scientific and technological knowledge, methods, and experience to the design, implementation, testing, and documentation of software", from ISO/IEC 2382:2015;
2. "application of a systematic, disciplined, quantifiable approach to the development, operation, and maintenance of software; that is, the application of engineering to software", sourced to ISO/IEC TR 19759:2016 (the SWEBOK Guide) and ISO/IEC/IEEE 12207:2026, with the synonyms SE and SWE ✅[^sevocab].

### 2.2 The titles: developer, software developer, software engineer

| Source | What it says |
|---|---|
| ISO/IEC/IEEE 24765 | A **software developer** is a "person who creates software"; its note says they often work for a software manufacturer, or in-house for their own organization. A **developer** (from ISO/IEC 25000:2014) is an individual or organization that performs development activities, including requirements analysis, design, and testing through acceptance ✅[^sevocab]. |
| UK DDaT framework | The role is named **software developer**: someone who "designs, runs and improves software that meets user needs". Its programming skill is named "Programming and build (software engineering)" ✅[^ddat]. |
| US Bureau of Labor Statistics (BLS) | Lists **software engineers** as one type of software developer: they take a broad view of a project's system and software requirements, plan its scope and order of work, and may direct software developers, quality assurance analysts and testers. Software developers are listed under SOC code 15-1252 ✅[^bls]. |
| IEEE-CS/ACM Code of Ethics | Software engineers are "those who contribute by direct participation or by teaching, to the analysis, specification, design, development, certification, maintenance and testing of software systems"; the Code applies to "anyone claiming to be or aspiring to be a software engineer" ✅[^ethics]. |
| Software Engineering at Google | Suggests that we might need to delineate programming tasks (development) from software engineering tasks (development, modification, maintenance) ✅[^sweg-1]. |

**What this means for the titles.** Of the sources in this doc, only BLS relates the two titles, and it places software engineer inside the software developer occupation, with broader planning scope. The other sources separate activities (creating software, versus engineering it over time and with a team), not job titles. A team that uses both titles therefore has to define the difference itself; no standard here does it.

### 2.3 The parts of the role and how they relate

- **Obligations:** the Code of Ethics has a short version that states aspirations and a full version whose clauses give examples and details; together they form the code ✅[^ethics]. Its eight principles are in §5.2.
- **Levels:** DDaT has 9 software developer role levels, from apprentice developer to principal developer - management (§5.3). SFIA has seven levels of responsibility, from Level 1 (lowest) to Level 7 (highest), each representing increasing responsibility, accountability and impact ✅[^sfia-how]. Both scales are in §5.3 and §5.4.
- **Practices:** code review, whose primary purpose in Google's guide is to make sure the overall code health of the code base improves over time ✅[^gcr]; continuous integration, where developers integrate all their work into the main version of the code base (trunk, main or mainline) regularly ✅[^dora-ci]; and DORA's delivery metrics (§3.4).
- **Measurement of people:** how productivity can and cannot be measured is in §6, because the evidence there comes partly from a lower-rank source.

## 3. How it works

### 3.1 How a level is assigned

**SFIA.** Five generic attributes apply at each level: autonomy, influence, complexity, business skills/behavioural factors, and knowledge. Autonomy, influence and complexity together describe an individual's level of responsibility, and as professionals advance they typically rise together ✅[^sfia-how]. For effective performance at a level, individuals must demonstrate both the professional skills and the generic attributes required for that level. Skills are defined only at the levels relevant to them; not all skills exist at all seven levels ✅[^sfia-how].

**DDaT.** Each role level lists typical responsibilities and skills, and each skill carries one of four ascending skill levels: awareness, working, practitioner, expert ✅[^ddat].

### 3.2 How a code review reaches a decision (Google's guide)

1. Two forces are balanced. Developers must be able to make progress, and a reviewer who makes any change very hard to land discourages future improvements; on the other side, the reviewer has the duty to make sure each CL (Google's term for a change under review) does not decrease the codebase's overall code health over time ✅[^gcr].
2. From that comes the standard, rule R1 in §5.5: approve once the CL definitely improves the overall code health, even if it is not perfect.
3. The limit: a reviewer can deny approval for a feature they do not want in their system, even if the code is well designed ✅[^gcr].
4. On disagreement, the first step should always be for author and reviewer to try to reach consensus (a face-to-face or video meeting can help when consensus is especially difficult); if that does not resolve it, the most common way to resolve it is to escalate (broader team discussion, technical lead, a maintainer of the code, or an engineering manager), and the CL should not be left sitting ✅[^gcr].

Why review pays off: bugs caught by static analysis and code review before they are committed are much cheaper than bugs that reach production ✅[^sweg-1].

### 3.3 How continuous integration works (DORA)

1. Developers merge into trunk regularly; the 2015 State of DevOps Report found that teams perform better when developers merge into trunk at least daily. Automated tests run before and after the merge to catch regressions; if they fail, the team stops and fixes the problem immediately ✅[^dora-ci].
2. Each commit should trigger a build of the software and a series of automated tests that give feedback in a few minutes ✅[^dora-ci].
3. CI as defined by Kent Beck and the Extreme Programming community, where the term originated, also includes trunk-based development (merge into trunk at least daily instead of long-lived feature branches) and an agreement that fixing a broken build takes priority over other work ✅[^dora-ci].

Reported outcome: by creating rapid feedback loops and keeping work in small batches, CI lets teams produce high-quality software, reduce the cost of development and maintenance, and raise team productivity; research cited by DORA shows CI leads to higher deployment frequency, more stable systems and higher quality software ✅[^dora-ci].

### 3.4 How DORA measures delivery

DORA splits its five metrics into throughput (how many changes move through the system over a period: three metrics) and instability (how well deployments go: two metrics) ✅[^dora-metrics]. DORA reports that speed and stability are not trade-offs: the metrics are correlated for most teams, top performers do well on all five and low performers do poorly. The metrics suit any technology but are best applied to one application or service at a time ✅[^dora-metrics]. The definitions are in §5.6.

## 4. Worked examples

### 4.1 Reading the DDaT table for one engineer

- Input: an engineer at role level 3, *developer*. Output: "Programming and build (software engineering)" at Practitioner, meaning "use the agreed specifications to design, code, test and document programs or scripts of medium-to-high complexity, using the right standards and tools" ✅[^ddat].
- Input: the same engineer promoted to level 6, *lead developer*. Output: the skill rises to Expert, which includes "set the team-based standards for programming tools and techniques" ✅[^ddat].
- Input: level 7, *lead developer - management*. Output: the description repeats lead developer's, but the programming skill stays at Practitioner ✅[^ddat]. So at the same role level, the management variant expects a lower level of this programming skill than the technical one.

### 4.2 A code review, rule by rule (illustration)

A 150-line CL makes a module easier to read. The reviewer prefers a different blank-line style that the style guide does not mention, and sees a second design that would be equally good.
- The CL definitely improves code health, so the default is to approve (rule R1 in §5.5).
- The blank-line point is not in the style guide, so it is personal preference; at most it is a comment prefixed "Nit:" (R2, R4).
- The author shows the two designs are equally valid, so the reviewer accepts the author's choice (R4).
- Output: approval in the same round, with one optional nit, inside the one-day initial-feedback expectation (R5).

### 4.3 Computing DORA's instability metrics (illustration)

A service deploys 40 times in a month. Four deployments need a rollback or hotfix right away, and two unplanned deployments happen because of a production incident. Using the definitions in §5.6: change fail rate = 4 / 40 = 10%; deployment rework rate = 2 / 40 = 5%. Deployment frequency is 40 per month. These numbers describe this one service; §6.3 explains why they must not be turned into a target or compared with an unrelated system.

### 4.4 The data behind the "10x" debate (SEI study)

- Input: the Software Engineering Institute (SEI) used Personal Software Process (PSP) class data: 494 students who used C and completed all 10 programming exercises, mostly professionals from industry, averaging 3.7 years of experience. Output, whole course: total effort relative to peers ranged from 23 to 393, but half of the programmers clustered within a factor of 2 ✅[^sei].
- Output, single tasks: best/worst ratios reached 55:1 and 21:1, consistent with the extreme results of early studies. Output, consistency: about half the overall variation in assignment performance was within the individual programmer rather than between programmers ✅[^sei]. §6.5 draws the conclusion.

## 5. Reference & invariants

### 5.1 SWEBOK V4.0 knowledge areas

The 18 chapters of V4.0, in order ✅[^swebok] (table below).

| # | Knowledge area | # | Knowledge area |
|---|---|---|---|
| 1 | Software Requirements | 10 | Software Engineering Process |
| 2 | Software Architecture (new in V4) | 11 | Software Engineering Models and Methods |
| 3 | Software Design | 12 | Software Quality |
| 4 | Software Construction | 13 | Software Security (new in V4) |
| 5 | Software Testing | 14 | Software Engineering Professional Practice |
| 6 | Software Engineering Operations (new in V4) | 15 | Software Engineering Economics |
| 7 | Software Maintenance | 16 | Computing Foundations |
| 8 | Software Configuration Management | 17 | Mathematical Foundations |
| 9 | Software Engineering Management | 18 | Engineering Foundations |

"Generally accepted" knowledge is defined by the SWEBOK Guide's Industrial Advisory Board (credited further down the page to the 2004 SWEBOK guide), as one of two complementary definitions (the other from the Project Management Institute), as knowledge for the study material of a software engineering licensing exam that a graduate would pass after completing four years of work experience ✅[^swebok].

### 5.2 Code of Ethics: the eight principles

The short version's preamble says software engineers **shall** adhere to Eight Principles, in accordance with their commitment to the health, safety and welfare of the public. Each principle, as the short version words it ✅[^ethics] (table below).

| # | Principle | Duty ("shall") |
|---|---|---|
| 1 | PUBLIC | act consistently with the public interest |
| 2 | CLIENT AND EMPLOYER | act in a manner that is in the best interests of their client and employer consistent with the public interest |
| 3 | PRODUCT | ensure that their products and related modifications meet the highest professional standards possible |
| 4 | JUDGMENT | maintain integrity and independence in their professional judgment |
| 5 | MANAGEMENT | (managers and leaders) subscribe to and promote an ethical approach to the management of software development and maintenance |
| 6 | PROFESSION | advance the integrity and reputation of the profession consistent with the public interest |
| 7 | COLLEAGUES | be fair to and supportive of their colleagues |
| 8 | SELF | participate in lifelong learning regarding the practice of their profession and promote an ethical approach to the practice of the profession |

- Concern for the health, safety and welfare of the public is primary; the public interest is central to the Code. The Code is not a simple ethical algorithm: when standards are in tension, the engineer must use ethical judgment to act most consistently with the spirit of the Code ✅[^ethics].
- Clause 3.04: engineers shall, as appropriate, ensure that they are qualified for any project on which they work or propose to work by an appropriate combination of education and training, and experience ✅[^ethics].

### 5.3 DDaT software developer role levels

Skill levels are an ascending scale of four: Awareness (first), Working (second), Practitioner (third), Expert (fourth). The nine role levels with their one-line description and the level of "Programming and build (software engineering)" ✅[^ddat] (table below).

| Level | Role level | Description (DDaT's words, shortened) | Programming and build |
|---|---|---|---|
| 1 | Apprentice developer | attends certified training and develops skills on the job | Working |
| 2 | Junior developer | learns on the job by delivering software components | Working |
| 3 | Developer | delivers software components that form part of a product | Practitioner |
| 4 | Senior developer | delivers and integrates software to form a complete service | Practitioner |
| 5 | Senior developer - management | same description as senior developer | Practitioner |
| 6 | Lead developer | leads development on one or a small number of related project teams | Expert |
| 7 | Lead developer - management | same description as lead developer | Practitioner |
| 8 | Principal developer | leads and plans development across large or multiple teams | Expert |
| 9 | Principal developer - management | same description as principal developer | Practitioner |

### 5.4 SFIA 9 levels of responsibility

SFIA version 9 is the current standard. Each level, with its guiding phrase and the essence statement SFIA gives it ✅[^sfia-levels] (table below).

| Level | Guiding phrase | Essence (SFIA's words, shortened) |
|---|---|---|
| 1 | Follow | performs routine tasks under close supervision, follows instructions, requires guidance |
| 2 | Assist | provides assistance to others, works under routine supervision, uses discretion on routine problems |
| 3 | Apply | performs varied tasks, sometimes complex and non-routine, using standard methods; works under general direction and manages own work within deadlines |
| 4 | Enable | performs diverse complex activities, supports and guides others, delegates when appropriate, works autonomously under general direction |
| 5 | Ensure, advise | provides authoritative guidance in their field, works under broad direction, accountable for significant work outcomes |
| 6 | Initiate, influence | has significant organisational influence, makes high-level decisions, shapes policies, accepts accountability in key areas |
| 7 | Set strategy, inspire, mobilise | operates at the highest organisational level, determines vision and strategy, accountable for overall success |

### 5.5 Code review rules (Google's guide, with its own modal verbs)

- **R1.** "In general, reviewers should favor approving a CL once it is in a state where it definitely improves the overall code health of the system being worked on, even if the CL isn't perfect"; the guide calls this the senior principle among its code review guidelines ✅[^gcr].
- **R2.** Reviewers should not require the author to polish every tiny piece of a CL before approval; they should seek continuous improvement, not perfection. A comment that is not very important is prefixed with something like "Nit:" so the author knows it is a point of polish they could ignore ✅[^gcr].
- **R3.** Nothing in the guide justifies checking in CLs that definitely worsen the overall code health; the only exception is an emergency ✅[^gcr].
- **R4.** Technical facts and data overrule opinions and personal preferences; on style, the style guide is the absolute authority, and a style point not in it is personal preference. If the author can demonstrate, through data or solid engineering principles, that several approaches are equally valid, the reviewer should accept the author's preference ✅[^gcr].
- **R5.** At Google, "small" changes should generally be limited to about 200 lines of code, and most changes are expected to get initial review feedback within about a day ✅[^sweg-9].

### 5.6 DORA's five software delivery performance metrics

DORA names five metrics; the set moved from the original four keys to the current five-metric model, including the move from MTTR (an abbreviation the guide does not spell out) to failed deployment recovery time. The guide is dated "Last updated: January 5, 2026" and names no report year for the change ✅[^dora-metrics]. Definitions ✅[^dora-metrics] (table below).

| Group | Metric | Definition |
|---|---|---|
| Throughput | Change lead time | time for a change to go from committed to version control to deployed in production |
| Throughput | Deployment frequency | number of deployments over a given period, or the time between deployments |
| Throughput | Failed deployment recovery time | time to recover from a deployment that fails and requires immediate intervention |
| Instability | Change fail rate | ratio of deployments that require immediate intervention after deployment (likely a rollback or hotfix) |
| Instability | Deployment rework rate | ratio of deployments that are unplanned but happen as a result of an incident in production |

### 5.7 Continuous integration rules (DORA)

- Builds should be numbered and repeatable, and the build process should run successfully at least once a day. Automated unit tests must run in a few minutes or less; DORA lists tests that take longer than a few minutes as a pitfall, with an upper limit of about 10 minutes according to its research ✅[^dora-ci].
- If a broken build cannot be fixed in a few minutes, the change that broke it should be identified and reverted. Everything needed to build and configure the application and the system should be in the repository ✅[^dora-ci].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "productivity equals lines of code, commits or tickets closed"

- **The belief, refuted.** The SPACE framework (satisfaction and well-being, performance, activity, communication and collaboration, efficiency and flow) names "productivity is all about developer activity" as one of the most common myths, one that can cause undesirable outcomes and developer dissatisfaction. Activity metrics alone cannot tell whether high activity means better systems or developers brute-forcing their way around bad systems or poor planning, so they should never be used in isolation to reward or penalize developers ✅[^space]. Software Engineering at Google says lines of code "won't do" as a productivity metric, and that results from such imprecise metrics are uninterpretable. It quotes Dijkstra: counting lines as productivity encourages insipid code, and lines should be booked as "spent", not "produced" ✅[^sweg-7].
- **The harm.** Beyond the dissatisfaction above, counts of pull requests, commits or code reviews are prone to errors because of gaps in data and measurement errors, and miss the benefits of collaboration seen in peer programming or brainstorming ✅[^space]. For tickets and story points: if a team is rated only on story points, its members focus on optimizing their own points, to the detriment of potentially invisible work that matters to other developers' progress and to the company ✅[^space].
- **Do instead.** Capture several metrics across at least three SPACE dimensions, at least one of them a perceptual measure such as survey data ✅[^space].

### 6.2 Misconception: "measure each engineer's productivity and use it in performance reviews"

- **The belief, refuted, and its harm.** Software Engineering at Google says using productivity metrics to evaluate individual engineers is counterproductive: if the metrics are used for performance reviews, engineers will be quick to game them, and the metrics stop being useful for improving productivity across the organization ✅[^sweg-7]. SPACE also rejects "productivity is only about individual performance"; a developer who optimizes only their own productivity may hurt the team's ✅[^space].
- **Do instead.** Stop measuring individuals and measure the aggregate effect, which the same Software Engineering at Google passage gives as the only way to make these measurements work ✅[^sweg-7].
- **The losing side, and when it holds.** SPACE (Rank 6 copy here) agrees that teams should report only anonymized, aggregate results at team or group level, but adds that individual-level analysis may help developers who opt in to it for their own insight ✅[^space]. That holds for a developer's own use, not for evaluation; Software Engineering at Google (Rank 3) governs the evaluation case.

### 6.3 Misconception: "one metric tells us everything", or "set the metric as the goal"

- **The belief, refuted.** SPACE says it is a myth that one universal metric can score teams and compare them across an organization or industry ✅[^space]. DORA lists "having one metric to rule them all" as a pitfall and says teams should identify multiple metrics, some in healthy tension.
- **The harm.** Setting the metrics as a goal (DORA's example: "Every application must deploy multiple times per day by year's end") ignores Goodhart's law and makes teams likelier to game the metrics ✅[^dora-metrics]. Software Engineering at Google illustrates it: review velocity could be made very fast by removing code reviews entirely.
- **Do instead.** Cover all five productivity components Google abbreviates as QUANTS (Quality of the code, Attention from engineers, Intellectual complexity, Tempo and velocity, Satisfaction), so improving one, such as velocity, does not drive another, such as code quality, down ✅[^sweg-7]. Apply DORA's metrics per application or service (§3.4).

### 6.4 Misconception: "seniority equals years of experience"

- **The belief, refuted.** SFIA states that it does not align years of work experience to its levels, while noting that building experience to match the higher levels takes time and opportunity ✅[^sfia-self]. Levels are set by responsibility: autonomy, influence and complexity (§3.1). DDaT describes each role level by typical responsibilities and skills (§3.1), with no year count. SWEBOK's "four years of work experience" bounds what counts as generally accepted knowledge (§5.1); it is not a seniority level. The Code of Ethics asks for qualification by a combination of education, training and experience (§5.2).
- **The harm.** The saved sources name no measured harm of promoting by years. What they state is the alternative's basis: a level is shown by the professional skills and generic attributes for that level (§3.1).
- **Do instead.** Assess against responsibilities in current work, not potential or aspirations, as SFIA's self-assessment guidance directs ✅[^sfia-self].

### 6.5 Misconception: "the 10x engineer"

- **The belief.** Some programmers are much better than others (the x10 programmer), and their talent has an outsized influence on an organization's success or failure ✅[^sei].
- **Its origin.** Studies beginning with Sackman et al. in 1968, later summarized by McConnell, Glass and others, estimated top-to-average ratios from 10:1 to 28:1; to the best of the SEI author's knowledge, none of these original studies separated variation between developers from one developer's variation from program to program ✅[^sei].
- **Refuted.** In the SEI study (§4.4), most differences came from a few very low performances, not exceptional high ones, and the studies that show a x10 range conflate differences between programmers with normal day-to-day variation ✅[^sei].
- **The harm.** Ranking programmers on individual productivity is mostly noise, and the author cautions managers against it. Hiring "the best programmers" is less effective than expected: the best are not much more productive than the merely good on routine tasks, and few are available ✅[^sei].
- **Do instead.** Rely on a productive environment and on developing capable programmers: keep tasks small, plan margins for uncertainty, provide a quiet workplace, encourage frequent peer review, automate routine tasks such as regression testing and deployment, and train ✅[^sei].

### 6.6 Misconception: "code review just slows delivery"

- **The belief, and what is true in it.** Software Engineering at Google concedes that mandatory review slows the introduction of new code and can affect time-to-production, and that engineers commonly complain about it.
- **Refuted.** Most of the friction and delay comes from an organization's chosen implementation of code review, not from code review itself ✅[^sweg-9]. SPACE adds that code review can cause challenges if it interrupts workflow or if its delays constrain the system; it suggests batching reviews so they do not interrupt coding time, and says measuring the effects of review timing is important ✅[^space].
- **The harm.** Dropping review gives up the cheapest point to catch defects: before commit rather than in production (§3.2).
- **Do instead.** Keep changes small and initial feedback within about a day (R5 in §5.5).

### 6.7 Misconception: "a reviewer should hold a change until it is perfect"

- **Refuted.** "There is no such thing as 'perfect' code—there is only better code".
- **The harm.** A CL that improves the system shouldn't be delayed for days or weeks because it isn't "perfect"; a reviewer who makes it very hard for any change to go in discourages developers from making improvements ✅[^gcr].
- **Do instead.** Approve once the CL definitely improves code health, and mark polish as "Nit:" (R1 and R2 in §5.5).

### 6.8 Misconception: "more reviewers make a safer review"

- **Refuted.** Seeking extra reviewers or unanimous consent leads to diminishing returns: the first LGTM ("looks good to me") matters most, and the cost of additional reviewers quickly outweighs their value.
- **The harm and what to do.** Review does not need to be perfect to work: it is one layer of a defense-in-depth, not a panacea ✅[^sweg-9]. Use one primary reviewer, and have extra reviewers only when each looks at a different aspect.

### 6.9 Long-lived branches

Not enforcing a daily merge into trunk leads to long-lived branches that are much harder to integrate and to long feedback loops ✅[^dora-ci]. Separate development branches per team or feature have built-in scaling problems: overhead grows as the organization and number of branches grow ✅[^sweg-1].

### 6.10 ⚖️ open conflict: is writing code the developer's primary job?

- DDaT (Rank 1): in the software developer role "you will: be responsible for writing clean, secure code following a test-driven approach" ✅[^ddat].
- BLS (Rank 1): "Although writing code is not their primary responsibility, developers must have a strong background in computer programming"; developers design the program and work with programmers who write code, though some developers write code themselves ✅[^bls].
- No Rank 1 source settles it. Each describes its own classification (a UK government role profile, a US occupational category), so a reader should name the framework when stating what a "developer" does.

### 6.11 Two definitions of software engineering are senses, not a conflict

The vocabulary in §2.1 lists both definitions under one entry, as senses (1) and (2). Sense (1) lists activities (design, implementation, testing, documentation); sense (2), the SWEBOK and ISO/IEC/IEEE 12207 sense, describes the approach (systematic, disciplined, quantifiable) across development, operation and maintenance. Neither replaces the other.

## References
- [Software Engineering Body of Knowledge (SWEBOK)](https://www.computer.org/education/bodies-of-knowledge/software-engineering) — IEEE Computer Society, living (Guide V4.0 2024, v4.0a 2025). Rank 1. Backs: §2.1 the Guide, its edition and purposes; §5.1 the 18 KAs and "generally accepted". [^swebok]
- [SEVOCAB search results for "software" (ISO/IEC/IEEE 24765 vocabulary)](https://pascal.computer.org/sev_display/search.action?term=software) — IEEE Computer Society and ISO/IEC JTC 1/SC 7, living. Rank 1. Backs: §2.1 the two definitions of software engineering; §2.2 software developer and developer. [^sevocab]
- [Software developer - Government Digital and Data Profession Capability Framework](https://ddat-capability-framework.service.gov.uk/role/software-developer) — UK Government, 2020, last updated 2025. Rank 1. Backs: §2.2 the role; §3.1 how levels are described; §4.1; §5.3 role and skill levels; §6.10. [^ddat]
- [Code of Ethics for Software Engineers](https://www.computer.org/education/code-of-ethics) — IEEE Computer Society and ACM (IEEE-CS/ACM joint task force SEEPP), 1999. Rank 1. Backs: §2.2 who is a software engineer; §2.3; §5.2 the eight principles and clauses. [^ethics]
- [Levels of responsibility (SFIA 9)](https://sfia-online.org/en/sfia-9/responsibilities) — SFIA Foundation, living. Rank 1. Backs: §5.4 the seven levels and their essence statements. [^sfia-levels]
- [How SFIA works - Levels of responsibility and skills](https://sfia-online.org/en/about-sfia/how-sfia-works) — SFIA Foundation, living. Rank 1. Backs: §2.3 seven levels; §3.1 generic attributes. [^sfia-how]
- [Self-assessment guidelines](https://sfia-online.org/en/tools-and-resources/using-sfia/sfia-assessment/self-assessment-guidelines) — SFIA Foundation, living. Rank 1. Backs: Summary and §6.4 years of experience versus levels. [^sfia-self]
- [Software Developers, Quality Assurance Analysts, and Testers (Occupational Outlook Handbook)](https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm) — U.S. Bureau of Labor Statistics, living. Rank 1. Backs: §2.2 software engineers as a type of software developer, SOC 15-1252; §6.10. [^bls]
- [The Standard of Code Review](https://google.github.io/eng-practices/review/reviewer/standard.html) — Google (eng-practices), living. Rank 1. Backs: §2.3; §3.2; §5.5 R1–R4; §6.7. [^gcr]
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics/) — DORA (Google Cloud), Nathen Harvey, 2026. Rank 1. Backs: §2.3; §3.4; §5.6; §6.3. [^dora-metrics]
- [Capabilities: Continuous integration](https://dora.dev/capabilities/continuous-integration/) — DORA (Google Cloud), living. Rank 1. Backs: §2.3; §3.3; §5.7; §6.9. [^dora-ci]
- [Software Engineering at Google, chapter 1: What Is Software Engineering?](https://abseil.io/resources/swe-book/html/ch01.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: Summary; §1; §2.2; §3.2 shift left; §6.9. [^sweg-1]
- [Software Engineering at Google, chapter 7: Measuring Engineering Productivity](https://abseil.io/resources/swe-book/html/ch07.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: §6.1–6.3. [^sweg-7]
- [Software Engineering at Google, chapter 9: Code Review](https://abseil.io/resources/swe-book/html/ch09.html) — Titus Winters, Tom Manshreck, Hyrum Wright (curators), 2020. Rank 3. Backs: §5.5 R5; §6.6; §6.8. [^sweg-9]
- [Programmer Moneyball: Challenging the Myth of Individual Programmer Productivity](https://www.sei.cmu.edu/blog/programmer-moneyball-challenging-the-myth-of-individual-programmer-productivity) — Bill Nichols, Software Engineering Institute (Carnegie Mellon University), 2020. Rank 4. Backs: §4.4; §6.5. [^sei]
- [The SPACE of Developer Productivity (reader copy)](https://readwise.io/reader/shared/01gnypc0grc53sq537afc7nawa) — Nicole Forsgren, Margaret-Anne Storey, Chandra Maddila, Thomas Zimmermann, Brian Houck, Jenna Butler; ACM Queue vol. 19 issue 1, 2021, read through a third-party reader copy. Rank 6. Backs: §6.1–6.3, §6.6. [^space]

## Related
- [Software engineer subtopic](index.md) and [Software delivery roles](../index.md)
- [Testing](../../testing/index.md) and [Characterization tests](../../testing/characterization-tests.md): test techniques this doc does not repeat
- [Software design](../../software-design/index.md): design principles, OOP, DDD and architecture styles
- [Performance code review](../../performance/code-review/index.md): performance problem classes to look for in a review
- [Merging stacked pull requests](../../git/merge-stacked-pull-requests.md)
- [Architect](../architect/index.md) and [QA and QC](../quality-assurance-and-control/index.md): neighbouring roles

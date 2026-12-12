---
schema: deep-dive/v1
topic: software-roles/designer
status: verified
applies-to: ["ISO 9241-210:2019 (free abstract page only)", "WCAG 2.2 (W3C Recommendation, 12 December 2024)", "UK Government Digital and Data Profession Capability Framework (role pages as of December 2026)", "GOV.UK Service Manual (pages as of December 2026)"]
last-updated: 2026-12-08
last-verified: 2026-12-09
synthesized-into:
  - { path: software-roles/designer/role-and-accountabilities.md, on: 2026-12-09 }
  - { path: software-roles/designer/skills-by-level.md, on: 2026-12-09 }
  - { path: software-roles/designer/practices-and-artifacts.md, on: 2026-12-09 }
  - { path: software-roles/designer/run-a-usability-test.md, on: 2026-12-09 }
tags: [designer, product-designer, ux, ui, interaction-design, service-design, user-research, usability-testing, accessibility, wcag, double-diamond, heuristics, design-systems, roles]
ranked-sources: true
---

# The product designer in software: human-centred design, accessibility, skills and practices

## Summary

**TL;DR:** A product designer in software, covering user experience (UX) and user interface (UI) design, owns understanding users' problems and shaping how a product or service works for them, not only how it looks. Public sources define the process (the Design Council's Double Diamond, ISO 9241-210), the roles and their levels (the UK Government Digital and Data Profession Capability Framework, often called DDaT, for Digital, Data and Technology), the accessibility bar (W3C's Web Content Accessibility Guidelines, WCAG 2.2, levels A, AA and AAA) and practices with reported outcomes: prototypes, moderated usability tests in small rounds, Nielsen's 10 heuristics and design systems. Three common beliefs are wrong and costly: that design is visuals, that designers hand off mockups and leave, and that accessibility can be added at the end.

**Use this when:** defining what a designer on a software team is accountable for, describing designer skills by level, planning user research, prototyping or a usability test, setting an accessibility target, or correcting one of the misconceptions in §6.

**Depth:** the Double Diamond and its principles; definitions of usability and accessibility; the interaction designer, service designer and user researcher roles with their six levels, Civil Service grades and skill levels; the WCAG 2.2 structure, conformance requirements and what 2.2 changed; the UK government accessibility duty (UK public services only); prototyping and moderated usability testing step by step; the Nielsen–Landauer five-user model; the 10 heuristics; design systems; designer–developer collaboration; misconceptions and pitfalls. **Not read:** the body of ISO 9241-210:2019 is sold, so its principles, activities and clause text are not in this doc; only its free abstract page was read. Graphic and brand design are out of scope.

## 1. Mental model

### The problem

A team can build a product that works technically and still fails its users, because nobody established what users need. A product triad (designer, product manager and engineering lead) whose designer does not use user-centred insights to drive stakeholder alignment ends up acting on stakeholder assumptions and building the wrong thing ✅[^triad].

### The thesis

Design in software is the work of understanding the problem with the people who have it, then shaping a solution that is usable, useful and accessible, and checking it with real users. To be desirable a product must be both usable and useful, and products that rely entirely on visual appeal to attract and retain users rarely succeed ✅[^triad]. ISO 9241-210:2019 sets requirements and recommendations for human-centred design across a system's life cycle (§5.3).

### Analogy

Think of the designer of a hospital's patient journey, not the person who picks the paint. They find out why patients get lost, decide where signs, doors and desks go, walk real patients through a mock-up before the building opens, and stay on site while it is built because builders keep finding cases the plan missed. The paint matters, but it comes last and serves the journey.

### Scope

This doc covers interaction (UX and UI) design, the user research that gives design its evidence, accessibility, and service design. The UK government framework lists graphic designer as its own role among the user-centred design roles, next to accessibility specialist, content designer, content strategist, interaction designer, service designer, technical writer and user researcher ✅[^ddat-id]; graphic and brand design are left out here.

## 2. Concept architecture

### 2.1 Core terms

- **Usability.** ISO 9241-11, as quoted by the W3C Web Accessibility Initiative (WAI), defines it as the "extent to which a product can be used by specified users to achieve specified goals effectively, efficiently and with satisfaction in a specified context of use" ✅[^wai]. Example: "specified users" can be first-time applicants on a phone; a form can be usable for staff at a desk and unusable for them.
- **Accessibility.** WAI says web accessibility means people with disabilities can equally perceive, understand, navigate and interact with websites and tools, and contribute equally without barriers; the ISO usability definition could address accessibility when "specified users" includes people with a range of disabilities and the "specified context of use" includes assistive technologies; and WAI calls accessibility standards plus usability processes with real people "usable accessibility" or accessible UX ✅[^wai].
- **Human-centred design.** The subject of ISO 9241-210 (§5.3). The standard's own definition was not read (paywalled).

### 2.2 The roles

| Role | What it does | Source |
|---|---|---|
| Interaction designer | Works out the best way to let users interact with services, both the overall flow and individual design elements | ✅[^ddat-id] |
| Service designer | Designs the end-to-end journey of a service, so a user completes their goal and government delivers a policy intent; the work may involve transactions, products and content across digital and offline channels | ✅[^ddat-sd] |
| User researcher | Plans, designs and carries out research with users; the research informs policy, proposition, service, content and interaction design | ✅[^ddat-ur] |
| Product designer (industry title) | In a product triad, most likely a product designer with a holistic skillset spanning user research and high-fidelity UI design, who may rely on specialist researchers, content designers and design ops | ✅[^triad] |

England's occupational map groups the field as "Digital user experience (UX) professional", defined as investigating, analysing and designing the experience people have with digital products and services, under the 2020 Standard Occupational Classification (SOC) sub-group 2141/02 "UI and UX designers and researchers", with typical titles including experience designer, interaction designer, UI designer, user researcher and UX designer/engineer ✅[^occ]. "Product designer" is not among those titles; among this doc's sources it appears only in the industry article on the product triad.

### 2.3 What the designer is accountable for

- In the product triad of designer, product manager and software development lead, the designer keeps the product aligned with user needs, defines the desired experience and makes sure what the team delivers conforms to it; they need not build any part of the product themselves but work closely with every role that does; and they articulate the user problem for the triad and become the authority on user needs, so the team prioritizes work that creates user value ✅[^triad].
- The occupational standard makes the role responsible for leading user-centred design across the full lifecycle of digital product or service design and delivery, from research and development through continuous improvement to retirement ✅[^occ].

### 2.4 Frames the work sits in

- **The Double Diamond.** The Design Council calls it a visual representation of the design and innovation process, a simple way to describe the steps taken in any design and innovation project, irrespective of methods and tools ✅[^dd]. Analogy: two funnels laid end to end, each first widening (collect possibilities) then narrowing (pick one). It sits at the heart of the Design Council's Framework for Innovation, which also includes key principles, design methods and the working culture needed ✅[^ffi].
- **WCAG layers.** WCAG gives layered guidance: principles, guidelines, testable success criteria, and sufficient and advisory techniques ✅[^wcag]. Analogy: a building code with tiers; the principles are the aims, the success criteria are the inspector's checklist.

## 3. How it works

### 3.1 The Double Diamond, step by step

Each diamond is a stretch of exploring an issue more widely or deeply (divergent thinking) followed by focused action (convergent thinking) ✅[^ffi]. The four phases, as the Design Council describes them ✅[^dd]:

1. **Discover.** Understand, rather than assume, what the problem is, by speaking to and spending time with the people affected.
2. **Define.** Use the discovery insight to define the challenge in a different way.
3. **Develop.** Give different answers to the clearly defined problem, seeking inspiration elsewhere and co-designing with a range of people.
4. **Deliver.** Test different solutions at small scale, reject those that will not work and improve the ones that will.

The Design Council says this is not a linear process: teams learn things that send them back to the beginning, making and testing early ideas can be part of discovery, and no idea is ever "finished" ✅[^ffi]. Its four principles are: put people first; communicate visually and inclusively; collaborate and co-create; iterate, iterate, iterate ✅[^ffi].

### 3.2 Prototype, test, change, test again

- In the GOV.UK Service Manual, teams must make prototypes to explore, share and test designs before committing to build anything, can discard the ones that do not test well, and must use prototypes in the alpha phase; the manual says to continue using them in beta and live to explore new features or improvements ✅[^sm-proto].
- Fidelity: prototypes range from a pen-and-paper sketch to a fully interactive code prototype; sketches suit discussing basic ideas with colleagues, and code prototypes are better for user research because they are more realistic ✅[^sm-proto].
- Moderated usability testing means watching participants try to complete specific tasks with the service while they think aloud; it is most useful in the alpha, beta and live phases to test prototypes or the built service, and can be used in discovery to learn about problems with an existing service ✅[^sm-ut].
- Jakob Nielsen's rule is that the best results come from testing no more than 5 users and running as many small tests as you can afford ✅[^five]. A second test shows whether the fixes worked, catches new problems the redesign introduced, and can probe deeper issues such as information architecture and task flow that surface problems hid in the first study ✅[^five].

### 3.3 Running one moderated usability test (GOV.UK Service Manual)

Preparation ✅[^sm-ut]:

1. Agree the research questions, types of users and focus areas with the team; recruit participants who are actual or likely users; invite observers and arrange a note-taker for each session.
2. Design tasks that set a clear goal, are relevant and believable, are challenging enough to uncover usability issues, and do not give away the answer.
3. Write a discussion guide with the introduction script, the task descriptions and a planning checklist; use it to try the tasks with a colleague and to give tasks consistently.

The session ✅[^sm-ut]:

4. Give the participant time to relax, run the introduction script, and reassure them that the service is being tested, not them.
5. Give clear, neutral instructions, ask the participant to say their thoughts, and mostly stay quiet, watching and listening. Occasionally you may interrupt, for example to ask about something interesting, to help a completely stuck participant get back on track, or to ask open-ended questions about their opinions.

Test conditions ✅[^sm-ut]:

6. With their own data, participants are likely to be more engaged and you will probably learn more, but real data is only possible when the service can process it and it can be kept secure; with dummy data participants are likely to be less engaged and will probably uncover fewer contextual issues.
7. Participants who use assistive technology are usually best tested on their own devices, and it helps to understand screen readers or magnifiers beforehand, to tell a service problem from a technology problem.

### 3.4 Accessibility through the lifecycle

- The GOV.UK Service Manual says accessibility is not one person's responsibility: everyone on the team is responsible, including developers, content designers and interaction designers ✅[^gds-a11y].
- If accessibility best practices are incorporated right from the beginning, in the design stages, many issues can be resolved before they become a problem: heading structures, colour contrast and text alternatives for images can all be built into the designs, which reduces the accessibility issues at go-live ✅[^a11y-blog].

### 3.5 Designers and developers

- In the product triad, the lead software engineer takes part in the design process so the vision is clear and achievable, and the designer takes part in defining the backend so it serves the frontend; the design must also evolve alongside development, because engineers find edge cases and exception states the designer did not anticipate, and only close collaboration lets the designer fix these gaps in time ✅[^triad].
- A designer can work with a developer to make prototype code that tested well clearer, or build prototypes together with the team's developers; prototype code need not be secure or perform well with large volumes of traffic, and must not just be copied into production ✅[^sm-proto].

## 4. Worked examples

### 4.1 Spending a budget of 15 test participants

Nielsen and Landauer's model counts the problems found with n users from L, the share of problems one user reveals; L averaged 31% across the projects they studied, at that rate at least 15 users are needed to find all the problems, and Nielsen advises spending a 15-user budget on 3 studies of 5 users ✅[^five]. What each round finds, per the article ✅[^five]:

| Round | Participants | Problems found (share of the original set) |
|---|---|---|
| 1 | 5 | 85% |
| 2, after a redesign | 5 | Most of the remaining 15%, plus whether the fixes worked |
| 3 | 5 | The last 2% |

### 4.2 One day of testing

Sessions usually take 30 to 60 minutes; plan no more than 6 one-hour sessions a day, with at least 15 minutes between sessions plus time for lunch; and personalise tasks where you can, as in the guide's example "you told me your daughter is ready for nursery, can you choose a nursery that would be right for her?" ✅[^sm-ut]. A schedule that fits those limits: 09:00, 10:15 and 11:30, lunch 12:45 to 13:30, then 13:45, 15:00 and 16:15, each one hour, so every session has a 15-minute gap before the next, lunch included.

### 4.3 Two kinds of user

A site used by both children and parents has two groups whose behaviour differs enough that both must be tested; Nielsen recommends 3–4 users from each group for two groups, and 3 from each for three or more groups ✅[^five]. Children and parents: 6 to 8 participants per round instead of 5.

### 4.4 Can a three-page checkout claim WCAG 2.2 AA?

A checkout of basket, address and payment pages is a process, so every page must conform at AA for any of them to conform (§5.1, complete processes). If the address page's narrow-screen layout fails 2.5.8 Target Size (Minimum), an AA criterion, that page does not conform unless a conforming alternate version is provided, because each responsive variation is part of the full page (§5.1, full pages), and so none of the three pages can claim AA.

## 5. Reference & invariants

### 5.1 WCAG 2.2

- The saved version is the W3C Recommendation of 12 December 2024 ✅[^wcag]. WCAG is also the international standard ISO/IEC 40500 ✅[^wai].
- The four principles, as WCAG states them ✅[^wcag]:

| Principle | What it requires |
|---|---|
| 1. Perceivable | Information and UI components must be presentable to users in ways they can perceive |
| 2. Operable | UI components and navigation must be operable |
| 3. Understandable | Information and the operation of the UI must be understandable |
| 4. Robust | Content must be robust enough to be interpreted by a wide variety of user agents, including assistive technologies |

- **Structure and levels.** Under the principles sit 13 guidelines, which are goals and are not testable; each guideline has testable success criteria; three conformance levels are defined, A (lowest), AA and AAA (highest); Level A conformance means the page satisfies all Level A criteria, AA all Level A and AA criteria, AAA all Level A, AA and AAA criteria, or a conforming alternate version is provided at that level ✅[^wcag].
- **Full pages and complete processes.** Conformance is for full web pages only and cannot be achieved if part of a page is excluded; each variation a responsive page presents for different screen sizes must conform, or have a conforming alternate version; and when a page is one of a series presenting a process, conformance at a level is not possible if any page in the process does not conform at that level ✅[^wcag].
- **Accessibility support and non-interference.** Only accessibility-supported ways of using technologies are relied upon to satisfy the criteria; and 1.4.2 Audio Control, 2.1.2 No Keyboard Trap, 2.3.1 Three Flashes or Below Threshold and 2.2.2 Pause, Stop, Hide apply to all content on the page, including content not relied on for conformance ✅[^wcag].
- **Claims and policy.** Conformance claims are not required; a claim, if made, must include the date, the guidelines' title, version and URI, the level satisfied, a description of the pages it covers, and a list of the web content technologies relied upon. WCAG does not recommend requiring Level AAA as a general policy for entire sites, because some content cannot satisfy all AAA criteria ✅[^wcag].
- **What 2.2 removed.** WCAG 2.2 is backwards compatible with 2.1, adds requirements, and removes one success criterion, 4.1.1 Parsing, because assistive technology no longer needs to parse HTML directly; authors required by policy to conform with 2.0 or 2.1 may need to continue to test and report 4.1.1 ✅[^wcag].
- **What 2.2 added.** The new criteria are 2.4.11 Focus Not Obscured (Minimum) (AA), 2.4.12 Focus Not Obscured (Enhanced) (AAA), 2.4.13 Focus Appearance (AAA), 2.5.7 Dragging Movements (AA), 2.5.8 Target Size (Minimum) (AA), 3.2.6 Consistent Help (A), 3.3.7 Redundant Entry (A), 3.3.8 Accessible Authentication (Minimum) (AA) and 3.3.9 Accessible Authentication (Enhanced) (AAA); the Working Group recommends adopting 2.2 as the conformance target even if formal obligations mention earlier versions ✅[^wcag].

### 5.2 The UK government accessibility duty (UK government digital services only)

- The GOV.UK Service Manual says a service must be accessible to everyone who needs it, and that you may be breaking the law if you do not make it accessible ✅[^gds-a11y].
- To meet government accessibility requirements, digital services must meet WCAG 2.2 level AA as a minimum, work on the most commonly used assistive technologies, include disabled people in user research, and have an accessibility statement, published when the service moves into public beta; a service that meets these requirements also meets The Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018 ✅[^gds-a11y].
- Before moving into public beta, a service must get an accessibility audit that evidences it works with assistive technologies and meets WCAG 2.2 AA; the accessibility statement must explain how accessible the service is, its accessibility issues and how they will be fixed, and should be reviewed at least once a year and updated after changes that affect accessibility ✅[^gds-a11y].

Other jurisdictions' laws are out of scope: no source here states them.

### 5.3 ISO 9241-210:2019, from its free page

- Edition 2, published 2019, reviewed and confirmed in 2025, so this version remains current; it is sold (CHF 179 on the page read) ✅[^iso], and its body was not read.
- It gives requirements and recommendations for human-centred design principles and activities throughout the life cycle of computer-based interactive systems, and is intended for those managing design processes; the systems it covers include web sites and applications, called products, systems or services; it gives an overview of human-centred design activities, not detailed coverage of methods and techniques; detailed usability and accessibility issues are dealt with in other parts of ISO 9241 and in ISO 6385; and Annex B is a checklist to support claims of conformance with it ✅[^iso].

### 5.4 Role levels and skills (UK Government Digital and Data Profession Capability Framework)

Civil Service grades below: AO Administrative Officer, EO Executive Officer, HEO Higher Executive Officer, SEO Senior Executive Officer, G7 Grade 7, G6 Grade 6. The six interaction designer levels, with the grades each is most often performed at; skills are rated on four ascending levels, Awareness, Working, Practitioner and Expert ✅[^ddat-id]:

| Interaction designer level | Expectation | Most often at grade |
|---|---|---|
| 1. Associate | Trainee in an entry-level position, working under supervision | EO |
| 2. Junior | Explains design decisions, works collaboratively, works independently after direction from more senior designers | EO, HEO |
| 3. Interaction designer | Confident, competent designer who develops designs from evidence of user needs and organisational outcomes | SEO, G7 |
| 4. Senior | Works with minimal support, influences and mentors others, may have responsibility across complex services | SEO, G7 |
| 5. Lead | Sets direction and assures the quality of design delivery across teams; leads multiple or highly complex services | G7, G6 |
| 6. Head | Defines and assures best practice; influences design and organisational strategy and priorities | G6 |

- The interaction designer's seven skills, all shared with the content designer role, are design communication, designing for everyone, designing strategically, designing together, evidence-based design, iterative design and leading design ✅[^ddat-id].
- "Designing for everyone" rises from Awareness at associate level (explain why services should be inclusive, accessible and sustainable) through Working at junior level (meet standards such as accessibility regulations, with support) to Expert at head level (improve inclusive and accessible design practice across teams against measurable criteria); at lead level, "Designing strategically" is at Practitioner ✅[^ddat-id].
- Service designer: six levels from associate to head of service design; associate most often at AO or EO, level 3 at HEO or SEO, lead at G7 or G6, head at G6; the level-3 and lead descriptions match the interaction designer's ✅[^ddat-sd].
- User researcher: six levels from associate to head of user research. Level 3 is usually embedded in a multidisciplinary team, plans and carries out research, works independently, most often at HEO or SEO, with the "Inclusive research" skill at Working; senior plans and leads research in larger teams and supervises other researchers (SEO, G7); lead aligns research across several teams; head leads researchers in an organisation (G7, G6) ✅[^ddat-ur].

### 5.5 Nielsen's 10 usability heuristics

The article is dated 24 April 1994 and was last reviewed on 30 January 2024; Nielsen developed the heuristics with Rolf Molich in 1990 and refined them in 1994 from a factor analysis of 249 usability problems; a 2020 update refined the wording, and the heuristics themselves have not changed since 1994 ✅[^heur]. The ten, which the page calls broad rules of thumb rather than specific usability guidelines, with each one's meaning ✅[^heur]:

| # | Heuristic | Meaning |
|---|---|---|
| 1 | Visibility of system status | Keep users informed through appropriate feedback within a reasonable time |
| 2 | Match between the system and the real world | Use the users' words and concepts, not internal jargon; follow real-world conventions |
| 3 | User control and freedom | Give a clearly marked "emergency exit" from actions taken by mistake |
| 4 | Consistency and standards | Users should not wonder whether different words or actions mean the same thing; follow platform and industry conventions |
| 5 | Error prevention | Eliminate error-prone conditions, or check for them and ask for confirmation before the user commits |
| 6 | Recognition rather than recall | Minimize memory load by making elements, actions and options visible |
| 7 | Flexibility and efficiency of use | Shortcuts hidden from novices may speed up experts; let users tailor frequent actions |
| 8 | Aesthetic and minimalist design | Leave out irrelevant or rarely needed information; every extra unit competes with the relevant ones |
| 9 | Help users recognize, diagnose, and recover from errors | Error messages in plain language, no error codes, stating the problem and suggesting a solution |
| 10 | Help and documentation | Best if no explanation is needed; documentation, if needed, is easy to search, task-focused and concise |

### 5.6 Prototype rules (GOV.UK Service Manual)

- A published prototype must be password protected so members of the public do not mistake it for a real service, and the GOV.UK Prototype Kit must not be used to make live services ✅[^sm-proto].

### 5.7 Design systems

- A design system is a living collection of assets and standards to manage design at scale through reusable components and patterns, more than a component library; most are distributed through design assets, a versioned code library and a documentation site; a component library entry holds the component's name, description, attributes, states, accessibility guidance (keyboard behaviour, focus states, screen-reader labels) and code snippets ✅[^ds].
- At minimum the design-system team should include an interaction designer, a visual designer and a developer, ideally with part-time researchers, architects, content writers and accessibility specialists; adoption is generally measured as usage, adherence and trust; and the reported benefits are faster work through reuse, more designer time for harder problems, a shared language that cuts miscommunication, visual consistency, onboarding, and a stable reference for AI tools ✅[^ds].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "design equals visuals"

- **The belief:** design is how the screens look.
- **Why it is wrong:** a desirable product must be usable and useful, solving a relevant and important problem, and products that rely entirely on visual appeal rarely succeed ✅[^triad]. The public frameworks define the designer's work by flow, journeys and research (§2.2).
- **The harm:** Nielsen writes that billions of dollars were wasted on flashy designs that were difficult to use ✅[^listen]; a team without user-centred insight builds the wrong thing (§1).
- **Do instead:** make the designer the one who articulates the user problem and holds authority on user needs (§2.3), and judge designs by watching what users do (§6.4).

### 6.2 Misconception: "designers hand off finished mockups and are done"

- **The belief:** design ends when high-fidelity screens go to engineering.
- **Why it is wrong, and the harm:** mismatches between the designer's vision and engineering's understanding cause unnecessary rework and delays, and they frequently arise when teams hand completed high-fidelity designs to engineers ✅[^triad].
- **Do instead:** involve the lead engineer in design and the designer in backend definition, and keep the designer in the work as engineers find edge cases (§3.5).

### 6.3 Misconception: "accessibility can be added at the end"

- **The belief:** build first, make it accessible before launch.
- **Why it is wrong, and the harm:** accessibility specialists call "accessibility is expensive and time consuming" a misconception that holds only if accessibility is thought about after the product is developed; when accessibility testing is done too late or not at all and complaints arrive, fixing things can mean significant rework that finding issues earlier would have avoided ✅[^a11y-blog]. A survey of 110 mobile app developers in 43 countries found they typically perform compliance testing late in development, and calls the result accessibility debt, which can lead to rework, higher costs to fix problems and a poor user experience, and directly affects individuals ✅[^arxiv].
- **Do instead:** treat accessibility as a standard embedded from the beginning, not hurriedly added or shoehorned in before a service assessment ✅[^a11y-blog]; in Scrum, developers should focus on it from the start of the sprint rather than leave it to quality assurance at the sprint's end ✅[^arxiv]; design headings, contrast and text alternatives in from the start (§3.4).

### 6.4 Misconception: "users can tell you what they want"

- **The belief:** show users alternative designs and ask which they prefer.
- **Why it is wrong:** users who have not tried the designs judge surface features, and that input often contrasts strongly with feedback from real use; in 113 pairwise comparisons, users' measured performance and stated preference correlated at only 0.44 ✅[^listen].
- **The harm:** businesses that banked on people's attitudes toward hypothetical products have failed ✅[^listen].
- **Do instead:** watch what people actually do, do not believe what they say they do or predict they will do, and collect preference data only after people have used a design ✅[^listen].

### 6.5 Misconception: "design, engineering and product each own one corner"

- **The belief:** designers own desirability, developers feasibility, product viability.
- **Why it is wrong, the harm, and what to do:** the product triad exists to dissolve siloed ownership and the team owns decisions jointly; to maximize the product's value, designers should embrace collaboration rather than set hard role-based boundaries of ownership ✅[^triad].

### 6.6 Misconceptions about who accessibility serves

- **"None of our users are disabled."** Wrong: the GOV.UK Service Manual (Rank 1) says that in the UK 1 in 5 people have a long-term impairment affecting their ability to do everyday activities ✅[^gds-a11y]. Government accessibility specialists (Rank 4) give a higher figure, nearly 1 in 4 people in the UK with a disability, add that not all disabilities are visible or disclosed, and say that leaving accessibility out of discovery, design and development, even for internal systems, denies people with access needs from being recruited ✅[^a11y-blog]. The two figures are worded differently (a long-term impairment affecting everyday activities, against having a disability); where they differ, the Rank 1 figure governs. Do instead: include disabled people in user research (§5.2).
- **"An accessible website can't look pretty."** Wrong: a specialist answers that a site that is well laid out and works properly is more attractive than autoplaying videos and unreadable text ✅[^a11y-blog]. The source names no harm beyond that comparison: the "pretty" choices it rejects, autoplaying video and unreadable text, are themselves barriers. Do instead: put layout and legibility first.

### 6.7 Pitfalls in accessibility checking

- **Trusting automated checkers.** Tools such as Axe and Wave detect only 30–40% of issues; an automated scan can flag whether an element has an accessible name, but only a manual check, with browser developer tools or a screen reader, shows whether the name is suitable ✅[^a11y-blog].
- **Treating WCAG as a checklist.** When designers, developers and project managers approach accessibility as a checklist, the human interaction aspect is often lost and accessibility is not achieved ✅[^wai].
- **Reading AAA as "accessible to everyone".** Even content that conforms at AAA will not be accessible to people with all types, degrees or combinations of disability, particularly in cognitive, language and learning areas ✅[^wcag].

### 6.8 When five users are not enough

The five-user formula holds only for comparable users who use the site in fairly similar ways, so several highly distinct user groups need more users (§4.3); testing a single user at a time risks being misled by one person's unrepresentative behaviour; and Nielsen's follow-up articles say quantitative studies need 20 users and card sorting 15 ✅[^five].

### 6.9 Design-system trade-offs

Building and maintaining component libraries takes significant time and resources; when the design library and coded components drift apart, designers specify things developers cannot build; for a quick proof of concept or a prototype likely to change, a full design system probably will not pay off, since it suits years of replicable design work; and the more an open-source system is modified, the more its cost savings shrink ✅[^ds].

### 6.10 Double Diamond: dates and linearity

The Design Council's two pages read as if they disagree, but do not. The history page says that in 2003 the Design Council had no standard way of describing the design process, and that looping back, early prototyping and never-finished ideas were incorporated into an expanded Double Diamond with the Framework for Innovation ✅[^dd]. The framework page says the Double Diamond was launched in 2004 ✅[^ffi], and describes the process as not linear (§3.1). Both describe the current framework: work that started in 2003, launched in 2004, then expanded into the Framework for Innovation.

## References

- [The Double Diamond](https://www.designcouncil.org.uk/our-resources/the-double-diamond/) — Design Council, living. Rank 1. Backs: §2.4, §3.1, §6.10 (definition, phases, history). [^dd]
- [Framework for Innovation](https://www.designcouncil.org.uk/our-resources/framework-for-innovation/) — Design Council, living. Rank 1. Backs: §2.4, §3.1, §6.10 (divergent and convergent thinking, principles, non-linearity, 2004 launch). [^ffi]
- [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/) — W3C, 2024. Rank 1. Backs: §2.4, §5.1, §6.7. [^wcag]
- [ISO 9241-210:2019 Human-centred design for interactive systems (abstract page)](https://committee.iso.org/standard/77520.html) — ISO, 2019. Rank 1. Backs: §5.3 (abstract, edition, price; body not read). [^iso]
- [Interaction designer](https://ddat-capability-framework.service.gov.uk/role/interaction-designer) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: §1 Scope, §2.2, §5.4. [^ddat-id]
- [Service designer](https://ddat-capability-framework.service.gov.uk/role/service-designer) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: §2.2, §5.4. [^ddat-sd]
- [User researcher](https://ddat-capability-framework.service.gov.uk/role/user-researcher) — UK Government Digital and Data Profession Capability Framework, 2025. Rank 1. Backs: §2.2, §5.4. [^ddat-ur]
- [Digital user experience (UX) professional (OCC0470)](https://occupational-maps.skillsengland.education.gov.uk/maps/occupation/OCC0470) — Skills England occupational maps, living. Rank 1. Backs: §2.2, §2.3. [^occ]
- [Making your service accessible: an introduction](https://www.gov.uk/service-manual/helping-people-to-use-your-service/making-your-service-accessible-an-introduction) — GOV.UK Service Manual, 2025. Rank 1. Backs: §3.4, §5.2, §6.6. [^gds-a11y]
- [Using moderated usability testing](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) — GOV.UK Service Manual, 2017. Rank 1. Backs: §3.2, §3.3, §4.2. [^sm-ut]
- [Making prototypes](https://www.gov.uk/service-manual/design/making-prototypes) — GOV.UK Service Manual, 2016. Rank 1. Backs: §3.2, §3.5, §5.6. [^sm-proto]
- [10 Usability Heuristics for User Interface Design](https://www.nngroup.com/articles/ten-usability-heuristics/) — Jakob Nielsen, Nielsen Norman Group, 1994 (reviewed 2024). Rank 1. Backs: §5.5. [^heur]
- [Why You Only Need to Test with 5 Users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) — Jakob Nielsen, Nielsen Norman Group, 2000. Rank 1. Backs: §3.2, §4.1, §4.3, §6.8. [^five]
- [Practitioner Views on Mobile App Accessibility: Practices and Challenges](https://arxiv.org/html/2601.14131v1) — arXiv preprint, 2026. Rank 2. Backs: §6.3. [^arxiv]
- [Accessibility, Usability, and Inclusion](https://www.w3.org/WAI/fundamentals/accessibility-usability-inclusion/) — W3C Web Accessibility Initiative, 2016. Rank 3. Backs: §2.1, §5.1 (ISO/IEC 40500), §6.7. [^wai]
- [The Product Triad: Design's Role](https://www.nngroup.com/articles/the-product-triad-designs-role/) — Nielsen Norman Group, 2025. Rank 4. Backs: §1, §2.2, §2.3, §3.5, §6.1, §6.2, §6.5. [^triad]
- [First Rule of Usability? Don't Listen to Users](https://www.nngroup.com/articles/first-rule-of-usability-dont-listen-to-users/) — Jakob Nielsen, Nielsen Norman Group, 2001. Rank 4. Backs: §6.1, §6.4. [^listen]
- [Design Systems 101](https://www.nngroup.com/articles/design-systems-101/) — Therese Fessenden, Nielsen Norman Group, 2026. Rank 4. Backs: §5.7, §6.9. [^ds]
- [Unlocking accessibility: key misconceptions, common issues and tools used by accessibility specialists](https://accessibility.blog.gov.uk/2025/02/28/unlocking-accessibility-key-misconceptions-common-issues-and-tools-used-by-accessibility-specialists/) — GOV.UK Accessibility blog, 2025. Rank 4. Backs: §3.4, §6.3, §6.6, §6.7. [^a11y-blog]

## Related

- [Software delivery roles](../index.md): the role family and how roles divide decisions.
- [Product owner](../product-owner/index.md), [Software engineer](../software-engineer/index.md), [Quality assurance and control](../quality-assurance-and-control/index.md): the neighbouring roles.
- [Forms, focus, input events and text selection](../../javascript/browser/forms-focus-and-selection.md): managing focus for accessibility in code.
- [Web components](../../javascript/browser/web-components.md): building a design system's components, and how customized built-ins keep built-in accessibility.

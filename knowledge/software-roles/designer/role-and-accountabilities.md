---
schema: knowledge-doc/v1
type: concept
topic: software-roles/designer
status: verified
applies-to: ["ISO 9241-210:2019 (free abstract page only)", "UK Government Digital and Data Profession Capability Framework (role pages as of December 2026)", "GOV.UK Service Manual (pages as of December 2026)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [designer, product-designer, ux, ui, service-design, human-centred-design, double-diamond, accessibility, product-triad, accountability, software-roles]
derived-from: [software-roles/designer/designer-deep-dive.md]
ranked-sources: true
---

# The product designer: accountabilities, process and interfaces

## Summary
**TL;DR:** A product designer, covering user experience (UX) and user interface (UI) design with accessibility and service design, is accountable for understanding users' problems, defining the experience that solves them and making sure the team delivers it; how screens look is one part of that. The Design Council's Double Diamond (discover, define, develop, deliver, with loops back) describes the process, and ISO 9241-210 frames human-centred design over a system's whole life cycle; this doc read that standard only through its free abstract. The designer works with researchers, developers and the product manager all the way through build, not only up to a handoff, and designs accessibility in from the start.
**Use this when:** deciding what a designer on a software team owns, explaining how design, research, engineering and product divide the work, or correcting the beliefs that design is visuals, that design ends at handoff, or that accessibility can wait.
**Not this doc:** skills and levels → [skills-by-level.md](skills-by-level.md); the rule and modal verb of each practice → [practices-and-artifacts.md](practices-and-artifacts.md); step-by-step testing → [run-a-usability-test.md](run-a-usability-test.md).

## Problem
A team can ship a product that works technically and still fails its users, because nobody established what those users need. In a product triad of designer, product manager and engineering lead, a designer who does not use user-centred insights to drive stakeholder alignment leaves the team acting on stakeholder assumptions and building the wrong thing ✅[^triad]. Three common beliefs make this worse: that design is how the screens look, that the designer's work ends when finished mockups reach engineering, and that accessibility can be added just before launch. Each one has a cost, listed under Edge cases.

## Mental model
**Analogy:** a kitchen designer working for a family, not the person who picks the tile colour. They watch the family cook to learn where people bump into each other, tape the new layout on the floor and have the family walk through a meal before anything is built, and stay on site during the build because the fitters find pipes the drawing missed. The tiles matter, but they serve the cooking.

**Artifact:** the Double Diamond as a team works it. Each diamond first widens, exploring an issue more widely or deeply (divergent thinking), then narrows into focused action (convergent thinking) ✅[^ffi].

```text
      Diamond 1: find the right problem        Diamond 2: find the right solution
         /\                                        /\
        /  \                                      /  \
  ---- < Discover | Define > ------------------- < Develop | Deliver > ---->
        \  /                                      \  /
         \/                                        \/
      widen        narrow                       widen       narrow
   (talk to the  (reframe the                (many answers, (test small,
    people        challenge)                  co-design)     keep what works)
    affected)
         ^                                                       |
         +------------- loop back when you learn more -----------+
```

**Terms used below:**
- **Usability:** the W3C Web Accessibility Initiative (WAI) quotes ISO 9241-11's definition, the "extent to which a product can be used by specified users to achieve specified goals effectively, efficiently and with satisfaction in a specified context of use" ✅[^wai]. Example: a form can be usable for staff at a desk and unusable for first-time applicants on a phone, because the specified users differ.
- **Accessibility:** people with disabilities can equally perceive, understand, navigate and interact with websites and tools, and contribute equally without barriers ✅[^wai]. Example: a screen-reader user can complete the same form, in the same steps, as a sighted user.
- **Human-centred design:** the subject of ISO 9241-210:2019, which gives requirements and recommendations for human-centred design principles and activities throughout the life cycle of computer-based interactive systems ✅[^iso]. The standard's own definition and clauses are sold and were not read.

## How it works

### The process: four phases that loop
1. **Discover.** Understand, rather than assume, what the problem is, by speaking to and spending time with the people affected ✅[^dd].
2. **Define.** Use what discovery found to define the challenge in a different way ✅[^dd].
3. **Develop.** Give different answers to the clearly defined problem, looking for inspiration elsewhere and co-designing with a range of people ✅[^dd].
4. **Deliver.** Test different solutions at small scale, reject the ones that will not work and improve the ones that will ✅[^dd].

The Design Council says the process is not linear: what a team learns can send it back to the beginning, making and testing very early ideas can be part of discovery, and no idea is ever "finished" ✅[^ffi]. Its four principles are: put people first; communicate visually and inclusively; collaborate and co-create; iterate, iterate, iterate ✅[^ffi].

### The frame: ISO 9241-210, from its abstract only
The free abstract page says the standard is intended for those managing design processes; covers computer-based interactive systems, including web sites and applications, which it calls products, systems or services; gives an overview of human-centred design activities rather than detailed methods and techniques; and leaves detailed usability and accessibility issues to other parts of ISO 9241 and to ISO 6385 ✅[^iso]. It is edition 2 (2019), reviewed and confirmed in 2025, so that version remains current ✅[^iso]. Its principles and activities are not described here, because the body of the standard was not read.

### What the designer is accountable for
- **The user-needs view.** The designer keeps the product aligned with the needs of the user across the user journey, defines the desired experience and makes sure the experience the team delivers conforms to it. They need not build any part of the product themselves, but they work closely with every role that does ✅[^triad].
- **The problem statement.** The designer articulates the user problem for the triad and becomes the authority on user needs, so the team prioritizes work that creates user value ✅[^triad].
- **The whole life cycle.** England's occupational standard for the Digital user experience (UX) professional makes the role responsible for leading user-centred design across the full lifecycle of digital product or service design and delivery, from research and development through continuous improvement to retirement ✅[^occ].
- **The specialist shapes.** In the UK Government Digital and Data Profession Capability Framework (often called DDaT, for Digital, Data and Technology), an interaction designer works out the best way to let users interact with services, both the overall flow and individual design elements ✅[^ddat-id]; a service designer designs the end-to-end journey of a service so a user completes their goal and government delivers a policy intent, across digital and offline channels ✅[^ddat-sd]; a user researcher plans, designs and carries out research with users that informs policy, proposition, service, content and interaction design ✅[^ddat-ur]. In an industry product triad the designer is most likely a product designer with a holistic skillset from user research to high-fidelity UI design, who may rely on specialist researchers, content designers and design operations ✅[^triad].

### The interfaces: four actors, in the order they meet
**4 actors:**
- **User researcher** — its job: plan and carry out research with users, via research sessions whose findings inform design ✅[^ddat-ur].
- **Designer** — its job: define the desired experience and hold the user-needs view, via the design vision it shares with the triad ✅[^triad].
- **Engineering lead and developers** — its job: make sure the design vision is clear and achievable, via taking part in the design process ✅[^triad].
- **Product manager** — its job: the triad's third member, via joint ownership of the triad's decisions with the designer and the engineering lead ✅[^triad].

```text
[User researcher]      [Designer]                       [Engineering lead, developers]   [Product manager]
research with users
  findings ----------> articulates the user problem ------------------------------------> triad decides
                       defines desired experience  <---- joins design: clear? achievable?   jointly
                       joins backend definition    ----> backend serves the frontend
                       prototypes, tests with users <--> may build prototypes together
                       fixes the design gap        <---- edge cases found during build
                       checks delivered experience conforms to the vision
```

1. **Researcher (or designer) → users:** research uncovers what users need; a product designer may rely on a specialist researcher for this ✅[^triad].
2. **Designer → triad:** states the user problem and acts as the authority on user needs ✅[^triad].
3. **Engineering lead → design, and designer → backend:** the lead engineer takes part in the design process so the vision is clear and achievable, and the designer takes part in defining the backend so it serves frontend needs ✅[^triad].
4. **Designer and developers → prototype:** a designer can work with a developer to make prototype code that tested well clearer, or build prototypes together with the team's developers ✅[^sm-proto]. Prototype code does not need to be secure or to perform well with large volumes of traffic, and the GOV.UK Service Manual says not to just copy it into production ✅[^sm-proto].
5. **Developers → designer:** while building, engineers find edge cases and exception states the designer did not anticipate; only close collaboration lets the designer catch and fix these gaps in time ✅[^triad].
6. **Whole team → accessibility:** accessibility is not one person's responsibility; everyone on the team is, including developers, content designers and interaction designers ✅[^gds-a11y]. If accessibility best practices are incorporated right from the beginning, in the design stages, many issues can be resolved before they become a problem: heading structures, colour contrast and text alternatives for images can all be incorporated into the designs, which reduces the accessibility issues at go-live ✅[^a11y-blog].
7. **Triad → decisions:** the team owns decisions jointly, even when one person leads on making sure a decision gets made ✅[^triad].

## Worked example
**One feature, end to end:** a UK government team builds an online permit renewal. The designer, a user researcher, an engineering lead and a product manager form the triad.

1. **Discover.** The designer and the researcher spend time with current permit holders to learn what goes wrong today, rather than assume it ✅[^dd].
2. **Define.** They reframe the challenge from what they heard ✅[^dd]; the designer states it for the triad.
3. **Develop, in alpha.** The team must use prototypes in the alpha phase ✅[^sm-proto]. Paper sketches serve the first internal discussions; a code prototype is used for research because it is more realistic ✅[^sm-proto]. Heading structure, colour contrast and image text alternatives go into the designs now ✅[^a11y-blog]. The published prototype must be password protected so the public does not mistake it for the real service ✅[^sm-proto].
4. **Deliver: test, fix, test again.** Three rounds of 5 participants each, 15 in all. By Nielsen's model, with each user revealing 31% of problems on average, round 1 finds about 85% of the problems, round 2 after the redesign finds most of the remaining 15% and shows whether the fixes worked, and round 3 finds the last 2% ✅[^five]. The test itself follows [run-a-usability-test.md](run-a-usability-test.md).
5. **Build, in beta.** The developers hit an exception state the design did not cover, a permit that expired during the renewal; the designer updates the design while the build continues, which is the close collaboration the triad needs ✅[^triad]. The prototype code is rewritten for production, not copied ✅[^sm-proto].
6. **Before public beta.** As a UK government digital service, it must get an accessibility audit that evidences it works with assistive technologies and meets the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA, and publish an accessibility statement ✅[^gds-a11y].

**Result:** the designer's output was a tested experience and its fixes over 15 test sessions, not a set of screens handed over in step 3.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Belief: "design is how the screens look" | The product looks good and still fails; Nielsen writes that billions of dollars were wasted on flashy designs that were difficult to use ✅[^listen] | To be desirable a product must be both usable and useful, solving a relevant and important problem, and products that rely entirely on visual appeal to attract and retain users rarely succeed ✅[^triad] |
| Belief: "the designer hands off finished mockups and is done" | Unnecessary rework and delays ✅[^triad] | Mismatches between the designer's vision and engineering's understanding of it frequently arise when teams hand completed high-fidelity designs to engineers ✅[^triad]; the fix is steps 3 and 5 of How it works |
| Belief: "accessibility can be added at the end" | When testing comes too late or not at all and complaints arrive, fixing things can mean significant rework that finding the issues earlier would have avoided ✅[^a11y-blog] | A specialist calls "accessibility is expensive and time consuming" a misconception, which could be true if accessibility is only thought about after the product is developed ✅[^a11y-blog]. A survey of 110 mobile app developers in 43 countries found compliance testing typically happens late, and calls the result accessibility debt, which can lead to rework, higher costs to fix problems and a poor user experience, and directly affects individuals ✅[^arxiv] |
| What to do instead of late accessibility | Accessibility becomes part of each piece of work | Specialists call for treating it as a standard embedded from the beginning, not hurriedly added or shoehorned in before a service assessment ✅[^a11y-blog]; in Scrum, developers should focus on it from the start of the sprint rather than leave it to quality assurance at the sprint's end ✅[^arxiv] |
| Belief: "users can tell us which design they want" | Users who have not tried the designs comment on surface features, and that input often contrasts strongly with feedback from real use ✅[^listen] | In 113 pairwise comparisons, users' measured performance and stated preference correlated at only 0.44; watch what people actually do, and collect preference data only after people have used a design ✅[^listen] |
| Belief: "design owns desirability, engineering feasibility, product viability" | Siloed ownership, the thing the triad exists to dissolve ✅[^triad] | The team owns decisions jointly, and designers should embrace collaboration rather than set hard role-based boundaries of ownership ✅[^triad] |
| Belief: "none of our users are disabled" | Leaving accessibility out of discovery, design and development, even for internal systems, denies people with access needs from being recruited ✅[^a11y-blog]. The GOV.UK Service Manual says that in the UK 1 in 5 people have a long-term impairment affecting their ability to do everyday activities ✅[^gds-stat] | Government accessibility specialists give a higher figure, nearly 1 in 4 people in the UK with a disability, and add that not all disabilities are visible or disclosed ✅[^a11y-blog]. The figures are worded differently (a long-term impairment against having a disability); the Manual's figure (Rank 1, GOV.UK Service Manual) outranks the blog's Rank 4 |
| Belief: "an accessible website can't look pretty" | The belief sets accessibility against appearance | A specialist answers that a site that is well laid out and works properly is more attractive than autoplaying videos and unreadable text ✅[^a11y-blog] |

## Takeaways
- Make the designer the authority on user needs who states the user problem for the team, and judge designs by what users do, not by what they say they prefer. [rule-candidate]
- Keep the designer in the work through the build: the engineering lead joins design, and the designer joins backend definition and fixes the gaps developers find. [rule-candidate]
- Design accessibility in from the start (headings, contrast, text alternatives) and treat it as the whole team's job. [rule-candidate]
- Cite ISO 9241-210 for its scope only: its principles and activities were not read here.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The Double Diamond](https://www.designcouncil.org.uk/our-resources/the-double-diamond/) — Design Council, living. Rank 1. Backs: How it works, the four phases; Worked example, steps 1–2. [^dd]
- [Framework for Innovation](https://www.designcouncil.org.uk/our-resources/framework-for-innovation/) — Design Council, living. Rank 1. Backs: Mental model, divergent and convergent thinking; How it works, non-linearity and principles. [^ffi]
- [ISO 9241-210:2019 Human-centred design for interactive systems (abstract page)](https://committee.iso.org/standard/77520.html) — ISO, 2019. Rank 1. Backs: Mental model, human-centred design; How it works, the frame (abstract, edition; body not read). [^iso]
- [Interaction designer](https://ddat-capability-framework.service.gov.uk/role/interaction-designer) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: How it works, the interaction designer's job. [^ddat-id]
- [Service designer](https://ddat-capability-framework.service.gov.uk/role/service-designer) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: How it works, the service designer's job. [^ddat-sd]
- [User researcher](https://ddat-capability-framework.service.gov.uk/role/user-researcher) — UK Government Digital and Data Profession Capability Framework, 2025. Rank 1. Backs: How it works, the user researcher's job and actor line. [^ddat-ur]
- [Digital user experience (UX) professional (OCC0470)](https://occupational-maps.skillsengland.education.gov.uk/maps/occupation/OCC0470) — Skills England occupational maps, living. Rank 1. Backs: How it works, the whole life cycle. [^occ]
- [Making your service accessible: an introduction](https://www.gov.uk/service-manual/helping-people-to-use-your-service/making-your-service-accessible-an-introduction) — GOV.UK Service Manual, 2025. Rank 1. Backs: How it works, step 6; Worked example, step 6. [^gds-a11y]
- [Making prototypes](https://www.gov.uk/service-manual/design/making-prototypes) — GOV.UK Service Manual, 2016. Rank 1. Backs: How it works, step 4; Worked example, steps 3 and 5. [^sm-proto]
- [Why You Only Need to Test with 5 Users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) — Jakob Nielsen, Nielsen Norman Group, 2000. Rank 1. Backs: Worked example, step 4. [^five]
- [Making your service accessible: an introduction (UK disability figure)](https://www.gov.uk/service-manual/helping-people-to-use-your-service/making-your-service-accessible-an-introduction) — GOV.UK Service Manual, 2025. Rank 1. The rank is for this population figure, which the Manual relays from government statistics. Backs: Edge cases, the 1-in-5 figure only. [^gds-stat]
- [Practitioner Views on Mobile App Accessibility: Practices and Challenges](https://arxiv.org/html/2601.14131v1) — arXiv preprint, 2026. Rank 2. Backs: Edge cases, accessibility debt and the Scrum advice. [^arxiv]
- [Accessibility, Usability, and Inclusion](https://www.w3.org/WAI/fundamentals/accessibility-usability-inclusion/) — W3C Web Accessibility Initiative, 2016. Rank 3. Backs: Mental model, usability and accessibility. [^wai]
- [The Product Triad: Design's Role](https://www.nngroup.com/articles/the-product-triad-designs-role/) — Nielsen Norman Group, 2025. Rank 4. Backs: Problem; How it works, accountabilities and interfaces; Worked example, step 5; Edge cases. [^triad]
- [First Rule of Usability? Don't Listen to Users](https://www.nngroup.com/articles/first-rule-of-usability-dont-listen-to-users/) — Jakob Nielsen, Nielsen Norman Group, 2001. Rank 4. Backs: Edge cases, flashy designs and stated preference. [^listen]
- [Unlocking accessibility: key misconceptions, common issues and tools used by accessibility specialists](https://accessibility.blog.gov.uk/2025/02/28/unlocking-accessibility-key-misconceptions-common-issues-and-tools-used-by-accessibility-specialists/) — GOV.UK Accessibility blog, 2025. Rank 4. Backs: How it works, step 6; Worked example, step 3; Edge cases. [^a11y-blog]
- `knowledge/software-roles/designer/designer-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/designer-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [designer-deep-dive.md](designer-deep-dive.md) — the full investigation, including the WCAG 2.2 detail and the UK accessibility duty.
- [skills-by-level.md](skills-by-level.md) — the interaction designer, service designer and user researcher levels and skills.
- [practices-and-artifacts.md](practices-and-artifacts.md) — prototyping, usability testing, heuristics, WCAG 2.2 and design systems, each with its rule.
- [run-a-usability-test.md](run-a-usability-test.md) — running one moderated usability test, step by step.
- [Designer subtopic](index.md) and [Software delivery roles](../index.md).
- Neighbouring roles: [Product owner](../product-owner/index.md), [Software engineer](../software-engineer/index.md), [Quality assurance and control](../quality-assurance-and-control/index.md), [Architect](../architect/index.md), [Project manager](../project-manager/index.md), [Scrum master](../scrum-master/index.md).

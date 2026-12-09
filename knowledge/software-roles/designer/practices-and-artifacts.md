---
schema: knowledge-doc/v1
type: reference
topic: software-roles/designer
status: verified
applies-to: ["WCAG 2.2 (W3C Recommendation, 12 December 2024)", "GOV.UK Service Manual (pages as of December 2026)", "ISO 9241-210:2019 (free abstract page only)"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [designer, user-research, prototyping, usability-testing, heuristics, wcag, accessibility, design-systems, modal-verbs, software-roles]
derived-from: [software-roles/designer/designer-deep-dive.md]
ranked-sources: true
---

# Designer practices: research, prototypes, testing, heuristics, WCAG 2.2 and design systems

## Summary
**TL;DR:** Each design practice comes with a rule and a strength: the GOV.UK Service Manual says teams "must" prototype before building, Nielsen's rule is to test with no more than 5 users per round and run many small rounds, his 10 heuristics are "rules of thumb", WCAG 2.2 makes its four principles "must" statements and defines conformance levels A, AA and AAA with strict full-page and complete-process rules, and design systems are a living set of standards whose adoption is generally measured as usage, adherence and trust. This page lists each rule with its exact modal verb (must, should, may, can, or an imperative) and the scope it holds in.
**Use this when:** you need the exact wording and strength of a design or accessibility rule, the WCAG 2.2 conformance requirements, the heuristic list, or what a design system contains.
**Not this doc:** who owns these practices → [role-and-accountabilities.md](role-and-accountabilities.md); the usability test step by step → [run-a-usability-test.md](run-a-usability-test.md).

## Scope
- **Sources and editions:** the GOV.UK Service Manual pages on prototypes (2016) ✅[^sm-proto], moderated usability testing (2017) ✅[^sm-ut] and accessibility, as fetched in December 2026; WCAG 2.2, the W3C Recommendation of 12 December 2024 ✅[^wcag]; Nielsen's heuristics article, dated 24 April 1994 and last reviewed 30 January 2024 ✅[^heur], and his five-users article (2000) ✅[^five]; Nielsen Norman Group's "Design Systems 101".
- **Scope of the GOV.UK rules:** written for UK government service teams; the modal verbs below are the Manual's, addressed to those teams.
- **ISO 9241-210:2019:** read only through its free abstract page, so none of its requirements appear below. That page says the standard gives an overview of human-centred design activities, not detailed methods, and that its Annex B is a checklist to support claims of conformance with it ✅[^iso].
- **Modal column:** the verb the source uses. "Imperative" means the source gives an instruction with no modal verb ("Plan for…", "Do not…"). "Descriptive" means the source states a fact, not a rule.

## Catalog

### User research and prototyping (GOV.UK Service Manual, plus one Nielsen rule)
| Practice | Rule | Modal | Condition or scope |
|---|---|---|---|
| Prototype before building | Make prototypes of the service to explore, share and test designs before committing to build anything ✅[^sm-proto] | must | All UK government services |
| Discard weak prototypes | Make and test several prototypes and discard the ones that do not test well ✅[^sm-proto] | can | — |
| Prototype in alpha | Use prototypes in the alpha phase to explore and test different design approaches ✅[^sm-proto] | must | Alpha phase |
| Prototype after alpha | Continue using prototypes in beta and live to explore new features or improvements ✅[^sm-proto] | imperative | Beta and live |
| Choose fidelity | Prototypes range from a pen-and-paper sketch to a fully interactive code prototype; sketches suit discussing basic ideas with colleagues, and code prototypes are better for user research because they are more realistic ✅[^sm-proto] | descriptive | — |
| Prototype code quality | Prototype code does not need to be secure or to perform well with large volumes of traffic ✅[^sm-proto] | does not need to | Prototypes only |
| Prototype code into production | Do not just copy prototype code into production ✅[^sm-proto] | imperative | Moving to production |
| Tidy code that tested well | Work with a developer to make prototype code that tested well clearer ✅[^sm-proto] | may want to | When an idea tests well |
| Publish a prototype | Protect a published prototype with a password so the public does not mistake it for a real service ✅[^sm-proto] | must | Prototypes on the web |
| GOV.UK Prototype Kit | Do not use it to make live services ✅[^sm-proto] | must not | — |
| What to observe in research | Watch what people actually do; do not believe what they say they do or predict they will do ✅[^listen] | imperative | Nielsen's rule, not the Manual's |

### Usability testing
| Practice | Rule | Modal | Condition or scope |
|---|---|---|---|
| Moderated usability testing | Watch participants try to complete specific tasks with the service while they think aloud ✅[^sm-ut] | descriptive | — |
| When to use it | Most useful in alpha, beta and live to test prototypes or the built service; can also be used in discovery to learn about problems with an existing service ✅[^sm-ut] | can (discovery) | Phase |
| Session plan | Sessions usually take 30 to 60 minutes; plan no more than 6 one-hour sessions a day, with at least 15 minutes between sessions plus time for lunch ✅[^sm-ut] | imperative | Per test day |
| Users per round | The best results come from testing no more than 5 users and running as many small tests as you can afford ✅[^five] | descriptive (Nielsen's rule) | Comparable users who use the site in fairly similar ways ✅[^five] |
| Several user groups | 3–4 users from each group when testing two groups; 3 from each when testing three or more ✅[^five] | recommend | Highly distinct user groups |
| Repeat after fixing | A second test shows whether the fixes worked, catches problems the redesign introduced, and probes deeper issues such as information architecture and task flow ✅[^five] | descriptive | After a redesign |
| Ask for preference | Collect preference data only after people have used a design ✅[^listen] | should (only after use) | — |

### Nielsen's 10 usability heuristics
The page calls them broad rules of thumb, not specific usability guidelines ✅[^heur]. The modal is the verb in each heuristic's own definition.

| # | Heuristic | What it asks, in short | Modal |
|---|---|---|---|
| 1 | Visibility of system status | Tell users what is going on through timely, appropriate feedback ✅[^heur] | should |
| 2 | Match between the system and the real world | Speak the users' language and follow real-world conventions, not internal jargon ✅[^heur] | should |
| 3 | User control and freedom | Offer a clearly marked "emergency exit" from actions taken by mistake ✅[^heur] | need |
| 4 | Consistency and standards | Users should not have to wonder whether different words, situations or actions mean the same thing; follow platform and industry conventions ✅[^heur] | should not, imperative |
| 5 | Error prevention | Remove error-prone conditions, or check for them and ask for confirmation before the user commits ✅[^heur] | imperative |
| 6 | Recognition rather than recall | Keep elements, actions and options visible so users need not remember them ✅[^heur] | imperative |
| 7 | Flexibility and efficiency of use | Shortcuts hidden from novices may speed up experts; let users tailor frequent actions ✅[^heur] | may, imperative |
| 8 | Aesthetic and minimalist design | Leave out irrelevant or rarely needed information, which competes with the relevant ✅[^heur] | should not |
| 9 | Help users recognize, diagnose, and recover from errors | Plain-language error messages, no error codes, naming the problem and suggesting a solution ✅[^heur] | should |
| 10 | Help and documentation | Best if no explanation is needed; any documentation is easy to search, task-focused and concise ✅[^heur] | best if, may, should |

Nielsen developed them with Rolf Molich in 1990, refined them in 1994 from a factor analysis of 249 usability problems, and a 2020 update refined only the wording: the heuristics have not changed since 1994 ✅[^heur].

### WCAG 2.2 structure and conformance
| Item | Rule | Modal |
|---|---|---|
| Principle 1, Perceivable | Information and UI components must be presentable to users in ways they can perceive ✅[^wcag] | must |
| Principle 2, Operable | UI components and navigation must be operable ✅[^wcag] | must |
| Principle 3, Understandable | Information and the operation of the UI must be understandable ✅[^wcag] | must |
| Principle 4, Robust | Content must be robust enough to be interpreted by a wide variety of user agents, including assistive technologies ✅[^wcag] | must |
| Layers | Principles, then guidelines, then testable success criteria, then sufficient and advisory techniques ✅[^wcag] | descriptive |
| Guidelines | 13 guidelines; they are goals and are not testable ✅[^wcag] | descriptive |
| Levels | A (lowest), AA, AAA (highest). Level A: all A criteria met; AA: all A and AA; AAA: all A, AA and AAA; or a conforming alternate version at that level ✅[^wcag] | descriptive |
| Full pages | Conformance is for full web pages only, and cannot be achieved if part of a page is excluded; each variation a responsive page shows for different screen sizes must conform or have a conforming alternate version ✅[^wcag] | cannot, needs to |
| Complete processes | When a page is one of a series presenting a process, conformance at a level is not possible if any page in the process fails that level ✅[^wcag] | not possible |
| Accessibility support | Only accessibility-supported ways of using technologies are relied upon to satisfy the criteria ✅[^wcag] | must (a conformance requirement) |
| Non-interference | 1.4.2 Audio Control, 2.1.2 No Keyboard Trap, 2.3.1 Three Flashes or Below Threshold and 2.2.2 Pause, Stop, Hide apply to all content on the page, including content not relied on for conformance ✅[^wcag] | apply |
| Conformance claims | Not required; a claim, if made, must include the date, the guidelines' title, version and URI, the level satisfied, a description of the pages covered and the web content technologies relied upon ✅[^wcag] | not required; must (if made) |
| AAA as policy | Not recommended as a general policy for entire sites, because some content cannot satisfy all AAA criteria ✅[^wcag] | not recommended |
| Removed in 2.2 | 4.1.1 Parsing, because assistive technology no longer needs to parse HTML directly; authors required by policy to conform with 2.0 or 2.1 may need to keep testing and reporting it ✅[^wcag] | may need to |
| Added in 2.2 | 2.4.11 Focus Not Obscured (Minimum) AA, 2.4.12 Focus Not Obscured (Enhanced) AAA, 2.4.13 Focus Appearance AAA, 2.5.7 Dragging Movements AA, 2.5.8 Target Size (Minimum) AA, 3.2.6 Consistent Help A, 3.3.7 Redundant Entry A, 3.3.8 Accessible Authentication (Minimum) AA, 3.3.9 Accessible Authentication (Enhanced) AAA ✅[^wcag] | descriptive |
| Which version to target | The Working Group recommends adopting 2.2 as the conformance target even if formal obligations mention earlier versions ✅[^wcag] | recommends |
| Standard status | WCAG is also the international standard ISO/IEC 40500 ✅[^wai] | descriptive |

### UK government accessibility duty (UK government digital services only)
| Rule | Modal |
|---|---|
| The service must be accessible to everyone who needs it; you may be breaking the law if it is not ✅[^gds-a11y] | must; may |
| Meet WCAG 2.2 level AA as a minimum, work on the most commonly used assistive technologies, include disabled people in user research, and have an accessibility statement, published when the service moves into public beta ✅[^gds-a11y] | must |
| A service meeting these requirements also meets The Public Sector Bodies (Websites and Mobile Applications) (No. 2) Accessibility Regulations 2018 ✅[^gds-a11y] | descriptive |
| Before public beta, get an accessibility audit that evidences the service works with assistive technologies and meets WCAG 2.2 AA ✅[^gds-a11y] | must |
| The accessibility statement explains how accessible the service is, its accessibility issues and how they will be fixed ✅[^gds-a11y] | must |
| Review the statement at least once a year, and update it after changes that affect accessibility ✅[^gds-a11y] | should |
| Accessibility is the whole team's responsibility, including developers, content designers and interaction designers ✅[^gds-a11y] | descriptive |

### Design systems
| Item | What the source says | Modal |
|---|---|---|
| Definition | A living collection of assets and standards to manage design at scale through reusable components and patterns; more than a component library ✅[^ds] | descriptive |
| Distribution | Most systems ship through design assets, a versioned code library and a documentation site ✅[^ds] | descriptive |
| Component library entry | Name, description, attributes, states, accessibility guidance (keyboard behaviour, focus states, screen-reader labels) and code snippets ✅[^ds] | descriptive |
| Team | At minimum an interaction designer, a visual designer and a developer, ideally with part-time researchers, architects, content writers and accessibility specialists ✅[^ds] | should (minimum), ideally |
| Adoption | Generally measured in three layers: usage, adherence and trust ✅[^ds] | generally |
| Benefits | Faster work through reuse, more designer time for harder problems, a shared language that cuts miscommunication, visual consistency, a built-in onboarding tool, and a stable reference for AI tools ✅[^ds] | can (when implemented well) |

## Lookup notes
- **Automated accessibility checkers find a minority of issues.** A government accessibility specialist says tools such as Axe and Wave can detect only 30–40% of issues; an automated scan can show whether an element has an accessible name, but only a manual check, with browser developer tools or a screen reader, shows whether the name is suitable ✅[^a11y-blog].
- **WCAG as a checklist misses the point.** When designers, developers and project managers approach accessibility as a checklist, the human interaction aspect is often lost and accessibility is not achieved ✅[^wai].
- **AAA is not "accessible to everyone".** Even content that conforms at AAA will not be accessible to people with all types, degrees or combinations of disability, particularly in cognitive, language and learning areas ✅[^wcag].
- **A three-page checkout is one process.** Under the complete-processes rule, if the address page's narrow-screen layout fails 2.5.8 Target Size (Minimum), none of basket, address or payment can claim AA, unless that page provides a conforming alternate version (full-pages and complete-processes rows above).
- **When five users are not enough.** The five-user formula holds only for comparable users; testing a single user at a time risks being misled by one person's unrepresentative behaviour; and Nielsen's follow-up articles say quantitative studies need 20 users and card sorting 15 ✅[^five].
- **Design systems have costs.** Building and maintaining component libraries takes significant time and resources; when the design library and coded components drift apart, designers specify things developers cannot build; for a quick proof of concept or a prototype likely to change, a full design system probably will not pay off; and the more an open-source system is modified, the more its cost savings shrink ✅[^ds].
- **WAI page rank.** The W3C WAI "Accessibility, Usability, and Inclusion" page is listed here at Rank 3; for claims about WCAG itself, the WCAG 2.2 Recommendation (Rank 1) is cited instead.

## Takeaways
- Quote a design rule with its source's modal verb: the Service Manual's "must prototype" and "must protect a published prototype" are hard rules for UK government teams, Nielsen's heuristics are rules of thumb. [rule-candidate]
- Test WCAG conformance per full page and per complete process, every responsive variation included. [rule-candidate]
- Target WCAG 2.2 AA, as the Working Group recommends 2.2 and the UK government requires AA; do not set AAA as a site-wide policy.
- Pair automated accessibility checks with manual checks; automated tools catch only 30–40% of issues.

## Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/) — W3C, 2024. Rank 1. Backs: Catalog, WCAG 2.2 structure and conformance; Lookup notes, AAA. [^wcag]
- [ISO 9241-210:2019 Human-centred design for interactive systems (abstract page)](https://committee.iso.org/standard/77520.html) — ISO, 2019. Rank 1. Backs: Scope (abstract only; body not read). [^iso]
- [Making your service accessible: an introduction](https://www.gov.uk/service-manual/helping-people-to-use-your-service/making-your-service-accessible-an-introduction) — GOV.UK Service Manual, 2025. Rank 1. Backs: Catalog, UK government accessibility duty. [^gds-a11y]
- [Using moderated usability testing](https://www.gov.uk/service-manual/user-research/using-moderated-usability-testing) — GOV.UK Service Manual, 2017. Rank 1. Backs: Catalog, usability testing. [^sm-ut]
- [Making prototypes](https://www.gov.uk/service-manual/design/making-prototypes) — GOV.UK Service Manual, 2016. Rank 1. Backs: Catalog, user research and prototyping. [^sm-proto]
- [10 Usability Heuristics for User Interface Design](https://www.nngroup.com/articles/ten-usability-heuristics/) — Jakob Nielsen, Nielsen Norman Group, 1994 (reviewed 2024). Rank 1. Backs: Catalog, the 10 heuristics and their history. [^heur]
- [Why You Only Need to Test with 5 Users](https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/) — Jakob Nielsen, Nielsen Norman Group, 2000. Rank 1. Backs: Catalog, users per round, groups, repeat tests; Lookup notes, limits. [^five]
- [Accessibility, Usability, and Inclusion](https://www.w3.org/WAI/fundamentals/accessibility-usability-inclusion/) — W3C Web Accessibility Initiative, 2016. Rank 3. Backs: Catalog, ISO/IEC 40500; Lookup notes, checklist approach. [^wai]
- [First Rule of Usability? Don't Listen to Users](https://www.nngroup.com/articles/first-rule-of-usability-dont-listen-to-users/) — Jakob Nielsen, Nielsen Norman Group, 2001. Rank 4. Backs: Catalog, what to observe and preference data. [^listen]
- [Design Systems 101](https://www.nngroup.com/articles/design-systems-101/) — Therese Fessenden, Nielsen Norman Group, 2026. Rank 4. Backs: Catalog, design systems; Lookup notes, costs. [^ds]
- [Unlocking accessibility: key misconceptions, common issues and tools used by accessibility specialists](https://accessibility.blog.gov.uk/2025/02/28/unlocking-accessibility-key-misconceptions-common-issues-and-tools-used-by-accessibility-specialists/) — GOV.UK Accessibility blog, 2025. Rank 4. Backs: Lookup notes, automated checkers. [^a11y-blog]
- `knowledge/software-roles/designer/designer-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/designer-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [designer-deep-dive.md](designer-deep-dive.md) — the full investigation, with the misconceptions behind these rules.
- [role-and-accountabilities.md](role-and-accountabilities.md) — who owns these practices and when in the process they apply.
- [skills-by-level.md](skills-by-level.md) — the levels at which these practices are expected.
- [run-a-usability-test.md](run-a-usability-test.md) — the usability-testing rows turned into steps.
- [Designer subtopic](index.md) and [Software delivery roles](../index.md).
- [Quality assurance and control](../quality-assurance-and-control/index.md) and [Software engineer](../software-engineer/index.md) — the roles that share accessibility testing and build the design system's components.

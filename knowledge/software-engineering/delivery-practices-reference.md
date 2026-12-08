---
schema: knowledge-doc/v1
type: reference
topic: software-engineering
status: draft
applies-to: ["Scrum Guide 2020", "Conventional Commits 1.0.0", "SemVer 2.0.0", "DORA five software delivery metrics (dora.dev, read 2026-12-08)", "Agile Alliance glossary (living, read 2026-12-08)", "sources read 2026-12-08"]
last-verified: 2026-12-08
last-updated: 2026-12-08
tags: [delivery-practices, sdlc, glossary, origins, tdd, bdd, atdd, xp, scrum, ci, continuous-delivery, dora, sre, ddd]
ranked-sources: true
---

# Delivery practices: catalog of terms, origins and the problem each solves

## Summary
**TL;DR:** One row per delivery practice, grouped by lifecycle stage (discover, specify, plan, design, build, verify, integrate and release, operate, learn): a one-line definition, who introduced it and when, with the source, the problem it targets, and the doc that explains it. Many rows trace back to four sources of practice: Extreme Programming (XP), begun in the mid-1990s ✅[^aaxp]; Scrum ✅[^scrum]; domain-driven design (DDD) ✅[^dddpage]; and site reliability engineering (SRE) ✅[^pm]. A few popular attributions, such as KISS (keep it simple, stupid) to Kelly Johnson or CI (continuous integration) to Grady Booch, rest only on Wikipedia ✅[^wkiss] ✅[^wci] and stay in Lookup notes.
**Use this when:** you need the exact name, expansion or origin of a practice such as TDD (test-driven development), BDD (behaviour-driven development), ATDD (acceptance test-driven development), INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable), DoR (Definition of Ready), DoD (Definition of Done), SOLID, DRY (don't repeat yourself), YAGNI (you aren't gonna need it), WIP (work in progress) limits, SLO (service level objective), DORA (DevOps Research and Assessment) metrics, EARS (Easy Approach to Requirements Syntax) or SDD (spec-driven development); or you need to know which doc explains a practice in depth.
**Not this doc:** how the discovery and specification practices work and who does what in a team of a human product owner plus agents → `discovery-and-specification-practices.md`; stories, slicing, DoR and DoD as gates → `planning-and-slicing-practices.md`; XP craft practices, SOLID and refactoring as agent work → `design-and-code-craft-practices.md`.

## Scope
Practice terms used from first discovery to learning after release, one row each, in nine stage tables. Each Definition and Origin cell is checked against a Rank 1–4 source opened on 2026-12-08, or flagged as unverified. The Problem column is this doc's one-line summary of the motivation the cited sources give, not a sourced claim. Version-bound rows follow the Scrum Guide 2020 ✅[^scrum], Conventional Commits 1.0.0 ✅[^cc], SemVer 2.0.0 ✅[^semver] and DORA's current five-metric model ✅[^dorakeys]. Deeper doc paths are relative to `knowledge/`; "—" means no doc covers the term yet. Disputed origins, near-synonyms and abbreviation clashes are in Lookup notes.

## Catalog

### Discover

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| Event Storming | Workshop format for quickly exploring complex business domains with a mixed group, using sticky notes for domain events ✅[^brando] | Alberto Brandolini; grew from an "Event-Based modelling" workshop he presented in 2012; "Introducing Event Storming" post, 18 November 2013 ✅[^brando] | Domain knowledge is spread across people and silos, and slow to collect | `software-engineering/discovery-and-specification-practices.md` |
| Story mapping (user story mapping) | Laying user stories out as a map of the whole product instead of a flat backlog list ✅[^patton] | Jeff Patton; concepts in "It's All in How You Slice It" (January 2005), practice illustrated in "The new user story backlog is a map" (2008) ✅[^patton] ✅[^aamap] | A flat backlog hides the big picture and which stories form a usable release | `software-engineering/discovery-and-specification-practices.md` |
| Ubiquitous language | One language built on the domain model, used by the team in all speech, writing, diagrams and code within a bounded context ✅[^dddref] | Eric Evans, *Domain-Driven Design* (DDD), the "2004 book" per his DDD Reference ✅[^dddpage]; it filled the gap left by XP's "System Metaphor" practice ✅[^aaul] | Business and technical people translate between vocabularies and lose meaning | `software-engineering/domain-language-and-glossaries.md` |

### Specify

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| User story | A functional increment, written as a short sentence on a card, expected to add value whatever the order of implementation ✅[^aastory] | Extreme Programming (XP): first written description 1998, as a "game piece" of the planning game; role-feature-benefit template 2001 ✅[^aastory] | Heavy requirement documents that separate the people who want a feature from those who build it | `software-engineering/planning-and-slicing-practices.md` |
| Card, Conversation, Confirmation (the three C's) | A story is a card (a token naming the requirement), a conversation (where the requirement is actually communicated) and a confirmation (the acceptance test) ✅[^ccc] | Ron Jeffries, "Essential XP: Card, Conversation, Confirmation", 30 August 2001 ✅[^ccc] ✅[^aathreecs] | Teams treat the story card as the full specification | `software-engineering/planning-and-slicing-practices.md` |
| INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable) | Checklist of six properties of a good user story ✅[^wake] | Bill Wake, "INVEST in Good Stories, and SMART Tasks", 17 August 2003 ✅[^wake] ✅[^aainvest] | No shared test for whether a story is ready to plan | `software-engineering/planning-and-slicing-practices.md` |
| BDD (behaviour-driven development) | An evolution of agile practices that talks about behaviour instead of tests, and grew to cover agile analysis and automated acceptance testing ✅[^north] | Dan North: JBehave started at the end of 2003 ✅[^north]; given-when-then template with Chris Matts, 2004 ✅[^aabdd]; "Introducing BDD", 2006 ✅[^north] | Misunderstandings of TDD that come from the word "test" | `software-engineering/discovery-and-specification-practices.md` |
| ATDD (acceptance test-driven development) | Customer, development and testing perspectives write acceptance tests together before the functionality is built ✅[^aaatdd] | Kent Beck mentioned it in *Test Driven Development: By Example* (2003) and dismissed it as impractical; Fit/FitNesse made it accepted practice in 2003–2004 ✅[^aaatdd] | Acceptance criteria agreed only after the code exists | `software-engineering/discovery-and-specification-practices.md` |
| Specification by Example (SbE) | Concrete examples serve as the specification and as its tests ✅[^fowlersbe] ✅[^gojko] | Phrase: Martin Fowler, at a 2002 workshop, written up 18 March 2004 ✅[^fowlersbe]; book: Gojko Adzic, *Specification by Example*, published 6 June 2011 ✅[^gojko] | Abstract requirements that each reader understands differently | `software-engineering/discovery-and-specification-practices.md` |
| Example Mapping | A conversation that captures a story, its rules, examples and open questions on four colours of index cards ✅[^wynne] | Matt Wynne, "Introducing Example Mapping", Cucumber blog, 8 December 2015 ✅[^wynne] | Story discussions that wander, and open questions that nobody records | `software-engineering/discovery-and-specification-practices.md` |
| Three Amigos | Business, development and testing perspectives examine an increment of work before, during and after development ✅[^aathree] | Earliest written use the Agile Alliance glossary records: George Dinwiddie, 2009 blog post ✅[^aathree]; he says he borrowed the term (Lookup notes) | One role alone defines the work and misses the others' questions | `software-engineering/discovery-and-specification-practices.md` |
| Gherkin | Cucumber's set of keywords (Feature, Scenario, Given, When, Then …) that give structure and meaning to executable specifications ✅[^gherkin] | Cucumber project ✅[^gherkin]; its given-when-then shape comes from Chris Matts and Dan North, 2004 ✅[^aabdd] | Scenarios written so loosely that a tool cannot run them | `software-engineering/testable-requirements.md` |
| EARS (Easy Approach to Requirements Syntax) | A small set of patterns that "gently constrain" textual requirements so their clauses always come in the same order ✅[^ears] | Alistair Mavin and colleagues, while analysing airworthiness regulations for a jet-engine control system; first published 2009 ✅[^ears] | Free-text requirements that are ambiguous or incomplete | `software-engineering/testable-requirements.md` |
| SDD (spec-driven development) | A specification carried through planning, implementation and convergence; Spec Kit's core process ✅[^speckit] | Popularised for coding agents by Spec Kit, an open-source toolkit announced by GitHub on 2 September 2025 ✅[^ghblog]; first use of the term ⚠️ unverified | Coding agents that build from vague prompts instead of an agreed intent | `ai-sdlc/spec-driven-development.md` |

### Plan

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| Story splitting | Breaking one user story into smaller ones, each still with measurable business value ✅[^aasplit] | Bill Wake, "Twenty Ways to Split Stories", 30 September 2005 ✅[^wake20]; Richard Lawrence and colleagues' Humanizing Work guide (nine patterns; practised since at least 2005) ✅[^lawrence] | Stories too large to finish within one iteration | `software-engineering/planning-and-slicing-practices.md` |
| Vertical slice (of a story) | A split that cuts through every layer (network, persistence, logic, presentation), like a slice of a layered cake, so each slice is valuable to the customer ✅[^wake]; INVEST's V is also read as "vertical" ✅[^aainvest] | Bill Wake's INVEST article, 2003 ✅[^wake] | Layer-by-layer work that delivers nothing usable until the last layer lands | `software-engineering/planning-and-slicing-practices.md` |
| Walking skeleton | A tiny implementation that performs a small end-to-end function and links the main architectural components; architecture and features then evolve in parallel ✅[^skel] | Alistair Cockburn: found the strategy around 1994, named it between then and 1997, described it in his *Crystal Clear* book ✅[^skel] | Integration risk discovered late, after the parts are built separately | `software-engineering/planning-and-slicing-practices.md` |
| Spike | Short, time-boxed research on a story the team cannot yet estimate ✅[^aaxp]; a focused, hands-on experiment, an hour to a day ✅[^wake20] | An Extreme Programming practice ✅[^aaxp]; a story-splitting pattern in Wake (2005) and Humanizing Work (pattern 9) ✅[^wake20] ✅[^lawrence] | Stories that cannot be estimated or split because the implementation is unknown | `software-engineering/planning-and-slicing-practices.md` |
| Tracer bullet | Homing in on a target by trying things and seeing how close they land ✅[^tips] | Andy Hunt and Dave Thomas, *The Pragmatic Programmer*; its publisher now sells a 20th-anniversary edition ✅[^tpp] ✅[^tips] | Long builds aimed at a target nobody has checked | `ai-sdlc/sdd-brownfield-and-iteration.md` |
| DoR (Definition of Ready) | Explicit, visible criteria, usually based on INVEST, that a story must meet before it is accepted into the next iteration ✅[^aador] | Scrum community: first allusions early 2008, first formal description October 2008, then Scrum training material; anticipated by the 1985 ETVX (entry-task-validation-exit) framework ✅[^aador] | Work started on items that are not clear enough to finish | `software-engineering/planning-and-slicing-practices.md` |
| Small batches | Working in small units of change so hypotheses are tested quickly and the team can correct course ✅[^dorasb] | Part of lean product management; a DORA capability ✅[^dorasb] | Large changes that give feedback late and are risky to integrate | `software-engineering/planning-and-slicing-practices.md` |
| WIP (work in progress) limits | Capping the amount of work in progress in a visualised flow system ✅[^aakanban] | Kanban Method, David J. Anderson: applied 2004, identified 2006–2007, book 2010 ✅[^aakanban] | Too many items started, few finished, long waits | `software-engineering/planning-and-slicing-practices.md` |

### Design

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| SOLID | Five class-design principles: Single responsibility, Open-closed, Liskov substitution, Interface segregation, Dependency inversion ✅[^ood] | Robert C. Martin; "first glimmer" in a comp.object article, March 1995 ✅[^ood]; who coined the acronym: Lookup notes | Code that is rigid, fragile and hard to reuse because dependencies are badly managed | `software-engineering/design-and-code-craft-practices.md`; `software-design/design-principles/` |
| DRY (don't repeat yourself) | "Every piece of knowledge must have a single, unambiguous, authoritative representation within a system." ✅[^tips] | Andy Hunt and Dave Thomas, *The Pragmatic Programmer* ✅[^tips] ✅[^tpp] | The same knowledge kept in several places drifts apart | `software-design/design-principles/dry.md` |
| KISS (keep it simple, stupid) | Prefer the simplest design that works ⚠️ unverified | Attributed to aircraft engineer Kelly Johnson ⚠️ unverified (Lookup notes) | Needless complexity | `software-design/design-principles/kiss-and-yagni.md` |
| YAGNI (you aren't gonna need it) | Do not build a capability for a future need you only presume ✅[^fyagni] | An Extreme Programming mantra ✅[^fyagni], associated with XP from its earliest days ✅[^aasimple] | Effort spent on speculative features that are never used | `software-design/design-principles/kiss-and-yagni.md` |
| Simple design (Beck's four rules) | In priority order: passes the tests, reveals intention, no duplication, fewest elements ✅[^beckrules] (the order of the middle two varies between write-ups: `design-and-code-craft-practices.md`); design is ongoing and uses refactoring and YAGNI ✅[^aasimple] | Kent Beck, while developing XP in the late 1990s ✅[^beckrules] | Up-front design that guesses wrong, or code that rots without design | `software-engineering/design-and-code-craft-practices.md` |
| Hexagonal architecture (ports and adapters) | The application can be driven equally by users, programs, tests or scripts and developed in isolation from its devices and databases; adapters convert outside events at ports ✅[^hex] | Alistair Cockburn, "the original 2005 article" ✅[^hex] | Business logic tangled with UI (user interface) and database code, so it cannot be tested alone | `software-design/architecture-styles/hexagonal-architecture.md` |
| Design by Contract (DbC) | Routines carry preconditions and postconditions, classes carry invariants, forming a contract between client and supplier ✅[^meyer] | Bertrand Meyer; previewed in *Object-Oriented Software Construction*, set out in *Computer*, the magazine of the IEEE (Institute of Electrical and Electronics Engineers), October 1992 ✅[^meyer] | Defensive checks everywhere, and unclear blame when a call fails | `software-design/oop/design-by-contract.md` |
| Bounded context | The explicitly defined context within which a model applies, with boundaries in team organisation, parts of the application, code bases and database schemas ✅[^dddref] | Eric Evans, *Domain-Driven Design* ✅[^dddref] ✅[^dddpage] | One model stretched across a large system until its terms conflict | `software-engineering/domain-language-and-glossaries.md` |
| Threat modelling | Analysing representations of a system to highlight concerns about its security and privacy characteristics, guided by four key questions ✅[^tmm] | Threat Modeling Manifesto working group; its page lists talks on it from 2020 ✅[^tmm] | Security flaws designed in and found only after release | `software-engineering/security-in-the-sdlc.md` |
| Strangler Fig | Replacing a legacy system gradually, the way a strangler fig grows around its host tree until the host can go ✅[^strangler] | Martin Fowler: metaphor from a 2001 trip, first posted a couple of years later as "Strangler Application" ✅[^strangler] | Big-bang rewrites of legacy systems that fail | `ai-sdlc/sdd-brownfield-and-iteration.md` |

### Build

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| XP (Extreme Programming) | Agile framework aimed at higher-quality software and a better life for the team, the most specific about engineering practices ✅[^aaxp] | Kent Beck, brought onto a large compensation-system project in the mid-1990s, with Ron Jeffries among the team he added ✅[^aaxp] | Changing requirements and low code quality under schedule pressure | `software-engineering/design-and-code-craft-practices.md` |
| TDD (test-driven development) | Coding, unit testing and refactoring interleaved: one failing test, just enough code to pass, refactor, repeat ✅[^aatdd] | Kent Beck's SUnit framework, 1994; a 1998 XP article says "we usually write the test first"; Beck's *Test Driven Development: By Example*, 2003 ✅[^aatdd] | Code written without fast feedback that it does what was meant | `software-engineering/test-strategy.md` |
| Pair programming | Two programmers at one workstation: the driver types, the navigator watches direction, and they swap every few minutes ✅[^aapair] | Older roots (Constantine's "Dynamic Duo" 1992, Coplien's "Developing in Pairs" pattern 1995); core practice in the first XP article, 1998 ✅[^aapair] | Defects and knowledge silos from working alone | `software-engineering/design-and-code-craft-practices.md` |
| Mob programming | The whole team works on the same thing, at the same time, in the same space, on the same computer ✅[^aamob] ✅[^mob] | Woody Zuill's team, 2011; first described in an Agile2014 experience report ✅[^aamob] | Hand-offs, waiting and knowledge silos across a team | `software-engineering/design-and-code-craft-practices.md` |
| Refactoring | Improving the internal structure of existing code while preserving its external behaviour ✅[^aarefac] ✅[^refcom] | Term: Bill Opdyke, in a 1990 paper with Ralph Johnson; Opdyke's thesis 1992; popularised by Martin Fowler's 1999 book ✅[^aarefac], written 1997–99 ✅[^refcom] | Design that decays as features are added | `software-engineering/design-and-code-craft-practices.md` |
| Collective code ownership | Every team member may, and should, change any code file when needed ✅[^aaowner] | Official practice in the earliest XP writings, 1998 ✅[^aaowner] | Bottlenecks and risk when one person owns each file | `software-engineering/design-and-code-craft-practices.md` |
| Characterization test | A test that records what existing code actually does, so changes can be checked against it ⚠️ unverified | Michael Feathers ⚠️ unverified (his own post: Lookup notes) | Changing untested legacy code without knowing what it does today | `testing/characterization-tests.md` |

### Verify

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| Code review | Someone other than the author examines the code ✅[^gcr] | Formal software inspection, Michael Fagan, 1976 ⚠️ unverified | Defects and design problems that the author cannot see | `software-engineering/code-conventions-and-review.md` |
| Contract testing | Tests that check messages between applications against a shared, documented contract, instead of full integration tests ✅[^pact] | Consumer-Driven Contracts pattern: Ian Robinson, 12 June 2006 ✅[^cdc]; Pact is a current tool for it ✅[^pact] | Expensive, brittle end-to-end tests between services | `software-engineering/test-strategy.md` |
| Property-based testing | Properties are written as functions and checked automatically on random inputs, with custom generators where needed ✅[^quick] | Koen Claessen and John Hughes, QuickCheck for Haskell, ICFP (International Conference on Functional Programming) 2000 ✅[^quick] | Example tests that only cover cases the author thought of | `software-design/functional-modeling/testing.md` |
| Mutation testing | Small changes (mutants) are made to the code and the tests are rerun; a mutant the tests do not catch points to weak tests ✅[^stryker]; mutation score = detected ÷ seeded faults ✅[^jia] | Richard Lipton, student paper 1971; DeMillo et al. and Hamlet, late 1970s ✅[^jia] | Coverage numbers that say nothing about whether tests would catch a bug | `software-engineering/test-strategy.md` |
| Shift-left | Addressing a concern (first testing, later security) earlier in the lifecycle, that is further left on a left-to-right schedule ✅[^dorasec] | Larry Smith, "Shift-Left Testing", Dr. Dobb's, September 2001 ✅[^smith] | Defects found late, when they cost most to fix | `software-engineering/security-in-the-sdlc.md`; `software-engineering/test-strategy.md` |
| DoD (Definition of Done) | Formal description of the state of the Increment when it meets the quality measures required for the product ✅[^scrum] | Scrum: training-slide hints 2003, trainee exercises 2005, a widespread checklist practice by 2007 ✅[^aadod] | "Done" meaning "coded" to one person and "releasable" to another | `software-engineering/planning-and-slicing-practices.md` |

### Integrate and release

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| CI (continuous integration) | Keep each integration short and cheap, and be able to deliver a releasable version at any moment, through a reproducible, mostly automated procedure ✅[^aaci] | Phrase in use by 1993; core XP practice in 1998; full description by Martin Fowler around 2000 ✅[^aaci]; Fowler: "originally developed as part of Extreme Programming" ✅[^fci] | Long, painful integration and stabilisation phases | `software-engineering/delivery-release-and-configuration.md` |
| Continuous delivery | The ability to get changes of all types into production, or into users' hands, safely and quickly ✅[^cdcom] | Jez Humble and Dave Farley, *Continuous Delivery*, 2010 ✅[^cdcom] ✅[^fcd] | Releases that are rare, manual and risky | `software-engineering/delivery-release-and-configuration.md` |
| Continuous deployment | Every change that passes the pipeline goes to production automatically; it requires continuous delivery ✅[^fcd] | ⚠️ unverified (an early public write-up: Lookup notes) | Finished changes waiting for a release decision | `software-engineering/delivery-release-and-configuration.md` |
| Trunk-based development | Each developer divides work into small batches and merges into trunk at least once a day; DORA advises three or fewer active branches ✅[^doratbd] | Originator ⚠️ unverified; DORA treats it as a capability backed by its research ✅[^doratbd] | Long-lived branches that are painful to merge | `software-engineering/delivery-release-and-configuration.md` |
| Feature flags (feature toggles) | A technique to change system behaviour without changing code, in several usage categories ✅[^toggles] | Originator ⚠️ unverified; standard write-up: Pete Hodgson, 9 October 2017 ✅[^toggles] | Unfinished or risky code that blocks merging or releasing | `software-engineering/delivery-release-and-configuration.md` |
| Small releases (frequent releases) | Putting the product in end users' hands often, at most every four to six iterations, up to continuous deployment ✅[^aarelease] | One of XP's original practices ✅[^aaxp] | Feedback from users arriving too late | `software-engineering/design-and-code-craft-practices.md` |
| Conventional Commits | A lightweight convention on commit messages (`feat:`, `fix:`, `BREAKING CHANGE`) that dovetails with SemVer ✅[^cc] | Conventional Commits specification, version 1.0.0 ✅[^cc]; authors and year are not stated on the page read | Commit history that tools cannot read to build changelogs or version bumps | — |
| SemVer (semantic versioning) | Version MAJOR.MINOR.PATCH: major for incompatible API (application programming interface) changes, minor for backward-compatible features, patch for backward-compatible fixes ✅[^semver] | Originally authored by Tom Preston-Werner; current specification 2.0.0 ✅[^semver] | Version numbers that say nothing about compatibility | `versioning/semantic-versioning.md` |

### Operate

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| SLI (service level indicator) | A carefully defined quantitative measure of some aspect of the level of service provided ✅[^slo] | *Site Reliability Engineering* book, chapter by Chris Jones, John Wilkes and Niall Murphy ✅[^slo] | Arguing about reliability without a shared measure | `software-engineering/operations-and-observability.md` |
| SLO (service level objective) | A target value or range for a service level, measured by an SLI ✅[^slo] | Same chapter ✅[^slo] | No agreed line between "reliable enough" and "needs work" | `software-engineering/operations-and-observability.md` |
| Error budget | How unreliable a service may be within a quarter, derived from its SLO and agreed between product and SRE teams ✅[^risk] | *Site Reliability Engineering*, chapter "Embracing Risk" ✅[^risk] | Political negotiation between release speed and stability | `software-engineering/operations-and-observability.md` |
| Four golden signals | Latency, traffic, errors and saturation: the four metrics to measure if only four are possible ✅[^mon] | *Site Reliability Engineering*, chapter "Monitoring Distributed Systems" ✅[^mon] | Dashboards full of metrics that miss user-facing problems | `software-engineering/operations-and-observability.md` |

### Learn

| Term | Definition | Origin (who, year, primary source) | Problem it solves | Deeper doc |
|---|---|---|---|---|
| Blameless postmortem | A written record of an incident, its impact, actions, root causes and follow-ups, focused on contributing causes without indicting a person or team ✅[^pm] | *Site Reliability Engineering*, chapter by John Lunney and Sue Lueder, which calls it a tenet of SRE culture ✅[^pm] | Incidents repeat because people hide mistakes | `software-engineering/operations-and-observability.md` |
| Retrospective | The team regularly reflects on how to become more effective and adjusts ✅[^aaretro]; Scrum's Sprint Retrospective plans ways to increase quality and effectiveness ✅[^scrum] | Cockburn's "reflection workshop" and an Agile Manifesto principle, 2001; the term "Project Retrospectives" from Norm Kerth's 2001 book ✅[^aaretro] | Teams repeat the same process problems | — |
| DORA (DevOps Research and Assessment) metrics | Five software delivery metrics: change lead time, deployment frequency and failed deployment recovery time (throughput); change fail rate and deployment rework rate (instability) ✅[^dorakeys] | DORA research program: research from 2014, four key metrics in 2015 ✅[^dorares], since grown to five ✅[^dorakeys] | No shared, evidence-based measure of delivery performance | `software-engineering/delivery-release-and-configuration.md` |

## Lookup notes
- **Abbreviation clashes.** The Agile Alliance glossary lists "Story Test Driven Development (SDD)" as another name for ATDD ✅[^aaatdd]; in this doc SDD always means spec-driven development. "CD" can mean continuous delivery (able to deploy at any time, may choose not to) or continuous deployment (every change goes to production automatically) ✅[^fcd]: spell it out.
- **Near-synonyms.** The same glossary says ATDD is also called Specification by Example or BDD ✅[^aaatdd], and that BDD is also referred to as Specification by Example ✅[^aabdd]. Three Amigos is also called a story kick-off huddle or the Triad ✅[^aathree]. Mob programming is also called software teaming on its originator's site ✅[^zuill].
- **Three Amigos origin.** Dinwiddie's 2009 post says the term was borrowed "from my friends" at a client ✅[^dinw] (Rank 6), so the glossary's "originally used" means the earliest written use it found, not the coinage.
- **DoR is not in the Scrum Guide.** The 2020 guide defines a Definition of Done but no Definition of Ready; it only says items that can be Done within one Sprint are "deemed ready for selection" ✅[^scrum]. Critique: a DoR that demands everything be finished first works as a gate and pushes a team toward a sequential, stage-gate process ✅[^cohn] (Rank 6). Done and ready items are also called "DONE-done" and "READY-ready" ✅[^aador].
- **KISS origin.** Only Wikipedia was found: it says the principle was first noted by the U.S. Navy in 1960 and that the acronym was "reportedly coined" by aircraft engineer Kelly Johnson ✅[^wkiss] (Rank 5). No primary source was opened, so the Catalog keeps it unverified.
- **CI and Grady Booch.** Wikipedia says Booch first proposed the term in 1991, without integrating several times a day ✅[^wci] (Rank 5). The Agile Alliance glossary (Rank 3) only says the phrase was in use by 1993 ✅[^aaci], and Fowler says CI was originally developed as part of XP ✅[^fci]; the Catalog follows the Rank 3 source. On the date of Fowler's article, the glossary says 2000 ✅[^aaci] while Fowler writes that he originally wrote it in 2001 ✅[^fci].
- **SOLID acronym.** Wikipedia says Martin introduced the principles in his 2000 paper "Design Principles and Design Patterns" and that Michael Feathers coined the acronym around 2004 ✅[^wsolid] (Rank 5). Martin's own page dates the first glimmer to March 1995 ✅[^ood] (Rank 1), which the Catalog uses.
- **Refactoring etymology.** The glossary (Rank 3) says Opdyke coined the term in 1990 and that *Thinking Forth* (1984) described "factoring" ✅[^aarefac]. Fowler (Rank 4) writes that the people he asked had no idea where the term came from, that Opdyke recalled a "Software Refactory" pun, and that *Thinking Forth* is the first known printed mention of the word ✅[^etym]. The Catalog follows the Rank 3 source.
- **DDD date.** Evans' own DDD Reference calls it his "2004 book" ✅[^dddpage]; the Agile Alliance glossary says the term was coined in 2003 ✅[^aaul]. The Catalog uses the Rank 1 source.
- **Continuous deployment.** An early public write-up is Timothy Fitz's 2009 post on deploying many times a day ✅[^fitz] (Rank 6); it describes a team already practising it and does not claim the term.
- **Characterization tests.** Michael Feathers' own 2016 post describes writing tests to describe what existing code actually does ✅[^feathers] (Rank 6: the page itself does not show that he coined the term).
- **YAGNI write-up.** Ron Jeffries' "You're NOT gonna need it!" is dated 4 April 1998 ✅[^jeffyagni] (Rank 1 as an XP co-founder's early write-up of the rule; the page does not claim the coinage).
- **Connextra template.** The Agile Alliance glossary dates the role-feature-benefit template ("As a … I want … so that …") to 2001 ✅[^aastory]; the common name "Connextra template" and its attribution are ⚠️ unverified.
- **Strangler Fig naming.** The original post was titled "Strangler Application"; Fowler later stressed the botanical name because "strangler" alone carried violent connotations ✅[^strangler].
- **Pair programming lore.** Stories of famous programmers pairing are, in the glossary's words, "sometimes hard to substantiate" ✅[^aapair].
- **DORA metric changes.** DORA moved from the original four keys to five metrics, for example replacing MTTR (mean time to restore) ✅[^dorakeys]; check which set a source uses.
- **Vertical slice vs vertical slice architecture.** A vertical slice of a story (this catalog) is a planning cut; vertical slice architecture is a way to organise code (`software-design/architecture-styles/vertical-slice-architecture.md`).
- **Spike vs walking skeleton.** A spike is time-boxed research to make a story estimable ✅[^aaxp]; a walking skeleton is a minimal end-to-end system that keeps evolving ✅[^skel].
- **Code review origin.** The Fagan inspection paper's publisher page returned no content to an automated fetch, so the 1976 origin stays unverified in the Catalog.

## Takeaways
- Look up the term's stage table, then open the Deeper doc; rows are one line by design.
- When a doc, prompt or rule names who invented a practice, cite a Rank 1–4 source or mark it unverified; KISS, Three Amigos and "CI coined by Booch" are popular attributions that rest on weaker sources. [rule-candidate]
- Spell out SDD and CD at first use in any spec or prompt: each has two common meanings. [rule-candidate]
- DoD is defined by the Scrum Guide 2020; DoR is a later community addition and can turn into a stage gate.
- Keep "vertical slice" (a story cut) apart from "vertical slice architecture" (code organisation).

## Verification status
- Verified: 183 claims (✅) · Unverified: 10 claims (⚠️) · Last verified: 2026-12-08

## References
- [Introducing BDD](https://dannorth.net/blog/introducing-bdd/) — Dan North, 2006. Rank 1. Backs: Catalog (BDD). [^north]
- [INVEST in Good Stories, and SMART Tasks](https://xp123.com/articles/invest-in-good-stories-and-smart-tasks/) — Bill Wake, 2003. Rank 1. Backs: Catalog (INVEST, vertical slice). [^wake]
- [Twenty Ways to Split Stories](https://xp123.com/articles/twenty-ways-to-split-stories/) — Bill Wake, 2005. Rank 1. Backs: Catalog (story splitting, spike). [^wake20]
- [Introducing Example Mapping](https://cucumber.io/blog/bdd/example-mapping-introduction/) — Matt Wynne, Cucumber, 2015. Rank 1. Backs: Catalog (Example Mapping). [^wynne]
- [Gherkin Reference](https://cucumber.io/docs/gherkin/reference/) — Cucumber, living. Rank 1. Backs: Catalog (Gherkin). [^gherkin]
- [The new user story backlog is a map](https://jpattonassociates.com/the-new-backlog/) — Jeff Patton, 2008. Rank 1. Backs: Catalog (story mapping). [^patton]
- [Introducing Event Storming](https://ziobrando.blogspot.com/2013/11/introducing-event-storming.html) — Alberto Brandolini, 2013. Rank 1. Backs: Catalog (Event Storming). [^brando]
- [Specification by Example (book page)](https://gojko.net/books/specification-by-example/) — Gojko Adzic, 2011. Rank 1. Backs: Catalog (Specification by Example). [^gojko]
- [SpecificationByExample](https://martinfowler.com/bliki/SpecificationByExample.html) — Martin Fowler, 2004. Rank 1. Backs: Catalog (Specification by Example). [^fowlersbe]
- [Strangler Fig](https://martinfowler.com/bliki/StranglerFigApplication.html) — Martin Fowler, 2024 rewrite of a 2004 post. Rank 1. Backs: Catalog (Strangler Fig), Lookup notes. [^strangler]
- [The Humanizing Work Guide to Splitting User Stories](https://www.humanizingwork.com/the-humanizing-work-guide-to-splitting-user-stories/) — Richard Lawrence and Humanizing Work, living. Rank 1. Backs: Catalog (story splitting, spike). [^lawrence]
- [Essential XP: Card, Conversation, Confirmation](https://ronjeffries.com/xprog/articles/expcardconversationconfirmation/) — Ron Jeffries, 2001. Rank 1. Backs: Catalog (three C's). [^ccc]
- [You're NOT gonna need it!](https://ronjeffries.com/xprog/articles/practices/pracnotneed/) — Ron Jeffries, 1998. Rank 1. Backs: Lookup notes. [^jeffyagni]
- [The Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary, Scope, Catalog (DoD, retrospective), Lookup notes. [^scrum]
- [Walking skeleton (archived page)](https://web.archive.org/web/20150213112042/http://alistair.cockburn.us/Walking+skeleton) — Alistair Cockburn, archived 2015. Rank 1. Backs: Catalog (walking skeleton), Lookup notes. [^skel]
- [Hexagonal architecture: the original 2005 article](https://alistair.cockburn.us/hexagonal-architecture/) — Alistair Cockburn, 2005. Rank 1. Backs: Catalog (hexagonal architecture). [^hex]
- [The Principles of OOD](http://butunclebob.com/ArticleS.UncleBob.PrinciplesOfOod) — Robert C. Martin, living. Rank 1. Backs: Catalog (SOLID), Lookup notes. [^ood]
- [Design by Contract article, IEEE Computer, October 1992 (PDF)](https://se.inf.ethz.ch/~meyer/publications/computer/contract.pdf) — Bertrand Meyer, 1992. Rank 1. Backs: Catalog (Design by Contract). [^meyer]
- [DDD Reference (PDF)](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) — Eric Evans, 2015. Rank 1. Backs: Catalog (ubiquitous language, bounded context). [^dddref]
- [DDD Reference (page)](https://www.domainlanguage.com/ddd/reference/) — Eric Evans / Domain Language, living. Rank 1. Backs: Summary, Catalog (ubiquitous language, bounded context), Lookup notes. [^dddpage]
- [EARS: Easy Approach to Requirements Syntax](https://alistairmavin.com/ears/) — Alistair Mavin, living. Rank 1. Backs: Catalog (EARS). [^ears]
- [Spec Kit](https://github.com/github/spec-kit) — GitHub, living. Rank 1. Backs: Catalog (SDD). [^speckit]
- [Pragmatic Programmer Tips](https://pragprog.com/tips/) — Andy Hunt and Dave Thomas / The Pragmatic Bookshelf, living. Rank 1. Backs: Catalog (DRY, tracer bullet). [^tips]
- [The Pragmatic Programmer, 20th Anniversary Edition](https://pragprog.com/titles/tpp20/the-pragmatic-programmer-20th-anniversary-edition/) — The Pragmatic Bookshelf, living. Rank 1. Backs: Catalog (DRY, tracer bullet). [^tpp]
- [Mob Programming](https://mobprogramming.org/) — Woody Zuill, living. Rank 1. Backs: Catalog (mob programming). [^mob]
- [Woody Zuill](https://woodyzuill.com/) — Woody Zuill, living. Rank 1. Backs: Lookup notes. [^zuill]
- [Shift-Left Testing (archived)](https://web.archive.org/web/20150106145542/http://www.drdobbs.com:80/shift-left-testing/184404768) — Larry Smith, Dr. Dobb's, 2001. Rank 1. Backs: Catalog (shift-left). [^smith]
- [Pervasive security](https://dora.dev/capabilities/pervasive-security/) — DORA, living. Rank 1. Backs: Catalog (shift-left). [^dorasec]
- [Trunk-based development](https://dora.dev/capabilities/trunk-based-development/) — DORA, living. Rank 1. Backs: Catalog (trunk-based development). [^doratbd]
- [Working in small batches](https://dora.dev/capabilities/working-in-small-batches/) — DORA, living. Rank 1. Backs: Catalog (small batches). [^dorasb]
- [DORA's software delivery performance metrics](https://dora.dev/guides/dora-metrics-four-keys/) — DORA, living. Rank 1. Backs: Scope, Catalog (DORA metrics), Lookup notes. [^dorakeys]
- [DORA research program](https://dora.dev/research/) — DORA, living. Rank 1. Backs: Catalog (DORA metrics). [^dorares]
- [Continuous Delivery](https://continuousdelivery.com/) — Jez Humble, living. Rank 1. Backs: Catalog (continuous delivery). [^cdcom]
- [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) — Conventional Commits, living. Rank 1. Backs: Scope, Catalog (Conventional Commits). [^cc]
- [Semantic Versioning 2.0.0](https://semver.org/) — Tom Preston-Werner, living. Rank 1. Backs: Scope, Catalog (SemVer). [^semver]
- [Code review: Introduction](https://google.github.io/eng-practices/review/) — Google Engineering Practices, living. Rank 1. Backs: Catalog (code review). [^gcr]
- [Pact docs: introduction](https://docs.pact.io/) — Pact Foundation, living. Rank 1. Backs: Catalog (contract testing). [^pact]
- [Stryker: what is mutation testing?](https://stryker-mutator.io/docs/) — Stryker Mutator, living. Rank 1. Backs: Catalog (mutation testing). [^stryker]
- [Threat Modeling Manifesto](https://www.threatmodelingmanifesto.org/) — Threat Modeling Manifesto working group, living. Rank 1. Backs: Catalog (threat modelling). [^tmm]
- [Site Reliability Engineering, ch. 4: Service Level Objectives](https://sre.google/sre-book/service-level-objectives/) — Chris Jones, John Wilkes, Niall Murphy; O'Reilly web edition, 2017. Rank 1. Backs: Catalog (SLI, SLO). [^slo]
- [Site Reliability Engineering, ch. 3: Embracing Risk](https://sre.google/sre-book/embracing-risk/) — O'Reilly web edition, 2017. Rank 1. Backs: Catalog (error budget). [^risk]
- [Site Reliability Engineering, ch. 6: Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) — O'Reilly web edition, 2017. Rank 1. Backs: Catalog (four golden signals). [^mon]
- [Site Reliability Engineering, ch. 15: Postmortem Culture](https://sre.google/sre-book/postmortem-culture/) — John Lunney, Sue Lueder; O'Reilly web edition, 2017. Rank 1. Backs: Summary, Catalog (blameless postmortem). [^pm]
- [QuickCheck: A Lightweight Tool for Random Testing of Haskell Programs (PDF)](https://www.cs.tufts.edu/~nr/cs257/archive/john-hughes/quick.pdf) — Koen Claessen and John Hughes, ICFP 2000. Rank 2. Backs: Catalog (property-based testing). [^quick]
- [An Analysis and Survey of the Development of Mutation Testing (PDF)](http://crest.cs.ucl.ac.uk/fileadmin/crest/sebasepaper/JiaH10.pdf) — Yue Jia and Mark Harman, IEEE Transactions on Software Engineering, accepted 2010. Rank 2. Backs: Catalog (mutation testing). [^jia]
- [Agile Glossary: TDD](https://agilealliance.org/glossary/tdd/) — Agile Alliance, living. Rank 3. Backs: Catalog (TDD). [^aatdd]
- [Agile Glossary: Acceptance Test Driven Development](https://agilealliance.org/glossary/atdd/) — Agile Alliance, living. Rank 3. Backs: Catalog (ATDD), Lookup notes. [^aaatdd]
- [Agile Glossary: BDD](https://agilealliance.org/glossary/bdd/) — Agile Alliance, living. Rank 3. Backs: Catalog (BDD, Gherkin), Lookup notes. [^aabdd]
- [Agile Glossary: Three Amigos](https://agilealliance.org/glossary/three-amigos/) — Agile Alliance, living. Rank 3. Backs: Catalog (Three Amigos), Lookup notes. [^aathree]
- [Agile Glossary: Story Mapping](https://agilealliance.org/glossary/story-mapping/) — Agile Alliance, living. Rank 3. Backs: Catalog (story mapping). [^aamap]
- [Agile Glossary: Ubiquitous Language](https://agilealliance.org/glossary/ubiquitous-language/) — Agile Alliance, living. Rank 3. Backs: Catalog (ubiquitous language), Lookup notes. [^aaul]
- [Agile Glossary: User Stories](https://agilealliance.org/glossary/user-stories/) — Agile Alliance, living. Rank 3. Backs: Catalog (user story), Lookup notes. [^aastory]
- [Agile Glossary: The Three C's](https://agilealliance.org/glossary/three-cs/) — Agile Alliance, living. Rank 3. Backs: Catalog (three C's). [^aathreecs]
- [Agile Glossary: INVEST](https://agilealliance.org/glossary/invest/) — Agile Alliance, living. Rank 3. Backs: Catalog (INVEST, vertical slice). [^aainvest]
- [Agile Glossary: Story Splitting](https://agilealliance.org/glossary/story-splitting/) — Agile Alliance, living. Rank 3. Backs: Catalog (story splitting). [^aasplit]
- [Agile Glossary: Definition of Ready](https://agilealliance.org/glossary/definition-of-ready/) — Agile Alliance, living. Rank 3. Backs: Catalog (DoR), Lookup notes. [^aador]
- [Agile Glossary: Definition of Done](https://agilealliance.org/glossary/definition-of-done/) — Agile Alliance, living. Rank 3. Backs: Catalog (DoD). [^aadod]
- [Agile Glossary: Kanban](https://agilealliance.org/glossary/kanban/) — Agile Alliance, living. Rank 3. Backs: Catalog (WIP limits). [^aakanban]
- [Agile Glossary: Extreme Programming](https://agilealliance.org/glossary/xp/) — Agile Alliance, living. Rank 3. Backs: Summary, Catalog (XP, spike, small releases), Lookup notes. [^aaxp]
- [Agile Glossary: Simple Design](https://agilealliance.org/glossary/simple-design/) — Agile Alliance, living. Rank 3. Backs: Catalog (YAGNI, simple design). [^aasimple]
- [Agile Glossary: Pair Programming](https://agilealliance.org/glossary/pair-programming/) — Agile Alliance, living. Rank 3. Backs: Catalog (pair programming), Lookup notes. [^aapair]
- [Agile Glossary: Mob Programming](https://agilealliance.org/glossary/mob-programming/) — Agile Alliance, living. Rank 3. Backs: Catalog (mob programming). [^aamob]
- [Agile Glossary: Refactoring](https://agilealliance.org/glossary/refactoring/) — Agile Alliance, living. Rank 3. Backs: Catalog (refactoring), Lookup notes. [^aarefac]
- [Agile Glossary: Collective Code Ownership](https://agilealliance.org/glossary/collective-ownership/) — Agile Alliance, living. Rank 3. Backs: Catalog (collective code ownership). [^aaowner]
- [Agile Glossary: Frequent Releases](https://agilealliance.org/glossary/frequent-releases/) — Agile Alliance, living. Rank 3. Backs: Catalog (small releases). [^aarelease]
- [Agile Glossary: Continuous Integration](https://agilealliance.org/glossary/continuous-integration/) — Agile Alliance, living. Rank 3. Backs: Catalog (CI), Lookup notes. [^aaci]
- [Agile Glossary: Retrospective](https://agilealliance.org/glossary/heartbeat-retrospective/) — Agile Alliance, living. Rank 3. Backs: Catalog (retrospective). [^aaretro]
- [Refactoring](https://refactoring.com/) — Martin Fowler, living. Rank 3. Backs: Catalog (refactoring). [^refcom]
- [Spec-driven development with AI: Get started with a new open source toolkit](https://github.blog/ai-and-ml/generative-ai/spec-driven-development-with-ai-get-started-with-a-new-open-source-toolkit/) — Den Delimarsky, GitHub Blog, 2025. Rank 4. Backs: Catalog (SDD). [^ghblog]
- [Continuous Integration](https://martinfowler.com/articles/continuousIntegration.html) — Martin Fowler, 2001, revised 2024. Rank 4. Backs: Catalog (CI), Lookup notes. [^fci]
- [BeckDesignRules](https://martinfowler.com/bliki/BeckDesignRules.html) — Martin Fowler, 2015. Rank 4. Backs: Catalog (simple design). [^beckrules]
- [Yagni](https://martinfowler.com/bliki/Yagni.html) — Martin Fowler, 2015. Rank 4. Backs: Catalog (YAGNI). [^fyagni]
- [Feature Toggles (aka Feature Flags)](https://martinfowler.com/articles/feature-toggles.html) — Pete Hodgson on martinfowler.com, 2017. Rank 4. Backs: Catalog (feature flags). [^toggles]
- [Consumer-Driven Contracts: A Service Evolution Pattern](https://martinfowler.com/articles/consumerDrivenContracts.html) — Ian Robinson on martinfowler.com, 2006. Rank 4. Backs: Catalog (contract testing). [^cdc]
- [ContinuousDelivery](https://martinfowler.com/bliki/ContinuousDelivery.html) — Martin Fowler, 2013. Rank 4. Backs: Catalog (continuous delivery, continuous deployment), Lookup notes. [^fcd]
- [EtymologyOfRefactoring](https://martinfowler.com/bliki/EtymologyOfRefactoring.html) — Martin Fowler, 2003. Rank 4. Backs: Lookup notes. [^etym]
- [KISS principle](https://en.wikipedia.org/wiki/KISS_principle) — Wikipedia, living. Rank 5. Backs: Summary, Lookup notes. [^wkiss]
- [Continuous integration](https://en.wikipedia.org/wiki/Continuous_integration) — Wikipedia, living. Rank 5. Backs: Summary, Lookup notes. [^wci]
- [SOLID](https://en.wikipedia.org/wiki/SOLID) — Wikipedia, living. Rank 5. Backs: Lookup notes. [^wsolid]
- [If you don't automate acceptance tests?](https://blog.gdinwiddie.com/2009/06/17/if-you-dont-automate-acceptance-tests/) — George Dinwiddie, 2009. Rank 6. Backs: Lookup notes. [^dinw]
- [Definition of Ready: What It Is and Why It's Dangerous](https://www.mountaingoatsoftware.com/blog/the-dangers-of-a-definition-of-ready) — Mike Cohn, living. Rank 6. Backs: Lookup notes. [^cohn]
- [Continuous Deployment at IMVU: Doing the impossible fifty times a day](https://timothyfitz.com/2009/02/10/continuous-deployment-at-imvu-doing-the-impossible-fifty-times-a-day/) — Timothy Fitz, 2009. Rank 6. Backs: Lookup notes. [^fitz]
- [Characterization Testing](https://michaelfeathers.silvrback.com/characterization-testing) — Michael Feathers, 2016. Rank 6. Backs: Lookup notes. [^feathers]

## Related
- `software-engineering/discovery-and-specification-practices.md` — BDD, Example Mapping, Three Amigos, Specification by Example, ATDD, story mapping and Event Storming in depth, with roles and spec artifacts
- `software-engineering/planning-and-slicing-practices.md` — user stories, INVEST, splitting, walking skeleton, spikes, DoR and DoD as gates, small batches and WIP limits
- `software-engineering/design-and-code-craft-practices.md` — XP practices, simple design, refactoring, SOLID and YAGNI with their critiques, pairing and mobbing as agent work
- `software-engineering/test-strategy.md` — TDD, test levels, contract and mutation testing
- `software-engineering/testable-requirements.md` — EARS, Gherkin and requirement tracing
- `software-engineering/delivery-release-and-configuration.md` — trunk-based development, CI gate, feature flags, DORA metrics
- `software-engineering/operations-and-observability.md` — SLIs, SLOs, error budgets, postmortems

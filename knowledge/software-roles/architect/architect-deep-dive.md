---
schema: deep-dive/v1
topic: software-roles/architect
status: verified
applies-to: ["ISO/IEC/IEEE 42010:2011 as summarized on iso-architecture.org (2022 edition: change summary only)", "UK Government Digital and Data Profession Capability Framework (DDaT), role pages read 2026-12-08", "C4 model and arc42 as published 2026-12", "SEI ATAM collection page as of 2026-12", "sources read 2026-12-08"]
last-updated: 2026-12-08
last-verified: 2026-12-08
synthesized-into:
  - { path: software-roles/architect/role-and-accountabilities.md, on: 2026-12-09 }
  - { path: software-roles/architect/skills-by-level.md, on: 2026-12-09 }
  - { path: software-roles/architect/practices-and-artifacts.md, on: 2026-12-09 }
  - { path: software-roles/architect/record-an-architecture-decision.md, on: 2026-12-09 }
tags: [software-architect, roles, iso-42010, architecture-description, ddat, adr, c4, arc42, atam, quality-attributes, fitness-functions, misconceptions]
ranked-sources: true
---

# The software architect role: vocabulary, kinds, accountabilities, practices and misconceptions

## Summary
**TL;DR:** An architect makes and explains the decisions that shape a system, the ones that are costly to change. Every system has an architecture, whether or not anyone writes it down. ISO/IEC/IEEE 42010 gives the words for describing an architecture: stakeholder, concern, viewpoint, view and rationale. The UK Government's DDaT framework defines enterprise, solution and technical architects, each with role levels and skill levels. The practices covered here are architecture decision records (ADRs), C4 diagrams, the arc42 template, quality-attribute scenarios evaluated with the SEI's ATAM, and fitness functions. The sources refute three common beliefs: that architects work in an ivory tower, that architecture is the same as diagrams, and that all of it must be decided up front.

**Use this when:** you need to define what an architect is accountable for, compare architect kinds and levels, choose how to record and evaluate architecture decisions, or answer one of the three misconceptions with sources.

**Depth:** the ISO/IEC/IEEE 42010:2011 terms and what the standard asks of an architecture description, read from the standard's own website (the standard's text, in either edition, was not read). The DDaT enterprise, solution and technical architect roles, with the technical architect's six skills at each of its five levels. Nygard's ADR format and a cloud vendor's ADR review process. C4 levels and arc42 sections. The nine ATAM steps and one published ATAM case with numbers. The definition of a fitness function. Three misconceptions and four disagreements between sources. Not covered: architecture styles and DDD (see Related), the data, security, network, business and information architect roles beyond their names, ISO/IEC 25010, and one company's job ladder.

Abbreviations used throughout:
- **AD** = architecture description;
- **ADR** = architecture decision record;
- **DDaT** = the UK Government Digital and Data Profession Capability Framework (the abbreviation its web address uses);
- **SEI** = Software Engineering Institute, Carnegie Mellon University;
- **ATAM** = Architecture Tradeoff Analysis Method;
- **C4** = context, containers, components, code.

## 1. Mental model

**The problem.** 42010's 2011 definition of the architecture of a system is: "fundamental concepts or properties of a system in its environment embodied in its elements, relationships, and in the principles of its design and evolution". The phrase "concepts or properties" was chosen to stress that a system can have an architecture even if that architecture is not written down ✅[^iso-cm].

**The analogy.** A building architect separates the architecture they have in mind from the sketches, drawings and blueprints they use to convey it. In the same way, the architecture of a system is separate from the artifacts that document it, which together are called the architecture description ✅[^iso-ads]. Concrete example: one system can have a C4 container diagram, an arc42 document and a folder of ADRs. Each of these is part of a description of the architecture, and none of them is the architecture itself.

**The thesis.** Synthesis (this doc): read together, the sources below give the architect four duties:
- picking out the stakeholders and their concerns;
- making the decisions that matter;
- checking the architecture against quality goals;
- communicating all of it.

Under 42010, the architect is responsible for identifying and selecting the stakeholders, concerns and viewpoints, and for constructing the architecture views, "in association with the stakeholders" ✅[^iso-faq]. DDaT says a technical architect "provides technical leadership and architectural design" ✅[^ddat-ta].

**Scope.** This doc covers the role: its vocabulary, its kinds and levels, its accountabilities, its practices and the misconceptions about it. It does not cover how to structure the code inside one deployable unit (hexagonal, clean or onion architecture) or domain-driven design. Those are in `software-design/` (see Related).

## 2. Concept architecture

### 2.1 The 42010 vocabulary (2011 edition)

These definitions come from the conceptual model page on the standard's website, which describes the 2011 edition. The text of the standard itself was not read. The whole table is from that page ✅[^iso-cm].

| Term | Definition (2011) | Example from the source |
|---|---|---|
| Architecture description (AD) | A work product that expresses the architecture of a system of interest. It may be a document, a set of models, a model repository or some other form; the standard does not define the format | — |
| Stakeholder | An individual, group or organization holding concerns for the system of interest | client, owner, user, maintainer, auditor, certification authority, architect |
| Concern | Any interest in the system. The term comes from "separation of concerns", coined by Edsger Dijkstra | purpose, functionality, cost, safety, interoperability |
| Architecture viewpoint | A set of conventions for constructing, interpreting, using and analyzing one type of architecture view. It includes model kinds, languages and notations, modeling methods and analytic techniques to frame a specific set of concerns | operational, logical, deployment, information |
| Architecture view | Expresses the architecture from the perspective of one or more stakeholders to address specific concerns, using its viewpoint's conventions. It consists of one or more architecture models | — |
| Model kind | Defines the conventions for one type of architecture model | — |
| Correspondence | A relation between AD elements, within one AD or between ADs. Correspondence rules can govern correspondences | — |
| Architecture rationale | Records the explanation, justification or reasoning about architecture decisions made and the alternatives not chosen | — |
| Architecture framework | Establishes a common practice for creating, interpreting, analyzing and using ADs in a particular domain or stakeholder community | MODAF, TOGAF, Kruchten's 4+1 View Model, RM-ODP |

**The 2022 edition.** The second edition was jointly published by ISO and IEEE on 30 November 2022. The website says it will update its FAQ and AD templates for it ✅[^iso-home]. So the FAQ and requirements pages cited here describe the 2011 edition. The website's summary of the 2022 changes ✅[^iso-cm]:
- the subject of an AD is generalized from "system of interest" to "entity of interest";
- "architecture model" becomes "view component";
- *stakeholder perspectives* are new, to group concerns;
- *architecture aspects* are new: characteristics of the entity of interest that are reflected in views.

The standard can be obtained from ISO or from IEEE ✅[^iso-faq]. Two companion standards were published in July 2019: ISO/IEC/IEEE 42020 (architecture processes) and ISO/IEC/IEEE 42030 (architecture evaluation framework) ✅[^iso-home].

### 2.2 Kinds of architect (DDaT)

The DDaT architecture role group lists eight roles: business, data, enterprise, information, network, security, solution and technical architect ✅[^ddat-sa]. None of them is called "software architect". The three kinds this doc covers:

| Kind | What it does | Role levels |
|---|---|---|
| Enterprise architect | Leaders who work across different levels within an organisation to "translate the business strategy into business change and technical delivery". They own the enterprise architecture vision, strategy and roadmaps, including 'as is', 'to be' and transitional states. They take a strategic view across all architectural domains and establish architectural principles, policies and standards | 4, from enterprise architect to principal enterprise architect ✅[^ddat-ea] |
| Solution architect | Designs solutions for problems that affect the organisation. Duties include ensuring the problem and desired outcomes are properly defined, designing and documenting solutions so the organisation can implement them, and complying with standards and governance | 5, from associate to principal solution architect ✅[^ddat-sa] |
| Technical architect | Provides technical leadership and architectural design | 5, from associate to principal technical architect ✅[^ddat-ta] |

How the three share skills, per the solution architect page ✅[^ddat-sa]:
- The technical architect shares six skills with the solution architect: architect for the whole context, architecture communication, community collaboration, making architectural decisions, strategy design, and technical design throughout the life cycle.
- The enterprise architect shares five of these. It lacks technical design throughout the life cycle and adds commercial perspective and problem definition and shaping.

### 2.3 Artifacts and how they relate

- **C4 model.** A set of hierarchical abstractions (software systems, containers, components and code) and matching diagrams (system context, containers, components and code), plus three supporting diagrams (system landscape, dynamic and deployment). It is independent of notation and of tooling ✅[^c4]. A C4 *container* is "Not Docker!": it is an application or a data store, something that must be running for the overall system to work ✅[^c4-container].
- **arc42.** A template of twelve sections that answers what to document and communicate about an architecture and how, and that can be tailored to a team's needs. Section 9 holds architectural decisions, section 10 quality requirements (a quality tree and quality scenarios) and section 11 risks and technical debt ✅[^arc42].
- **ADR.** A short text file that records a single decision and the forces it answers ✅[^nygard].
- **Quality attributes** are "the properties of a system that stakeholders use to judge its quality" ✅[^skao].

How these map onto 42010 (this doc's own reading, not a claim from any source): a C4 diagram or an arc42 view section plays the part of a 42010 view, and an ADR is one form of architecture rationale.

## 3. How it works

### 3.1 From concerns to views: what 42010 asks of an AD

The standard's website gives an informal overview of the Clause 5 requirements, and points to the standard's text for the actual wording. Steps 1 to 5 below are from that overview ✅[^iso-ads]:

1. The AD identifies the system of interest, and includes the results of any architecture evaluations done on this architecture.
2. **Stakeholders.** The AD identifies the stakeholders whose concerns are fundamental to the architecture. The following are to be considered and included when applicable: users, operators, acquirers, owners, suppliers, developers, builders and maintainers of the system.
3. **Concerns.** The following are to be considered and included when applicable:
   - the system's purposes;
   - the suitability of the architecture for achieving them;
   - the feasibility of constructing and deploying the system;
   - its potential risks and impacts to stakeholders throughout its life cycle;
   - maintainability and evolvability.
4. **Viewpoints.** Each identified concern must be framed by at least one viewpoint. Each viewpoint is specified by the concerns it frames, the stakeholders interested in it and the model kinds it uses.
5. **Views.** The AD includes exactly one view for each viewpoint used, called the view's governing viewpoint. Each view holds models that address all the concerns its viewpoint frames and that cover the whole system from that viewpoint. It also records any known issues, such as unresolved issues and known conflicts.
6. **Correspondences and rationale.** In the FAQ's summary, the requirements also cover linking the views with correspondences, recording known inconsistencies between views, and providing rationale for key decisions ✅[^iso-faq].

The standard is process neutral: "It defines what you should have when you claim to have an architecture description; it does not mandate how to produce one". It does not dictate which viewpoints to use, because there is no consensus on which views are important and systems vary widely ✅[^iso-faq].

### 3.2 Recording a decision: Nygard's ADRs and a vendor process

**Which decisions to record.** Nygard keeps records for "architecturally significant" decisions: those that affect the structure, non-functional characteristics, dependencies, interfaces or construction techniques ✅[^nygard].

**How Nygard keeps them** ✅[^nygard]:
- in the project repository under `doc/arch/adr-NNN.md`;
- in a lightweight text format such as Markdown;
- numbered sequentially and monotonically, never reusing a number;
- a reversed decision stays in place and is marked superseded.

The consequences of one ADR are very likely to become the context for later ADRs.

**A review process (AWS Prescriptive Guidance)** ✅[^aws-adr]:
1. The ADR owner provides the ADR in the Proposed state.
2. The review meeting starts with a dedicated slot to read the ADR. On average, 10 to 15 minutes should be enough.
3. The team accepts the ADR, asks for rework, or rejects it. A rejected ADR gets a reason "to prevent future discussions on the same topic". An approved ADR gets a timestamp, version and list of stakeholders, and becomes Accepted.

Once accepted, an ADR is immutable. A different decision needs a new ADR, which supersedes the old one when it is accepted. In code review, a reviewer who finds a change that violates an ADR asks the author to update the code and shares a link to the ADR ✅[^aws-adr].

### 3.3 Evaluating an architecture against quality goals: ATAM

ATAM is "a method for evaluating software architectures relative to quality attribute goals". Its evaluations expose architectural risks that potentially inhibit the achievement of an organization's business goals. An evaluation typically takes three to four days. It gathers a trained evaluation team, architects, and representatives of the architecture's stakeholders ✅[^sei-atam].

The nine steps ✅[^sei-atam]:
1. Present the ATAM.
2. Present the business drivers.
3. Present the architecture.
4. Identify the architectural approaches. The architect identifies them, but they are not analyzed at this step.
5. Generate the quality attribute utility tree.
6. Analyze the architectural approaches.
7. Brainstorm and prioritize scenarios.
8. Analyze the architectural approaches again with the top-ranked scenarios.
9. Present the results.

In step 5, the quality factors (performance, availability, security, modifiability, usability and so on) are specified down to scenarios, annotated with stimuli and responses, and prioritized. In step 7, the whole stakeholder group votes to prioritize the larger set of scenarios. Analysis identifies risks, non-risks, sensitivity points and tradeoff points. The risks are synthesized into risk themes, each showing how it threatens a business driver ✅[^sei-atam].

### 3.4 Guarding qualities as the system changes: fitness functions

The source's analogy: in evolutionary computing, a fitness function summarizes how close a design solution is to its aims. An architectural fitness function borrows the idea for architectural characteristics. The problem it answers: improving performance with caching might accidentally harm security ✅[^evo].

- **Evolutionary architecture** "supports guided, incremental change across multiple dimensions".
- **Architectural fitness function**: "provides an objective integrity assessment of some architectural characteristic(s)". Fitness functions include existing practices such as testing and metrics, as well as capabilities such as Netflix's Chaos Monkey ✅[^evo].

The framework has three steps, and dimensions and fitness functions are identified both at project inception and as an ongoing concern ✅[^evo]:
1. Identify the important dimensions.
2. Define fitness functions to ensure compliance.
3. Use deployment pipelines and other continuous delivery practices to verify fitness automatically.

## 4. Worked examples

### 4.1 An ADR in Nygard's format

Nygard's post is itself formatted as an ADR. He gives "ADR 1: Deployment on Ruby on Rails 3.0.10" and "ADR 9: LDAP for Multitenant Integration" as example titles ✅[^nygard]. A record therefore has this shape (the five fields in Nygard's order, filled with the reader's own decision):

```markdown
# ADR 9: LDAP for Multitenant Integration

## Context
<the forces at play: technological, political, social, project-local; value-neutral facts>

## Decision
We will …

## Status
Proposed | Accepted | Deprecated | Superseded by ADR <n>

## Consequences
<all consequences: positive, negative and neutral>
```

### 4.2 ATAM at the SKA Observatory, 2018–2019

SEI-authored experience report on the Square Kilometre Array Observatory (SKAO) radio telescope project:

- **What a critical design review is.** A critical design review (CDR) showed that the design of an element was mature enough to proceed to physical construction and software implementation. A CDR with unsatisfactory findings could not be repeated ✅[^skao].
- **The first evaluation.** The ATAM was applied to the Science Data Processor (SDP) software at a pre-CDR review in June 2018. The utility tree held more than 50 scenarios, and the 11 highest-priority ones were analyzed. The findings were 57 risks grouped into 9 risk themes ✅[^skao].
- **One of the scenarios** (Table 2 of the report) ✅[^skao]:

| Quality | Environment | Stimulus | Response | Priority (importance, difficulty) |
|---|---|---|---|---|
| Security | Operations | Unauthorized access is executed on the SDP | Access is detected and root cause analysis information is available to understand and close problem within 1 week | H,H |

- **Outcome.** The SDP team addressed the risks through redesign, improved documentation, and prototypes and experiments. It was then "well prepared to pass the final CDR, which also used the ATAM, in January 2019" ✅[^skao].

### 4.3 Sizing up-front design in practice

Brown's sequence with teams takes "hours/days/weeks", not "weeks/months/years" ✅[^brown-bduf]:
1. Analysis workshops until he can confidently draw a System Context diagram.
2. Design workshops aimed at a Container diagram.
3. A risk identification exercise, such as risk-storming.

## 5. Reference & invariants

### 5.1 42010 conformance (2011, as the FAQ summarizes it)

The standard defines four cases of conformance: architecture description, architecture framework, architecture description language and architecture viewpoint. An AD conforms if it satisfies the "shalls" in Clause 5 ✅[^iso-faq]:
- identifying the stakeholders and their concerns;
- choosing and defining viewpoints that frame those concerns;
- documenting views that each satisfy one of those viewpoints;
- linking the views with correspondences and recording known inconsistencies;
- providing rationale for key decisions.

An architecture framework must specify the concerns, the stakeholders having them, the viewpoints that frame them, and correspondence rules integrating those viewpoints ✅[^iso-faq].

### 5.2 DDaT technical architect: skill level per role level

The skill levels run from Awareness (first of four) through Working (second) and Practitioner (third) to Expert (fourth). The table is read from the technical architect page ✅[^ddat-ta]:

| Skill | Associate | Technical architect | Senior | Lead | Principal |
|---|---|---|---|---|---|
| Architect for the whole context | Awareness | Working | Working | Practitioner | Practitioner |
| Architecture communication | Awareness | Working | Practitioner | Expert | Expert |
| Community collaboration | Awareness | Working | Practitioner | Practitioner | Practitioner |
| Making architectural decisions | Awareness | Working | Working | Practitioner | Expert |
| Strategy design | Awareness | Working | Working | Practitioner | Expert |
| Technical design throughout the life cycle | Working | Working | Practitioner | Expert | Expert |

What each role level is responsible for ✅[^ddat-ta]:
- **Associate:** supports technical architects in putting forward designs, usually under supervision, and works closely with developers when designing solutions.
- **Technical architect:** responsible for the design and build of technical architecture.
- **Senior:** works on large or multiple pieces of work that are complex or risky.
- **Lead:** works with multiple projects or teams, and is responsible for leading technical design, "justifying and communicating design decisions".
- **Principal:** leads at the highest level and is responsible for making sure the strategy is agreed and followed.

What "making architectural decisions" means at two of its levels ✅[^ddat-ta]:
- At Working: "work with others to make architectural design decisions characterised by managed levels of risk and complexity".
- At Expert: "make and guide architectural design decisions characterised by high levels of risk and complexity" and "lead and evolve architectural governance and assurance".

The six skills were added to the role on 31 May 2024. They replaced earlier skills such as 'making and guiding decisions' and 'understanding the whole context' ✅[^ddat-ta].

### 5.3 Nygard's ADR fields and rules

The table and the rules after it are from Nygard's post ✅[^nygard].

| Field | Rule |
|---|---|
| Title | A short noun phrase |
| Context | The forces at play (technological, political, social, project-local), stated in value-neutral language |
| Decision | The response to the forces, "stated in full sentences, with active voice. 'We will …'" |
| Status | "proposed" until stakeholders agree, "accepted" once they do. A decision a later ADR changes or reverses may be marked "deprecated" or "superseded", with a reference to its replacement |
| Consequences | The resulting context. "All consequences should be listed here, not just the 'positive' ones" |

The whole record should be one or two pages long, written "as if it is a conversation with a future developer". The MADR template and a field-by-field comparison are in the spec-driven development deep dive (Related), not repeated here.

### 5.4 C4 and arc42 limits

- You do not need all four C4 levels, only those that add value. The system context and container diagrams are sufficient for most software development teams ✅[^c4-diagrams].
- A JAR file, C# assembly, DLL or module is typically not a container, because those organize code inside an application. A server-side web app that delivers a significant single-page JavaScript app counts as two containers ✅[^c4-container].
- The twelve arc42 sections are listed below. The Building Block View is "usually the most extensive section" ✅[^arc42].
  1. Introduction & Goals
  2. Constraints
  3. Context & Scope
  4. Solution Strategy
  5. Building Block View
  6. Runtime View
  7. Deployment View
  8. Crosscutting Concepts
  9. Architectural Decisions
  10. Quality Requirements
  11. Risks & Technical Debt
  12. Glossary

### 5.5 ATAM outputs and reported benefits

The output is an out-brief presentation and/or a written report. It typically contains the items in the first list, and the SEI lists the benefits in the second ✅[^sei-atam].

Outputs:
- the architectural approaches;
- a utility tree;
- the scenarios;
- quality-attribute-specific questions with their answers;
- risks and non-risks;
- risk themes that threaten the business goals.

Benefits:
- risks identified early in the life cycle;
- more communication among stakeholders;
- clarified quality attribute requirements;
- improved architecture documentation;
- a documented basis for architectural decisions.

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "The architect works in an ivory tower and hands down designs"

- **The belief.** Architects decide how the system is designed and hand that design to developers, without writing software themselves.
- **Why it is wrong.** Hohpe calls the "ivory tower" a well-known architecture department anti-pattern: architects "define how developers should design and build software, without developing any software themselves". Its "cardinal flaw" is that it gives architects no feedback on the effectiveness or the cost of their decisions ✅[^hohpe].
- **The harm.**
  - In Hohpe's example, a system that had to scale was built from components exchanging XML messages. When he pointed out this could be the reason for the performance concerns, he was told it was "an architecture decision and couldn't be changed" ✅[^hohpe].
  - Fowler: designers who no longer code miss changes in fast-moving tools, and "lose the respect of those who do code" ✅[^design-dead].
  - Hohpe again: architects who ride up to the "penthouse" and never come back down hold an attitude "guaranteed to render one's technical skill irrelevant rather quickly" ✅[^hohpe].
- **What to do instead.**
  - Be "directly involved in, and accountable for, project delivery" to get feedback. Hohpe's own team shares on-call duty with project teams for the platforms they built, which he calls ArchOps ✅[^hohpe].
  - In DDaT, even the associate technical architect works closely with developers when designing solutions ✅[^ddat-ta].

### 6.2 Misconception: "Architecture equals diagrams"

- **The belief.** The architecture is the set of boxes-and-lines diagrams. Drawing them is the architect's output.
- **Why it is wrong.**
  - In 42010, a system has an architecture even if nothing is written down ✅[^iso-cm]. An AD can be a document, hypertext or a wiki, a collection of models or a repository ✅[^iso-ads].
  - The standard requires rationale for key decisions, not only views. It leaves the architect to choose viewpoints to fit the concerns ✅[^iso-faq].
- **The harm of diagram-only architecture.**
  - Fowler: comprehensive diagrams are hard to understand, since "comprehensiveness is the enemy of comprehensibility". They take too long to keep up to date and so "fall out of sync with the code" ✅[^design-dead].
  - Nygard: when a decision's rationale is lost, newcomers can only accept it blindly or change it blindly. Too many decisions accepted without understanding make the team "afraid to change anything and the project collapses under its own weight". Blind reversal can damage the project's value without anyone realizing ✅[^nygard].
- **What to do instead.**
  - "Only use diagrams that you can keep up to date without noticeable pain", and throw away those nobody uses ✅[^design-dead].
  - In C4, draw only the levels that add value ✅[^c4-diagrams].
  - Record the decisions and their consequences in ADRs (§3.2, §5.3).

### 6.3 Misconception: "All architecture must be decided up front"

- **The belief.** Every element of the design must be settled before any code is written (big design up front). Brown notes that software architecture has traditionally been associated with exactly this ✅[^brown-bduf].
- **Why it is wrong.**
  - Fowler: "it's impossible to think through all the issues that you need to deal with when you are programming". Flexibility built in for expected volatility "won't help (and can hurt) for unforeseen changes" ✅[^design-dead].
  - Nygard: on agile projects, not all decisions are made at once or when the project begins ✅[^nygard].
- **The harm.** When designers have moved on, programmers start "coding around the design and entropy sets in" ✅[^design-dead].
- **What to do instead.**
  - Brown recommends "some" up front design before coding, then continuous evolutionary design. Stop up-front design once you understand the significant architectural drivers (requirements, quality attributes, constraints), among his other criteria ✅[^brown-bduf].
  - Fowler: early architectural decisions "aren't expected to be set in stone", and the team should have the courage to fix them ✅[^design-dead].
  - Guard the qualities that matter with fitness functions, defined at inception and kept up as the system changes (§3.4).
- **The opposite error.** Brown reports that some teams flipped from big design up front to no design up front. He quotes Dave Thomas: "Big design up front is dumb. Doing no design up front is even dumber." ✅[^brown-bduf]

### 6.4 ⚖️ open conflict: decide significant decisions early, or defer them?

- Fowler (Rank 6): rather than trying to get the right decision now, "put off the decision until later" or make it reversible ✅[^design-dead].
- Brown (Rank 6): up-front design should make sure you have "made and understand the trade-offs associated with the 'significant decisions'" ✅[^brown-bduf].
- Both sources are Rank 6, and no Rank 1 source here settles which to prefer.

### 6.5 ⚖️ open conflict: who makes the architecture decisions?

- Hohpe (Rank 6): empower development teams to make architecture decisions, "within agreed-upon bounds of general principles or a published IT strategy" ✅[^hohpe].
- Fowler (Rank 6): "Instead of an architect who makes all the important decisions, you have a coach that teaches developers to make important decisions." He states no such bounds ✅[^design-dead].
- Same rank, and no Rank 1 source here settles it.

### 6.6 What "architecture" means: a practitioner's definition versus the standard's

- Fowler reports Ralph Johnson's argument that architecture is better seen as "the shared understanding that the expert developers have of the system design". In the same exchange, Johnson argues that architecture is less "the design decisions that need to be made early" than "the decisions you wish you could get right early in a project" ✅[^fowler-arch].
- Fowler warns that a poor architecture is a major contributor to cruft. Software with a lot of cruft is much harder to modify, "leading to features that arrive more slowly and with more defects" ✅[^fowler-arch].
- This is a Rank 6 view. The core sections use the 42010 definition (§1).

### 6.7 ADR conventions differ between sources

Nygard's statuses are proposed, accepted, deprecated and superseded ✅[^nygard]. The AWS process adds a Rejected state with a recorded reason ✅[^aws-adr]. The two do not contradict each other, because each describes its own process:
- Nygard keeps a reversed decision and marks it superseded.
- AWS adds that an accepted ADR becomes immutable, and a changed decision needs a new ADR.

### 6.8 How many parts a quality-attribute scenario has

- The SEI ATAM page annotates utility-tree scenarios only "with stimuli and responses" (Rank 1, §3.3).
- An SEI-authored experience report (Rank 2) gives six parts: source, stimulus, artifact, environment, response and response measure. In that report's words, quality attribute scenarios characterize attributes "in a way that is measurable and verifiable" ✅[^skao].
- The six-part form holds as the fuller one. Besides stimulus and response it names the source, the artifact, the environment and the response measure.

### 6.9 Coverage of the 42010 summary pages

The website's AD requirements page stops at views and does not mention correspondences or rationale. The FAQ lists both among the Clause 5 requirements. The requirements page calls itself an informal overview ✅[^iso-ads]. This is a gap in that page's coverage, not a contradiction, so §3.1 and §5.1 follow the FAQ.

## References
- [ISO/IEC/IEEE 42010 (website home)](http://www.iso-architecture.org/ieee-1471/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: §2.1 second edition, website updates, companion standards. [^iso-home]
- [ISO/IEC/IEEE 42010: Conceptual Model](http://www.iso-architecture.org/42010/cm/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: §1 definition of architecture, §2.1 terms and 2022 changes, §6.2. [^iso-cm]
- [ISO/IEC/IEEE 42010: Architecture Descriptions](http://www.iso-architecture.org/ieee-1471/ads/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: §1 analogy, §3.1 requirements overview, §6.2, §6.9. [^iso-ads]
- [ISO/IEC/IEEE 42010: Frequently Asked Questions](http://www.iso-architecture.org/ieee-1471/faq.html) — ISO/IEC/IEEE 42010 website, 2011. Rank 1. Backs: §1 architect's responsibility, §3.1, §5.1, §6.2. [^iso-faq]
- [Technical architect](https://ddat-capability-framework.service.gov.uk/role/technical-architect) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: §1, §2.2, §5.2, §6.1. [^ddat-ta]
- [Solution architect](https://ddat-capability-framework.service.gov.uk/role/solution-architect) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: §2.2 role list, solution architect, shared skills. [^ddat-sa]
- [Enterprise architect](https://ddat-capability-framework.service.gov.uk/role/enterprise-architect) — UK Government Digital and Data Profession Capability Framework, 2024. Rank 1. Backs: §2.2 enterprise architect. [^ddat-ea]
- [Architecture Tradeoff Analysis Method Collection](https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/) — Carnegie Mellon Software Engineering Institute, living. Rank 1. Backs: §3.3, §5.5, §6.8. [^sei-atam]
- [C4 model](https://c4model.com/) — Simon Brown, living. Rank 1. Backs: §2.3 C4 abstractions and diagrams. [^c4]
- [C4 model: Container](https://c4model.com/abstractions/container) — Simon Brown, living. Rank 1. Backs: §2.3 container, §5.4. [^c4-container]
- [C4 model: Diagrams](https://c4model.com/diagrams) — Simon Brown, living. Rank 1. Backs: §5.4, §6.2. [^c4-diagrams]
- [arc42 Template Overview](https://arc42.org/overview) — Peter Hruschka and Gernot Starke, living. Rank 1. Backs: §2.3, §5.4. [^arc42]
- [Architectural decision record process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: §3.2 review process, §6.7. [^aws-adr]
- [Building Evolutionary Architectures (précis)](https://evolutionaryarchitecture.com/precis.html) — Neal Ford, Rebecca Parsons, Patrick Kua, 2017. Rank 1. Backs: §3.4. [^evo]
- [Architecting Complex, Long-Lived Scientific Software](https://arxiv.org/html/2304.13797) — John Klein et al. (SEI and SKA Observatory), 2023. Rank 2. Backs: §2.3 quality attributes, §4.2, §6.8. [^skao]
- [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) — Michael Nygard (Cognitect), 2011. Rank 4. Backs: §2.3, §3.2, §4.1, §5.3, §6.2, §6.3, §6.7. [^nygard]
- [Software Architecture Guide](https://martinfowler.com/architecture/) — Martin Fowler, 2019. Rank 6. Backs: §6.6. [^fowler-arch]
- [The Architect Elevator — Visiting the upper floors](https://martinfowler.com/articles/architect-elevator.html) — Gregor Hohpe (on martinfowler.com), 2017. Rank 6. Backs: §6.1, §6.5. [^hohpe]
- [Is Design Dead?](https://www.martinfowler.com/articles/designDead.html) — Martin Fowler, 2004. Rank 6. Backs: §6.1, §6.2, §6.3, §6.4, §6.5. [^design-dead]
- [Software architecture isn't about big design up front](https://dev.to/simonbrown/software-architecture-isn-t-about-big-design-up-front-4hol) — Simon Brown (DEV Community), 2020. Rank 6. Backs: §4.3, §6.3, §6.4. [^brown-bduf]

## Related
- [Software delivery roles](../index.md): the other roles and how they divide decisions.
- [Architecture styles](../../software-design/architecture-styles/index.md): hexagonal, clean, onion and vertical-slice architecture, which this doc does not repeat.
- [Domain-driven design](../../software-design/ddd/index.md): bounded contexts and aggregates.
- [Design principles](../../software-design/design-principles/index.md): cohesion, coupling and SOLID.
- [Spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md): §5.6 compares Nygard's ADR with MADR 4.0.0, §5.7 tabulates C4 levels, and §2 places 42010, C4, arc42 and ADRs as artifact layers for coding agents.

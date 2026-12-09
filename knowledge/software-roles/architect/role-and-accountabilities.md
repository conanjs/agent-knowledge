---
schema: knowledge-doc/v1
type: concept
topic: software-roles/architect
status: verified
applies-to: ["ISO/IEC/IEEE 42010:2011 as summarized on iso-architecture.org (2022 edition: change summary only)", "UK Government Digital and Data Profession Capability Framework (DDaT), role pages read 2026-12-08", "SEI ATAM collection page as of 2026-12", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [software-architect, roles, accountability, iso-42010, stakeholders, concerns, quality-attributes, trade-offs, ddat, misconceptions]
derived-from: [software-roles/architect/architect-deep-dive.md]
ranked-sources: true
---

# The software architect: accountabilities, kinds and interfaces

## Summary
**TL;DR:** The architect answers for the decisions that shape a system and for explaining them to the people who care about it. Under ISO/IEC/IEEE 42010 (the international standard for architecture description), picking out the stakeholders, their concerns and the viewpoints, and building the architecture views, "is the responsibility of the architect, in association with the stakeholders" ✅[^iso-faq]. The UK Government's Digital and Data Profession Capability Framework (DDaT) splits the job into enterprise, solution and technical architects, among eight architecture roles, none of them called "software architect" ✅[^ddat-sa].
**Use this when:** you need to state what an architect owns, choose between enterprise, solution and technical architect, place the architect between development teams and stakeholders, or answer "architects sit in an ivory tower", "architecture is the diagrams" or "it must all be decided up front".
**Not this doc:** DDaT role levels and skill levels → [skills-by-level.md](skills-by-level.md); the rules of ADRs, C4, arc42, ATAM and fitness functions → [practices-and-artifacts.md](practices-and-artifacts.md); writing one decision record → [record-an-architecture-decision.md](record-an-architecture-decision.md); architecture styles and domain-driven design (DDD) → [software-design](../../software-design/index.md).

## Problem
Every system has an architecture, whether or not anyone writes it down ✅[^iso-cm]. So the question is never whether a team has an architecture, but whether anyone owns its decisions and their reasons. When the reason behind a past decision is lost, a newcomer has two choices: accept it blindly or change it blindly; each may be fine, the first if the decision is still valid, the second if it needs reversing ✅[^nygard]. Too many decisions accepted without understanding make the team "afraid to change anything", and the project collapses under its own weight; a blind reversal can damage the project's value without anyone noticing ✅[^nygard]. A vague picture of the architect's job also feeds three misreadings (ivory tower, diagrams, everything up front), covered in Edge cases.

## Mental model
**Analogy** (the 42010 website's own): a building architect keeps the architecture they have in mind apart from the sketches, drawings and blueprints they use to convey it; in the same way, a system's architecture is apart from the artifacts that document it, which together form the architecture description ✅[^iso-ads]. The building architect answers to the client for a building that works, not for the drawings; the software architect answers for decisions that meet the stakeholders' concerns, and the description is how they show it.

**Artifact:** an accountability map. Each line is one accountability, the source term it rests on, and the architect's part; How it works below sources each line.

```text
Accountability                       Source term                                  The architect's part
-----------------------------------  -------------------------------------------  ----------------------------------------
Who has a stake, and in what         42010: stakeholder, concern                  identify and select, with the stakeholders
How each concern is shown            42010: viewpoint, view                       choose viewpoints, construct views
Which decisions matter, and why      Nygard: "architecturally significant";       make or guide them; record the rationale
                                       42010: architecture rationale
Whether the qualities are met        ATAM: quality attribute goals, risks,        present the architecture, identify the
                                       sensitivity and tradeoff points              approaches, take the findings back
Whether people understand it         DDaT skill: architecture communication       justify and communicate the decisions
```

Read it by column: the left column is what the architect answers for; the right column is mostly "with", "choose", "guide" and "communicate", because the stakeholders and the team take part in every line.

## How it works
**1. Architecture versus its description.** 42010's 2011 definition of architecture is "fundamental concepts or properties of a system in its environment embodied in its elements, relationships, and in the principles of its design and evolution" ✅[^iso-cm]. An architecture description (AD) is the work product that expresses it, and may be a document, a set of models, a model repository or another form; the standard does not define the format ✅[^iso-cm]. Example: a C4 container diagram, an arc42 document and a folder of decision records are each part of one system's description, and none of them is the architecture.

**2. Stakeholders and concerns.** A stakeholder is an individual, group or organization holding concerns for the system, such as a client, owner, user, maintainer, auditor or the architect; a concern is any interest in the system ✅[^iso-cm]. In the website's informal overview of the standard's requirements, users, operators, acquirers, owners, suppliers, developers, builders and maintainers "are to be considered and included when applicable" ✅[^iso-ads]. So are these concerns: the system's purposes, the architecture's suitability for them, the feasibility of constructing and deploying the system, its risks and impacts on stakeholders throughout its life cycle, and its maintainability and evolvability ✅[^iso-ads].

**3. Viewpoints and views.** The architect, with the stakeholders, identifies and selects the stakeholders, concerns and viewpoints and constructs the views ✅[^iso-faq]. Each identified concern must be framed by at least one viewpoint ✅[^iso-ads]. The standard does not dictate which viewpoints to use, because there is no consensus on which views are important and systems vary widely ✅[^iso-faq]. It is also process neutral: it defines what you should have when you claim to have an AD, not how to produce one ✅[^iso-faq].

**4. Architecturally significant decisions and their rationale.** Nygard records decisions that affect the structure, non-functional characteristics, dependencies, interfaces or construction techniques ✅[^nygard]. 42010 calls the reasoning *architecture rationale*: the explanation, justification or reasoning about the decisions made and the alternatives not chosen ✅[^iso-cm]. A conforming AD provides rationale for key decisions, not only views ✅[^iso-faq]. How to write one record is in [record-an-architecture-decision.md](record-an-architecture-decision.md).

**5. Quality attributes and trade-offs.** Quality attributes are "the properties of a system that stakeholders use to judge its quality" ✅[^skao]. The Software Engineering Institute's (SEI's) Architecture Tradeoff Analysis Method (ATAM) evaluates an architecture against quality attribute goals and exposes architectural risks that potentially inhibit the achievement of the organization's business goals ✅[^sei-atam]. In it the architect identifies the architectural approaches, and the analysis finds risks, non-risks, sensitivity points and tradeoff points ✅[^sei-atam]. Between evaluations, an architectural fitness function "provides an objective integrity assessment of some architectural characteristic(s)", identified at project inception and as an ongoing concern ✅[^evo].

**6. Communication.** The lead technical architect in DDaT is responsible for leading technical design, "justifying and communicating design decisions" ✅[^ddat-ta]. Architecture communication is one of the skills all three architect kinds share ✅[^ddat-sa]. Among ATAM's reported benefits are increased communication among stakeholders and a documented basis for architectural decisions ✅[^sei-atam].

**7. Kinds of architect (DDaT).** DDaT's architecture role group lists business, data, enterprise, information, network, security, solution and technical architect ✅[^ddat-sa]. The three that cover software decisions:

| Kind | Scope and distinctive duties | Role levels |
|---|---|---|
| Enterprise architect | Leaders who work across levels of an organisation to "translate the business strategy into business change and technical delivery"; own the enterprise architecture vision, strategy and roadmaps, including 'as is', 'to be' and transitional states; take a strategic view across all architectural domains; establish architectural principles, policies and standards ✅[^ddat-ea] | 4 ✅[^ddat-ea] |
| Solution architect | Designs solutions for problems that affect the organisation: ensures the problem and desired outcomes are properly defined, designs and documents solutions so the organisation can implement them, complies with standards and governance ✅[^ddat-sa] | 5 ✅[^ddat-sa] |
| Technical architect | Provides technical leadership and architectural design ✅[^ddat-ta] | 5 ✅[^ddat-ta] |

DDaT has no "software architect"; the technical architect is the closest role. Level names, skills and how the three kinds share them are in [skills-by-level.md](skills-by-level.md).

**8. Interfaces with teams.**
- **Developers.** Even at the lowest level, the associate technical architect works closely with developers when designing solutions ✅[^ddat-ta]. In code review, a reviewer who finds a change that violates a decision record asks the author to update the code and shares a link to the record ✅[^aws-adr].
- **The team that owns a decision.** In AWS Prescriptive Guidance's process, the record's owner brings it to the team in the Proposed state, and the team accepts it, asks for rework or rejects it ✅[^aws-adr].
- **Stakeholders.** An ATAM evaluation typically takes three to four days and gathers a trained evaluation team, architects, and representatives of the architecture's stakeholders; the whole stakeholder group votes to prioritize the scenarios ✅[^sei-atam].
- **The rest of the organisation.** The enterprise architect establishes architectural principles, policies and standards ✅[^ddat-ea], and the solution architect complies with standards and governance ✅[^ddat-sa]. Reading the two together (this doc's synthesis, not a DDaT statement): standards flow from the enterprise kind to the solution kind.

## Worked example
One architecture evaluation, from an experience report on the Square Kilometre Array Observatory (SKAO) radio telescope by Ernst (University of Victoria), Klein (SEI) and colleagues at SKAO and the University of Cambridge, read against the accountability map:

1. **The stake.** At SKAO, a critical design review (CDR) showed that an element's design was mature enough to proceed to physical construction and software implementation, and a CDR with unsatisfactory findings could not be repeated ✅[^skao].
2. **The evaluation.** The ATAM was applied to the Science Data Processor (SDP) software at a pre-CDR review in June 2018 ✅[^skao].
3. **Concerns turned into scenarios.** The utility tree held more than 50 scenarios, and the 11 highest-priority ones were analyzed ✅[^skao]. One of them, in the report's Table 2 ✅[^skao]:

   | Quality | Environment | Stimulus | Response | Priority (importance, difficulty) |
   |---|---|---|---|---|
   | Security | Operations | Unauthorized access is executed on the SDP | Access is detected and root cause analysis information is available to understand and close problem within 1 week | H,H |

4. **Findings.** 57 risks, grouped into 9 risk themes ✅[^skao].
5. **Decisions and communication.** The SDP team addressed the risks through redesign, improved documentation, and prototypes and experiments, and was then "well prepared to pass the final CDR, which also used the ATAM, in January 2019" ✅[^skao].

Against the map (this doc's reading): step 3 is the stakeholders' concerns made testable, the choice of 11 out of more than 50 is the trade-off line, step 4 fed the decisions, and the improved documentation is the communication line.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "The architect works in an ivory tower" | Architects "define how developers should design and build software, without developing any software themselves"; the cardinal flaw is that they get no feedback on the effectiveness or the cost of their decisions ✅[^hohpe]. In Hohpe's example, a system with scalability demands built from components exchanging XML messages was defended as "an architecture decision and couldn't be changed" ✅[^hohpe] | Designers who no longer code miss changes in fast-moving tools and "lose the respect of those who do code" ✅[^design-dead]. Hohpe's remedy is to be "directly involved in, and accountable for, project delivery"; his team shares on-call duty with project teams for the platforms it built ✅[^hohpe] |
| "Architecture equals diagrams" | The diagrams are taken for the architecture, and the reasons behind it go unrecorded | A system has an architecture even if nothing is written down ✅[^iso-cm]; an AD can be a document, hypertext or a wiki, a collection of models or a repository ✅[^iso-ads], and must give rationale for key decisions ✅[^iso-faq]. Fowler: for diagrams, "comprehensiveness is the enemy of comprehensibility", and diagrams kept as on-going documentation in a CASE (computer-aided software engineering) tool take too long to keep up to date, so they fall out of sync with the code ✅[^design-dead]. C4 says you do not need all four diagram levels, only those that add value ✅[^c4-diagrams] |
| "All architecture must be decided up front" | Software architecture has traditionally been associated with big design up front, where every element of the design was considered before any code was written ✅[^brown-bduf] | It is impossible to think through all the issues met when programming, and when the designers have moved on, programmers start "coding around the design and entropy sets in" ✅[^design-dead]. On agile projects, not all decisions are made at once, nor when the project begins ✅[^nygard]. Early architectural decisions "aren't expected to be set in stone" ✅[^design-dead] |
| "So do no design up front" | Brown reports teams that flipped from big design up front to no design up front, and quotes Dave Thomas: "Big design up front is dumb. Doing no design up front is even dumber." ✅[^brown-bduf] | Brown recommends "some" up-front design before coding, then continuous evolutionary design, stopping once you understand the significant architectural drivers (requirements, quality attributes, constraints), among other criteria ✅[^brown-bduf] |
| "Architecture is the decisions that are costly to change" | A practitioner definition: Brown quotes Grady Booch, "significance is measured by cost of change" ✅[^brown-bduf]. Fowler reports Ralph Johnson's view of architecture as "the shared understanding that the expert developers have of the system design", and as "the decisions you wish you could get right early" ✅[^fowler-arch] | These are Rank 6 views; this doc's core uses the 42010 definition ✅[^iso-cm] |
| "Users don't see the architecture, so it can wait" | A poor architecture is a major contributor to cruft, and software with a lot of cruft is much harder to modify, "leading to features that arrive more slowly and with more defects" ✅[^fowler-arch] | One practitioner's argument (Rank 6) |
| Reading the 42010 website's summaries | They describe the 2011 edition; the second edition was published jointly by ISO and IEEE on 30 November 2022, and the site says it will update its FAQ and AD templates ✅[^iso-home] | The standard's own text, in either edition, was not read for this doc |

## Trade-offs
Two choices about the architect's role on which the cited practitioners disagree:

| Option | Gains | Costs |
|---|---|---|
| Settle the significant decisions during up-front design (Brown) | You have "made and understand the trade-offs associated with the 'significant decisions'" before coding ✅[^brown-bduf] | Not stated by the source |
| Put decisions off, or make them reversible (Fowler) | Decide "later (when you'll have more information)", or keep the decision reversible "without too much difficulty" ✅[^design-dead] | Not stated by the source |
| Teams make architecture decisions within agreed principles (Hohpe) | Short, immediate feedback cycles, "within agreed-upon bounds of general principles or a published IT strategy" ✅[^hohpe] | Not stated by the source |
| An architect-coach teaches developers to make the important decisions (Fowler) | "Instead of an architect who makes all the important decisions, you have a coach that teaches developers to make important decisions." ✅[^design-dead] | No bounds stated, unlike Hohpe's option |
| Central architects decide and hand designs down | None stated by the cited sources | No feedback on the effectiveness or cost of the decisions ✅[^hohpe] |

- ⚖️ open conflict: decide significant decisions early, or defer them? Brown (Rank 6) settles them up front ✅[^brown-bduf]; Fowler (Rank 6) puts them off or makes them reversible ✅[^design-dead]. Both are Rank 6 and no Rank 1 source here settles it.
- ⚖️ open conflict: who makes architecture decisions? Hohpe (Rank 6) finds it appealing to let development teams decide within agreed bounds ✅[^hohpe]; Fowler (Rank 6) has a coach teach developers to decide, with no such bounds ✅[^design-dead]. Same rank, and no Rank 1 source here settles it.

## Takeaways
- The architect answers, with the stakeholders, for the stakeholders, concerns, viewpoints and views of the description, and for the rationale of key decisions; diagrams alone do not discharge it. [rule-candidate]
- Record every architecturally significant decision (structure, non-functional characteristics, dependencies, interfaces, construction techniques) with its reasons. [rule-candidate]
- Pick the DDaT kind by scope: enterprise for strategy and standards across domains, solution for one problem's solution, technical for technical leadership and design.
- Keep architects in the delivery feedback loop: code with the team, share operations, and review code against the recorded decisions.
- When to decide and who decides are open questions in the sources: choose deliberately and write the choice down.

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [ISO/IEC/IEEE 42010: Conceptual Model](http://www.iso-architecture.org/42010/cm/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: Problem; How it works 1, 2, 4; Edge cases, diagrams and definitions. [^iso-cm]
- [ISO/IEC/IEEE 42010: Architecture Descriptions](http://www.iso-architecture.org/ieee-1471/ads/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: Mental model analogy; How it works 2, 3; Edge cases, diagrams. [^iso-ads]
- [ISO/IEC/IEEE 42010: Frequently Asked Questions](http://www.iso-architecture.org/ieee-1471/faq.html) — ISO/IEC/IEEE 42010 website, 2011. Rank 1. Backs: Summary; How it works 3, 4; Edge cases, diagrams. [^iso-faq]
- [ISO/IEC/IEEE 42010 (website home)](http://www.iso-architecture.org/ieee-1471/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: Edge cases, 2022 edition. [^iso-home]
- [Technical architect](https://ddat-capability-framework.service.gov.uk/role/technical-architect) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: How it works 6, 7, 8. [^ddat-ta]
- [Solution architect](https://ddat-capability-framework.service.gov.uk/role/solution-architect) — UK Government Digital and Data Profession Capability Framework, 2026. Rank 1. Backs: Summary; How it works 6, 7, 8. [^ddat-sa]
- [Enterprise architect](https://ddat-capability-framework.service.gov.uk/role/enterprise-architect) — UK Government Digital and Data Profession Capability Framework, 2024. Rank 1. Backs: How it works 7, 8. [^ddat-ea]
- [Architecture Tradeoff Analysis Method Collection](https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/) — Carnegie Mellon Software Engineering Institute, living. Rank 1. Backs: How it works 5, 6, 8. [^sei-atam]
- [C4 model: Diagrams](https://c4model.com/diagrams) — Simon Brown, living. Rank 1. Backs: Edge cases, diagrams. [^c4-diagrams]
- [Architectural decision record process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: How it works 8. [^aws-adr]
- [Building Evolutionary Architectures (précis)](https://evolutionaryarchitecture.com/precis.html) — Neal Ford, Rebecca Parsons, Patrick Kua, 2017. Rank 1. Backs: How it works 5. [^evo]
- [Architecting Complex, Long-Lived Scientific Software](https://arxiv.org/html/2304.13797) — Neil A. Ernst, John Klein et al. (University of Victoria, SEI, SKA Observatory, University of Cambridge), 2023. Rank 2. Backs: How it works 5; Worked example. [^skao]
- [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) — Michael Nygard (Cognitect), 2011. Rank 4. Backs: Problem; How it works 4; Edge cases, up-front design. [^nygard]
- [The Architect Elevator — Visiting the upper floors](https://martinfowler.com/articles/architect-elevator.html) — Gregor Hohpe (on martinfowler.com), 2017. Rank 6. Backs: Edge cases, ivory tower; Trade-offs. [^hohpe]
- [Is Design Dead?](https://www.martinfowler.com/articles/designDead.html) — Martin Fowler, 2004. Rank 6. Backs: Edge cases; Trade-offs. [^design-dead]
- [Software architecture isn't about big design up front](https://dev.to/simonbrown/software-architecture-isn-t-about-big-design-up-front-4hol) — Simon Brown (DEV Community), 2020. Rank 6. Backs: Edge cases, up-front design and Booch's definition; Trade-offs. [^brown-bduf]
- [Software Architecture Guide](https://martinfowler.com/architecture/) — Martin Fowler, 2019. Rank 6. Backs: Edge cases, definitions and cruft. [^fowler-arch]
- `knowledge/software-roles/architect/architect-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/architect-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [architect-deep-dive.md](architect-deep-dive.md) — the full investigation, with the 42010 vocabulary table and every disagreement between sources.
- [skills-by-level.md](skills-by-level.md) — DDaT role levels and skill levels for the technical architect.
- [practices-and-artifacts.md](practices-and-artifacts.md) — ADRs, C4, arc42, ATAM, quality-attribute scenarios, fitness functions and reviews.
- [record-an-architecture-decision.md](record-an-architecture-decision.md) — writing and reviewing one ADR.
- [Architect subtopic](index.md) and [Software delivery roles](../index.md).
- [Software engineer](../software-engineer/index.md), [Product owner](../product-owner/index.md), [Project manager](../project-manager/index.md) — the roles the architect works with.
- [Architecture styles](../../software-design/architecture-styles/index.md) and [Domain-driven design](../../software-design/ddd/index.md) — structure inside a system, not repeated here.

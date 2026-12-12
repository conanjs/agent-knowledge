---
schema: knowledge-doc/v1
type: reference
topic: software-roles/architect
status: verified
applies-to: ["ISO/IEC/IEEE 42010:2011 as summarized on iso-architecture.org (2022 edition: change summary only)", "C4 model and arc42 as published 2026-12", "SEI ATAM collection page as of 2026-12", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [software-architect, iso-42010, architecture-description, adr, c4, arc42, atam, quality-attribute-scenarios, fitness-functions, architecture-review]
derived-from: [software-roles/architect/architect-deep-dive.md]
ranked-sources: true
---

# Architecture practices and artifacts: rules and modal verbs

## Summary
**TL;DR:** Six practices carry most of an architect's written work: the ISO/IEC/IEEE 42010 architecture description, architecture decision records (ADRs), C4 diagrams, the arc42 template, the Architecture Tradeoff Analysis Method (ATAM) with quality-attribute scenarios, and fitness functions. Each table below gives a practice's rules with the modal verb its own source uses: 42010 says each concern "must" be framed by a viewpoint ✅[^iso-ads], Nygard says ADRs "should" use a lightweight text format ✅[^nygard], C4 says you "don't need" all four diagram levels ✅[^c4-diagrams].
**Use this when:** you need the exact rule and how binding it is (must, should, may, typically, or stated as fact) before you cite it, review against it, or put it in a team standard.
**Not this doc:** why an architect does these things → [role-and-accountabilities.md](role-and-accountabilities.md); writing one ADR step by step → [record-an-architecture-decision.md](record-an-architecture-decision.md).

## Scope
- **Covered:** the rules of 42010 (2011 edition, as its website summarizes them), ADRs (Nygard 2011 and AWS Prescriptive Guidance), C4, arc42, ATAM and quality-attribute scenarios, fitness functions, and the review points these sources name.
- **Modal column:** the verb as the source writes it. "Fact" means the source states the rule without a modal verb; "will" is Nygard writing his own decisions in an ADR's "We will" voice.
- **Linked, not repeated:** the 42010 vocabulary, the Nygard-versus-MADR (Markdown Architectural Decision Records) field comparison, the C4 level table and the place of 42010, C4, arc42 and ADRs as artifact layers are in the [spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md) (§2 "Architecture and decision layers", §5.6, §5.7). The twelve arc42 section names and the 42010 term table are in [architect-deep-dive.md](architect-deep-dive.md) (§5.4, §2.1).
- **Abbreviations:** AD = architecture description; SEI = Software Engineering Institute, Carnegie Mellon University.

## Catalog

### ISO/IEC/IEEE 42010 architecture description (2011)

| Rule | Modal | Source |
|---|---|---|
| An AD conforms if it can be shown to satisfy the requirements ("shalls") in Clause 5 | shall | ✅[^iso-faq] |
| Clause 5 covers: identifying stakeholders and concerns; choosing and defining viewpoints that frame them; documenting views that each satisfy one viewpoint; linking views with correspondences and recording known inconsistencies; providing rationale for key decisions | shall (summarized) | ✅[^iso-faq] |
| Each identified concern must be framed by at least one viewpoint | must | ✅[^iso-ads] |
| A viewpoint is specified by the concerns it frames, the stakeholders interested in it and the model kinds it uses | fact | ✅[^iso-ads] |
| An AD includes exactly one view per viewpoint used (its governing viewpoint); the view's models address all the concerns that viewpoint frames and cover the whole system from it; the view records known issues, such as unresolved issues and known conflicts | fact ("includes") | ✅[^iso-ads] |
| An AD includes the results of any architecture evaluations conducted on the architecture | fact ("includes") | ✅[^iso-ads] |
| An architecture framework must specify its concerns, the stakeholders having them, the viewpoints framing them and the correspondence rules integrating those viewpoints | must | ✅[^iso-faq] |
| Four conformance cases: architecture description, architecture framework, architecture description language, architecture viewpoint | fact | ✅[^iso-faq] |
| The standard does not mandate a process or dictate which viewpoints to use | "does not mandate" | ✅[^iso-faq] |

### Architecture decision records (ADRs)

| Rule | Modal | Source |
|---|---|---|
| Keep records for "architecturally significant" decisions: those that affect the structure, non-functional characteristics, dependencies, interfaces or construction techniques | will | ✅[^nygard] |
| One ADR is a short text file describing a set of forces and a single decision in response to them | fact | ✅[^nygard] |
| Keep a reversed decision, marked superseded | will | ✅[^nygard] |
| An accepted ADR is immutable; a different decision needs a new ADR, which supersedes the old one when the team accepts it | fact | ✅[^aws-adr] |
| A reviewer who finds a code change that violates an ADR asks the author to update the code and shares a link to the ADR | fact | ✅[^aws-adr] |

Fields, numbering, statuses and the review meeting, each with its modal verb, are the steps of [record-an-architecture-decision.md](record-an-architecture-decision.md).

### C4 model

| Rule | Modal | Source |
|---|---|---|
| Hierarchical abstractions (software systems, containers, components, code) with matching diagrams (system context, containers, components, code), plus three supporting diagrams (system landscape, dynamic, deployment) | fact | ✅[^c4] |
| Notation independent and tooling independent | fact | ✅[^c4] |
| Use only the diagram levels that add value; system context and container diagrams are sufficient for most software development teams | "you don't need to use all 4 levels" | ✅[^c4-diagrams] |
| A container is "Not Docker!": an application or a data store, something that needs to be running for the overall system to work | fact | ✅[^c4-container] |
| A Java JAR file, C# assembly, DLL (dynamic-link library) or module is typically not a container, because those organize code inside an application | "typically not" | ✅[^c4-container] |
| A server-side web app that delivers a significant quantity of JavaScript, such as a single-page app, is two containers | fact | ✅[^c4-container] |

### arc42

| Rule | Modal | Source |
|---|---|---|
| Twelve sections, each with a clear purpose, answering what to document and communicate about an architecture, and how | fact | ✅[^arc42] |
| The sections are tailorable to a team's specific needs | "tailorable" | ✅[^arc42] |
| Section 9, Architectural Decisions: important decisions, unless described elsewhere | fact | ✅[^arc42] |
| Section 10, Quality Requirements: a quality tree and quality scenarios | fact | ✅[^arc42] |
| Section 11, Risks & Technical Debt: known problems and risks | fact | ✅[^arc42] |
| Section 5, Building Block View, is usually the most extensive section of an architecture documentation | "usually" | ✅[^arc42] |

### ATAM (Architecture Tradeoff Analysis Method)

| Rule | Modal | Source |
|---|---|---|
| A method for evaluating software architectures relative to quality attribute goals; it exposes architectural risks that potentially inhibit the organization's business goals | fact | ✅[^sei-atam] |
| An evaluation typically takes three to four days and gathers a trained evaluation team, architects, and representatives of the architecture's stakeholders | "typically" | ✅[^sei-atam] |
| Analysis yields risks, non-risks, sensitivity points and tradeoff points; risks are synthesized into risk themes, each showing how it threatens a business driver | fact | ✅[^sei-atam] |
| The output is an out-brief presentation and/or a written report: approaches, utility tree, scenarios, quality-attribute-specific questions with their answers, risks, non-risks, risk themes | "typically" | ✅[^sei-atam] |
| Benefits the SEI lists: risks identified early in the life cycle, more communication among stakeholders, clarified quality attribute requirements, improved architecture documentation, a documented basis for architectural decisions | fact | ✅[^sei-atam] |

The nine steps ✅[^sei-atam]:

| Step | Name | What happens in it |
|---|---|---|
| 1 | Present the ATAM | The method is described to the participants |
| 2 | Present business drivers | The business goals behind the development are described |
| 3 | Present architecture | The architecture is described |
| 4 | Identify architectural approaches | The architect identifies them; they are not analyzed yet |
| 5 | Generate quality attribute utility tree | Quality factors (performance, availability, security, modifiability, usability and so on) are specified down to scenarios, annotated with stimuli and responses, and prioritized |
| 6 | Analyze architectural approaches | The approaches that address the high-priority factors are analyzed; risks, sensitivity points and tradeoff points are identified |
| 7 | Brainstorm and prioritize scenarios | The whole stakeholder group elicits a larger set and prioritizes it by vote |
| 8 | Analyze architectural approaches | Step 6 again, with the top-ranked scenarios from step 7 |
| 9 | Present results | The findings are presented to the stakeholders |

### Quality-attribute scenarios

| Rule | Modal | Source |
|---|---|---|
| Quality attributes are the properties of a system that stakeholders use to judge its quality | fact | ✅[^skao] |
| Scenarios characterize quality attributes "in a way that is measurable and verifiable" | can | ✅[^skao] |
| A scenario consists of 6 parts: source, stimulus, artifact, environment, response, response measure | fact | ✅[^skao] |

### Fitness functions

| Rule | Modal | Source |
|---|---|---|
| An evolutionary architecture "supports guided, incremental change across multiple dimensions" | fact | ✅[^evo] |
| An architectural fitness function "provides an objective integrity assessment of some architectural characteristic(s)"; it includes testing and metrics as well as capabilities such as Netflix's Chaos Monkey | fact | ✅[^evo] |
| Framework: identify the important dimensions, define fitness functions to ensure compliance, use deployment pipelines and other continuous delivery practices to verify fitness automatically | fact | ✅[^evo] |
| Dimensions and fitness functions are identified at project inception and as an ongoing concern | fact | ✅[^evo] |

### Architecture reviews named by these sources

| Review point | What is checked | Source |
|---|---|---|
| ATAM evaluation | The architecture against prioritized quality-attribute scenarios (tables above) | ✅[^sei-atam] |
| The AD itself | It includes the results of any architecture evaluations conducted | ✅[^iso-ads] |
| ADR review meeting | One proposed decision, accepted, sent back for rework or rejected by the team | ✅[^aws-adr] |
| Code review | Each change against the accepted ADRs | ✅[^aws-adr] |
| A standard for evaluation | ISO/IEC/IEEE 42030 (architecture evaluation framework), published in July 2019 together with 42020 (architecture processes); not read for this doc | ✅[^iso-home] |

## Lookup notes
- **Nygard and AWS do not contradict each other** on ADR lifecycles: Nygard's statuses are proposed, accepted, deprecated and superseded ✅[^nygard]; AWS adds a Rejected state with a recorded reason and makes an accepted ADR immutable ✅[^aws-adr]. Each describes its own process.
- **How many parts a scenario has.** The SEI ATAM page annotates utility-tree scenarios with stimuli and responses ✅[^sei-atam] (Rank 1); it does not say these are the only parts. The SKAO experience report (Rank 2) lists six parts ✅[^skao]. The six-part form is the fuller one: it adds the source, artifact, environment and response measure.
- **The 42010 requirements page is partial.** It mentions correspondence rules only as optional viewpoint content, and does not require linking views with correspondences or mention rationale; it calls itself an informal overview ✅[^iso-ads]. The FAQ lists both among the Clause 5 requirements ✅[^iso-faq], so the 42010 table above follows the FAQ.
- **2011 versus 2022.** The rules above are the 2011 edition's. The second edition, published on 30 November 2022 ✅[^iso-home], generalizes the subject from "system of interest" to "entity of interest", renames "architecture model" to "view component", and adds stakeholder perspectives and architecture aspects ✅[^iso-cm]. Its text was not read.
- **A C4 container is not a Docker container**, and a module or DLL is typically not a container either ✅[^c4-container]: count runtime units, not build artifacts.
- **Diagrams as on-going documentation.** Fowler's advice for diagrams kept up over time: "Only use diagrams that you can keep up to date without noticeable pain", and throw away those nobody uses ✅[^design-dead] (Rank 6, one practitioner).

## Takeaways
- Cite a rule with its own modal verb: 42010's "must" and "shall", Nygard's "should" and "will", C4's "don't need", ATAM's "typically" are not interchangeable. [rule-candidate]
- Pick the artifact by question: 42010 for what a description must contain, ADRs for why, C4 for structure at the right zoom, arc42 for where each topic goes, ATAM and scenarios for whether qualities are met, fitness functions for keeping them met.
- Write quality goals as six-part scenarios with a response measure, so a review or a fitness function can test them.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [ISO/IEC/IEEE 42010: Frequently Asked Questions](http://www.iso-architecture.org/ieee-1471/faq.html) — ISO/IEC/IEEE 42010 website, 2011. Rank 1. Backs: Catalog, 42010; Lookup notes. [^iso-faq]
- [ISO/IEC/IEEE 42010: Architecture Descriptions](http://www.iso-architecture.org/ieee-1471/ads/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: Summary; Catalog, 42010 and reviews; Lookup notes. [^iso-ads]
- [ISO/IEC/IEEE 42010: Conceptual Model](http://www.iso-architecture.org/42010/cm/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: Lookup notes, 2022 changes. [^iso-cm]
- [ISO/IEC/IEEE 42010 (website home)](http://www.iso-architecture.org/ieee-1471/) — ISO/IEC/IEEE 42010 website, living. Rank 1. Backs: Catalog, reviews; Lookup notes, 2022 edition. [^iso-home]
- [Architecture Tradeoff Analysis Method Collection](https://www.sei.cmu.edu/library/architecture-tradeoff-analysis-method-collection/) — Carnegie Mellon Software Engineering Institute, living. Rank 1. Backs: Catalog, ATAM and reviews; Lookup notes. [^sei-atam]
- [C4 model](https://c4model.com/) — Simon Brown, living. Rank 1. Backs: Catalog, C4. [^c4]
- [C4 model: Container](https://c4model.com/abstractions/container) — Simon Brown, living. Rank 1. Backs: Catalog, C4; Lookup notes. [^c4-container]
- [C4 model: Diagrams](https://c4model.com/diagrams) — Simon Brown, living. Rank 1. Backs: Summary; Catalog, C4. [^c4-diagrams]
- [arc42 Template Overview](https://arc42.org/overview) — Peter Hruschka and Gernot Starke, living. Rank 1. Backs: Catalog, arc42. [^arc42]
- [Architectural decision record process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: Catalog, ADRs and reviews; Lookup notes. [^aws-adr]
- [Building Evolutionary Architectures (précis)](https://evolutionaryarchitecture.com/precis.html) — Neal Ford, Rebecca Parsons, Patrick Kua, 2017. Rank 1. Backs: Catalog, fitness functions. [^evo]
- [Architecting Complex, Long-Lived Scientific Software](https://arxiv.org/html/2304.13797) — Neil A. Ernst, John Klein et al. (University of Victoria, SEI, SKA Observatory, University of Cambridge), 2023. Rank 2. Backs: Catalog, quality-attribute scenarios; Lookup notes. [^skao]
- [Documenting Architecture Decisions](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions) — Michael Nygard (Cognitect), 2011. Rank 4. Backs: Summary; Catalog, ADRs; Lookup notes. [^nygard]
- [Is Design Dead?](https://www.martinfowler.com/articles/designDead.html) — Martin Fowler, 2004. Rank 6. Backs: Lookup notes, diagrams. [^design-dead]
- `knowledge/software-roles/architect/architect-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/architect-2026-12-08/` — the research run: saved page texts (`cache/`), the fact ledgers and the run report.

## Related
- [architect-deep-dive.md](architect-deep-dive.md) — the full investigation, with the 42010 term table and the twelve arc42 sections.
- [Spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md) — ADR versus MADR fields (§5.6), C4 levels (§5.7), and these artifacts as layers for coding agents.
- [role-and-accountabilities.md](role-and-accountabilities.md) — why the architect produces these artifacts.
- [skills-by-level.md](skills-by-level.md) — the DDaT skills these practices exercise.
- [record-an-architecture-decision.md](record-an-architecture-decision.md) — one ADR, written and reviewed.
- [Architect subtopic](index.md) and [Software delivery roles](../index.md).
- [Quality assurance and control](../quality-assurance-and-control/index.md) — testing practices that fitness functions build on.

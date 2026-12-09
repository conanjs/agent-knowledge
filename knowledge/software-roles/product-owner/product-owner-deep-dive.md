---
schema: deep-dive/v1
topic: software-roles/product-owner
status: verified
applies-to: ["Scrum Guide 2020 (November 2020 version)", "UK Government Digital and Data Profession Capability Framework, product manager role last updated 2025-02-28", "GOV.UK Service Manual 'What each role does in a service team', last updated 2023-11-06", "sources read 2026-12-08"]
last-updated: 2026-12-09
last-verified: 2026-12-09
synthesized-into:
  - { path: software-roles/product-owner/role-and-accountabilities.md, on: 2026-12-09 }
  - { path: software-roles/product-owner/skills-by-level.md, on: 2026-12-09 }
  - { path: software-roles/product-owner/practices-and-artifacts.md, on: 2026-12-09 }
tags: [product-owner, scrum, product-goal, product-backlog, ordering, product-manager, ddat, user-stories, invest, story-mapping, continuous-discovery, outcomes, velocity, anti-patterns]
ranked-sources: true
---

# The Product Owner: accountability, skills, practices and misconceptions

## Summary
**TL;DR:** In Scrum, the Product Owner (PO) is one of three accountabilities inside one Scrum Team. The PO is accountable for maximizing the value of the product and for effective Product Backlog management, is one person, not a committee, may delegate the backlog work but remains accountable, and for the PO to succeed the entire organization must respect the PO's decisions ✅[^sg]. Outside Scrum, the UK Government Digital and Data Profession Capability Framework describes a related product manager role in 5 levels, from associate product manager to head of product ✅[^ddat-pm]. Until 1 December 2023 that framework was called the Digital, Data and Technology (DDaT) Profession Capability Framework, the name this doc abbreviates as DDaT ✅[^ddat-home].

**Use this when:** you need what the Scrum Guide actually says the PO owns and may decide, with its own modal verbs; you are describing PO or product manager skills by level; you are choosing or explaining a backlog practice (ordering, user stories and INVEST, story mapping, continuous discovery, outcome measures); or you meet one of the three common misconceptions (PO as committee, PO as backlog clerk or proxy, velocity as value).

**Depth:** the Scrum Guide 2020 text on the PO and its terms (Product Goal, Product Backlog, ordering, refinement, Increment, Definition of Done) and the PO's part in each event; the GOV.UK service-team description of the product manager; the DDaT product manager levels with all 9 skills and their required skill levels; stakeholder engagement in the product model; story mapping and INVEST from their originators; continuous discovery from a practitioner glossary; output versus outcome; three misconceptions and further anti-patterns, each with its harm and what to do instead. The comparison of Product Owner, product manager and project manager is kept short here; it belongs to a separate cross-role doc.

## 1. Mental model

### The problem
Scrum puts the work for a complex problem into one list. In the Scrum Guide's own summary, a Product Owner orders the work into a Product Backlog, the Scrum Team turns a selection of it into an Increment of value during a Sprint, and the team and its stakeholders inspect the results and adjust for the next Sprint; and the PO "may represent the needs of many stakeholders in the Product Backlog" ✅[^sg]. Many people want things from one list, so one person decides what goes in and in what order.

### The thesis
The Scrum Guide makes the PO accountable for maximizing the value of the product resulting from the Scrum Team's work, and says how this is done "may vary widely across organizations, Scrum Teams, and individuals" ✅[^sg]. So the guide fixes *what* the PO answers for (value, and a well-managed Product Backlog) and leaves *how* to the organization, the team and the person.

**Accountability, in plain words:** being the one who answers for an outcome, even when others do the work. Example: the PO may delegate writing Product Backlog items to others and still remains accountable for them (§3.1, step 1).

### Analogy (ours, not a source's)
The PO is like the single editor of a newspaper's front page. Reporters and departments pitch stories (stakeholders); the editor alone decides what runs and in what order; anyone who wants a different front page has to persuade the editor. The editor may let a deputy lay out the pages, but the front page is still the editor's call.

### Scope
This doc covers the PO as the 2020 Scrum Guide defines it, the related product manager role in UK government frameworks, the practices a PO uses, and three misconceptions. GOV.UK names the product manager, the service owner and the delivery manager as separate roles a government service team must have ✅[^govuk]; how the PO, product manager and project manager divide decisions in general is left to the cross-role doc.

## 2. Concept architecture

### The Scrum Team and its three accountabilities
- **Scrum Team:** one Scrum Master, one Product Owner and Developers, with no sub-teams or hierarchies, focused on one objective at a time, the Product Goal; within it Scrum defines three accountabilities: the Developers, the Product Owner and the Scrum Master ✅[^sg].
- **Why "accountabilities":** the guide's authors say the 2020 version set out to eliminate "a separate team within a team" that had led to "proxy" or "us and them" behavior between the PO and the Development Team, leaving one Scrum Team with three sets of accountabilities ✅[^sgrev].

### The artifacts the PO is answerable for, and their commitments
Each Scrum artifact contains a commitment, the thing progress on it is measured against: for the Product Backlog it is the Product Goal, for the Sprint Backlog the Sprint Goal, for the Increment the Definition of Done ✅[^sg].

| Artifact | Commitment |
|---|---|
| Product Backlog | Product Goal |
| Sprint Backlog | Sprint Goal |
| Increment | Definition of Done |

- **Product:** "a vehicle to deliver value", with a clear boundary, known stakeholders and well-defined users or customers; it could be a service, a physical product, or something more abstract ✅[^sg].
- **Product Goal:** a future state of the product which can serve as a target for the Scrum Team to plan against; it is in the Product Backlog, the rest of the backlog emerges to define "what" will fulfill it, and it is the Scrum Team's long-term objective ✅[^sg]. *Analogy (ours):* the destination typed into a satnav; the backlog is the route, recomputed as you learn. *Artifact (ours):* a one-sentence target state kept in the Product Backlog.
- **Product Backlog:** "an emergent, ordered list of what is needed to improve the product", and the single source of work undertaken by the Scrum Team ✅[^sg].
- **Ordering:** the guide says "ordered" instead of "prioritized"; its authors made that change to give the PO flexibility to optimize value in their unique circumstances ✅[^sgrev]. *Analogy (ours):* a priority label puts items into buckets; an order is a queue, with exactly one item first.
- **Increment and Definition of Done:** an Increment is a concrete stepping stone toward the Product Goal and must be usable to provide value; the Definition of Done is a formal description of the state of the Increment when it meets the quality measures required for the product ✅[^sg].

### Terms from outside the Scrum Guide
- **User story:** in consultation with the customer or product owner, the team divides the work into functional increments called user stories; "Card, Conversation, Confirmation" captures their social nature, and the "role-feature-reason" template (As a … I want … So that …) is one of the most commonly recommended aids for writing them ✅[^aa-glossary].
- **INVEST:** Bill Wake's acronym for the characteristics of a good story: Independent, Negotiable, Valuable, Estimable, Small, Testable ✅[^wake]. Details are in §5.3.
- **Story map:** ordering user stories along two independent dimensions, the order in which activities occur and the sophistication of implementation ✅[^aa-glossary]. Mechanism in §3.3.
- **Continuous discovery:** weekly customer contact by the team that builds the product; definition and conditions in §6.7.
- **Output versus outcome:** what a team ships versus the change it causes; defined, with its source, in §6.3.
- **Velocity:** the total effort estimates associated with the user stories completed during an iteration ✅[^aa-glossary]. It adds up effort estimates, not value (see §6.3).

### The related product manager role
The UK DDaT framework says a product manager "makes sure that their products provide value and achieve the right outcomes by balancing user and business needs", working with multidisciplinary teams to frame the problem and making decisions on priorities for the teams ✅[^ddat-pm]. Each role level in the framework lists required skills, each at one of 4 skill levels: awareness, working, practitioner or expert ✅[^ddat-home].

## 3. How it works

### 3.1 What the PO does in a Sprint, step by step
1. **Manage the Product Backlog.** The PO is accountable for effective Product Backlog management: developing and explicitly communicating the Product Goal, creating and clearly communicating Product Backlog items, ordering them, and ensuring the backlog is transparent, visible and understood; the PO may do this work or delegate it, and remains accountable either way ✅[^sg].
2. **Refine, with the Developers.** Items that can be Done within one Sprint are deemed ready for selection at Sprint Planning; refinement breaks items down into smaller, more precise items and is an ongoing activity that adds details such as a description, order and size; the Developers who will do the work are responsible for sizing, and the PO may influence them by helping them understand and select trade-offs ✅[^sg].
3. **Prepare and propose at Sprint Planning.** The PO ensures attendees are prepared to discuss the most important Product Backlog items and how they map to the Product Goal, and proposes how the product could increase its value and utility in the Sprint; the whole Scrum Team then collaborates to define a Sprint Goal, which must be finalized before Sprint Planning ends, and the Developers select items through discussion with the PO ✅[^sg].
4. **Renegotiate scope during the Sprint.** If the work turns out different than expected, the Developers collaborate with the PO to negotiate the scope of the Sprint Backlog without affecting the Sprint Goal; if the PO is actively working on Sprint Backlog items, the PO participates in the Daily Scrum as a Developer ✅[^sg].
5. **Cancel if the Sprint Goal becomes obsolete.** A Sprint could be cancelled if the Sprint Goal becomes obsolete, and only the PO has the authority to cancel the Sprint ✅[^sg].
6. **Inspect at the Sprint Review.** The Scrum Team presents results to key stakeholders, progress toward the Product Goal is discussed, and the Product Backlog may be adjusted to meet new opportunities; the PO's decisions are visible in the content and ordering of the Product Backlog and through the inspectable Increment at the Sprint Review ✅[^sg].

**How stakeholders get things changed:** those wanting to change the Product Backlog can do so by trying to convince the PO ✅[^sg].

**What forecasts rest on:** the more the Developers know about their past performance, their upcoming capacity and their Definition of Done, the more confident their Sprint forecasts; forecasting practices such as burn-downs do not replace empiricism, because only what has already happened may be used for forward-looking decision making ✅[^sg].

### 3.2 The product manager in a GOV.UK service team
GOV.UK says the product manager works with the delivery team to: make sure the service fits the organisation's priorities; define the future goal of the service (the "product vision"); make sure the service meets user needs and is accessible to everyone, including disabled people; prioritise user stories for each sprint; comment on technical, content and design solutions; and accept user stories when complete. In the same team, the service owner "must have the decision-making authority to deliver on all aspects of a project" ✅[^govuk]. GOV.UK thus places that authority on the service owner, a separate role from the product manager.

### 3.3 Story mapping: ordering with the whole product in view
Jeff Patton first wrote about the practice in January 2005 ✅[^patton]. He builds the map like this:
1. Put the big stories, which he calls user activities, across the top; under each, put the smaller user tasks, with time running left to right; the order you would explain the system's behavior in is the correct order ✅[^patton].
2. Do not prioritize the top row, the "backbone"; prioritize the stories hanging below it. The stories placed high then describe the smallest system that gives end-to-end functionality, the "walking skeleton", which he always tries to build first ✅[^patton].
3. Line off horizontal swim lanes, one per release, move stories into them, and build left to right and top to bottom, so all major features grow a little at a time ✅[^patton].

For a few new features on a large existing product, he prioritizes the features, then builds a small map per feature to prioritize its stories ✅[^patton].

## 4. Worked examples

### 4.1 A story map that shaped a product (Patton, 2008)
Patton and Gary, who set out to build Mimi (short for Music Industry Marketing Interface), spent a day building a story map for it. When it came to prioritizing, they focused on one activity, a band member promoting a gig in a club; at the time of writing, Mimi sent close to four million messages per month ✅[^patton].

### 4.2 What gets prioritized, and what does not (Patton)
For a car, the backbone is engine, transmission, brakes, suspension. Asking stakeholders to rank those, or to release without brakes, makes no sense: all are needed for a minimum viable product. Prioritization happens below that level: a 4-cylinder or 6-cylinder engine, brakes with or without anti-locking, sport suspension or not ✅[^patton].

### 4.3 Splitting a story so each slice is valuable (Wake)
Wake pictures a story as a layered cake (network, persistence, logic, presentation): a split should slice vertically through the layers, because a full database layer has little value to the customer with no presentation layer ✅[^wake].

### 4.4 Reading one DDaT level: product manager (level 2)
At level 2 the framework expects you to lead a product through its life cycle (discovery, development, delivery, continuous improvement, retirement) and to prioritise work for your teams and be able to measure outcomes, a level most often performed at SEO (Senior Executive Officer) or G7 (Grade 7); its product management skill is at practitioner level and includes "create a prioritised roadmap and use it to discuss your product strategy with stakeholders" ✅[^ddat-pm]. The grades shown are the most common ones for a role level, based on government workforce data, and are not mandatory ✅[^ddat-home].

## 5. Reference & invariants

### 5.1 Scrum Guide rules on the Product Owner, with the guide's verbs
- **On the PO itself:** the PO **is accountable** for maximizing the value of the product resulting from the work of the Scrum Team; the PO **may** do the backlog work or **may** delegate it to others, and regardless **remains accountable**; for POs to succeed, the entire organization **must** respect their decisions; the PO **is one person, not a committee** ✅[^sg].
- **On several teams:** if Scrum Teams become too large, they **should consider** reorganizing into multiple cohesive Scrum Teams focused on the same product, which **should share** the same Product Goal, Product Backlog and Product Owner ✅[^sg].
- **On goals and events:** the team **must** fulfill (or abandon) one Product Goal before taking on the next; **only** the PO has the authority to cancel the Sprint; a Product Backlog item that does not meet the Definition of Done **cannot** be released or even presented at the Sprint Review and returns to the Product Backlog; the Sprint Review is a working session that the Scrum Team **should avoid** limiting to a presentation ✅[^sg].

### 5.2 Terms the guide changed, and when
| Old term | Current term | Changed in |
|---|---|---|
| prioritized | ordered | 2011 guide |
| groomed | refined | 2013 guide |
| (none) | Product Goal | 2020 guide |

The guide's revision history records each of these changes ✅[^sgrev].

### 5.3 INVEST, letter by letter
Wake's meaning of each letter ✅[^wake]:

| Letter | Meaning |
|---|---|
| I, Independent | stories do not overlap in concept and can be scheduled and implemented in any order (not always achievable) |
| N, Negotiable | not an explicit contract for features; details are co-created by customer and programmer during development |
| V, Valuable | valuable to the customer, not just to anybody |
| E, Estimable | estimable just enough to help the customer rank and schedule the story |
| S, Small | typically at most a few person-weeks of work; some teams restrict stories to a few person-days |
| T, Testable | writing the story implies "I understand what I want well enough that I could write a test for it"; several teams reported being more productive when they required customer tests before implementing a story |

INVEST originates in Bill Wake's 2003 article, Mike Cohn's *User Stories Applied* (2004) recommends it, and if a story fails one criterion the team may want to reword or rewrite it ✅[^aa-invest].

### 5.4 UK DDaT product manager levels and skills
Role levels, with the Civil Service grade each is most often performed at (page last updated 28 February 2025) ✅[^ddat-pm]:

| Level | Scope | Most often performed at |
|---|---|---|
| 1. Associate product manager | features, components or part of a product; can be an entry-level role | HEO (Higher Executive Officer), SEO |
| 2. Product manager | product quality and value; might recruit and manage people | SEO, G7 |
| 3. Senior product manager | a group of products sharing a value proposition, or one complex, high-risk or sensitive product | G7 |
| 4. Lead product manager | a product portfolio or end-to-end service; maintains the high-level roadmap | G7, G6 (Grade 6) |
| 5. Head of product | leads on product strategy; sets and raises standards for product management in their organisation | G6 |

Required skill level per role level (A = awareness, W = working, P = practitioner, E = expert) ✅[^ddat-pm]:

| Skill | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Agile and Lean practices | W | P | P | E | E |
| Applying user-centred insights | W | P | P | E | E |
| Creating value for money | A | W | P | P | E |
| Life cycle management | A | W | P | E | E |
| Managing product outcomes | A | W | P | P | E |
| Product leadership | A | W | P | P | E |
| Product management | W | P | E | E | E |
| Stakeholder relationship management | W | P | P | E | E |
| Strategic ownership | A | W | P | E | E |

What the skill levels mean: awareness, describe the fundamentals of the skill; working, apply it with some support; practitioner, apply it without support and share knowledge of it; expert, lead and guide a team or organisation in its best practice and teach its advanced tools and techniques. Required proficiency typically increases from one role level to the next, except where leadership positions no longer require day-to-day use of a skill ✅[^ddat-home]. The 2025 refresh removed 'agile working', 'operational management', 'problem management' and 'working within constraints' from the role ✅[^ddat-pm].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "the Product Owner can be a committee"
- **What is wrong:** the Scrum Guide says the opposite in so many words, "The Product Owner is one person, not a committee", and even several Scrum Teams working on one product should share the same Product Owner ✅[^sg].
- **Harm:** Roman Pichler describes a product owner committee as a group of product owners with no one in charge, no one person guiding the group, helping create a common goal or facilitating decision making, and says it is in danger of endless meetings with conflicting interests and politics, "death by committee" ✅[^pichler].
- **Do instead:** keep one PO, and route every stakeholder's wish through that person: those wanting to change the Product Backlog can do so by trying to convince the PO ✅[^sg].
- **Losing side of a conflict:** Pichler's fix is one person in charge who guides the other product owners and facilitates decision making ✅[^pichler]. The Scrum Guide (Rank 1) governs §1 to §5: one Product Owner per product, shared across teams. Pichler's structure (Rank 6) is a scaling practice outside the guide's model.

### 6.2 Misconception: "the Product Owner is a backlog clerk, or a proxy who only relays stakeholder requests"
- **What is wrong:** the guide makes the PO accountable for maximizing value and for ordering the backlog, and says that for the PO to succeed the entire organization must respect the PO's decisions (§5.1). Its authors rewrote it in 2020 to remove the team-within-a-team split that had led to "proxy" behavior ✅[^sgrev].
- **Harm:** Pichler reports that when an organisation splits the role so that the "product owner" is "little more than a product backlog item writer", it reinforces old barriers, blurs responsibility and authority, and causes handoffs, delays and other waste; he calls a proxy PO, a placeholder for an overworked, partial or distant PO, an attempt to superficially treat a systemic issue; and an underpowered PO who lacks authority struggles to align team, stakeholders and customers or to exclude requirements from a release ✅[^pichler]. Mike Cohn adds that when a PO is overruled routinely, team members quickly learn to think of all decisions as tentative ✅[^cohn].
- **Do instead:** Cohn has the PO write each responsibility (prioritize the backlog, determine release dates, …) on a sticky note and sort them with the overruling party into piles of yours, theirs and shared; and he advises saying no often, since every yes to one request is a no to another item, possibly an essential requirement that has not been recognized yet ✅[^cohn]. Turn incoming requests into problems with a definition of success rather than relaying them (§6.6).
- **Delegation is not proxying:** the guide lets the PO delegate backlog work while remaining accountable ✅[^sg]. Pichler's warning is about a placeholder standing in for a PO who is not there; it does not forbid delegation.

### 6.3 Misconception: "velocity equals value delivered"
- **What is wrong:** velocity is the total of effort estimates for completed stories ✅[^aa-glossary], so it counts effort, not value. Josh Seiden: it "tells you exactly one thing: how much work the team is producing" and says nothing about whether that work is creating value; a team can have excellent velocity while building something users will never adopt, and velocity cannot distinguish the two ✅[^seiden]. What holds instead: the PO is accountable for maximizing the value of the product, and the Sprint Review exists to inspect the outcome of the Sprint ✅[^sg].
- **Harm:** velocity was designed for capacity planning; once an organisation uses it to evaluate performance, teams size stories smaller to inflate their numbers, deprioritize exploratory, research-heavy work, and rush features to "done" while skipping validation, until the team becomes a "feature factory" ✅[^seiden].
- **Output versus outcome (Product Talk glossary, Rank 6):** an outcome is the impact of what is built, not the output itself, for example Slack integrations are outputs and customers using and finding value in them are outcomes; product outcomes measure human behavior and are leading indicators of business outcomes, which are lagging indicators such as revenue, profit or churn ✅[^pt-outcome].
- **Do instead:** for each Key Result, identify two to four behavioral metrics, instrument the product, establish baselines, and review them in every sprint review alongside the delivery output; make the switch gradually, keeping velocity reporting if it is politically necessary while introducing behavioral metrics alongside it ✅[^seiden].

### 6.4 Other PO anti-patterns
| Anti-pattern | Harm, as the source states it | Do instead | |
|---|---|---|---|
| Overworked PO | can become a bottleneck; symptoms include neglecting discovery, strategy and refinement, missing Sprint Planning or Review, and not being available for questions | give the PO enough time (not one job among many, not too many products or teams); the team and Scrum Master must support the PO | ✅[^pichler] |
| Distant PO | mistrust, miscommunication, misalignment and slow progress | collocate PO, Scrum Master and team, or partially collocate | ✅[^pichler] |
| Interrupting the Sprint | breaks the promise that planned work will not change once a Sprint is planned, for changes that only feel urgent because stakeholders are making noise | write new ideas down for the next Sprint Planning; let the Scrum Master push back | ✅[^cohn] |

### 6.5 Terminology conflicts and the losing side
- **Agile Alliance glossary (Rank 3) versus the Scrum Guide (Rank 1):** the glossary calls the product owner "a role on a product development team", describes "backlog grooming" in which items are "prioritized", calls the definition of done a list of activities needed to get an increment, usually a user story, to done, and describes a "Definition of Ready" typically based on INVEST ✅[^aa-glossary]. The guide governs §1 to §5 on each point: "accountability" (§2), "ordered" and "refined" (§5.2), Done as a formal description of the Increment's state (§2), and ready as "can be Done within one Sprint" (§3.1). The glossary's words hold as everyday usage outside the guide; a Definition of Ready is a team practice, not part of Scrum.
- **Who ranks the work:** Wake's 2003 XP article has the customer rank and schedule stories ✅[^wake]; GOV.UK gives prioritising and accepting user stories to the product manager ✅[^govuk]; the DDaT framework says the product manager makes "decisions on priorities" ✅[^ddat-pm]. These are different frameworks naming their own roles, not a contradiction. Within Scrum the guide settles it: the PO orders the Product Backlog.
- **Flat backlog versus story map:** Patton argues that a flat backlog in build order, from highest value to lowest, is a poor explanation of what the system does, and that stepping through a hundred or so stories for in-out decisions is tedious ✅[^patton]. His trade-off: the Mimi map took a day of joint work (§4.1), and in return a map hung on the wall stays a constant point of discussion and reminds the team of the big picture ✅[^patton].
- **Refinement capacity:** Pichler says Scrum allocates up to 10% of the team's availability in the Sprint to working with the PO ✅[^pichler]. The 2020 guide's refinement passage gives no such share; it calls refinement an ongoing activity (§3.1). Treat 10% as Pichler's figure, not a 2020 Scrum rule.

### 6.6 Practitioner guidance: stakeholder requests become problems (SVPG, Rank 6)
This is one consultancy's description of practice, not a rule. Silicon Valley Product Group (SVPG) describes how product teams in the "product model" handle stakeholder requests:
- they reframe requests for features and projects as problems to solve, with a definition of success, so stakeholders help most by sharing the specific problem, who it must be solved for, and how success will be measured ✅[^svpg];
- prototypes are typically shown before the product is built, so stakeholders can give feedback while changes are still easy and inexpensive, and the delivered product is instrumented so everyone can see at once whether it generates the necessary business outcomes, the team iterating until it does ✅[^svpg].

Two exceptions keep this practical: "keeping the lights on" work usually needs no problem framing or discovery, and when a precise date is needed the team gives a "high-integrity commitment", which requires discovery work, comes at a cost and should be used sparingly ✅[^svpg].

### 6.7 Continuous discovery (Product Talk glossary, Rank 6)
This is a practitioner's definition, not a standard; the saved page does not show who first published the idea.

Teresa Torres defines continuous discovery as weekly touch points with customers by the team building the product, where it conducts small research activities in pursuit of a desired outcome: talking to customers, testing prototypes and running experiments every week, so the team has multiple data points from recent research whenever it makes a product decision ✅[^pt-cd].

For discovery to be truly continuous, three conditions must be met: the team building the product must directly interact with customers, not learn through research reports or personas; research must be small, bite-sized activities that fit alongside other work; and the focus must be on outcomes ✅[^pt-cd].

## References
- [Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary, §1 to §3, §5.1, §6.1 to §6.3. [^sg]
- [Scrum Guide Revisions](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), 2020. Rank 1. Backs: §2 accountabilities and ordering, §5.2, §6.2. [^sgrev]
- [Product manager](https://ddat-capability-framework.service.gov.uk/role/product-manager) — UK Government Digital and Data Profession Capability Framework, 2025. Rank 1. Backs: Summary, §2, §4.4, §5.4, §6.5. [^ddat-pm]
- [Government Digital and Data Profession Capability Framework (home)](https://ddat-capability-framework.service.gov.uk/) — UK Government, 2026. Rank 1. Backs: Summary (framework name), §2 skill levels, §4.4 grades, §5.4 level definitions. [^ddat-home]
- [What each role does in a service team](https://www.gov.uk/service-manual/the-team/what-each-role-does-in-service-team) — GOV.UK Service Manual, 2023. Rank 1. Backs: §1 scope, §3.2, §6.5. [^govuk]
- [The New User Story Backlog is a Map](https://www.jpattonassociates.com/the-new-backlog/) — Jeff Patton, 2008. Rank 1. Backs: §3.3, §4.1, §4.2, §6.5. [^patton]
- [INVEST in Good Stories, and SMART Tasks](https://xp123.com/articles/invest-in-good-stories-and-smart-tasks/) — Bill Wake, 2003. Rank 1. Backs: §2, §4.3, §5.3, §6.5. [^wake]
- [What does INVEST Stand For?](https://www.agilealliance.org/glossary/invest/) — Agile Alliance, living. Rank 3. Backs: §5.3 origins. [^aa-invest]
- [Agile Glossary and Terminology](https://agilealliance.org/agile101/agile-glossary/) — Agile Alliance, living. Rank 3. Backs: §2 terms, §6.3, §6.5. [^aa-glossary]
- [Outcome: Definition and Overview](https://www.producttalk.org/glossary-discovery-outcome/) — Product Talk, 2025. Rank 6. Backs: §6.3 output versus outcome. [^pt-outcome]
- [Stakeholders and the Product Model](https://www.svpg.com/stakeholders-and-the-product-model/) — Chris Jones and Marty Cagan (SVPG), 2025. Rank 6. Backs: §6.6. [^svpg]
- [Continuous Discovery: Definition and Overview](https://www.producttalk.org/glossary-discovery-continuous-discovery/) — Teresa Torres (Product Talk), 2026. Rank 6. Backs: §6.7. [^pt-cd]
- [Mastering Common Product Owner Challenges](https://www.romanpichler.com/blog/avoiding-common-product-owner-mistake/) — Roman Pichler, 2010 (updated 2022). Rank 6. Backs: §6.1, §6.2, §6.4, §6.5. [^pichler]
- [What Product Owners Do & 7 Mistakes to Avoid](https://www.mountaingoatsoftware.com/blog/what-product-owners-do-7-product-owner-mistakes-to-avoid) — Mike Cohn (Mountain Goat Software), 2023. Rank 6. Backs: §6.2, §6.4. [^cohn]
- [Why 'Velocity' Is a Vanity Metric (And What to Measure Instead)](https://www.senseandrespond.co/blog/velocity-vanity-metric) — Josh Seiden (Sense & Respond Learning), undated. Rank 6. Backs: §6.3. [^seiden]

## Related
- [Product owner subtopic](index.md) — the product owner subtopic, where this doc and its synthesized docs will be listed.
- [Scrum master subtopic](../scrum-master/index.md) — the scrum master subtopic, the sibling accountability.
- [Characterization tests](../../testing/characterization-tests.md) — characterization tests and Gherkin scenarios: writing acceptance scenarios, the "Confirmation" part of a story.
- [Spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md) — spec-driven development deep dive: user stories with acceptance criteria as input to coding agents.

---
schema: knowledge-doc/v1
type: reference
topic: software-roles/product-owner
status: verified
applies-to: ["Scrum Guide 2020 (November 2020 version)", "INVEST as defined by Bill Wake, 2003", "story mapping as described by Jeff Patton, 2008", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [product-owner, product-backlog, product-goal, refinement, user-stories, invest, story-mapping, continuous-discovery, outcomes, outputs, software-roles]
derived-from: [software-roles/product-owner/product-owner-deep-dive.md]
ranked-sources: true
---

# Product Owner practices: Product Backlog, refinement, user stories and story maps

## Summary
**TL;DR:** The Scrum Guide fixes the rules of the Product Backlog (an emergent, ordered list whose commitment is the Product Goal) and of refinement ✅[^sg]. User stories, Bill Wake's INVEST checklist and Jeff Patton's story map come from outside the Scrum Guide and carry softer wording ("tend to", "may want to") than the guide's must and should ✅[^wake] ✅[^aa-invest] ✅[^patton]. Continuous discovery and outcome measures appear in the saved sources only from practitioners, so they sit in Lookup notes.
**Use this when:** you need the exact rule and its strength before writing or refining backlog items, checking a story against INVEST, building a story map, or choosing what to measure in a Sprint Review.
**Not this doc:** who owns and decides the backlog → [role-and-accountabilities.md](role-and-accountabilities.md); event timeboxes and the other artifacts' rules → [Scrum Master practices](../scrum-master/practices-and-artifacts.md).

## Scope
- **Sources:** the 2020 Scrum Guide and its revision history (Rank 1), Wake's INVEST article and Patton's story-map article (Rank 1, each the originator of its concept), the Agile Alliance glossaries (Rank 3); practitioner pages (Rank 6) only in Lookup notes.
- **"Wording" column:** the source's own strength of language. "Statement" means the source states the rule as fact ("is", "are") without must, should or may.
- **Abbreviations:** PO = Product Owner; DoD = Definition of Done; XP = Extreme Programming.
- **Not covered:** a step-by-step method for ordering a Product Backlog toward a Product Goal; none of the saved sources gives one in Scrum terms.

## Catalog

### Product Backlog and its commitment (Scrum Guide 2020)
| Rule | Wording |
|---|---|
| The Product Backlog is an emergent, ordered list of what is needed to improve the product, and the single source of work undertaken by the Scrum Team ✅[^sg] | Statement |
| Its commitment is the Product Goal, a future state of the product that serves as a target to plan against; the Product Goal is in the Product Backlog, and the rest of the backlog emerges to define "what" will fulfill it ✅[^sg] | Statement |
| The Scrum Team must fulfill (or abandon) one Product Goal before taking on the next ✅[^sg] | must |
| The PO is accountable for developing and explicitly communicating the Product Goal, creating and clearly communicating items, ordering them, and keeping the backlog transparent, visible and understood ✅[^sg] | is accountable |
| The PO may do this work or may delegate it, and remains accountable ✅[^sg] | may |
| Several Scrum Teams on one product should share the same Product Goal, Product Backlog and PO ✅[^sg] | should |
| An Increment is a concrete stepping stone toward the Product Goal and must be usable to provide value ✅[^sg] | must |
| An item that does not meet the DoD cannot be released or even presented at the Sprint Review, and returns to the Product Backlog ✅[^sg] | cannot |

### Refinement and readiness (Scrum Guide 2020)
| Rule | Wording |
|---|---|
| Items that can be Done by the Scrum Team within one Sprint are deemed ready for selection at Sprint Planning, and usually acquire this transparency after refining ✅[^sg] | Statement |
| Refinement breaks items down and further defines them into smaller, more precise items; it is ongoing and adds details such as a description, order and size, attributes that often vary with the domain of work ✅[^sg] | Statement |
| The Developers who will do the work are responsible for sizing; the PO may influence them by helping them understand and select trade-offs ✅[^sg] | Statement; may |
| During the Sprint, the Product Backlog is refined as needed ✅[^sg] | Statement |
| Forecasting practices such as burn-downs do not replace empiricism; only what has already happened may be used for forward-looking decision making ✅[^sg] | may (only) |

### User stories (outside Scrum)
| Rule | Source | Wording |
|---|---|---|
| In consultation with the customer or PO, the team divides the work into functional increments called user stories ✅[^aa-glossary] | Agile Alliance glossary | Statement |
| A story has three components, credited to Ron Jeffries: the Card, the Conversation around it, and the Confirmation (tests that verify it) ✅[^wake] | Wake | Statement |
| The "role-feature-reason" template (As a … I want … So that …) is one of the most commonly recommended aids for writing stories ✅[^aa-glossary] | Agile Alliance glossary | Statement |
| When splitting a story, the best way to give the customer the essence of the whole is to slice vertically through the layers; a full database layer has little value without a presentation layer ✅[^wake] | Wake | "the best way" |

### INVEST, letter by letter (Wake, 2003)
| Letter | What Wake asks of a good story | Wording, and his own limit |
|---|---|---|
| I, Independent | No overlap in concept; can be scheduled and implemented in any order ✅[^wake] | "we'd like"; "We can't always achieve this" ✅[^wake] |
| N, Negotiable | Not an explicit contract for features: customer and programmer co-create the details during development ✅[^wake] | "A good story is negotiable" |
| V, Valuable | Valuable to the customer, not to just anybody ✅[^wake] | "needs to be valuable" |
| E, Estimable | Estimable just enough to help the customer rank and schedule it; no exact estimate needed ✅[^wake] | "can be estimated" |
| S, Small | Typically at most a few person-weeks of work; some teams restrict stories to a few person-days ✅[^wake] | "tend to be small" |
| T, Testable | Writing the card promises "I understand what I want well enough that I could write a test for it" ✅[^wake] | "A good story is testable"; several teams reported more productivity when they required customer tests first ✅[^wake] |
| If a story fails one criterion | The team may want to reword it, or even consider a rewrite ✅[^aa-invest] | "may want to" |

Origin: INVEST comes from Wake's 2003 article, and Mike Cohn's *User Stories Applied* (2004) recommends it ✅[^aa-invest].

### Story mapping (Patton, 2008)
| Rule | Condition or limit | Wording |
|---|---|---|
| Put user activities (big stories) across the top and user tasks under them, time running left to right; the order you would explain the system's behavior in is the correct order ✅[^patton] | — | Statement ("is the correct order") |
| Do not prioritize the top row, the backbone; prioritize the stories hanging below it, placing the absolutely necessary ones high ✅[^patton] | The backbone items are all needed for a minimum viable product ✅[^patton] | "I don't prioritize the backbone" |
| The stories placed high describe the smallest system with end-to-end functionality, the walking skeleton ✅[^patton] | — | "I always try to build this first" |
| Line off horizontal swim lanes, one per release, and move stories into them ✅[^patton] | Patton's practice "lately" | Statement |
| Build left to right and top to bottom, so all major features grow a little at a time ✅[^patton] | When building incrementally, story by story | Statement |
| Prioritize the new features, then build a little story map per feature (about 10 cards each) ✅[^patton] | When adding a few features to a large existing product, where a full map is hard to sell | Statement |

Story mapping in one line, from the Agile Alliance: ordering user stories along two independent dimensions, the order in which activities occur and the sophistication of implementation ✅[^aa-glossary]. Patton first wrote about the practice in January 2005 ✅[^patton].

### Value and outcome inside Scrum
| Rule | Wording |
|---|---|
| The PO is accountable for maximizing the value of the product resulting from the Scrum Team's work ✅[^sg] | is accountable |
| The Sprint Review's purpose is to inspect the outcome of the Sprint and determine future adaptations ✅[^sg] | Statement |
| The Product Backlog may be adjusted at the Sprint Review to meet new opportunities ✅[^sg] | may |

## Lookup notes
- **Terms the guide changed.** The Product Backlog has been "ordered" instead of "prioritized" since the 2011 guide, and "refined" instead of "groomed" since the 2013 guide; the Product Goal arrived in 2020 ✅[^sgrev]. Older texts using the old words describe the same artifact.
- **Agile Alliance wording versus the guide.** The glossary calls the PO "a role", describes "backlog grooming" in which items are "prioritized", and describes a Definition of Ready typically based on INVEST ✅[^aa-glossary]. In Scrum the guide governs: "accountability", "ordered", "refined", and ready as "can be Done within one Sprint" ✅[^sg]. A Definition of Ready is a team practice: the 2020 guide does not define one ✅[^sg].
- **Who ranks the stories.** Wake's XP article has the customer rank and schedule stories ✅[^wake]; in Scrum the PO orders the Product Backlog ✅[^sg]. Read "customer" in XP texts as the person who orders the work.
- **Flat backlog versus story map.** Patton argues a flat backlog in build order is a poor explanation of what the system does, and that stepping through 120 or so stories for in-out decisions is tedious ✅[^patton]. The map costs a day of joint work in his Mimi example, and in return stays on the wall as a constant point of discussion ✅[^patton].
- **Continuous discovery (Product Talk glossary, Rank 6).** Teresa Torres defines it as weekly touch points with customers by the team building the product, doing small research activities in pursuit of a desired outcome ✅[^pt-cd]. Three conditions must be met: the team building the product interacts with customers directly, not through reports or personas; research comes in small activities that fit beside other work; and the focus is on outcomes ✅[^pt-cd]. This is a practitioner's definition, not a standard; the saved page does not show who first published the idea.
- **Output versus outcome (Product Talk glossary, Rank 6).** An outcome is the impact of what is built, not the output itself: Slack integrations are outputs, customers using and finding value in them are outcomes ✅[^pt-outcome]. Product outcomes measure human behavior and lead business outcomes such as revenue, profit or churn, which lag ✅[^pt-outcome].
- **Outcome measures in the Sprint Review (Seiden, Rank 6).** Josh Seiden suggests two to four behavioral metrics per Key Result, instrumented with baselines and reviewed in every sprint review alongside the delivery output ✅[^seiden]. Why velocity is not one of them is in [role-and-accountabilities.md](role-and-accountabilities.md), Edge cases.

## Takeaways
- Keep the Product Goal in the Product Backlog and pursue one at a time; the guide says the team must fulfill or abandon it before the next. [rule-candidate]
- Treat INVEST and story mapping as their authors wrote them: guidance with stated limits ("can't always achieve"), not Scrum rules.
- When citing Patton's per-feature story maps, keep his condition: a few new features on a large existing product.
- When you cite continuous discovery or outcome measures, say they come from practitioners, not from the Scrum Guide.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Catalog, Product Backlog, refinement, value; Lookup notes. [^sg]
- [Scrum Guide Revisions](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), 2020. Rank 1. Backs: Lookup notes, term changes. [^sgrev]
- [The New User Story Backlog is a Map](https://www.jpattonassociates.com/the-new-backlog/) — Jeff Patton, 2008. Rank 1. Backs: Summary; Catalog, story mapping; Lookup notes, flat backlog. [^patton]
- [INVEST in Good Stories, and SMART Tasks](https://xp123.com/articles/invest-in-good-stories-and-smart-tasks/) — Bill Wake, 2003. Rank 1. Backs: Summary; Catalog, user stories and INVEST; Lookup notes, who ranks. [^wake]
- [What does INVEST Stand For?](https://www.agilealliance.org/glossary/invest/) — Agile Alliance, living. Rank 3. Backs: Summary; Catalog, INVEST failing criterion and origin. [^aa-invest]
- [Agile Glossary and Terminology](https://agilealliance.org/agile101/agile-glossary/) — Agile Alliance, living. Rank 3. Backs: Catalog, user stories and story mapping; Lookup notes, glossary wording. [^aa-glossary]
- [Outcome: Definition and Overview](https://www.producttalk.org/glossary-discovery-outcome/) — Product Talk, 2025. Rank 6. Backs: Lookup notes, output versus outcome. [^pt-outcome]
- [Continuous Discovery: Definition and Overview](https://www.producttalk.org/glossary-discovery-continuous-discovery/) — Teresa Torres (Product Talk), 2026. Rank 6. Backs: Lookup notes, continuous discovery. [^pt-cd]
- [Why 'Velocity' Is a Vanity Metric (And What to Measure Instead)](https://www.senseandrespond.co/blog/velocity-vanity-metric) — Josh Seiden (Sense & Respond Learning), undated. Rank 6. Backs: Lookup notes, outcome measures. [^seiden]
- `knowledge/software-roles/product-owner/product-owner-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/product-owner-2026-12-08/` — the research run: saved page texts (`cache/`), fact ledgers and the run report.

## Related
- [product-owner-deep-dive.md](product-owner-deep-dive.md) — the full investigation, with worked story-map and story-splitting examples.
- [role-and-accountabilities.md](role-and-accountabilities.md) — who owns the backlog and decides its order.
- [order-a-product-backlog.md](order-a-product-backlog.md) and [backlog-ordering-techniques.md](backlog-ordering-techniques.md) — how to order the backlog toward a Product Goal, and the MoSCoW and WSJF rules.
- [skills-by-level.md](skills-by-level.md) — the product manager skills these practices exercise.
- [Scrum Master practices](../scrum-master/practices-and-artifacts.md) — events, timeboxes and the other artifacts.
- [Designer](../designer/index.md) — user research, which continuous discovery draws on.
- [Characterization tests](../../testing/characterization-tests.md) — acceptance scenarios, the "Confirmation" part of a story.
- [Spec-driven development deep dive](../../ai-agents/spec-driven-development-deep-dive.md) — user stories with acceptance criteria as input to coding agents.
- [Product owner subtopic](index.md) and [Software delivery roles](../index.md).

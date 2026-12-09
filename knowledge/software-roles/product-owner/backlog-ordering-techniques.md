---
schema: knowledge-doc/v1
type: reference
topic: software-roles/product-owner
status: verified
applies-to: ["Scrum Guide 2020 (November 2020 version)", "DSDM Agile Project Framework, MoSCoW chapter (Agile Business Consortium), read 2026-12-09", "SAFe knowledge base, WSJF article (public definition only), read 2026-12-09", "CD3 as described by Black Swan Farming (a Rank 6 source), read 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [product-owner, product-backlog, ordering, moscow, dsdm, wsjf, safe, cost-of-delay, cd3, software-roles]
derived-from: [software-roles/product-owner/product-backlog-ordering-deep-dive.md]
ranked-sources: true
---

# Backlog ordering techniques: what Scrum leaves open, MoSCoW and WSJF

## Summary
**TL;DR:** The Scrum Guide says who orders the Product Backlog and toward what, but leaves the technique open ✅[^sg]. MoSCoW, as the DSDM handbook defines it, sorts requirements into four categories per timeframe with effort limits stated as "typically" ✅[^dsdm]; WSJF, as SAFe's public page defines it, divides relative cost of delay by relative job duration, and SAFe says priorities "must be continuously updated" in a flow-based system ✅[^safe]. Each rule below keeps its source's modal verb.
**Use this when:** you need the exact definition, limit or wording of a MoSCoW category, DSDM rule, WSJF input or Scrum Guide ordering rule, for example to settle a dispute or to quote it correctly.
**Not this doc:** the step-by-step ordering procedure → [order-a-product-backlog.md](order-a-product-backlog.md); Product Backlog and refinement rules in general → [practices-and-artifacts.md](practices-and-artifacts.md).

## Scope
- **Covers:** the Scrum Guide 2020's rules on ordering and what it leaves open; MoSCoW as the Agile Business Consortium's DSDM handbook chapter defines it ✅[^dsdm]; WSJF as SAFe's public knowledge-base page defines it ✅[^safe], with the scoring steps a Scaled Agile trainer gives on the Scaled Agile blog ✅[^safe-blog]. SAFe's detailed WSJF guidance is behind a login ✅[^safe], so nothing here comes from it.
- **CD3 (Cost of Delay Divided by Duration):** only in Lookup notes, because the only saved pages that describe it are Rank 6.
- **Not covered:** the Kano model, because no free copy of Noriaki Kano's 1984 paper, its primary source, was found; estimation techniques.
- **"Wording" column:** the source's own strength of language. "Statement" means the source states the rule as fact, without must, should or may.
- **Abbreviations:** PO = Product Owner; PBI = Product Backlog item; DSDM = Dynamic Systems Development Method; MoSCoW = Must Have, Should Have, Could Have, Won't Have this time; PRL = Prioritised Requirements List; SAFe = Scaled Agile Framework; WSJF = Weighted Shortest Job First.
- **In plain words:** MoSCoW is a packing list for a trip with a fixed departure: what you would cancel the trip without, what hurts to leave behind, what you take if there is room, and what stays home this time. WSJF is a queue rule: the job that is most costly to delay per unit of size goes first. Artifact: the illustrative WSJF table under Lookup notes, where the job with the most value goes last because it is the largest.

## Catalog

### What the Scrum Guide 2020 requires and leaves open
| Question | Scrum Guide answer | Wording |
|---|---|---|
| Who orders? | The PO is accountable for effective Product Backlog management, including ordering PBIs; the PO may delegate the work and remains accountable ✅[^sg] | is accountable; may |
| Must others follow the order? | The entire organization must respect the PO's decisions, which are visible in the content and ordering of the Product Backlog ✅[^sg] | must |
| How does a stakeholder change it? | By trying to convince the PO, who is one person, not a committee ✅[^sg] | Statement |
| Toward what? | The Product Goal, the Product Backlog's commitment; one is fulfilled (or abandoned) before the next ✅[^sg] | must |
| Who sizes the items? | The Developers who will do the work; the PO may influence them by helping them understand and select trade-offs ✅[^sg] | Statement; may |
| When may the order change? | The Product Backlog is refined as needed during the Sprint and may be adjusted at the Sprint Review to meet new opportunities ✅[^sg] | Statement; may |
| Which technique? | None named: the framework is "purposefully incomplete", and tactics "vary widely and are described elsewhere" ✅[^sg] | left open |

### MoSCoW categories (DSDM)
| Category | DSDM definition | Wording |
|---|---|---|
| Must Have | The Minimum Usable SubseT (MUST) of requirements the project guarantees to deliver, for example not legal or unsafe without it ✅[^dsdm] | "guarantees to deliver" |
| Should Have | Important but not vital; may be painful to leave out, but the solution is still viable ✅[^dsdm] | Definition |
| Could Have | Wanted or desirable but less important; the main pool of contingency, and the first choice to drop when the deadline is at risk ✅[^dsdm] | Definition |
| Won't Have this time | Agreed not to be delivered in this timeframe; recorded in the PRL so it is not informally reintroduced later ✅[^dsdm] | Definition |

### DSDM's MoSCoW rules
| Rule | Wording | Limit or condition |
|---|---|---|
| A requirement may have three levels of priority: for the project, the Project Increment and this Timebox ✅[^dsdm] | may | At the start of each Timebox, most requirements are Won't Have for that Timebox ✅[^dsdm] |
| Must Have test: ask "what happens if this requirement is not met?" Cancel the project → Must Have ✅[^dsdm] | Tip | Any workaround, even a manual one → not a Must Have ✅[^dsdm] |
| Start with all requirements as Won't Haves and justify each higher priority ✅[^dsdm] | "Consider" | — |
| Should Have versus Could Have: one way is the degree of pain if the requirement is not met, in business value or the number of people affected ✅[^dsdm] | "One way" | Agreeing at the start how these priorities apply is "very helpful" ✅[^dsdm] |
| Must Have effort: no more than 60% ✅[^dsdm] | "recommends"; "typically" | Won't Haves are left out when calculating effort for a timeframe ✅[^dsdm] |
| Could Have effort: around 20% ✅[^dsdm] | "recommends"; "typically" | — |
| Must Have effort above 60% introduces a risk of failure ✅[^dsdm] | Statement | Unless all four hold: estimates known to be accurate, approach very well understood, team "performing" (Tuckman model), environment understood and low-risk ✅[^dsdm] |
| A Must Have cannot depend on the delivery of anything other than a Must Have ✅[^dsdm] | cannot | — |
| Priorities should be kept under continual review as work is completed ✅[^dsdm] | should | Uncompleted requirements' priorities should be reviewed, as a minimum, at the end of each Timebox and each Project Increment ✅[^dsdm] |
| Categories, not a 1, 2, 3, 4 sequence: a simple sequential priority is weaker because it deals less effectively with items of similar importance ✅[^dsdm] | Statement | — |
| Where it fits: written for a DSDM project where time has been fixed; the method "works particularly well on projects" ✅[^dsdm] | Statement | — |

### WSJF: SAFe's public definition
| Item | Value | Wording |
|---|---|---|
| Definition | A prioritization model used to sequence work for maximum economic benefit ✅[^safe] | Statement |
| Formula | Relative cost of delay ÷ relative job duration ✅[^safe] | "is estimated as" |
| Inputs of SAFe's algorithm | Relative user and business value, time criticality, risk reduction and/or opportunity enablement, and job size ✅[^safe] | Statement |
| Update rule | In a flow-based system, priorities must be continuously updated to provide the best economic outcomes ✅[^safe] | must |
| Sunk costs | Ignored by WSJF ✅[^safe] | Statement |

### WSJF scoring steps (Scaled Agile trainer, Scaled Agile blog)
| Component | How it is set |
|---|---|
| User-business value | Scored for every job, one element at a time, on a modified Fibonacci scale (1, 2, 3, 5, 8, 13, 20), with guardrails drawn from work done before ✅[^safe-blog] |
| Time criticality | Same scale and method ✅[^safe-blog] |
| Risk reduction and/or opportunity enablement | Same scale and method ✅[^safe-blog] |
| Cost of delay | Sum of the three scores above ✅[^safe-blog] |
| Job size | Set by the architects and others responsible for delivering the work, independently of the other values ✅[^safe-blog] |
| WSJF | Cost of delay ÷ job size; the highest value goes first ✅[^safe-blog] |
| Final order | The WSJF ordering "isn't final"; dependencies and availability of skills stay in view ✅[^safe-blog] |

## Lookup notes
- **"Job size" versus "relative job duration".** SAFe's public page defines WSJF with "relative job duration" as the divisor, but its list of the algorithm's inputs names "job size" ✅[^safe]. The public page does not say how the two relate; the trainer's steps divide by job size ✅[^safe-blog].
- **WSJF arithmetic, illustrative.** The numbers below are ours, not SAFe's, whose detailed guidance is not public (see Scope). Formula as the trainer gives it ✅[^safe-blog].

  | Job | Value | Time criticality | Risk reduction / opportunity enablement | Cost of delay | Job size | WSJF |
  |---|---|---|---|---|---|---|
  | P | 5 | 8 | 2 | 15 | 5 | 3.0 |
  | Q | 13 | 2 | 1 | 16 | 13 | 1.2 |
  | R | 2 | 3 | 8 | 13 | 2 | 6.5 |

  Order: R, P, Q. Q has the most value and the largest cost of delay, yet goes last because it is the largest job.
- **"Ordered" versus "prioritized" (Rank 1 versus Rank 3).** The Scrum Guide says "ordered" and "Ordering Product Backlog items" ✅[^sg]; the Agile Alliance glossary calls the same activity "prioritizing product backlog items" ✅[^aa]. In Scrum the guide's word governs; both name the PO's ordering work.
- **CD3 (Rank 6 only).** Black Swan Farming describes CD3 as "one specific form" of WSJF, the one that weights by Cost of Delay; WSJF could weight by other things, such as risk, stakeholder importance or length of time waiting ✅[^cd3]. CD3 divides each item's estimated Cost of Delay by an estimate of its duration, higher score first; with duration as the divisor it encourages smaller batches, and the page says it "works perfectly well enough with noisy inputs on the denominator" ✅[^cd3]. It fits where the defining constraint of the system is the available time of a scarce resource; with other defining constraints, "CD3 is not for you" ✅[^cd3]. No saved source shows who coined CD3, so it carries Rank 6 and stays out of the Catalog.
- **A Rank 6 critique of WSJF's additive scores.** Black Swan Farming argues that adding time criticality to business value "doesn't make economic sense" and that the SAFe algorithm "will almost certainly give you a suboptimal scheduling of options"; it also says any quantified Cost of Delay is better than none ✅[^bsf-wsjf]. SAFe's definition governs the Catalog; read the critique when you need trade-off decisions, which the page says relative value estimates cannot support ✅[^bsf-wsjf].

## Takeaways
- Quote each rule with its own strength: DSDM "recommends" "typically" no more than 60% Must Have effort; SAFe's "must be continuously updated" holds "in a flow-based system". [rule-candidate]
- Label any WSJF numbers as illustrative unless you can cite where they come from.
- Cite CD3 as a practitioner method until a saved primary source shows who coined it.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Catalog, what the Scrum Guide requires and leaves open; Lookup notes, "ordered". [^sg]
- [What is MoSCoW Prioritization?](https://www.agilebusiness.org/dsdm-project-framework/moscow-prioritisation.html) — Agile Business Consortium (DSDM Agile Project Framework handbook), living. Rank 1. Backs: Summary; Scope; Catalog, MoSCoW categories and rules. [^dsdm]
- [Weighted Shortest Job First](https://framework.scaledagile.com/wsjf) — Scaled Agile, Inc. (SAFe knowledge base), living. Rank 1. Backs: Summary; Scope; Catalog, SAFe's public definition; Lookup notes, job size and the login. [^safe]
- [What is a Product Backlog?](https://www.agilealliance.org/glossary/backlog/) — Agile Alliance glossary, living. Rank 3. Backs: Lookup notes, "prioritizing". [^aa]
- [Challenge of Economic Prioritization](https://scaledagile.com/blog/the-challenge-of-economic-prioritization/) — Adam Mattis (SAFe Program Consultant Trainer), Scaled Agile blog, 2021. Rank 4. Backs: Scope; Catalog, WSJF scoring steps; Lookup notes, formula. [^safe-blog]
- [Cost of Delay Divided by Duration](https://blackswanfarming.com/cost-of-delay-divided-by-duration/) — Black Swan Farming, living. Rank 6. Backs: Lookup notes, CD3. [^cd3]
- [SAFe and Weighted Shortest Job First (WSJF)](https://blackswanfarming.com/safe-and-weighted-shortest-job-first-wsjf/) — Black Swan Farming, living. Rank 6. Backs: Lookup notes, critique of additive scores. [^bsf-wsjf]
- `knowledge/software-roles/product-owner/product-backlog-ordering-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/product-backlog-ordering-2026-12-09/` — the research run: saved page texts (`cache/`), fact ledgers and the run report.

## Related
- [order-a-product-backlog.md](order-a-product-backlog.md) — the steps that apply these techniques, with troubleshooting.
- [product-backlog-ordering-deep-dive.md](product-backlog-ordering-deep-dive.md) — the full investigation, with a worked CD3 calculation.
- [practices-and-artifacts.md](practices-and-artifacts.md) — Product Backlog, refinement and user-story rules.
- [role-and-accountabilities.md](role-and-accountabilities.md) — who decides the order.
- [Project manager](../project-manager/index.md) — scope and change control outside Scrum.
- [Product owner subtopic](index.md) and [Software delivery roles](../index.md).

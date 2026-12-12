---
schema: deep-dive/v1
topic: software-roles/product-owner
status: verified
applies-to: ["Scrum Guide 2020 (November 2020 version)", "DSDM Agile Project Framework, MoSCoW chapter (Agile Business Consortium), read 2026-12-09", "SAFe knowledge base, WSJF article (public definition only), read 2026-12-09", "CD3 as described by Black Swan Farming (a Rank 6 source), read 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
synthesized-into:
  - { path: software-roles/product-owner/order-a-product-backlog.md, on: 2026-12-09 }
  - { path: software-roles/product-owner/backlog-ordering-techniques.md, on: 2026-12-09 }
tags: [product-owner, product-backlog, ordering, product-goal, refinement, moscow, dsdm, cost-of-delay, cd3, wsjf, safe, hippo, software-roles]
ranked-sources: true
---

# Ordering a Product Backlog toward a Product Goal

## Summary
**TL;DR:** The 2020 Scrum Guide makes the Product Owner accountable for ordering the Product Backlog, an emergent, ordered list whose commitment is the Product Goal; it names no ordering technique and says such tactics "vary widely and are described elsewhere" ✅[^sg]. Two techniques that fill the gap have their rules set by their own defining body: MoSCoW (DSDM) and WSJF (SAFe), covered in §2 to §5. CD3, a Cost of Delay form of WSJF, is described here only from Black Swan Farming, a Rank 6 source, so it appears in the worked example (§4.1) and in §6.7. The order is never final: the Product Backlog is refined as needed during the Sprint and may be adjusted at the Sprint Review ✅[^sg].
**Use this when:** you order or re-order a Product Backlog, choose between MoSCoW, WSJF and CD3, run a CD3 or WSJF calculation, or answer a stakeholder who wants the order changed.
**Depth:** what the Scrum Guide fixes and leaves open about ordering; an ordering loop built on the Scrum Guide and the Agile Alliance glossary, with cross-references to the techniques; MoSCoW and WSJF with their defining sources' rules and limits; CD3 and when each technique fits (§6.7); a CD3 calculation with real numbers and two DSDM examples; six misconceptions with their harm and what to do instead; conflicts between the sources. Abbreviations: PO = Product Owner; PBI = Product Backlog item; DSDM = Dynamic Systems Development Method; SAFe = Scaled Agile Framework; WSJF = Weighted Shortest Job First; CD3 = Cost of Delay Divided by Duration; MoSCoW = Must Have, Should Have, Could Have, Won't Have this time; HiPPO = Highest Paid Person's Opinion.

## 1. Mental model

### The problem
In Scrum, a Product Owner orders the work for a complex problem into a Product Backlog, but the framework is "purposefully incomplete": various processes, techniques and methods can be employed within it ✅[^sg]. So "what goes first?" gets no answer inside Scrum; it comes from techniques defined by other bodies.

### The thesis
Ordering is a recurring decision, not a one-off sort. The Product Goal is the target, and the rest of the Product Backlog emerges to define "what" will fulfill it ✅[^sg]. The sequence of items changes as a team gains a better understanding of the outcome and the identified solution ✅[^aa]. MoSCoW, WSJF and CD3 are inputs to the decision; the PO stays accountable for it.

*Analogy (ours):* a backlog is a boarding queue at a gate, not a seating chart. The gate agent (the PO) decides who boards next using rules of thumb (connections at risk, families, frequent flyers) and re-orders the queue whenever a late flight lands. The rules help; the agent decides.

### Scope
- **In scope:** the Scrum Guide's rules on ordering and refinement; MoSCoW as the DSDM handbook defines it; WSJF as SAFe's public pages define it; Cost of Delay and CD3 as Black Swan Farming (Rank 6) describes them, in §4.1 and §6; value, learning, risk and dependencies as ordering factors; misconceptions.
- **Not covered:** the Kano model (no free copy of Noriaki Kano's 1984 paper was found, and no secondary source stands in for it); estimation techniques; backlog basics, user stories, INVEST and story mapping, in [practices-and-artifacts.md](practices-and-artifacts.md); who owns and decides the backlog, in [role-and-accountabilities.md](role-and-accountabilities.md).

## 2. Concept architecture

### Scrum's terms
- **Product Goal:** a future state of the product which can serve as a target for the Scrum Team to plan against; it is in the Product Backlog and is the Product Backlog's commitment ✅[^sg].
- **Product Backlog:** "an emergent, ordered list of what is needed to improve the product", and the single source of work undertaken by the Scrum Team ✅[^sg].
- **Ordering:** one of four parts of the PO's accountability for effective Product Backlog management, next to developing and explicitly communicating the Product Goal, creating and clearly communicating items, and keeping the backlog transparent, visible and understood ✅[^sg].
- **Refinement:** breaking down and further defining items into smaller, more precise items; an ongoing activity that adds details such as a description, order, and size ✅[^sg].

### The techniques and what each produces
| Technique | Defined by | What it is and what it outputs |
|---|---|---|
| MoSCoW | DSDM handbook (Agile Business Consortium) | "a prioritisation technique for helping to understand and manage priorities"; a category (Must Have, Should Have, Could Have, Won't Have this time) per requirement, set for the project, the Project Increment and the Timebox ✅[^dsdm] |
| WSJF | SAFe | "a prioritization model used to sequence work for maximum economic benefit", estimated as the relative cost of delay divided by the relative job duration ✅[^safe] |

How they relate: §6.7 gives one Rank 6 source's view of CD3 as a form of WSJF. MoSCoW is a different kind of tool: it sorts into categories, and DSDM calls a simple sequential 1, 2, 3, 4 priority weaker because it deals less effectively with items of similar importance ✅[^dsdm].

## 3. How it works

### 3.1 The ordering loop in Scrum
1. **Order toward one Product Goal.** The Scrum Team must fulfill (or abandon) one objective before taking on the next ✅[^sg].
2. **Keep out what does not serve the goal.** Removing a PBI that does not result in direct progress toward the desired outcome, or enable it, should be as easy as adding one ✅[^aa].
3. **Weigh more than customer value.** SAFe's WSJF weighs time criticality and risk reduction and/or opportunity enablement besides user and business value (§3.3); practitioners' factor lists (learning, risk, dependencies) are in §6.1.
4. **Apply a technique where it fits:** MoSCoW to fix what a timeframe must deliver (§3.2), WSJF to sequence items of different value, urgency and size (§3.3; CD3 in §6.7).
5. **Refine the near items first, with the Developers.** Items a team will work on soon should be small in size and contain sufficient detail for the team to start work ✅[^aa]. The Developers who will do the work size it, and items that can be Done within one Sprint are deemed ready for selection at Sprint Planning ✅[^sg].
6. **Bring the top to Sprint Planning.** The PO ensures attendees are prepared to discuss the most important Product Backlog items and how they map to the Product Goal ✅[^sg].
7. **Re-order as you learn.** At the Sprint Review, the team and stakeholders review what was accomplished and what has changed in their environment, and the Product Backlog may be adjusted to meet new opportunities ✅[^sg].

### 3.2 MoSCoW (DSDM)
1. **Set priorities per timeframe.** A requirement may have three levels of priority: for the project, the Project Increment and this Timebox; at the start of each Timebox, most requirements are Won't Have for that Timebox ✅[^dsdm].
2. **Start low, justify upward, test each Must Have.** DSDM's tips: consider starting with all requirements as Won't Haves and justify why each needs a higher priority; for a proposed Must Have, ask "what happens if this requirement is not met?" If the answer is "cancel the project", it is a Must Have; if any workaround exists, even a manual one, it is not ✅[^dsdm].
3. **Separate Should from Could.** One way DSDM gives is the degree of pain caused by the requirement not being met, measured in terms of business value or numbers of people affected; DSDM finds it very helpful if the team agrees at the start how these lower priorities will be applied ✅[^dsdm].
4. **Balance the effort and review** (limits in §5.2).

### 3.3 WSJF (SAFe)
**WSJF.** SAFe applies WSJF to prioritize backlogs continuously, using relative user and business value, time criticality, risk reduction and/or opportunity enablement, and job size ✅[^safe]. A Scaled Agile trainer describes the steps: score each element in isolation across all jobs, with a modified Fibonacci sequence (1, 2, 3, 5, 8, 13, 20) and guardrails drawn from work done before; sum the three value scores into the cost of delay; divide by job size, which the people responsible for delivering the work set independently of the other values; the highest WSJF goes first ✅[^safe-blog].

## 4. Worked examples

### 4.1 CD3 against first-in, first-out (from a Rank 6 source, Black Swan Farming)
Three features, with Cost of Delay in dollars per week ✅[^cd3]:

| Feature | Cost of Delay | Duration | CD3 score |
|---|---|---|---|
| A | $1,000/week | 5 weeks | 200 |
| B | $4,000/week | 1 week | 4,000 |
| C | $5,000/week | 2 weeks | 2,500 |

**First in, first out (A, B, C).** During A's 5 weeks all three wait: $10,000/week × 5 = $50,000; during B's week, B and C wait: $9,000; during C's 2 weeks: $10,000; total $69,000. **CD3 order (B, C, A):** $10,000 + $12,000 + $5,000 = $27,000, which the page calls a 61% decrease in Delay Cost ✅[^cd3]. (The page prints the running total after B as "$59"; its next sentence uses $59,000.) The feature with the highest Cost of Delay (C) does not go first; B does, because its CD3 score (4,000) is the highest.

### 4.2 MoSCoW per timeframe (DSDM)
- Archiving old data may be a Must Have for the project, yet the solution could likely be used for a few months without it, so DSDM calls it sensible to make it a Should Have or Could Have for the first Project Increment ✅[^dsdm].

### 4.3 WSJF arithmetic (illustration, numbers ours)
No saved source of an allowed rank publishes a WSJF table with numbers (SAFe's detailed guidance is behind a login). The formula of §3.3 ✅[^safe-blog] applied to made-up scores:

| Job | User-business value | Time criticality | Risk reduction / opportunity enablement | Cost of delay (sum) | Job size | WSJF |
|---|---|---|---|---|---|---|
| X | 8 | 3 | 1 | 12 | 3 | 4.0 |
| Y | 3 | 13 | 5 | 21 | 8 | 2.6 |
| Z | 20 | 1 | 2 | 23 | 13 | 1.8 |

Order: X, Y, Z. The job with the most user-business value (Z) goes last because it is the largest.

## 5. Reference & invariants

### 5.1 Scrum Guide 2020
| Rule | Wording |
|---|---|
| The PO is accountable for effective Product Backlog management, including ordering Product Backlog items; the PO may delegate the work but remains accountable ✅[^sg] | is / may / remains |
| The entire organization must respect the PO's decisions, which are visible in the content and ordering of the Product Backlog ✅[^sg] | must |
| The PO is one person, not a committee; those wanting to change the Product Backlog can do so by trying to convince the PO ✅[^sg] | Statement |
| The Developers who will be doing the work are responsible for the sizing; the PO may influence them by helping them understand and select trade-offs ✅[^sg] | may |

### 5.2 MoSCoW (DSDM)
| Rule | Wording |
|---|---|
| **Must Have:** the Minimum Usable SubseT (MUST) of requirements the project guarantees to deliver, for example not legal or unsafe without it. **Should Have:** important but not vital; may be painful to leave out, but the solution is still viable ✅[^dsdm] | Definition |
| **Could Have:** wanted but less important; the main pool of contingency and the first choice to drop when the deadline is at risk. **Won't Have this time:** agreed not to be delivered in this timeframe, recorded in the Prioritised Requirements List so it is not informally reintroduced ✅[^dsdm] | Definition |
| DSDM recommends typically no more than 60% Must Have effort and around 20% Could Have effort; Won't Haves are excluded when calculating effort for a timeframe ✅[^dsdm] | recommends / typically |
| Must Have effort above 60% introduces a risk of failure, unless all four hold: estimates known to be accurate, approach very well understood, team "performing" (Tuckman model), environment understood and low-risk ✅[^dsdm] | Statement |
| A Must Have cannot depend on the delivery of anything other than a Must Have ✅[^dsdm] | cannot |
| Priorities should be kept under continual review as work is completed; the priorities of uncompleted requirements should be reviewed, as a minimum, at the end of each Timebox and each Project Increment ✅[^dsdm] | should |

### 5.3 WSJF (SAFe)
| Item | Value |
|---|---|
| WSJF definition | relative cost of delay ÷ relative job duration; its list of inputs names "job size", and the public page does not say how duration and size relate ✅[^safe] |
| Update rule | "In a flow-based system, priorities must be continuously updated to provide the best economic outcomes"; WSJF ignores sunk costs ✅[^safe] |
| WSJF steps | user-business value + time criticality + risk reduction and/or opportunity enablement = cost of delay, ÷ job size; scale 1, 2, 3, 5, 8, 13, 20; the ordering "isn't final": dependencies and availability of skills stay in view ✅[^safe-blog] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "Ordering means sorting by business value only"
- **What is wrong:** value is one input among several. Mike Cohn names five factors (value, learning, cost, risk and dependencies), says value "rarely tells the whole story", and says an item may move up because it creates important learning, reduces meaningful risk, or enables other valuable work ✅[^cohn]. SAFe's WSJF algorithm uses time criticality and risk reduction and/or opportunity enablement besides user and business value ✅[^safe], and a Scaled Agile trainer sums the three into the cost of delay ✅[^safe-blog].
- **Harm:** Cohn says learning early "can prevent weeks or months of unnecessary work" ✅[^cohn]. In Black Swan Farming's Maersk Line case, a feature with a Cost of Delay of more than $200,000 per week waited 38 weeks in queues, which cost nearly $8m in lost revenue ✅[^bsf-cod].
- **Do instead:** use the five factors "as reminders, not spreadsheet columns for every backlog item" ✅[^cohn]. Atlassian (Rank 5) orders in four steps: evaluate customer needs, assess urgency for feedback, consider implementation complexity (weighing the effort-to-impact ratio), and account for dependencies ✅[^atl]. Which factor comes first is an open conflict (§6.8).

### 6.2 Misconception: "Every item needs a priority number" (or "everything is high priority")
- **What is wrong:** a backlog full of high-priority labels gives no signal; the PO still has to decide what comes first, second, third and not now; and deciding "whether item 147 should be above item 148" wastes time, since items far down are likely to change, split, merge or disappear ✅[^cohn].
- **Harm:** Roman Pichler: if everything is high priority, nothing is; the development team lacks direction, with only a slim chance of creating a successful product. His healthcare example launched as more of a maximum than a minimum viable product, "pretty much bombed", and the company lost significant market share and people ✅[^pichler]. DSDM adds that a strict 1, 2, 3, 4 sequence invites prolonged and heated discussions over whether an item should be one place higher or lower ✅[^dsdm].
- **Do instead:** use a formal method to compare big things against big things, since small items are often too interdependent to rank ✅[^cohn].

### 6.3 Misconception: "The backlog is ordered once, at the start"
- **What is wrong:** Atlassian lists "The product owner prioritizes the backlog at the start of the project but doesn't adjust it as feedback rolls in" as an anti-pattern ✅[^atl], and Cohn calls one-time prioritization a mistake ✅[^cohn]. DSDM says priorities should be kept under continual review (§5.2), SAFe updates them continuously (§5.3), and the Scrum Guide adjusts the backlog at the Sprint Review (§3.1).
- **Harm:** an order set once goes stale: DSDM reviews uncompleted requirements' priorities "to ensure that they are still valid" ✅[^dsdm], and Pichler orders a new or significantly changed backlog initially by risk to avoid "failing late when there are less options to change course" ✅[^pichler].
- **Do instead:** Cohn uses a formal method periodically for bigger planning decisions, then lighter adjustments as the team learns; a PO "should not churn the backlog constantly", but should change it when important new information appears ✅[^cohn]. Atlassian (Rank 5) says POs should review the backlog before each iteration planning meeting, and that once work is in progress, changes should be kept to a minimum, as they disrupt the development team and affect focus, flow, and morale ✅[^atl].

### 6.4 Misconception: "In MoSCoW, almost everything is a Must Have"
- **What is wrong:** DSDM says believing everything is a Must Have "is often symptomatic of insufficient decomposition of requirements" ✅[^dsdm]. Black Swan Farming says MoSCoW users "invariably end up with most of the list under the 'Must have' category" ✅[^bsf-prio].
- **Harm:** if all requirements were genuinely Must Haves, there would be no lower-priority requirements to drop to keep a project on time and budget; and pressure to guarantee Musts, Shoulds and Coulds usually results in padded estimates that give a false perception of success ✅[^dsdm].
- **Do instead:** decompose requirements, start everything as Won't Have, apply the cancel-the-project test (§3.2), and keep Must Have effort within §5.2's limit.

### 6.5 Misconception: "The score makes the decision"
- **What is wrong:** Cohn: "Use the method to improve thinking. Do not let the formula pretend to make the decision"; the PO remains accountable for the decision ✅[^cohn].
- **Harm:** a score leaves out what it does not model; the Scaled Agile trainer says the WSJF ordering "isn't final" and dependencies and availability of skills must stay in view (§5.3).
- **Do instead:** treat the score as one input to the PO's decision.
- **WSJF's additive, relative scores (Rank 6 critique of a Rank 1 definition).** Black Swan Farming argues that Cost of Delay combines value and urgency, so adding time criticality to business value "doesn't make economic sense" and the SAFe algorithm "will almost certainly give you a suboptimal scheduling of options"; with several stakeholders, "One person's relative score of 2 is another person's 8", and scoring turns into an escalation to the HiPPO or horse-trading ✅[^bsf-wsjf]. SAFe's definition governs §3 and §5; the critique matters when you need trade-off decisions, which the page says relative value estimates cannot support, and it holds that any quantified Cost of Delay is better than none ✅[^bsf-wsjf].

### 6.6 Misconception: "The loudest stakeholder, or the HiPPO, sets the order"
- **What is wrong:** the Scrum Guide gives the PO accountability for ordering, as one person, not a committee; others change the backlog by convincing the PO (§5.1).
- **Harm:** Pichler finds features added because a senior stakeholder demands it (HIPPO syndrome), a sign of not knowing who the users are and what value the product should create ✅[^pichler]. Black Swan Farming says most methods in large organisations end up as prioritisation by politics, horse-trading and to some extent popularity, which drives "excessive waste" into the system, and warns of HiPPOs "blind to what they don't know" ✅[^bsf-prio].
- **Do instead:** Pichler deletes the items that do not serve the chosen Product Goal; when stakeholders decide with the PO, he prepares the session, chooses a decision rule (for instance, consent) and asks the Scrum Master or another skilled facilitator to help run it "so that everyone is heard, and nobody dominates" ✅[^pichler]. Scrum Alliance (Rank 5) adds that because the backlog is a direct reflection of the product goal, it makes it easier for the PO to negotiate with a stakeholder or another department that has requests ✅[^sa].

### 6.7 CD3, and choosing a technique
Black Swan Farming (Rank 6) describes CD3 as one specific form of the WSJF queuing method, the one that weights by Cost of Delay; WSJF could weight by other things, such as risk, stakeholder importance or length of time waiting ✅[^cd3]. CD3 divides each item's estimated Cost of Delay by an estimate of its duration, the higher score first; with duration as the denominator it encourages breaking work into smaller batches, and the page says it "works perfectly well enough with noisy inputs on the denominator" ✅[^cd3].

| Technique | Fits, as its source states |
|---|---|
| MoSCoW | a DSDM project where time has been fixed; the method "works particularly well on projects" ✅[^dsdm] |
| WSJF | a flow-based system, where "priorities must be continuously updated to provide the best economic outcomes" ✅[^safe] |
| CD3 | where the defining constraint of the system is the available time of a scarce resource; with other defining constraints, "CD3 is not for you" ✅[^cd3] |

### 6.8 Conflicts between sources
- **"Ordered" versus "prioritized" (Rank 1 versus Rank 3).** The Scrum Guide says "ordered" and "Ordering Product Backlog items" (§2); the Agile Alliance glossary calls the activity "prioritizing product backlog items" ✅[^aa]. The guide governs §1 to §5.
- **Who is accountable (Rank 1 versus Rank 5).** Atlassian says "The product manager is responsible for managing the product backlog", with the product owner leading the effort ✅[^atl]; the Scrum Guide makes the PO accountable (§5.1), and governs in Scrum.
- **Which factor comes first.** ⚖️ open conflict: Pichler orders a new or significantly changed backlog initially by risk, taking into account user, technology and business risks ✅[^pichler]; Cohn says value is usually the first factor POs consider and treats the five factors as reminders ✅[^cohn]. Both are Rank 6; no Rank 1 source settles it.
- **Are relative scores good enough for big items?** ⚖️ open conflict: Cohn says Relative Weighting, RICE, Kano analysis and similar approaches can help by making assumptions visible ✅[^cohn]; Black Swan Farming says even very roughly quantified estimates would be better than relative estimates ✅[^bsf-wsjf]. Both are Rank 6.

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; §1; §2; §3.1; §5.1. [^sg]
- [What is MoSCoW Prioritization?](https://www.agilebusiness.org/dsdm-project-framework/moscow-prioritisation.html) — Agile Business Consortium (DSDM Agile Project Framework handbook), living. Rank 1. Backs: §2; §3.2; §4.2; §5.2; §6.2, §6.3, §6.4, §6.7. [^dsdm]
- [Weighted Shortest Job First](https://framework.scaledagile.com/wsjf) — Scaled Agile, Inc. (SAFe knowledge base), living. Rank 1. Backs: §2; §3.3; §5.3; §6.1, §6.7. [^safe]
- [What is a Product Backlog?](https://www.agilealliance.org/glossary/backlog/) — Agile Alliance glossary, living. Rank 3. Backs: §1; §3.1 steps 2, 5; §6.8. [^aa]
- [Challenge of Economic Prioritization](https://scaledagile.com/blog/the-challenge-of-economic-prioritization/) — Adam Mattis (SAFe Program Consultant Trainer), Scaled Agile blog, 2021. Rank 4. Backs: §3.3; §4.3 formula; §5.3; §6.1. [^safe-blog]
- [What Is a Product Backlog in Scrum?](https://resources.scrumalliance.org/Article/product-backlog-scrum) — Scrum Alliance, living. Rank 5. Backs: §6.6. [^sa]
- [Product backlog: Tips for creation & prioritization](https://www.atlassian.com/agile/scrum/backlogs) — Dan Radigan, Atlassian, living. Rank 5. Backs: §6.1, §6.3, §6.8. [^atl]
- [Cost of Delay](https://blackswanfarming.com/cost-of-delay/) — Black Swan Farming, living. Rank 6. Backs: §6.1 Maersk Line case. [^bsf-cod]
- [Cost of Delay Divided by Duration](https://blackswanfarming.com/cost-of-delay-divided-by-duration/) — Black Swan Farming, living. Rank 6. Backs: §4.1; §6.7. [^cd3]
- [How to Prioritize a Product Backlog](https://www.mountaingoatsoftware.com/agile/product-backlog/how-to-prioritize-a-product-backlog) — Mike Cohn, Mountain Goat Software, 2026. Rank 6. Backs: §6.1, §6.2, §6.3, §6.5, §6.8. [^cohn]
- [Prioritising a Product Backlog When Everything Is Important](https://www.romanpichler.com/blog/prioritising-a-product-backlog-when-everything-is-important/) — Roman Pichler, 2020. Rank 6. Backs: §6.2, §6.3, §6.6, §6.8. [^pichler]
- [SAFe and Weighted Shortest Job First (WSJF)](https://blackswanfarming.com/safe-and-weighted-shortest-job-first-wsjf/) — Black Swan Farming, living. Rank 6. Backs: §6.5, §6.8. [^bsf-wsjf]
- [Prioritisation](https://blackswanfarming.com/prioritisation/) — Black Swan Farming, living. Rank 6. Backs: §6.4, §6.6. [^bsf-prio]

## Related
- [Product Owner practices: Product Backlog, refinement, user stories and story maps](practices-and-artifacts.md) — backlog and refinement basics, INVEST, story mapping.
- [Product Owner deep dive](product-owner-deep-dive.md) — the PO accountability as a whole.
- [Product Owner role and accountabilities](role-and-accountabilities.md) — who decides the backlog, and the committee, clerk and proxy anti-patterns.
- [PO versus product manager versus project manager](../po-vs-product-manager-vs-project-manager.md) — how the jobs divide backlog decisions.

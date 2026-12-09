---
schema: knowledge-doc/v1
type: how-to
topic: software-roles/product-owner
status: verified
applies-to: ["Scrum Guide 2020 (November 2020 version)", "DSDM Agile Project Framework, MoSCoW chapter (Agile Business Consortium), read 2026-12-09", "SAFe knowledge base, WSJF article (public definition only), read 2026-12-09"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [product-owner, product-backlog, ordering, product-goal, refinement, moscow, dsdm, wsjf, safe, cost-of-delay, sprint-review, software-roles]
derived-from: [software-roles/product-owner/product-backlog-ordering-deep-dive.md]
ranked-sources: true
---

# Order a Product Backlog toward a Product Goal

## Summary
**TL;DR:** The Scrum Guide makes the Product Owner (PO) accountable for ordering the Product Backlog toward one Product Goal, but names no technique for doing it ✅[^sg]. Keep only items that serve the goal, weigh urgency and risk as well as value, use MoSCoW (DSDM) to fix what a fixed timeframe must deliver and WSJF (SAFe) to sequence items of different value, urgency and size, then re-order at every chance to learn ✅[^aa] ✅[^dsdm] ✅[^safe]. The techniques inform the order; the PO decides it.
**Use this when:** you are a PO, or someone the PO delegated to, building a first order for a backlog, re-ordering after a Sprint Review, or answering a stakeholder who wants an item moved.
**Not this doc:** the exact MoSCoW rules and WSJF formula → [backlog-ordering-techniques.md](backlog-ordering-techniques.md); who owns the backlog and the committee and proxy anti-patterns → [role-and-accountabilities.md](role-and-accountabilities.md); writing and refining items (user stories, INVEST, story maps) → [practices-and-artifacts.md](practices-and-artifacts.md).

## Goal & prerequisites
**End state:** a Product Backlog that holds one Product Goal and only the items that serve it, with the near items small enough to start, an order whose reasons you can state, and a fixed point at which you will look at the order again.

**Abbreviations:** PO = Product Owner; PBI = Product Backlog item; DSDM = Dynamic Systems Development Method; MoSCoW = Must Have, Should Have, Could Have, Won't Have this time; SAFe = Scaled Agile Framework; WSJF = Weighted Shortest Job First; HiPPO = Highest Paid Person's Opinion.

**In plain words:** ordering a backlog is like planning errands before a shop closes. Some errands must happen today or the day is wasted (MoSCoW's Must Have); among the rest, a quick errand that gets costlier the longer it waits goes before a slow one that can wait (WSJF). You re-plan when a shop changes its hours.

**What the Scrum Guide fixes:**
- The PO is accountable for effective Product Backlog management, which includes ordering PBIs; the PO may delegate the work but remains accountable ✅[^sg].
- The Product Goal is in the Product Backlog, and the Scrum Team must fulfill (or abandon) one objective before taking on the next ✅[^sg].
- The framework is "purposefully incomplete"; tactics for using it "vary widely and are described elsewhere" ✅[^sg]. That is why the ordering techniques below come from DSDM and SAFe, not from Scrum.

**What you need:**
- The current Product Goal, written down.
- The Developers, who size the work ✅[^sg].
- For MoSCoW: a timeframe whose end date is fixed; DSDM writes the technique for "a DSDM project where time has been fixed" ✅[^dsdm].
- For WSJF: the people who can score value, urgency and risk, and the people who deliver the work, who set job size ✅[^safe-blog].

## Steps
1. **Name the one Product Goal you are ordering toward.** Put it in the Product Backlog; the team pursues one at a time ✅[^sg].
2. **Remove the items that do not serve it.** It should be as easy to remove a PBI that does not result in direct progress toward the desired outcome, or enable that progress, as it is to add one ✅[^aa].
3. **Weigh more than customer value.** For each large item, note its user and business value, its time criticality, and its risk reduction and/or opportunity enablement, the inputs SAFe's WSJF uses besides job size ✅[^safe]. Note its dependencies and the skills it needs too ✅[^safe-blog].
4. **If the timeframe is fixed, start every requirement as Won't Have.** DSDM's tip: consider starting with all requirements as Won't Haves, then justify why each needs a higher priority ✅[^dsdm].
5. **Test each proposed Must Have.** Ask "what happens if this requirement is not met?" If the answer is to cancel the project, it is a Must Have; if any workaround exists, even a manual one, it is not ✅[^dsdm].
6. **Split Should Have from Could Have by agreed criteria.** DSDM's way is the degree of pain if the requirement is not met, measured in business value or the number of people affected, and it finds it very helpful if the team agrees at the start how these lower priorities will be applied ✅[^dsdm].
7. **Balance the timeframe.** Keep Must Have effort typically at no more than 60% and the Could Have pool typically around 20%, leaving Won't Haves out of the effort count; make sure no Must Have depends on anything other than a Must Have ✅[^dsdm]. Set the categories again for each Project Increment and Timebox, not only for the project ✅[^dsdm].
8. **Sequence items of different value, urgency and size with WSJF.** Score one element at a time across all jobs on the scale 1, 2, 3, 5, 8, 13, 20, using past work as guardrails; add user-business value, time criticality and risk reduction and/or opportunity enablement into the cost of delay; have the people who deliver the work set job size independently; divide cost of delay by job size; the highest result goes first ✅[^safe-blog]. Formula details and their limits are in [backlog-ordering-techniques.md](backlog-ordering-techniques.md).
9. **Adjust the sequence for what the score leaves out.** The WSJF ordering "isn't final": move items where dependencies or the availability of skills require it, and write down why ✅[^safe-blog].
10. **Refine the top items with the Developers.** Items the team will work on soon should be small and contain enough detail to start ✅[^aa]. The Developers who will do the work size them, and the PO may influence them by helping them understand and select trade-offs ✅[^sg].
11. **Bring the top to Sprint Planning.** Make sure attendees are prepared to discuss the most important PBIs and how they map to the Product Goal ✅[^sg].
12. **Re-order as you learn.** During the Sprint the Product Backlog is refined as needed; at the Sprint Review the team and stakeholders review what was accomplished and what has changed in their environment, and the backlog may be adjusted to meet new opportunities ✅[^sg]. DSDM says priorities "should be kept under continual review" as work is completed, and the priorities of uncompleted requirements should be reviewed, as a minimum, at the end of each Timebox and each Project Increment ✅[^dsdm]. SAFe says that in a flow-based system, priorities "must be continuously updated" ✅[^safe].

## Verify
| Check | Expected result |
|---|---|
| Product Goals in the Product Backlog | Exactly one current Product Goal ✅[^sg] |
| Each PBI | Makes or enables direct progress toward the desired outcome; any that does neither is gone ✅[^aa] |
| Each Must Have | The answer to "what happens if this requirement is not met?" is to cancel; no workaround exists ✅[^dsdm] |
| Must Have effort ÷ total effort of the timeframe, Won't Haves left out | 60% or less, DSDM's typical recommended limit; above 60% only when all four of DSDM's conditions hold (accurate estimates, well-understood approach, a "performing" team, an understood low-risk environment) ✅[^dsdm] |
| Could Have effort ÷ total effort of the timeframe | Around 20% ✅[^dsdm] |
| Dependencies of Must Haves | None on a Should Have, Could Have or Won't Have ✅[^dsdm] |
| WSJF inputs | Every job has all four scores from the 1–20 scale, and job size came from the people who deliver the work ✅[^safe-blog] |
| WSJF order against the final order | Same, except where a written reason names a dependency or a missing skill ✅[^safe-blog] |
| Top items | Each can be Done within one Sprint and was sized by the Developers ✅[^sg] |
| After each Sprint Review | The order was inspected against what changed, and adjusted where new opportunities appeared ✅[^sg] |
| Who set the order | One person, the PO, not a committee ✅[^sg] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Items that would teach the team something or reduce risk sit near the bottom | The order follows value only. Mike Cohn (Rank 6): value "rarely tells the whole story"; an item may move up because it creates important learning, reduces meaningful risk, or enables other valuable work ✅[^cohn] | Step 3. Cohn treats value, learning, cost, risk and dependencies "as reminders, not spreadsheet columns" ✅[^cohn]; learning early "can prevent weeks or months of unnecessary work" ✅[^cohn]. Atlassian (Rank 5) orders in four steps: customer needs, urgency for feedback, implementation complexity, dependencies ✅[^atl] |
| Everything is labelled high priority | Roman Pichler (Rank 6): if everything is high priority, nothing is, and the development team lacks direction ✅[^pichler] | Steps 4–7: categories with an effort limit force the choice |
| Long debates over whether one small item sits one place higher | Items far down are likely to change, split, merge or disappear (Cohn) ✅[^cohn]; DSDM says a 1, 2, 3, 4 sequence invites prolonged and heated discussions over one place up or down ✅[^dsdm] | Compare big things against big things with a formal method, and spend no time placing small far-down items precisely ✅[^cohn] |
| The order was set at the start and never changed | Atlassian (Rank 5) lists this as an anti-pattern ✅[^atl]; Cohn calls one-time prioritization a mistake ✅[^cohn] | Step 12. Cohn: a formal method periodically for bigger decisions, then lighter adjustments; do not churn the backlog constantly, but change it when important new information appears ✅[^cohn]. Atlassian: review before each iteration planning meeting, and keep changes to a minimum once work is in progress ✅[^atl] |
| Most of the MoSCoW list is Must Have | DSDM: "often symptomatic of insufficient decomposition of requirements" ✅[^dsdm]. Black Swan Farming (Rank 6) says MoSCoW users "invariably end up" with most items as Must have ✅[^bsf-prio] | Decompose the requirements, then rerun steps 4–7. If all were Must Haves, nothing would be left to drop to stay on time and budget ✅[^dsdm] |
| The team is pushed to guarantee every Must, Should and Could | DSDM: this usually results in padded estimates that give a false perception of success ✅[^dsdm] | Guarantee only the Must Haves; keep the Could Have pool as contingency (step 7) |
| A WSJF score is presented as the decision | Cohn: "Do not let the formula pretend to make the decision" ✅[^cohn] | Step 9; the PO remains accountable for the order ✅[^sg] |
| The loudest stakeholder, or the HiPPO, sets the order | Pichler sees items added because a senior stakeholder demands it ("HIPPO syndrome"), and links such additions to not knowing who the users are and what value the product should create for them ✅[^pichler]. Black Swan Farming: prioritisation by politics and horse-trading drives "excessive waste" into the system ✅[^bsf-prio] | Others change the backlog by trying to convince the PO, who is one person, not a committee ✅[^sg]. Pichler advises deleting the items that do not serve the chosen Product Goal; to decide with stakeholders, he advises preparing the session, choosing a decision rule (for instance, consent) and asking the Scrum Master or another skilled facilitator to help run it ✅[^pichler]. Scrum Alliance (Rank 5): a backlog that reflects the Product Goal makes it easier to negotiate with a stakeholder who has requests ✅[^sa] |
| Stakeholders' relative WSJF scores differ wildly | Black Swan Farming: "One person's relative score of 2 is another person's 8"; with several stakeholders scoring becomes an escalation to the HiPPO or horse-trading ✅[^bsf-wsjf] | See the second open conflict below |
| A guide says the product manager manages the backlog | Atlassian (Rank 5): "The product manager is responsible for managing the product backlog", with the product owner leading the effort ✅[^atl] | In Scrum the Scrum Guide (Rank 1) governs: the PO is accountable for ordering ✅[^sg] |

**Which factor comes first.** ⚖️ open conflict: Pichler recommends prioritising "a new or significantly changed product backlog initially by risk", taking user, technology and business risks into account ✅[^pichler]; Cohn says value is usually the first factor POs consider and treats the five factors as reminders ✅[^cohn]. Both are Rank 6, and no Rank 1 source settles it; step 3 weighs all of them and takes no side.

**Are relative scores good enough for big items?** ⚖️ open conflict: Cohn says formal methods such as Relative Weighting can help by making assumptions visible ✅[^cohn]; Black Swan Farming says even very roughly quantified estimates would be better than relative estimates ✅[^bsf-wsjf]. Both are Rank 6.

## Takeaways
- Order toward one Product Goal and remove every item that neither makes nor enables progress toward it. [rule-candidate]
- Use MoSCoW to fix what a fixed timeframe must deliver and WSJF to sequence the rest; neither replaces the PO's decision.
- Keep Must Have effort typically at or under 60% of a timeframe, as DSDM recommends, and above it only when all four of DSDM's conditions hold. [rule-candidate]
- Look at the order again at least at every Sprint Review, and whenever important new information appears.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [The 2020 Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Goal & prerequisites; Steps 1, 10–12; Verify; Troubleshooting, accountability. [^sg]
- [What is MoSCoW Prioritization?](https://www.agilebusiness.org/dsdm-project-framework/moscow-prioritisation.html) — Agile Business Consortium (DSDM Agile Project Framework handbook), living. Rank 1. Backs: Summary; Goal & prerequisites; Steps 4–7, 12; Verify; Troubleshooting. [^dsdm]
- [Weighted Shortest Job First](https://framework.scaledagile.com/wsjf) — Scaled Agile, Inc. (SAFe knowledge base), living. Rank 1. Backs: Summary; Steps 3, 12. [^safe]
- [What is a Product Backlog?](https://www.agilealliance.org/glossary/backlog/) — Agile Alliance glossary, living. Rank 3. Backs: Summary; Steps 2, 10; Verify. [^aa]
- [Challenge of Economic Prioritization](https://scaledagile.com/blog/the-challenge-of-economic-prioritization/) — Adam Mattis (SAFe Program Consultant Trainer), Scaled Agile blog, 2021. Rank 4. Backs: Goal & prerequisites; Steps 3, 8, 9; Verify. [^safe-blog]
- [What Is a Product Backlog in Scrum?](https://resources.scrumalliance.org/Article/product-backlog-scrum) — Scrum Alliance, living. Rank 5. Backs: Troubleshooting, stakeholder negotiation. [^sa]
- [Product backlog: Tips for creation & prioritization](https://www.atlassian.com/agile/scrum/backlogs) — Dan Radigan, Atlassian, living. Rank 5. Backs: Troubleshooting, four steps, ordered-once anti-pattern, who manages the backlog. [^atl]
- [How to Prioritize a Product Backlog](https://www.mountaingoatsoftware.com/agile/product-backlog/how-to-prioritize-a-product-backlog) — Mike Cohn, Mountain Goat Software, 2026. Rank 6. Backs: Troubleshooting; both open conflicts. [^cohn]
- [Prioritising a Product Backlog When Everything Is Important](https://www.romanpichler.com/blog/prioritising-a-product-backlog-when-everything-is-important/) — Roman Pichler, 2020. Rank 6. Backs: Troubleshooting; first open conflict. [^pichler]
- [SAFe and Weighted Shortest Job First (WSJF)](https://blackswanfarming.com/safe-and-weighted-shortest-job-first-wsjf/) — Black Swan Farming, living. Rank 6. Backs: Troubleshooting, relative scores; second open conflict. [^bsf-wsjf]
- [Prioritisation](https://blackswanfarming.com/prioritisation/) — Black Swan Farming, living. Rank 6. Backs: Troubleshooting, Must Have overload and politics. [^bsf-prio]
- `knowledge/software-roles/product-owner/product-backlog-ordering-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/product-backlog-ordering-2026-12-09/` — the research run: saved page texts (`cache/`), fact ledgers and the run report.

## Related
- [product-backlog-ordering-deep-dive.md](product-backlog-ordering-deep-dive.md) — the full investigation, with a Cost of Delay worked example and every misconception's harm.
- [backlog-ordering-techniques.md](backlog-ordering-techniques.md) — MoSCoW's and WSJF's exact rules, with their modal verbs.
- [role-and-accountabilities.md](role-and-accountabilities.md) — why the PO, not a committee, decides the order.
- [practices-and-artifacts.md](practices-and-artifacts.md) — Product Backlog and refinement rules, user stories and story maps.
- [Scrum master](../scrum-master/index.md) — facilitation, which a stakeholder ordering session can draw on.
- [Project manager](../project-manager/index.md) — baselines and change control, a different way to manage scope.
- [Product owner subtopic](index.md) and [Software delivery roles](../index.md).

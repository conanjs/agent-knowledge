---
schema: knowledge-doc/v1
type: concept
topic: software-roles/product-owner
status: verified
applies-to: ["Scrum Guide 2020 (November 2020 version)", "sources read 2026-12-08"]
last-verified: 2026-12-09
last-updated: 2026-12-09
tags: [scrum, product-owner, accountability, product-goal, product-backlog, ordering, decision-rights, sprint-cancellation, stakeholders, velocity, anti-patterns, software-roles]
derived-from: [software-roles/product-owner/product-owner-deep-dive.md]
ranked-sources: true
---

# The Product Owner accountability: value, the Product Backlog and decision rights

## Summary
**TL;DR:** Under the 2020 Scrum Guide, the Product Owner (PO) is one person, not a committee, accountable for maximizing the value of the product and for effective Product Backlog management, and the entire organization must respect the PO's decisions ✅[^sg]. Anyone else who wants the Product Backlog changed does it by trying to convince the PO, and only the PO has the authority to cancel a Sprint ✅[^sg].
**Use this when:** you need to say what a PO owns and may decide, who else may change the backlog or the Sprint, or how the PO works with the Developers, the Scrum Master and stakeholders; or you meet one of three misconceptions: the PO as a committee, the PO as a backlog clerk or proxy, velocity as a measure of value.
**Not this doc:** backlog, refinement, story and story-map rules → [practices-and-artifacts.md](practices-and-artifacts.md); the related product manager job and its levels → [skills-by-level.md](skills-by-level.md); the full comparison of PO, product manager and project manager → [po-vs-product-manager-vs-project-manager.md](../po-vs-product-manager-vs-project-manager.md).

## Problem
In Scrum, a Product Owner orders the work for a complex problem into a Product Backlog, and the PO may represent the needs of many stakeholders in it ✅[^sg]. Many people want things from one list. When the organization does not know who decides, the list gets owned by a group, by a ticket writer who relays requests, or by a manager who overrules the PO. The guide's authors rewrote the 2020 version partly for this reason: they wanted to eliminate a "team within a team" that had led to "proxy" or "us and them" behavior between the PO and the Development Team ✅[^sgrev].

## Mental model
**Analogy** (this doc's own, not a source's): the PO is like the curator of a museum's single exhibition hall. Departments, donors and visitors propose pieces; the curator alone decides what goes on the walls and in what order. The curator may have assistants write the labels and still answers for the exhibition. Anyone who wants a different exhibition has to persuade the curator.

**Artifact:** a change map for one Scrum Team. Each line names a change, who decides it and the guide's wording; the claims are sourced in How it works below.

```text
Change wanted                          Decided by                  Guide wording
-------------------------------------  --------------------------  ---------------------------------------------
Add, remove or reorder a backlog item  Product Owner               others "can do so by trying to convince" the PO
Set or communicate the Product Goal    Product Owner               PO accountable; may delegate the work
Size a backlog item                    Developers doing the work   PO "may influence" by explaining trade-offs
Pick the items for this Sprint         Developers, with the PO     selected "through discussion with the PO"
How selected items get built           Developers                  "sole discretion of the Developers"
Sprint Backlog scope mid-Sprint        Developers and PO           negotiated "without affecting the Sprint Goal"
Cancel the Sprint                      Product Owner only          "could be cancelled if the Sprint Goal becomes obsolete"
```

Read it by column: the PO decides what and in what order; the Developers decide size and how; the Sprint Goal limits what anyone changes during a Sprint.

## How it works
**1. Two accountabilities.** The PO is accountable for maximizing the value of the product resulting from the Scrum Team's work, and how this is done may vary widely across organizations, Scrum Teams and individuals ✅[^sg]. The PO is also accountable for effective Product Backlog management, which includes developing and explicitly communicating the Product Goal, creating and clearly communicating Product Backlog items, ordering them, and ensuring the Product Backlog is transparent, visible and understood ✅[^sg].

**2. Delegation keeps the accountability.** The PO may do that backlog work or may delegate the responsibility to others; regardless, the PO remains accountable ✅[^sg].

**3. Authority.** For POs to succeed, the entire organization must respect their decisions; those decisions are visible in the content and ordering of the Product Backlog and through the inspectable Increment at the Sprint Review ✅[^sg].

**4. One person, many stakeholders.** The PO is one person, not a committee, and may represent the needs of many stakeholders in the Product Backlog; those wanting to change the Product Backlog can do so by trying to convince the PO ✅[^sg]. If Scrum Teams become too large, they should consider reorganizing into multiple cohesive Scrum Teams focused on the same product, which should share the same Product Goal, Product Backlog and Product Owner ✅[^sg].

**5. What the PO steers by.** The Product Goal is a future state of the product that the Scrum Team plans against; it is in the Product Backlog, and the team must fulfill (or abandon) one objective before taking on the next ✅[^sg]. The Product Backlog is an emergent, ordered list and the single source of work undertaken by the Scrum Team ✅[^sg]. Since the 2011 guide it is "ordered" instead of "prioritized", to give the PO flexibility to optimize value in their unique circumstances ✅[^sgrev].

**6. Interface with the Developers.**
- *Refinement:* the Developers who will do the work are responsible for sizing; the PO may influence them by helping them understand and select trade-offs ✅[^sg].
- *Sprint Planning:* the PO makes sure attendees are prepared to discuss the most important items and how they map to the Product Goal, and opens the "why" topic by proposing how the product could gain value and utility in this Sprint ✅[^sg]. The whole team then agrees a Sprint Goal, which must be finalized before Sprint Planning ends; the Developers pick the items, through discussion with the PO ✅[^sg]. Turning those items into an Increment is the Developers' sole discretion ✅[^sg].
- *During the Sprint:* when the work differs from what the Developers expected, they and the PO renegotiate the Sprint Backlog's scope, and the Sprint Goal stays unaffected ✅[^sg]. A PO who is actively working on Sprint Backlog items takes part in the Daily Scrum as a Developer ✅[^sg].

**7. Interface with the Scrum Master.** The Scrum Master serves the PO by helping find techniques for effective Product Goal definition and Product Backlog management, helping the Scrum Team understand the need for clear and concise Product Backlog items, helping establish empirical product planning for a complex environment, and facilitating stakeholder collaboration when it is requested or needed ✅[^sg]. The Scrum Master side is in [Scrum master: role and accountabilities](../scrum-master/role-and-accountabilities.md).

**8. Interface with stakeholders.** At the Sprint Review the Scrum Team presents the results of its work to key stakeholders, progress toward the Product Goal is discussed, and the Product Backlog may also be adjusted to meet new opportunities; the review is a working session that the Scrum Team should avoid limiting to a presentation ✅[^sg].

**9. Sprint cancellation.** The guide's exact words: "A Sprint could be cancelled if the Sprint Goal becomes obsolete. Only the Product Owner has the authority to cancel the Sprint." ✅[^sg]

**10. Why the guide says "accountability".** The 2020 revision left one Scrum Team focused on one objective, with three sets of accountabilities: PO, Scrum Master and Developers ✅[^sgrev].

## Worked example
One illustrative Sprint (the team, goal and requests are this doc's own; each rule applied is the guide's). A Scrum Team runs two-week Sprints. Its Sprint Goal for Sprint 14 is "customers can pay by card at checkout".

1. **Day 3.** The sales director wants "export invoices to CSV" built this Sprint and asks a Developer to slip it in. The Developer sends the director to the PO: those wanting to change the Product Backlog can do so by trying to convince the PO ✅[^sg].
2. **Day 3, the PO decides.** Convinced the export has value, the PO adds it to the Product Backlog in third place. The decision is now visible in the backlog's content and ordering ✅[^sg]. It does not enter Sprint 14: the Developers select items for a Sprint through discussion with the PO at Sprint Planning ✅[^sg], so the export waits for Sprint 15 Planning.
3. **Day 6, scope changes.** The payment provider needs an extra fraud check, so the work is bigger than expected. The Developers and the PO agree to drop "remember my card" from the Sprint Backlog; the Sprint Goal stays as it was, as the guide requires of such a negotiation ✅[^sg].
4. **Day 8, a branch not taken.** Had the company dropped card payments for bank transfers, the Sprint Goal would have become obsolete; the Sprint could then be cancelled, and only the PO could cancel it ✅[^sg]. The company does not, so the Sprint continues.
5. **Day 10, Sprint Review.** The team shows card checkout to the director and other key stakeholders, progress toward the Product Goal is discussed, and the PO moves the CSV export to first place for Sprint 15, since the guide lets the Product Backlog be adjusted to meet new opportunities ✅[^sg].

Result: one stakeholder request, one mid-Sprint change and one possible cancellation, and every decision sat with the person the change map names.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "The PO can be a committee" | Roman Pichler describes a product owner committee as a group with no one in charge, at risk of endless meetings with conflicting interests and politics, "death by committee" ✅[^pichler] | The guide says the PO is one person, not a committee, and several Scrum Teams on one product should share one PO ✅[^sg] |
| Scaling with several product owners | Pichler's fix is one person in charge who guides the other product owners and facilitates decision making ✅[^pichler] | The guide (Rank 1) governs: one PO per product, shared across teams ✅[^sg]. Pichler's structure (Rank 6) is a scaling practice outside the guide's model |
| "The PO is a backlog clerk" | When the role is split so the "product owner" is little more than a product backlog item writer, Pichler reports old barriers reinforced, blurred responsibility and authority, handoffs, delays and other waste ✅[^pichler] | The guide makes the PO accountable for value and for ordering the backlog ✅[^sg] |
| A proxy PO stands in | Pichler calls a proxy, a placeholder for an overworked, partial or distant PO, an attempt to superficially treat a systemic issue ✅[^pichler] | The 2020 revision aimed to remove the split that led to "proxy" behavior ✅[^sgrev]. Delegation is not proxying: the PO may delegate the backlog work and remains accountable ✅[^sg] |
| The PO is overruled | Mike Cohn: when a PO is overruled routinely, team members quickly learn to think of all decisions as tentative ✅[^cohn]; Pichler: a PO who lacks authority struggles to align team, stakeholders and customers or to exclude requirements from the release ✅[^pichler] | The guide says the entire organization must respect the PO's decisions ✅[^sg]. Cohn's remedy: write each PO responsibility on a sticky note and sort them with the overruling party into piles of yours, theirs and shared ✅[^cohn] |
| "Velocity equals value delivered" | Velocity is the total of the effort estimates of the user stories completed in an iteration ✅[^aa-glossary]. Josh Seiden: it shows how much work the team produces and nothing about whether that work creates value; once it is used to evaluate performance, teams size stories smaller, deprioritize exploratory work and skip validation ✅[^seiden] | No Rank 1 source refutes this: the 2020 guide's text never mentions velocity ✅[^sg]. The refutation rests on the Agile Alliance definition (Rank 3) and Seiden (Rank 6); what the guide does say is that the PO is accountable for maximizing value and that the Sprint Review inspects the outcome of the Sprint ✅[^sg] |
| A stakeholder pushes an "urgent" change into the Sprint | Cohn: many such changes only feel urgent because stakeholders are making noise; write the idea down for the next Sprint Planning and let the Scrum Master push back ✅[^cohn] | During the Sprint, no changes are made that would endanger the Sprint Goal ✅[^sg] |
| The PO also builds items | The PO joins the Daily Scrum as a Developer ✅[^sg] | The Daily Scrum is a 15-minute event for the Developers ✅[^sg] |
| "Scrum gives refinement 10% of the Sprint" | Pichler writes that Scrum allocates up to 10% of the team's availability in the Sprint to working with the PO ✅[^pichler] | The 2020 guide calls refinement an ongoing activity and gives no share ✅[^sg]; treat 10% as Pichler's figure, not a 2020 Scrum rule |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| PO does all backlog work personally | None stated by the cited sources | Pichler: an overworked PO can become a bottleneck, neglecting discovery, strategy and refinement, missing Sprint Planning or Review, and being unavailable for questions ✅[^pichler] |
| PO delegates backlog work | Allowed by the guide, with the PO still accountable ✅[^sg] | The delegate must not become a stand-in for a PO who is absent, which Pichler calls a proxy ✅[^pichler] |
| PO works away from the team | None stated by the cited sources | Pichler reports mistrust, miscommunication, misalignment and slow progress, and advises collocating PO, Scrum Master and team ✅[^pichler] |

## Takeaways
- Name one PO per product, even when several Scrum Teams work on it; route every stakeholder request to that person. [rule-candidate]
- A PO may delegate backlog work but never the accountability; a proxy for an absent PO is not delegation.
- Do not report velocity as value: it adds up effort estimates, and the guide's measures are value and the outcome inspected at the Sprint Review. [rule-candidate]
- Quote the cancellation rule as written: "could be cancelled if the Sprint Goal becomes obsolete", and only the PO may cancel.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-09

## References
- [Scrum Guide](https://scrumguides.org/scrum-guide.html) — Ken Schwaber and Jeff Sutherland, 2020. Rank 1. Backs: Summary; Problem; How it works 1–9; Worked example; Edge cases; Trade-offs. [^sg]
- [Scrum Guide Revisions](https://scrumguides.org/revisions.html) — Ken Schwaber and Jeff Sutherland (scrumguides.org), 2020. Rank 1. Backs: Problem; How it works 5 and 10; Edge cases, proxy. [^sgrev]
- [Agile Glossary and Terminology](https://agilealliance.org/agile101/agile-glossary/) — Agile Alliance, living. Rank 3. Backs: Edge cases, velocity definition. [^aa-glossary]
- [Mastering Common Product Owner Challenges](https://www.romanpichler.com/blog/avoiding-common-product-owner-mistake/) — Roman Pichler, 2010 (updated 2022). Rank 6. Backs: Edge cases, committee, clerk, proxy, authority, 10%; Trade-offs. [^pichler]
- [What Product Owners Do & 7 Mistakes to Avoid](https://www.mountaingoatsoftware.com/blog/what-product-owners-do-7-product-owner-mistakes-to-avoid) — Mike Cohn (Mountain Goat Software), 2023. Rank 6. Backs: Edge cases, overruled PO, interrupting the Sprint. [^cohn]
- [Why 'Velocity' Is a Vanity Metric (And What to Measure Instead)](https://www.senseandrespond.co/blog/velocity-vanity-metric) — Josh Seiden (Sense & Respond Learning), undated. Rank 6. Backs: Edge cases, velocity. [^seiden]
- `knowledge/software-roles/product-owner/product-owner-deep-dive.md` — the verified deep dive this doc was synthesized from (local artifact, not a fact source).
- `research/software-roles/product-owner-2026-12-08/` — the research run: saved page texts (`cache/`), fact ledgers and the run report.

## Related
- [product-owner-deep-dive.md](product-owner-deep-dive.md) — the full investigation, with every anti-pattern and term change.
- [practices-and-artifacts.md](practices-and-artifacts.md) — Product Backlog, refinement, user stories, INVEST and story mapping rules.
- [skills-by-level.md](skills-by-level.md) — the UK government product manager levels and skills.
- [po-vs-product-manager-vs-project-manager.md](../po-vs-product-manager-vs-project-manager.md) — where the PO, product manager and project manager differ.
- [Scrum master](../scrum-master/index.md) and [Project manager](../project-manager/index.md) — the neighbouring roles.
- [Product owner subtopic](index.md) and [Software delivery roles](../index.md).

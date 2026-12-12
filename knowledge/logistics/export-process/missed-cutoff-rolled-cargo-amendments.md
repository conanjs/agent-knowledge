---
schema: knowledge-doc/v1
type: concept
topic: logistics/export-process
status: draft
applies-to: ["ocean exports, FCL, carrier practice varies"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [logistics, export, cut-off, rolled-cargo, amendment, bill-of-lading]
---

# Missed cut-off, rolled cargo and amendments in an export

## Summary
**TL;DR:** A cargo is "late" in two ways: the exporter misses the cut-off (the box arrives after the carrier stopped accepting it), or the carrier rolls it (leaves a box that was on time off the vessel). Separately, shipping documents and the customs declaration may need amending, and the later the change, the higher the cost. What each costs and allows is carrier- and country-specific, so this doc gives the pattern and the questions to ask.
**Use this when:** a container may not make its sailing, a rolled-cargo notice arrives, or a bill of lading (B/L), VGM or customs declaration must be corrected.
**Not this doc:** the normal flow → the end-to-end FCL export concept doc in this folder; the day-by-day checklist → the exporter checklist (same folder).

## Problem
Exporters plan around the vessel's departure date but a box can fall off the sailing for reasons that are theirs (late truck, missing VGM, customs hold) or the carrier's (overbooked vessel, weight limits). A corrected document that is cheap before sailing can be expensive or impossible afterwards, and a delay can push a shipment past the letter of credit (L/C) deadline.

## Mental model
**Analogy:** a train with closing doors. Arrive after the doors close and you wait for the next train (missed cut-off). The conductor can also leave a ticketed passenger on the platform because the train is full (rolled). Changing the name on a ticket is free at home, costs a fee at the gate and is not possible once the train has left.

**Artifact:** how the cost of a change grows.
```
booking ─► VGM ─► gate-in ─► loading ─► sailed ─► arrived
 free       small   fee,       fee,       amendment   hard: reissue,
 change     fee     may roll   may roll   fee + reissue  indemnity, bank
```

## How it works
**1. Cut-offs.** The carrier or terminal sets several: gate-in (box accepted), VGM (mass declared), documents or shipping instructions (draft B/L data), and sometimes customs clearance. Maersk's Vietnam page lists a container-yard (gate-in) cut-off per service and a shipping-instruction cut-off 12 to 36 hours before it, depending on destination ✅[^3]; the VGM deadline and any customs-clearance cut-off are carrier-specific ⚠️ unverified. Cut-offs protect the stowage plan: the terminal needs time to plan where each box sits on the ship, and the VGM must be known for that plan; the shipper is the party responsible for the VGM under the safety-of-life-at-sea (SOLAS) rule, and a container without it must not be loaded ✅[^1].

**2. Missed cut-off.** The box is not accepted for the sailing. Maersk's Vietnam page warns that missing deadlines or procedures may lead to shut-out or misrouting at the shipper's expense ✅[^3]; under Maersk Spot terms, cancelling less than 7 days before the estimated departure, or not delivering the goods on time, costs a per-container no-show fee ✅[^5]. Usual options: book the next sailing (a new booking, with the original booking cancelled), ask the carrier for a late gate-in on the same sailing (sometimes with a surcharge) ⚠️ unverified, or switch to another carrier. The container may sit in the terminal and incur storage while you decide ⚠️ unverified.

**3. Rolled cargo.** The carrier moves a box from the booked vessel to a later one; Maersk describes a rolled shipment as one not loaded onto the vessel it was meant to sail on. ✅[^4] Reasons Maersk names: carrier capacity falling while demand rises, missing or wrong documentation, and customs holds ✅[^4]; port congestion, strikes and schedule changes cause delay more broadly ✅[^4]. Weight or stability limits and a late vessel arrival are also commonly given reasons ⚠️ unverified. Under Maersk Spot terms only cargo marked "rollable" can be rolled, only once, at the load port or a transshipment port; a lane-dependent Rollable Compensation Fee is paid, and rate and free time stay as confirmed ✅[^5]. Whether other carriers compensate, and whether bills of lading limit liability for delay, is ⚠️ unverified.

**4. Amendments.** Three kinds, each with its own gate:

| Item | Cheap until | Usually costs after | Note |
|---|---|---|---|
| Booking details (quantity, container type, port) | Departure (Maersk Spot allows changes before the scheduled departure, possibly repriced) ✅[^5] | Amendment fee, change-of-destination fee or a new price for added equipment ✅[^5]; cancellation and rebooking | Carrier-specific; the cut-off itself may be stricter ⚠️ unverified |
| Shipping instructions and draft B/L | B/L cut-off (Maersk Vietnam: shipping-instruction, SI, cut-off 12 to 36 hours before the container-yard, CY, cut-off; draft within 8 working hours of a proper SI) ✅[^3] | Amendment fee per change; a reissue after sailing | Maersk Vietnam names no fee amounts ✅[^3]; B/L fields: shipper, consignee, notify party, description, weights ⚠️ unverified |
| VGM | The VGM cut-off | Late-acceptance fee, or the carrier weighs for you | The shipper is responsible for the VGM ✅[^1] |
| Export customs declaration | Before clearance or loading | An amendment procedure with customs; sometimes penalties | Rules and fees are national; the declaration can be changed within limits ⚠️ unverified |

## Worked example
Illustrative dates and amounts, not a tariff. Booking: vessel departs Fri 2026-03-13; cut-off for cargo Wed 2026-03-11 17:00. The L/C's latest shipment date is Sun 2026-03-15.

| Date and time | Event | Consequence |
|---|---|---|
| Wed 2026-03-11 14:00 | Customs moves the declaration to the red channel; inspection is booked for the next morning | Truck waits |
| Wed 2026-03-11 19:30 | Inspection is not possible; truck reaches the gate | After the 17:00 cut-off, not accepted |
| Thu 2026-03-12 | Forwarder asks for late gate-in; the carrier refuses; next sailing is Fri 2026-03-20 | Latest shipment date will be missed by 5 days |
| Thu 2026-03-12 | Exporter asks the buyer to amend the L/C to Fri 2026-03-27 through its bank; buyer agrees and the bank issues an amendment on Mon 2026-03-16 (an L/C cannot be amended without the issuing bank, any confirming bank and the beneficiary agreeing, Article 10(a) of the ICC's Uniform Customs and Practice for Documentary Credits, UCP 600 ✅[^2]) | Shipment on 2026-03-20 now complies |
| Fri 2026-03-20 | Box loaded; B/L issued 2026-03-23 with the shipped-on-board date 2026-03-20 | Presented to the bank under the amended terms |

Costs (illustrative): holding the box (yard storage or trucker waiting) for the 8 days Thu 2026-03-12 to Thu 2026-03-19 at VND 400,000 per day = VND 3,200,000, plus an L/C amendment fee of USD 60 paid by the buyer. The box never passed the gate, so this is not terminal storage. Had the L/C not been amended, the B/L showing 2026-03-20 would have been after the 2026-03-15 latest shipment date; the B/L issue date counts as the shipment date unless an on-board notation gives another ✅[^2] and a bank may refuse a non-compliant presentation ✅[^2]. Presentation check: 21 calendar days after the 2026-03-20 shipment date is Fri 2026-04-10, the last day to present (Article 14(c)) ✅[^2]; weekdays of all dates in the table were checked.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The carrier rolls the box | New vessel and ETD are advised; the B/L shipment date follows the actual loading | The B/L issue date, or the on-board notation date, is the shipment date ✅[^2] |
| The B/L has an error found after sailing | The carrier reissues it for a fee; for negotiable originals, the old set must be returned ⚠️ unverified | The original set is a document of title |
| The buyer asks to change the consignee while the cargo is at sea | Possible through the shipper and carrier, with approval of the B/L holder, and fees | The B/L controls delivery ⚠️ unverified |
| The L/C date is missed | Payment under the L/C is at risk; negotiate an amendment or switch payment terms | A bank may refuse a non-compliant presentation ✅[^2] |
| The declaration needs changing after loading | The customs amendment process applies, with possible penalties | Customs requires the declaration to match the shipment ⚠️ unverified: national rule |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Deliver to the terminal early (day before cut-off) | Margin for customs, VGM or queue problems | Possible terminal storage charge for the early days ⚠️ unverified |
| Accept the next sailing | Certain, with no premium | Delay, L/C risk, cash flow |
| Air-freight or switch carrier | Meets the date | Much higher cost ⚠️ unverified |

## Takeaways
- Aim to gate in at least one working day before the cut-off, and record the cut-offs from the booking confirmation. [rule-candidate]
- Correct the draft B/L before sailing: after sailing the same change is a reissue. [rule-candidate]
- When a delay threatens an L/C date, ask for the L/C amendment the same day. [rule-candidate]

## Verification status
- Verified: 19 claims (✅) · Unverified: 13 claims (⚠️) · Last verified: 2026-12-10

## References
- [Verification of the gross mass of a packed container](https://imo.org/en/OurWork/Safety/Pages/Verification-of-the-gross-mass.aspx) — International Maritime Organization (IMO), living. Backs: How it works (VGM responsibility). [^1]
- [UCP 600](https://library.iccwbo.org/content/tfb/RULES/tfb-ucp600-rules.htm) — International Chamber of Commerce (ICC), 2007. Rank 1. Backs: Worked example; Edge cases. [^2]
- [Shipping to and from Vietnam: export](https://www.maersk.com/local-information/asia-pacific/vietnam/export) — Maersk, living. Carrier practice, rank 3. Backs: How it works 1-2; amendments table. [^3]
- [9 reasons why your container might be delayed](https://www.maersk.com/logistics-explained/transportation-and-freight/2023/08/28/cargo-delays) — Maersk, 2023. Carrier explainer, rank 3. Backs: How it works 3. [^4]
- [Shipping with Maersk Spot: rollable cargo, cancellations and booking amendments](https://www.maersk.com/news/articles/2024/03/05/rollable-cargo-cancellations-and-booking-amendments-terms) — Maersk, 2024. Carrier terms for one product (Spot), rank 3. Backs: How it works 2-4; Trade-offs. [^5]

[^1]: Read 2026-12-10 (IMO page).
[^2]: Read 2026-12-10 (ICC digital library page); Articles 10(a), 14(c), 16(a), 20(a)(ii).
[^3]: Read 2026-12-10. Carrier-specific procedure.
[^4]: Read 2026-12-10. The article does not mention weight limits or cut-off times.
[^5]: Read 2026-12-10. Terms of one Maersk product; other carriers and products differ.

## Related
- [glossary.md](../glossary.md)
- [../container-operations/booking-cutoffs-and-vgm.md](../container-operations/booking-cutoffs-and-vgm.md) (cut-offs and the VGM rules in full)
- [ocean-fcl-export-flow.md](ocean-fcl-export-flow.md) and [export-checklist-exporter.md](export-checklist-exporter.md)
- Planned: the trade-terms category (L/C flow) and the shipping-documents category (B/L amendments)

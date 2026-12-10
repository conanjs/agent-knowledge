---
schema: knowledge-doc/v1
type: concept
topic: logistics/import-process
status: draft
applies-to: ["ocean imports, FCL, generic flow with Vietnam examples"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [logistics, import, fcl, customs, delivery-order, timeline]
---

# Ocean FCL import: the end-to-end flow

## Summary
**TL;DR:** An ocean full-container-load (FCL) import runs through eight stages: pre-arrival, arrival notice, customs declaration, duty payment, delivery order (D/O) release, terminal pickup, delivery and empty return. Each stage has one owner, one key document and one typical way to lose days. The two stages that most often stall the box are the D/O (waiting for payment or a bill of lading) and the empty return (a missed free-time deadline).
**Use this when:** you need to plan or audit an FCL import end to end, or you want to know who is waiting on whom at a given stage.
**Not this doc:** the deposit mechanism → [container-deposit.md](../container-operations/container-deposit.md); the less-than-container variant → the LCL import variant doc in this folder; a step-by-step checklist for the consignee → the import checklist doc in this folder.

## Problem
An import looks like one event ("the container arrived") but is a chain of hand-offs between the carrier, customs, the terminal, a trucker and the consignee. Each hand-off needs a document that another party controls. Without a map of who owns which stage, a consignee finds out about a missing original bill of lading or an unpaid charge only when the container is already in the terminal and storage charges are running.

## Mental model
**Analogy:** collecting luggage at an airport after an international flight. The airline tells you the flight landed (arrival notice), you pass the border check (customs), you show your claim tag to get the bag released (D/O), you carry it out of the hall (terminal pickup) and, if the bag was a rented trunk, you return it on time (empty return). A problem at any one counter holds up everything behind it.

**Artifact:** the stage chain, with the document that unlocks each step.
```
pre-arrival ─► arrival notice ─► customs declaration ─► duty payment
   (B/L, docs)    (carrier)         (declaration)          (receipt)
                                                              │
empty return ◄─ delivery ◄─ terminal pickup ◄─ D/O release ◄──┘
 (depot slip)   (consignee)  (gate-out slip)   (delivery order)
```

## How it works
Terms used below: B/L = bill of lading (Vận đơn); D/O = delivery order (Lệnh giao hàng); ETA = estimated time of arrival; HS code = Harmonized System tariff code (Mã HS); VNACCS = Vietnam Automated Cargo Clearance System, the national customs system. The table is generic; Vietnam practice is labelled where it differs.

| # | Stage | Owner | Key document | Main risk | Typical delay |
|---|---|---|---|---|---|
| 1 | Pre-arrival (chuẩn bị trước khi hàng đến) | Consignee, with its forwarder or customs broker | Copy of B/L, commercial invoice, packing list, licence or certificate if the goods need one | Documents disagree (name, quantity, value), so the declaration later needs amending | 1 to 3 days if the supplier must reissue a document ⚠️ unverified |
| 2 | Arrival notice (thông báo hàng đến) | Carrier or its local agent | Arrival notice listing vessel, ETA, container number, charges | Notice goes to a wrong notify party, or the consignee does not check the charges | 0 to 2 days; charges queried add a day ⚠️ unverified |
| 3 | Customs declaration and channel (tờ khai và phân luồng) | Consignee or customs broker; customs authority decides the channel | Customs declaration, plus the dossier for yellow and red channels | Wrong HS code or value; yellow or red channel adds checks | Green: same day; yellow: 1 to 2 days; red with inspection: 2 to 4 days ⚠️ unverified |
| 4 | Duty payment (nộp thuế) | Consignee (or broker on its behalf) | Tax assessment and payment receipt | Funds not ready, or payment not yet recorded by the system | 0 to 1 day ✅[^1] for the payment check; the delay figure is ⚠️ unverified |
| 5 | D/O release (lấy lệnh giao hàng) | Carrier or agent releases; consignee presents the original B/L (or a telex release or waybill) and pays local charges | Delivery order; a container deposit if the carrier asks for one | Original B/L still in transit; unpaid charges; deposit required | 1 to 5 days when the original B/L is late ⚠️ unverified |
| 6 | Terminal pickup (nhận container tại cảng) | Trucker booked by the consignee (merchant haulage) or by the carrier (carrier haulage) | D/O stamped by the terminal, customs release, gate-out slip | Customs release not visible to the terminal; equipment or truck slot not available | 0 to 2 days; storage clock runs meanwhile ⚠️ unverified |
| 7 | Delivery and unstuffing (giao hàng, dỡ hàng) | Consignee and trucker | Delivery note, goods-received record | Site closed, unloading slow, damage found | 0 to 2 days ⚠️ unverified |
| 8 | Empty return (trả vỏ) | Consignee and trucker | Container interchange receipt at the named depot | Return after free time (detention); depot full; damage to the box | 0 to 3 days; every extra day is a charge ⚠️ unverified |

**Who hauls (CY or Door).** Stages 6 to 8 are written for a booking where the consignee arranges the inland leg and the empty's return (a container yard, CY, service, merchant haulage). On a store-door (Door) booking the carrier arranges the truck, so those stages move to the carrier and the consignee's tasks shrink; see [delivery-service-type-cy-vs-door.md](delivery-service-type-cy-vs-door.md) and [merchant-vs-carrier-haulage-and-empty-return.md](../container-operations/merchant-vs-carrier-haulage-and-empty-return.md). The Worked example assumes CY.

**Customs channels (generic idea, Vietnam example).** After the declaration is received, the customs system sorts it into one of three channels by risk. In Vietnam's current electronic process, a green declaration skips the document check and physical inspection and goes straight to checking that duty has been paid; yellow and red declarations go to a review of the electronic dossier first ✅[^1]. Physical inspection of the goods is a separate step run by the border-gate customs unit, using scanners, weighing or a manual check on part or all of the shipment ✅[^1]. Vietnam's Law on Customs says physical inspection is decided by risk management, with exemptions for some goods such as urgent-need or defence items ✅[^4]. The cited pages do not say which colour triggers it, so "red means inspection" is ⚠️ unverified. Before the file is finalised, the system checks automatically whether tax and fees were paid; if a payment has not yet shown up, the consignee can give bank evidence and the officer confirms it by hand ✅[^1].

**When a container deposit applies (stage 5).** Some carriers ask the consignee to leave a refundable deposit per container before they issue the D/O ✅[^7]; what it secures (the empty's return, detention, or where the cargo is un-stuffed) varies by carrier. It is not required everywhere or by every carrier; the amount, refund timing and exemptions are set by the carrier. The mechanism is in [container-deposit.md](../container-operations/container-deposit.md). Plan for it at stage 2, when the arrival notice lists the charges, not at stage 5.

**Pre-arrival deadlines at one carrier.** Maersk's Vietnam page says an import manifest must be submitted to customs before the D/O is released; at Hai Phong, Da Nang and Qui Nhon a Vietnamese consignee or notify party must be named on the B/L by seven days before the ETA (ETA-7), or the cargo may stay on board at the shipper's cost; B/L amendments are due by ETA-3; and the arrival notice is posted by ETA-2 ✅[^2].

**Who waits on whom.** Stage 3 needs the B/L data and invoice (stage 1). Stage 5 needs the carrier to see the consignee's payment and an original B/L or release. Stage 6 needs both the D/O (stage 5) and customs release (stages 3 and 4). Stage 8 is the only stage whose clock (detention) keeps running after the cargo is already delivered.

## Worked example
Illustrative dates and amounts, not a tariff. A consignee in Ho Chi Minh City imports one 40-foot dry container of machine parts. The vessel leaves the origin port on Mon 2026-02-16 and is due Mon 2026-03-09. Free time for demurrage at the terminal is 5 days from discharge and for detention 7 days from gate-out (both illustrative).

| Date | Event | Stage |
|---|---|---|
| Fri 2026-02-27 | Supplier sends the B/L copy, invoice and packing list; broker checks them against each other | 1 |
| Tue 2026-03-03 | Carrier's agent emails the arrival notice and lists local charges; the consignee asks for the deposit amount in writing | 2 |
| Thu 2026-03-05 | Broker files the declaration; system assigns the yellow channel | 3 |
| Fri 2026-03-06 | Officer reviews the electronic dossier and accepts it | 3 |
| Mon 2026-03-09 | Vessel berths; container discharged the same day | arrival |
| Tue 2026-03-10 | Duty paid, system confirms; consignee pays local charges and the deposit, original B/L presented; D/O issued | 4, 5 |
| Wed 2026-03-11 | Truck gates the container out of the terminal; delivered to the factory | 6, 7 |
| Thu 2026-03-12 | Container unstuffed | 7 |
| Fri 2026-03-13 | Empty returned to the named depot; detention days used: 3 of 7 | 8 |

Terminal days used: Maersk's Vietnam page counts demurrage from, and including, the discharge day ✅[^2], so Mon 03-09, Tue 03-10 and Wed 03-11 are 3 of the 5 free days and there is no demurrage; detention counted from, and including, the gate-out day gives Wed 03-11, Thu 03-12 and Fri 03-13 = 3 of 7 days ✅[^2]. Had the original B/L arrived on Mon 2026-03-16, the D/O would have waited a week; the 5 free demurrage days (Mon 03-09 to Fri 03-13) would have ended on Fri 2026-03-13 and demurrage would have started on Sat 2026-03-14.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Original B/L not yet at the consignee | D/O is delayed unless the carrier shows a telex release or a sea waybill status; a guarantee is another route ⚠️ unverified | The original B/L is the document of title and the consignee must present it ✅[^3]; Maersk's Vietnam D/O steps check whether the B/L is a waybill, a telex release (original surrendered) or an original still to be surrendered ✅[^2] |
| Declaration filed before arrival | Allowed: the Law on Customs lets an import declaration be filed before the goods reach the border gate or within 30 days after arrival (text as enacted in 2014; later amendments were not checked) | It lets clearance run while the ship is at sea; the WCO's Revised Kyoto Convention (Standard 3.25) also asks national law to allow lodging before arrival ✅[^4][^5] |
| Red channel with physical inspection | Container goes to inspection, which can be by scanner, weighing or hand and cover part or all of the goods ✅[^1]; extra terminal and trucker charges ⚠️ unverified | Customs checks the goods against the declaration |
| Cargo is not collected after discharge | Terminal storage (demurrage) runs while the box is inside the terminal ✅[^2]; after 90 days from arrival with no one collecting, Vietnamese rules classify the goods as unclaimed, customs gives notice, and the owner then has 60 days (15 for perishables) from the first notice to collect ✅[^6] | Abandonment is judged by the owner's failure to collect or answer after the notice, not by the 90 days alone ✅[^6] |
| Notify party differs from consignee | The carrier tells the notify party; in the usual case delivery goes to the consignee (or its endorsee) | The consignee is the party designated to receive the shipment ✅[^3]; the notify party's legal role is not defined by that source ⚠️ unverified |

## Takeaways
- Map each stage to its owner and its unlocking document before the vessel sails, and chase the slowest document first (usually the original B/L). [rule-candidate]
- Ask at the arrival-notice stage whether a deposit is required, its amount, the free time and the return depot. [rule-candidate]
- Count terminal days and detention days separately; they start at different points and use different free times. [rule-candidate]

## Verification status
- Verified: 17 claims (✅) · Unverified: 12 claims (⚠️) · Last verified: 2026-12-10

## References
- [Customs procedures under the centralized customs clearance model](https://kpmg.com/vn/en/insights/2026/05/customs-procedures-under-centralized-customs-clearance-model.html) — KPMG Vietnam, 2026. Backs: How it works (customs channels, payment check). [^1]
- [Container deposit for import cargo (Cambodia)](https://maersk.com/news/articles/2020/01/27/container-deposit-for-import-cargo-cambodia) — Maersk, 2020. Carrier practice. Backs: How it works (a carrier asking for a deposit; Cambodia imports only). [^7]
- [Shipping to and from Vietnam: import](https://www.maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Carrier practice, rank 3. Backs: pre-arrival deadlines; Worked example (day counts); Edge cases. [^2]
- [What is a Bill of Lading?](https://www.maersk.com/logistics-explained/shipping-documentation/2023/10/02/what-is-bill-of-lading) — Maersk, 2023. Carrier explainer, rank 3. Backs: Edge cases (document of title, consignee). [^3]
- [Law on Customs 54/2014/QH13 (Vietnamese text)](https://caselaw.vn/van-ban-phap-luat/115681-luat-hai-quan-2014) — National Assembly of Vietnam, 2014, via a legal-text mirror (rank 4). Backs: Articles 25, 31-33. [^4]
- [Revised Kyoto Convention, release and clearance of goods](https://www.wcoomd.org/en/topics/wco-implementing-the-wto-atf/atf/release-and-clearance-of-goods.aspx) — World Customs Organization, living. Rank 1. Backs: Edge cases (pre-arrival lodging). [^5]
- [Circular 203/2014/TT-BTC on unclaimed goods](https://caselaw.vn/van-ban-phap-luat/264202-thong-tu-203-2014-tt-btc-huong-dan-xu-ly-hang-hoa-ton-dong-thuoc-dia-ban-hoat-dong-hai-quan-do-bo-truong-bo-tai-chinh-ban-hanh) — Ministry of Finance of Vietnam, 2014, via a legal-text mirror (rank 4). Backs: Edge cases (90 days). [^6]

[^1]: Fetched 2026-12-10.
[^2]: Read 2026-12-10. Carrier-specific procedure.
[^3]: Read 2026-12-10.
[^4]: Read 2026-12-10, first 100,000 characters of the page; Article 25(1): import declaration before arrival or within 30 days after; Article 33(3): physical inspection by risk management. Article 25 may have been amended since (Law 90/2025/QH15 amends the Customs Law); not checked.
[^5]: Read 2026-12-10. The page quotes Standard 3.25 of the General Annex, Chapter 3.
[^6]: Read 2026-12-10. Page marks the circular as in force; Articles 13-19 repealed by Circular 57/2018/TT-BTC.
[^7]: Read 2026-12-10.

## Related
- [container-deposit.md](../container-operations/container-deposit.md)
- [glossary.md](../glossary.md)
- [taxonomy.md](../taxonomy.md)
- [import-checklist-consignee.md](import-checklist-consignee.md), [lcl-import-variant.md](lcl-import-variant.md) and [delivery-service-type-cy-vs-door.md](delivery-service-type-cy-vs-door.md)
- Planned: shipping documents (bill of lading, delivery order) and customs and compliance categories

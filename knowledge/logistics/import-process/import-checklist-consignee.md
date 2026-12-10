---
schema: knowledge-doc/v1
type: how-to
topic: logistics/import-process
status: draft
applies-to: ["ocean imports, FCL, consignee side, generic with Vietnam examples"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [logistics, import, checklist, consignee, fcl]
---

# Import checklist for a consignee (ocean FCL)

## Summary
**TL;DR:** A dated checklist a consignee can follow from the moment the supplier ships until the empty container is back at the depot. Each step names what to obtain, from whom and the deadline it protects.
**Use this when:** you are the buyer of an FCL shipment and want to avoid storage and detention charges, a stuck delivery order, or a customs surprise.
**Not this doc:** why each stage exists and who owns it → the end-to-end FCL import concept doc in this folder; how a deposit works → [container-deposit.md](../container-operations/container-deposit.md).

## Goal & prerequisites
**End state:** the cargo is at your site, duty is paid, and the empty container is returned inside free time with a receipt.

**Prerequisites**
- A signed sale contract with its trade term (Incoterms, the ICC rules on who pays and bears risk), so you know whether you or the supplier paid the ocean freight.
- A customs registration of your company in the importing country, or a customs broker (đại lý hải quan) who files for you ⚠️ unverified: national rule.
- Contact details for the carrier or its local agent, the terminal, and the trucker.
- A booking with the container yard (CY) service type, where you arrange the truck and the empty's return; on a store-door (Door) booking the carrier hauls, so steps 10 to 13 shift to the carrier (see [delivery-service-type-cy-vs-door.md](delivery-service-type-cy-vs-door.md)).
- Day numbers in this checklist use "D" for the vessel's estimated arrival day. Example: if the ETA (estimated time of arrival) is Mon 2026-03-09, then D-5 is Wed 2026-03-04 and D+2 is Wed 2026-03-11.

## Steps
1. **D-30 to D-14, before shipment: fix the documents.** Ask the supplier for the drafts of the commercial invoice, packing list and B/L (bill of lading). Check names, addresses, quantities, values and HS codes (Harmonized System tariff codes) against the contract and against each other.
2. **D-14: decide the B/L type.** Agree with the supplier whether you will receive an original B/L set, a telex release or a sea waybill. An original set sent by courier can take several days, so book the courier or choose the electronic option now.
3. **D-14: confirm licences and certificates.** If the goods need an import licence, quality check, or a certificate of origin (C/O, Giấy chứng nhận xuất xứ) to claim lower duty, get it before the goods arrive ⚠️ unverified: depends on goods and country.
4. **D-7: confirm the vessel.** Ask the forwarder or carrier for the current ETA and the container number once it is known; vessel schedules change. At Maersk's Hai Phong, Da Nang and Qui Nhon calls, a Vietnamese consignee or notify party must already be on the B/L by D-7, or the cargo may stay on board at the shipper's cost. ✅[^2]
5. **D-5 to D-2: read the arrival notice (thông báo hàng đến).** List every charge, the free time for demurrage and detention, the return depot and whether a deposit is required. Ask for these in writing. Maersk's Vietnam page posts the arrival notice and the local-charges invoice by D-2, so ask the forwarder for the charge list earlier if you need it. ✅[^2]
6. **D-5: file the customs declaration** (or have the broker file it). Vietnam's Customs Law lets an import declaration be filed before the goods reach the border gate or within 30 days after they arrive (text as enacted in 2014; later amendments not checked) ✅[^3], and the WCO's Revised Kyoto Convention asks national law to allow lodging before arrival ✅[^4]. Check that the port and your broker accept it. Keep the declaration number.
7. **D-3: check the channel result.** If green, proceed to payment. If yellow or red, prepare the extra documents (B/L, invoice, packing list, licences) and arrange for goods inspection if required.
8. **D-2: arrange the money.** Duty, local charges and any deposit must be paid before release. Check bank cut-off times for the day.
9. **D to D+1: pay and collect the D/O.** Pay the duty and confirm the customs system shows the payment ✅[^1]. Pay local charges (and the deposit if requested) to the carrier or agent, present the B/L, and receive the delivery order (D/O, Lệnh giao hàng).
10. **D+1: book the truck for pickup.** Give the trucker the D/O, the container number and the terminal's pickup window. Confirm the delivery address and the unloading crew.
11. **D+1 to D+2: pick up and deliver.** Check the container seal number against the B/L before breaking it; note any damage on the delivery note.
12. **D+2 to D+4: unstuff and clean.** Unload promptly and sweep the box so it passes the depot inspection.
13. **Before the end of free time: return the empty.** Take it to the depot named by the carrier, and keep the interchange receipt (the depot's proof of return).
14. **After return: claim the deposit back.** Send the receipt to the carrier, ask for the refund timeline and check the deductions against the tariff.

## Verify
| Check | Expected result |
|---|---|
| Customs system shows the declaration cleared and duty paid | Status "cleared" or equivalent, with the payment recorded ✅[^1] |
| D/O is stamped by the terminal | Truck is allowed through the gate with the container number matching |
| Container interchange receipt | Date of return is inside the detention free time on the arrival notice |
| Deposit refund (if any) | Refund equals the deposit less documented deductions; amounts match the tariff ⚠️ unverified |
| Total days on the file | Terminal days and detention days both below their free times, so no demurrage or detention invoice arrives |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Carrier will not issue the D/O | Original B/L not yet received, or charges or deposit unpaid | Ask the shipper to surrender the original so the carrier shows a telex release, or submit one endorsed original set with a document receipt form at the carrier's counter ✅[^2]; a guarantee is another route ⚠️ unverified; pay the listed charges |
| Customs system shows duty unpaid after you paid | Payment not yet posted | Give the bank evidence to the customs officer, who can confirm it manually ✅[^1] |
| Declaration moved to yellow or red channel | Risk score, document mismatch or inspection selected | Supply the dossier and arrange inspection; correct data mismatches before they are queried ✅[^1] |
| Terminal will not release the box | Customs release or D/O not visible to the terminal | Ask the broker to confirm the release status and the carrier to confirm the D/O status ⚠️ unverified |
| Detention invoice arrives | Empty returned after free time | Maersk's Vietnam routine for expired free time: compute the charge with the carrier's calculator, pay it, wait at least 2 hours, then request the electronic D/O extension ✅[^2]; if the depot is full, ask the carrier to change the return depot ✅[^5]; keep proof of any depot refusal |

## Rollback
If the shipment cannot be cleared (a missing licence, a prohibited item) the choices are to re-export, abandon, or correct the paperwork; each carries its own charges and deadlines, so ask the broker and the carrier for the options before the free time ends ⚠️ unverified: national rule.

## Takeaways
- Work back from the ETA: documents at D-14, arrival notice at D-5, money at D-2, pickup at D+1. [rule-candidate]
- Before paying, get free time, return depot and deposit terms in writing from the carrier. [rule-candidate]
- Keep the depot's return receipt until the deposit is refunded. [rule-candidate]

## Verification status
- Verified: 11 claims (✅) · Unverified: 6 claims (⚠️) · Last verified: 2026-12-10

## References
- [Customs procedures under the centralized customs clearance model](https://kpmg.com/vn/en/insights/2026/05/customs-procedures-under-centralized-customs-clearance-model.html) — KPMG Vietnam, 2026. Backs: Steps 9, Verify, Troubleshooting (payment check, channels). [^1]
- [Shipping to and from Vietnam: import](https://www.maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Carrier practice, rank 3. Backs: Steps 4-5; Troubleshooting. [^2]
- [Law on Customs 54/2014/QH13 (Vietnamese text)](https://caselaw.vn/van-ban-phap-luat/115681-luat-hai-quan-2014) — National Assembly of Vietnam, 2014, via a legal-text mirror (rank 4). Backs: Step 6. [^3]
- [Revised Kyoto Convention, release and clearance of goods](https://www.wcoomd.org/en/topics/wco-implementing-the-wto-atf/atf/release-and-clearance-of-goods.aspx) — World Customs Organization, living. Rank 1. Backs: Step 6. [^4]
- [How can I change my empty return depot?](https://www.maersk.com/support/faqs/how-can-i-change-my-empty-return-depot) — Maersk, living. Carrier procedure, rank 3. Backs: Troubleshooting. [^5]

[^1]: Fetched 2026-12-10.
[^2]: Read 2026-12-10. Carrier-specific procedure.
[^3]: Read 2026-12-10; Article 25(1) as enacted in 2014, later amendments not checked.
[^4]: Read 2026-12-10; Standard 3.25 of the General Annex.
[^5]: Read 2026-12-10. General Maersk procedure.

## Related
- [container-deposit.md](../container-operations/container-deposit.md)
- [glossary.md](../glossary.md)
- [ocean-fcl-import-flow.md](ocean-fcl-import-flow.md), [lcl-import-variant.md](lcl-import-variant.md) and [delivery-service-type-cy-vs-door.md](delivery-service-type-cy-vs-door.md)
- Planned: the shipping documents category (B/L types) and the charges category (demurrage, detention)

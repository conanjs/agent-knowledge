---
schema: knowledge-doc/v1
type: concept
topic: logistics/import-process
status: draft
applies-to: ["ocean imports, LCL, consolidated cargo, generic with Vietnam examples"]
last-updated: 2026-12-10
tags: [logistics, import, lcl, cfs, consolidation, house-bl]
---

# Ocean LCL import: how it differs from FCL

## Summary
**TL;DR:** In a less-than-container-load (LCL) import, several consignees share one container. A consolidator (the party who packs the shared box) holds the master bill of lading and each consignee gets a house bill of lading. The box is opened at a container freight station (CFS), so the consignee's steps shift from "move a container" to "collect cargo from a warehouse", and the empty-container steps drop out.
**Use this when:** your shipment is too small for a full container, or you want to understand why an LCL import takes longer and bills differently from an FCL one.
**Not this doc:** the FCL flow it is compared with → the end-to-end FCL import concept doc in this folder; the CFS as a warehouse type → the warehousing category (planned).

## Problem
People expect an LCL import to work like FCL with a smaller load. It does not: the consignee never touches a container, a second set of documents (house B/L) sits between it and the carrier, and an extra step (deconsolidation) must finish before anything can be collected. Delays and charges therefore arise in places an FCL consignee never sees.

## Mental model
**Analogy:** shipping a parcel in a shared van rather than renting the whole van. The van company (carrier) only knows the van's driver (consolidator); each parcel owner holds a receipt from the driver, not from the van company. The van must be unloaded at a depot before any parcel can be picked up.

**Artifact:** the two bill-of-lading layers.
```
Supplier A ─┐                          ┌─► Consignee A  (house B/L #1)
Supplier B ─┼─► Consolidator ─ ocean ─►┤─► Consignee B  (house B/L #2)
Supplier C ─┘   (1 master B/L,         └─► Consignee C  (house B/L #3)
                1 container)
                         container opened at the destination CFS
```

## How it works
Terms: CFS = container freight station (Kho gom hàng lẻ); MBL / HBL = master / house bill of lading; deconsolidation = unpacking the shared container and splitting the cargo by consignee; CBM = cubic metre, the usual unit for LCL volume.

| # | Stage | Owner | Difference from FCL |
|---|---|---|---|
| 1 | Cargo received at origin CFS | Supplier, origin consolidator | Cargo is delivered to the origin warehouse by the cut-off in the booking confirmation instead of being stuffed by the supplier ✅[^2]; that it arrives loose or on pallets and is measured there ⚠️ unverified |
| 2 | Consolidation and sailing | Consolidator and carrier | The carrier issues one MBL to the consolidator ⚠️ unverified; the cargo owner's transport document is a house bill of lading (Maersk's LCL terms make the house bill the transport document, and its guidance for non-vessel-operating common carriers (NVOCCs) has house bills submitted under a master) ✅[^2][^3] |
| 3 | Arrival notice | Consolidator or its destination agent | The notice comes from the consolidator's agent, not from the carrier ⚠️ unverified |
| 4 | Customs declaration | Consignee or broker | Based on the HBL; each consignee clears its own cargo separately ⚠️ unverified |
| 5 | Deconsolidation at the destination CFS | CFS operator | Adds a step of 1 to 3 days after the vessel arrives, because the box must be moved to the CFS and unpacked ⚠️ unverified |
| 6 | Release and pickup | Consignee and trucker | A delivery order (D/O) is issued against the HBL by the consolidator's agent; the trucker collects cargo at the CFS gate ⚠️ unverified |
| 7 | Delivery | Trucker | Same as FCL, usually a smaller truck |

**Charges.** LCL freight is charged on the greater of cubic metres and weight (Maersk's terms: 1 CBM counts as 1,000 kg) ✅[^2], plus local fees for CFS handling and the D/O ⚠️ unverified. Demurrage and detention are charges for keeping a container beyond free time inside or outside the terminal ✅[^1], so the consignee, who never holds the container, should have none ⚠️ unverified (an inference, not a stated rule); storage charges apply to cargo left beyond the free storage time (Maersk's terms do not state the number of days) ✅[^2].

**Deposit.** The deposit mechanism in [container-deposit.md](../container-operations/container-deposit.md) secures a container's return; an LCL consignee does not hold the container, so it normally pays none. The consolidator, who holds the container, deals with the carrier ⚠️ unverified.

**Customs.** Customs rules, channels and duty are the same as for FCL: each HBL is a separate declaration, so one consignee's red channel does not stop another's cargo, although the shared container must be opened anyway ⚠️ unverified.

## Worked example
Illustrative dates and rates. Three buyers share a 20-foot container from an origin port to Ho Chi Minh City. Our consignee ships 6 CBM of furniture parts.

| Date | Event |
|---|---|
| Mon 2026-02-09 | Supplier delivers the cargo to the origin CFS; the CFS measures 6.2 CBM |
| Fri 2026-02-13 | Consolidator closes the container; vessel leaves |
| Fri 2026-03-06 | Vessel arrives; the container is moved to the destination CFS |
| Mon 2026-03-09 | Container unpacked; cargo sorted by HBL (the weekend sits between arrival and unpacking: 3 calendar days, 1 working day: the gap is the weekend, not a port delay) |
| Mon 2026-03-09 | Consignee, who had declared on Wed 2026-03-04 (before arrival, which the Customs Law allows ✅[^4]), pays duty and local charges; D/O issued against the HBL |
| Tue 2026-03-10 | Trucker collects 6 pallets at the CFS and delivers to the warehouse |

Freight bill, illustrative: 6.2 CBM billed at the greater of volume and weight; if the cargo weighs 1.5 tonnes and the rate is per 1 CBM or 1 tonne, volume (6.2 CBM) is the larger, so 6.2 units are billed. Compared with the FCL timeline, the consignee spent 4 calendar days from vessel arrival to pickup (Fri 03-06 to Tue 03-10) with no container to return. Conversion check: 1.5 tonnes is 1.5 weight units (1 CBM = 1,000 kg) against 6.2 volume units, so 6.2 is billed ✅[^2].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| One consignee's cargo is held by customs | The other consignees' cargo is usually released once the box is opened and sorted | Each HBL is a separate customs consignment ⚠️ unverified |
| Consolidator fails to pay the carrier | The master cargo may be held and every consignee waits | The carrier's contract is with the consolidator, not with you ⚠️ unverified |
| Mixed or damaged cargo found at deconsolidation | Claim goes through the consolidator and its insurer | The HBL is the contract between you and the consolidator ⚠️ unverified |
| Shipment misses the consolidator's weekly cut-off | The cargo waits for the next consolidation | LCL sails on a schedule, often weekly, not on demand ⚠️ unverified |
| Very small shipment | A minimum charge per bill may apply; Maersk's LCL terms set a 1-unit minimum only in one clause and no general minimum, so check the consolidator's tariff ✅[^2] | Handling costs per shipment are fixed |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| LCL | Pay for the volume you ship; no box to return | Slower, more handling, more damage risk, dependence on the consolidator |
| FCL (for a larger shipment) | Faster, one seal from supplier to you, shipper controls the box | Pay for the whole container even if half-full; deposit and return obligations |

## Takeaways
- Where a consolidator issues the HBL, your counterparty is the consolidator, not the ocean carrier (Maersk's own LCL service issues the house bill itself, so check who issued yours). [rule-candidate]
- Budget extra days after arrival for deconsolidation and CFS pickup. [rule-candidate]
- Ask the consolidator about CFS free time and storage charges before arrival. [rule-candidate]

## Verification status
- Verified: 8 claims (✅) · Unverified: 14 claims (⚠️) · Last verified: 2026-12-10

## References
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — UNCTAD, living. Backs: Charges (definitions of demurrage and detention, used only as background). [^1]
- [Terms for Less than Container Load (LCL)](https://terms.maersk.com/LCL) — Maersk, living. Carrier terms, rank 3. Backs: How it works 1-2; Charges; Worked example; Edge cases. [^2]
- [NVOCC House Bill of Lading Submission Service](https://www.maersk.com/news/articles/2019/06/11/nvocc-housebill-of-lading) — Maersk, 2019. Carrier advisory (US filing). Backs: How it works 2. [^3]
- [Law on Customs 54/2014/QH13 (Vietnamese text)](https://caselaw.vn/van-ban-phap-luat/115681-luat-hai-quan-2014) — National Assembly of Vietnam, 2014, via a legal-text mirror (rank 4). Backs: Worked example (declaration before arrival). [^4]

[^1]: Read 2026-12-10.
[^2]: Read 2026-12-10. Carrier terms; they do not define CFS.
[^3]: Read 2026-12-10. The page does not define master or house bills; it only shows house bills submitted under a master.
[^4]: Read 2026-12-10; Article 25(1) as enacted in 2014, later amendments not checked.

## Related
- [container-deposit.md](../container-operations/container-deposit.md)
- [glossary.md](../glossary.md)
- [ocean-fcl-import-flow.md](ocean-fcl-import-flow.md) and [import-checklist-consignee.md](import-checklist-consignee.md)
- Planned: the parties-and-roles category (consolidator, NVOCC) and the other-modes-and-warehousing category (CFS)

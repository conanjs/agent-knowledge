---
schema: knowledge-doc/v1
type: concept
topic: logistics/container-operations
status: draft
applies-to: ["ocean freight, FCL and LCL"]
last-updated: 2026-12-10
tags: [logistics, fcl, lcl, cfs, stuffing, unstuffing, consolidation]
---

# FCL vs LCL and CFS stuffing and unstuffing

## Summary
**TL;DR:** FCL (full container load) means one shipper uses a whole container; LCL (less than container load) means several shippers share one, packed ("stuffed") and unpacked ("unstuffed") at a container freight station (CFS). The choice changes who handles the box, which documents exist and who is exposed to container charges.
**Use this when:** deciding between FCL and LCL, or tracing where cargo is packed, unpacked and handed over.
**Not this doc:** container codes and sizes → [container-types-and-iso-6346.md](container-types-and-iso-6346.md); charges on a kept container → [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md).

## Problem
A buyer of 3 pallets and a buyer of 60 pallets both "ship by sea", but the first cannot rent a whole container sensibly. Mixing the two models causes wrong expectations: who holds the container, who can be billed for its delay, and where the cargo is physically handed over.

## Mental model
**Analogy:** FCL is renting a whole truck; LCL is sending a parcel by a courier who fills a truck with many customers' parcels and sorts them at the other end. The CFS is the courier's sorting depot.
**Artifact:**
```
FCL:  shipper site ──stuff──► container ──► port ──► vessel ──► port ──► consignee site ──unstuff
LCL:  shippers A,B,C ─► origin CFS (stuff one box) ──► vessel ──► destination CFS (unstuff) ─► A,B,C collect
```

## How it works
1. FCL: the shipper (or its trucker) takes an empty container from a depot, stuffs it at its own site, seals it and delivers it to the port; in the container-yard-to-container-yard (CY/CY) service mode the full box then moves from the origin port yard to the destination port yard. ✅[^2] One bill of lading (B/L) usually covers the box. ⚠️ unverified: general practice.
2. LCL: each shipper delivers its cargo to the origin CFS (or a warehouse the carrier names in the booking confirmation); a consolidator combines cargo for one destination into a container and issues a house bill of lading. Consolidation means combining several less-than-full shipments into one at a central point of origin and shipping them together to one destination. ✅[^1] The consolidator can be a freight forwarder using a CFS ✅[^2] or the carrier itself: in Maersk's LCL terms the transport document is the house bill of lading issued by Maersk or an affiliate. ✅[^3]
3. A CFS is a facility inside or near a port, or inland, where goods are loaded into or unloaded from containers (consolidation and deconsolidation); a container yard (CY) is the designated area of a port or terminal where containers are held, and it handles only full-container (FCL) cargo. ✅[^2] Cut-off times at a CY are strict, while a CFS may allow slightly more flexibility for dropping off LCL cargo. ✅[^2] Booking terms such as CY/CY, CFS/CFS, CFS/CY and CY/CFS name where the carrier's responsibility starts and ends. ✅[^2]
4. At destination the box moves to a CFS, which unstuffs it (deconsolidation) so each consignee collects its own part. Deconsolidation is the reverse of consolidation: splitting a large shipment into smaller units. ✅[^1]
5. Cargo that is FCL but needs extra handling, such as packing or customs clearance at the station, can also use a CFS. ✅[^2]
6. The carrier's liability and charges attach to the container; where the consolidator is a third party, it is the ocean carrier's customer and each consignee deals with the consolidator for its share. ⚠️ unverified

## Worked example
Illustrative dates and volumes. A buyer in Ho Chi Minh City imports 5 cubic metres of parts. Total volume is far below a 20' container (about 33 cubic metres inside ✅[^4]), so it books LCL: cargo reaches the origin CFS on 2026-11-02, the consolidator stuffs a shared box that gate-ins on 2026-11-04, the vessel arrives 2026-11-20, the destination CFS unstuffs on 2026-11-23 and the consignee collects on 2026-11-25. Freight is charged per cubic metre or tonne, whichever is greater (Maersk's LCL terms count the higher of gross volume in cubic metres or gross weight in kilograms, with 1 cubic metre equal to 1,000 kg), not per container. ✅[^3] Weekdays: 2026-11-02 is a Monday, 11-04 a Wednesday, 11-20 a Friday, 11-23 a Monday and 11-25 a Wednesday. Under FCL the same buyer would pay a container rate and could be billed container delay charges itself.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| One consignee's customs problem | Others' cargo in the same box may wait | The box is unstuffed only after the consolidated manifest is cleared ⚠️ unverified |
| Partial pickup at CFS | Storage charge may run on the remaining cargo | Maersk's LCL terms charge storage once it exceeds the free storage time; the number of free days is not stated there ✅[^3] |
| FCL unstuffed at the consignee's site (consignee hauls the box, CY service) | Consignee is responsible for return of the empty; with carrier haulage the carrier arranges it | See [merchant-vs-carrier-haulage-and-empty-return.md](merchant-vs-carrier-haulage-and-empty-return.md) and [delivery-service-type-cy-vs-door.md](../import-process/delivery-service-type-cy-vs-door.md) |
| Break-even FCL vs LCL | Around 10-15 cubic metres is a common rule of thumb, not a standard | Depends on rates and handling fees ⚠️ unverified |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| FCL | Fewer handlers, lower damage and pilferage risk, faster | Pay for a whole box |
| LCL | Pay for the space used | CFS fees, more handling, slower, shared fate with other cargo |

## Takeaways
- Ask whether a quote is per container (FCL) or per cubic metre/tonne (LCL) and which CFS fees apply. [rule-candidate]
- An LCL consignee that never holds the container usually has no container delay exposure; an FCL consignee that takes the box does. [rule-candidate]

## Verification status
- Verified: 12 claims (✅) · Unverified: 4 claims (⚠️) · Last verified: 2026-12-10

## References
- [What is the difference between consolidation and deconsolidation?](https://www.maersk.com/support/faqs/what-is-the-difference-between-consolidation-and-deconsolidation) — Maersk, 2023. Backs: How it works 3-5. Fetched; it defines consolidation and deconsolidation but does not cover CFS vs CY. [^1]
- [Understanding CFS and CY logistics in freight shipping](https://www.maersk.com/logistics-explained/transportation-and-freight/2024/07/02/cfs-cy-logistics) — Maersk, 2024. Carrier explainer, rank 3. Backs: How it works 1, 3, 5. [^2]
- [Terms for Less than Container Load (LCL)](https://terms.maersk.com/LCL) — Maersk, living. Carrier terms, rank 3. Backs: How it works 2; Worked example; Edge cases. [^3]
- [Our fleet: equipment specifications](https://www.maersk.com/~/media_sc9/maersk/local-information/files/africa/south-africa/important-information/container-type-and-sizes/dry-equipment-specifications-updated.pdf) — Maersk, 2014 file. Backs: Worked example (20' volume). [^4]

[^1]: Fetched 2026-12-10.
[^2]: Read 2026-12-10. The page does not mention house bills or use the word consolidator.
[^3]: Read 2026-12-10. The terms do not define CFS and do not state the free storage days.
[^4]: Read 2026-12-10 (PDF text extracted locally); nominal figure, 33 m3 for the 20' steel dry box.

## Related
- [container-types-and-iso-6346.md](container-types-and-iso-6346.md)
- [container-deposit.md](container-deposit.md)
- [../glossary.md](../glossary.md)

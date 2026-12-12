---
schema: knowledge-doc/v1
type: concept
topic: logistics/import-process
status: draft
applies-to: ["ocean FCL imports; carrier practice varies"]
last-updated: 2026-12-10
tags: [logistics, import, cy, door, port-of-discharge, place-of-delivery, service-type]
---

# Delivery service type on an import booking: CY or Door

## Summary
**TL;DR:** An ocean booking carries one service type for its destination end, either CY (container yard) or Door (store door, SD). In the model this doc proposes, it is a separate choice from the port of discharge (POD) and the place of delivery (DEL), but the two locations limit which choice makes sense. ⚠️ unverified: the carrier page read does not say the choice is made at booking.
**Use this when:** a system or process models an import booking and must decide whether "CY or Door" is one field, whether it branches on POD or DEL, and who hauls the container inland.
**Not this doc:** who pays the inland leg and the empty return → [merchant-vs-carrier-haulage-and-empty-return.md](../container-operations/merchant-vs-carrier-haulage-and-empty-return.md); deposits → [container-deposit.md](../container-operations/container-deposit.md).

## Problem
A booking names several places: place of receipt (POR), port of loading (POL), port of discharge (POD), place of delivery (DEL). Staff and systems often ask whether the destination handling type (CY or Door) is another independent choice per location, or whether POD and DEL decide it. Getting this wrong makes a booking say "Door" while DEL is a port yard, or hides that a CY booking leaves the inland leg to the consignee.

## Mental model
**Analogy:** a parcel service with two options at the receiving end: "pick up at the depot" (CY) or "deliver to my address" (Door). The depot and the address are places on the label; the option is the choice on the order form.
**Artifact:**
```
booking
 ├─ origin end   : CY  | Door     (one choice)
 ├─ ocean leg    : POL ──► POD
 └─ destination end: CY | Door     (one choice)
       CY   → carrier's job ends at a container yard (POD port yard, or an inland depot named as DEL); the consignee hauls from there (merchant haulage)
       Door → carrier also hauls POD → DEL, where DEL is the consignee's address (carrier haulage)
```

## How it works
1. The service type is set per end of the booking, giving CY/CY, CY/Door, Door/CY or Door/Door. ⚠️ unverified: the four pairings as a naming convention come from forwarder glossaries, not a rank-1 source.
2. With CY, the carrier's responsibility starts or ends at a container yard facility, which is a port terminal or a container depot, and the customer arranges the rest of the container's journey. ✅[^1]
3. With Door (store door), the carrier handles transport between the load address and the export port, or between the discharge port and the delivery address. ✅[^1]
4. POD and DEL constrain the choice. For Door, DEL must be a deliverable address. For CY, DEL is either the same yard as POD or an inland container yard that the carrier names. ⚠️ unverified: stated from how the two definitions fit together, not from a source about booking fields.
5. The type does not branch on POD. A port can serve both CY and Door bookings; what changes is whether an inland haulage leg exists after discharge. ⚠️ unverified: inferred from the two definitions in steps 2 and 3, not stated by a source.
6. CY corresponds to merchant haulage (the cargo owner arranges the inland leg) and Door to carrier haulage, as defined in [merchant-vs-carrier-haulage-and-empty-return.md](../container-operations/merchant-vs-carrier-haulage-and-empty-return.md). ⚠️ unverified: the mapping joins two Maersk pages; neither names the other's terms. In both, the empty must still go back to the depot the carrier names, and who pays detention follows the carrier's tariff, which the CY/SD page does not address.

## Worked example
Illustrative, no tariff. One 40-foot container is discharged at a port on Monday 2026-03-02 (POD).
- **CY booking:** DEL equals the port yard. The consignee's trucker collects on Wednesday 2026-03-04 and the consignee returns the empty to the carrier's depot. A deposit, if the carrier asks for one, is taken before the delivery order (see the linked deposit doc), and the detention clock starts at gate-out (see [demurrage-detention-and-free-time.md](../container-operations/demurrage-detention-and-free-time.md)).
- **Door booking:** DEL is the consignee's warehouse, 120 km inland. The carrier arranges the truck and delivery happens on 2026-03-04. Who collects the empty, and who pays detention if it returns late, follow the carrier's terms ⚠️ unverified.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| One end CY, other end Door | Valid: each end has its own type | The ends are independent ⚠️ unverified (follows from step 1) |
| Door booking, DEL is a port yard | Inconsistent: the type says the carrier delivers to an address | Door means a delivery address ✅[^1] |
| Several containers on one booking with different types | Carrier-specific; many systems keep one type per booking or per bill of lading (B/L) | ⚠️ unverified |
| Type changed after booking | Depends on carrier rules; may change charges and who holds the container | ⚠️ unverified: the carrier page does not address changes |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| CY | Consignee controls trucker and timing | Consignee arranges the inland haulage and the empty's return; detention terms come from the carrier's tariff |
| Door | One party to chase; carrier arranges delivery | Possible extra door charges and less choice of trucker and slot ⚠️ unverified; the merchant-vs-carrier doc gives the general trade-off |

## Takeaways
- Model the destination service type as one field per booking end, validated against DEL and not derived from POD, until a carrier's booking terms say otherwise. [rule-candidate]
- Check the carrier's own booking terms before assuming mixed types per container. [rule-candidate]

## Verification status
- Verified: 3 claims (✅) · Unverified: 10 claims (⚠️) · Last verified: 2026-12-10

## References
- [What is CY and SD?](https://www.maersk.com/support/faqs/2025/02/11/container-yard-and-store-door) — Maersk, 2025. Backs: How it works 2 and 3, Edge cases. [^1]

[^1]: Read 2026-12-10. It defines CY and SD only; it does not say when the type is chosen, nor mention empty return or detention.

## Related
- [ocean-fcl-import-flow.md](ocean-fcl-import-flow.md)
- [../container-operations/merchant-vs-carrier-haulage-and-empty-return.md](../container-operations/merchant-vs-carrier-haulage-and-empty-return.md)
- [../container-operations/container-deposit.md](../container-operations/container-deposit.md)

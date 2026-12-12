---
schema: knowledge-doc/v1
type: concept
topic: logistics/container-operations
status: draft
applies-to: ["ocean import and export inland legs; Vietnam depot practice"]
last-updated: 2026-12-10
tags: [logistics, haulage, merchant-haulage, carrier-haulage, empty-return, depot]
---

# Merchant vs carrier haulage and empty return

## Summary
**TL;DR:** Haulage (vận chuyển nội địa) is the truck, rail or barge leg between port and the merchant's site. In carrier haulage the shipping line arranges it; in merchant haulage the cargo owner does. In the Maersk Vietnam import procedure read here, the empty container must go back to the depot the carrier names and detention runs until it does; other carriers and contracts may differ.
**Use this when:** choosing who books the truck (on an ocean booking this may follow the container yard (CY) or store door (Door) service type, see [delivery-service-type-cy-vs-door.md](../import-process/delivery-service-type-cy-vs-door.md)), or asking where and by when to return an empty.
**Not this doc:** the charges themselves → [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md); the security taken before pickup → [container-deposit.md](container-deposit.md).

## Problem
An import consignee may assume "the carrier handles the container" and then find that the empty is its own job, with a clock running. The reverse also happens: a carrier-haulage booking hides who is the contact when the truck is late.

## Mental model
**Analogy:** a furniture shop that delivers (carrier haulage) versus collecting the sofa with your own van (merchant haulage). Both leave the empty box and its return time as questions to settle.
**Artifact:**
```
Carrier haulage:  carrier ──truck──► consignee site ──► empty ──► depot   (carrier arranges both legs)
Merchant haulage: carrier terminal ◄─ merchant's trucker ─► consignee site ─► empty ─► named depot (merchant arranges)
```

## How it works
1. Merchant haulage: the cargo owner hires a haulier between port and inland site and handles coordination and port disruptions itself. ✅[^1]
2. Carrier haulage: the shipping line arranges the inland leg as part of its service, can reroute around port delays, and may use road, rail or barge. ✅[^1]
3. Trade-off stated by the same source: merchant haulage gives more control over haulier, route and rates but needs more in-house expertise; carrier haulage is simpler but gives less choice. ✅[^1]
4. For imports, the carrier releases the delivery order (D/O, lệnh giao hàng) only when the bill of lading is released and charges are paid. ✅[^2]
5. The consignee picks up the full container at the terminal, unstuffs it at its site and returns the empty to the depot named on the release, with the equipment interchange receipt (EIR) showing the pickup date. ✅[^2]
6. Late returns are settled with the depot or the carrier, depending on city and carrier procedure; in Hai Phong, for example, a deposit may be paid to the depot for detention days and refunded after invoices are settled. ✅[^2]
7. Detention stops when the empty is gated in at the agreed place. ✅[^2]
8. Under one narrower legal definition, "merchant haulage" means the carrier delivers only to the destination container yard, and the shipper picks up and returns the empty. ⚠️ unverified: seen only in a search snippet; check the contract's own definition.

## Worked example
Illustrative dates. A consignee in Ho Chi Minh City chooses merchant haulage. D/O is issued 2026-11-06; the trucker picks up on 2026-11-09 (detention day 1, see [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md)); cargo is unstuffed on 2026-11-10; the trucker is booked for 2026-11-13 but the depot is full and the empty gates in on 2026-11-16 at a second depot. The consignee had to ask the carrier to change the return depot first; Maersk takes that request as a case through its website and aims to answer within 4 working hours. ✅[^3] The Maersk page says approval is required and does not say what happens to detention if the box goes to another depot without it, so treat the clock as running until the empty is gated in at the agreed place (the rule in step 7). With carrier haulage the carrier's own trucker would have returned the empty and the delay would show up in the carrier's tracking.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Depot full | Empty cannot be gated in | Return location is fixed by the release; the carrier's approval is needed to return elsewhere ✅[^3][^4] |
| Damage found at return | Repair charge may be deducted | Inspection at gate-in; see [container-deposit.md](container-deposit.md) |
| Shipper-owned container | No carrier return procedure | Not the carrier's box ✅[^2] |
| Reefer | Power charges run while plugged | Reefer terms are charged separately ✅[^2] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Merchant haulage | Control, competitive rates | More coordination, own delay risk ✅[^1] |
| Carrier haulage | One contact, fewer gaps | Less choice of provider ✅[^1] |

## Takeaways
- Settle in writing before booking who arranges haulage, which depot gets the empty, and the last return date. [rule-candidate]
- Keep the EIR (equipment interchange receipt); in the cited carrier's procedure it is the proof of return that detention is settled against. [rule-candidate]

## Verification status
- Verified: 13 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-10

## References
- [Merchant and carrier haulage](https://www.maersk.com/logistics-explained/transportation-and-freight/2024/11/06/merchant-carrier-haulage) — Maersk, 2024. Backs: How it works 1-3; Trade-offs. [^1]
- [Shipping to and from Vietnam: import](https://maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Backs: How it works 4-7 (carrier-specific procedure); Edge cases. [^2]
- [How can I change my empty return depot?](https://www.maersk.com/support/faqs/how-can-i-change-my-empty-return-depot) — Maersk, living. Carrier procedure, rank 3. Backs: Worked example; Edge cases. [^3]
- [Return your container to a different depot](https://www.maersk.com/support/faqs/how-can-i-return-my-container-to-a-different-depot) — Maersk, living. Carrier procedure, rank 3. Backs: Edge cases. [^4]

[^1]: Fetched 2026-12-10. Carrier marketing article, carrier-specific view.
[^2]: Fetched 2026-12-10. Carrier-specific procedure.
[^3]: Read 2026-12-10. General Maersk procedure, not Vietnam-specific; the page lists no fees or conditions.
[^4]: Read 2026-12-10. States that approval is requested through the carrier's case system; it names no consequence for returning without approval.

## Related
- [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md)
- [container-deposit.md](container-deposit.md)
- [fcl-lcl-and-cfs-stuffing.md](fcl-lcl-and-cfs-stuffing.md)
- [../import-process/delivery-service-type-cy-vs-door.md](../import-process/delivery-service-type-cy-vs-door.md)

---
schema: knowledge-doc/v1
type: concept
topic: logistics/container-operations
status: draft
applies-to: ["ocean imports, FCL, Vietnam practice"]
last-updated: 2026-12-10
tags: [logistics, import, container, deposit, demurrage, detention]
---

# Container deposit in an import

## Summary
**TL;DR:** A container deposit is refundable security a carrier asks the consignee to leave before releasing a container, to cover its return and any charges. It is not a fee, and it is separate from demurrage and detention, which it may be used to pay.
**Use this when:** an FCL import needs the container moved to the consignee's own site, or a carrier asks for a deposit before issuing the delivery order.
**Not this doc:** the definition of each charge → [glossary.md](../glossary.md); the full import flow → [ocean-fcl-import-flow.md](../import-process/ocean-fcl-import-flow.md) and category 5 in [taxonomy.md](../taxonomy.md); whether the consignee or the carrier hauls the box inland → [delivery-service-type-cy-vs-door.md](../import-process/delivery-service-type-cy-vs-door.md).

## Problem
Imports pay many charges at once: freight, terminal handling, demurrage, detention, and a deposit. A short summary often calls the deposit a "fee" and mixes it with the others, so a consignee may expect it never to come back, or expect it to be required in every case.

## Mental model
**Analogy:** renting a bike with a key deposit. The deposit is not the rental price; you get it back when the bike returns undamaged and the rental time is not exceeded; the shop deducts only what you owe.
**Artifact:**
```
deposit paid  ──►  D/O released  ──►  container leaves terminal
                                          │
        refund = deposit − (detention + cleaning + repair)  ◄── empty returned to depot
```

## How it works
1. The carrier or its agent issues an arrival notice with the charges due. Maersk's Vietnam page says the notice is due two days before the estimated arrival, posted to the consignee's web account and emailed to the notify party. ✅[^2]
2. Before issuing the delivery order (D/O), some carriers require a deposit per container, sized by container type and size. Maersk required USD 250 per container on all imports into Cambodia from 2020-02-15. ✅[^3] Maersk's Vietnam import page describes no general deposit, only a detention deposit paid to the depot at Hai Phong for days beyond free time (VND 1,000,000 per 20' or VND 2,000,000 per 40' per day, refunded after invoices are settled). ✅[^2] ONE (Ocean Network Express) publishes a Vietnam deposit tariff effective 2026-04-01. For Ho Chi Minh and Cai Mep it is free when the whole container is borrowed out of the port, but the customer must buy equipment insurance of at least USD 30,000 per container and send a signed borrowing request; it is VND 2,000,000 (20') or VND 4,000,000 (40' dry, 40' high cube, 45') when cargo is un-stuffed at the port yard; VND 10,000,000 or 20,000,000 for cargo moved to northern and central provinces; and VND 100,000,000 or 150,000,000 for cargo in transit to Cambodia. Hai Phong, Da Nang and Quy Nhon have their own tables. ✅[^4] So whether a deposit is asked, and how much, depends on the carrier, the port and where the cargo goes; other carriers were not checked.
3. The consignee clears customs, collects the container at the terminal, unloads at its site and returns the empty to the depot the carrier names.
4. The carrier inspects the empty, deducts detention beyond free time, cleaning or repair, then refunds the remainder ⚠️ unverified: the deduction list is general practice, not read in a cited page. In the Cambodia case the customer could request a refund through the carrier's website or apply the deposit to later surcharges such as demurrage, detention or terminal handling, and refunds took 14 working days from the request. ✅[^3] The Hai Phong depot deposit is instead refunded after invoices are settled ✅[^2], so refund time varies by carrier and case.

## Worked example
A 40-foot dry container arrives. The carrier asks a deposit of VND 20,000,000, the amount in ONE's tariff for a 40' dry container of cargo moved to the northern or central provinces. ✅[^4] Free time for detention is 7 days. The consignee returns the empty on day 9 with no damage. Detention is 2 days × VND 2,000,000 per day (illustrative rate, not a tariff) = VND 4,000,000. Refund = 20,000,000 − 4,000,000 = VND 16,000,000.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| LCL (consolidated) cargo | The consignee usually pays no deposit | The consolidator, not the consignee, holds the container and any deposit ⚠️ unverified |
| Cargo un-stuffed at the port yard | ONE asks VND 2,000,000 (20') or 4,000,000 (40'); a container borrowed out whole is deposit-free but needs insurance | Carrier tariff, Ho Chi Minh and Cai Mep ✅[^4] |
| Carrier waives the deposit | No deposit is paid | Some carriers use credit, bank guarantee or an annual deposit instead ⚠️ unverified |
| Container left in the terminal | Demurrage runs, not detention | Demurrage is incurred at the terminal; detention outside the terminal or depot ✅[^1] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Pay a deposit per shipment | Simple, no credit check | Cash locked up until refund |
| Bank guarantee or standing deposit | Less cash tied per shipment | Setup and fees; carrier must accept it |

## Takeaways
- Treat the deposit as security, not a cost; budget for its refund delay and for deductions. [rule-candidate]
- Ask the carrier in writing for amount, free time, return depot and refund timing before pickup. [rule-candidate]

## Verification status
- Verified: 9 claims (✅) · Unverified: 3 claims (⚠️) · Last verified: 2026-12-10

## References
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — UNCTAD, living. Backs: Edge cases (demurrage vs detention definitions). [^1]
- [Shipping to and from Vietnam: import](https://maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Carrier practice. Backs: How it works 1, 2, 4 (arrival notice, Hai Phong depot detention deposit). [^2]
- [Container deposit for import cargo (Cambodia)](https://maersk.com/news/articles/2020/01/27/container-deposit-for-import-cargo-cambodia) — Maersk, 2020 (page dated 2022). Carrier practice. Backs: How it works 2, 4. [^3]
- [Vietnam container deposit tariff](https://cms-resources-vn.one-line.com/sites/vietnam/files/2026-04/Container%20deposit%20tariff%20wef%2001%20Apr%202026%20%28final%29.pdf) — Ocean Network Express (Vietnam), effective 2026-04-01. Carrier tariff. Backs: How it works 2; Worked example; Edge cases. [^4]

[^1]: Read 2026-12-10.
[^2]: Read 2026-12-10. Carrier-specific procedure.
[^3]: Read 2026-12-10. Applies to Cambodia imports only.
[^4]: Read 2026-12-10 (PDF text extracted locally). Column reading: 20' dry, then 40' dry/high cube/45' high cube.

## Related
- [glossary.md](../glossary.md)
- [taxonomy.md](../taxonomy.md)
- [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md)
- [merchant-vs-carrier-haulage-and-empty-return.md](merchant-vs-carrier-haulage-and-empty-return.md)
- [../import-process/delivery-service-type-cy-vs-door.md](../import-process/delivery-service-type-cy-vs-door.md)

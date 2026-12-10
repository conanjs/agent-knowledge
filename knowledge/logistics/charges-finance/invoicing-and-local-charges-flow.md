---
schema: knowledge-doc/v1
type: concept
topic: logistics/charges-finance
status: draft
applies-to: ["ocean import and export, forwarder or carrier invoicing"]
last-updated: 2026-12-10
tags: [logistics, invoicing, local-charges, debit-note, arrival-notice]
---

# Invoicing and local charges flow

## Summary
**TL;DR:** The money for one shipment moves in three streams: ocean freight, local charges at each end, and goods or customs payments. Local charges are billed by the carrier or forwarder at the port of loading and the port of discharge, usually before cargo is released, and each invoice lines up with a document step.
**Use this when:** you receive a freight or local charges invoice, or you need to know when each charge must be paid for cargo to move.
**Not this doc:** what each charge line means → [ocean-freight-and-surcharges.md](ocean-freight-and-surcharges.md); exchange rates → [currency-and-exchange-for-freight-invoices.md](currency-and-exchange-for-freight-invoices.md).

## Problem
One container produces invoices from several parties, in different currencies and at different times: carrier, forwarder, terminal, trucker, customs broker. If you do not know which invoice blocks which step, cargo waits at the port and demurrage starts while an invoice sits unpaid.

## Mental model
**Analogy:** a toll road with a toll booth at each end. The ocean freight is the ticket for the long drive, and each end collects its own local fee before it lets you through the gate.
**Artifact:** a timeline of charges and documents.
```
ORIGIN                                   SEA                          DESTINATION
booking → OTHC, doc fee, seal            ocean freight (prepaid        arrival notice → DTHC, D/O fee,
bill of lading issued                    or collect, per Incoterms)    freight if collect → D/O released
   (origin local charges invoice)                                        (destination local charges invoice)
```
OTHC = origin terminal handling charge; DTHC = destination terminal handling charge; D/O = delivery order.

## How it works
1. **Rate and quote.** The carrier or forwarder quotes freight and local charges. The sale contract's Incoterms rule decides who bears each line; see [who-pays-under-each-incoterm.md](who-pays-under-each-incoterm.md).
2. **Prepaid or collect.** Freight marked "prepaid" is paid by the shipper before dispatch ✅[^1]; "collect" is paid by the consignee at destination, on arrival or under agreed credit terms ✅[^1].
3. **Origin local charges.** The shipper (or its forwarder) pays terminal handling, documentation, seal and similar lines at origin, usually before the original bill of lading is issued ⚠️ unverified.
4. **Arrival notice.** Before the vessel arrives, the carrier or agent sends an arrival notice listing destination charges and freight if collect.
5. **Destination local charges.** The consignee pays destination terminal handling, which the port bills to the carrier and the carrier passes on ✅[^2], the destination documentation fee that covers the delivery order ✅[^3] and any collect freight; if collect charges are not settled as agreed, delivery may be withheld ✅[^1]. See the import flow category in [taxonomy.md](../taxonomy.md).
6. **Time-based charges and deposit.** Demurrage and detention accrue after free time ✅[^5]; a deposit may be held and later refunded: see [container-deposit.md](../container-operations/container-deposit.md).
7. **Invoice types.** A commercial invoice bills the goods; carrier or forwarder invoices bill services. A forwarder may also issue a debit note for costs paid on a client's behalf, and a credit note to correct or refund ⚠️ unverified.
8. **Tax.** Local charges invoices may carry value-added tax (VAT) depending on country and service; international freight is often zero-rated or exempt, but the rule depends on the country; for Vietnam, secondary sources disagree on whether international transport stays at 0% under Law 48/2024/QH15 from 2025-07-01 ⚠️ unverified.

## Worked example
Illustrative values. A Vietnamese importer buys machine parts "CIF Ho Chi Minh City" and the seller prepays freight. Vessel arrives 2026-08-04. The forwarder's arrival notice dated 2026-08-01 lists: DTHC VND 3,500,000, D/O fee VND 600,000, container cleaning VND 400,000 (VND = Vietnamese dong; DTHC = destination terminal handling charge).
- Freight is prepaid by the seller, so it is not on the notice.
- Importer pays VND 4,500,000 on 2026-08-03 and receives the delivery order on 2026-08-04.
- If the importer paid on 2026-08-07 the D/O would be delayed three days, and terminal storage or demurrage could start once free time ends.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Freight collect, buyer refuses | Carrier may withhold delivery; demurrage or detention may apply depending on tariff and contract ✅[^1] | The delivery order is usually released only after collect charges are paid (carrier practice; terms differ) |
| Seller pays freight under CIF but buyer is billed destination charges | Buyer pays DTHC and local fees | Under CFR and CIF the seller pays unloading charges at the port of discharge only if they are for its account under the contract of carriage ✅[^4] |
| Invoice in foreign currency, payment in local currency | Amount owed depends on the rate used | See [currency-and-exchange-for-freight-invoices.md](currency-and-exchange-for-freight-invoices.md) |
| Charges disputed | Pay undisputed lines, request a corrected invoice or a credit note | Release may depend on payment ⚠️ unverified |

## Takeaways
- Match every invoice to the document it unlocks (bill of lading, delivery order) and pay by that date. [rule-candidate]
- Keep prepaid or collect, Incoterms rule and consignee on the booking; most invoice disputes start there. [rule-candidate]

## Verification status
- Verified: 8 claims (✅) · Unverified: 4 claims (⚠️) · Last verified: 2026-12-10

## References
- [Freight collect](https://www.dpworld.com/en/glossary/freight-collect) — DP World, living (read 2026-12-10). Backs: prepaid and collect, withheld delivery. [^1]
- [What are common freight surcharges and accessorial fees in container shipping?](https://www.marineinsight.com/what-are-common-freight-surcharges-and-accessorial-fees-in-container-shipping/) — Marine Insight, living (read 2026-12-10). Backs: DTHC billed by the port to the carrier and passed on. [^2]
- [Surcharge definition](https://www.maersk.com/support/glossaries/surcharge-definition) — Maersk, living (read 2026-12-10). Backs: destination documentation fee covers the delivery order. [^3]
- [Incoterms 2020, rules for sea and inland waterway transport](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_05_RulesSea.htm) — International Chamber of Commerce (ICC), 2019 (read 2026-12-10). Backs: CFR and CIF discharge costs. [^4]
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — United Nations Conference on Trade and Development (UNCTAD), living (read 2026-12-10). Backs: time-based charges step. [^5]

## Related
- [ocean-freight-and-surcharges.md](ocean-freight-and-surcharges.md)
- [who-pays-under-each-incoterm.md](who-pays-under-each-incoterm.md)
- [currency-and-exchange-for-freight-invoices.md](currency-and-exchange-for-freight-invoices.md)
- [container-deposit.md](../container-operations/container-deposit.md)

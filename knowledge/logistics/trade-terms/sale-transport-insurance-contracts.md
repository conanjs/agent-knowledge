---
schema: knowledge-doc/v1
type: concept
topic: logistics/trade-terms
status: draft
applies-to: ["any"]
last-updated: 2026-12-10
tags: [logistics, contracts, sale-contract, carriage, insurance, incoterms]
---

# Sale contract, transport contract and insurance contract

## Summary
**TL;DR:** One export sale usually involves three separate contracts with different parties: the sale contract (seller and buyer), the contract of carriage (shipper and carrier) and the insurance contract (insured and insurer). Incoterms rules only decide which of seller or buyer must arrange the carriage and, under CIP and CIF only, who must buy insurance; under the other rules no party owes the other any cover.
**Use this when:** a claim or dispute arises and you must know which contract, and which counterparty, applies.
**Not this doc:** the rule-by-rule table → [incoterms-2020-rules.md](incoterms-2020-rules.md); documents such as the bill of lading belong to category 3 in [taxonomy.md](../taxonomy.md).

## Problem
A buyer whose cargo arrives damaged may sue the seller, complain to the carrier or claim from an insurer, and each route has different rules, deadlines and limits. Mixing the contracts up leads to claims against the wrong party and missed deadlines.

## Mental model
**Analogy:** buying a sofa online. You contract with the shop (sale), the shop or you hire a delivery company (carriage), and someone may insure the sofa in transit. If the sofa is scratched, who you claim from depends on who had the risk and which contract covers the damage.
**Artifact:**
```
            SALE CONTRACT (price, goods, payment, Incoterms rule)
   Seller ───────────────────────────────────────────────► Buyer
     │ pays/arranges per rule                  per rule │ pays/arranges
     ▼                                                   ▼
 CARRIAGE CONTRACT  Shipper ◄──► Carrier      INSURANCE CONTRACT  Insured ◄──► Insurer
 (bill of lading is its evidence)             (policy or certificate)
```

## How it works
1. The sale contract fixes goods, quantity, price, payment method and the Incoterms rule. The rule only fills in delivery, risk and cost; it does not set price, payment or ownership ✅[^1].
2. The contract of carriage is made between the shipper (the party booking the cargo) and the carrier or its agent. The bill of lading is carrier-issued evidence of that contract and a receipt for the goods; it is also the document of title for a negotiable bill ✅[^3][^4] (see category 3). Who is the shipper depends on the rule: under FOB (Free On Board) the buyer often books through its forwarder, under CIF (Cost, Insurance and Freight) the seller books.
3. The insurance contract is separate. Only CIP and CIF oblige the seller to buy cover, at least the Institute Cargo Clauses (A) for CIP and (C) for CIF ✅[^1]. Under other rules, whoever bears risk should consider insuring it.
4. The carrier's liability is set by the carriage contract and the law or convention that governs it (for example the Hague-Visby Rules for many sea carriage contracts) and is usually limited, for instance by a per-package or per-kilogram cap ✅[^4]; cargo insurance covers loss within the policy terms, often beyond the carrier's limit.
5. A claim goes to the party whose contract and risk position cover the loss: against the seller for non-conforming goods (sale), against the carrier for loss while in its charge (carriage), against the insurer for an insured peril (insurance).

## Worked example
Illustrative. A buyer in Singapore buys 500 cartons of tiles from a Vietnamese seller on 2026-04-01, "FOB Cai Mep, Incoterms 2020", payment by L/C. The buyer's forwarder books the carrier. On 2026-05-20 the container is found with broken tiles.
- Cartons were fine at loading (clean bill of lading) and damage arose at sea: claim against the carrier or the buyer's cargo insurer, not the seller (risk passed on board).
- Cartons were poorly packed (seller's duty under the sale contract): claim against the seller.
Three contracts, three different counterparties, one damaged container.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Seller books carriage under CIF, buyer is consignee | Buyer holds the right to claim against the carrier through the bill of lading, but has no direct contract with the carrier at booking | The booking was made by the seller; transfer of the bill passes rights ⚠️ unverified |
| Forwarder issues its own house bill | The carriage contract for the shipper is with the forwarder, which has its own contract with the carrier | FIATA's standard bill is meant for forwarders acting as multimodal transport operators ✅[^5]; the forwarder's own contract with the underlying carrier is a second layer ⚠️ unverified; see the NVOCC (non-vessel-operating common carrier) row in [glossary.md](../glossary.md) |
| Insurance bought on the wrong terms | Policy may not cover a loss the buyer expected | CIF requires only the minimum level (C), at 110% of the price ✅[^1][^2] |
| Payment by L/C | Bank pays on documents, not on goods quality | The L/C is a fourth, financial contract; see [letter-of-credit-flow.md](letter-of-credit-flow.md) |

## Takeaways
- Before filing a claim, name the contract it falls under and its deadline. [rule-candidate]
- Under CIF or CIP, read the policy; the seller's duty is minimum cover only. [rule-candidate]

## Verification status
- Verified: 6 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-10

## References
- [Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce (ICC), living (read 2026-12-10). Backs: How it works 1 and 3, Edge cases (insurance level). [^1]
- [Incoterms 2020, rules for sea and inland waterway transport](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_05_RulesSea.htm) — ICC, 2019 (read 2026-12-10). Backs: CIF minimum cover, 110% of price. [^2]
- [Difference between bill of lading and sea waybill](https://www.maersk.com/logistics-explained/shipping-documentation/2023/10/03/difference-bill-of-lading-sea-waybill) — Maersk, 2023 (read 2026-12-10). Backs: bill of lading functions. [^3]
- [Carriage of Goods by Sea Act 1971, Schedule (Hague-Visby Rules)](https://www.legislation.gov.uk/ukpga/1971/19/schedule) — UK Parliament via legislation.gov.uk, in force (read 2026-12-10; excerpt only). Backs: Article I(b), III(4), IV(5). [^4]
- [FIATA eFBL frequently asked questions](https://www.efbl.fiata.org/faq) — International Federation of Freight Forwarders Associations (FIATA), living (read 2026-12-10). Backs: forwarder-issued FBL. [^5]

## Related
- [incoterms-2020-rules.md](incoterms-2020-rules.md)
- [incoterms-risk-and-cost-transfer.md](incoterms-risk-and-cost-transfer.md)
- [payment-methods.md](payment-methods.md)
- [glossary.md](../glossary.md)

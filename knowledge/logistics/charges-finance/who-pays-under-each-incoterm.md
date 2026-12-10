---
schema: knowledge-doc/v1
type: reference
topic: logistics/charges-finance
status: draft
applies-to: ["Incoterms 2020, ocean container shipment"]
last-updated: 2026-12-10
tags: [logistics, incoterms, charges, cost-split, thc]
---

# Who pays which cost under each Incoterm (ocean container)

## Summary
**TL;DR:** For a containerized ocean shipment, the Incoterms rule tells you whether seller or buyer pays each charge group: origin costs, export clearance, main freight, destination costs and import clearance. The table is the usual default; the sale contract and the carrier's invoice can shift individual lines.
**Use this when:** an invoice arrives and you must decide whether it belongs to the seller or the buyer, or when you convert a quote from one rule to another.
**Not this doc:** what each rule means → [incoterms-2020-rules.md](../trade-terms/incoterms-2020-rules.md); descriptions of each charge → [ocean-freight-and-surcharges.md](ocean-freight-and-surcharges.md).

## Scope
The default cost split for the 11 Incoterms 2020 rules, for one FCL container moving by sea. S = seller pays, B = buyer pays. Rows grouped by the point where costs change hands. Insurance is mentioned only for CIP and CIF. Ocean-only rules (FAS to CIF) are the usual choice for traditional ship loading; for containers handed to the carrier before loading the International Chamber of Commerce (ICC) advises FCA over FOB ✅[^4]. Main carriage is paid by the seller under CPT, CIP, CFR, CIF, DAP, DPU and DDP ✅[^1][^2][^3]; under EXW, FCA, FAS and FOB the seller has no duty to contract for carriage ✅[^2][^3].

## Catalog

| Cost group | EXW | FCA | FAS | FOB | CFR | CIF | CPT | CIP | DAP | DPU | DDP |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Packing, marking at origin | S | S | S | S | S | S | S | S | S | S | S |
| Loading onto the buyer's truck at seller's premises | B | S* | S | S | S | S | S | S | S | S | S |
| Inland haul in origin country to terminal | B | B* | S | S | S | S | S | S | S | S | S |
| Export customs clearance and duties | B | S | S | S | S | S | S | S | S | S | S |
| Origin terminal handling (OTHC)\*\*\*\* | B | B | B | S | S | S | S | S | S | S | S |
| Main ocean freight | B | B | B | B | S | S | S | S | S | S | S |
| Surcharges on the sea leg (BAF, PSS) | B | B | B | B | S | S | S | S | S | S | S |
| Cargo insurance | none | none | none | none | none | S (min. C) | none | S (A) | none | none | none |
| Destination terminal handling (DTHC) | B | B | B | B | B** | B** | B** | B** | S | S | S |
| Unloading at destination | B | B | B | B | B | B | B | B | B | S | B*** |
| Import customs clearance, duty and value-added tax (VAT) | B | B | B | B | B | B | B | B | B | B | S |
| Inland haul in destination country | B | B | B | B | B | B | B | B | S | S | S |

\* FCA: if the named place is the seller's premises, the seller loads onto the buyer's vehicle; elsewhere, the seller hands over ready for unloading on its own vehicle ✅[^2].
\*\* In C rules the seller pays unloading charges at the destination only if they are for its account under the contract of carriage; otherwise the buyer pays ✅[^2][^3]. The rule text does not name terminal handling, and a destination handling charge is billed by the port to the carrier, who passes it on ✅[^6]. Check the contract.
\*\*\* DDP: delivered ready for unloading, so unloading is the buyer's unless the seller's carriage contract puts it on the seller ✅[^2].

\*\*\*\* Origin terminal handling cells apply the delivery-point rule to a charge the ICC text never names; treat them as practice, not rule text ⚠️ unverified.

### Notes per group
| Group | Rule family | Seller pays up to |
|---|---|---|
| E | EXW | Nothing beyond making goods available ✅[^1] |
| F | FCA, FAS, FOB | The named origin point (carrier handover, ship's side, on board) |
| C | CFR, CIF, CPT, CIP | Main carriage to the named destination, but risk passes at origin ✅[^1] |
| D | DAP, DPU, DDP | The named destination; DDP adds import clearance and duties ✅[^1] |

## Lookup notes
- The rule decides the default; the carrier's invoice follows who booked the shipment. If the buyer is billed destination charges that the table assigns to the seller, check the quote and contract.
- Deposits are secured by whoever takes the container out of the terminal, not by the Incoterms rule; see [container-deposit.md](../container-operations/container-deposit.md).
- Demurrage and detention are charged to the merchant who uses the container beyond free time ✅[^5], so a seller-paid freight rule does not by itself shield the buyer from detention at destination; check who the carrier bills.
- The ICC rule text (A9/B9) allocates costs by delivery point, unloading and insurance, and does not name terminal handling charges ✅[^2][^3]. The ICC text itself is copyrighted; this doc paraphrases it.

## Takeaways
- Build the quote by cost group, not by rule name, so two quotes under different rules can be compared. [rule-candidate]
- Check destination terminal handling and unloading line by line; this is where C and D rules most often differ from expectations. [rule-candidate]

## Verification status
- Verified: 12 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-10

## References
- [Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce (ICC), living (read 2026-12-10). Backs: Scope (carriage paid by), Notes per group. [^1]
- [Incoterms 2020, rules for any mode of transport](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_04_RulesAny.htm) — ICC, 2019 (read 2026-12-10). Backs: A4 carriage, A9/B9 costs, unloading under DAP, DPU, DDP, FCA delivery. [^2]
- [Incoterms 2020, rules for sea and inland waterway transport](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_05_RulesSea.htm) — ICC, 2019 (read 2026-12-10; first 100,000 of 139,794 characters). Backs: FAS, FOB, CFR, CIF carriage, discharge costs. [^3]
- [Incoterms 2020, Introduction](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_03_Introduction.htm) — ICC, 2019 (read 2026-12-10). Backs: FCA better than FOB for containers handed over before loading. [^4]
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — United Nations Conference on Trade and Development (UNCTAD), living (read 2026-12-10). Backs: merchant pays after free time. [^5]
- [What are common freight surcharges and accessorial fees in container shipping?](https://www.marineinsight.com/what-are-common-freight-surcharges-and-accessorial-fees-in-container-shipping/) — Marine Insight, living (read 2026-12-10). Backs: DTHC billed by the port to the carrier and passed on. [^6]

## Related
- [incoterms-2020-rules.md](../trade-terms/incoterms-2020-rules.md)
- [incoterms-risk-and-cost-transfer.md](../trade-terms/incoterms-risk-and-cost-transfer.md)
- [ocean-freight-and-surcharges.md](ocean-freight-and-surcharges.md)
- [container-deposit.md](../container-operations/container-deposit.md)

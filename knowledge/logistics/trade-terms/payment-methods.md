---
schema: knowledge-doc/v1
type: reference
topic: logistics/trade-terms
status: draft
applies-to: ["international sale of goods"]
last-updated: 2026-12-10
tags: [logistics, payment, telegraphic-transfer, letter-of-credit, collection, open-account]
---

# International payment methods: T/T, L/C, D/P, D/A and open account

## Summary
**TL;DR:** The five common ways to pay for exported goods sit on a ladder from "buyer trusts seller" (advance payment) to "seller trusts buyer" (open account), with the letter of credit and documentary collections in between. The choice decides who carries the risk of non-payment and who carries the risk of non-delivery.
**Use this when:** negotiating a sale contract, reading a quotation line such as "payment: 30% T/T, 70% L/C at sight", or deciding when shipping documents may be released.
**Not this doc:** the step-by-step letter of credit → [letter-of-credit-flow.md](letter-of-credit-flow.md); freight charges → [charges-finance index](../charges-finance/index.md).

## Scope
Five methods (T/T is split into advance and balance, so the table has six rows); advance payment is the limiting case at one end of the ladder and open account at the other. Rules named are published by the International Chamber of Commerce (ICC): the Uniform Customs and Practice for Documentary Credits (UCP 600) and the Uniform Rules for Collections (URC 522). Bank fees and local foreign-exchange regulations vary by country and are not covered.

## Catalog

| Method | Full name (Vietnamese) | How money and documents move | Seller's risk | Buyer's risk | Typical use |
|---|---|---|---|---|---|
| Advance T/T | Telegraphic transfer in advance (chuyển tiền trước) | Buyer wires money before shipment; seller ships | Lowest | Highest: pays before seeing goods | New buyer, small or custom orders |
| T/T balance | Telegraphic transfer after shipment (chuyển tiền sau) | Often split, for example a deposit then the balance against a copy of the bill of lading | Medium | Medium | Repeat trade, mixed terms ⚠️ unverified |
| L/C | Letter of credit (thư tín dụng) | Buyer's bank promises to pay the seller if stated documents are presented in time | Low if the issuing bank is sound | Low: payment only against compliant documents | New relationship, large value, country risk |
| D/P | Documents against payment (nhờ thu trả ngay) | Seller's bank sends documents to buyer's bank; documents released only when the buyer pays | Medium: no bank promise to pay | Medium | Established buyers, moderate value |
| D/A | Documents against acceptance (nhờ thu chấp nhận) | Documents released when the buyer accepts a bill of exchange due on a later date; buyer pays at maturity | High: goods are handed over for a promise | Low | Credit terms (for example 60 days) |
| Open account | Ghi sổ (trả sau) | Seller ships and sends documents directly; buyer pays by T/T on agreed terms | Highest | Lowest | Trusted partners, intra-group trade |

### Which rulebook applies
| Method | Rule set | Note |
|---|---|---|
| L/C | UCP 600 | Banks deal in documents, not in goods (UCP 600 article 5) ✅[^2] |
| D/P, D/A | URC 522 | For a future-dated bill the instruction should say whether documents go against acceptance (D/A) or payment (D/P); if it does not, documents are released only against payment (URC 522 article 7) ✅[^3] |
| T/T, open account | No ICC rule; the sale contract and bank terms | Wire transfer follows the banks' own terms |

## Lookup notes
- Under D/A the buyer gets the documents, and therefore the right to collect the goods with an original bill of lading, after accepting the bill of exchange, before paying ✅[^3][^4].
- A collection (D/P, D/A) is not a guarantee: banks act as agents and do not promise to pay if the buyer refuses ✅[^4]; a bank is not even obliged to handle a collection (URC 522 article 1) ✅[^3].
- A seller who uses a negotiable bill of lading can keep control of the goods until payment or acceptance; with a sea waybill (no original needed, cargo released to the named consignee) or a telex release (replaces physical originals) the carrier releases without the original bill ✅[^6]. In a D/P that removes the bank's document step as a control, which is an inference from that carrier practice. See category 3 in [taxonomy.md](../taxonomy.md).
- The payment method is a clause of the sale contract, not an Incoterms matter ✅[^1].
- US government trade-finance guidance ranks cash in advance as safest for the exporter and open account as the highest-risk option, with documentary collections cheaper than letters of credit but without bank verification ✅[^5].
- Plain-English analogies: a documentary collection is a courier who hands over an envelope of papers only against cash (D/P) or against a signed IOU (D/A); the signed IOU is the bill of exchange, a written order to pay a fixed sum on a fixed date. Open account is selling to a shop owner on a tab.
- Example in practice: "30% T/T advance, 70% L/C at sight" means a 30% wire before production and 70% paid by the issuing bank when compliant documents are presented.

## Takeaways
- Match the method to the trust and country risk: more trust, lower bank involvement, lower cost, higher exposure. [rule-candidate]
- With D/P or D/A, control the documents; with a sea waybill or telex release the bill of lading no longer gives that control (see the Lookup notes). [rule-candidate]

## Verification status
- Verified: 8 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-10

## References
- [Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce (ICC), living (read 2026-12-10). Backs: Incoterms leave payment to the sale contract. [^1]
- [UCP 600 rules](https://library.iccwbo.org/content/tfb/RULES/tfb-ucp600-rules.htm) — ICC, 2007 (read 2026-12-10). Backs: L/C rule set, article 5. [^2]
- [URC 522 rules](https://library.iccwbo.org/content/tfb/RULES/tfb-urc522-rules.htm) — ICC, 1995 (read 2026-12-10; articles 1, 2, 3, 7, 9, 10). Backs: D/P and D/A rule set. [^3]
- [Documentary collections](https://www.trade.gov/documentary-collections) — International Trade Administration (ITA), US Department of Commerce, living (read 2026-12-10). Backs: release against payment or acceptance, no payment guarantee. [^4]
- [Methods of payment](https://www.trade.gov/methods-payment) — ITA, US Department of Commerce, living (read 2026-12-10). Backs: risk ranking of payment methods. [^5]
- [Difference between bill of lading and sea waybill](https://www.maersk.com/logistics-explained/shipping-documentation/2023/10/03/difference-bill-of-lading-sea-waybill) — Maersk, 2023 (read 2026-12-10). Backs: waybill not a document of title, telex release. [^6]

## Related
- [letter-of-credit-flow.md](letter-of-credit-flow.md)
- [sale-transport-insurance-contracts.md](sale-transport-insurance-contracts.md)
- [glossary.md](../glossary.md)

---
schema: knowledge-doc/v1
type: concept
topic: logistics/shipping-documents
status: verified
applies-to: ["ocean freight, any country; national law differs"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, bill-of-lading, sea-waybill, telex-release, negotiable]
---

# Bill of lading: kinds and how each releases cargo

## Summary
**TL;DR:** A bill of lading (B/L) is the carrier's receipt for the cargo, evidence of the transport contract and, when negotiable, a document of title. Which kind is issued (master or house, original, telex release or sea waybill, straight or order, clean or claused) decides who can collect the cargo and what a bank accepts.
**Use this when:** choosing how cargo will be released, reading a B/L, or explaining why a consignee cannot collect without a paper original.
**Not this doc:** who is liable for loss → [liability-regimes-for-sea-carriage.md](liability-regimes-for-sea-carriage.md); the arrival notice and delivery order → [delivery-order-and-arrival-notice.md](delivery-order-and-arrival-notice.md).

## Problem
The same word "bill of lading" covers papers with very different powers. Treating a sea waybill like a negotiable original, or a house bill like a master bill, leaves a consignee unable to take delivery, or a seller unable to keep control of the goods until it is paid.

## Mental model
**Analogy:** a cloakroom ticket. The ticket is proof the coat was handed in (receipt), shows the cloakroom's terms (contract), and whoever holds the ticket gets the coat (title). A negotiable B/L is the ticket itself; a sea waybill is only a note saying "coat of Mr A is here", and Mr A collects by showing identity.
**Artifact:** the boxes of a B/L, in the order they usually appear:
```
Shipper | Consignee ("Acme Ltd" = straight, "To order" = negotiable) | Notify party
Vessel / voyage | Port of loading | Port of discharge
Container no. / seal no. | Description of goods | Gross weight | Measurement
Freight ("prepaid" or "collect") | Number of originals (e.g. 3/3) | Place and date of issue | Signed for the carrier
```

## How it works
**Three functions.** A B/L is a receipt that the carrier took the goods, evidence of (or the container of) the contract of carriage ✅[^1], and a document of title: the carrier must deliver to the lawful holder of an original ✅[^2].

**Straight and order (negotiable).** A straight B/L names the party the carrier delivers to; an order B/L can be endorsed so the right to the goods passes to the next holder. A document is negotiable when its wording, such as "to order", says the goods are consigned to the order of the shipper, the consignee or the bearer, and it is not marked "non-negotiable". ✅[^1] The consignee box shows which: a named company means straight; "to order" or "to order of [bank]" means negotiable.

**Master and house.** The carrier issues the master B/L (MBL) to its customer; a forwarder or consolidator that sells transport itself issues a house B/L (HBL) to its own customer. See [who-contracts-with-whom.md](../parties-and-roles/who-contracts-with-whom.md). A party that contracts with a shipper to carry goods is a carrier toward that shipper ✅[^1], and a non-vessel-operating common carrier acts as a shipper in its dealings with the ocean carrier ✅[^3].

**Original, telex release, sea waybill.** These are three ways to release the cargo at the destination:
| Method | What changes hands | Typical use |
|---|---|---|
| Original B/L (usually a set of 3) | Bills are traditionally issued as a set of three originals ✅[^4]; the consignee surrenders a paper original to the carrier at the destination to collect the cargo ✅[^5]; once the carrier delivers against one original the others lose effect ✅[^6] | Documentary payment such as a letter of credit |
| Telex release (express release) | The shipper surrenders the full set of originals at the loading port; the carrier tells its agent at the discharge port to release to the consignee the shipper named ✅[^7] | Trusted buyer, speed matters |
| Sea waybill | Non-negotiable: a cargo receipt, not a document of title; the consignee shows a copy and proof of identity to collect ✅[^5]. In the TT Club's description, telex release is a process for bills of lading, not for sea waybills ✅[^7] | Open-account sale, related parties |

**Clean and claused.** Under UCP 600 (the ICC rules for letters of credit) banks accept only a clean transport document, meaning one with no clause or notation expressly declaring a defective condition of the goods or packaging; the word "clean" need not appear ✅[^8]. A claused (dirty) B/L notes damage or a defect, so a bank may reject it.

## Worked example
Illustrative values. A Vietnamese exporter ships 18 pallets of furniture in one 40-foot container, B/L dated 2026-11-12, terms: letter of credit. The shipping line issues a set of 3 originals marked "To order of [issuing bank]". The exporter presents the set to its bank, which sends it to the buyer's bank. The buyer pays, receives the originals, and gives one to the line's agent at destination to get a delivery order on 2026-12-01. Had the sale been on open account with a trusted buyer, the exporter could instead have asked for a sea waybill or a telex release, and the buyer would have collected on identity alone.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| All three originals issued, only one surrendered | Cargo is released against the first original presented; the others lose effect ✅[^6] | The set is one title; any one original is enough |
| B/L marked "non-negotiable" but titled "bill of lading" | Treated as a non-negotiable document, like a sea waybill ✅[^1] | The wording on the document, not its title, decides negotiability |
| Claused B/L under a letter of credit | The bank may refuse the document ✅[^8] | A bank accepts only clean transport documents |
| Original lost | The carrier need not deliver without the original; if it agrees, it should take an indemnity, preferably co-signed by a bank, or act on a court order ✅[^9] | Carrier must protect against a second claimant |
| House B/L at destination | Delivery order comes from the house issuer, not the line | The line has contracted only with the master-bill holder |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Original B/L | Seller keeps control until paid; banks accept it | Courier time and cost; delays and loss risk |
| Telex release | Fast; no paper | Seller gives up control once released; needs trust |
| Sea waybill | Simplest; no paper | No title, so a bank cannot hold it as security for payment |

## Takeaways
- Check the consignee box first: a named company means straight, "to order" means a paper original is needed. [rule-candidate]
- Match the release method to the payment method: typically originals for letters of credit, waybill or telex release for open account (a credit can also allow other transport documents; read its terms). [rule-candidate]

## Verification status
- Verified: 16 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Resolution 63/122 and the text of the Rotterdam Convention](https://treaties.un.org/doc/source/docs/A_RES_63_122-E.pdf) — United Nations General Assembly, 2009. Backs: Article 1 definitions of carrier, transport document, negotiable and non-negotiable transport document. [^1]
- [Delivering the cargo without production of an original bill of lading](https://www.westpandi.com/getattachment/6ef545bc-e311-41bf-9aee-79215e90463f/p-i_guide_bills_of_lading_2_4pp_v2_lr.pdf) — West of England P&I Club, claims guide. Backs: B/L as document of title, delivery to the lawful holder of an original. [^2]
- [46 U.S. Code 40102, definitions](https://www.law.cornell.edu/uscode/text/46/40102) — Legal Information Institute, Cornell Law School, text of the US Code, living. Backs: NVOCC acts as a shipper toward the ocean carrier. [^3]
- [One is the loneliest number: the enduring practice of an on-board bill of lading](https://gard.no/en/insights/one-is-loneliest-number-enduring-practice-on-board-bill-lading) — Gard P&I, insight article. Backs: bills traditionally issued in a set of three originals. [^4]
- [Cargo release](https://www.maersk.com/insights/digitalisation/2024/10/09/cargo-release) — Maersk, 2024. Backs: surrender of the original at destination, sea waybill as a receipt and not a title, identity check. [^5]
- [Why are bills of lading issued in sets of three](https://maritime-executive.com/editorials/why-are-bills-of-lading-issued-in-sets-of-three) — The Maritime Executive, editorial. Backs: delivery against one original ends the effect of the others. [^6]
- [TT Talk: telex release by email](https://www.ttclub.com/news-and-resources/news/article/tt-talk-telex-release-by-email/) — TT Club (transport insurer), article. Backs: telex release process and that it concerns bills of lading, not sea waybills. [^7]
- [Documentary credits: rules, guidelines and terminology](https://academy.iccwbo.org/trade-finance/article/documentary-credits-rules-guidelines-terminology/) — International Chamber of Commerce Academy. Backs: UCP 600 Article 27, clean transport documents. [^8]
- [The missing bill of lading](https://gard.no/en/insights/the-missing-bill-of-lading) — Gard P&I, insight article. Backs: lost originals, indemnity, court order. [^9]

## Related
- [liability-regimes-for-sea-carriage.md](liability-regimes-for-sea-carriage.md)
- [delivery-order-and-arrival-notice.md](delivery-order-and-arrival-notice.md)
- [who-contracts-with-whom.md](../parties-and-roles/who-contracts-with-whom.md)
- [shipping-document-catalog.md](shipping-document-catalog.md)

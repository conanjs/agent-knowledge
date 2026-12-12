---
schema: knowledge-doc/v1
type: concept
topic: logistics/trade-terms
status: verified
applies-to: ["UCP 600 documentary credits"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [logistics, letter-of-credit, ucp-600, payment, documents]
---

# Letter of credit (L/C) flow

## Summary
**TL;DR:** A letter of credit is a bank's own promise to pay the seller, as long as the seller presents the exact documents the credit lists, in time. The bank checks documents, not goods, so a single spelling or date mismatch can stop payment.
**Use this when:** a contract says "payment by L/C", or a bank refuses documents ("discrepancy") and you need to know what happens next.
**Not this doc:** comparison with other payment methods → [payment-methods.md](payment-methods.md); documents themselves (bill of lading, invoice) → category 3 in [taxonomy.md](../taxonomy.md).

## Problem
A seller in one country will not ship on a stranger's promise, and the buyer will not pay before seeing goods. Without a bank in the middle one side must trust the other fully. People also assume the bank checks the goods; under the ICC's Uniform Customs and Practice for Documentary Credits (UCP 600), it does not, which causes surprise refusals.

## Mental model
**Analogy:** a deposit held by a notary. The buyer gives the notary (bank) a checklist. The seller gets paid only when a folder with exactly the listed papers is handed over before the deadline; the notary never opens the crates.
**Artifact:** the parties and the money and paper flow.
```
Applicant (buyer) ──1 request──► Issuing bank ──2 L/C──► Advising/nominated bank ──3──► Beneficiary (seller)
                                                                              ◄─4 ships, collects documents
Beneficiary ──5 presents documents──► Nominated bank ──6 sends docs──► Issuing bank
Issuing bank ──7 checks & pays──► Nominated bank ──8 pays──► Beneficiary
Issuing bank ──9 releases docs, buyer reimburses──► Applicant (uses B/L to collect cargo)
```

## How it works
1. Sale contract says payment by L/C, with amount, latest shipment date and documents required.
2. The buyer (applicant) asks its bank (issuing bank) to open a credit in favour of the seller (beneficiary). The bank may require a credit facility or a cash margin from the applicant first ✅[^3].
3. The issuing bank sends the credit, usually through a bank in the seller's country (advising bank). A nominated bank is the bank with which the credit is available ✅[^1]. A confirming bank adds its own undertaking in addition to the issuing bank's ✅[^1], protecting the seller from the issuing bank's or the country's failure ✅[^2][^4].
4. The seller checks the credit terms against the contract before shipping and asks for amendments if needed.
5. The seller ships and assembles documents: commercial invoice, packing list, bill of lading, insurance certificate if required, certificate of origin and others the credit names.
6. The seller presents the documents to the nominated or issuing bank on or before the expiry date ✅[^1]. If the presentation includes an original transport document, UCP 600 also requires it within 21 calendar days after shipment, and never after expiry ✅[^1].
7. The bank examines the documents on their face. Under UCP 600 each bank has a maximum of five banking days after the day of presentation to decide whether the presentation complies ✅[^1][^5]; banks must still act reasonably, so five days can be too long for a small set of documents ✅[^5].
8. If the documents comply, the issuing bank must honour: pay at sight, or accept and pay at a later date. If they do not comply, the bank may refuse and, by the fifth banking day, must send one notice stating each discrepancy; the issuing bank may ask the applicant for a waiver, which does not extend the five-day period ✅[^1].
9. The issuing bank releases the documents to the buyer against reimbursement, and the buyer uses the original bill of lading to collect the cargo.

## Worked example
Illustrative. A Vietnamese seller sells coffee for USD 48,000 on an L/C at sight. Terms: latest shipment 2026-06-15, documents presented within 21 days after shipment, credit expiry 2026-07-15.
- 2026-06-12: goods loaded; bill of lading dated 2026-06-12.
- 2026-06-22 (Monday): seller presents documents to the nominated bank (10 days after shipment, within 21).
- The invoice describes the goods as "Arabica coffee" but the credit calls for "Robusta coffee". The bank flags a discrepancy, the buyer waives it on 2026-06-24, the bank pays USD 48,000 on 2026-06-26, minus fees. Both dates fall inside the five banking days after 2026-06-22 (the last is 2026-06-29).
Had presentation come on 2026-07-10, 28 days after shipment, the documents would be late and refused despite being before expiry.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Discrepancy in documents | Bank may refuse; payment depends on the buyer waiving | The issuing bank's undertaking is to honour a complying presentation ✅[^1] |
| Credit expires before documents arrive | No payment under the credit | Presentation must be made on or before the expiry date ✅[^1] |
| Goods differ from description but documents comply | Bank still pays | Banks deal with documents, not the goods, services or performance they relate to ✅[^1] |
| Vessel late, bill of lading dated after the latest shipment date | Documents do not comply | The date of issuance of the bill is deemed the shipment date unless an on-board notation shows another date ✅[^1] |
| Seller wants safety against the issuing bank | Ask for a confirmed credit | The confirming bank adds its own undertaking ✅[^1], and the confirmation fee is extra ✅[^2] |
| Direct presentation to the issuing bank | Allowed under UCP 600 even when a nominated bank exists | The issuing bank must honour a complying presentation made to it or to a nominated bank ✅[^1] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Use an L/C | Strong payment security for the seller, goods control for the buyer | Bank fees, time, strict document work |
| Add confirmation | Covers issuing bank and country risk | Extra fee; fewer banks accept the risk |

## Takeaways
- Compare the credit with the sale contract on day one and amend before shipping, not after. [rule-candidate]
- Diary three dates: latest shipment, presentation period and expiry. [rule-candidate]

## Verification status
- Verified: 16 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [UCP 600 rules](https://library.iccwbo.org/content/tfb/RULES/tfb-ucp600-rules.htm) — International Chamber of Commerce (ICC), 2007 (read 2026-12-10; articles 2, 5, 6, 7, 14, 15, 16, 20). Backs: How it works, Edge cases. [^1]
- [To confirm or not to confirm](https://grow.exim.gov/blog/to-confirm-or-not-to-confirm) — Export-Import Bank of the United States, living (read 2026-12-10). Backs: confirmation moves non-payment risk to a second bank, at an extra fee. [^2]
- [Letter of credit](https://www.riyadbank.com/business-banking/trade-finance/letter-of-credit) — Riyad Bank, living (read 2026-12-10). Backs: issuing against a credit facility or a cash margin; one bank's practice. [^3]
- [Documentary credits: article in Documentary Credit World](https://library.iccwbo.org/content/tfb/dcw/DCW_2023vol27n07/DCW_2023vol27n07-articles-03.htm) — ICC Digital Library, 2023 (read 2026-12-10). Backs: confirmation mitigates country risk and issuing-bank risk. [^4]
- [Documentary credits: rules, guidelines, terminology](https://academy.iccwbo.org/trade-finance/article/documentary-credits-rules-guidelines-terminology/) — ICC Academy, living (read 2026-12-10). Backs: five banking days, reasonableness. [^5]

## Related
- [payment-methods.md](payment-methods.md)
- [sale-transport-insurance-contracts.md](sale-transport-insurance-contracts.md)
- [glossary.md](../glossary.md)

---
schema: knowledge-doc/v1
type: concept
topic: logistics/customs-compliance
status: draft
applies-to: ["WTO Customs Valuation Agreement members; rates in the example are illustrative"]
last-updated: 2026-12-10
tags: [logistics, customs, valuation, duty, vat]
---

# Customs valuation and duty calculation

## Summary
**TL;DR:** Customs duty is a percentage of the customs value, and the World Trade Organization (WTO) Valuation Agreement says how to find that value: start from the price actually paid (the transaction value) and add certain costs. Value-added tax (VAT) is then charged on value plus duty.
**Use this when:** estimating the taxes on an import, or checking why the customs value differs from the invoice total.
**Not this doc:** choosing the tariff code → [hs-classification.md](hs-classification.md).

## Problem
The invoice price is not automatically the taxable base. Freight, insurance, royalties and goods supplied free by the buyer may have to be added, and a suspiciously low price may be rejected. Importers who only multiply the invoice by the duty rate under-declare and later face back duty.

## Mental model
**Analogy:** a restaurant bill for tax. The tax base is not just the menu price of the dish; mandatory service and delivery charges that belong to the meal are included too.
**Artifact:**
```
customs value = price paid or payable
              + commissions (not buying commissions), packing, assists, royalties tied to the sale
              + transport and insurance to the port of importation (where the country adds them)
duty = customs value x duty rate
VAT  = (customs value + duty) x VAT rate
```

## How it works
1. The Agreement implements Article VII of the General Agreement on Tariffs and Trade (GATT) and aims at a fair, uniform, neutral system that rules out arbitrary or fictitious values ✅[^1].
2. Six methods apply in order, moving to the next only if the previous cannot be used ✅[^2]: (1) transaction value (Article 1); (2) transaction value of identical goods (Article 2); (3) of similar goods (Article 3); (4) deductive value, from the resale price in the importing country less listed deductions (Article 5); (5) computed value, from production cost plus profit and general expenses (Article 6); (6) fall-back using reasonable means consistent with the Agreement (Article 7). One exception: at the importer's request the order of the deductive and computed methods can be reversed (Article 4) ✅[^2].
3. Method 1 is the primary basis: the price actually paid or payable, adjusted under Article 8 ✅[^2]. Additions (Article 8) are: commissions and brokerage except buying commissions, packing, assists, royalties and licence fees that the buyer must pay as a condition of sale, and resale proceeds that accrue to the seller ✅[^2].
4. Whether international freight and insurance are added is each member's choice: under Article 8.2 each member provides in its own law for including or excluding, wholly or partly, transport to the port or place of importation, related handling and insurance ✅[^2]. Vietnam, as an example, adds transport and insurance up to the first border gate of importation in its Circular 39/2015 (Article 13.2; insurance only if the importer bought it) ✅[^3]; that circular was later amended (Circular 60/2019, not read), so check the text in force.
5. Duty is rate times value. Where currency must be converted, the rate is the importing country's officially published rate, and each member decides whether the rate at the time of exportation or of importation applies (Article 9) ✅[^2]. VAT on imports is charged on value plus duty in Vietnam's system ⚠️ unverified (national VAT law not read).

## Worked example
Illustrative figures; the 10 percent rates are not a real tariff. A buyer pays the seller USD 10,000 for goods on FOB terms (free on board, price at the loading port).
- Freight USD 800 and insurance USD 200 are added: CIF base (cost, insurance and freight) USD 11,000.
- A royalty of USD 500 is paid to the brand owner as a condition of the sale: add it, giving USD 11,500.
- Exchange rate VND 25,000 per USD (illustrative; the rule for which published rate and date applies is set by each member, Article 9): customs value = 11,500 x 25,000 = VND 287,500,000.
- Import duty 10 percent = VND 28,750,000.
- VAT base = 287,500,000 + 28,750,000 = 316,250,000; VAT 10 percent = VND 31,625,000.
- Total taxes = 28,750,000 + 31,625,000 = VND 60,375,000, which is 21 percent of the customs value.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Buyer and seller are related | Price accepted only if the relationship did not influence it | The relationship must not have influenced the price, or the price must be close to test values (Article 1.2); relatedness is defined in Article 15 ✅[^2] |
| Goods supplied free (moulds, designs) | Their cost is added | They are assists (Article 8) ✅[^2] |
| Declared price looks too low | Customs may ask for proof, then use the next method | Doubts about declared value are handled by a WTO decision ✅[^1]; customs keeps the right to verify that declarations are truthful and accurate (Article 17) ✅[^2] |
| Buying commission | Not added | Article 8 excludes buying commissions ✅[^2] |
| Excise or special consumption tax | Added to the VAT base in many countries | National rule ⚠️ unverified (Vietnam VAT law not read) |
| Vietnam VAT rate differs from the 10 percent used here | VAT rates are 0, 5 and 10 percent depending on the goods or services; a 2 percent cut (to 8 percent) applies to certain goods from 1 July 2025 to 31 December 2026, and Vietnamese law may have changed since the page read | Vietnam VAT rules ✅[^4] |

## Takeaways
- Start from the invoice, then add what the Agreement or the national law lists; keep proof for each addition. [rule-candidate]
- Compute VAT on value plus duty, not on the invoice alone, wherever the national rule says so. [rule-candidate]

## Verification status
- Verified: 14 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-10

## References
- [Customs valuation](https://www.wto.org/english/tratop_e/cusval_e/cusval_e.htm) — World Trade Organization, living (read 2026-12-10). Backs: How it works 1 (fair, uniform and neutral system), Edge cases (decision on doubtful declared value). [^1]
- [Agreement on Implementation of Article VII of the GATT 1994 (text)](https://www.wto.org/english/docs_e/legal_e/20-val_01_e.htm) — World Trade Organization, 1994 text (read 2026-12-10; first 100,000 of 100,816 characters). Backs: How it works 2-5 (Articles 1 to 9), Edge cases (Articles 1.2, 8, 15, 17). [^2]
- [Circular 39/2015/TT-BTC on customs value of imported and exported goods (English translation)](https://english.luatvietnam.vn/circular-no-39-2015-tt-btc-dated-march-25-2015-of-the-ministry-of-finance-prescribing-customs-value-of-exported-and-imported-goods-93493-doc1.html) — Ministry of Finance of Vietnam, 2015, via a legal-database translation (read 2026-12-10; first 100,000 of 136,342 characters; later amended by Circular 60/2019, not read). Backs: How it works 4 (Vietnam adds freight and insurance to the first border gate, Article 13.2). [^3]
- [Vietnam: other taxes](https://taxsummaries.pwc.com/vietnam/corporate/other-taxes) — PwC Worldwide Tax Summaries, living (read 2026-12-10). Backs: Edge cases (VAT rates 0, 5, 10 percent; 2 percent reduction from 1 July 2025 to 31 December 2026). [^4]

## Related
- [hs-classification.md](hs-classification.md)
- [origin-and-fta-preference.md](origin-and-fta-preference.md)
- [../glossary.md](../glossary.md)

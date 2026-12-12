---
schema: knowledge-doc/v1
type: concept
topic: logistics/customs-compliance
status: draft
applies-to: ["any; form names differ by agreement"]
last-updated: 2026-12-10
tags: [logistics, customs, origin, fta, certificate-of-origin]
---

# Origin and preferential duty under free trade agreements

## Summary
**TL;DR:** "Origin" means where goods count as made. If an importing country has a free trade agreement (FTA) with the origin country, qualifying goods pay a lower or zero duty, but only if the importer shows proof of origin and the goods meet the agreement's origin rule.
**Use this when:** an importer asks why a certificate of origin (C/O) is needed, or compares the standard rate with an FTA rate.
**Not this doc:** how the value is found → [customs-valuation.md](customs-valuation.md).

## Problem
Shipping from a country does not make goods originate there: a product assembled in one country from parts made elsewhere may not qualify. Importers who assume the shipping country decides origin lose the discount or, worse, claim it wrongly.

## Mental model
**Analogy:** a "made in" passport check for a loyalty discount. The shop (customs) gives the member price only to people who show a valid membership card (the C/O) and who actually meet the membership rules (the origin criterion).
**Artifact:** `Standard (most-favoured-nation, MFN) rate 10%  vs  FTA rate 0%  -> proof of origin turns the first into the second`

## How it works
1. Two kinds of origin: non-preferential (used where no preference is involved: most-favoured-nation treatment, anti-dumping, quotas, "made in" marking, trade statistics) and preferential (used to decide whether goods get a trade preference such as the FTA rate) ✅[^1][^2].
2. The agreement sets a criterion per product, by product-specific rules listed by tariff code ✅[^3]. The criteria in the ASEAN Trade in Goods Agreement (ATIGA) show the usual types: (a) wholly obtained (plants grown, animals born and raised, goods mined or fished in the country); (b) change in tariff classification (CTC), meaning all non-originating inputs change HS heading in the final product; (c) regional value content (RVC), a minimum share of regional value (40 percent in ATIGA); (d) a specific manufacturing or processing operation ✅[^3]. The WTO Agreement on Rules of Origin lists the same three techniques (tariff change, ad valorem percentage, processing operation) as the ways a rule may be written ✅[^2].
3. The exporter applies for a proof. Two styles exist: a certificate issued by an authority, such as Form E under the ASEAN-China Free Trade Area (ACFTA) ✅[^4] and Form D under ATIGA ✅[^5], or the European Union (EU) movement certificate EUR.1 ✅[^7]; and a statement on origin made by a registered exporter (REX) under newer EU agreements such as the EU-Vietnam FTA ✅[^6]. Form names depend on the agreement.
4. The importer presents the proof with the customs declaration, and customs checks it. Under ACFTA, customs of the importing country may request a retroactive check, at random or when in reasonable doubt about the document or the origin information ✅[^4].
5. Direct consignment: under ATIGA, goods must be consigned directly between the exporting and importing member, but passing through another member or a non-member is allowed if the transit is justified by geography or transport needs, the goods do not enter trade or consumption there, and nothing beyond unloading, reloading or preserving them is done ✅[^3]. The EU-Vietnam FTA uses a non-alteration rule instead of a stricter direct-transport rule ✅[^6].

## Worked example
Illustrative. Goods with an FOB (free on board) value of USD 100 contain non-originating materials worth USD 55. The agreement's rule is RVC at least 40 percent.
RVC = (FOB price - value of non-originating materials) / FOB price x 100 = (100 - 55) / 100 = 45 percent, which meets 40 percent, so the goods qualify. This is the "indirect method" of the ATIGA formula ✅[^3].
On a CIF (cost, insurance and freight) customs value of USD 10,000 the MFN duty is 10 percent = USD 1,000; the FTA rate is 0 percent = USD 0. Saving USD 1,000, provided the C/O is issued and presented in the time limit the agreement sets: an ACFTA Form E stays valid and must be submitted within 1 year of issue ✅[^4], and an EU-Vietnam proof of origin is valid for 12 months from issue ✅[^6].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| C/O issued after shipping (retroactive) | Accepted within a limit and marked as retroactive: ACFTA Form E within 12 months of shipment ✅[^4]; EUR.1 under listed grounds (for example an error or omission) ✅[^7] | Depends on the agreement |
| Transhipment in a third country | Origin may be kept if the transit conditions are met (ATIGA) or the goods are not altered (EU-Vietnam) | Direct-consignment and non-alteration rules ✅[^3][^6] |
| Minor errors on the C/O | Customs may accept: under ACFTA unsubstantial discrepancies, such as a tariff classification difference, do not by themselves invalidate a Form E when the origin is not in doubt | ACFTA operational procedures, Rule 17 ✅[^4] |
| Several FTAs could apply | Importer picks the lowest valid rate | Each needs its own proof ⚠️ unverified |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Claim FTA rate | Lower duty | Paperwork, audit risk, possible back duty if the claim fails |
| Pay MFN rate | Simple | Higher duty |

## Takeaways
- Check the origin rule for the specific HS code before promising an FTA rate. [rule-candidate]
- Keep production records: the proof can be audited after clearance. [rule-candidate]

## Verification status
- Verified: 18 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-10

## References
- [Rules of origin](https://www.wto.org/english/tratop_e/roi_e/roi_e.htm) — World Trade Organization, living (read 2026-12-10). Backs: How it works 1 (preferential versus non-preferential origin). [^1]
- [Agreement on Rules of Origin](https://www.wto.org/english/docs_e/legal_e/22-roo_e.htm) — World Trade Organization, 1994 text (read 2026-12-10). Backs: How it works 1-2 (non-preferential uses in Article 1.2; tariff change, ad valorem percentage, processing operation; preferential rules in Annex II). [^2]
- [ASEAN Trade in Goods Agreement (ATIGA), 2009 text](https://asean.org/wp-content/uploads/2020/12/ASEAN-Trade-in-Goods-Agreement-Cha-am-Thailand-26-February-2009.pdf) — ASEAN Secretariat, 2009 (read 2026-12-10; later protocols may have amended the rules of origin chapter, so check the current text before relying on a number). Backs: How it works 2 and 5 (Articles 26 to 29 and 32), Worked example (RVC formula, Article 29), Edge cases (transhipment). [^3]
- [ACFTA operational certification procedures (Attachment A)](https://asean.org/wp-content/uploads/2012/05/02a-ANNEX-1-Attachment-A-Revised-OCP_Final.pdf) — ASEAN Secretariat, ACFTA Upgrading Protocol (read 2026-12-10). Backs: How it works 3-4 (Form E, retroactive check), Worked example (validity 1 year), Edge cases (retroactive issue within 12 months, Rule 17 on discrepancies). [^4]
- [ATIGA Annex 7, CO Form D](https://asean.org/wp-content/uploads/2021/09/ATIGA-07-Annex-7-Amended-CO-Form-D-and-Overleaf-Notes-Endorsed-AFTAC35.pdf) — ASEAN Secretariat, 2021 upload (read 2026-12-10; the form page only). Backs: How it works 3 (Form D is issued under the ASEAN Trade in Goods Agreement). [^5]
- [EVFTA guidance on the rules of origin, v8](https://taxation-customs.ec.europa.eu/document/download/63101d2c-986c-41da-98fb-e901403c2659_en?filename=EVFTA+guidance.pdf) — European Commission, Taxation and Customs Union, February 2026 (read 2026-12-10). Backs: How it works 3 and 5 (registered-exporter statement on origin, non-alteration rule), Worked example (12-month validity, Article 21 of the origin protocol). [^6]
- [Guidance on the revised pan-Euro-Mediterranean (PEM) rules of origin](https://taxation-customs.ec.europa.eu/document/download/720d8a85-52a8-4d7c-8b0b-751d92153a1d_en?filename=Guidance-Revised-PEM-rules-of-origin.pdf) — European Commission, Taxation and Customs Union, undated (read 2026-12-10). Backs: How it works 3 (EUR.1 movement certificate), Edge cases (retrospective issue). [^7]

## Related
- [hs-classification.md](hs-classification.md)
- [customs-valuation.md](customs-valuation.md)
- [clearance-channels-and-restrictions.md](clearance-channels-and-restrictions.md)

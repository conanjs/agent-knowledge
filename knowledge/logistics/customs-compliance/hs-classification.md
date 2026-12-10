---
schema: knowledge-doc/v1
type: concept
topic: logistics/customs-compliance
status: draft
applies-to: ["Harmonized System (HS) 2022 edition and later; national extensions vary"]
last-updated: 2026-12-10
tags: [logistics, customs, hs-code, classification, tariff]
---

# HS code structure and classification

## Summary
**TL;DR:** The Harmonized System (HS) gives every traded good a code. The first 6 digits are the same in all member countries; each country adds its own digits for its tariff. A code is chosen by applying the General Interpretive Rules (GIRs) in order (Rules 1 to 4; Rule 5 covers packing and Rule 6 subheadings), not by guessing from the product name.
**Use this when:** filling a customs declaration, checking a duty rate, or arguing about which tariff line a product belongs to.
**Not this doc:** how the code feeds the duty amount → [customs-valuation.md](customs-valuation.md); preferential rates by origin → [origin-and-fta-preference.md](origin-and-fta-preference.md).

## Problem
Customs needs one shared language for millions of products. Without it, the same T-shirt could be "clothing" in one country and "textile article" in another, so duty rates, statistics and import bans could not be compared or applied consistently. Importers also pay the wrong duty when they pick a code from a similar-looking product.

## Mental model
**Analogy:** a library classification. A book gets a shelf number from its subject, not from its title; the first digits point to the section (shared by every library), and a local suffix points to the exact shelf in one library.
**Artifact:**
```
6109.10.00.10        (illustrative national line)
││ ││ ││ ││
││ ││ ││ └┴─ national extension (digits 9-10, set by each country)
││ ││ └┴──── national tariff line (digits 7-8)
││ └┴─────── subheading (digits 5-6): 6109.10 = of cotton   } shared worldwide
└┴────────── heading (digits 1-4): 6109 = T-shirts, knitted } (chapter 61 = knitted clothing)
```

## How it works
1. **Structure.** The HS is a six-digit nomenclature: chapters (2 digits), headings (4 digits) and subheadings (6 digits) ✅[^1]. More than 200 countries and economies use it ✅[^1]. The World Customs Organization (WCO) revises it about every 5 to 6 years ✅[^1].
2. **National extension.** Countries may add digits for their own duty lines and statistics. The European Union (EU) adds two digits to the six HS digits to make its 8-digit Combined Nomenclature, the level used in customs declarations ✅[^3]. Other countries use up to 10 digits, and the extra digits differ by country ⚠️ unverified (only the EU case was read).
3. **Rule order.** The rules are applied in order: Rule 1 first, and Rule 2 only if Rule 1 does not settle it, and so on ✅[^2]. The six General Interpretive Rules, in own words, as the Canadian customs tariff states them ✅[^2]:
   - GIR 1: the wording of the headings and the section/chapter notes decides first; section and chapter titles are only for reference.
   - GIR 2: (a) an incomplete or unfinished item is classified as the complete item if it has the essential character of the complete one, and an unassembled item is classified as the assembled one; (b) a heading naming a material also covers mixtures of it with other materials, and goods made of more than one material go on to Rule 3.
   - GIR 3: if two headings still fit, (a) the most specific description wins, but headings that each describe only part of a mixed product or retail set count as equally specific; (b) otherwise take the component that gives the essential character; (c) otherwise the heading that comes last in numerical order.
   - GIR 4: goods that fit nowhere go to the heading of the most similar goods.
   - GIR 5: (a) a case specially shaped for an item, of long-term use and sold with it, follows the item; (b) packing normally used for the goods follows them, unless it is clearly reusable.
   - GIR 6: the same rules apply again for subheadings; only subheadings at the same level are compared.
4. **Evidence.** The importer supports the code with the invoice and a technical description or catalogue ⚠️ unverified. For doubtful cases an advance ruling from the customs authority is available: under the WTO Trade Facilitation Agreement (Article 3) a ruling must cover tariff classification and origin, and an exporter, importer or other person with a justifiable cause may request it ✅[^4].

## Worked example
Illustrative case. A shipment of men's knitted cotton T-shirts.
- GIR 1: the Section on textiles, then chapter 61 (apparel, knitted or crocheted); heading 6109 covers T-shirts, singlets and similar vests, knitted or crocheted ✅[^5].
- GIR 6: inside 6109, subheading 6109.10 is "of cotton" ✅[^5].
- Result: HS 6109.10 (6 digits, shared). The country then adds its own digits, e.g. 6109.10.00 at 8 digits in the Canadian tariff, and the duty rate is read from that national line ✅[^5].
A polyester version would go to 6109.90 ("of other textile materials") ✅[^5], so the fibre, not the garment name, changes the code.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Set of goods put up for retail (gift set) | Classified by the component giving the set its essential character | GIR 3(b) ✅[^2] |
| Machine shipped unassembled in several boxes | Classified as the complete machine if presented together | GIR 2(a) ✅[^2] |
| Same product, two countries, different 8-digit code | Normal; only the first 6 digits are shared | National extensions differ (EU 8 digits; Canada shown with 8 digits in the example) ✅[^3][^5] |
| Code changes after an HS revision | Goods are re-mapped; old and new codes are both seen in one year | Revisions every 5 to 6 years ✅[^1] |
| Customs disagrees with the declared code | Reclassification, extra duty, possible penalty | Importers must classify imported goods correctly ✅[^2] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Ask for an advance ruling | Certainty before shipping | Time; the ruling covers only the described product |
| Self-classify | Fast, free | Risk of reclassification and back duty |

## Takeaways
- Classify by the rules and the notes, not by the product's trade name; keep the technical description with the file. [rule-candidate]
- Share only 6 digits across borders; confirm the national line in the destination's tariff. [rule-candidate]

## Verification status
- Verified: 16 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-10

## References
- [What is the Harmonized System](https://www.wcoomd.org/en/topics/nomenclature/overview/what-is-the-harmonized-system.aspx) — World Customs Organization, living (read 2026-12-10). Backs: How it works 1 (six-digit code, more than 200 countries and economies, revision every 5 to 6 years), Edge cases (revisions). [^1]
- [General rules for the interpretation of the Harmonized System (Customs Tariff 2026)](https://www.cbsa-asfc.gc.ca/trade-commerce/tariff-tarif/2026/html/rules-regles-eng.html) — Canada Border Services Agency, 2026 (read 2026-12-10). Backs: How it works 3 (all six rules), Edge cases (GIR 2(a), GIR 3(b)). The WCO's own GIR PDF could not be read as text on 2026-12-10, so a national customs authority's copy of the same rules is cited. [^2]
- [Guide to tariff classification: the general rules](https://www.cbsa-asfc.gc.ca/trade-commerce/tariff-tarif/guide/general-rules-regles-generales-eng.html) — Canada Border Services Agency, living (read 2026-12-10). Backs: rules applied in order, importer must classify correctly. [^2]
- [Combined Nomenclature](https://taxation-customs.ec.europa.eu/customs/calculation-customs-duties/customs-tariff/combined-nomenclature_en) — European Commission, Taxation and Customs Union, living (read 2026-12-10). Backs: How it works 2 (EU adds two digits to the HS six), chapter 2, heading 4, subheading 6 digits. [^3]
- [Trade Facilitation Agreement, Article 3](https://www.wto.org/english/docs_e/legal_e/tfa-nov14_e.htm) — World Trade Organization, 2014 (read 2026-12-10). Backs: How it works 4 (advance rulings on classification and origin). [^4]
- [Customs Tariff 2026, Chapter 61](https://www.cbsa-asfc.gc.ca/trade-commerce/tariff-tarif/2026/html/00/ch61-eng.html) — Canada Border Services Agency, 2026 (read 2026-12-10). Backs: Worked example (headings 6109, 6109.10 and 6109.90). [^5]

## Related
- [customs-valuation.md](customs-valuation.md)
- [origin-and-fta-preference.md](origin-and-fta-preference.md)
- [../glossary.md](../glossary.md)

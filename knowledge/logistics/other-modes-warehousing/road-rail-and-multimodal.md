---
schema: knowledge-doc/v1
type: concept
topic: logistics/other-modes-warehousing
status: draft
applies-to: ["international road and rail carriage; Europe and Asia conventions differ"]
last-updated: 2026-12-10
tags: [logistics, road, rail, cmr, cim, multimodal, intermodal]
---

# Road and rail carriage; multimodal versus intermodal

## Summary
**TL;DR:** International road and rail carriage each have a convention that fixes the contract and the carrier's liability (CMR, from the French name of the Convention on the Contract for the International Carriage of Goods by Road, for road; CIM for rail). "Multimodal" means one contract covering several modes; "intermodal" means one load unit moved across modes, whatever the contracts.
**Use this when:** a shipment crosses a land border, or someone uses "multimodal" and "intermodal" as if they were the same word.
**Not this doc:** sea documents → [../taxonomy.md](../taxonomy.md).

## Problem
Land legs are governed by different rules than sea legs, and a through shipment can have one, two or six contracts. Not knowing which one applies leaves the cargo owner unsure who is liable when goods are damaged on a leg.

## Mental model
**Analogy:** a relay race. Intermodal is a baton (the container) handed from runner to runner, each with a separate agreement. Multimodal is one team captain who signed for the whole race and answers for any dropped baton.
**Artifact:**
```
Intermodal: factory -[truck, contract A]-> port -[ship, contract B]-> port -[train, contract C]-> buyer
Multimodal: factory ----------------- one contract, one operator (MTO) ---------------> buyer
```

## How it works
1. **Road.** The CMR Convention (adopted in Geneva on 19 May 1956) governs the contract for international carriage of goods by road ✅[^1]. The consignment note confirms the contract; if the note is missing, wrong or lost, the contract still exists and CMR still applies ✅[^2]. Carrier liability for lost goods is limited to 8.33 units of account (Special Drawing Rights of the International Monetary Fund) per kilogram of gross weight short, unless a higher value was declared ✅[^3].
2. **Rail.** The CIM rules (Uniform Rules concerning the Contract of International Carriage of Goods by Rail) are Appendix B of the Convention concerning International Carriage by Rail (COTIF), administered by the Intergovernmental Organisation for International Carriage by Rail (OTIF) ✅[^4]. A separate agreement, the SMGS (Agreement on International Goods Transport by Rail, 1951), is made under the Organization for Cooperation between Railways (OSJD) ✅[^5][^6]. The common belief that CIM covers Europe and neighbouring regions, SMGS much of Asia and the former Soviet area, and that a combined CIM/SMGS consignment note exists is ⚠️ unverified (the regional split and the combined note were not read from a readable source).
3. **Multimodal contract.** One party, the multimodal transport operator (MTO), signs in its own name as principal, takes responsibility for the whole journey and issues a multimodal transport document that proves the contract and that it has taken the goods in charge ✅[^7]. These terms come from the UN Convention on International Multimodal Transport of Goods (Geneva, 1980); whether it is in force was not confirmed from a page read. The combined-transport bill of lading as an example of such a document is ⚠️ unverified.
4. **Intermodal.** The goods move in one and the same intermodal transport unit, such as a container, by successive modes without handling the goods themselves when changing modes ✅[^8]. The contracts may stay separate ⚠️ unverified.
5. **Choice of mode.** Road is flexible door to door, rail is cheap for bulk over long distances, sea for volume, air for urgency and value ⚠️ unverified.

## Worked example
Illustrative. A factory ships one 40-foot container to a buyer inland. The forwarder issues one multimodal document covering truck to port, ocean, and rail to the inland terminal. Cargo is damaged on the rail leg. Under a multimodal contract the buyer claims against the forwarder (the MTO), who then pursues the rail operator. Under three separate contracts the buyer would typically first have to find out on which leg the damage happened and claim against that carrier.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Damage location unknown | The multimodal regime may use a default limit | Concealed damage ⚠️ unverified |
| Road leg is only domestic | CMR does not apply; national law does | CMR applies when the place of taking over and the place of delivery are in two different countries ✅[^9] |
| Two rail systems at a border | Change of gauge or wagon, or a combined note | Different standards ⚠️ unverified |

## Takeaways
- Ask "which contract covers which leg?" before arranging a through shipment. [rule-candidate]
- Do not treat multimodal and intermodal as synonyms. [rule-candidate]

## Verification status
- Verified: 8 claims (✅) · Unverified: 6 claims (⚠️) · Last verified: 2026-12-10

## References
- [Convention on the Contract for the International Carriage of Goods by Road (CMR)](https://treaties.un.org/Pages/ViewDetails.aspx?src=TREATY&mtdsg_no=XI-B-11&chapter=11&clang=_en) — United Nations Treaty Collection, living (read 2026-12-10). Backs: How it works 1 (title, Geneva 19 May 1956, contract of international carriage by road). [^1]
- [CMR, Article 4](https://www.wetten-overheid.nl/wet/BWBV0005177/artikel/4) — Government of the Netherlands, legal database (read 2026-12-10). Backs: How it works 1 (consignment note; contract valid without it). [^2]
- [CMR, Article 23](https://www.wetten-overheid.nl/wet/BWBV0005177/artikel/23) — Government of the Netherlands, legal database (read 2026-12-10). Backs: How it works 1 (8.33 units of account per kg, SDR; the figure comes from the 1978 protocol). [^3]
- [CIM Uniform Rules](https://otif.org/en/?page_id=584) — Intergovernmental Organisation for International Carriage by Rail (OTIF), living (read 2026-12-10). Backs: How it works 2 (CIM is Appendix B to COTIF). [^4]
- [SMGS](https://www.era.europa.eu/era-railway-terminology-collection/smgs/term/international_relations) — European Union Agency for Railways, terminology collection (read 2026-12-10). Backs: How it works 2 (SMGS is an OSJD agreement on international goods transport by rail). [^5]
- [Convention on International Customs Transit Procedures for the Carriage of Goods by Rail under Cover of SMGS Consignment Notes](https://treaties.un.org/doc/Publication/MTDSG/Volume%20I/Chapter%20XI/XI-C-6.en.xml) — United Nations Treaty Collection, living (read 2026-12-10). Backs: How it works 2 (ties the SMGS Agreement to the 1951 agreement). [^6]
- [United Nations Convention on International Multimodal Transport of Goods](https://jus.uio.no/english/services/library/treaties/07/7-05/multimodal-transport-goods.html) — University of Oslo treaty library, text of the 1980 convention (read 2026-12-10). Backs: How it works 3 (MTO, contract, document). [^7]
- [Glossary for transport statistics, 5th edition](https://geostat.ge/media/44963/Glossary-for-Transport-Statistics---KS-GQ-19-004-EN-N.PDF) — Eurostat, UNECE and the International Transport Forum, 2019, copy on a national statistics office site (read 2026-12-10). Backs: How it works 4 (intermodal freight transport, G.I-01). [^8]
- [CMR, Article 1](https://www.wetten-overheid.nl/wet/BWBV0005177/artikel/1) — Government of the Netherlands, legal database (read 2026-12-10). Backs: Edge cases (international test: two different countries). [^9]
- [COTIF and CIM Uniform Rules](https://otif.org/en/) — OTIF, living (read 2026-12-10). Background on COTIF and the previous conventions.

## Related
- [air-freight-chargeable-weight.md](air-freight-chargeable-weight.md)
- [warehousing-types.md](warehousing-types.md)

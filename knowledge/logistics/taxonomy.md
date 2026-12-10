---
schema: knowledge-doc/v1
type: reference
topic: logistics
status: draft
applies-to: ["any"]
last-updated: 2026-12-10
tags: [logistics, import, export, taxonomy, glossary]
---

# Logistics knowledge base: categories and sections

## Summary
**TL;DR:** The logistics knowledge base has ten categories. Each one lists the sections to write, the doc type to use, and the kind of source to cite, so research and writing stay structured and nothing is covered twice.
**Use this when:** adding a logistics doc and choosing where it goes, or checking what is still missing.
**Not this doc:** the term definitions themselves → [glossary.md](glossary.md).

## Scope
Ten categories, ordered from the sales contract to the data standards that carry it. "Doc type" is a `knowledge-doc/v1` type (concept, how-to, reference, case-study). Status of every row: a link to the subfolder index once its first draft exists.

## Catalog

| # | Category | Sections to write | Doc type | Primary sources (rank 1 first) | Status |
|---|---|---|---|---|---|
| 1 | Trade terms and contracts | Incoterms 2020 (11 rules, risk and cost split); sale contract vs transport contract; payment methods (T/T, L/C, D/P, D/A); letter of credit flow | concept, reference | ICC Incoterms rules and Q&A; UCP 600 | draft: [trade-terms/](trade-terms/index.md) |
| 2 | Parties and roles | Shipper, consignee, notify party, carrier (VOCC), NVOCC, freight forwarder, customs broker, terminal, depot, trucker, CFS operator; who contracts with whom | reference | Carrier terms; WCO and FIATA glossaries | draft: [parties-and-roles/](parties-and-roles/index.md) |
| 3 | Shipping documents | Bill of lading (master vs house, original vs telex release, sea waybill), delivery order, commercial invoice, packing list, certificate of origin, manifest, arrival notice, customs declaration | reference, concept | Carrier B/L terms; Hague-Visby rules; UN/CEFACT | draft: [shipping-documents/](shipping-documents/index.md) |
| 4 | Container and ocean operations | FCL vs LCL; container types and ISO 6346 codes; booking, cut-offs, VGM; free time, demurrage, detention, **container deposit**; empty return; merchant vs carrier haulage | concept, reference | ISO 6346; SOLAS VGM rule; carrier tariffs; UNCTAD | draft: [container-operations/](container-operations/index.md) |
| 5 | Import process | Pre-arrival, arrival notice, customs clearance, duty payment, D/O release, terminal pickup, delivery, empty return; step table with owner, document and risk | concept, how-to | WCO Kyoto Convention; national customs law | draft: [import-process/](import-process/index.md) |
| 6 | Export process | Booking, stuffing, VGM, export declaration, gate-in, B/L issue, vessel departure, payment collection | concept, how-to | Same as 5, plus carrier cut-off rules | draft: [export-process/](export-process/index.md) |
| 7 | Customs and compliance | HS code classification, customs value, duty and tax, origin and preferential tariffs (FTA), licences, inspection channels, sanctions and dangerous goods | concept, reference | WCO HS Convention and Valuation Agreement (WTO); national customs authority | draft: [customs-compliance/](customs-compliance/index.md) |
| 8 | Charges and finance | Ocean freight, surcharges (THC, BAF, peak season), local charges, deposits, invoicing, who pays under each Incoterm | reference | Carrier tariffs; Incoterms | draft: [charges-finance/](charges-finance/index.md) |
| 9 | Other modes and warehousing | Air freight (AWB, chargeable weight), road, rail, multimodal; CFS, bonded warehouse, cross-dock | concept, reference | IATA; CMR and similar conventions | draft: [other-modes-warehousing/](other-modes-warehousing/index.md) |
| 10 | Systems and data standards | EDI messages (EDIFACT, XML), UN/LOCODE, container tracking events, terminal operating systems, port community systems, e-B/L | reference | UN/CEFACT; DCSA standards; ISO | draft: [systems-data-standards/](systems-data-standards/index.md) |

## Lookup notes
- Put a term in the glossary first, then give it its own doc only when it needs a mechanism, a worked example or edge cases (rule KB-8: one canonical copy).
- A country-specific rule (for example, who must hold a deposit) is a case or an edge row inside the concept doc, not a separate category, until three or more such rules exist.
- Carrier practice varies; mark any claim that rests on a carrier's page, not a convention or regulation, as carrier-specific.

- Source abbreviations used in the table: ICC = International Chamber of Commerce; UCP 600 = Uniform Customs and Practice for Documentary Credits; WCO = World Customs Organization; WTO = World Trade Organization; FIATA = International Federation of Freight Forwarders Associations; UNCTAD = United Nations Conference on Trade and Development; UN/CEFACT = United Nations Centre for Trade Facilitation and Electronic Business; DCSA = Digital Container Shipping Association; IATA = International Air Transport Association; CMR = the road-carriage convention (Convention on the Contract for the International Carriage of Goods by Road); ISO = International Organization for Standardization; SOLAS = International Convention for the Safety of Life at Sea; VGM = verified gross mass. Container terms such as THC, BAF, VOCC and NVOCC are spelled out in [glossary.md](glossary.md).

## Takeaways
- Write a new logistics doc under one of the ten categories; extend this table instead of inventing an eleventh. [rule-candidate]
- Cite a convention, law or carrier tariff for charge and liability claims; trade-blog summaries only back examples. [rule-candidate]

## Verification status
- Verified: 0 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Incoterms 2020 Q&A](https://library.iccwbo.org/clp/clp-incoterms-qa-2020.htm) — ICC, living. Backs: category 1.
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — UNCTAD, living. Backs: category 4.

## Related
- [glossary.md](glossary.md)
- [container-deposit.md](container-operations/container-deposit.md)

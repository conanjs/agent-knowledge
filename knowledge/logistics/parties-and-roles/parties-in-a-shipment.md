---
schema: knowledge-doc/v1
type: reference
topic: logistics/parties-and-roles
status: verified
applies-to: ["ocean freight, import and export, any country"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, parties, shipper, consignee, nvocc, forwarder, customs-broker]
---

# Parties in an ocean shipment

## Summary
**TL;DR:** An ocean shipment involves about 18 roles: the ones named on the bill of lading (shipper, consignee, notify party), the ones that carry (shipping line, NVOCC, trucker), the ones that handle the box (terminal, depot, CFS operator), and the ones that clear, finance or insure it (customs broker, bank, insurer). One company can play several roles.
**Use this when:** a document, quote or email names a role and you need to know who that is, what they sign, and who they answer to.
**Not this doc:** who has a contract with whom, in a chain → [who-contracts-with-whom.md](who-contracts-with-whom.md); the documents these parties issue → [shipping-document-catalog.md](../shipping-documents/shipping-document-catalog.md).

## Scope
Roles, not companies. A role is what a party does in one shipment; the same company may be a forwarder on one shipment and an NVOCC on another. Role names follow common industry usage; legal definitions differ by country (for example, who counts as a "carrier" under a national maritime law). Vietnamese terms are in parentheses. Definitions of carrier, shipper, consignee and holder follow Article 1 of the Rotterdam Convention text, which is used here as a precise vocabulary only: the convention is not in force (see [liability-regimes-for-sea-carriage.md](../shipping-documents/liability-regimes-for-sea-carriage.md)), so national law decides who has these rights in a given country.

## Catalog

### Trade and cargo parties
| Role | What it does | Typical document it appears on | Answers to |
|---|---|---|---|
| Shipper / consignor (người gửi hàng) | The person that enters into the contract of carriage with the carrier; a different person who accepts to be named "shipper" in the transport document is a "documentary shipper" ✅[^1]. Often the seller; under FCA (Free Carrier) the seller delivers to the carrier or other person nominated by the buyer ✅[^2], so the contracting shipper may be the buyer's forwarder | Bill of lading box "Shipper"; booking | The carrier it contracted with ✅[^1] |
| Consignee (người nhận hàng) | The party that the contract of carriage or the transport document entitles to take delivery ✅[^1]; often the buyer. On a negotiable "to order" bill the party entitled is the holder: whoever possesses the bill and is the identified consignee, the endorsee or the bearer ✅[^1] | Bill of lading box "Consignee"; delivery order | The carrier, for collecting charges |
| Notify party (bên được thông báo) | Receives the arrival notice, together with the consignee ✅[^3]. Entitlement to delivery attaches to the consignee or the holder, not to a notify party as such ✅[^1] | Bill of lading box "Notify party"; arrival notice | Nobody by that role alone |
| Seller / buyer (người bán / người mua) | The two sides of the sale contract; the Incoterms rules allocate costs, risks and tasks between them ✅[^2]. Not always the same as shipper and consignee | Sales contract; commercial invoice | Each other |
| Cargo owner (chủ hàng) | The party that owns the goods. US shipping law lists a cargo owner as one kind of "shipper" next to the party for whose account the transport is arranged and the party receiving delivery ✅[^4] | Purchase order | Its customers |

### Carriage parties
| Role | What it does | Typical document | Answers to |
|---|---|---|---|
| Vessel-operating common carrier, VOCC; shipping line, ocean carrier (hãng tàu) | The carrier is the person that enters into a contract of carriage with a shipper ✅[^1]; a VOCC is a carrier that operates the ship, in contrast with an NVOCC ✅[^5]. Issues the master bill of lading | Master bill of lading; arrival notice; delivery order | Its customer: shipper or NVOCC |
| Non-vessel-operating common carrier, NVOCC (hãng tàu không tàu) | A carrier that does not operate the ship, counts as a shipper in its dealings with the ocean carrier, and sells carriage, issuing bills of lading ✅[^5]; it issues its own house bill of lading for each cargo ✅[^6] | House bill of lading | Its customer, and the VOCC on the master leg |
| Freight forwarder (công ty giao nhận) | Arranges the movement for a shipper: books cargo space, prepares export documents, processes bills of lading, can arrange cargo insurance ✅[^5]. May issue its own house bill, signing as carrier or as agent for a carrier when it operates as an NVOCC ✅[^6] | Booking; house bill of lading when it acts as NVOCC | The shipper or consignee who instructed it |
| Shipping agent (đại lý hãng tàu) | The IMO Facilitation Convention defines a ship agent as the party representing the owner or charterer in port; it can arrange berth and port services, clear the ship with the authorities, and, if instructed, release or receive cargo ✅[^7] | Arrival notice; delivery order | The shipping line |
| Trucker / haulier (nhà vận tải đường bộ) | Moves the container between terminal, depot, CFS and the cargo's site. In merchant haulage the cargo owner hires the haulier; in carrier haulage the shipping line arranges the inland leg ✅[^8]. The trucker inspects the container and signs an equipment interchange receipt at pick-up ✅[^9] | Equipment interchange receipt | Whoever booked the truck ✅[^8] |

### Handling and infrastructure parties
| Role | What it does | Typical document | Answers to |
|---|---|---|---|
| Port authority (cảng vụ) | The public-sector side of a port: it ensures fair market access and a level playing field and sets contract terms for private investors ✅[^11]; the ship agent clears the ship with it ✅[^7] | Port clearance for the ship | The public sector ✅[^11] |
| Terminal operator (nhà khai thác cảng / bến) | Handles, loads and discharges containers, plans yard stacks to the carriers' stowage plans ✅[^12]; at one Vietnamese terminal the consignee pays the terminal invoice at the import desk and gets an equipment interchange receipt for the gate ✅[^13] | Equipment interchange receipt; terminal invoice | The shipping line, its main customer ✅[^12]; the consignee for terminal invoices ✅[^13] |
| Depot (bãi container / depot) | Holds the empty container reserved for the shipper and named in the booking confirmation ✅[^9]; receives the empty on return, and in some ports takes detention payments and issues a receipt ✅[^10] | Equipment interchange receipt; receipt for detention paid | The shipping line |
| Container freight station, CFS operator (kho CFS) | Consolidates less-than-container-load cargo at origin and deconsolidates it at destination so each consignee can collect its goods ✅[^14] | CFS receipt; cargo delivery note | The consolidator (NVOCC) |

### Control, finance and risk parties
| Role | What it does | Typical document | Answers to |
|---|---|---|---|
| Customs broker (đại lý hải quan) | What the Revised Kyoto Convention calls a "third party": someone who handles importation or exportation dealings with customs on another person's behalf ✅[^16]. Prepares clearance documents and can pay duties and taxes for the client; licensing differs by country, and most countries have some licensing mechanism ✅[^15] | Customs declaration | The importer or exporter |
| Customs authority (cơ quan hải quan) | In Vietnam it receives the declaration, sorts it into green, yellow or red channels and checks that duties and taxes are paid ✅[^17] | Declaration clearance | The government |
| Bank (ngân hàng) | In a letter of credit the issuing bank issues the credit at the applicant's request and an advising bank passes it on ✅[^18]; under the ICC's Uniform Customs and Practice for Documentary Credits (UCP 600), if more than one original bill of lading is issued, the bank requires the complete set ✅[^19] | Letter of credit | Its client |
| Insurer (công ty bảo hiểm) | Marine cargo insurance gives financial protection to parties with an interest in the goods during shipping ✅[^20]. It is separate from the carrier's liability, which the Hague-Visby Rules cap per package or per kilogram where they apply ✅[^21] | Insurance certificate | The insured party |

## Lookup notes
- **Roles vs companies:** a single forwarder can issue house bills as an NVOCC, act as agent for a carrier and handle the shipper's export documents ✅[^5][^6]. Ask which role it signs in before assuming who is liable.
- **Consignee vs notify party:** under the Rotterdam Convention definitions, only the consignee (or the holder of a negotiable original) is entitled to delivery ✅[^1]; the notify party gets the news ✅[^3].
- **Shipper is not always the seller:** under FCA the buyer nominates the carrier ✅[^2], and a documentary shipper can be named in the bill without being the contracting shipper ✅[^1]; check the Incoterms rule in [the glossary](../glossary.md).
- **VOCC versus agent:** the carrier is the person that contracts with the shipper ✅[^1]; the line's local agent represents the owner or charterer in port ✅[^7], so a claim for cargo damage goes to the carrier named on the bill.

## Takeaways
- Name the role, not the company, when you ask "who is responsible"; read the bill of lading boxes to see which role each party holds. [rule-candidate]
- An NVOCC is a carrier toward its own customer even though it owns no ship. [rule-candidate]

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Resolution 63/122 and the text of the Rotterdam Convention](https://treaties.un.org/doc/source/docs/A_RES_63_122-E.pdf) — United Nations General Assembly, 2009. Backs: Article 1 definitions of carrier, shipper, documentary shipper, holder, consignee. [^1]
- [Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce, living. Backs: what the rules allocate between seller and buyer; FCA. [^2]
- [Arrival notice](https://www.maersk.com/insights/digitalisation/2024/11/15/arrival-notice) — Maersk, 2024. Backs: arrival notice goes mainly to the consignee and first notify party. [^3]
- [46 U.S. Code 40102, definitions](https://www.law.cornell.edu/uscode/text/46/40102) — Legal Information Institute, Cornell Law School, text of the US Code, living. Backs: shipper includes the cargo owner. [^4]
- [46 CFR 515.2, definitions](https://www.law.cornell.edu/cfr/text/46/515.2) — Federal Maritime Commission, US Code of Federal Regulations, via Cornell Law School. Backs: NVOCC, ocean freight forwarder, forwarding services. [^5]
- [Right of response (DCI Vol 17 No 4)](https://library.iccwbo.org/content/tfb/dcinsight/DCI_Vol17n4_RightOfResponse.htm) — International Chamber of Commerce, Documentary Credits Insight. Backs: consolidators, master and house bills, forwarders issuing house bills. [^6]
- [Ship agents and brokers](https://www.fonasba.com/ship-agents-and-brokers/) — FONASBA (Federation of National Associations of Ship Brokers and Agents), living. Backs: IMO FAL definition of ship agent and agent duties. [^7]
- [Merchant and carrier haulage](https://www.maersk.com/logistics-explained/transportation-and-freight/2024/11/06/merchant-carrier-haulage) — Maersk, 2024. Backs: haulage roles. [^8]
- [Shipping to and from Vietnam: export](https://www.maersk.com/local-information/asia-pacific/vietnam/export) — Maersk, living. Backs: empty reserved at the depot named in the booking confirmation, EIR at pick-up. [^9]
- [Shipping to and from Vietnam: import](https://www.maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Backs: detention paid to the depot with a receipt. [^10]
- [The role of the public and private sectors in port reform and investments](https://blogs.worldbank.org/en/transport/public-and-private-sector-in-port-reform-and-investments) — World Bank, 2025. Backs: port authority as the public-sector side. [^11]
- [The bigger role of terminal operators in global value chains](https://unctad.org/news/bigger-role-terminal-operators-global-value-chains) — UNCTAD, 2024. Backs: terminal operator functions and customers. [^12]
- [Shipping procedure guide](https://pip.gemadept.com.vn/en/support/procedure-guide/) — Gemadept (Vietnamese terminal operator), living. Backs: import desk, terminal invoice, EIR at the gate. [^13]
- [CFS and CY logistics](https://www.maersk.com/logistics-explained/transportation-and-freight/2024/07/02/cfs-cy-logistics) — Maersk, 2024. Backs: CFS consolidation and deconsolidation. [^14]
- [Customs brokers: an overview of the outcomes of the WCO study report](https://mag.wcoomd.org/magazine/wco-news-81/customs-brokers-an-overview-of-the-outcomes-of-the-wco-study-report/) — World Customs Organization, WCO News 81. Backs: what brokers do, licensing differs by country. [^15]
- [Revised Kyoto Convention, Chapter 2](https://unstats.un.org/unsd/trade/ws%20bangkok06/workshop%20materials/kyoto%20convention.pdf) — World Customs Organization, text hosted by the UN Statistics Division. Backs: definition of third party. [^16]
- [Customs procedures under the centralized customs clearance model](https://kpmg.com/vn/en/insights/2026/05/customs-procedures-under-centralized-customs-clearance-model.html) — KPMG Vietnam, 2026. Backs: channels and payment check. [^17]
- [Documentary credits: rules, guidelines and terminology](https://academy.iccwbo.org/trade-finance/article/documentary-credits-rules-guidelines-terminology/) — International Chamber of Commerce Academy. Backs: issuing and advising bank. [^18]
- [Bills of lading and UCP 600](https://www.handybulk.com/bills-of-lading-and-ucp-600-transport-documents-banking-requirements-and-electronic-records/) — Handybulk, trade article on UCP 600 Article 20. Backs: full set of originals required by the bank. [^19]
- [Marine insurance: why the Institute Cargo Clauses matter](https://www.sedgwick.com/blog/marine-insurance-why-institute-cargo-clauses-matter/) — Sedgwick, 2022. Backs: purpose of marine cargo insurance. [^20]
- [International Convention for the Unification of Certain Rules of Law relating to Bills of Lading (Hague-Visby text)](https://www.jus.uio.no/english/services/library/treaties/07/7-04/hague-rules.xml) — University of Oslo Faculty of Law treaty library, living. Backs: per-package and per-kilogram cap, Article 4(5). [^21]

## Related
- [who-contracts-with-whom.md](who-contracts-with-whom.md)
- [shipping-document-catalog.md](../shipping-documents/shipping-document-catalog.md)
- [container-deposit.md](../container-operations/container-deposit.md)
- [glossary.md](../glossary.md)

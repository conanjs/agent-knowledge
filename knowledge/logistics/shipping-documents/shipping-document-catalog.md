---
schema: knowledge-doc/v1
type: reference
topic: logistics/shipping-documents
status: verified
applies-to: ["ocean freight, import and export, any country"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, documents, catalog, import, export]
---

# Shipping document catalog

## Summary
**TL;DR:** One table of the documents in an ocean import or export: who issues each, who uses it, when it appears, and what it is for.
**Use this when:** you receive a document name and need to know whose it is and what it unlocks, or you are checking whether a set is complete.
**Not this doc:** how a document works in detail → the linked doc per row; the sets needed for an import or an export → [import-export-document-sets.md](import-export-document-sets.md).

## Scope
Ocean freight documents for a typical sale. Customs forms and licences vary by country; country-specific items are flagged. Issuers and timing follow the checked sources in References; carrier-specific practice is taken from one large carrier and one Vietnamese terminal operator, so other carriers and terminals may differ.

## Catalog
| Document (Vietnamese) | Issued by | Used by | When | Purpose |
|---|---|---|---|---|
| Sales contract / purchase order (hợp đồng / đơn đặt hàng) | Seller and buyer | Both, bank, customs on request | Before shipment | Terms of the sale, price, Incoterms rule; the Incoterms rules allocate costs, risks and tasks between seller and buyer ✅[^1] |
| Proforma invoice (hóa đơn chiếu lệ) | Seller | Buyer, bank (letter of credit application) | Before the order | Preliminary quote of prices and terms before shipment ✅[^2] |
| Commercial invoice (hóa đơn thương mại) | Seller | Customs, bank, buyer | At shipment | Price and value; customs of the buyer's country use it to set duties and taxes ✅[^3]; see [trade-and-customs-documents.md](trade-and-customs-documents.md) |
| Packing list (phiếu đóng gói) | Seller | Customs, carrier, consignee | At packing | Itemized contents, package counts and weights; customs may compare it with the invoice ✅[^2] |
| Booking confirmation (xác nhận đặt chỗ) | Carrier | Shipper, trucker | Before stuffing | Reserves space on the vessel and sets out when and where equipment is supplied and picked up ✅[^4]; shows the empty depot and the container yard cut-off ✅[^7] |
| Verified gross mass, VGM declaration (khai báo VGM) | Shipper | Carrier, terminal | Before loading | Verified weight of the packed container, stated in the shipping document and signed by an authorized person ✅[^6]; without it the container must not be loaded ✅[^5]; cut-off times are on the carrier schedule ✅[^8]; see [booking-cutoffs-and-vgm.md](../container-operations/booking-cutoffs-and-vgm.md) |
| Container and seal record | Shipper | Carrier, terminal | At stuffing | The carrier's seal is applied after stuffing and must not be changed; any change is reflected in the documents ✅[^7] |
| Export customs declaration (tờ khai xuất khẩu) | Exporter or broker | Customs | Before the container yard cut-off | Declares goods for export; in Vietnam it and the port registration are completed before the cut-off ✅[^7] |
| Certificate of origin (C/O) | Exporter applies; an authority or body empowered to issue it certifies | Importing customs | Before or after shipment | Origin, preferential duty ✅[^9]; see [trade-and-customs-documents.md](trade-and-customs-documents.md) |
| Insurance certificate (giấy chứng nhận bảo hiểm) | Insurer | Buyer, bank | At shipment | Proof of cargo cover; under an open cover the insurer signs each certificate or provides pre-signed ones ✅[^10] |
| House bill of lading, HBL (vận đơn nhà) | Forwarder / NVOCC (non-vessel-operating common carrier) | Cargo owner, consignee | At loading | A transport document evidences receipt of the goods and evidences or contains the contract of carriage ✅[^11]; see [bill-of-lading.md](bill-of-lading.md) |
| Master bill of lading, MBL (vận đơn chủ) | Shipping line | Forwarder / NVOCC | At loading | Same functions between the line and its customer ✅[^11] |
| Sea waybill (vận đơn đường biển không chuyển nhượng) | Carrier or forwarder | Named consignee | At loading | Non-negotiable receipt, not a document of title ✅[^12] |
| Letter of credit, L/C (thư tín dụng) | Buyer's bank (issuing bank) | Seller, seller's bank | Before shipment | Credit issued at the applicant's request, paid against a complying presentation and independent of the sales contract ✅[^13] |
| Cargo manifest / cargo declaration (bản lược khai) | Ship master, agent or carrier | Port, customs | Before arrival | Summary of the quantity and nature of the goods on board ✅[^14]; in Vietnam the import manifest must reach customs before the carrier releases the delivery order ✅[^15] |
| Arrival notice (thông báo hàng đến) | Carrier or agent | Notify party, consignee | Days before arrival | Tells the party of arrival and charges ✅[^16]; delivered by about two days before the estimated arrival at one carrier ✅[^15] |
| Import customs declaration (tờ khai nhập khẩu) | Importer or broker | Customs | Before or after arrival; national law must allow lodging before arrival ✅[^9] | Declares goods for import; duties are paid to customs during the destination procedures ✅[^12] |
| Delivery order, D/O (lệnh giao hàng) | Carrier or agent | Consignee, terminal, trucker | After charges and B/L | Lets the goods move through port procedures ✅[^12]; see [delivery-order-and-arrival-notice.md](delivery-order-and-arrival-notice.md) |
| Equipment interchange receipt, EIR (phiếu giao nhận container) | Terminal or depot | Carrier, trucker | At pick-up and return of a container | The trucker inspects the container and signs at pick-up to confirm its condition; the same document is used at return ✅[^7]; at one Vietnamese terminal the import desk issues it after the invoice is paid ✅[^17] |
| Proof of duty payment (chứng từ nộp thuế) | Bank or customs system | Importer | After duty payment | In Vietnam the customs system checks payment itself; if it is not yet recorded, bank documents serve as proof ✅[^18] |
| Empty return receipt (phiếu trả vỏ) | Depot or terminal | Consignee, carrier | When the empty is returned | At Ho Chi Minh an EIR showing the pick-up date is required for the return ✅[^15]; see [container-deposit.md](../container-operations/container-deposit.md) |

## Lookup notes
- Document names vary by carrier and terminal: the electronic delivery order is "EDO" at one carrier, and at some Vietnamese ports the return needs an equipment interchange order from the terminal ✅[^15].
- A document can have several issuers by country (for example the C/O may come from a chamber of commerce, customs or, in Vietnam since May 2025, the Ministry of Industry and Trade); see [trade-and-customs-documents.md](trade-and-customs-documents.md).

## Takeaways
- Ask of every document: who issues, who relies, and what it unlocks. [rule-candidate]

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce, living. Backs: what Incoterms rules allocate. [^1]
- [Common export documents](https://www.trade.gov/common-export-documents) — International Trade Administration, US Department of Commerce, living. Backs: proforma invoice, packing list. [^2]
- [Commercial invoice](https://www.trade.gov/commercial-invoice) — International Trade Administration, US Department of Commerce, living. Backs: customs use of the invoice. [^3]
- [Shipping with Maersk Spot: terms and loading guarantee](https://www.maersk.com/de-de/news/articles/2024/03/05/maersk-spot-terms-and-loading-guarantee) — Maersk, 2024. Backs: booking confirmation reserves space and sets equipment arrangements. [^4]
- [Verification of the gross mass of a packed container](https://imo.org/en/OurWork/Safety/Pages/Verification-of-the-gross-mass.aspx) — International Maritime Organization, living. Backs: VGM prerequisite for loading. [^5]
- [Verification of the gross mass of packed containers by sea](https://www.gov.uk/government/publications/verification-of-the-gross-mass-of-packed-containers-by-sea) — UK Maritime and Coastguard Agency, living. Backs: VGM in the signed shipping document. [^6]
- [Shipping to and from Vietnam: export](https://www.maersk.com/local-information/asia-pacific/vietnam/export) — Maersk, living. Backs: booking confirmation contents, seal, customs declaration before cut-off, EIR at pick-up. [^7]
- [How can I find out the vessel cut-off time?](https://www.maersk.com/support/faqs/2025/09/05/how-can-i-find-out-the-vessel-cut-off-time) — Maersk, 2025. Backs: cut-offs for container, shipping instructions and VGM are on the schedule. [^8]
- [Revised Kyoto Convention](https://unstats.un.org/unsd/trade/ws%20bangkok06/workshop%20materials/kyoto%20convention.pdf) — World Customs Organization, text hosted by the UN Statistics Division. Backs: certificate of origin definition; standard 3.25 on lodging before arrival. [^9]
- [Marine insurance documents (DCI Vol 20 No 1)](https://library.iccwbo.org/content/tfb/dcinsight/DCI_Vol20n1_Insurance.htm) — International Chamber of Commerce, Documentary Credits Insight. Backs: certificates under open cover. [^10]
- [Resolution 63/122 and the text of the Rotterdam Convention](https://treaties.un.org/doc/source/docs/A_RES_63_122-E.pdf) — United Nations General Assembly, 2009. Backs: definition of transport document. [^11]
- [Cargo release](https://www.maersk.com/insights/digitalisation/2024/10/09/cargo-release) — Maersk, 2024. Backs: sea waybill, delivery order. [^12]
- [Documentary credits: rules, guidelines and terminology](https://academy.iccwbo.org/trade-finance/article/documentary-credits-rules-guidelines-terminology/) — International Chamber of Commerce Academy. Backs: letter of credit roles. [^13]
- [Cargo declaration](https://imocompendium.imo.org/public/IMO-Compendium/Draft/DS/files/BP/Cargo%20declaration.pdf) — International Maritime Organization, IMO Compendium. Backs: cargo declaration. [^14]
- [Shipping to and from Vietnam: import](https://www.maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Backs: arrival notice timing, import manifest before delivery order, EIR and return. [^15]
- [Arrival notice](https://www.maersk.com/insights/digitalisation/2024/11/15/arrival-notice) — Maersk, 2024. Backs: purpose of the arrival notice. [^16]
- [Shipping procedure guide](https://pip.gemadept.com.vn/en/support/procedure-guide/) — Gemadept (Vietnamese terminal operator), living. Backs: delivery order and EIR at the import desk. [^17]
- [Customs procedures under the centralized customs clearance model](https://kpmg.com/vn/en/insights/2026/05/customs-procedures-under-centralized-customs-clearance-model.html) — KPMG Vietnam, 2026. Backs: duty payment check and bank documents as proof. [^18]

## Related
- [bill-of-lading.md](bill-of-lading.md)
- [trade-and-customs-documents.md](trade-and-customs-documents.md)
- [delivery-order-and-arrival-notice.md](delivery-order-and-arrival-notice.md)
- [import-export-document-sets.md](import-export-document-sets.md)

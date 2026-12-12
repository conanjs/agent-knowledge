---
schema: knowledge-doc/v1
type: reference
topic: logistics/shipping-documents
status: verified
applies-to: ["international trade documents, any country"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, commercial-invoice, packing-list, certificate-of-origin, manifest]
---

# Commercial invoice, packing list, certificate of origin and manifest

## Summary
**TL;DR:** The commercial invoice states what was sold and at what price, the packing list how it is packed, the certificate of origin where it was made, and the manifest what a vessel carries. Customs may check the first three against the declaration; the manifest is the carrier's list for the port.
**Use this when:** preparing or checking the supporting documents for a customs declaration, or finding which paper proves value, content or origin.
**Not this doc:** the bill of lading → [bill-of-lading.md](bill-of-lading.md); the full list with owners → [shipping-document-catalog.md](shipping-document-catalog.md).

## Scope
Four documents common to most countries. Fields and forms differ by country; Vietnam examples are marked. Customs declarations are national and covered later under category 7 in [taxonomy.md](../taxonomy.md).

## Catalog
| Document | Issued by | What it states | Used by | Key check |
|---|---|---|---|---|
| Commercial invoice (hóa đơn thương mại) | Seller / exporter | Invoice number and date, seller and buyer, goods description and Harmonized System code, quantity, unit price, currency, total value, agreed Incoterms rule ✅[^2]; no single mandated layout, though a few countries require a specific form ✅[^1] | Customs (duties and taxes), bank, buyer ✅[^1] | Customs of the buyer's country use it to set duties and taxes, so it must agree with the declaration ✅[^1] |
| Packing list (phiếu đóng gói) | Seller / exporter | Parties, invoice number, shipment date, itemized contents, package types and count, net and gross weights, marks and dimensions ✅[^3] | Customs, carrier, consignee, warehouse | Customs may compare it with the invoice, so weights and quantities must match the invoice and the bill of lading ✅[^3] |
| Certificate of origin, C/O (giấy chứng nhận xuất xứ) | Exporter or manufacturer applies; an authority or body empowered to issue it certifies the origin ✅[^4], often a semi-official body such as a chamber of commerce ✅[^3]; in Vietnam, per the cited news report, the Ministry of Industry and Trade became the sole issuing body on 5 May 2025 ✅[^6] (the Form D row below describes the earlier 2008 regulation) | That the goods originate in a specific country ✅[^4] | Importing customs, buyer, bank | A proof of origin is generally needed to claim preferential tariff treatment; non-preferential proof is needed only when a trade-policy measure requires it ✅[^5] |
| Preferential C/O forms (Form A, Form D, etc.) | Authority named in the trade agreement or scheme | Origin under that scheme: in Vietnam the Ministry of Industry and Trade issues Form B (non-preferential) and Form A under the Generalized System of Preferences ✅[^9]; Form D is the preferential form of the Association of Southeast Asian Nations (ASEAN), issued by Ministry-authorized bodies ✅[^7] | Importing customs | Scheme and form match the goods and route |
| Cargo manifest / cargo declaration (bản lược khai hàng hóa) | Ship master, ship agent or carrier | Summary of the quantity and nature of the goods on board, with ship details such as name and flag ✅[^8] | Customs and port authorities, which use it for risk assessment ✅[^8] | Matches the bills of lading and the declaration |

## Lookup notes
- **Invoice vs proforma:** a proforma invoice is a preliminary quote before shipment; once the deal is set it typically becomes the final commercial invoice used for customs ✅[^3].
- **Mismatch triggers:** customs may compare the invoice and the packing list, so a difference in quantity, value or origin between them and the bill of lading invites questions ✅[^3].
- **Customs declaration:** this document is filed by the importer or a customs broker acting for it, not part of this table; see the glossary.

## Takeaways
- Make invoice, packing list and bill of lading agree on description, quantity and weight before the first customs submission. [rule-candidate]
- Check the importing country's rule on which C/O form it accepts before shipping. [rule-candidate]

## Verification status
- Verified: 17 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Commercial invoice](https://www.trade.gov/commercial-invoice) — International Trade Administration, US Department of Commerce, living. Backs: no mandated layout, use by customs for duties and taxes. [^1]
- [How to create a commercial invoice for export](https://www.business.gov.uk/export-from-uk/learn/categories/funding-financing-and-getting-paid/get-paid/how-create-export-invoice/) — UK Government, business.gov.uk, living. Backs: invoice fields. [^2]
- [Common export documents](https://www.trade.gov/common-export-documents) — International Trade Administration, US Department of Commerce, living. Backs: packing list contents, chamber of commerce verification of origin, proforma invoice as a preliminary quote. [^3]
- [Revised Kyoto Convention, Specific Annex K](https://unstats.un.org/unsd/trade/ws%20bangkok06/workshop%20materials/kyoto%20convention.pdf) — World Customs Organization, text hosted by the UN Statistics Division. Backs: definition of certificate of origin. [^4]
- [Frequently asked questions on rules of origin](https://www.wcoomd.org/en/topics/origin/overview/faq-origin.aspx) — World Customs Organization, living. Backs: preferential proof of origin, non-preferential certificate only when necessary. [^5]
- [MoIT takes over as sole C/O issuing body from May 5](https://vietnamnews.vn/economy/1717022/moit-takes-over-as-sole-c-o-issuing-body-from-may-5.html) — Viet Nam News, 2025. Backs: Ministry of Industry and Trade as C/O issuer from 5 May 2025. [^6]
- [Customs global trade alert, June 2025](https://www.ey.com/en_vn/technical/tax/tax-and-law-updates/customs-global-trade-alert-june-2025-updates-on-the-management-of-the-non-preferential-certificates-of-origin-and-registered-exporter-code) — EY Vietnam, 2025. Backs: Form B and GSP Form A under Circular 23/2025/TT-BCT. [^9]
- [Decision 19/2008/QD-BCT on certificates of origin Form D](https://english.luatvietnam.vn/decision-no-19-2008-qd-bct-dated-july-24-2008-of-the-ministry-of-industry-and-trade-promulgating-the-regulation-on-issuance-of-certificates-of-origi-36971-doc1.html) — Ministry of Industry and Trade of Vietnam, 2008 (English text on LuatVietnam). Backs: Form D as the ASEAN preferential form issued by ministry-authorized bodies; later rules may replace the regulation. [^7]
- [Cargo declaration](https://imocompendium.imo.org/public/IMO-Compendium/Draft/DS/files/BP/Cargo%20declaration.pdf) — International Maritime Organization, IMO Compendium. Backs: cargo declaration (formerly FAL Form 2) contents, submitter and users. [^8]

## Related
- [shipping-document-catalog.md](shipping-document-catalog.md)
- [import-export-document-sets.md](import-export-document-sets.md)
- [glossary.md](../glossary.md)

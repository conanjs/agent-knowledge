---
schema: knowledge-doc/v1
type: how-to
topic: logistics/shipping-documents
status: verified
applies-to: ["ocean FCL and LCL, any country; national forms differ"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, import, export, documents, checklist]
---

# Assemble the document set for an ocean import and an export

## Summary
**TL;DR:** An export needs the sale papers, a booking, a verified weight, an export declaration and a bill of lading. An import needs the same sale papers, the bill of lading, the import declaration, any origin certificate, and then the arrival notice and delivery order. Check the set in the order the shipment moves.
**Use this when:** preparing a shipment, or checking whether a file is complete before the cut-off or before the vessel arrives.
**Not this doc:** what each document is → [shipping-document-catalog.md](shipping-document-catalog.md).

## Goal & prerequisites
End state: every document the next party will ask for is in hand before it is asked for. Needs: the sales contract with its Incoterms rule, the carrier's booking terms, the customs rules of both countries (check them; this doc does not give national forms), and the names of the forwarder and customs broker.

## Steps

### Export (seller side)
1. Agree the Incoterms rule and payment method in the sale contract; they decide who books and which release method fits. [taxonomy.md](../taxonomy.md) category 1.
2. Prepare the commercial invoice and packing list; description, quantity and weight must agree. See [trade-and-customs-documents.md](trade-and-customs-documents.md).
3. Book with the line or forwarder; keep the booking confirmation with cut-off dates.
4. Pack the container; record container and seal numbers; submit the verified gross mass (VGM) before the cut-off. The shipper must give it in the signed shipping document early enough for the ship's stowage plan ✅[^1]; the carrier's schedule lists the VGM and other cut-offs ✅[^2]. See [booking-cutoffs-and-vgm.md](../container-operations/booking-cutoffs-and-vgm.md).
5. File the export customs declaration through the broker; keep the clearance.
6. Obtain the certificate of origin if the buyer's country needs it for preferential duty; a proof of origin is generally needed to claim preferential tariff treatment ✅[^3]. In Vietnam the Ministry of Industry and Trade became the issuing body from 2025-05-05, according to the cited news report ✅[^4]; check the current rule before applying.
7. Gate in the container; keep the equipment interchange receipt (EIR).
8. Receive the bill of lading (original set, sea waybill or telex release as agreed) and send the document set to the buyer or the bank. See [bill-of-lading.md](bill-of-lading.md).

### Import (buyer side)
1. Receive from the seller: commercial invoice, packing list, bill of lading (or release instruction), certificate of origin if any.
2. Check the documents against each other and the purchase order; resolve mismatches with the seller before arrival.
3. Receive the arrival notice; note ETA, charges and free time. See [delivery-order-and-arrival-notice.md](delivery-order-and-arrival-notice.md).
4. File the import customs declaration with the broker (a third party that deals with customs on the importer's behalf ✅[^5]); pay duties and taxes; keep the proof of payment. Duties are paid to customs during the destination procedures ✅[^6]. National law must allow lodging the declaration before the goods arrive ✅[^5], but forms and sequence differ by country.
5. Pay local charges, surrender the original B/L (or prove identity), receive the delivery order (D/O).
6. Book the truck; show the D/O and customs clearance at the gate; collect the container.
7. Unstuff, return the empty with the empty return receipt, and ask for the deposit refund. See [container-deposit.md](../container-operations/container-deposit.md).

## Verify
| Check | Expected |
|---|---|
| Invoice, packing list and bill of lading show the same description, quantity and gross weight | No mismatch |
| Bill of lading consignee matches the importer's legal name and the payment method's release type | Same company; release type as agreed |
| Container and seal numbers agree on booking, bill of lading and EIR | Identical |
| Delivery order lists the same container numbers as the bill | Identical |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Customs asks for a correction of value | Invoice differs from the declaration or the contract; customs of the buyer's country use the invoice to set duties and taxes ✅[^7] | Reissue the invoice or amend the declaration through the broker |
| Bank rejects documents | Discrepancy between L/C and documents, or a claused B/L; banks accept only clean transport documents ✅[^8] | Ask the seller to correct, or waive the discrepancy with the buyer |
| D/O refused | Original B/L missing or charges unpaid | Surrender the B/L or arrange a guarantee; pay or dispute the charges |
| Truck turned away at gate | Customs clearance or D/O missing, or wrong container number | Present both documents; fix the number with the line |

## Takeaways
- Check documents against each other twice: before shipment and before arrival. [rule-candidate]
- The set is complete only if the next party in the chain (bank, customs, line, terminal) has what it needs, not just the party before it. [rule-candidate]

## Verification status
- Verified: 9 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Verification of the gross mass of a packed container](https://imo.org/en/OurWork/Safety/Pages/Verification-of-the-gross-mass.aspx) — International Maritime Organization, living. Backs: Export step 4. [^1]
- [How can I find out the vessel cut-off time?](https://www.maersk.com/support/faqs/2025/09/05/how-can-i-find-out-the-vessel-cut-off-time) — Maersk, 2025. Backs: Export step 4 (cut-offs on the schedule). [^2]
- [Frequently asked questions on rules of origin](https://www.wcoomd.org/en/topics/origin/overview/faq-origin.aspx) — World Customs Organization, living. Backs: Export step 6. [^3]
- [MoIT takes over as sole C/O issuing body from May 5](https://vietnamnews.vn/economy/1717022/moit-takes-over-as-sole-c-o-issuing-body-from-may-5.html) — Viet Nam News, 2025. Backs: Export step 6 (issuer in Vietnam). [^4]
- [Revised Kyoto Convention](https://unstats.un.org/unsd/trade/ws%20bangkok06/workshop%20materials/kyoto%20convention.pdf) — World Customs Organization, text hosted by the UN Statistics Division. Backs: Import step 4 (third party definition, standard 3.25). [^5]
- [Cargo release](https://www.maersk.com/insights/digitalisation/2024/10/09/cargo-release) — Maersk, 2024. Backs: Import step 4 (duties paid to customs). [^6]
- [Commercial invoice](https://www.trade.gov/commercial-invoice) — International Trade Administration, US Department of Commerce, living. Backs: Troubleshooting (customs use of the invoice). [^7]
- [Documentary credits: rules, guidelines and terminology](https://academy.iccwbo.org/trade-finance/article/documentary-credits-rules-guidelines-terminology/) — International Chamber of Commerce Academy. Backs: Troubleshooting (UCP 600 Article 27, clean transport documents). [^8]

## Related
- [shipping-document-catalog.md](shipping-document-catalog.md)
- [bill-of-lading.md](bill-of-lading.md)
- [delivery-order-and-arrival-notice.md](delivery-order-and-arrival-notice.md)
- [taxonomy.md](../taxonomy.md)

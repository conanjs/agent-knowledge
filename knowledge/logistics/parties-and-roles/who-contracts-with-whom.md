---
schema: knowledge-doc/v1
type: concept
topic: logistics/parties-and-roles
status: verified
applies-to: ["ocean freight, FCL and LCL"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, contract, master-bill, house-bill, fcl, lcl, nvocc]
---

# Who contracts with whom: FCL and LCL chains

## Summary
**TL;DR:** A shipment is a chain of separate contracts, not one. In FCL the shipper usually contracts straight with the shipping line (or through one forwarder). In LCL a consolidator holds the contract with the line (master bill), and each cargo owner holds a separate contract with the consolidator (house bill).
**Use this when:** you must know whom to claim against for damage or delay, who may demand payment of charges, or why one container carries two layers of bills of lading.
**Not this doc:** the bill of lading document types → [bill-of-lading.md](../shipping-documents/bill-of-lading.md); roles one by one → [parties-in-a-shipment.md](parties-in-a-shipment.md).

## Problem
A cargo owner sees one container and one freight price. Behind it are several companies, each with its own contract. Without the chain in mind, a consignee asks the wrong party for a refund, a claim or a release, and a delivery order from one layer is useless at another layer.

## Mental model
**Analogy:** parcel post with a reseller. You hand a parcel to a courier reseller (your contract). The reseller bulks many parcels into one pallet and ships the pallet with an airline (a different contract). You have no contract with the airline; the airline has none with you.
**Artifact:**
```
FCL, direct          Seller/Shipper ──(booking, B/L)──► Shipping line (VOCC) ──► Consignee
FCL, via forwarder   Shipper ──(HBL)──► Forwarder/NVOCC ──(MBL)──► VOCC ──► Consignee
LCL (consolidated)   Shipper A ─HBL A─┐
                     Shipper B ─HBL B─┼► NVOCC (consolidator) ─MBL─► VOCC
                     Shipper C ─HBL C─┘     one container, one master bill; many house bills
```

## How it works
Actors: shipper, forwarder or NVOCC (non-vessel-operating common carrier), shipping line (VOCC, vessel-operating common carrier), consignee, terminal and CFS (container freight station). In the diagram, HBL = house bill of lading and MBL = master bill of lading.

**FCL (full container load, hàng nguyên container).**
1. The shipper (or its forwarder) books a container with the line. Once the booking confirmation is received the carrier reserves space on the vessel ✅[^3]. The carrier is the person that enters into the contract of carriage with the shipper ✅[^1]; the exact moment the contract is formed depends on the carrier's terms and national law and is not covered here.
2. The shipper packs and seals the container, and the line issues a bill of lading naming shipper, consignee and notify party. This is usually the only bill (a master bill with no house layer) when the shipper deals directly with the line.
3. If a forwarder acting as NVOCC is in the middle, the forwarder issues its own house bill of lading to the shipper ✅[^2], and itself counts as the shipper in its dealings with the line ✅[^4], on the line's master bill.
4. At destination the carrier issues the delivery order to the consignee or its agent; with an original bill the consignee surrenders the original to collect the cargo ✅[^5]. In a house/master chain the consignee gets the delivery order from the house issuer, who obtained its own release from the line.

**LCL (less than container load, hàng lẻ).**
1. Each shipper hands its cargo to the consolidator's CFS in the origin country and receives a house bill of lading.
2. The consolidator packs cargo from several shippers into one container and books it with the line as one shipment. The line issues one master bill naming the consolidator as shipper and its agent at the destination as consignee ✅[^2].
3. At the destination the consolidator's agent takes delivery from the line, unpacks the container at a CFS and releases each lot against the matching house bill.
4. A cargo owner's claim, charges and release all go to the house-bill issuer. The master-bill layer is between the consolidator and the line.

## Worked example
Illustrative values, not a real shipment. On 2026-11-03 three exporters in Hai Phong hand cargo to a consolidator's CFS: A 4 cubic metres, B 6, C 3. The consolidator issues house bills HBL-A, HBL-B, HBL-C, packs one 20-foot container (13 cubic metres of cargo), and books it on a sailing on 2026-11-06. The line issues one master bill, MBL-1, to the consolidator. On arrival on 2026-11-22 the line releases the container to the consolidator's agent against MBL-1. Importer B pays the consolidator's local charges and receives a delivery order against HBL-B, collects its 6 cubic metres at the destination CFS on 2026-11-24. Importer A has no right to anything under HBL-B and the line has no contract with importer B.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Consolidator goes insolvent | The ocean carrier may still be unpaid and may hold the cargo until it is paid, even if the cargo owner already paid the consolidator; the risk is highest on consolidated, freight-collect shipments ✅[^6] | The line's contract is with the consolidator, not the cargo owner |
| Shipper requests "shipper's own" master bill for an LCL lot | Not possible in a consolidated container: it holds many lots; the line's master bill names the consolidator as shipper, and a shipper gets a house bill ✅[^2] | One master bill covers the container as a whole |
| FCL through a forwarder acting only as agent | The line's bill names the shipper directly; the forwarder signs as agent | An ocean freight forwarder arranges the shipment and books space for the shipper, while an NVOCC takes on the carrier role ✅[^4] |
| Different origin and destination agents of one NVOCC | The house bill's issuer is responsible to the cargo owner, whichever agent acts | The carrier is the person that contracts with the shipper, not its agents ✅[^1] |
| Bill names a different shipper than the seller | The contracting shipper is the person that entered the contract with the carrier; a person that accepts to be named "shipper" in the document is a documentary shipper ✅[^1] | The bill follows the carriage contract, not the sale |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Book FCL directly with the line | Fewer layers, direct claim path | Own volume and customer service needed |
| Book through a forwarder or NVOCC | Single point of contact, consolidation for LCL | One more layer; claims and release go through it |

## Takeaways
- Draw the chain (who issues which bill to whom) before chasing a claim, a charge or a release. [rule-candidate]
- In LCL, the cargo owner holds only a house bill; the master bill is between the consolidator and the line.

## Verification status
- Verified: 11 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Resolution 63/122 and the text of the Rotterdam Convention](https://treaties.un.org/doc/source/docs/A_RES_63_122-E.pdf) — United Nations General Assembly, 2009. Backs: Article 1 definitions of carrier, shipper and documentary shipper. [^1]
- [Right of response (DCI Vol 17 No 4)](https://library.iccwbo.org/content/tfb/dcinsight/DCI_Vol17n4_RightOfResponse.htm) — International Chamber of Commerce, Documentary Credits Insight. Backs: master bill naming the consolidator as shipper and its agent as consignee, house bills. [^2]
- [Shipping with Maersk Spot: terms and loading guarantee](https://www.maersk.com/de-de/news/articles/2024/03/05/maersk-spot-terms-and-loading-guarantee) — Maersk, 2024. Backs: booking confirmation reserves space. [^3]
- [46 CFR 515.2, definitions](https://www.law.cornell.edu/cfr/text/46/515.2) — Federal Maritime Commission, US Code of Federal Regulations, via Cornell Law School. Backs: NVOCC counts as a shipper toward the ocean carrier; forwarder role. [^4]
- [Cargo release](https://www.maersk.com/insights/digitalisation/2024/10/09/cargo-release) — Maersk, 2024. Backs: delivery order and surrender of the original. [^5]
- [TT Talk: how to mitigate the risk of insolvency in the supply chain](https://www.ttclub.com/news-and-resources/news/article/tt-talk-how-to-mitigate-the-risk-of-insolvency-in-the-supply-chain/) — TT Club (transport insurer), article. Backs: carrier holding cargo after an NVOCC insolvency. [^6]

## Related
- [parties-in-a-shipment.md](parties-in-a-shipment.md)
- [bill-of-lading.md](../shipping-documents/bill-of-lading.md)
- [delivery-order-and-arrival-notice.md](../shipping-documents/delivery-order-and-arrival-notice.md)
- [container-deposit.md](../container-operations/container-deposit.md)

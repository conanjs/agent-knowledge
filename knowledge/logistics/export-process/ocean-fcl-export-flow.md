---
schema: knowledge-doc/v1
type: concept
topic: logistics/export-process
status: draft
applies-to: ["ocean exports, FCL, generic flow with Vietnam examples"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [logistics, export, fcl, vgm, cut-off, bill-of-lading, timeline]
---

# Ocean FCL export: the end-to-end flow

## Summary
**TL;DR:** An ocean FCL (full container load) export runs through nine stages: booking, empty pickup, stuffing, VGM (verified gross mass), export declaration, gate-in before cut-off, loading, B/L (bill of lading) issue and payment collection. The cut-off times set by the carrier and terminal are the hard deadlines; miss one and the box waits for the next sailing.
**Use this when:** you plan or audit an export shipment, or need to know who owns each stage, what document unlocks it and how long it usually takes.
**Not this doc:** what to do after a missed cut-off or an amendment → the missed cut-off and amendments doc in this folder; a step checklist → the exporter checklist in this folder.

## Problem
An export has several independent deadlines (carrier booking, empty pickup, VGM submission, customs declaration, terminal gate-in) and each is owned by a different party. The exporter often sees only the final date, the vessel's departure, and learns of the earlier deadlines when one has already passed.

## Mental model
**Analogy:** catching a flight with checked luggage. You book a seat (booking), collect a suitcase (empty pickup), pack it (stuffing), weigh it (VGM), get security clearance (customs), drop it at the baggage counter before it closes (gate-in cut-off), and receive the boarding pass (B/L). Arrive after the counter closes and you go on the next flight.

**Artifact:** a typical sequence for one sailing, with the working deadlines shown going backward from the departure.
```
booking ─► empty pickup ─► stuffing ─► VGM ─► declaration ─► gate-in ─► loading ─► B/L ─► payment
  ETD-14     ETD-7..-5     ETD-5..-4  ≤ VGM    ≤ gate-in    ≤ cut-off   ETD      ETD+1..3  per contract
                                      cut-off  (cleared)     ETD-2..-1             (days illustrative)
```

## How it works
Terms: ETD = estimated time of departure; VGM = verified gross mass of the packed container (Khối lượng tổng container đã xác minh); cut-off = the last moment the carrier or terminal accepts a box or document for a sailing; Incoterms = ICC trade terms saying who bears cost and risk.

| # | Stage | Owner | Key document | Main risk | Typical time |
|---|---|---|---|---|---|
| 1 | Booking (đặt chỗ) | Exporter or its forwarder, with carrier | Booking confirmation: vessel, ETD, container type, cut-offs, empty pickup depot (Maersk's Vietnam page names the depot and the container-yard (CY) cut-off in it ✅[^3]) | Space not available in peak season; wrong cargo details | 7 to 14 days before ETD ⚠️ unverified |
| 2 | Empty pickup (lấy vỏ) | Trucker booked by exporter or forwarder | Equipment release or pickup order, container number and seal; the trucker inspects the box and signs an equipment interchange receipt (EIR) at release ✅[^3] | Empty not available at depot; box damaged on inspection | Day before or on the stuffing day ⚠️ unverified |
| 3 | Stuffing (đóng hàng) | Exporter, at its factory or a warehouse | Packing list, tally sheet, seal number | Over-weight or badly secured cargo; wrong goods loaded | 0.5 to 1 day ⚠️ unverified |
| 4 | VGM | Shipper | VGM declaration to the carrier and terminal | Declared after the VGM cut-off; mass disagrees with the gate weighing | 0 to 1 day; deadline set by carrier ⚠️ unverified |
| 5 | Export declaration (tờ khai xuất khẩu) | Exporter or customs broker; customs authority decides the channel | Customs declaration, invoice, packing list, licence if needed; Vietnam's Customs Law has the exporter file after gathering the goods at the notified place and at least 4 hours before the vehicle leaves ✅[^5] | Wrong value or code; yellow or red channel requires checks | Green: hours; red with inspection: 1 to 3 days ⚠️ unverified |
| 6 | Gate-in (nhập cảng, hạ bãi) | Trucker and terminal | Booking number, container number, seal, release status; Maersk's Vietnam page asks for the full box at its yard, with the customs declaration and port registration done, before the CY cut-off ✅[^3] | Arrives after cut-off; customs not cleared; gate queue | Before the cut-off, typically 1 to 2 days before ETD ⚠️ unverified |
| 7 | Loading (xếp tàu) | Terminal and carrier | Stowage plan; container's status "loaded" | Container left behind (rolled) for stowage or weight reasons | ETD day ⚠️ unverified |
| 8 | B/L issue (phát hành vận đơn) | Carrier or forwarder | Draft B/L approved by the shipper; final B/L; at Maersk Vietnam the draft comes within 8 working hours of a proper shipping instruction and originals or telex releases after full payment ✅[^3] | Wrong consignee or description on the B/L; L/C (letter of credit) terms not met | 1 to 3 days after departure ⚠️ unverified |
| 9 | Payment collection (thu tiền) | Exporter and buyer, banks | Invoice, B/L, certificate; depending on terms: letter of credit (L/C), telegraphic transfer (T/T) or documents against payment (D/P) | Documents rejected for discrepancy; buyer pays late | Per contract: at sight, or 30 to 60 days ⚠️ unverified |

**VGM (stage 4).** Under the SOLAS convention (the international safety-of-life-at-sea treaty), amendments in force since 1 July 2016 make the shipper, meaning the party named on the B/L or the one who made the carriage contract, responsible for the VGM ✅[^1]; a container without a VGM must not be loaded ✅[^1]. The two weighing methods, what happens when the VGM is missing, and how it is sent are in [booking-cutoffs-and-vgm.md](../container-operations/booking-cutoffs-and-vgm.md), which this doc does not repeat. RCL's guidance says the VGM is needed at the latest when the box is delivered into the carrier's custody at the terminal ✅[^4]; a carrier may set an earlier VGM cut-off (the worked example assumes one), so read the booking confirmation.

**Export declaration and channels (stage 5).** Customs sorts each declaration into green, yellow or red by risk. In Vietnam's electronic process, green declarations skip the dossier check and physical inspection and go straight to the tax and fee check; yellow and red go to dossier review first ✅[^2]. Many systems issue a "clearance" status that the terminal reads before accepting the box; whether the clearance must be shown before gate-in or before loading differs by port ⚠️ unverified: Vietnam example, check the terminal's rules.

**Who waits on whom.** The B/L (stage 8) cannot be final until loading is confirmed (stage 7). Payment under an L/C (stage 9) cannot start until the B/L matches the L/C text. Loading needs a VGM (4), clearance (5) and gate-in (6). The shipper controls stages 3, 4 and 5; the carrier and terminal control 6 and 7.

## Worked example
Illustrative dates and times; cut-offs are carrier-specific. An exporter in Vietnam ships one 40-foot container of furniture to a buyer abroad. The vessel departs Fri 2026-03-13. The carrier's cut-offs: VGM Wed 2026-03-11 12:00; cargo and gate-in Wed 2026-03-11 17:00.

| Date | Event | Stage |
|---|---|---|
| Mon 2026-03-02 | Forwarder books the container; carrier confirms the vessel, cut-offs and empty pickup depot | 1 |
| Fri 2026-03-06 | Trucker collects the empty from the depot to the factory | 2 |
| Mon 2026-03-09 | Furniture stuffed; seal applied; packed box weighed at a weighbridge: 18,450 kg | 3, 4 |
| Mon 2026-03-09 | VGM submitted to the carrier (ahead of the Wed 12:00 deadline) | 4 |
| Tue 2026-03-10 | Declaration filed; green channel; cleared the same day | 5 |
| Tue 2026-03-10 | Truck gates the container into the terminal (cut-off was Wed 17:00, so 1 day of margin) | 6 |
| Fri 2026-03-13 | Container loaded; vessel departs | 7 |
| Mon 2026-03-16 | Carrier issues the B/L; the exporter checks consignee and description against the L/C | 8 |
| Tue 2026-03-17 | Documents presented to the bank under a letter of credit; payment 30 days later: Thu 2026-04-16 (2026-03-17 plus 30 days; weekday checked) | 9 |

Presentation check under UCP 600: documents must reach the bank no later than 21 calendar days after the date of shipment and before the credit expires (Article 14(c)) ✅[^6]. Shipment on Fri 2026-03-13 gives a last day of Fri 2026-04-03, so presentation on 2026-03-17 (4 days after shipment) is in time. Weekdays of every date in the table were checked for 2026.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| VGM missing at the cut-off | The container is not loaded, or the master or terminal may obtain the VGM on the shipper's behalf, for example by weighing, and the parties should agree who pays | A container without a VGM must not be loaded ✅[^1] |
| Declaration moved to red channel | Yellow and red go to dossier review first ✅[^2], and a physical inspection can follow by scanner, weighing or hand ✅[^2]; how many hours or days that adds, and whether the box misses gate-in, depends on the queue ⚠️ unverified | Customs checks goods against the declaration |
| Weighbridge weight differs from the cargo's own sum | The carrier's tolerance and rules decide whether the container is accepted; RCL cites 5% or 500 kg but calls it unconfirmed and local | Carriers apply their own tolerances ✅[^4] |
| Sale on an Incoterms rule where the buyer books the ship | The buyer's forwarder gives the booking; the exporter handles stuffing, clearance and delivery to the terminal | Under the Incoterms rules FCA (free carrier), FAS (free alongside ship) and FOB (free on board) the seller delivers to the buyer's carrier or vessel and the buyer generally pays the main carriage ✅[^7] |
| Latest shipment date in the L/C | If the B/L date is after the latest shipment date, the bank may refuse the documents | The B/L issue date counts as the shipment date unless an on-board notation gives another date ✅[^6]; a bank may refuse a non-compliant presentation ✅[^6] |

## Takeaways
- Write the VGM, cargo and customs deadlines on the booking date, not on the stuffing date. [rule-candidate]
- Under SOLAS the shipper, not the carrier, owns the VGM obligation; build the weighing into the stuffing plan. [rule-candidate]
- Check the draft B/L against the sale contract and L/C before the carrier finalises it. [rule-candidate]

## Verification status
- Verified: 17 claims (✅) · Unverified: 11 claims (⚠️) · Last verified: 2026-12-10

## References
- [Verification of the gross mass of a packed container](https://imo.org/en/OurWork/Safety/Pages/Verification-of-the-gross-mass.aspx) — International Maritime Organization (IMO), living. Backs: How it works (VGM), Edge cases. [^1]
- [Customs procedures under the centralized customs clearance model](https://kpmg.com/vn/en/insights/2026/05/customs-procedures-under-centralized-customs-clearance-model.html) — KPMG Vietnam, 2026. Backs: How it works (channels). [^2]
- [Shipping to and from Vietnam: export](https://www.maersk.com/local-information/asia-pacific/vietnam/export) — Maersk, living. Carrier practice, rank 3. Backs: stages 1, 2, 6, 8. [^3]
- [Definition for VGM (Verified Gross Mass)](https://www.rclgroup.com/PDF/RCL_SOLAS%28VGM%29.PDF) — Regional Container Lines (a carrier), undated guideline from about 2016, rank 3. Backs: VGM paragraph; Edge cases. [^4]
- [Law on Customs 54/2014/QH13 (Vietnamese text)](https://caselaw.vn/van-ban-phap-luat/115681-luat-hai-quan-2014) — National Assembly of Vietnam, 2014, via a legal-text mirror (rank 4). Backs: stage 5 (Article 25). [^5]
- [UCP 600](https://library.iccwbo.org/content/tfb/RULES/tfb-ucp600-rules.htm) — International Chamber of Commerce, 2007. Rank 1. Backs: Worked example; Edge cases. [^6]
- [Incoterms 2020 rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce, living. Rank 1. Backs: Edge cases. [^7]

[^1]: Read 2026-12-10 (IMO page).
[^2]: Fetched 2026-12-10 (KPMG page).
[^3]: Read 2026-12-10. Carrier-specific procedure.
[^4]: Read 2026-12-10 (PDF text extracted locally). General guidance; ports differ.
[^5]: Read 2026-12-10; Article 25(1) as enacted in 2014, later amendments not checked.
[^6]: Read 2026-12-10; Articles 14(c), 16(a), 20(a)(ii) as shown on the ICC digital library page.
[^7]: Read 2026-12-10.

## Related
- [container-deposit.md](../container-operations/container-deposit.md) (deposits also appear on some export empty releases; carrier-specific)
- [glossary.md](../glossary.md)
- [export-checklist-exporter.md](export-checklist-exporter.md) and [missed-cutoff-rolled-cargo-amendments.md](missed-cutoff-rolled-cargo-amendments.md)
- [../container-operations/booking-cutoffs-and-vgm.md](../container-operations/booking-cutoffs-and-vgm.md)
- Planned: the trade-terms category (Incoterms, L/C) and the shipping-documents category (B/L)

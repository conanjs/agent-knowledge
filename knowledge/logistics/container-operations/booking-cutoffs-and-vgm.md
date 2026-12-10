---
schema: knowledge-doc/v1
type: concept
topic: logistics/container-operations
status: verified
last-verified: 2026-12-10
applies-to: ["ocean export; SOLAS chapter VI regulation 2 from 2016-07-01"]
last-updated: 2026-12-10
tags: [logistics, booking, cut-off, vgm, solas, export]
---

# Booking, cut-offs and verified gross mass (VGM)

## Summary
**TL;DR:** An export starts with a booking (đặt chỗ) with the carrier. The carrier then sets cut-off times by which the box, documents and the verified gross mass (VGM, khối lượng toàn bộ đã xác minh) must be in; under the SOLAS safety treaty a packed container without a VGM cannot be loaded on a SOLAS ship.
**Use this when:** planning an export, or asking why a container was "rolled" (left behind) or refused at the gate.
**Not this doc:** full export steps → [ocean-fcl-export-flow.md](../export-process/ocean-fcl-export-flow.md) and category 6 in [taxonomy.md](../taxonomy.md); import-side delay charges → [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md).

## Problem
A container can be perfectly packed and still miss the ship: late documents, a missing weight declaration or arriving after the terminal gate closes. Each failure can cost the wait for the next sailing (about a week on a weekly service, longer on others), plus storage and re-booking fees.

## Mental model
**Analogy:** airline check-in. You hold a reservation (booking); the gate closes at a fixed time (cut-off); and a bag with no declared weight is not loaded (VGM).
**Artifact:**
```
booking confirmed ─► empty pickup ─► stuff ─► VGM declared ─► gate-in (before port cut-off) ─► SI/B/L data (before doc cut-off) ─► loaded
```

## How it works
1. Booking: the shipper (or its forwarder) asks a carrier for space on a named service and vessel, giving origin, destination, cargo, container type and quantity. The carrier answers with a booking confirmation; in Maersk's Vietnam export practice it names the depot where the empty is reserved and the container-yard cut-off. ✅[^2]
2. Cut-offs are set per vessel: a container-yard (CY, gate-in) cut-off for the box and a shipping instruction (SI) cut-off for the data printed on the bill of lading. Maersk's Vietnam page lists the SI cut-off as a lead time before the CY cut-off: 12 hours for most destinations, 24 hours intra-Asia, 36 hours for Japan, and 2 days for a few others. ✅[^2] The VGM also has a deadline: RCL's guidance says it is needed at the latest when the box is delivered into the carrier's custody at the terminal. ✅[^3] Names and lead times differ by carrier and terminal; read the booking confirmation.
3. SOLAS (International Convention for the Safety of Life at Sea) amendments on verified gross mass took effect on 1 July 2016. ✅[^1]
4. The shipper is responsible for providing the verified weight, stating it in the shipping document, and submitting it to the master and terminal representative in advance for the stowage plan. ✅[^1]
5. Method 1: weigh the packed container. Method 2: weigh all packages and cargo items, including pallets, dunnage and securing material, add the container's tare mass, using a method certified by the authority of the State where packing was completed. ✅[^1]
6. VGM is a prerequisite for loading; without it the container cannot be loaded on a SOLAS ship, though the master keeps final say on acceptance. If a container arrives without VGM, the master or terminal may obtain it on the shipper's behalf, for example by weighing at the terminal; the parties should agree who pays. ✅[^1]
7. In practice the VGM goes to the carrier and terminal by one of several channels; RCL lists a national port portal, the equipment interchange receipt, the shipping instruction, the container load plan, a third-party weighing certificate, or the VERMAS message (the IMO's electronic data interchange, EDI, format for VGM). ✅[^3] A signature, which may be electronic, must identify the person responsible for the declared weight. ✅[^3]

## Worked example
Illustrative values. Export of a 40' container, vessel departs Saturday 2026-12-19. Booking confirmed 2026-12-07. The booking confirmation (made-up times) shows: VGM cut-off 2026-12-16 17:00, documentation cut-off 2026-12-16 17:00, port cut-off 2026-12-17 12:00. Cargo is stuffed on 2026-12-14 and weighed on a certified weighbridge: gross 24,300 kg (cargo 21,800 kg + tare 2,500 kg, not an official tare). VGM 24,300 kg is sent on 2026-12-15, before the cut-off. The box gates in on 2026-12-16 and is loaded. Had the VGM arrived on 2026-12-17, this made-up carrier would have had to decide whether to accept it; RCL's guidance says the carrier decides on non-conforming declarations after checking vessel capacity, and that the shipper bears the cost of any withdrawal. ✅[^3] Weekdays checked: 2026-12-07 is a Monday and 2026-12-19 a Saturday.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Missing VGM at gate | Box may be refused or weighed at the terminal | Prerequisite for loading ✅[^1] |
| Forwarder submits VGM | Still the shipper's legal responsibility | Shipper is named responsible ✅[^1] |
| VGM differs from terminal weighing | The box proceeds if the gap is inside the local tolerance; beyond it the box may be diverted to a waiting area or returned to the shipper | RCL cites 5% or 500 kg but calls the figure unconfirmed and local; there is no single global tolerance ✅[^3] |
| Early gate-in window | Opening of the gate and any export free time follow the terminal's gate-in policy | Maersk's Vietnam page says export free time is subject to terminal gate-in policy ✅[^2] |
| Vessel advanced or delayed | Cut-offs are reissued: a Maersk notice for a Jakarta vessel moved the ETD from 2022-10-05 to 2022-10-09 for port congestion and listed new yard open and close times | Carrier advisory ✅[^4]; the notice does not say how the new cut-offs were derived from the new ETD |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Method 1 (weigh container) | Simple, direct | Needs a certified scale, weigh after stuffing |
| Method 2 (sum parts) | No scale at the packing site | Needs an approved procedure and accurate cargo weights |

## Takeaways
- Read the booking confirmation for its three times (VGM, documents, port gate-in) and plan stuffing so the earliest one is met with margin. [rule-candidate]
- Send the VGM in the format and channel the carrier names, and keep the weighing ticket. [rule-candidate]

## Verification status
- Verified: 15 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Verification of the gross mass of a packed container](https://imo.org/en/OurWork/Safety/Pages/Verification-of-the-gross-mass.aspx) — International Maritime Organization, living. Rank 1. Backs: How it works 3-6; Edge cases. [^1]
- [Shipping to and from Vietnam: export](https://www.maersk.com/local-information/asia-pacific/vietnam/export) — Maersk, living. Carrier practice, rank 3. Backs: How it works 1-2; Edge cases. [^2]
- [Definition for VGM (Verified Gross Mass)](https://www.rclgroup.com/PDF/RCL_SOLAS%28VGM%29.PDF) — Regional Container Lines (a carrier), undated guideline from about 2016, rank 3. Backs: How it works 2, 7; Worked example; Edge cases. [^3]
- [Schedule change of Johannes Maersk 240N (Export)](https://www.maersk.com/news/articles/2022/10/04/schedule-change-of-johannes-maersk-240n-export) — Maersk, 2022. Carrier advisory, rank 3. Backs: Edge cases (reissued cut-offs). [^4]

[^1]: Fetched 2026-12-10.
[^2]: Read 2026-12-10.
[^3]: Read 2026-12-10 (PDF text extracted locally). The page says it is general guidance and ports differ.
[^4]: Read 2026-12-10. A single 2022 advisory used as an example; later notices were not read.

## Related
- [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md)
- [container-types-and-iso-6346.md](container-types-and-iso-6346.md)
- [../taxonomy.md](../taxonomy.md)

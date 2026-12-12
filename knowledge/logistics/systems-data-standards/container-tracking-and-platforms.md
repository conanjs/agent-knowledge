---
schema: knowledge-doc/v1
type: concept
topic: logistics/systems-data-standards
status: draft
applies-to: ["DCSA Track and Trace and eBL standards; platform names generic"]
last-updated: 2026-12-10
tags: [logistics, tracking, dcsa, tos, pcs, ebl]
---

# Container tracking events, terminal and port systems, electronic bills of lading

## Summary
**TL;DR:** Tracking is a stream of standard events (shipment, transport, equipment) produced by carriers and terminals. Terminal operating systems (TOS) run the yard; port community systems (PCS) connect the parties in a port; an electronic bill of lading (eB/L) replaces the paper title document.
**Use this when:** a tracking status looks odd, or you need to know which system owns which data.
**Not this doc:** message formats → [edi-messages-vs-apis.md](edi-messages-vs-apis.md).

## Problem
One container is touched by a carrier, a terminal, a trucker and customs. Each records its own status, with its own wording, so a customer can see "gated in" in one portal and nothing in another.

## Mental model
**Analogy:** a parcel tracker shared by many couriers. Each courier scans at a station; the shared tracker only works if everyone uses the same scan names.
**Artifact:** event stream for one container (illustrative): `EQUIPMENT: GATE-IN (full) -> TRANSPORT: LOAD -> TRANSPORT: DEPART -> TRANSPORT: ARRIVE -> TRANSPORT: DISCHARGE -> EQUIPMENT: GATE-OUT`

## How it works
1. The Digital Container Shipping Association (DCSA) Track and Trace standard groups events into five types: shipment, transport, equipment, Internet of Things (IoT) and reefer events ✅[^1] (as on the page read; check the standard version your partner uses).
2. Shipment events mark paperwork milestones (such as booking confirmed, bill issued); transport events mark legs of the journey (load, discharge, arrival); equipment events mark physical actions on the container (gate-in, stuffed, empty) ✅[^1].
3. A terminal operating system (TOS) is software used mainly to plan and control the flow of goods to, at and from the terminal and their storage ✅[^2]. That it plans berth, yard and gate moves and is the original source of gate and load/discharge events is general industry knowledge ⚠️ unverified (the source read states the planning and control role only).
4. A port community system (PCS) is, in the International Maritime Organization (IMO) Guidelines, a neutral and collaborative digital platform that supports secure exchange of information between public and private stakeholders in port and terminal operations; it supports reporting once, so the submitted data is the same for all parties ✅[^3].
5. An electronic bill of lading (eB/L) is a digital record that replaces the paper bill held on a platform. The United Nations Commission on International Trade Law (UNCITRAL) adopted the Model Law on Electronic Transferable Records in 2017; it lets transferable documents such as bills of lading exist in electronic form, with "control" taking the place of physical possession ✅[^4]. DCSA publishes an open, API-based eB/L standard covering original bills of lading and sea waybills, and works with providers so original bills can move between platforms ✅[^5].

## Worked example
Illustrative. Container MSKU1234565 gates out of the origin depot on 2026-12-12 (equipment event), is loaded on 2026-12-14 and the ship departs 2026-12-15 (transport events). A customer's tracker polls the carrier's application programming interface (API) on 2026-12-16 and sees "departed"; the same data was also pushed by electronic data interchange (EDI) to the forwarder's system. On arrival 2026-12-30 the TOS records discharge and the PCS lets the trucker book a gate appointment for 2026-12-31.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Event time vs system time | Times differ by hours | Local time zones and delayed reporting ⚠️ unverified |
| Estimated vs actual | Both exist as classifiers | Plans are not facts ⚠️ unverified (the classifier codes were not read) |
| Container transhipped | Extra load/discharge pair at the hub | Several transport legs |
| eB/L not accepted by a bank or port | Paper must be issued | Legal and platform acceptance varies ⚠️ unverified |

## Takeaways
- Check whether a status is estimated or actual before acting on it. [rule-candidate]
- Ask which system owns the data (carrier, TOS, PCS) when two statuses disagree. [rule-candidate]

## Verification status
- Verified: 6 claims (✅) · Unverified: 4 claims (⚠️) · Last verified: 2026-12-10

## References
- [DCSA Track and Trace](https://www.dcsa.org/standards/track-and-trace) — Digital Container Shipping Association, living (read 2026-12-10). Backs: How it works 1-2 (five event types; shipment, transport and equipment events). [^1]
- [Decision support for selecting terminal operating systems (product sheet)](https://www.cml.fraunhofer.de/content/dam/cml/en/documents/Produktblaetter/2015_Produktblatt%20TOS_EN.pdf) — Fraunhofer Center for Maritime Logistics and Services, 2015 (read 2026-12-10; PDF text extracted by script). Backs: How it works 3 (TOS role). [^2]
- [Guidelines on Port Community Systems, FAL.5/Circ.54](https://wwwcdn.imo.org/localresources/en/OurWork/Facilitation/FAL%20related%20nonmandatory%20documents/FAL.5-Circ.54.pdf) — International Maritime Organization, Facilitation Committee, 2024 (read 2026-12-10; PDF text extracted by script). Backs: How it works 4 (PCS definition and reporting-once principle). [^3]
- [UNCITRAL Model Law on Electronic Transferable Records](https://en.wikipedia.org/wiki/UNCITRAL_Model_Law_on_Electronic_Transferable_Records) — Wikipedia, living (read 2026-12-10; Rank 5, used because the UNCITRAL and UN pages returned HTTP 403 on 2026-12-10). Backs: How it works 5 (2017 adoption, scope, control). [^4]
- [Electronic Bill of Lading standard](https://dcsa.org/standards/bill-of-lading) — Digital Container Shipping Association, living (read 2026-12-10). Backs: How it works 5 (DCSA eB/L standard and interoperability). [^5]

## Related
- [edi-messages-vs-apis.md](edi-messages-vs-apis.md)
- [identifiers-reference.md](identifiers-reference.md)

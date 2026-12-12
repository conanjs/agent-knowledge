---
schema: knowledge-doc/v1
type: reference
topic: logistics/other-modes-warehousing
status: draft
applies-to: ["any; legal status of bonded and free zones is national"]
last-updated: 2026-12-10
tags: [logistics, warehouse, cfs, bonded, cross-dock, icd, dry-port]
---

# Warehousing and cargo handling facilities

## Summary
**TL;DR:** Cargo waits or changes form in different places: a container freight station (CFS) for less-than-container-load (LCL) cargo, a bonded warehouse for goods not yet cleared, a cross-dock for fast transfer, and an inland container depot (ICD) or dry port that acts like a port inland.
**Use this when:** a shipment's delivery order names a facility you do not recognize, or you pick where goods should wait.
**Not this doc:** container yards and empty depots → [../container-operations/container-deposit.md](../container-operations/container-deposit.md).

## Scope
Common facility types, their purpose and who controls them. The CFS, bonded warehouse, cross-dock and free zone rows were checked against sources; the other rows and all Vietnamese names (as used in Vietnam) are general industry knowledge ⚠️ unverified. Names and legal rules differ by country.

## Catalog
| Facility | Vietnamese | Purpose | Customs status | Example use |
|---|---|---|---|---|
| Container freight station (CFS) | Kho CFS, kho gom hàng lẻ | Stuff or unstuff LCL cargo: combine several small shipments into one container, and separate them again at destination ✅[^1] | Often under customs supervision ⚠️ unverified; some CFSs also offer customs clearance ✅[^1] | Several buyers' cartons share one container |
| Bonded warehouse | Kho ngoại quan | Store goods without paying duty until released or re-exported (the customs-warehouse procedure: goods stored in a designated place under customs control, import duties and taxes not yet paid) ✅[^2] | Under customs control ✅[^2] | Imported goods waiting for a buyer |
| Customs-supervised storage at a terminal | Bãi / kho chờ thông quan | Hold goods until customs clearance | Under customs control | Cargo awaiting inspection |
| Cross-dock | Kho trung chuyển nhanh | Move goods from inbound to outbound vehicles with little or no storage ✅[^3] | Not customs-specific | Retail replenishment |
| Distribution centre | Trung tâm phân phối | Store, pick, pack and ship to customers | Usually cleared goods | E-commerce stock |
| Inland container depot (ICD) / dry port | Cảng cạn / ICD | Inland site where containers are cleared, stuffed and stored; linked to a seaport by road or rail | Customs office on site | Importers inland clear there instead of at the seaport |
| Free zone | Khu phi thuế quan | Part of a country's territory where goods brought in are generally treated, for duties and taxes, as outside the customs territory ✅[^2] | Special regime | Assembly for re-export |

## Lookup notes
- A bonded warehouse is not the same as a free zone: the World Customs Organization (WCO) Revised Kyoto Convention defines them separately, a customs warehouse as storage under customs control before duties are paid and a free zone as an area whose goods are generally treated as outside the customs territory for duties ✅[^2].
- A cross-dock holds goods for hours, typically no longer than about a day ✅[^3]; a distribution centre holds them for days or weeks ⚠️ unverified.
- Analogy: a cross-dock is a post-office sorting hall (parcels pass through in hours); a bonded warehouse is a left-luggage office (items wait, held under control, until the owner claims or re-routes them).
- A dry port may offer a through bill of lading to inland points, letting the seaport leg and customs run in the same inland place ⚠️ unverified.

## Takeaways
- Match the facility to the status of the goods: not cleared, cleared, or in transit. [rule-candidate]
- Ask where unstuffing happens before approving a delivery order. [rule-candidate]

## Verification status
- Verified: 8 claims (✅) · Unverified: 4 claims (⚠️) · Last verified: 2026-12-10

## References
- [CFS and CY logistics](https://www.maersk.com/logistics-explained/transportation-and-freight/2024/07/02/cfs-cy-logistics) — Maersk, 2024 (read 2026-12-10). Backs: Catalog, CFS purpose and optional customs clearance. [^1]
- [Specific Annex D: customs warehouses and free zones](https://www.wcoomd.org/en/topics/facilitation/instrument-and-tools/conventions/pf_revised_kyoto_conv/kyoto_new/spand.aspx) — World Customs Organization, Revised Kyoto Convention, living (read 2026-12-10). Backs: Catalog and Lookup notes (customs warehouse and free zone definitions). [^2]
- [Cross-docking](https://en.wikipedia.org/wiki/Cross-docking) — Wikipedia, living (read 2026-12-10; Rank 5, used because no standards-body definition was found). Backs: Catalog and Lookup notes (cross-dock: little or no storage, hours to about 24 hours). [^3]
- [Intergovernmental Agreement on Dry Ports](https://www.unescap.org/resources/intergovernmental-agreement-dry-ports) — United Nations ESCAP, living (read 2026-12-10). Background only: the agreement defines a "dry port of international importance", but the article text was not readable, so no claim here rests on it.

## Related
- [road-rail-and-multimodal.md](road-rail-and-multimodal.md)
- [../customs-compliance/clearance-channels-and-restrictions.md](../customs-compliance/clearance-channels-and-restrictions.md)

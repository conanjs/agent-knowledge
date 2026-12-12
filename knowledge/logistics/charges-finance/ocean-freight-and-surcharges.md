---
schema: knowledge-doc/v1
type: reference
topic: logistics/charges-finance
status: draft
applies-to: ["ocean container freight, carrier practice varies"]
last-updated: 2026-12-10
tags: [logistics, freight, surcharges, thc, baf, caf, isps, demurrage]
---

# Ocean freight and surcharges catalog

## Summary
**TL;DR:** An ocean quotation is the base freight plus surcharges and local charges. Surcharges recover costs such as fuel, currency swings, terminal handling and security. The names are common across carriers, but amounts, units and whether they are inside the rate differ by carrier and trade lane.
**Use this when:** comparing two ocean quotations, decoding an invoice line, or building a landed-cost estimate.
**Not this doc:** who pays each line under an Incoterms rule → [who-pays-under-each-incoterm.md](who-pays-under-each-incoterm.md); the deposit and its refund → [container-deposit.md](../container-operations/container-deposit.md).

## Scope
Common charge types for FCL ocean freight. Amounts are deliberately absent: carriers publish and change them in their own tariffs. Every row is carrier-specific practice unless stated, and each description is general industry usage.

## Catalog

### Freight and surcharges added to the sea leg
| Abbreviation | Full name (Vietnamese) | What it recovers | Usually charged | Notes |
|---|---|---|---|---|
| Ocean freight (O/F) | Cước biển | Moving the container port to port | Per container, by size and type | The "base rate" (basic ocean freight, quoted in USD) ✅[^3] |
| BAF / FAF | Bunker (fuel) adjustment factor (phụ phí nhiên liệu) | Fuel cost changes on the lane | Per container ✅[^3]; follows fuel cost, for example the price of 0.5% sulphur fuel ✅[^2] | A separate emergency bunker surcharge can cover sudden fuel spikes ✅[^3] |
| CAF | Currency adjustment factor (phụ phí biến động tỷ giá) | Exchange-rate movement between the currency the carrier earns and costs in | Percentage of base rate ✅[^4] | Carriers bill mostly in USD, so it offsets exchange-rate risk ✅[^3]; Maersk lists export and import currency adjustment factors ✅[^2] |
| PSS | Peak season surcharge (phụ phí mùa cao điểm) | Extra demand and equipment cost in busy months | Per container, for a period ✅[^4] | Maersk lists it as a seasonal fee for high-volume periods in certain trades ✅[^2] |
| GRI | General rate increase (tăng giá chung) | Carrier-wide rate rise on a lane | Per container | Usually announced with notice ✅[^4] |
| ECA / low-sulphur | Emission control area surcharge (phụ phí khu vực kiểm soát khí thải) | Cleaner fuel in controlled sea areas | Basis varies by carrier | Maersk covers it in a low-sulphur surcharge for ships crossing emission control areas ✅[^2] |
| WRS | War risk surcharge (phụ phí rủi ro chiến tranh) | Extra cost or insurance on risky routes | Basis varies by carrier | Maersk calls it an emergency risk surcharge for dangerous regions ✅[^2] |

### Local charges at origin and destination
| Abbreviation | Full name (Vietnamese) | What it pays for | Where charged | Notes |
|---|---|---|---|---|
| THC / OTHC / DTHC | Terminal handling charge, origin or destination (phụ phí xếp dỡ tại cảng) | Moving the container between ship and yard | Origin port and destination port | Per container, in the local currency of the port country ✅[^3]; Maersk lists origin and destination handling services ✅[^2] |
| ISPS / security | Security surcharge under the International Ship and Port Facility Security Code (phụ phí an ninh cảng) | Port and ship security compliance | Origin, destination or both | Maersk lists port security services for export and import that keep the port compliant with the Code ✅[^2]; the Code is mandatory under chapter XI-2 of the International Convention for the Safety of Life at Sea (SOLAS) and does not itself say who pays ✅[^6] |
| Documentation fee / B/L fee | Phí chứng từ / phí vận đơn | Issuing the bill of lading and handling documents | Origin (bill issue) and destination (release) | Bill of lading fee is charged per bill, whatever the number of containers ✅[^3]; Maersk lists an origin documentation fee for the bill ✅[^2] |
| Seal fee | Phí niêm chì | Container seal | Origin | ⚠️ unverified |
| Telex / release fee | Phí điện giao hàng | Releasing cargo by telex instead of original bills | The line or forwarder issuing the release | Admin fee paid by the customer who requests the release ✅[^5] |
| D/O fee | Phí lệnh giao hàng | Issuing the delivery order | Destination | Maersk lists a destination documentation fee covering the delivery order ✅[^2]; per bill of lading ⚠️ unverified |
| CIC / equipment imbalance | Container imbalance charge (phụ phí mất cân bằng vỏ) | Moving empties to where they are needed | Imbalanced lanes | Recovers repositioning of empty containers ✅[^4] |
| Cleaning fee | Phí vệ sinh container | Cleaning a returned container | Destination | Recovered from the consignee for a dirty empty container ✅[^7]; whether it is taken from the deposit is carrier-specific ⚠️ unverified |

### Time-based charges (after free time)
| Abbreviation | Full name | Trigger | Link |
|---|---|---|---|
| DEM | Demurrage (phí lưu container tại bãi) | Container stays in the terminal beyond free time | [container-deposit.md](../container-operations/container-deposit.md) |
| DET | Detention (phí lưu vỏ) | Container kept outside the terminal beyond free time | Same doc |
| Storage | Terminal storage (phí lưu bãi) | Cargo or container held in the yard after the terminal's free days | Terminal, not carrier ⚠️ unverified |

Demurrage and detention exist to push merchants to return containers quickly, since the cost of container use is already inside freight ✅[^1].

### Deposit (not a charge)
A container deposit is refundable security, not a cost; see [container-deposit.md](../container-operations/container-deposit.md).

## Lookup notes
- Two quotes with the same base rate but different handling of origin and destination THC are not comparable until both are expressed as an "all-in" total ⚠️ unverified.
- "All-in" means surcharges are inside the rate; "plus surcharges" means they are added on the invoice. Ask which one a quote is. Illustrative: "USD (United States dollars) 1,500 all-in" and "USD 1,200 plus BAF USD 200 plus THC USD 100" are the same total, but only the second shows the lines.
- The same surcharge can be quoted per container, per TEU (twenty-foot equivalent unit) or per bill of lading; check the unit before multiplying.
- Free time, demurrage and detention are criticized by the International Federation of Freight Forwarders Associations (FIATA) as unreasonable when delays are not the merchant's fault ✅[^1].

## Takeaways
- Convert every quote to one total for the same scope (origin to destination, same Incoterms) before comparing. [rule-candidate]
- Read the unit of each line: per container, per TEU, per bill of lading, or percentage. [rule-candidate]

## Verification status
- Verified: 24 claims (✅) · Unverified: 5 claims (⚠️) · Last verified: 2026-12-10

## References
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — United Nations Conference on Trade and Development (UNCTAD), living (read 2026-12-10). Backs: Time-based charges purpose, FIATA criticism. [^1]
- [Surcharge definition](https://www.maersk.com/support/glossaries/surcharge-definition) — Maersk, living (read 2026-12-10). Backs: BAF, PSS, THC, ISPS port security, documentation, low-sulphur, emergency risk and currency adjustment lines (one carrier's tariff wording; it states no units or currency). [^2]
- [What are common freight surcharges and accessorial fees in container shipping?](https://www.marineinsight.com/what-are-common-freight-surcharges-and-accessorial-fees-in-container-shipping/) — Marine Insight, living (read 2026-12-10). Backs: base freight, BAF, OTHC, DTHC, B/L fee, CAF basis and currency. [^3]
- [Freight surcharges decoded: BAF, CAF, PSS guide](https://cargolinked.com/guides/freight-surcharges-decoded-baf-caf-pss-guide) — CargoLinked, living (read 2026-12-10; forwarder guide, lowest-ranked source here). Backs: CAF percentage, PSS, GRI, CIC. [^4]
- [Telex release fee](https://www.xeneta.com/shipping-terms/telex-release-fee) — Xeneta, living (read 2026-12-10). Backs: telex release fee. [^5]
- [SOLAS XI-2 and the ISPS Code](https://www.imo.org/en/ourwork/security/pages/solas-xi-2%20isps%20code.aspx) — International Maritime Organization (IMO), living (read 2026-12-10). Backs: the Code's status and scope. [^6]
- [Container cleaning fee](https://www.xeneta.com/shipping-terms/container-cleaning-fee) — Xeneta, living (read 2026-12-10). Backs: cleaning fee charged to the consignee. [^7]

## Related
- [who-pays-under-each-incoterm.md](who-pays-under-each-incoterm.md)
- [invoicing-and-local-charges-flow.md](invoicing-and-local-charges-flow.md)
- [container-deposit.md](../container-operations/container-deposit.md)
- [glossary.md](../glossary.md)

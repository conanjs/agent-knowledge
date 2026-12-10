---
schema: knowledge-doc/v1
type: reference
topic: logistics/container-operations
status: draft
applies-to: ["ISO 6346 container identification, ocean freight"]
last-updated: 2026-12-10
tags: [logistics, container, iso-6346, check-digit, teu]
---

# Container types, sizes and ISO 6346 coding

## Summary
**TL;DR:** Every freight container marked under ISO 6346 carries an 11-character identity (3-letter owner code, 1 category letter, 6-digit serial, 1 check digit) defined by ISO 6346, plus a 4-character size-type code. The check digit lets anyone detect a mistyped number.
**Use this when:** reading a booking, bill of lading or gate receipt, validating a container number, or choosing a container type for cargo.
**Not this doc:** who pays when a container is kept too long → [demurrage-detention-and-free-time.md](demurrage-detention-and-free-time.md); how cargo is packed into it → [fcl-lcl-and-cfs-stuffing.md](fcl-lcl-and-cfs-stuffing.md).

## Scope
Common ocean container types (container "loại container", cont) and the structure of the ISO 6346 identification number (số container). It covers the owner/serial/check-digit rule and one worked check-digit calculation. It does not list every ISO type code or the BIC (Bureau International des Containers) registry of owners.

## Catalog

### Identification number (CSQU 305438 3)
| Part | Length | Meaning | Example |
|---|---|---|---|
| Owner code | 3 letters | Registered owner or operator prefix; BIC keeps the register ✅[^1] | `CSQ` |
| Equipment category | 1 letter | `U` freight container, `J` detachable equipment, `Z` trailer or chassis ✅[^2] | `U` |
| Serial number | 6 digits | Assigned by the owner | `305438` |
| Check digit | 1 digit | Detects a recording or typing error in the first 10 characters ✅[^1] | `3` |

### Check-digit algorithm
1. Give each letter a value: A=10, B=12, C=13 and so on, skipping 11, 22 and 33 (multiples of 11). Digits keep their value. ✅[^2]
2. Multiply the value at position n (n = 0 for the first character) by 2 to the power n. ✅[^2]
3. Add the ten products, divide by 11; the remainder is the check digit, and a remainder of 10 becomes 0. ✅[^2]

### Worked example: CSQU3054383
| Position | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Character | C | S | Q | U | 3 | 0 | 5 | 4 | 3 | 8 |
| Value | 13 | 30 | 28 | 32 | 3 | 0 | 5 | 4 | 3 | 8 |
| Weight (2^n) | 1 | 2 | 4 | 8 | 16 | 32 | 64 | 128 | 256 | 512 |
| Product | 13 | 60 | 112 | 256 | 48 | 0 | 320 | 512 | 768 | 4096 |

Sum = 6185; 6185 = 11 × 562 + 3, so the check digit is 3 and the full number `CSQU3054383` is valid. The sum was also recomputed with a short script on 2026-12-10. ✅[^2] (The number is the example used by the cited page; it is not claimed to be a real, in-service container.)

### Reading the size-type code
BIC (the register of container owner codes) explains the four characters: the first is the length (`2` = 20 ft, `4` = 40 ft, `5` = 45 ft), the second is the height (`2` = 8 ft 6 in, `5` = 9 ft 6 in, "high cube"), and the last two name the type group (`G1` general purpose, `R1` refrigerated, `U1` open top, `P1` platform, and a `T` group for tanks). ✅[^3] So `45G1` is a 40 ft high cube, not a 45 ft box: the `4` is the length and the `5` is the height. ✅[^3]

### Common types and sizes (typical values)
| Type (Vietnamese) | Typical size code | Use | Notes |
|---|---|---|---|
| 20' dry / general purpose (cont khô 20) | `22G1` | Dense cargo, 1 TEU | TEU = twenty-foot equivalent unit, the counting unit; Maersk calls the 20' box 1 TEU and the 40' box 1 FFE (forty-foot equivalent, so 2 TEU) ✅[^4]; about 33 m³ inside ✅[^5] |
| 40' dry (cont khô 40) | `42G1` | General cargo | Standard height 8'6" ✅[^3]; about 67 m³ ✅[^5] |
| 40' high cube (HC, cont cao 40) | `45G1` | Light, bulky cargo | 9'6" high ✅[^3]; about 76 m³ ✅[^5] |
| 20' reefer / 40' high-cube reefer (cont lạnh) | `22R1` / `45R1` | Chilled or frozen cargo | Needs power at terminal and vessel; Maersk's tariff lists reefer electricity as a separate line ✅[^6] |
| Open top (cont mở nóc) | `22U1` | Over-height cargo loaded from above | `U1` is the open-top group ✅[^3] |
| Flat rack / platform (cont khung) | `22P1` | Heavy or out-of-gauge cargo | `P1` is the platform group on the BIC page ✅[^3]; the digit for a flat rack with folding ends was not checked |
| Tank (cont bồn) | `22T0` | Bulk liquids | The `T` group is tanks ✅[^3]; ⚠️ unverified: the last digit (`0` here) varies by tank design and was not checked

## Lookup notes
- The identity number and the size-type code are two different things: `CSQU3054383` names one box; `22G1` names its kind.
- A wrong check digit means a typo somewhere in the first 10 characters, not that the container is fake. A right check digit does not prove the box exists, because the calculation only uses the ten characters themselves. ✅[^2]
- The fourth letter `U` is common in practice because it is the category for freight containers. ✅[^2]
- Carrier tariffs price by type and size, so a mislabelled size changes deposit and delay-charge amounts: ONE's Vietnam deposit tariff asks VND 2,000,000 for a 20' dry and VND 4,000,000 for a 40' dry when un-stuffing at the port yard. ✅[^7] The same tariff groups 40' dry, 40' HC and 45' HC in one column, so 40' versus 40' HC does not change that deposit.

## Takeaways
- Validate a container number by its check digit before filing a booking or customs declaration. [rule-candidate]
- Quote container type with its size code (`42G1`), not only "40 feet". [rule-candidate]

## Verification status
- Verified: 22 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-10

## References
- [BIC codes](https://www.bic-code.org/bic-codes/) — Bureau International des Containers, living. Backs: Identification number (owner code, check digit). [^1]
- [ISO 6346](https://en.wikipedia.org/wiki/ISO_6346) — Wikipedia, living. Backs: category letters, check-digit algorithm, worked example (a rank-5 summary of the ISO standard; the standard itself was not read). [^2]
- [BIC size and type codes](https://bic-code.org/size-type-code/) — Bureau International des Containers, living. Backs: Reading the size-type code, Common types. [^3]
- [A guide to shipping container sizes and types](https://www.maersk.com/logistics-explained/transportation-and-freight/2023/08/28/freight-container) — Maersk, 2023. Backs: TEU/FFE counting, container kinds. [^4]
- [Our fleet: equipment specifications](https://www.maersk.com/~/media_sc9/maersk/local-information/files/africa/south-africa/important-information/container-type-and-sizes/dry-equipment-specifications-updated.pdf) — Maersk, 2014 file. Backs: dimensions and volumes. [^5]
- [Shipping to and from Vietnam: import](https://www.maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Backs: reefer electricity line. [^6]
- [Vietnam container deposit tariff](https://cms-resources-vn.one-line.com/sites/vietnam/files/2026-04/Container%20deposit%20tariff%20wef%2001%20Apr%202026%20%28final%29.pdf) — Ocean Network Express (Vietnam), 2026-04-01. Backs: deposit by size. [^7]

[^1]: Fetched 2026-12-10.
[^2]: Fetched 2026-12-10; sum recomputed by script.
[^3]: Read 2026-12-10; the page states the length, height and type letters; the reading of `45G1` is an inference from those rules.
[^4]: Read 2026-12-10; the page uses "1 TEU" for the 20' box and "1 FFE" for the 40' box without defining them.
[^5]: Read 2026-12-10 (PDF text extracted locally); Maersk fleet specification sheet, file dated 2014, so figures are nominal.
[^6]: Read 2026-12-10; Maersk Vietnam import page, reefer demurrage line.
[^7]: Read 2026-12-10 (PDF text extracted locally); tariff effective 2026-04-01, Ho Chi Minh and Cai Mep section.

## Related
- [container-deposit.md](container-deposit.md)
- [../glossary.md](../glossary.md)

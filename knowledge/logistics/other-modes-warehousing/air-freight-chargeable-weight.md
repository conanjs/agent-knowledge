---
schema: knowledge-doc/v1
type: concept
topic: logistics/other-modes-warehousing
status: draft
applies-to: ["IATA-style air cargo; the 6000 divisor is the common standard, some carriers differ"]
last-updated: 2026-12-10
tags: [logistics, air-freight, awb, chargeable-weight, volumetric]
---

# Air freight: the air waybill and chargeable weight

## Summary
**TL;DR:** Air cargo (rules of the International Air Transport Association, IATA) moves on an air waybill (AWB), a non-negotiable contract of carriage. The price is based on chargeable weight: the larger of the real weight and the volume converted to a weight.
**Use this when:** quoting or checking an air freight cost, or reading an AWB number.
**Not this doc:** sea-freight documents → category 3 in [../taxonomy.md](../taxonomy.md).

## Problem
Aircraft hold is limited by space as well as by weight. A box of pillows weighs little but fills a lot of the aircraft. If freight were charged only on scale weight, light bulky cargo would be undercharged, so the airline charges for the space it blocks.

## Mental model
**Analogy:** a suitcase on a budget airline for a fixed-size bin: you pay for the larger of what it weighs and the space it takes.
**Artifact:**
```
volumetric kg = (L x W x H in cm x pieces) / 6000
chargeable kg = max(actual kg, volumetric kg), rounded up under the rule taught in the ASEAN slides cited below (to the next 0.5 kg when the fraction is up to 0.5, else to the next full kg)
freight       = chargeable kg x rate per kg
```

## How it works
1. The AWB is the contract between shipper and airline, and its electronic form (e-AWB) removes the paper original under the IATA multilateral agreement ✅[^1].
2. The AWB number has 11 digits: a 3-digit airline prefix, a hyphen, a 7-digit serial number and 1 check digit ✅[^2]. The check digit is the remainder of the serial number divided by 7 ✅[^3]; IATA's own sample number 020-95947655 fits this (9,594,765 divided by 7 leaves 5) ✅[^2].
3. The forwarder (a consolidator) often issues a house AWB (HAWB) to the shipper and the airline issues or accepts a master AWB (MAWB), as with sea master and house bills; the house bill typically carries the forwarder's own terms and the shipper on it is typically not a direct party to the master contract ✅[^3].
4. The common divisor is 6000 cubic centimetres per kg (1 m3 = 166.67 kg): the IATA Cargo Tariff rules charge consignments on volume when the average is more than 6000 cm3 per kg ✅[^4]. Some carriers use other values, for example 5000, so read the quote ✅[^5].
5. Rates fall as weight breaks rise: a minimum charge (M), a normal rate (N) for most countries below 45 kg, then quantity rates such as Q45 and Q100, each with a lower per-kg rate, so the chargeable weight can pick a cheaper band ✅[^4].

## Worked example
Illustrative. 5 cartons, each 60 x 50 x 40 cm, each 18 kg.
- Actual weight = 5 x 18 = 90 kg.
- Volume = 60 x 50 x 40 x 5 = 600,000 cm3; volumetric = 600,000 / 6000 = 100 kg.
- Chargeable = max(90, 100) = 100 kg.
- Rate USD 3.20 per kg gives freight USD 320.00 (surcharges for fuel and security are separate).
- AWB number example (made up): 123-1234567 plus check digit. 1,234,567 divided by 7 leaves remainder 5, so the full number is 123-12345675.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Fraction above half a kilogram | Rounded to the next full kilogram (25.665 kg becomes 26.0 kg); a fraction of 0.1 to 0.4 goes to the next 0.5 kg and exactly 0.5 stays | IATA tariff rounding rule as taught in the Association of Southeast Asian Nations (ASEAN) training material ✅[^4]; other carriers may round differently |
| Dense cargo (machine parts) | Actual weight is charged | Actual exceeds volumetric |
| Dangerous goods | Special declaration and acceptance ⚠️ unverified | Air uses its own rulebook, the IATA Dangerous Goods Regulations (air transport) ✅[^6], while the sea rulebook is the IMDG Code ✅[^7] |
| Cargo not stackable | Charged as if the full height is used | Space blocked ⚠️ unverified |
| Transit through a hub | Same AWB, two flights | Interline carriage ⚠️ unverified |

## Takeaways
- Compute both weights before quoting air freight priced by chargeable weight. [rule-candidate]
- Check the divisor in the carrier's rules; it changes the result. [rule-candidate]

## Verification status
- Verified: 11 claims (✅) · Unverified: 3 claims (⚠️) · Last verified: 2026-12-10

## References
- [Electronic air waybill (e-AWB)](https://www.iata.org/en/programs/cargo/e/eawb/) — IATA, living (read 2026-12-10). Backs: How it works 1 (the AWB is the contract between shipper and airline; e-AWB removes the paper original under the multilateral agreement, Resolution 672). [^1]
- [PAWB functional specifications v1.0](https://www.iata.org/contentassets/15ee3a255dc447b886d9a7e91fa65dbe/iata-pawb-functionalspecs-v1.0.pdf) — IATA, undated (read 2026-12-10; PDF text extracted by script). Backs: How it works 2 (prefix, 7-digit serial, check digit; sample number 020-95947655). [^2]
- [Air waybill](https://en.wikipedia.org/wiki/Air_waybill) — Wikipedia, living (read 2026-12-10; Rank 5, used because the IATA page naming the modulus-7 rule was not reachable). Backs: How it works 2-3 (check digit by division by 7; house versus master AWB). [^3]
- [Air Freight C5: Calculation of Air Freight (trainer slides)](https://asean.org/wp-content/uploads/2023/02/Air-Freight-C5.-Calculation-of-Air-Freight-PPT-Trainer-V2.pdf) — ASEAN Secretariat, 2023 (read 2026-12-10; PDF text extracted by script). It quotes IATA TACT (The Air Cargo Tariff) 3.9.4 (6000 cm3 per kg) and the rounding and weight-break rules. Backs: How it works 4-5, Edge cases (rounding). [^4]
- [Air cargo chargeable weight](https://www.maersk.com/logistics-explained/transportation-and-freight/2025/03/10/air-cargo-chargeable-weight) — Maersk, 2025 (read 2026-12-10). Backs: How it works 4 (6000 divisor, some carriers use 5000). [^5]
- [IATA Dangerous Goods Regulations](https://www.iata.org/en/publications/dgr/) — IATA, living (read 2026-12-10). Backs: Edge cases (air dangerous goods rulebook). [^6]
- [International Maritime Dangerous Goods (IMDG) Code](https://www.imo.org/en/ourwork/safety/pages/dangerousgoods-default.aspx) — International Maritime Organization, living (read 2026-12-10). Backs: Edge cases (sea rulebook). [^7]

## Related
- [road-rail-and-multimodal.md](road-rail-and-multimodal.md)
- [../glossary.md](../glossary.md)

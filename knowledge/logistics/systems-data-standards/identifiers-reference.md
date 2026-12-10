---
schema: knowledge-doc/v1
type: reference
topic: logistics/systems-data-standards
status: draft
applies-to: ["any"]
last-updated: 2026-12-10
tags: [logistics, identifiers, iso-6346, unlocode, imo, hs]
---

# Logistics identifiers: formats and who issues them

## Summary
**TL;DR:** Each object in a shipment has an identifier with its own format and issuer: container, bill of lading, booking, vessel, place, goods and trader. Mixing them up is a common source of wrong lookups.
**Use this when:** a system field asks for "reference number" and you need to know which of several numbers it means.
**Not this doc:** messages that carry them → [edi-messages-vs-apis.md](edi-messages-vs-apis.md).

## Scope
Identifiers that recur across sea, air and customs flows. Analogy: they are like different ID cards (passport, driving licence, library card): each has its own format and issuing office, and showing the wrong one at a counter gets you refused. Example: a booking number typed into a container-number field returns no result. Rows with the warning marker are general knowledge. The container and IMO check-digit examples were recomputed by script on 2026-12-10 and match the worked examples published for them (see References).

## Catalog
| Identifier | Format | Issued by | Example (illustrative) |
|---|---|---|---|
| Container number (International Organization for Standardization standard ISO 6346) ✅[^3][^4] | 3-letter owner code + category letter (U freight container; J for detachable equipment, Z for trailers and chassis) + 6-digit serial + 1 check digit | Owner code registered with the Bureau International des Containers (BIC) in Paris ✅[^4]; serial chosen by the owner or operator ✅[^3] | CSQU3054383 |
| Bill of lading (B/L) number ⚠️ unverified | Free format, often carrier prefix + digits | Carrier or forwarder | ABCD123456789 |
| Booking number ⚠️ unverified | Free format | Carrier | 123456789 |
| Air waybill number ✅[^5] (worked check digit in [air-freight-chargeable-weight.md](../other-modes-warehousing/air-freight-chargeable-weight.md)) | 3-digit airline prefix + 7-digit serial + check digit (serial mod 7) | Airline (prefix assigned by IATA) | 123-12345675 |
| IMO number ✅[^6] | Letters IMO plus 7 digits: a 6-digit sequential number and a check digit | International Maritime Organization scheme; numbers are issued by S&P Global free of charge | 9074729 |
| United Nations Code for Trade and Transport Locations (UN/LOCODE) ✅[^7] | 2-letter country (ISO 3166-1 alpha-2) + 3-character place (letters; digits 2 to 9 only when letters run out) | United Nations Centre for Trade Facilitation and Electronic Business (UN/CEFACT, part of the UN Economic Commission for Europe), Recommendation 16 | VNSGN, SGSIN, NLRTM |
| HS code ✅[^2][^8] | 6 digits international; national tariffs add digits (the EU makes 8; up to 10 elsewhere ⚠️ unverified) | World Customs Organization (6-digit part) | 6109.10 |
| UN number (dangerous goods) ✅[^9] | 4 digits, written with the prefix UN | United Nations | UN 1203 |
| Trader identifier | Country-specific: EU Economic Operators Registration and Identification number (EORI) (2-letter country code + an identifier of up to 15 letters or digits) ✅[^10]; Vietnam tax code (10 or 13 digits; a Vietnam example, rules may have changed) and US importer-of-record number ⚠️ unverified | Customs or tax authority | shape only |
| Customs declaration number | National format | Customs authority | National |

## Lookup notes
- **Container check digit:** each of the 10 characters before it gets a value (digits as themselves, letters A=10 upward skipping multiples of 11), is multiplied by 2 to the power of its position counted from 0, and the sum mod 11 is the check digit (a remainder of 10 becomes 0) ✅[^4]. The full worked run for CSQU305438 (sum 6185, 6185 mod 11 = 3, so CSQU3054383) is kept in [container-types-and-iso-6346.md](../container-operations/container-types-and-iso-6346.md), the canonical copy (KB-8). A wrong digit reveals a typing error. The BIC page confirms the check digit is calculated from the owner code and serial number ✅[^3].
- **IMO check digit** (worked) for 907472: multiply by 7, 6, 5, 4, 3, 2 and add: 63 + 0 + 35 + 16 + 21 + 4 = 139; the last digit, 9, is the check digit ✅[^11]. IMO states that the integrity of an IMO number can be verified with its check digit ✅[^6].
- A UN/LOCODE is often shown with a space between country and place (VN SGN) and the space can be dropped in practice (VNSGN); a separate one-character function attribute marks what the place has: for example 1 port, 2 rail terminal, 3 road terminal, 4 airport (further codes exist) ✅[^7].
- An IMO number follows the hull for life: it does not change when the ship changes owner, name or flag, and is never reused ✅[^6].
- A B/L number is not the booking number; one booking can lead to several B/Ls, and a master B/L can map to many house B/Ls ⚠️ unverified.

## Takeaways
- Quote the identifier type with the value ("container no.", "B/L no."), never just "reference". [rule-candidate]
- Validate container and IMO numbers by their check digit before sending. [rule-candidate]

## Verification status
- Verified: 15 claims (✅) · Unverified: 5 claims (⚠️) · Last verified: 2026-12-10

## References
- [What is the Harmonized System](https://www.wcoomd.org/en/topics/nomenclature/overview/what-is-the-harmonized-system.aspx) — World Customs Organization, living (read 2026-12-10). Backs: HS code row (six-digit code). [^2]
- [Container Check Digit Calculator and container identification](https://www.bic-code.org/check-digit-calculator/) — Bureau International des Containers (BIC), living (read 2026-12-10). Backs: container number row (owner prefix, category letters U, J, Z, six-digit serial, check digit). [^3]
- [ISO 6346](https://en.wikipedia.org/wiki/ISO_6346) — Wikipedia, living (read 2026-12-10; Rank 5, used because the ISO standard is paid and the BIC page does not give the formula). Backs: check-digit method and the CSQU305438 example, BIC as owner-code register. [^4]
- [PAWB functional specifications v1.0](https://www.iata.org/contentassets/15ee3a255dc447b886d9a7e91fa65dbe/iata-pawb-functionalspecs-v1.0.pdf) — IATA, undated (read 2026-12-10; PDF text extracted by script). Backs: air waybill row (prefix, hyphen, 7-digit serial, check digit). [^5]
- [IMO Ship Number and Extension FAQs](https://wwwcdn.imo.org/localresources/en/OurWork/IIIS/Documents/IMO%20Ship%20Number%20&%20Extension%20FAQs.pdf) — S&P Global, hosted by the International Maritime Organization, 2022 (read 2026-12-10; PDF text extracted by script). Backs: IMO number row and lookup note (format, check digit, free issue by S&P Global, number stays for life). [^6]
- [Recommendation No. 16: UN/LOCODE](https://vocab-locode-40898c.opensource.unicc.org/recommendation16) — UN/CEFACT, 4th edition, 2020 (read 2026-12-10, on the UN-hosted vocabulary site because unece.org returned HTTP 403). Backs: UN/LOCODE row and lookup note (structure, function codes). [^7]
- [Combined Nomenclature](https://taxation-customs.ec.europa.eu/customs/calculation-customs-duties/customs-tariff/combined-nomenclature_en) — European Commission, Taxation and Customs Union, living (read 2026-12-10). Backs: HS code row (EU adds two digits for 8-digit CN). [^8]
- [49 CFR 172.101, Hazardous materials table](https://www.law.cornell.edu/cfr/text/49/172.101) — US Code of Federal Regulations, living (read 2026-12-10; first 100,000 of 216,446 characters). Backs: UN number row (UN prefix plus four digits). [^9]
- [Economic Operators Registration and Identification number (EORI)](https://taxation-customs.ec.europa.eu/customs/customs-procedure-imports-and-exports/customs-operations/economic-operators-registration-and-identification-number-eori_en) — European Commission, Taxation and Customs Union, living (read 2026-12-10). Backs: trader identifier row (EORI structure). [^10]
- [IMO number](https://en.wikipedia.org/wiki/IMO_number) — Wikipedia, living (read 2026-12-10; Rank 5, used because the IMO FAQ names the check digit but not the weights). Backs: lookup note (weights 7 to 2, example 9074729). [^11]

## Related
- [edi-messages-vs-apis.md](edi-messages-vs-apis.md)
- [../customs-compliance/hs-classification.md](../customs-compliance/hs-classification.md)

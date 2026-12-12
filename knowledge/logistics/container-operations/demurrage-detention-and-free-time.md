---
schema: knowledge-doc/v1
type: concept
topic: logistics/container-operations
status: draft
applies-to: ["ocean import and export; carrier tariffs; US FMC rule as regulatory example"]
last-updated: 2026-12-10
tags: [logistics, demurrage, detention, free-time, storage, combined-dd, fmc]
---

# Demurrage, detention, storage and free time

## Summary
**TL;DR:** Demurrage (phí lưu container tại bãi/cảng) is charged while a container sits inside the terminal past free time; detention (phí lưu vỏ container) while it is outside the terminal, or not yet returned empty. Storage is compensation for using port, terminal or depot space beyond free time; some carriers invoice it separately, and Maersk's Vietnam demurrage already includes terminal storage. Free time is the grace period, usually counted in calendar days and set by the carrier's tariff or contract.
**Use this when:** reading a carrier tariff or invoice, planning pickup and empty return dates, or checking whether a late bill is payable.
**Not this doc:** the refundable security taken before release → [container-deposit.md](container-deposit.md); who moves the box → [merchant-vs-carrier-haulage-and-empty-return.md](merchant-vs-carrier-haulage-and-empty-return.md).

## Problem
After arrival, a container runs a clock. Three different charges (demurrage, detention, storage) are often called "lưu cont" or "late fees", and a combined clock exists too. Without knowing which clock runs where, a consignee cannot tell whose invoice it is, when each stops, or how to dispute it.

## Mental model
**Analogy:** car parking. Demurrage is the car park's overstay fee (box inside the terminal); detention is a rental car company's late-return fee (box taken out, not yet returned); storage is the warehouse's own rent for the goods; free time is the grace minutes printed on the ticket.
**Artifact:**
```
vessel discharge ──[demurrage clock: inside terminal]──► gate-out ──[detention clock: outside]──► empty gate-in
   day 1 = free days then tiered rate                     day 1 = free days then tiered rate
Combined D&D: ONE clock from discharge to empty gate-in
```

## How it works
1. A merchant is the carrier's customer for the box; free time is agreed between the two and counted in calendar days, so weekends and holidays count. ✅[^1]
2. Demurrage (in Maersk's Vietnam import tariff): the container is inside the port or terminal; it starts when the full container is discharged and stops when it is gated out. ✅[^1]
3. Detention (same tariff): starts when the full container is gated out and stops when the empty is gated in at the agreed place. ✅[^1]
4. Free time is a grace window within which neither charge applies; its purpose is to let the merchant pick up, unload and return an import container. ✅[^2]
5. After free time, charges are per container per day, often in tiers that rise with the number of days, and depend on type and size (a 40' costs about twice a 20' in the cited tariff). ✅[^1]
6. Storage is compensation for using port, terminal or depot facilities beyond the agreed free time, for carrier-supplied and merchant-supplied boxes alike; whether the carrier invoices it separately depends on the country. ✅[^5] In Maersk's Vietnam import tariff the demurrage rate already includes terminal storage cost. ✅[^1] Storage is therefore a carrier charge where the carrier bills it.
7. Combined D&D is one charge for the whole time a box is held inside and outside the terminal, port or depot; for imports Maersk starts it at discharge from the vessel and stops it when the empty is gated in. ✅[^5] The two-clock model above is the "separate" form, which Maersk's Vietnam import page uses. ✅[^1] Maersk says its website shows, country by country, whether charges are separate or combined, so the form is a local tariff choice. ✅[^5]
8. In the cited carrier's process, a merchant whose free time has expired pays the computed charge first and then files an online extension request. ✅[^1]

### Regulatory context
- The UN trade body UNCTAD defines demurrage as a charge for keeping a container inside the terminal after free time, and detention as the same for keeping it outside the terminal or depot. ✅[^2]
- In the United States, the Federal Maritime Commission (FMC) rule (46 CFR part 541) covers carriers and marine terminal operators. As published in 2024, section 541.4 limited invoices to the contracting party or the consignee and barred billing several parties at once. ✅[^3] That section no longer applies, see the court bullet below.
- A billing party has 30 calendar days from when the charge was last incurred to invoice; if it misses that window, the billed party is not required to pay. ✅[^4] A non-vessel-operating carrier (NVOCC) counts its 30 days from the date of the invoice it received. ✅[^3]
- A billed party has at least 30 days to request mitigation, refund or waiver, and the billing party must try to resolve it within 30 days. ✅[^3]
- An invoice that omits required information need not be paid. ✅[^3]
- On 2025-09-23 the US Court of Appeals for the D.C. Circuit, on an appeal by the World Shipping Council, set aside section 541.4 (who may be invoiced); the FMC says the rest of the rule, including the invoice-content requirements and the 30-day deadline, stays in force. ✅[^6] A law-firm note adds that the court found the FMC's reasoning inadequate and inconsistent, held 541.4 severable, and left the question of who may be invoiced open for new rulemaking. ✅[^7]
- In Vietnam, the cited sources show these charges set by carrier tariff and contract, not by a state price frame; the seaport price circular found covers handling and pilotage, not demurrage or detention. ⚠️ unverified: no Vietnamese statute on D&D was found; ask a local lawyer.

## Worked example
Illustrative rates copied in shape from a carrier's Vietnam import tariff for a 20' dry container, read 2026-12-10 (rates change; check the current tariff). ✅[^1] Demurrage: days 1-4 free, USD 14 for days 5-7, USD 23 for days 8-14. Detention: days 1-3 free, USD 14 for days 4-7, USD 23 for days 8-14. Maersk's page says demurrage starts on and includes the discharge day and detention starts on and includes the gate-out day, so the example counts each as day 1. ✅[^1] The page does not say whether the end day (gate-out for demurrage, empty gate-in for detention) is charged; the example charges it ⚠️ unverified (check the tariff).

| Event | Date | Day count |
|---|---|---|
| Discharge (Monday) | 2026-11-02 | Demurrage day 1 |
| Free demurrage ends | 2026-11-05 | Day 4 |
| Gate-out (Monday) | 2026-11-09 | Demurrage day 8; detention day 1 |
| Free detention ends | 2026-11-11 | Detention day 3 |
| Empty gate-in (Monday) | 2026-11-16 | Detention day 8 |

- Demurrage: 11-06 to 11-08 are days 5-7 (3 × USD 14 = 42) and 11-09 is day 8 (USD 23); total USD 65.
- Detention: 11-12 to 11-15 are days 4-7 (4 × USD 14 = 56) and 11-16 is day 8 (USD 23); total USD 79.
- Total USD 144 for a 14-day cycle. VAT may be added (the cited page says 5%, ✅[^1]).
- Under a combined 7-day allowance the clock would run 2026-11-02 to 2026-11-16 = 15 calendar days, so 15 - 7 = 8 charged days, against 9 charged days in the separate form (4 demurrage days + 5 detention days), because the separate form gives two free windows (4 + 3 = 7 days) and counts the gate-out day under both clocks. The money totals differ too, but a combined tariff has its own rates that this example does not have.
- Deadline check (US-style rule): if the last charged day is Mon 2026-11-16, the 30-day invoice window ends Wed 2026-12-16 (weekdays checked).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Shipper-owned container | No carrier D&D; settled with the terminal | The box is not the carrier's ✅[^1] |
| Free time already expired | Pay the computed charge first, then request extension | Carrier process ✅[^1] |
| Empty returned to a different place | Detention uses the return location's tariff | Tariff of the empty-return location ✅[^1] |
| Port closed or customs hold | Clock may still run | Depends on tariff force-majeure terms ⚠️ unverified |
| Late invoice (US rule) | Not payable | 30-day billing window ✅[^4] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Separate demurrage and detention | Each clock follows who controls the box | Two clocks to track |
| Combined D&D | One allowance, simpler | Delay at terminal eats time for return |

## Takeaways
- Track two clocks (terminal, then outside) unless the tariff says combined; write down the start and stop event of each. [rule-candidate]
- Dispute a charge within the invoice's stated window and keep gate-in/gate-out evidence. [rule-candidate]

## Verification status
- Verified: 26 claims (✅) · Unverified: 3 claims (⚠️) · Last verified: 2026-12-10

## References
- [Shipping to and from Vietnam: import](https://maersk.com/local-information/asia-pacific/vietnam/import) — Maersk, living. Backs: How it works 1-3, 5, 8; Worked example; Edge cases. [^1]
- [Demurrage and detention charges in container shipping](https://unctad.org/news/demurrage-and-detention-charges-container-shipping) — UNCTAD, living. Backs: How it works 4; Regulatory context. [^2]
- [FMC publishes final rule on detention and demurrage billing practices](https://www.fmc.gov/fmc-publishes-final-rule-on-detention-and-demurrage-billing-practices/) — US Federal Maritime Commission, 2024. Backs: Regulatory context. [^3]
- [46 CFR 541.7](https://www.law.cornell.edu/cfr/text/46/541.7) — Cornell Legal Information Institute (rule text), living. Backs: 30-day billing window. [^4]
- [Terms for Detention and Demurrage](https://terms.maersk.com/dnd) — Maersk, living. Carrier terms, rank 3. Backs: How it works 6-7. [^5]
- [U.S. Court of Appeals issues decision in case on demurrage and detention billing practices](https://www.fmc.gov/articles/u-s-court-of-appeals-issues-decision-in-case-on-demurrage-and-detention-billing-practices/) — US Federal Maritime Commission, 2025. Backs: Regulatory context (court decision). [^6]
- [D.C. Circuit vacates key provision of FMC's demurrage and detention rule](https://www.hklaw.com/en/insights/publications/2025/10/dc-circuit-vacates-key-provision-of-fmcs-demurrage-and-detention) — Holland & Knight (law firm), 2025-10. Backs: Regulatory context (reasoning, severability). [^7]

[^1]: Fetched 2026-12-10.
[^2]: Fetched 2026-12-10 (definitions and free time).
[^3]: Fetched 2026-12-10.
[^4]: Fetched 2026-12-10.
[^5]: Read 2026-12-10. The page does not say how free-time days are counted.
[^6]: Read 2026-12-10. The page gives the decision date as 2025-09-23 and the FMC's announcement as 2025-11-20; it names the appellant, not a case number.
[^7]: Read 2026-12-10. The note does not discuss section 541.7, so the 30-day claim rests on [^3] and [^4].

## Related
- [container-deposit.md](container-deposit.md)
- [merchant-vs-carrier-haulage-and-empty-return.md](merchant-vs-carrier-haulage-and-empty-return.md)
- [../glossary.md](../glossary.md)

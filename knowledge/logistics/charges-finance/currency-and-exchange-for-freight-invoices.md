---
schema: knowledge-doc/v1
type: concept
topic: logistics/charges-finance
status: draft
applies-to: ["freight invoices in a foreign currency"]
last-updated: 2026-12-10
tags: [logistics, currency, exchange-rate, caf, freight-invoice, customs-value]
---

# Currency and exchange rates on freight invoices

## Summary
**TL;DR:** Ocean freight is usually priced in United States dollars (USD), while local charges are priced in the local currency. The amount you actually pay depends on which exchange rate is applied and on which date, so the same invoice can cost different amounts under different rate rules.
**Use this when:** an invoice is in a currency you do not pay in, a carrier applies a currency adjustment factor, or a customs value needs a freight amount converted.
**Not this doc:** the charge definitions → [ocean-freight-and-surcharges.md](ocean-freight-and-surcharges.md); the invoice timing → [invoicing-and-local-charges-flow.md](invoicing-and-local-charges-flow.md).

## Problem
A buyer approves "USD 1,200 freight", then pays more in local currency than expected, because the carrier used a rate that was higher than the bank's or the date moved. Without knowing who sets the rate and when, small percentage gaps become a recurring dispute.

## Mental model
**Analogy:** buying a souvenir with a foreign price tag: the shop converts at its own counter rate on the day you pay, and may add a service margin. The price in the foreign currency is fixed; the home-currency price is not.
**Artifact:**
```
Invoice amount (USD)  ×  exchange rate (VND per USD)  =  amount to pay (VND)
(USD = United States dollar; VND = Vietnamese dong; figures illustrative)
        1,200         ×       25,000 (rate on the day)  =     30,000,000
```

## How it works
1. **Currency of each line.** The quote states a currency per line: ocean freight and many surcharges in USD, terminal handling and local fees in the local currency: base ocean freight is quoted in USD ✅[^3], the origin terminal handling charge is in the currency of the port country ✅[^3], and destination handling is usually local currency though some countries use USD ✅[^3].
2. **Rate source.** The invoice or contract states which rate is used: a bank's selling rate, a central-bank rate, or the carrier's own published rate. Carriers set their own source: Maersk in Costa Rica moved from central-bank publications to an average of buy and sell rates from a data provider ✅[^2]. If the invoice is silent, ask before paying.
3. **Rate date.** Carriers differ: Maersk's Taiwan page uses the rate on the date of the first invoice for the shipment and keeps it for later invoices, but converts import detention and demurrage invoices at the last available rate on the invoice creation date ✅[^1]; in Costa Rica the date is 7 days before the estimated departure (exports) or arrival (imports) ✅[^2]. A contract can instead choose the payment date. Each gives a different result when the market moves.
4. **Currency adjustment factor (CAF).** A surcharge, as a percentage of the base rate, that lets the carrier recover currency swings. Most carriers bill in USD, so the factor offsets the revenue risk from exchange swings ✅[^3]; it is typically a percentage of the base rate ✅[^4].
5. **Bank margin.** Paying a foreign-currency invoice through a bank adds a markup over the mid-market rate; Canada's consumer agency puts typical bank markups at about 1% to 4%, built into the rate rather than shown separately ✅[^5] (Canadian consumer data, an indication only). Some carriers add their own adjustment too: Maersk added a fixed 3% to its Costa Rica rate from 2024-02-15 ✅[^2].
6. **Customs value.** An importer also converts freight and insurance into local currency for customs value under the rate rule of the customs authority, which can differ from the rate on the carrier's invoice. The World Trade Organization (WTO) Customs Valuation Agreement says the rate must be one published by the importing country's competent authorities, and each member chooses the time of exportation or of importation ✅[^6]. Whether transport to the port of importation is included in the value is also left to each member's law ✅[^6]. Check the national customs rule.

## Worked example
Illustrative. A USD 1,200 freight invoice is issued on 2026-09-01 and paid on 2026-09-15.
- Rate on the invoice date: 25,000 VND per USD, giving 30,000,000 VND.
- Rate on the payment date: 25,400 VND per USD, giving 30,480,000 VND, a difference of 480,000 VND (1.6%).
- If the contract fixes "rate on invoice date", the buyer pays 30,000,000 VND on either day. If it says "payment date", the buyer bears the move.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Invoice in USD but contract in local currency | The two documents give different totals | Carriers' conversion rules differ by country and by invoice type ✅[^1][^2]; align them in writing |
| Quote with a CAF and a USD rate | The CAF is a carrier surcharge; the buyer's own conversion at payment is a separate effect | CAF covers the carrier's exchange risk ✅[^3]; the buyer's conversion cost depends on the rate and the bank ✅[^5] |
| Local charges invoiced in USD by a carrier | Buyer pays at the carrier's rate, which may differ from the bank rate | Maersk converts USD charges at its own rate of exchange, and in Costa Rica adds a fixed percentage ✅[^2]; invoicing-currency rules vary by country |
| Refund of a deposit | Refund is in the currency paid; conversion gain or loss falls on the payer | Rate at refund differs from the rate at payment ⚠️ unverified |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Fix the rate at invoice date | Predictable payable | Buyer cannot gain if the currency moves in its favour |
| Pay at the payment-date rate | Fair to both over time | Uncertain amount until payment |
| Pay in the invoice currency | No carrier-set rate | Need foreign-currency funds and bank fees |

## Takeaways
- Ask for rate source and rate date before approving a foreign-currency invoice. [rule-candidate]
- Fix the currency, rate and date in the sale contract or forwarder agreement. [rule-candidate]

## Verification status
- Verified: 16 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-10

## References
- [Payment, Taiwan](https://www.maersk.com/zh-tw/local-information/asia-pacific/taiwan-china/payment) — Maersk, living (read 2026-12-10). Backs: rate date on the first invoice, detention and demurrage rate. [^1]
- [Change in the rate of exchange applied to USD charges payable in local currency, Costa Rica](https://www.maersk.com/news/articles/2024/01/17/change-in-the-rate-of-exchange-roe-applied-to-usd-charges-payable-in-local-currency-crc) — Maersk, 2024-01-17 (read 2026-12-10). Backs: rate source, 7-day date, fixed 3% adjustment. [^2]
- [What are common freight surcharges and accessorial fees in container shipping?](https://www.marineinsight.com/what-are-common-freight-surcharges-and-accessorial-fees-in-container-shipping/) — Marine Insight, living (read 2026-12-10). Backs: line currencies, CAF purpose. [^3]
- [Freight surcharges decoded: BAF, CAF, PSS guide](https://cargolinked.com/guides/freight-surcharges-decoded-baf-caf-pss-guide) — CargoLinked, living (read 2026-12-10; forwarder guide, lowest-ranked source). Backs: CAF as a percentage of the base rate. [^4]
- [Currency conversion markup](https://www.canada.ca/en/financial-consumer-agency/programs/research/banking-fees/currency-conversion-markup.html) — Financial Consumer Agency of Canada, living (read 2026-12-10). Backs: bank markup of about 1% to 4%. [^5]
- [Agreement on Implementation of Article VII of the GATT 1994 (Customs Valuation)](https://www.wto.org/english/docs_e/legal_e/cv_e.htm) — World Trade Organization (WTO), 1994 (read 2026-12-10; Articles 8 and 9). Backs: customs-value currency rule. [^6]

## Related
- [ocean-freight-and-surcharges.md](ocean-freight-and-surcharges.md)
- [invoicing-and-local-charges-flow.md](invoicing-and-local-charges-flow.md)
- [who-pays-under-each-incoterm.md](who-pays-under-each-incoterm.md)

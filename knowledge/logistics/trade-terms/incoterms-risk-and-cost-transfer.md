---
schema: knowledge-doc/v1
type: concept
topic: logistics/trade-terms
status: verified
applies-to: ["Incoterms 2020"]
last-verified: 2026-12-10
last-updated: 2026-12-10
tags: [logistics, incoterms, risk, cost, delivery]
---

# Incoterms: delivery, risk and cost are three different transfers

## Summary
**TL;DR:** An Incoterms rule moves three things between seller and buyer, and they do not always move at the same place: the point of delivery, the point where risk of loss passes, and the split of costs. In the C rules (CFR, CIF, CPT, CIP) the seller pays freight to the destination but the buyer already bears risk from the origin.
**Use this when:** goods are damaged or lost in transit and you must know who bears the loss, or when you compare quotations on different rules.
**Not this doc:** the one-line summary of each rule → [incoterms-2020-rules.md](incoterms-2020-rules.md); who pays each charge line → [who-pays-under-each-incoterm.md](../charges-finance/who-pays-under-each-incoterm.md).

## Problem
Many people read "CIF" as "the seller is responsible until the goods arrive". That is wrong: the seller pays for freight and insurance to the destination port, but the risk of loss has already passed to the buyer once the goods are on board at the origin port ✅[^1]. The confusion shows up when a container is damaged at sea and the buyer expects the seller to pay.

## Mental model
**Analogy:** a relay race with two batons. One baton is "who carries the risk", the other is "who pays the bills". In most rules the runners pass both batons at the same spot. In the C rules the seller keeps paying the bills (freight) for a longer stretch than the stretch where it carries the risk.
**Artifact:** a timeline for a container from Hai Phong to Rotterdam.
```
seller's   terminal   on board     sea voyage      Rotterdam    buyer's
factory    gate       ship                         terminal     warehouse
   |--------|-----------|-------------------------------|-----------|
FOB:  seller pays & bears risk ──►|buyer pays & bears risk ─────────────►
CIF:  seller pays ───────────────────────────────────►|buyer pays ───►
      seller bears risk ──►|buyer bears risk ─────────────────────────►
DAP:  seller pays & bears risk ─────────────────────────────►|buyer ───►
```

## How it works
1. Delivery is the act that completes the seller's duty: placing goods at the buyer's disposal, handing them to a carrier, loading them on board, or making them ready at the destination. The rule names which one applies ✅[^1], and the place of delivery is where risk passes in every rule except the C rules ✅[^2].
2. Risk of loss or damage passes at a defined point, normally the delivery point. The exception is the C rules, where the seller contracts and pays for carriage but risk passes at origin (CPT/CIP at handover to the first carrier, CFR/CIF on board) ✅[^1].
3. Costs follow the rule: in the F rules the buyer pays main carriage, in the C rules the seller does, in the D rules the seller pays up to the destination. Terminal and inland costs on each side depend on the rule and on the contract; see the cost table in [who-pays-under-each-incoterm.md](../charges-finance/who-pays-under-each-incoterm.md).
4. Documents and clearance are assigned alongside: who clears export, who clears import, and (for CIP and CIF) who buys insurance ✅[^1].
5. Incoterms do not decide when ownership passes or how payment is made; those are separate clauses in the sale contract ✅[^1], see [sale-transport-insurance-contracts.md](sale-transport-insurance-contracts.md).

## Worked example
Illustrative figures. A seller in Vietnam ships one 40-foot container of furniture (value USD 30,000) from Hai Phong. The vessel loads it on 2026-03-02. During a storm on 2026-03-10 the container falls overboard and the cargo is lost.
- Under FOB Hai Phong: risk passed when the goods were on board on 2026-03-02. The buyer bears the loss and claims on its own cargo insurance.
- Under CIF Rotterdam: risk also passed on 2026-03-02, so the buyer bears the loss, but the seller bought the insurance, which under CIF must entitle the buyer to claim directly from the insurer ✅[^4]; the claim itself follows the policy terms.
- Under DAP Rotterdam: the goods had not arrived, so the seller still bore the risk; whether it replaces the goods or refunds the price is then decided by the sale contract and the governing law.
The freight bill was paid by the seller in the CIF and DAP cases, so "who paid freight" did not predict "who bore the loss".

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Container handed to the carrier at an inland depot under CIF | Risk may be argued to pass before loading, or at loading, depending on the contract wording | CIF and FOB assume the goods are loaded on a ship; the ICC says FOB is unsuitable when goods go to the carrier before loading, for example at a container terminal, and points to FCA ✅[^4] |
| Goods not clearly identified to the contract | Buyer may be unable to claim risk passed | Where risk passes early because the buyer failed to give notice or take delivery, it does so only if the goods are clearly identified as the contract goods ✅[^3] |
| DDP | Seller also bears import duties and clearance risk | Seller carries all costs and risks to the destination ✅[^1] |
| Buyer cancels the pick-up under EXW or FCA | Buyer may bear risk from the agreed date | Risk can pass early from the agreed date when the buyer fails to nominate the carrier, give notice or take delivery ✅[^3] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Seller-side rule (CIF, DAP) | Buyer gets a simple landed price | Buyer sees less control over carrier and freight rate |
| Buyer-side rule (FOB, FCA) | Buyer chooses the carrier and can use its own freight contract | Buyer needs freight and insurance skills; seller still hands over at origin |

## Takeaways
- Ask three separate questions for any rule: where is delivery, where does risk pass, who pays which cost. [rule-candidate]
- With a C rule, the buyer should insure or check the seller's insurance, because the loss at sea is the buyer's risk. [rule-candidate]

## Verification status
- Verified: 11 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Incoterms rules](https://iccwbo.org/business-solutions/incoterms-rules/) — International Chamber of Commerce (ICC), living (read 2026-12-10). Backs: Problem, How it works 1, 2, 4, 5, Edge cases (DDP). [^1]
- [Incoterms and Commercial Contracts: questions and answers](https://library.iccwbo.org/clp/clp-incoterms-qa-2020.htm) — International Chamber of Commerce (ICC), living (read 2026-12-10). Backs: delivery place and risk passing; C rules differ. [^2]
- [Incoterms 2020, rules for any mode of transport](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_04_RulesAny.htm) — ICC, 2019 (read 2026-12-10). Backs: early risk passing under B3, clearly identified goods. [^3]
- [Incoterms 2020, rules for sea and inland waterway transport](https://library.iccwbo.org/content/tfb/BOOKS/BK_0049/BK_0049_05_RulesSea.htm) — ICC, 2019 (read 2026-12-10). Backs: CIF insurance claim right, FOB container note. [^4]

## Related
- [incoterms-2020-rules.md](incoterms-2020-rules.md)
- [sale-transport-insurance-contracts.md](sale-transport-insurance-contracts.md)
- [who-pays-under-each-incoterm.md](../charges-finance/who-pays-under-each-incoterm.md)

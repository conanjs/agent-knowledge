---
schema: knowledge-doc/v1
type: concept
topic: logistics/shipping-documents
status: verified
applies-to: ["ocean imports, FCL and LCL"]
last-updated: 2026-12-10
last-verified: 2026-12-10
tags: [logistics, import, delivery-order, arrival-notice, release]
---

# Arrival notice and delivery order

## Summary
**TL;DR:** The arrival notice tells the consignee that the cargo is coming and what is owed; the delivery order (D/O) is the carrier's permission to take the cargo or container out of the terminal. In the usual sequence the notice comes first and the D/O only after the bill of lading is surrendered (or the waybill consignee is verified) and charges are paid.
**Use this when:** an import shipment has arrived or is about to, and you need to know what the consignee must do before the truck can collect.
**Not this doc:** the whole import flow → category 5 in [taxonomy.md](../taxonomy.md); the container deposit → [container-deposit.md](../container-operations/container-deposit.md).

## Problem
Consignees often learn of an arrival by phone, then find the terminal will not release the container: a document is missing, a charge is unpaid, or the bill has not been surrendered. Without the order of documents in mind, days of storage or demurrage pile up while the consignee chases the wrong paper.

## Mental model
**Analogy:** a hotel check-in. The booking confirmation (arrival notice) says your room is ready and the bill; the key card (delivery order) is issued only after you show your ID (bill of lading) and pay.
**Artifact:**
```
Vessel ETA ──► Arrival notice ──► consignee: customs declaration, pays charges, surrenders B/L
                                         └────────► Delivery order ──► terminal gate: truck collects container
```

## How it works
Actors: shipping line or its agent, consignee (or its forwarder), customs, terminal.
1. A few days before arrival, the shipping line or its agent sends the arrival notice, mainly to the consignee and the first notify party: vessel and voyage, expected arrival (ETA), container or goods details, package counts and any outstanding charges ✅[^1]. One large line generates it 1 to 4 calendar days before arrival ✅[^1]. Free time keeps running even if the notice is missed ✅[^1]; timing and layout differ by carrier.
2. The consignee (or its customs broker) files the customs declaration and gets it cleared; this is a separate document from the D/O, and the terminal asks for both ✅[^2]. The order of steps differs by country and carrier.
3. The consignee pays the local charges and surrenders one original B/L (or proves identity for a sea waybill or telex release) to the carrier or its agent ✅[^3]. A forwarder acting for the consignee needs a letter of authority and proof of payment ✅[^3].
4. The carrier or its agent issues the delivery order to the consignee or its agent; it lets the goods move through port procedures ✅[^3].
5. The trucker or consignee takes the D/O, the cleared declaration and the container loan paper to the terminal's import desk, pays the terminal invoice and receives the equipment interchange receipt (EIR); at the gate the driver presents the EIR and a load control form ✅[^2]. This sequence is one Vietnamese terminal operator's published procedure; other terminals differ.

## Worked example
Illustrative. A vessel arrives on 2026-12-01. The arrival notice dated 2026-11-28 lists one 40-foot container, local charges of VND (Vietnamese dong) 6,500,000 and 5 free days at the terminal. On 2026-12-02 the consignee's customs broker clears the declaration; on 2026-12-03 the consignee pays, surrenders the original B/L and receives the D/O; on 2026-12-04 the truck collects. Days at the terminal: 2026-12-01 to 2026-12-04 is 3 days, within the 5 free days, so no demurrage starts.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Original B/L not yet arrived | No D/O until it arrives, or the carrier accepts an indemnity; it need not deliver without the original ✅[^4] | The B/L is the key |
| Sea waybill or telex release | D/O is issued on identity, no original needed ✅[^3] | No title document is required |
| Notify party is not the consignee | It receives the notice but cannot get the D/O | Only the consignee or title holder can take delivery |
| LCL | D/O is issued by the consolidator's agent per house bill | The line's D/O goes to the consolidator |
| Charges disputed | Outstanding charges are to be settled before cargo release ✅[^1]; a dispute is therefore settled with the carrier or its agent first | The carrier controls the release instruction |

## Takeaways
- Arrival notice is not permission to collect; only the D/O is. [rule-candidate]
- Start customs and B/L surrender before the vessel arrives so free time is not used up waiting. [rule-candidate]

## Verification status
- Verified: 11 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-10

## References
- [Arrival notice](https://www.maersk.com/insights/digitalisation/2024/11/15/arrival-notice) — Maersk, 2024. Backs: arrival notice timing, recipients, contents, free time, settling charges before release. [^1]
- [Shipping procedure guide](https://pip.gemadept.com.vn/en/support/procedure-guide/) — Gemadept (Vietnamese terminal operator), living. Backs: import pick-up steps with D/O, cleared declaration, EIR and gate documents. [^2]
- [Cargo release](https://www.maersk.com/insights/digitalisation/2024/10/09/cargo-release) — Maersk, 2024. Backs: B/L surrender, telex release, sea waybill identity release, delivery order, third-party letter of authority. [^3]
- [The missing bill of lading](https://gard.no/en/insights/the-missing-bill-of-lading) — Gard P&I, insight article. Backs: no duty to deliver without the original; indemnity if accepted. [^4]

## Related
- [bill-of-lading.md](bill-of-lading.md)
- [shipping-document-catalog.md](shipping-document-catalog.md)
- [container-deposit.md](../container-operations/container-deposit.md)

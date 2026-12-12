---
schema: knowledge-doc/v1
type: concept
topic: logistics/systems-data-standards
status: draft
applies-to: ["UN/EDIFACT D.xx directories; DCSA API standards"]
last-updated: 2026-12-10
tags: [logistics, edi, edifact, api, xml, json]
---

# Electronic data interchange (EDI) messages versus web APIs

## Summary
**TL;DR:** Shipping parties exchange data as standard messages. The older style is UN/EDIFACT text files (for example IFTMIN for a transport instruction); the newer style is JavaScript Object Notation (JSON) or Extensible Markup Language (XML) over web application programming interfaces (APIs). Both can carry largely the same business facts; they differ in format, delivery and speed.
**Use this when:** a carrier, terminal or customs system asks for a "COPARN" or "CODECO" feed, or you must choose between a file feed and an API.
**Not this doc:** the tracking event model → [container-tracking-and-platforms.md](container-tracking-and-platforms.md).

## Problem
Without a shared format, every pair of companies maps its own fields to the other's, and one booking is retyped several times. Errors at each retyping cause wrong container numbers and missed cut-offs.

## Mental model
**Analogy:** EDIFACT is a postal form with fixed boxes sent in batches; an API is a phone call that answers one question immediately. The form is rigid but works offline; the call is flexible but needs both ends online.
**Artifact (illustrative, shortened EDIFACT gate-in report):**
```
UNH+1+CODECO:D:95B:UN'
BGM+34+REF123+9'
EQD+CN+MSKU1234565+22G1'
LOC+165+VNSGN:139:6'
UNT+5+1'
```

## How it works
1. UN/EDIFACT is a set of internationally agreed standards, directories and guidelines for structured data exchange between independent computer systems in administration, commerce and transport; the United Nations recommends them and the UN Economic Commission for Europe (UNECE) approves and publishes them in the UN Trade Data Interchange Directory (UNTDID) ✅[^1]. Messages are built from segments (lines like `EQD`, `UNH`, `BGM`) in a set order ✅[^1]. That the syntax is the ISO 9735 standard ⚠️ unverified (the UNECE and ISO pages returned HTTP 403, so it was not read).
2. Typical message types, with the directory's own names ✅[^2]: IFTMIN instruction (transport instruction); IFTMBC booking confirmation; IFTSTA international multimodal status report; COPARN container announcement; CODECO container gate-in/gate-out report; COARRI container discharge/loading report; COREOR container release order; BAPLIE bay plan (stowage plan, occupied and empty locations); CUSCAR customs cargo report; CUSDEC customs declaration; CONTRL syntax and service report (the acknowledgement).
3. Delivery uses secure file transfer or a value-added network ⚠️ unverified; the receiver typically returns a CONTRL acknowledgement ✅[^2].
4. A web API sends JSON (or XML) over HTTPS with the same business data, one request per question, and returns the answer at once ⚠️ unverified. Industry bodies define API standards so each carrier does not publish a different shape: the Digital Container Shipping Association (DCSA) publishes open, API-based specifications ✅[^3] (see the tracking doc).
5. Many parties run both: EDIFACT with long-standing partners, APIs for new integrations ⚠️ unverified.

## Worked example
Illustrative. The shipper's forwarder sends IFTMIN to the carrier on 2026-12-10 for a booking; the carrier answers with a booking confirmation. On 2026-12-14 the terminal gate system sends a CODECO to the carrier when the empty container leaves for stuffing, and on 2026-12-16 another when the full container enters, so the carrier sees both events the same day instead of waiting for a call. A BAPLIE sent by the vessel planner on 2026-12-18 tells the terminal which slot each container occupies.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two partners use different message versions | Mapping errors or rejection | Directory versions differ (D.95B and D.01B are both published releases) ✅[^2][^4]; the mapping errors themselves are ⚠️ unverified |
| A field is missing | The receiver rejects or defaults | Conditional segments are optional in the standard ⚠️ unverified |
| API unavailable | Call fails; needs retry | Synchronous, needs both ends online |
| Batch EDI delay | Status shows hours late | Messages are sent in batches |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| EDIFACT | Widely supported, proven | Hard to read, version mapping |
| JSON API | Easy for developers, fast | Needs a new integration per partner unless standardized |

## Takeaways
- Ask partners which message version or API schema they use before the first live feed. [rule-candidate]
- Keep a mapping table from your fields to the message segments and test it with a sample file. [rule-candidate]

## Verification status
- Verified: 6 claims (✅) · Unverified: 6 claims (⚠️) · Last verified: 2026-12-10

## References
- [EDIFACT](https://www.stedi.com/edi/edifact) — Stedi (EDI software vendor; a mirror of the UNECE directory content), living (read 2026-12-10; first 100,000 of 142,107 characters). The UNECE page [Introducing UN/EDIFACT](https://unece.org/trade/uncefact/introducing-unedifact) returned HTTP 403 on 2026-12-10 and could not be read. Backs: How it works 1 (what UN/EDIFACT is, who maintains it, segments). [^1]
- [UN/EDIFACT directory D.01B message list](https://www.stedi.com/edi/edifact/D01B) — Stedi, living (read 2026-12-10; first 100,000 of 149,204 characters). Backs: How it works 2-3 (message names including CONTRL), Edge cases (D.01B release). [^2]
- [Electronic Bill of Lading standard](https://dcsa.org/standards/bill-of-lading) — Digital Container Shipping Association, living (read 2026-12-10). Backs: How it works 4 (DCSA open API-based specifications). [^3]
- [UN/EDIFACT D.95B COPARN message](https://xedi.com/resources/edifact/D95B/coparn) — XEDI, living (read 2026-12-10). Backs: Edge cases (D.95B release exists). [^4]

## Related
- [container-tracking-and-platforms.md](container-tracking-and-platforms.md)
- [identifiers-reference.md](identifiers-reference.md)

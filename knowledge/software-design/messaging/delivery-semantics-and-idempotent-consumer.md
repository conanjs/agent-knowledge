---
schema: knowledge-doc/v1
type: concept
topic: software-design/messaging
status: verified
applies-to: ["any message broker with acknowledgements (Google Cloud Pub/Sub, Kafka, RabbitMQ)", "Redis Pub/Sub as a fan-out hop"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [at-least-once, at-most-once, exactly-once, idempotent-consumer, deduplication, ack, nack, competing-consumers, redis]
---

# Delivery semantics and the Idempotent Consumer pattern

## Summary
**TL;DR:** A broker either may lose a message (at-most-once) or may deliver it again (at-least-once). Whether a consumer loses or repeats work after a crash depends on one ordering: record "done" before the work (at-most-once) or after it (at-least-once). The Idempotent Consumer pattern pairs at-least-once with a record of processed message ids, so a repeat is detected and dropped; when the last consumer already tolerates repeats, the record can be skipped.
**Use this when:** writing a subscriber that must not miss a message, deciding whether a dedupe key is needed and where it goes, or explaining ack, nack and redelivery.
**Not this doc:** who receives a message in Google Cloud Pub/Sub (topic vs subscription) → [../../gcp/pubsub-topic-vs-subscription.md](../../gcp/pubsub-topic-vs-subscription.md).

## Problem
A subscriber publishes an event and then crashes before telling the broker it is done. The broker delivers the message again, maybe to another replica, and the event goes out twice. A team that "fixes" this by writing a "done" key first then loses events when the crash happens between the key and the work.

## Mental model
**Analogy:** a courier hands you a parcel and waits for your signature (the ack). No signature before the courier's deadline, and the parcel comes back tomorrow. You keep a logbook of tracking numbers you have already opened: if the same tracking number comes back, you sign and put it aside. Writing the tracking number in the logbook before opening the parcel is risky: if you faint before opening it, tomorrow the logbook says "opened" and the parcel is never opened.
**Artifact:**
```text
names
  delivery semantics (guarantees) : at-most-once | at-least-once | exactly-once   (a property of the system)
  Idempotent Consumer / Idempotent Receiver : a pattern (record processed ids, drop repeats)
  deduplication ("de-duping")     : the technique the pattern uses
  Competing Consumers             : a pattern (several consumers on one channel share the messages)
  ack / nack                      : the consumer tells the broker "done" / "failed, deliver again"

handler ordering (one message M with broker id = M.id)
  mark-then-work : SET done:{M.id} → work → ack      crash in between → M lost        = at-most-once
  work-then-ack  : work → ack                        crash in between → M worked twice = at-least-once
  work-then-mark : EXISTS done:{M.id}? → work → SET done:{M.id} → ack
                   redelivery after SET is dropped; crash before SET → worked twice  = at-least-once + dedupe
```

## How it works
1. At-most-once: a message is delivered once and may be lost after a failure; at-least-once: delivered one or more times; exactly-once: once and only once ✅[^1]
2. A consumer that saves its position before processing gets at-most-once; one that processes and then saves its position gets at-least-once, and a replacement may process some messages a second time ✅[^1]
3. The Idempotent Consumer pattern records the ids of processed messages and detects and discards duplicates by looking them up; it pairs well with a broker that guarantees at-least-once delivery ✅[^2]
4. The Idempotent Receiver pattern describes the same goal: a receiver that can safely receive the same message several times, for example by explicit de-duping ✅[^3]
5. Competing Consumers are several consumers on one point-to-point channel; any of them may receive a given message ✅[^4]
6. Google Cloud Pub/Sub assigns `messageId` when the message is published, unique within the topic, and a redelivered message keeps the same id ✅[^5][^6]
7. Pub/Sub delivers at least once by default; after the acknowledgement deadline passes without an ack, the message is delivered again ✅[^7]
8. Redis Pub/Sub delivers at most once: a subscriber that misses a message loses it ✅[^8]

## Worked example
A payment service publishes `PAYMENT_SUBMISSION_CREATED` for BL `TYOF12345600`; Pub/Sub gives it id `13456789012345`. Watcher pods A and B share one subscription. The handler runs work-then-ack (`PUBLISH` to a Redis channel, then ack) with no dedupe key:

| Time | What happens | Browser gets |
|---|---|---|
| 10:03:12.000 | Pub/Sub delivers the message to pod A | — |
| 10:03:12.020 | A: `PUBLISH watch-events {...}` → every pod relays to its streams | event #1 |
| 10:03:12.025 | A crashes before the ack | — |
| 10:03:22 | ack deadline passed (10 s here) → Pub/Sub delivers the same id to pod B | — |
| 10:03:22.010 | B: `PUBLISH` → ack | event #2 (same id) |

The browser keeps one check schedule per BL, so event #2 adds no work. A dedupe key (`EXISTS` before, `SET` after the `PUBLISH`) would drop only redeliveries that arrive after the `SET`; the crash above happens before it, so event #2 arrives anyway. Mark-then-work is the one ordering to avoid: a crash between `SET` and `PUBLISH` leaves the key present and nothing published, the redelivery is acked and dropped, and the browser never hears about the payment.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two pods get the same redelivered message at the same moment | Both may publish, with or without a dedupe key | `EXISTS` then `SET` is not atomic |
| The publisher retries a publish after a timeout | The broker can hold two messages with different ids | Dedupe by message id cannot see it; add a business key (for example session and lot) if it matters |
| A dedupe key expires (24 h) and the message comes back later | It is processed again | Choose an expiry longer than the broker's retention of unacked messages |
| The work itself fails (Redis down) | Handler throws → nack → redelivery later | Nothing was marked, so nothing to undo |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| work-then-ack, no dedupe (at-least-once) | Simplest; never loses a message; no key store | Every redelivery repeats the work; fits only when the last consumer already tolerates repeats |
| work-then-mark (at-least-once + dedupe) | Never loses a message; drops redeliveries that arrive after the mark | Still repeats after a crash before the mark, so downstream must tolerate repeats anyway |
| mark-then-work with "delete key on failure" | Fewer repeats | Loses the message if the process dies between mark and work, or if the delete fails |
| Broker exactly-once feature (Pub/Sub, pull, regional) | No duplicate deliveries on that hop | Only that hop; a fan-out after it is still at-most-once or at-least-once |

## Takeaways
- Name the guarantee of every hop (broker, fan-out, browser) before choosing a dedupe. [rule-candidate]
- Put the "done" mark after the work, not before, when losing a message is worse than repeating it. [rule-candidate]
- If the last consumer tolerates a repeat (one schedule per key, a set of seen ids), a dedupe key in the middle buys little: skip it and keep at-least-once.

## Verification status
- Verified: 8 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18

## References
- [Kafka delivery semantics](https://docs.confluent.io/kafka/design/delivery-semantics.html) — Confluent, last updated 2025-09-26, checked 2026-12-18. Backs: the three definitions and save-position-before vs after processing. [^1]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, microservices.io, living, checked 2026-12-18. Backs: recording processed ids, discarding duplicates, at-least-once broker. [^2]
- [Idempotent Receiver](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html) — Gregor Hohpe and Bobby Woolf, Enterprise Integration Patterns, 2003, checked 2026-12-18. Backs: pattern name and de-duping. [^3]
- [Competing Consumers](https://www.enterpriseintegrationpatterns.com/patterns/messaging/CompetingConsumers.html) — Gregor Hohpe and Bobby Woolf, Enterprise Integration Patterns, 2003, checked 2026-12-18. Backs: several consumers on one channel. [^4]
- [PubsubMessage reference](https://cloud.google.com/pubsub/docs/reference/rest/v1/PubsubMessage) — Google Cloud, living, checked 2026-12-18. Backs: `messageId` assigned by the server, unique within the topic. [^5]
- [Pub/Sub exactly-once delivery](https://cloud.google.com/pubsub/docs/exactly-once-delivery) — Google Cloud, living, checked 2026-12-18. Backs: a redelivered message keeps the same message id; exactly-once is a subscription feature. [^6]
- [Pub/Sub subscription overview](https://cloud.google.com/pubsub/docs/subscription-overview) — Google Cloud, living, checked 2026-12-17. Backs: at-least-once by default, redelivery after the deadline. [^7]
- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living, checked 2026-12-17. Backs: at-most-once delivery. [^8]

[^1]: https://docs.confluent.io/kafka/design/delivery-semantics.html
[^2]: https://microservices.io/patterns/communication-style/idempotent-consumer.html
[^3]: https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html
[^4]: https://www.enterpriseintegrationpatterns.com/patterns/messaging/CompetingConsumers.html
[^5]: https://cloud.google.com/pubsub/docs/reference/rest/v1/PubsubMessage
[^6]: https://cloud.google.com/pubsub/docs/exactly-once-delivery
[^7]: https://cloud.google.com/pubsub/docs/subscription-overview
[^8]: https://redis.io/docs/latest/develop/pubsub/

## Related
- [../../gcp/pubsub-topic-vs-subscription.md](../../gcp/pubsub-topic-vs-subscription.md) — who receives a message: topic, subscription, replicas
- [../../rxjs/observable-subject-and-teardown.md](../../rxjs/observable-subject-and-teardown.md) — the per-server stream that receives the fanned-out events and frees its resources on teardown
- [../../redis/lua-scripts-atomic-counters.md](../../redis/lua-scripts-atomic-counters.md) — a shared per-token stream limit kept in Redis

---
schema: topic-index/v1
kind: subtopic
topic: software-design/messaging
last-updated: 2026-12-18
---

# Messaging

Messaging covers how services exchange messages through a broker: delivery semantics (at-most-once, at-least-once, exactly-once), acknowledgements, and consumer patterns such as Idempotent Consumer and Competing Consumers. It does not cover one broker's configuration; product-specific behaviour lives under that product's topic (for example `gcp/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [delivery-semantics-and-idempotent-consumer.md](delivery-semantics-and-idempotent-consumer.md) | concept | The three delivery semantics, ack/nack and redelivery, mark-then-work vs work-then-ack vs work-then-mark, and when the Idempotent Consumer pattern's dedupe is worth it | verified |

## References
- [Enterprise Integration Patterns](https://www.enterpriseintegrationpatterns.com/) — Gregor Hohpe and Bobby Woolf, 2003. Backs: subtopic scope.
- [microservices.io patterns](https://microservices.io/patterns/) — Chris Richardson, living. Backs: subtopic scope.

## Related
- `gcp/pubsub-topic-vs-subscription.md` — Google Cloud Pub/Sub fan-out and replicas.
- `web-apis/server-sent-events/eventsource-reconnection.md` — the browser hop of an event stream.

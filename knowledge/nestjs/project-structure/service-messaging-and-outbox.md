---
schema: knowledge-doc/v1
type: concept
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3, Node.js 24.22.1, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16", "PostgreSQL 17.12 through TypeORM 1.1.4 with pg 8.23.1", "Redis 8.12.0 through ioredis 6.2.0 (Streams and Pub/Sub, run)", "Apache Kafka 4.4 and RabbitMQ documentation (read 2026-12-16, not run)"]
derived-from: [nestjs/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, project-structure, outbox, relay, idempotent-consumer, redis-streams, redis-pubsub, kafka, rabbitmq, at-least-once, worker, dual-write]
ranked-sources: true
---

# Events out and in for a NestJS service: outbox, relay and idempotent consumer

## Summary
**TL;DR:** A use case that must tell other programs what it did writes an event row in its own database transaction (the outbox); a relay in the worker program publishes unsent rows and marks them; the consumer, also in the worker, records each event id in the same transaction as its effect. Publishing straight from the use case is a dual write: in two lab probes that write an order row and publish by hand, an event was published for an order that was then rolled back, and an order was committed whose event was never sent ✅[^lab]. The outbox makes delivery at-least-once, not exactly-once: a relay killed between the publish and the mark published the same event twice, and only the idempotent consumer counted it once ✅[^lab].
**Use this when:** an area's change must reach another program or another service, and you decide where the event type, the relay, the publisher and the consumer live in the source tree and what each must guarantee.
**Not this doc:** the packaged `@nestjs/outbox`, `@nestjs/idempotency` and `@nestjs/locks` → `nestjs/concurrency/choosing-a-concurrency-guard.md`; in-process events, CQRS (command query responsibility segregation) and queues → `nestjs/application/events-cqrs-and-queues.md`; Nest's transporters and `@EventPattern()` handlers → `nestjs/microservices/transports-clients-and-pipeline.md`, `nestjs/microservices/grpc-and-brokers.md`; the same mechanism in Go and Rust, run against Kafka and RabbitMQ → `go/packages-modules/service-messaging-and-outbox.md`, `rust/project-structure/service-messaging-and-outbox.md`.

## Problem
No transaction spans a database and a broker. A use case that writes its rows and also publishes has two orders to choose from, and both lose. The lab showed each with a short probe, a transaction that inserts an order row and publishes to a Redis stream by hand (the service's own use case never publishes). Publish first, inside the transaction: the probe published, then threw as a later step of a use case would, and the stream held 1 entry while the database held 0 orders ✅[^lab]. Publish after the commit: the commit succeeded, the publish failed because the publisher pointed at a port where no broker listened, and nothing in the database remembered that an event was owed (0 rows) ✅[^lab].

## Mental model
Think of the out-tray on a desk. The clerk who files an order drops the letter about it into the out-tray in the same movement; a messenger empties the tray later and ticks each letter as posted. If the messenger trips after posting and before ticking, the letter goes out twice, so the recipient keeps a list of letter numbers already handled.

```
areas/orders/dto/order-placed.event.ts    the event's name and shape, owned by the sender
areas/orders/orders.service.ts            outbox.add(tx, ORDER_PLACED, event) inside the order's transaction
platform/outbox/outbox.ts                 writes the row through the caller's Tx
platform/outbox/outbox.relay.ts           worker: reads unsent rows, publishes, marks; declares EventPublisher
platform/redis/redis.streams.ts           worker: the publisher (XADD) and the consumer (XREADGROUP, XACK)
areas/inventory/dto/order-placed.message.ts   the receiver's own view of the event (a Zod schema)
areas/inventory/sales.handler.ts          the receiver's effect and its processed_events record, one transaction
worker.module.ts                          binds EventPublisher to the Redis publisher; connects consumer and handler
```

**At-least-once** means every event arrives, possibly more than once; **idempotent** means a second delivery changes nothing.

## How it works
1. **The event row is part of the use case.** `OrdersService.place()` calls `outbox.add(tx, ORDER_PLACED, …)` with the transaction it opened, after the payment. An accepted order left 1 order and 1 unsent row; a declined one left neither a new order nor a new row ✅[^lab]. The API program has no relay provider at all: only the worker's root module registers it ✅[^lab].
2. **The relay is platform code behind a port.** `OutboxRelay` selects unsent rows with `FOR UPDATE SKIP LOCKED`, calls `EventPublisher.publish()` for each and sets `sent_at`, all in one transaction. `EventPublisher` is an abstract class the outbox declares; `worker.module.ts` binds it to `RedisStreamPublisher`, so the outbox imports no broker library ✅[^lab].
3. **A broker that does not answer.** With the Redis container paused, `relayOnce()` was still waiting after 1,500 ms and the row stayed unsent; after the container resumed, the same call returned and the row was marked ✅[^lab]. Nothing was lost, but the relay held its transaction and row lock for the whole wait, so a publisher needs a time limit.
4. **The gap that remains.** The publish and the mark are two systems again. A relay killed after `XADD` and before the `UPDATE` left the row unsent with 1 entry in the stream; the next run published it again: 2 entries, 1 event id ✅[^lab].
5. **The consumer is an inbound adapter of the receiving area.** `InventoryConsumer` (in `worker.module.ts`) reads the stream as a member of consumer group `inventory` and passes each value to `OrderPlacedHandler` in the inventory area. The handler parses the value with inventory's own schema, which refused a message of another shape with a `ZodError` ✅[^lab], then inserts the event id into `processed_events` and adds the units in one transaction; if the id is already there it does nothing. Given the two entries of step 4, a naive handler counted 4 units for an order of 2; this one answered `applied` true then false and counted 2 ✅[^lab].
6. **Acknowledge after the effect.** A stream entry read through a group goes into the group's pending entries list and leaves it only on `XACK`; reading with an ID other than `>` returns the consumer's own pending entries, which is how a consumer recovers after a crash ✅[^redis-xreadgroup]. The lab's consumer reads its pending entries first, then new ones, and acknowledges after the handler resolved. Killed after the handler's commit and before `XACK`, it left 1 pending entry owned by `worker-1`; restarted under the same name it logged `redelivered=true applied=false`, the pending count went to 0 and the units stayed 2 ✅[^lab].

## Worked example
One order of 2 pens, a relay that dies once, then the consumers ✅[^lab]:

```
place 2 pens  -> order 1 | orders=1 outbox rows=1 unsent=1 stream=0
place 7 pens  -> DomainError: the payment was declined | orders=1 outbox rows=1 unsent=1 stream=0

before: unsent=1 stream=0
  published to the stream; the process dies here, before the UPDATE that marks the row
  [exit 137]
after the crash: unsent=1 stream=1
next relayOnce() -> relayed 1 | unsent=0 stream=2
the 2 stream entries carry 1 distinct event id(s)

naive consumer (adds on every delivery)      -> units_sold [{"sku":"pen","units":4}]
idempotent consumer (event id + effect, one transaction) -> applied [true,false]; units_sold [{"sku":"pen","units":2}]
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Redis Pub/Sub with the subscriber not connected | `PUBLISH` reported 0 receivers and the subscriber that connected later received only the next message ✅[^lab] | Pub/Sub is at-most-once: a message not delivered at once is lost ✅[^redis-pubsub] |
| Two consumer groups on one stream | Each group read both entries ✅[^lab] | Each group tracks its own deliveries |
| Two consumers in one group | One read `first`, the other `second`, and a third read got nothing ✅[^lab] | Within a group an entry has a single owner ✅[^redis-xreadgroup] |
| A consumer that never comes back | Its pending entries stay pending | Another consumer must claim them (message claiming; `XREADGROUP` has a `CLAIM min-idle-time` option for it since Redis 8.4) ✅[^redis-xreadgroup]; not run here |
| Kafka instead of Redis (from the Kafka documentation; not run) | The same duplicate is possible: a consumer that processes messages and crashes before saving its position has them read again by the process that takes over ✅[^kafka-design] | The documentation calls that order at-least-once; saving the position first gives at-most-once ✅[^kafka-design] |
| RabbitMQ instead of Redis (from the RabbitMQ documentation; not run) | A delivery not acknowledged when the channel or connection closes is requeued, and the documentation says consumers must be prepared for redeliveries ✅[^rabbit-confirms] | Manual acknowledgement after the effect is the same rule as `XACK` after the handler |
| Events of one order in order | Not guaranteed by this relay once two relays run (reasoned from the relay's query; two relays were not run) | `SKIP LOCKED` lets a second relay take later rows while the first holds earlier ones |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Outbox, relay and idempotent consumer written in the service (the lab: about 250 lines in `platform/outbox` and `platform/redis`) | The mechanism is visible; any broker fits behind `EventPublisher` ✅[^lab] | Retries, dead letters, clean-up of sent rows and metrics are yours to write |
| `@nestjs/outbox` | Those parts come with the package; see `nestjs/concurrency/choosing-a-concurrency-guard.md` for what it did in two instances | A package to learn and upgrade |
| Publish after the commit, no outbox | Least code | Events lost whenever the process or the broker fails in the gap ✅[^lab] |
| Redis Pub/Sub | Nothing to store or acknowledge | Delivery only to subscribers connected at that moment ✅[^redis-pubsub][^lab] |

## Takeaways
- Write the event row in the transaction of the business change, and send it from another program. [rule-candidate]
- Treat every consumer as receiving duplicates: record the event id in the same transaction as the effect. [rule-candidate]
- Acknowledge a message after its effect is committed, and read your own pending entries first after a restart. [rule-candidate]
- The sender owns the event's shape; the receiver parses it into a shape of its own and imports nothing from the sender.
- Put a time limit on the publisher, because the relay holds a transaction while it publishes.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; raw output `out/messaging.txt` (M1 to M7); sources `shop/src/platform/outbox/`, `shop/src/platform/redis/`, `shop/src/areas/inventory/sales.handler.ts`, `shop/src/worker.module.ts`, `shop/lab/messaging.ts`. [^lab]
- [XREADGROUP](https://redis.io/docs/latest/commands/xreadgroup/) — Redis, living (read 2026-12-16). Rank 1. Backs: the pending entries list, `XACK`, the `>` ID against any other ID, one owner per entry, claiming. [^redis-xreadgroup]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living (read 2026-12-16). Rank 1. Backs: at-most-once delivery. [^redis-pubsub]
- [Design](https://kafka.apache.org/44/design/design/) — Apache Kafka, 4.4 (read 2026-12-16). Rank 1. Backs: §Message Delivery Semantics, the two orders of processing and saving the position. [^kafka-design]
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms) — RabbitMQ, living (read 2026-12-16). Rank 1. Backs: requeue of unacknowledged deliveries, consumers prepared for redeliveries. [^rabbit-confirms]

## Related
- `nestjs/project-structure/service-structure-deep-dive.md` — why this structure, with every option considered.
- `nestjs/project-structure/service-transports-and-integrations.md` — the worker program and the other edges.
- `nestjs/project-structure/service-with-business-area-modules.md` — the ports and the explicit transaction this builds on.
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — `@nestjs/outbox`, `@nestjs/idempotency` and other guards, run as two instances.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — carrying one transaction through several providers.
- `nestjs/microservices/transports-clients-and-pipeline.md` — Nest's own transporters.
- `go/packages-modules/service-messaging-and-outbox.md` and `rust/project-structure/service-messaging-and-outbox.md` — the same mechanism with Kafka and RabbitMQ run.

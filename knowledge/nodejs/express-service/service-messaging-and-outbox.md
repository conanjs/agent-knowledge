---
schema: knowledge-doc/v1
type: concept
topic: nodejs/express-service
status: verified
applies-to: ["Node.js 24.22.1 on Windows 11 x64, lab of 2026-12-16", "pg 8.23.1 with PostgreSQL 17.12; node-redis (`redis`) 6.4.0 with Redis 8.12.0", "TypeScript 7.0.2, zod 4.6.7", "Kafka and RabbitMQ: documentation only, not run in this lab"]
derived-from: [nodejs/express-service/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nodejs, typescript, messaging, events, dual-write, transactional-outbox, relay, at-least-once, idempotent-consumer, redis, redis-streams, consumer-group, pub-sub, xack, kafka, rabbitmq, worker, skip-locked]
ranked-sources: true
---

# Events out of a Node.js service: the outbox, its relay, and a consumer that survives duplicates

## Summary
**TL;DR:** Do not write the order to PostgreSQL and then publish its event to a broker as two separate steps; one of the two will be missing after a crash. Write the event as a row in an `outbox` table inside the order's transaction, and let a relay in the worker program publish unsent rows and mark them. The relay can publish a row twice, so every consumer records the event ids it has applied, in the same transaction as its own change. In the lab a relay made to exit between "publish" and "mark" led to the event being sent twice; a consumer that simply applied both counted 6 units sold, and the idempotent consumer counted 3.
**Use this when:** a change in one business area must reach another process or another area asynchronously; you choose between Redis Pub/Sub and Redis Streams; or a consumer has applied a message twice.
**Not this doc:** HTTP (Hypertext Transfer Protocol), WebSocket and the provider client → `nodejs/express-service/service-transports-and-integrations.md`; the folder layout → `nodejs/express-service/service-with-business-areas.md`; a queue kept entirely in PostgreSQL → `postgresql/queues-and-events.md`; Kafka and RabbitMQ run for real → `go/packages-modules/service-messaging-and-outbox.md` and `rust/project-structure/service-messaging-and-outbox.md`.

## Problem
Placing an order changes the database and must also tell the rest of the system. The database and the broker are two systems with no shared transaction. Writing to one and then the other is called a dual write ✅[^aws-outbox]; a failure that lands between the two writes leaves the two systems disagreeing. The question is how a Node.js service gets an event out exactly when, and only when, the order was committed, and what the consuming side must do about the repeats this produces.

## Mental model
**Analogy:** a shop that posts receipts. The clerk does not run to the post office during each sale. The clerk writes the receipt and puts it in an out-tray in the same motion as taking the money; a courier empties the tray on a round. If the courier forgets whether a letter was posted, the courier posts it again, and the recipient, who files receipts by number, notices the duplicate number and throws the second one away.

**Artifact:** who writes what, in the lab's service.

| Step | Code | Storage | Transaction |
|---|---|---|---|
| Place the order and record the event | `orders.place` → `outbox.record(tx, ...)` | `orders`, `outbox` (`sent_at` empty) | the order's |
| Publish unsent rows, then mark them | `relayOnce` in the worker, role `relay` | Redis stream `orders.placed`; `outbox.sent_at` | the relay's |
| Apply the event once | `inventory.handleOrderPlaced` in the worker, role `consumer` | `sales`, `processed_events` | the consumer's |
| Acknowledge | `XACK` after the handler returned | the group's pending list in Redis | none |

## How it works
1. **Dual write fails in both orders.** The lab simulated each failure by throwing an error between the two writes. Commit first, then publish, with the failure in between: 1 order and 0 events, an order nobody was told about. Publish first, then a transaction that fails: 0 orders and 1 event, about an order that does not exist ✅[^lab].

2. **The outbox makes the event part of the order's transaction.** The pattern stores the message "in the database as part of the transaction that updates the business entities", and "a separate process then sends the messages to the message broker" ✅[^outbox]. `orders.place` calls `events.record(tx, 'orders.placed', eventId, payload)` with the same `Tx` it gave to the stock change and the insert. A declined payment rolled all of it back (`orders=0`, `outbox rows=0`); an accepted order left exactly one unsent row ✅[^lab]. `orders` depends on a one-method interface (`EventRecorder`), so it imports neither the outbox table code nor Redis.

3. **The event has its own DTO (data transfer object), owned by the publisher.** `orders/events.ts` defines `PlacedEvent` with `event_id`, `type`, `version` and the order fields, and builds it with `toPlacedEvent`. The business type `Order` is never serialised, so renaming a field of `Order` cannot change what consumers receive, and the payment token cannot leak into an event ✅[^lab]. The consumer parses the payload with its own Zod schema of the three fields it uses; inventory imports nothing from orders ✅[^lab].

4. **The relay is a loop in the worker.** `relayOnce` opens a transaction, selects unsent rows with `FOR UPDATE SKIP LOCKED`, publishes each, sets `sent_at`, and commits. With `SKIP LOCKED`, "any selected rows that cannot be immediately locked are skipped" ✅[^pg-select], so two relay instances do not block each other or pick the same row. All statements run on the one client the transaction holds, as node-postgres requires: "You must use the same client instance for all statements within a transaction" ✅[^pg-tx].

5. **The relay delivers at least once.** A lab-only switch (`LAB_CRASH=relay-after-publish`) made the relay exit with code 137 after `XADD` (the Redis command that appends an entry to a stream) and before the `UPDATE` that marks the row: the stream had 1 entry and the row was still unsent. The next relay sent it again: 2 stream entries with the same `event_id`, and the row marked ✅[^lab]. The pattern's own text says so: "The Message relay might publish a message more than once" ✅[^outbox]. Marking before publishing would turn the duplicate into a loss, which is worse.

6. **The consumer makes repeats harmless.** An idempotent consumer records the ids of the messages it has processed ✅[^idem]. `handleOrderPlaced` runs one transaction: insert `(consumer, event_id)` into `processed_events` with `ON CONFLICT DO NOTHING`; when no row was inserted the event was seen before and nothing else happens; otherwise add the quantity to `sales`. Given the two entries, a consumer without this check counted `units_sold=6` for an order of 3; the idempotent consumer logged `applied=true` once and `applied=false` for every repeat, and counted 3 ✅[^lab].

7. **Acknowledge after the commit, and expect the entry again.** In a Redis consumer group the pending messages are those "delivered to some consumer of the consumer group, but ... yet to be acknowledged as processed", and `XACK` is how a consumer marks one as processed ✅[^redis-streams]. A second lab-only switch (`LAB_CRASH=consumer-before-ack`) made the consumer exit after its database commit and before `XACK`: `XPENDING` (the command that lists a group's pending entries) showed 2 entries pending for `worker-1`. On restart the consumer first read its own pending entries (it asks with ID `0` before asking for new ones with `>`), logged `redelivered=true applied=false` for both, acknowledged them, and `units_sold` stayed 3 ✅[^lab]. A blocking read holds its connection, so the consumer uses `client.duplicate()`; node-redis documents the same need for Pub/Sub under version 2 of the Redis protocol (RESP2), where Pub/Sub "requires a dedicated connection" ✅[^node-redis-pubsub].

8. **Pub/Sub is not a queue.** Redis Pub/Sub has "at-most-once message delivery semantics": a message is lost for a subscriber that is not connected ✅[^redis-pubsub]. Of 10 messages published while the subscriber was away for the last 5, it received 5, and `PUBLISH` returned 0 for the lost ones, its reply being "the number of clients that the message was sent to" ✅[^redis-publish][^lab]. A stream with a consumer group delivered 10 of 10 to a reader that did not read while entries 6 to 10 were added, and the stream still held all 10 entries ✅[^lab]. Use Pub/Sub only for notices that may be missed, such as fan-out of live updates between api instances.

9. **Kafka and RabbitMQ change the adapter, not the shape (documentation only).** Neither broker ran in this lab. Their own documentation gives the same contract. Kafka's consumer commits offsets automatically by default (`enable.auto.commit` is `true`, every `auto.commit.interval.ms` = 5000 ms) ✅[^kafka-consumer], and its design chapter describes at-least-once delivery when a consumer processes before it commits ✅[^kafka-design]. RabbitMQ requeues unacknowledged deliveries when a channel or connection closes and marks them with the `redeliver` flag, and calls automatic acknowledgement unsafe ✅[^rabbit-confirms]. In both, the outbox row, the relay loop and the `processed_events` check stay as they are; only `streamPublisher` and `consumeGroup` are replaced. The JavaScript clients their vendors document are `@confluentinc/kafka-javascript`, "Confluent's JavaScript client for Apache Kafka" ✅[^confluent-js], and amqp.node (`amqplib`), which the RabbitMQ tutorial uses ✅[^rabbit-js]. The Go and Rust docs of this repository ran both brokers.

## Worked example
One order of 3 pens, a relay that dies, then a consumer that dies (lab of 2026-12-16, shortened):

```text
$ node lab/tool.ts place pen 3
orders=1 | outbox rows=1 unsent=1 | stream entries=0 pending=0 | pen: in_stock=7 units_sold=0
$ WORKER_ROLES=relay LAB_CRASH=relay-after-publish node src/programs/worker/main.ts
relay: published, dying before the row is marked
[exit 137]
orders=1 | outbox rows=1 unsent=1 | stream entries=1 pending=0
$ WORKER_ROLES=relay node src/programs/worker/main.ts
relay: sent 1
orders=1 | outbox rows=1 unsent=0 | stream entries=2 pending=0

$ node lab/tool.ts consume-naive
... units_sold=6
$ WORKER_ROLES=consumer LAB_CRASH=consumer-before-ack node src/programs/worker/main.ts
consumer: 0e71c461 redelivered=false applied=true
consumer: committed, dying before the acknowledgement
[exit 137]
stream entries=2 pending=2 | pen: in_stock=7 units_sold=3
$ WORKER_ROLES=consumer node src/programs/worker/main.ts
consumer: 0e71c461 redelivered=true applied=false
consumer: 0e71c461 redelivered=true applied=false
stream entries=2 pending=0 | pen: in_stock=7 units_sold=3
```

Two crashes and one duplicate later the order exists once, the event was applied once, and nothing is pending ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The consumer acknowledges before its commit | A crash between the two loses the event for that consumer (not run; it follows from step 7) | The broker forgets the entry at `XACK` |
| A payload the consumer cannot parse | The lab's consumer is written to log it, acknowledge it and move on (not run) | Left unacknowledged it would come back on every restart; a real service moves it to a dead-letter stream |
| Another consumer dies and never returns | Its entries stay pending under its name (not run beyond the restart above) | `XPENDING` listed both entries under `worker-1` ✅[^lab]; another consumer must claim them |
| Two relays run at once | Each locks different rows ✅[^pg-select] | `FOR UPDATE SKIP LOCKED`; the lab ran one relay at a time |
| The `outbox` table grows | Sent rows are never read again | Delete or partition by `sent_at`; see `postgresql/queues-and-events.md` |
| An event is published for a read model only | Still at least once | The read side needs the same `processed_events` check or an update that is naturally idempotent |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Outbox table and a polling relay (chosen) | No lost or phantom events; one more table and one loop; works with any broker | Delay of up to one polling interval; duplicates; the table needs pruning |
| Dual write | Least code | Loses events or invents them on a crash |
| Change data capture reading the database log | No polling, lower delay | A separate system to run (not tried in this lab) |
| Redis Pub/Sub | No stored state, simplest fan-out | At most once; a disconnected reader misses messages |
| Redis Streams with a consumer group | Stored entries, per-consumer pending list, acknowledgements | Entries are kept until trimmed; a dead consumer's entries must be claimed |

## Takeaways
- Record the event in the transaction that changes the data; publish it from a relay.
- Assume every event arrives more than once; record applied event ids in the consumer's own transaction.
- Acknowledge after the commit, never before.
- The relay and the consumer are roles of the worker program, not of the api.
- Pub/Sub is for notices that may be missed; anything that must arrive goes through a stream or a queue with acknowledgements.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/nodejs/express-service-structure-2026-12-16/` — lab run of 2026-12-16 on Node.js 24.22.1 (Windows 11 x64) with PostgreSQL 17.12 and Redis 8.12.0, one run per claim: `out/s5-messaging.txt` (dual write, outbox, the relay crash, both consumers, the consumer crash, Pub/Sub against a stream); the event DTO and the consumer's schema are in `shop/src/orders/events.ts` and `shop/src/inventory/inventory.ts`. [^lab]
- [PostgreSQL 17 documentation: SELECT](https://www.postgresql.org/docs/17/sql-select.html) — PostgreSQL Global Development Group, PostgreSQL 17. Rank 1. Backs: §The Locking Clause, `SKIP LOCKED`. [^pg-select]
- [Transactions](https://node-postgres.com/features/transactions) — node-postgres authors, living. Rank 1. Backs: one client for all statements of a transaction. [^pg-tx]
- [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/) — Redis, living. Rank 1. Backs: consumer groups, pending messages, `XACK`. [^redis-streams]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: at-most-once delivery. [^redis-pubsub]
- [PUBLISH](https://redis.io/docs/latest/commands/publish/) — Redis, living. Rank 1. Backs: the reply is the number of receiving clients. [^redis-publish]
- [Pub/Sub](https://github.com/redis/node-redis/blob/master/docs/pub-sub.md) — node-redis authors, living. Rank 1. Backs: under RESP2, Pub/Sub requires a dedicated connection. [^node-redis-pubsub]
- [Apache Kafka 4.4 documentation: Design](https://kafka.apache.org/44/design/design/) — Apache Software Foundation, Kafka 4.4. Rank 1. Backs: §Message Delivery Semantics. [^kafka-design]
- [Apache Kafka 4.4 documentation: Consumer and Share Consumer Configs](https://kafka.apache.org/44/configuration/consumer-configs/) — Apache Software Foundation, Kafka 4.4. Rank 1. Backs: `enable.auto.commit`, `auto.commit.interval.ms`. [^kafka-consumer]
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms) — RabbitMQ, living. Rank 1. Backs: acknowledgement modes, requeue on connection loss, the redelivery flag. [^rabbit-confirms]
- [RabbitMQ tutorial - "Hello World!"](https://www.rabbitmq.com/tutorials/tutorial-one-javascript) — RabbitMQ, living. Rank 1. Backs: the tutorial's client is amqp.node (`amqplib`). [^rabbit-js]
- [confluent-kafka-javascript](https://github.com/confluentinc/confluent-kafka-javascript) — Confluent, living. Rank 1. Backs: the package name and what it is. [^confluent-js]
- [Transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: the dual-write definition. [^aws-outbox]
- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) — Chris Richardson, living. Rank 3. Backs: the solution, the relay, duplicates. [^outbox]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, living. Rank 3. Backs: recording processed message IDs. [^idem]
- `knowledge/nodejs/express-service/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `nodejs/express-service/service-transports-and-integrations.md` — the worker program and the other edges.
- `nodejs/express-service/service-with-business-areas.md` — the layout and the rule that areas do not import each other.
- `go/packages-modules/service-messaging-and-outbox.md` and `rust/project-structure/service-messaging-and-outbox.md` — the same pattern with Kafka and RabbitMQ run for real.
- `postgresql/queues-and-events.md` — `SKIP LOCKED` queues and `LISTEN`/`NOTIFY` inside PostgreSQL.
- `software-design/architecture-styles/modular-monolith.md` — rule 5 (one transaction, one coordinator), which the outbox row rides on.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — transactions in a Node.js framework.

---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1, edition 2024; Windows 11 x64 native lab of 2026-12-15, one run per scenario, single-node servers in containers", "sqlx 0.9.1 on PostgreSQL 17.12, tokio 1.54.2, serde 1.0.230", "Redis 8.12.0 (redis crate 1.8.5), Apache Kafka 4.4.0 (krafka 0.34.0), RabbitMQ 4.4.2 (lapin 4.13.0)"]
derived-from: [rust/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [rust, project-structure, messaging, event, event-dto, dual-write, transactional-outbox, message-relay, at-least-once, at-most-once, idempotent-consumer, inbox-table, acknowledgement, redis-pubsub, redis-streams, consumer-group, kafka, offset-commit, rabbitmq, redelivery, worker-binary]
ranked-sources: true
---

# Messaging in one Rust service: the publisher, the outbox and the idempotent consumer

## Summary
**TL;DR:** A service that changes its database and also tells a *broker* (a server that stores and forwards messages, such as Redis, Kafka or RabbitMQ) writes to two systems that share no transaction. Publishing inside the use case told a listener about an order that was then rolled back ✅[^s4]. The *transactional outbox* avoids that: the event is a row written in the order's own transaction, and a separate *relay* publishes it afterwards ✅[^outbox] ✅[^s4]. The relay can publish an event twice, and Redis Streams, Kafka and RabbitMQ each handed a message over again when the receiver stopped before confirming it ✅[^s4] ✅[^s4k] ✅[^s4q] (for Kafka under a condition that section 6 spells out), so the receiver must be *idempotent* (handling a message twice has the effect of handling it once): it records each event id in the transaction that applies the effect. In the code, the publishing *business area* (a part of the business with its own rules and tables, such as orders; also called a *domain*) declares a trait, the event has its own wire struct in a small shared crate, and the consumer is an inbound adapter in a second program.
**Use this when:** a use case must change the database and notify another part or another service; you choose between Redis Pub/Sub, Redis Streams, Kafka and RabbitMQ for that; a consumer applied something twice, or acted on data that does not exist; you decide where the event structs and the consumer loop live.
**Not this doc:** HTTP (Hypertext Transfer Protocol), WebSocket and outbound API (application programming interface) adapters → [service-transports-and-integrations.md](service-transports-and-integrations.md); the options compared and why each was dropped → [service-structure-deep-dive.md](service-structure-deep-dive.md); sizing batches and prefetch for throughput → `performance/`; sagas and compensation across services.

## Problem
"Save the order, then publish `order placed`" looks like two lines. Between those two lines sit all the failures: the publish succeeds and the transaction rolls back, so consumers act on an order that does not exist; the transaction commits and the process dies before the publish, so the event is lost; the consumer applies the event and dies before telling the broker, so it gets the event again and charges the customer twice. And if the domain struct itself is serialized onto the queue, renaming one of its fields breaks every consumer.

## Mental model
**Analogy:** signing a form and posting a letter about it are two acts, and something can go wrong between them. So the clerk puts the letter into the out-tray *while signing*: either both happened or neither. A mail run empties the tray later. The courier rings again until someone signs for the letter, so a letter can arrive twice, and the recipient keeps a logbook of letter numbers to recognise the second copy.

**Artifact:** the two tables and the wire form of the lab service ✅[^lab]:
```text
outbox(id, event_id UNIQUE, topic, payload, created_at, sent_at)        the out-tray; sent_at NULL = waiting
processed_events(consumer, event_id)   PRIMARY KEY (consumer, event_id)   the logbook

topic order.placed.v1
{"event_id":"order-1-placed","order_id":1,"customer":"ana","sku":"A-1","quantity":2,"total_cents":2500}
```

## How it works
**6 actors:**
- **The use case** `orders::PlaceOrder::place` — its job: change the business data and state the event, via its transaction and its port `EventRecorder`.
- **The recorder** `OutboxRecorder` (in `api`) — its job: turn the domain event into the wire struct and store it, via `outbox::append` on the caller's connection.
- **The relay** (in `worker`) — its job: publish waiting rows and mark them as sent, via the broker client, then SQL (Structured Query Language).
- **The broker** — its job: keep each message until a receiver confirms it.
- **The consumer** (in `worker`) — its job: decode a message, call the receiving business area inside a transaction, commit, then confirm.
- **The receiving business area** `payments::apply_order_placed` — its job: apply the effect once, via the table `processed_events`.

### 1. The port and the event's two forms
`orders` declares what it needs: `trait EventRecorder { fn record(&self, conn: &mut PgConnection, event: &OrderPlaced) -> … }`. The connection parameter is the point: an implementation that writes through it is inside the order's transaction ✅[^lab].

The event exists twice. `orders::OrderPlaced` is the domain's own struct, without serde. `eventwire::OrderPlacedV1` is the published form, a DTO (data transfer object) in a small crate that the producing program and the consuming program both depend on; the topic name carries the version, and two unit tests pin the exact JSON (JavaScript Object Notation) text and show that a field added by a newer producer is ignored ✅[^lab] ✅[^s1]. The event's id is derived from the fact (`order-1-placed`), so the same order always produces the same id.

### 2. The dual write, shown
With an adapter that published to Redis inside `place`, an order of 9 with 3 in stock went like this: the listener received `order-2-placed`; then the stock check failed and the transaction rolled back; the order was not in the database ✅[^s4]. Moving the publish after the commit removes that case and adds another: a crash between the two loses the event. No ordering of two independent writes removes both.

### 3. The outbox: the event is a row in the same transaction
The pattern: the service first stores the message in the database, as part of the transaction that updates the business data, and a separate process sends it to the broker ✅[^outbox].
```rust
// crates/api/src/adapters.rs (lab; line breaks condensed)
impl orders::EventRecorder for OutboxRecorder {
    async fn record(&self, conn: &mut PgConnection, event: &OrderPlaced) -> Result<(), String> {
        let wire = to_wire(event);                                   // domain event -> wire struct
        let payload = wire.to_json();
        let row = outbox::NewEvent { event_id: &wire.event_id, topic: eventwire::ORDER_PLACED_V1, payload: &payload };
        outbox::append(conn, &row).await.map_err(|e| e.to_string())  // the caller's connection
    }
}
```
With this adapter behind the same port, the failed order left 0 outbox rows, a placed order left 1 waiting row, and the listener received nothing during the request ✅[^s4]. The use case did not change: only the adapter the composition root hands it.

### 4. The relay: two systems again, so a repeat is possible
```rust
// crates/worker/src/lib.rs (lab, condensed: error conversion, logging and the lab's crash switch left out), oldest row first
for row in outbox::fetch_unsent(&mut conn, batch).await? {
    bus.append(&stream, &row.payload).await?;        // step 1: publish
    outbox::mark_sent(&mut conn, row.id).await?;     // step 2: mark
}
```
The relay writes to the broker and to the database, so it has the gap the use case just lost. The pattern's description says as much: the relay might publish a message more than once, so a consumer must be idempotent ✅[^outbox]. Stopped between its two steps, the lab's relay published the same event again after the restart: 2 stream entries for 1 event ✅[^s4]. (Here and below, a process that "stops", "dies" or "is killed" ended itself with `std::process::exit` at a switch the lab put at that line, as a stand-in for a crash; nothing was killed from outside ✅[^lab].) Swapping the steps would lose an event instead of repeating one, and a repeat is the failure a receiver can absorb. The lab's relay polls the table on a timer; the pattern names this *polling publisher* and, as the alternative, *transaction log tailing* ✅[^outbox].

### 5. The consumer: commit first, confirm second, apply once
```rust
// crates/worker/src/lib.rs (lab, condensed in the same way)
let event = OrderPlacedV1::from_json(&delivery.payload)?;       // wire struct
let mut tx = pool.begin().await?;
payments::apply_order_placed(&mut tx, group, &event.event_id, &event.customer, event.total_cents).await?;
tx.commit().await?;                                             // step 1: the database
bus.ack(stream, group, &delivery.id).await?;                    // step 2: the broker

// crates/payments/src/lib.rs: the logbook, in the caller's transaction
let first = sqlx::query("INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING")
    .bind(consumer).bind(event_id).execute(&mut *conn).await?.rows_affected() == 1;
if !first { return Ok(Applied::Duplicate); }
add_amount_due(conn, customer, total_cents).await?;
```
- **The order of the two steps.** Kafka's design notes describe both orders: saving the position before processing is at-most-once, because a crash in between leaves messages unprocessed; processing and then saving the position is at-least-once, because after a crash the first messages the new process receives were already processed ✅[^kafka-design]. The consumer here takes the second order.
- **Apply once.** A consumer is made idempotent by recording the ids of processed messages in the database and discarding a message whose id is already there ✅[^idem-consumer]. The effect here ("add to what the customer owes") is not idempotent by itself, which is why it needs the table. The other route named for this pattern is to define the message's meaning so that a repeat changes nothing ✅[^eip-idem], for example a message that sets a value where this one adds to it.
- **The result.** A consumer without the check, given the relay's two copies, left the customer owing 5000 for an order of 2500. The idempotent one applied the first and skipped the second: 2500, with 1 row in `processed_events` ✅[^s4].
- **Where it lives.** The consumer is an inbound adapter: it calls a public function of `payments`, exactly as an HTTP handler would. It runs in `worker`, which does not link the web framework or the `orders` crate ✅[^s8].

### 6. The same consumer on four brokers
What differs between brokers is how a receiver says "done" and what happens to a message that never got that confirmation.

| Broker and client crate | Publish | Receive | "Done" | A repeat looks like | Lab file |
|---|---|---|---|---|---|
| Redis Pub/Sub (redis 1.8.5) | `PUBLISH`, which returned the number of subscribers reached | `SUBSCRIBE` | Nothing | There are none: a message is delivered once if at all ✅[^redis-pubsub] | ✅[^s4r] |
| Redis Streams with a consumer group (redis 1.8.5) | `XADD` | `XREADGROUP` with the ID `0` for this consumer's unconfirmed entries, then `>` for new ones ✅[^redis-xreadgroup] | `XACK`, which removes the entry from the group's pending list ✅[^redis-xreadgroup] | The entry returned by the read with `0` | ✅[^s4r] ✅[^s4] |
| Kafka 4.4.0 (krafka 0.34.0) | `producer.send`, which returned partition and offset | `consumer.poll` as a member of a group, automatic commits off | `consumer.commit()`, which commits the position of every assigned partition ✅[^krafka] | The same offset again, with no flag | ✅[^s4k] |
| RabbitMQ 4.4.2 (lapin 4.13.0) | `confirm_select`, then awaiting the broker's confirmation of each persistent message | `basic_consume` with `no_ack` off (lapin's `no_ack` disables acknowledgements) ✅[^lapin] | `delivery.ack` | `redelivered` is `true` | ✅[^s4q] |

What the vendors' documents say about the unconfirmed message, and what one run showed:
- **Redis Pub/Sub** keeps nothing: if the subscriber cannot handle a message, for example because it is disconnected, the message is lost ✅[^redis-pubsub]. Of 5 messages, the 3 published before the subscriber connected reached 0 subscribers ✅[^s4r].
- **Redis Streams** remembers each delivered entry in a pending entries list until it is acknowledged ✅[^redis-xreadgroup]. With 2 of 5 entries unacknowledged, `XPENDING` reported 2; a second consumer reading `>` got 0 entries; the first consumer got both back with ID `0` ✅[^s4r].
- **Kafka** describes a consumer's position in a partition as a single number that the consumer saves, and a process that crashes after processing and before saving it will see those messages again ✅[^kafka-design]. After 3 records were handled and the process had ended before its commit, the group had no committed offset at all ✅[^s4k]. Where such a group starts is a client setting, and the lab's client asks for the earliest record ✅[^lab]: the restarted consumer received offsets 0 to 2 again, skipped all three, then committed offset 3 with lag 0 ✅[^s4k]. So this run shows the first start of a group, not a restart from an earlier commit; what the other reset setting would have done is the row "A new Kafka consumer group" under Edge cases.
- **RabbitMQ** requeues any delivery that was not acknowledged when its channel or connection closes, and marks a redelivery ✅[^rabbit-confirms]; with acknowledgements the guarantee is at-least-once, so consumers must de-duplicate or be idempotent ✅[^rabbit-reliability]. After 3 deliveries were handled and the process had ended without acknowledging them, the queue showed 3 messages ready; all 3 arrived again with `redelivered=true` and were skipped ✅[^s4q].

A note on the Kafka client. `krafka` is a Kafka client written in Rust that is still before version 1.0 (0.34.0 here) ✅[^krafka]. It was used for one reason: the alternative, `rdkafka`, is built on the C library librdkafka and compiles it from source, with GNU make or CMake ✅[^rdkafka], and the lab's Windows machine has neither ✅[^lab]. The Kafka row therefore shows how committing an offset behaves, not a recommendation of a client; check a client's maturity before depending on it.

## Worked example
Order 2 (customer bob, 1 × B-2 at 400 cents), followed from the request to a consumer that dies at the worst moment; one run on Redis Streams ✅[^s4]:

| # | Who | Does | What the run printed |
|---|---|---|---|
| 1 | The use case `place` | Inserts the order and the outbox row, commits | `place -> Ok(400)` |
| 2 | `worker relay-once` | Publishes `order-2-placed` as a stream entry, marks the row | "1 event(s) published and marked", exit code 0 |
| 3 | `worker consume-once` | Decodes the entry, calls `apply_order_placed`, commits | "applied" |
| 4 | The same process | Ends itself at the lab's switch before `XACK` | Exit code 87; bob owes 400; 1 entry read and not acknowledged |
| 5 | `worker consume-once`, started again | Reads its pending entry, finds the id in `processed_events`, acknowledges | "(order-2-placed, delivered again): duplicate, skipped"; bob owes 400; 0 not acknowledged |

Between steps 4 and 5 the broker and the database disagree about whether the message was handled. The `processed_events` row written in step 3 is what lets step 5 settle it without charging twice.

## Edge cases
| Case | What happens | Why, or what to do |
|---|---|---|
| The relay dies between publishing and marking | The event is published twice ✅[^s4] | Two systems, no shared transaction; the consumer absorbs it |
| The consumer dies between its commit and the confirmation | The message comes again and is skipped ✅[^s4] ✅[^s4k] ✅[^s4q] | The id was recorded in the committed transaction |
| A consumer that dies never comes back (Redis Streams) | Its pending entries are not handed to another consumer that reads `>` ✅[^s4r] | Another consumer must claim them: Redis calls this message claiming, and since Redis 8.4 `XREADGROUP` has a `CLAIM min-idle-time` option that takes over entries pending for at least that long ✅[^redis-xreadgroup]. Not run here |
| A new Kafka consumer group | The lab's consumer asks for the earliest record when the group has no committed offset ✅[^lab] | `auto.offset.reset` covers the case of no initial offset, and its default in the Java client is `latest` ✅[^kafka-consumer-cfg], which would skip records produced before the group existed: with it, the lab's three records would not have come again |
| Kafka's Java client with default settings | Offsets are committed periodically in the background (`enable.auto.commit` is `true`) ✅[^kafka-consumer-cfg] | Then the commit is not tied to the database transaction. The lab's client had it off and committed by hand after the database commit ✅[^s4k] |
| RabbitMQ with automatic acknowledgement | A message counts as delivered as soon as it is sent; the documentation calls this mode unsafe ✅[^rabbit-confirms] | Use manual acknowledgements for anything that must not be lost |
| A newer producer adds a field | The lab's wire struct ignores it ✅[^lab] | It deliberately has no `deny_unknown_fields`; a breaking change gets a new topic name |
| A message that fails every time | It would be delivered again and again | Needs a retry limit and a place for failed messages (a dead-letter queue). Not run here |
| The outbox table | Sent rows accumulate ✅[^lab] | Delete or archive rows with `sent_at` set. Not run here |
| Two relay processes | Both would read the same waiting rows | The lab runs one. Not run here |

## Trade-offs
| Choice | Gains | Costs |
|---|---|---|
| Publish inside or right after the use case | No table, no relay | A rolled-back order announced, or a committed one never announced ✅[^s4] |
| Transactional outbox with a polling relay | The event exists if and only if the order does ✅[^s4]; the broker can be down while orders are taken | A table, a relay process, a delay of up to one polling interval, and repeats |
| A `processed_events` table | Any effect becomes safe to repeat ✅[^s4] | One insert per message, and a table to prune |
| A message whose meaning makes a repeat harmless | No table | Not every effect can be phrased that way |
| Redis Pub/Sub | Nothing to manage | Nothing is kept for a receiver that is away ✅[^s4r] |
| Redis Streams, Kafka, RabbitMQ | Messages wait for the receiver ✅[^s4r] ✅[^s4k] ✅[^s4q] | Repeats, and a server to run; which of the three fits is a question of ordering, retention and routing beyond this document |

## Takeaways
- Whatever must be true "if and only if the order exists" is written in the order's transaction; the event is such a row ✅[^s4]. [rule-candidate]
- The publishing area declares the port and never sees the broker; the wire struct lives in a small crate both programs share ✅[^lab].
- A consumer commits its database transaction first and confirms to the broker second ✅[^kafka-design]. [rule-candidate]
- Every consumer of a broker that keeps messages is idempotent: the event id is recorded in the transaction that applies the effect ✅[^idem-consumer] ✅[^s4]. [rule-candidate]
- Redis Pub/Sub is for listeners that may miss messages, not for work that must happen ✅[^redis-pubsub].

## Verification status
- Verified: 73 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- Lab source and README: [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md), 2026-12-15, Windows 11 x64 native, Rust and Cargo 1.100.1: the workspace `shop/` (`crates/orders`, `crates/outbox`, `crates/eventwire`, `crates/worker`, `crates/payments`, `crates/brokerlab`, `crates/db/migrations`). [^lab]
- Lab output `out/s1-structure.txt` (`scripts/s1_structure.sh`): `cargo test --workspace`, 9 passed. [^s1]
- Lab output `out/s4-dual-write-and-outbox.txt` (`scripts/probe.sh dual-write outbox`), Redis 8.12.0, PostgreSQL 17.12. [^s4]
- Lab output `out/s4-redis.txt` (`scripts/probe.sh redis`): Pub/Sub against Streams with a consumer group. [^s4r]
- Lab output `out/s4-kafka.txt` (`scripts/s4_kafka.sh`): Apache Kafka 4.4.0 (image `apache/kafka:4.4.0`), krafka 0.34.0. [^s4k]
- Lab output `out/s4-rabbitmq.txt` (`scripts/s4_rabbitmq.sh`): RabbitMQ 4.4.2 (image `rabbitmq:4.4.2`), lapin 4.13.0. [^s4q]
- Lab output `out/s8-worker.txt` (`scripts/s8_worker.sh`): what the `worker` program links. [^s8]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living (read 2026-12-15). Rank 1. Backs: How it works §6, Takeaways (at-most-once delivery). [^redis-pubsub]
- [XREADGROUP](https://redis.io/docs/latest/commands/xreadgroup/) — Redis, living (read 2026-12-15). Rank 1. Backs: How it works §6 (pending entries list, `XACK`, the IDs `>` and `0`), Edge cases (message claiming). [^redis-xreadgroup]
- [Design](https://kafka.apache.org/44/design/design/) — Apache Kafka, 4.4 (read 2026-12-15). Rank 1. Backs: How it works §5 and §6 (message delivery semantics; the consumer's position is a single integer that can be checkpointed), Takeaways. [^kafka-design]
- [Consumer and Share Consumer Configs](https://kafka.apache.org/44/configuration/consumer-configs/) — Apache Kafka, 4.4 (read 2026-12-15). Rank 1. Backs: Edge cases (`enable.auto.commit`, default `true`; `auto.offset.reset`, default `latest`). [^kafka-consumer-cfg]
- [Consumer in krafka::consumer](https://docs.rs/krafka/0.34.0/krafka/consumer/struct.Consumer.html) — krafka maintainers, version 0.34.0 (read 2026-12-15). Rank 1. Backs: How it works §6 (`commit` commits the position of every assigned partition; the version number). [^krafka]
- [Crate rdkafka](https://docs.rs/rdkafka/0.40.0/rdkafka/) — rust-rdkafka maintainers, version 0.40.0 (read 2026-12-16). Rank 1. Backs: How it works §6 (based on librdkafka, compiled from source; the build needs GNU make, or CMake through the `cmake-build` feature). [^rdkafka]
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms) — RabbitMQ, living (read 2026-12-15). Rank 1. Backs: How it works §6 (automatic requeueing, redelivery), Edge cases (automatic acknowledgement mode). [^rabbit-confirms]
- [Reliability Guide](https://www.rabbitmq.com/docs/reliability) — RabbitMQ, living (read 2026-12-15). Rank 1. Backs: How it works §6 (acknowledgements give at-least-once delivery; consumers de-duplicate or are idempotent). [^rabbit-reliability]
- [BasicConsumeOptions in lapin::options](https://docs.rs/lapin/4.13.0/lapin/options/struct.BasicConsumeOptions.html) — lapin maintainers, version 4.13.0 (read 2026-12-15). Rank 1. Backs: How it works §6 (`no_ack`). [^lapin]
- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) — Chris Richardson, microservices.io, living (read 2026-12-15). Rank 3. Backs: Summary, How it works §3 and §4 (the pattern, the relay, repeated publishing, polling publisher and transaction log tailing). [^outbox]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, microservices.io, living (read 2026-12-15). Rank 3. Backs: How it works §5, Takeaways (recording processed message ids). [^idem-consumer]
- [Idempotent Receiver](https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html) — Bobby Woolf, Enterprise Integration Patterns (the site of the book by G. Hohpe and B. Woolf), 2003. Rank 3. Backs: How it works §5 (de-duplication, or semantics that are idempotent). [^eip-idem]

## Related
- [service-structure-deep-dive.md](service-structure-deep-dive.md) — why the publisher is not called inside the use case, and the other options.
- [service-transports-and-integrations.md](service-transports-and-integrations.md) — the other adapters and the second program.
- [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) — one transaction over two business areas, on which the outbox row relies.
- [service-configuration.md](service-configuration.md) — the broker's settings as a per-owner struct.
- `rust/ecosystem/databases-orms-and-pools.md` — sqlx, pools and transactions.
- `rust/async/tokio-runtime-tasks-and-cancellation.md` — tasks, cancellation and shutdown for the relay and consumer loops.

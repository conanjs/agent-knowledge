---
schema: knowledge-doc/v1
type: concept
topic: go/packages-modules
status: verified
applies-to: ["Go 1.27 (go1.27.4, linux/amd64, golang:1.27.4 image), lab of 2026-12-15", "PostgreSQL 17.12 through github.com/lib/pq v1.12.3", "Redis 8.12.0 through github.com/redis/go-redis/v9 v9.24.1", "Apache Kafka 4.4.0 (one node, KRaft) through github.com/twmb/franz-go v1.22.4", "RabbitMQ 4.4.2 through github.com/rabbitmq/amqp091-go v1.17.0"]
derived-from: [go/packages-modules/service-structure-deep-dive.md]
last-verified: 2026-12-15
last-updated: 2026-12-15
tags: [go, golang, messaging, events, dual-write, transactional-outbox, relay, idempotent-consumer, at-least-once, redis-streams, redis-pubsub, kafka, rabbitmq, event-dto, worker-binary, skip-locked]
ranked-sources: true
---

# Messaging in a Go service: event DTOs, the outbox, and consumers that survive a crash

## Summary
**TL;DR:** A business area that must tell other processes "this happened" writes the event as a row in its own database transaction (the outbox), and a relay in a second binary sends the rows to the broker afterwards; publishing directly produced, in the lab, an event for an order that did not exist. Delivery is then at least once, so the consuming area records each event ID in the same transaction as its change and acknowledges the message only after that commit. With that in place, killing the relay (on Redis) or the consumer (on Redis Streams, Apache Kafka 4.4.0 and RabbitMQ 4.4.2, one run each) ended every time with each event applied exactly once.
**Use this when:** an area of a Go service publishes or consumes messages through Redis, Kafka or RabbitMQ; you decide where the publisher, the consumer loop and the event struct go; you see duplicate or missing events after a deploy or a crash; or you choose between Redis Pub/Sub and a queue.
**Not this doc:** HTTP, WebSocket, external APIs and jobs → `go/packages-modules/service-transports-and-integrations.md`; the layout these pieces sit in → `go/packages-modules/service-with-internal-modules.md`; the reasoning and the rejected options → `go/packages-modules/service-structure-deep-dive.md`; outbox and queue tables from the database's side → `postgresql/queues-and-events.md`.

## Problem
"Place an order" has to do two things: change rows in the database, and tell other parts of the system (another business area's process, another service) that an order was placed. The database and the broker are two systems with no shared transaction. Written as two calls in a row, the pair fails in both orders ✅[^lab]:

| Order of the two writes | Failure injected | What was left behind |
|---|---|---|
| Publish, then commit | The payment is declined; the transaction rolls back | The consumer received `orders.placed order_id=1`; rows in `orders` with id 1: **0** |
| Commit, then publish | The broker cannot be reached | Order rows: 1; events: **0**; the caller got an error for an order that exists |

This is the *dual write* problem: an application writes to two different systems, and a failure in one of the writes leaves the data inconsistent ✅[^outbox-aws]. A second problem hides behind it: any fix that retries sending will sometimes send twice, so the receiving side must cope with repeats.

In this doc orders, inventory and payments are *business areas*, each one Go package; "module" in Go means the whole `go.mod` unit. Abbreviations: DTO (data transfer object: a struct that exists only to define a wire format), SQL (Structured Query Language), JSON (JavaScript Object Notation), ID (identifier), HTTP (Hypertext Transfer Protocol), API (application programming interface).

## Mental model
**Analogy:** an office with an outgoing-mail tray. A clerk who finishes a file does not walk to the post office: the letter goes into the tray *in the same motion* as the file goes into the cabinet. A mail runner empties the tray on a round and ticks each letter off after posting it. If the runner trips between posting and ticking, the letter is posted again on the next round, so every letter carries a reference number and the recipient keeps a list of the numbers already handled.

Terms: a **broker** is a separate server that stores messages and hands them to consumers (Redis, Kafka, RabbitMQ). A **topic**, **stream** or **exchange** is a named channel on it. A **consumer group** is a set of processes that share the work of one channel: each message goes to one member. **At least once** means a message is never lost but may arrive again; **at most once** means it may be lost but never arrives again ✅[^kafka-design]. **Idempotent** means handling a message twice leaves the same result as handling it once.

**Artifact:** the two tables and the one interface that carry the idea ✅[^lab]:
```sql
CREATE TABLE outbox (                      -- written by the publishing area, in its transaction
    id         bigserial PRIMARY KEY,
    event_id   text NOT NULL UNIQUE,
    topic      text NOT NULL,
    payload    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    sent_at    timestamptz                 -- NULL until the relay has published it
);
CREATE TABLE processed_events (            -- written by the consuming area, in its transaction
    consumer text NOT NULL,
    event_id text NOT NULL,
    PRIMARY KEY (consumer, event_id)
);
```
```go
// internal/orders/events.go: what orders needs, declared by orders
type EventRecorder interface {
	Record(ctx context.Context, tx *sql.Tx, topic, eventID string, payload []byte) error
}
```

## How it works

### 1. The actors, and where each one's code lives

Six actors. LOCAL means inside one process; NETWORK means a socket to another process.

- **`orders` facade** (in the `cmd/api` process) — its job: writes the order and its event in one transaction, via `orders.EventRecorder`.
- **PostgreSQL** — its job: holds the business rows, the `outbox` rows and `processed_events`, via SQL.
- **Relay** (in the `cmd/worker` process, code in `internal/platform/outbox`) — its job: moves unsent `outbox` rows to the broker, via a poll every `WORKER_RELAY_INTERVAL`.
- **Broker** — its job: keeps each message until a consumer has acknowledged it.
- **Consumer loop** (in the `cmd/worker` process, code in `internal/platform/redisbus`, `kafkabus` or `rabbitbus`) — its job: reads messages and acknowledges them, via the broker's client library.
- **`inventory` facade** — its job: applies the event once, via `inventory.HandleOrderPlaced`.

```text
cmd/api process            PostgreSQL                    cmd/worker process                   broker
 orders.PlaceOrder ──1───▶ order row + outbox row
                           (one transaction)
                           outbox rows   ◀─2 select──── outbox.Relay ──3 publish────────────▶ topic
                           sent_at       ◀─4 update──── outbox.Relay
                                                        consumer loop ◀─5 deliver──────────── topic
                                                          │ 6 call (LOCAL)
                                                          ▼
                           processed_events ◀─7 one tx─ inventory.HandleOrderPlaced
                           + sales
                                                        consumer loop ──8 acknowledge───────▶ topic
```

1. **`orders` → PostgreSQL** (NETWORK, inside the order's transaction): after the order row, the stock change and the payment, `recordPlaced` marshals the event DTO and calls `Record(ctx, tx, …)`, which inserts one `outbox` row. Commit or rollback now covers both. A declined order left `orders=0 outbox=0`; an accepted one `orders=1 outbox=1` ✅[^lab].
2. **Relay → PostgreSQL** (NETWORK): `SELECT … WHERE sent_at IS NULL ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`. With `SKIP LOCKED`, rows that cannot be locked at once are skipped, which the PostgreSQL manual describes as a way to avoid lock contention between several consumers of a queue-like table ✅[^pg-select]. A second relay therefore takes other rows instead of waiting.
3. **Relay → broker** (NETWORK): publishes each row's payload, with the event ID as the message key or ID.
4. **Relay → PostgreSQL**: `UPDATE outbox SET sent_at = now()`, then commit.
5. **Broker → consumer loop** (NETWORK): delivers the message.
6. **Consumer loop → `inventory`** (LOCAL call): `inventory.HandleOrderPlaced` with the payload bytes.
7. **`inventory` → PostgreSQL** (NETWORK, one transaction): insert the event ID into `processed_events`; if that insert added a row, apply the change.
8. **Consumer loop → broker** (NETWORK): acknowledge, only after step 7 returned without error.

Storing the message in the database as part of the business transaction, with a separate process that sends it to the broker, is the transactional outbox pattern; its description names the same catch: the relay might publish a message more than once, so consumers must be idempotent ✅[^outbox-ms].

Ownership, by the rule "the area that needs something declares it" ✅[^lab]:

| Piece | Package | Knows a broker library? |
|---|---|---|
| Event DTO `PlacedEvent`, topic name, `EventRecorder` interface | `internal/orders` | no |
| `outbox.Store.Record`, `outbox.Relay`, its `Publisher` interface | `internal/platform/outbox` | no |
| `Publish`, `Consume` for one broker | `internal/platform/redisbus`, `kafkabus`, `rabbitbus` | yes, one each |
| `HandleOrderPlaced`, its own event struct, `RecordSale` | `internal/inventory` | no |
| Choosing the broker, starting relay and consumer | `cmd/worker` | imports all three adapters |

`cmd/api` links no broker client at all: it only writes `outbox` rows ✅[^lab].

### 2. The event is a DTO with two owners' views

`orders.PlacedEvent` is a wire contract like an HTTP response: a struct of its own, mapped from the domain type by `NewPlacedEvent`, with a `version` field and an `event_id` ✅[^lab]:

```json
{"event_id":"FZ2DAXFV2CO5VHBNIL4VXFC775","type":"orders.placed","version":1,"order_id":2,"sku":"pen","qty":2,"total_cents":300}
```

The consuming area does not import that struct (business areas do not import each other). `inventory` declares the three fields it reads:

```go
type orderPlaced struct {
	EventID string `json:"event_id"`
	SKU     string `json:"sku"`
	Qty     int    `json:"qty"`
}
```

A field that orders adds later does not touch inventory. A payload without an event ID, a SKU (stock-keeping unit) or a positive quantity is refused with `inventory.ErrBadEvent`, and the worker's code drops such a message instead of retrying it; no lab run exercised that branch.

### 3. The idempotent consumer

Recording the IDs of processed messages in the database, in a table of their own or in the business rows, is the idempotent-consumer pattern ✅[^idem-ms]. The lab's version ✅[^lab]:

```go
err = sqldb.InTx(ctx, s.db, func(tx *sql.Tx) error {
	res, err := tx.ExecContext(ctx,
		`INSERT INTO processed_events (consumer, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
		consumerName, eventID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil // seen before: change nothing
	}
	applied = true
	return addSale(ctx, tx, sku, qty)
})
```

The insert and the change share one transaction, so "recorded but not applied" and "applied but not recorded" cannot happen.

### 4. Acknowledge after the commit, on every broker

A consumer that saves its position before processing loses the message if it crashes in between; one that processes first and saves its position afterwards gets the message again ✅[^kafka-design]. The second order plus an idempotent handler is the combination that neither loses nor double-applies. What "save the position" means differs per broker:

| | Redis Stream + consumer group | Apache Kafka | RabbitMQ |
|---|---|---|---|
| Publish | `XADD` | Produce to a topic | Publish to an exchange; a fanout exchange copies to every bound queue ✅[^rabbit-amqp] |
| One consuming area is | A consumer group on the stream | A consumer group on the topic | A durable queue bound to the exchange (`orders.placed.inventory`) |
| Acknowledge | `XACK` per entry | Commit the group's offset | `ack` per delivery |
| After a consumer dies | Its entries stay in the group's pending list; reading with an ID other than `>` returns that consumer's own pending entries ✅[^redis-streams] | The group resumes from the last committed offset; with none committed, the client's start-offset setting decides (Edge cases) | Unacknowledged deliveries are requeued when the channel or connection closes; a redelivery is flagged ✅[^rabbit-confirms] |
| What the client must get right | Read its own pending entries first (`0`), then new ones (`>`) | Auto-commit: the Java client's `enable.auto.commit` defaults to `true`, every 5 s ✅[^kafka-config]; franz-go also auto-commits every 5 s unless `DisableAutoCommit` is set ✅[^kgo] | Automatic acknowledgement mode, which the manual calls unsafe ✅[^rabbit-confirms]; the lab consumes with manual acknowledgement and a prefetch of 1 |
| Publisher must also | — | — | Use publisher confirms: a persistent message routed to a durable queue is confirmed once written to disk ✅[^rabbit-confirms] |

**Redis Pub/Sub is not in the table.** Its delivery is at most once: a message sent while a subscriber is disconnected is lost for good, and the Redis documentation points to Streams for stronger guarantees ✅[^redis-pubsub]. `PUBLISH` returns the number of clients that received the message ✅[^redis-publish], and in the lab that number was 0 for each of the 5 messages sent while the subscriber was away: published 10, received 5, lost 5. The same 10 through a Stream with a consumer group: 5 while connected, 5 after coming back, lost 0 ✅[^lab]. Pub/Sub fits a live notice that may be missed; it does not fit an event.

## Worked example
Three crashes, each run once with real processes; `kill` is the process ending itself with `SIGKILL` at a marked line (exit status 137). Stock and sales are counted in PostgreSQL 17.12.

**A. The relay dies between "publish" and "mark as sent"** (Redis 8.12.0) ✅[^lab]

| Step | `outbox` unsent / sent | Entries in the stream | `units_sold(pen)` |
|---|---|---|---|
| 1 order for 1 pen placed | 1 / 0 | 0 | 0 |
| Relay publishes, is killed before the `UPDATE` | 1 / 0 | 1 | 0 |
| A new relay runs | 0 / 1 | **2** | 0 |
| Consumer group `inventory-naive` (counts every delivery) | | | **2** |
| Sales cleared; consumer group `inventory` (records event IDs): first delivery `applied=true`, second `applied=false` | | | **1**, `processed_events=1` |

**B. The consumer dies after its database commit, before the acknowledgement** (3 orders of 1 pen, 3 events) ✅[^lab]

| | Redis 8.12.0 | Kafka 4.4.0 | RabbitMQ 4.4.2 |
|---|---|---|---|
| Before the kill | event 1 `applied=true` | offset 0 `applied=true` | delivery 1 `applied=true` |
| State after the kill | `units_sold(pen)=1 processed_events=1` | same | same |
| Broker's own tool after the kill | `redis-cli XPENDING`, in a rerun of this step: 3 entries pending, all owned by consumer `worker-1` | `kafka-consumer-groups.sh`: `CURRENT-OFFSET -`, `LOG-END-OFFSET 3` | `rabbitmqctl list_queues`: `messages_ready 3`, `messages_unacknowledged 0` |
| Deliveries after the restart | 3, all `redelivered=true` (the lab adapter's mark for an entry read from its pending list); the first `applied=false` | offsets 0, 1, 2, because the lab's client starts a group with no committed offset at the oldest record; offset 0 `applied=false` | 3; the first `redelivered=true applied=false`, the others `redelivered=false` |
| End state | `units_sold(pen)=3 processed_events=3` | same; `CURRENT-OFFSET 3`, `LAG 0` | same; queue `0` ready, `0` unacknowledged |

On all three, the first event reached the handler twice and changed the sales count once.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "The message says redelivered, so it was processed" | In run B on Redis all 3 entries came back marked `redelivered=true`, although the handler had seen only the first | The client had fetched the 3 entries in one read, so all 3 were in its pending list, and the lab's adapter marks whatever it reads from that list (Redis sends no redelivery flag; it keeps a delivery count per pending entry). On RabbitMQ the flag is the broker's own. Either way it means "delivered before", not "handled" ✅[^lab] |
| Kafka has no redelivery flag | Every delivery in run B printed `redelivered=false`, including the repeated offset 0 | A Kafka consumer just reads from an offset; only the handler's table can tell a repeat ✅[^lab] |
| A Kafka group that has no committed offset | It starts where `auto.offset.reset` says: `latest` by default in the Kafka consumer configuration ✅[^kafka-config], so by that definition the records already in the topic are skipped (not run in the lab) | In run B no offset had been committed before the kill. The lab's franz-go client sets `ConsumeResetOffset(kgo.NewOffset().AtStart())`, which the package documents as the equivalent of `earliest` ✅[^kgo]; that is why offsets 0 to 2 arrived ✅[^lab] |
| A restarted Kafka consumer seems idle at first | The dead member's partitions are given away only after the session timeout (`session.timeout.ms`, default 45 s in the Java client ✅[^kafka-config]; the lab set 6 s) | The broker waits before declaring a silent member dead |
| RabbitMQ: `guest`/`guest` works on the developer's machine and not from another container | The broker refuses the login of a remote client | By default the `guest` user may connect only over a loopback interface ✅[^rabbit-access]; the lab creates its own user |
| RabbitMQ: the event is published before the queue exists | A fanout exchange with no bound queue has nowhere to copy the message | The lab's worker declares the exchange, the queue and the binding at start, before the relay publishes ✅[^lab] |
| A payload that can never be handled | An error from the handler leaves it unacknowledged, so it comes back | Decide per error: the lab's worker code drops `ErrBadEvent`; Redis exposes a delivery counter per pending entry for moving such messages aside ✅[^redis-streams] |
| A consumer that stays dead | Its pending Redis entries wait for it by name | Another consumer has to claim them (`XAUTOCLAIM`, Redis ≥ 6.2 ✅[^redis-streams]); not run in the lab |
| Events must arrive in order | The relay publishes in `id` order, one batch per transaction; with two relays and `SKIP LOCKED`, batches can interleave | Ordering needs one relay, or a broker-side key that keeps related events together; not measured in the lab |
| The `outbox` and `processed_events` tables grow | Nothing deletes rows | Sent rows and old event IDs need a retention job; `postgresql/queues-and-events.md` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Outbox with a polling relay (the lab's choice) | No event without its change, no change without its event ✅[^lab]; needs only the database | A second process; events leave after the poll interval; duplicates |
| Outbox read by change data capture (a tool that reads the database's change log and publishes each `outbox` insert) | No polling | One more system to run; an alternative the pattern's descriptions list ✅[^outbox-aws]; not run here |
| Publish directly after commit | Simplest | A lost event when the broker cannot be reached at that moment ✅[^lab], or when the process dies between the two steps; acceptable only for notices that may be missed |
| Redis Streams | One server already present in many stacks; consumer groups and pending entries ✅[^redis-streams] | Recovery of a dead consumer's entries is the application's job |
| Kafka | A log that many groups can read from any offset | Partitions, group rebalances and offset commits to understand; a heavier server (the image used here is 705 MB) |
| RabbitMQ | Per-message acknowledgement, routing through exchanges ✅[^rabbit-amqp] | Queues, bindings and confirms must be declared and used correctly |

## Takeaways
- Never publish to a broker inside or right after a database transaction for an event that must not be lost: write an outbox row in that transaction. [rule-candidate]
- A consumer's handler records the event ID and makes its change in one transaction, and the message is acknowledged only after that commit. [rule-candidate]
- Turn off the client's automatic acknowledgement or automatic offset commit. [rule-candidate]
- The publishing area owns the event DTO; each consuming area declares its own struct for the fields it reads.
- Broker client libraries live in technical packages and are linked only into the binary that runs relay and consumers.

## Verification status
- Verified: 40 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- `research/go/go-service-structure-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64) on an internal Docker network: `out/run-db.txt` (D3 dual write and outbox, D4 Redis Pub/Sub against a Stream, D5 relay killed, D6 consumer killed; PostgreSQL 17.12, Redis 8.12.0), `out/run-brokers.txt` (K1–K2 Apache Kafka 4.4.0, R1–R2 RabbitMQ 4.4.2, one run each, with each broker's own command-line tool), `out/review-rerun.txt` (D6 run again with `XPENDING` read from `redis-cli` after the kill), `out/run-structure.txt` (S1: what each binary links). [^lab]
- [PostgreSQL 17 documentation: SELECT](https://www.postgresql.org/docs/17/sql-select.html) — PostgreSQL Global Development Group, PostgreSQL 17. Rank 1. Backs: §The Locking Clause, `SKIP LOCKED`. [^pg-select]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: at-most-once delivery, the pointer to Streams. [^redis-pubsub]
- [PUBLISH](https://redis.io/docs/latest/commands/publish/) — Redis, living. Rank 1. Backs: the reply is the number of receiving clients. [^redis-publish]
- [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/) — Redis, living. Rank 1. Backs: consumer groups, pending entries, the `>` ID, the delivery counter, `XAUTOCLAIM`. [^redis-streams]
- [Apache Kafka 4.4 documentation: Design](https://kafka.apache.org/44/design/design/) — Apache Software Foundation, Kafka 4.4. Rank 1. Backs: §Message Delivery Semantics. [^kafka-design]
- [Apache Kafka 4.4 documentation: Consumer Configs](https://kafka.apache.org/44/configuration/consumer-configs/) — Apache Software Foundation, Kafka 4.4. Rank 1. Backs: `enable.auto.commit`, `auto.commit.interval.ms`, `auto.offset.reset`, `session.timeout.ms` defaults. [^kafka-config]
- [Package kgo](https://pkg.go.dev/github.com/twmb/franz-go/pkg/kgo) — franz-go authors, v1.22.4. Rank 1. Backs: `DisableAutoCommit`, the 5 s auto-commit default, `CommitRecords`, `ConsumeResetOffset`. [^kgo]
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms) — RabbitMQ, RabbitMQ 4.4. Rank 1. Backs: acknowledgement modes, requeue on connection loss, the redelivery flag, publisher confirms. [^rabbit-confirms]
- [AMQP 0-9-1 Model Explained](https://www.rabbitmq.com/tutorials/amqp-concepts) — RabbitMQ, living. Rank 1. Backs: exchanges, bindings, the fanout exchange. [^rabbit-amqp]
- [Authentication, Authorisation, Access Control](https://www.rabbitmq.com/docs/access-control) — RabbitMQ, RabbitMQ 4.4. Rank 1. Backs: the `guest` user and loopback connections. [^rabbit-access]
- [Transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: the dual-write definition, change data capture as an alternative. [^outbox-aws]
- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) — Chris Richardson, living. Rank 3. Backs: the solution, the relay, duplicates. [^outbox-ms]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, living. Rank 3. Backs: recording processed message IDs. [^idem-ms]
- `knowledge/go/packages-modules/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `go/packages-modules/service-structure-deep-dive.md` — why the outbox and not a direct publish, among the other decisions.
- `go/packages-modules/service-transports-and-integrations.md` — the other adapters, and what `cmd/api` and `cmd/worker` each wire.
- `go/packages-modules/service-with-internal-modules.md` — `*sql.Tx` passed across areas, which the outbox recorder relies on.
- `go/packages-modules/service-configuration.md` — how `cmd/worker` reads only the chosen broker's variables.
- `postgresql/queues-and-events.md` — `SKIP LOCKED`, outbox and inbox tables, deduplication.
- `go/best-practices/services-and-operations.md` — shutdown order and retries.

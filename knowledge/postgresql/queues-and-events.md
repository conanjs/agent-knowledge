---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 SQL", "Queue and inbox examples on 18.3 and 19.0"]
last-updated: 2026-12-03
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-03 }
tags: [queue, outbox, inbox, idempotency, skip-locked, notify, synchronization]
---

# Syncing work and events between the application and other systems

## Summary
**TL;DR:** Write the "work to send" in the same transaction as the business change, so that no work is lost between two writes. The sender may have to deliver **more than once**; the receiver handles it as once by using an event key and one transaction that both records the event and updates the data. This is a design pattern built on PostgreSQL's commit, lock and constraint semantics, not an "exactly once" option of the server. ✅[^tran][^insert][^select][^lab]

**Use this when:** taking an order must be followed by a notification, several workers take jobs from the same place, or the target system receives an event again after a timeout.

**Depth:** the gap between commit and send, outbox and inbox, leases and acknowledgements, an instant signal versus durable storage, the limits of ordering, and the scope of deduplication.

## What has to be kept in sync?

| The two sides that must agree | Mechanism | What the mechanism does not do |
|---|---|---|
| Two sessions competing for one job row | Transactions, row locks and `SKIP LOCKED` | No guarantee of strict order; a worker skips jobs that another session has locked, and does not unlock them on that session's behalf. ✅[^select][^lock] |
| The database and the service that receives events | *Outbox* = a durable outgoing mailbox at the source; *inbox* = a ledger of the events already processed at the target | Does not turn two systems into one transaction. Retries, deduplication keys and reconciliation are still needed. ✅[^tran][^insert] |
| A connected worker that needs waking up | `LISTEN`/`NOTIFY` after commit, plus a periodic scan of the durable table | No replay history for a session that was not listening. ✅[^listen][^notify] |
| Two PostgreSQL instances whose data must converge | Physical or logical replication | Does not describe a business action such as "send an email", and does not replace the application's send and receive log. See [replication](replication-and-recovery.md). ✅[^pub] |

## One path from request to effect

**Four actors:** the service receives the request; the source PostgreSQL holds the order and the outgoing mailbox; the worker delivers the event; the receiver keeps the deduplication ledger and applies the change. `service → [order + outbox] → worker → [inbox + effect] → acknowledgement → worker`. Square brackets mark **one transaction in exactly one database**.

1. **Service → source:** in one `BEGIN ... COMMIT`, write order 42 and the row `outbox(id=7, event_id='evt-7', state='ready')`. This minimal example tests the hand-off mechanism; a real system also has to store the event content or a stable reference to it, for example `aggregate_id=42, version=1`. In the lab, a rollback removes both the order and the intent to send. A unique-key error on a repeated request needs its content or request key compared, rather than every conflict being treated as success. ✅[^tran][^insert][^lease]
2. **Worker → source:** take a batch, mark it `working`, set a holding deadline (*lease*) and a new claim identifier; commit early. The worker calls the outside service **after** that commit. Two workers in the lab: one session holds job 1, the other uses `SKIP LOCKED` and takes job 2; an "all pending jobs" screen that read this way would miss job 1. ✅[^select][^lab]
3. **Worker → target:** send a stable `event_id` on every attempt. If the target is a database you control, write the unique key into the inbox and apply the change in the **same** transaction. In the lab, one rollback followed by two deliveries of `evt-7` moved the counter only from 0 to 1. ✅[^tran][^insert][^lab]
4. **Worker → source:** mark the job sent only after seeing the acknowledgement, and only while it still owns the same claim. If the worker dies after the target received the event but before marking it, another worker sends it again; that is why step 3 must be designed. If the target is an outside provider with no deduplication key and no status lookup, one key in the source PostgreSQL cannot promise that an email or a payment happens only once. This is an inference from two independent commit boundaries. ✅[^tran]

## The atomic claim pattern

Table contract: `outbox(id bigint PRIMARY KEY, event_id text UNIQUE NOT NULL, state text NOT NULL, lease_until timestamptz, claim_token uuid)`. `$1` is a new token for this claim, `$2` is a positive, bounded batch size. The 30-second lease is an **illustration**, not a PostgreSQL default. `statement_timestamp()` gives the time the statement started, unlike `now()`, which gives the start of the transaction. ✅[^clock][^select]

```sql
WITH picked AS (
  SELECT id FROM outbox
  WHERE state='ready' OR (state='working' AND lease_until <= statement_timestamp())
  ORDER BY id FOR UPDATE SKIP LOCKED LIMIT $2
)
UPDATE outbox AS o
SET state='working', claim_token=$1, lease_until=statement_timestamp()+interval '30 seconds'
FROM picked WHERE o.id=picked.id
RETURNING o.id,o.event_id,o.claim_token;
```

After the target service acknowledges, for example: `UPDATE outbox SET state='sent',lease_until=NULL WHERE id=$1 AND claim_token=$2 AND state='working' RETURNING id`. The lab let the first claim expire and then **reassigned** job 7: the old token updated 0 rows, the new token updated 1. Expiry only allows a new claim; if the job has not been reassigned yet, the old token still matches the SQL condition above. Neither result proves that the outside system has not received the event. If a batch takes longer than the lease, extend the lease conditionally or shrink the batch. Cap the retries, store the errors and monitor the age of the oldest job. If the events of each order must arrive in sequence, you need a version per **order** and a rule at the target for handling gaps; `ORDER BY id SKIP LOCKED` alone cannot do it. ✅[^select][^upd][^seq][^lease]

| Stop point | After a restart | Sign to check |
|---|---|---|
| The source rolls back | No order and no intent to send | Check that both are written in the same transaction. ✅[^tran] |
| The source committed; no worker has taken the job yet | The job is still `ready` and can be taken later | The age of the oldest row grows if the workers stop. ✅[^tran] |
| A worker dies after its claim | Once the lease expires, another claim can take the job; the old worker may still be running | Compare `claim_token` when marking; deduplication at the target is still required. ✅[^upd][^insert] |
| Received, but the acknowledgement was lost | The same `event_id` is sent again | The inbox key is unique within one consumer; with several independent consumers, use the key `(consumer,event_id)`. Keys must be kept for at least the replay window you accept. ✅[^insert][^lab] |

**`NOTIFY` is a doorbell, not a mailbox:** start the listener with `LISTEN`, **commit first**, then read the initial state in a new transaction; after that, handle the signals, and scan to catch up after a reconnect. The same channel and the same payload sent several times in one transaction are delivered **once**; different payloads are always delivered separately. Notifications are delivered when the sending transaction commits; a receiving session that is inside a transaction passes them to its client only when that transaction ends. Do not put secret data in the payload; use the signal only as a cue to read a table that has access control. ✅[^listen][^notify]

The doorbell has limits too. The payload must be shorter than 8000 bytes in the default configuration. The notification queue (8 GB in a standard installation) is not cleaned up while a session that has run `LISTEN` keeps a transaction open for a long time; once the queue is full, every transaction that calls `NOTIFY` **fails at commit**. If `NOTIFY` is in the same transaction as the outbox row, the business transaction itself is rolled back. A `LISTEN` registration belongs to the session and is lost when the session ends, so the listener needs a connection that keeps its session, and it must not hold a transaction open; monitor `pg_notification_queue_usage()`. ✅[^listen][^notify] Review lab on 18.3/19.0: `a`, `a`, `b` sent in one transaction reached the listener as `a`, `b`, and only after the commit; a 7999-byte payload was received, an 8000-byte one failed with `22023`. With `max_notify_queue_pages=64` and the listener sitting inside a transaction, the server warned that the queue was 50% full, naming the PID of the session holding it back, then `pg_notify` failed with `54000` "too many notifications in the NOTIFY queue"; `BEGIN; INSERT` into the outbox, `pg_notify(...)`, `COMMIT` failed at `COMMIT`, and the outbox row was gone. ✅[^rerun]

## References
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — PostgreSQL Global Development Group, living. Backs: the local commit boundary; the outbox design is this doc's own inference. [^tran]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — same author, living. Backs: deduplication through a constraint. [^insert]
- [SELECT](https://www.postgresql.org/docs/18/sql-select.html) — same author, living. Backs: SKIP LOCKED, and why it gives an incomplete view. [^select]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — same author, living. Backs: the lifetime of a lock. [^lock]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — same author, living. Backs: conditional claim and acknowledgement. [^upd]
- [Date/Time Functions and Operators](https://www.postgresql.org/docs/18/functions-datetime.html) — same author, living. Backs: the transaction clock and the statement clock. [^clock]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — same author, living. Backs: limits on the order in which numbers are handed out. [^seq]
- [LISTEN](https://www.postgresql.org/docs/18/sql-listen.html) — same author, living. Backs: how to start listening; the registration is lost when the session ends. [^listen]
- [NOTIFY](https://www.postgresql.org/docs/18/sql-notify.html) — same author, living. Backs: timing, folding duplicate notifications, scope, the payload limit, a full queue. [^notify]
- [Publication](https://www.postgresql.org/docs/18/logical-replication-publication.html) — same author, living. Backs: replicating table changes. [^pub]
- [Two-worker and inbox lab](../../research/postgresql/application-lab/core.sql) — measures contention and the effect on the counter. [^lab]
- [Outbox and acknowledgement-ownership lab](../../research/postgresql/application-lab/boundary-contracts.sql) — rolling back both rows together, expiry, and reassignment before the acknowledgement. [^lease]
- Review lab on 2026-12-01 — images `postgres:latest` (18.3) and `postgres:19` (19.0): the listener is a second `dblink` connection (`LISTEN ch`, read with `dblink_get_notify`); `NOTIFY` sent inside and outside a transaction, payloads of 7999/8000 bytes; a separate cluster ran with `max_notify_queue_pages=64`, the listener holding a transaction open while about 300 `pg_notify` calls with 7990-byte payloads were sent, then a transaction that writes the outbox together with `pg_notify` was tried. Backs: folding notifications, the payload limit, a full queue making the commit fail. [^rerun]

## Related
- [Transactions and locks](transactions-and-locks.md)
- [Replication and recovery](replication-and-recovery.md)

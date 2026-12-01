---
schema: deep-dive/v1
topic: software-design/batch-commands
status: verified
applies-to: ["PostgreSQL 17.12; isolation-level and lock_timeout variants also on 19.0; postgres.sh also on 18.7 and 19.0", "READ COMMITTED; REPEATABLE READ and SERIALIZABLE in the §2 contrast", "TypeORM 0.3.31 transaction API"]
last-verified: 2026-12-01
last-updated: 2026-12-01
synthesized-into:
  - { path: software-design/batch-commands/verification-playbook.md, on: 2026-12-01 }
tags: [synchronization, transactions, isolation, idempotency, outbox, retries]
---

# Synchronizing a write: who gets the seat, how much is written, how resends behave

## Summary
**TL;DR:** A transaction answers "do these changes in one store stand or fall together?". A condition on the write itself answers "who gets the seat?". A receipt answers "did my earlier attempt succeed?". These are three questions that need three kinds of evidence.

**Use this when:** two processes may take the same work, a caller retries after losing a response, or saving an order must be followed by a notification.

**Depth:** concurrency versus mutual exclusion, choosing a mechanism by who owns the state, a timeline of two real PostgreSQL sessions, a batch that matches only partly, retries and the outbox. The examples connect only to a throwaway database holding fake seats; no external service is called.

## 1. Choose the scope of the guarantee before choosing a lock

An *invariant* is something that must still be true after every successful write. Example: in the seat table of **one** show, seat 101 has at most one holder. A lock is like the key to a ticket office: whoever holds it may edit the ledger, but the key to one office does not control another office's ledger.

| What do you need? | Mechanism and conditions | What the mechanism does not promise |
|---|---|---|
| Wait for two independent reads | `Promise.all` collects results inside one process | It does not limit how many tasks were started, does not lock a seat, and does not cancel the remaining tasks ✅[^1] |
| Let at most one / `k` tasks use a local resource | A mutex is one key; a semaphore is `k` tickets. Example: limit reads in flight to 4 **in one process** | Two processes have two sets of 4 tickets, not one shared limit of 4. This follows from the sharing scope; see [shared state](../../concurrency/shared-state-and-data-races.md) |
| Take a seat only if it is free, the seat row already exists | `UPDATE ... WHERE holder IS NULL RETURNING id`; at `READ COMMITTED`, if the statement had to wait for another session's update and that session commits, the condition is re-evaluated on the committed row version | It does not refuse the whole list when only some seats match ✅[^2][^3] |
| Create one record for a key that does not exist yet | Primary key or `UNIQUE` on exactly the business key in **one table**; `INSERT ... ON CONFLICT ...` states how to handle the conflict | Two tables with their own constraints do not form one shared constraint. A shared claim table works if every write path uses it ✅[^4] |
| Coordinate several write paths into the same database | A transaction-level advisory lock, the same identifier for the same resource, every writer takes part; after the lock is granted, re-read with a *new statement* at `READ COMMITTED` | The lock does not check rules by itself or protect an external source. When locking several resources, agree on the order of the **actual lock identifiers**; this does not rule out every kind of deadlock ✅[^2][^5] |
| Two changes in the same store become durable or are lost together | One transaction, one connection; in TypeORM 0.3.31 every participating operation uses the transaction's `EntityManager` | Calls through the global entity manager, even to the same database, calls to another store, sending mail or publishing remote messages do not become part of the transaction ✅[^6][^7] |

## 2. One contended seat, step by step

**Three actors:**
- **Session A** — its job: take the seat for A, via one database connection.
- **Session B** — its job: take the same seat for B, via another connection.
- **PostgreSQL** — its job: order writes, check conditions and publish changes, via transactions.

Data shape before the run: `seats(id, holder)` holds `(101, NULL)` and `(102, NULL)`; the primary key `id` identifies a seat row. `NULL` in `holder` means the seat is free. A's statement runs inside an explicit transaction:

```sql
UPDATE seats SET holder = 'A'
WHERE id = 101 AND holder IS NULL
RETURNING id;
```

`WHERE` selects **rows that still qualify**, not just a code. `RETURNING id` returns the changed rows, here one row with one column `(101)`; it is not yet a `COMMIT`. B runs the same statement with `'B'`. ✅[^2][^3]

```text
A → PostgreSQL: BEGIN; UPDATE → (101); write event, no COMMIT yet
B → PostgreSQL: BEGIN; UPDATE → [waiting for A]
A → PostgreSQL: COMMIT
B ← PostgreSQL: re-check holder IS NULL → false → no rows
```

1. **A → store:** A changes row 101 and keeps its transaction open. Writing the event here means *inserting a row in the same store*, not sending mail.
2. **B → store:** B wants to change the same row. In the lab, an observer session checks `pg_blocking_pids` and sees that A is the session blocking B before letting A continue; the wait is not inferred from a `sleep`.
3. **A → store:** A commits. **Store → B:** session B sees that the new value no longer meets the condition. B changes **0** rows. The final value is `(101,"A")`. ✅[^2][^8] Had A rolled back instead, B would update the row it originally found, still free, without a re-check; the manual describes both branches. That branch is not in the schedule above; a re-run with `ROLLBACK` in place of A's `COMMIT` gave B 1 row and holder `B`. ✅[^2][^14]

**The outcome depends on B's isolation level.** In this schedule B takes its snapshot with its first statement, the `UPDATE`, before A commits. At `REPEATABLE READ` or `SERIALIZABLE`, B then does not get 0 rows: once A commits, B's `UPDATE` fails with `40001` (`could not serialize access due to concurrent update`), and the whole transaction must be retried (§3). Had B's first statement come after A's commit, its snapshot would already show holder `A` and it would match 0 rows without an error. A re-run of this schedule (the seat update only, without the outbox row), varying B's `BEGIN ISOLATION LEVEL`, on 17.12 and 19.0, gave: `READ COMMITTED` 0 rows; `REPEATABLE READ` and `SERIALIZABLE` `40001`; with A rolling back, 1 row at all three levels. TypeORM 0.3.31's `transaction()` takes the isolation level as an optional first argument; when the callback throws, for example because a query in it failed with `40001` and the callback did not catch the error, the wrapper rolls back and rethrows the error. ✅[^2][^7][^10][^14]

### A valid `UPDATE` can still break the batch contract

After the schedule above, C asks for `[101,102]`, codes already deduplicated. In the lab, `WHERE id IN (101,102) AND holder IS NULL` returns only `(102)`. Under the "both or no seat" policy, `1 ≠ 2` is the reason to **roll back**. After `ROLLBACK`: seat 102 is still free, the tentative event for 102 is gone, and A's committed event is still there. If code merely returned a `refused` object and let the wrapper `COMMIT`, the reply and the store would disagree. ✅[^3][^6][^8]

With a transaction wrapper that commits when the callback returns normally, the safe options are: check before making any change, or signal failure so the wrapper rolls back, and only then turn it into a business result **outside** the transaction. Never turn a store access error into "0 rows matched". When relying on values from another source, decide whether they are a snapshot for the record or a condition that must hold at write time; a local lock does not refresh that source. ✅[^6][^7]

## 3. Lost replies: resource keys, intent keys, event keys

| Key | Question it answers | Example |
|---|---|---|
| Resource key | Are two commands changing the same thing? | `seat=101` of the same show |
| Intent key the caller keeps across resends | Is this a resend by *the same caller, for the same operation*? | `request=q7`; two callers may each have a `q7` |
| Event key | Has the receiver already applied this particular message? | `event-1`; several deliveries may carry the same key |

**Idempotency** (doing something twice has the same effect as doing it once) is like scanning the same receipt again without being charged twice. It does not require every reply to be byte-identical. A more useful contract for callers is to return an equivalent receipt for a valid resend. Suggested design: scope the key as `(caller, operation, requestKey)`, store the normalized parameters to compare and the result **in the same transaction** as the change, and keep them for as long as callers are allowed to resend. Same key with different parameters is an intent conflict; an identical seat list does not prove two requests had the same intent. ✅[^9]

**Tested:** the lab has one operation `reserve`, one seat parameter and primary key `(caller,token)`. C books seat 102 with `q7`, then resends from a new connection: still one record for C and the same ticket number. C reuses `q7` but asks for 101: `different-intent`. D also uses `q7` for seat 102: `not-free`, and does not get C's ticket. These are **consecutive resends after commit**; packet loss, receipt expiry and several operations sharing one key were not tested. ✅[^8]

| Failure | What is known | Retry decision |
|---|---|---|
| Store reports `40001` (serialization failure) | That transaction cannot complete as it ran | If budget remains, rerun **the whole** transaction, including reads and decisions; do not repeat only the last statement ✅[^10] |
| `40P01` (deadlock) or `55P03` (a lock wait longer than `lock_timeout`) | Neither is a "seat already sold" code. PostgreSQL's `lock_timeout` limits **each** lock wait; the default `0` disables the limit. In a re-run, a second `UPDATE` of the held seat under `SET LOCAL lock_timeout = '1s'` failed with `55P03`, "canceling statement due to lock timeout" | End/roll back this attempt. For `40P01` the manual says only "It may also be advisable to retry deadlock failures"; it gives no retry advice for `55P03`, so retrying a busy lock is the application's choice ([isolation deep dive](../../postgresql/transactions-and-isolation-deep-dive.md)). Cap the attempts and the time of the whole call ✅[^5][^10][^11][^14] |
| Store committed but the reply to the caller was lost | The caller does not know whether anything was written | Reuse the same intent key within the promised window; look up the receipt. Do not issue a new key just because the wait timed out ✅[^9][^12] |
| Unique violation | A conflict on one specific constraint | Check **which** constraint: a duplicate receipt differs from a seat owned by someone else. Do not retry every `23505` by default ✅[^4][^10] |

## 4. From "saved" to "notification delivered"

Three actors in this step: the **writing service** saves the seat and an *outbox* row in the same transaction; the **relay** reads committed rows and publishes them; the **receiver** decides whether an event was already handled. It is like putting a slip in a tray on the accountant's desk: a slip in the tray proves there is still something to deliver, not that it was received. ✅[^13]

1. **Service → store:** write the change and `event-1`, then commit. If the transaction rolls back, both are gone.
2. **Relay → receiver:** publish the event. If the relay stops after publishing but before marking it "sent", the next run may publish it again. Sending straight after `COMMIT` without a durable slip leaves the opposite gap: saved, but the send may be lost. ✅[^13]
3. **Receiver → its own store:** if the effect is a *local change in the same database*, store the unique event key **and** the effect in one transaction. The lab delivers `event-1` twice, one after the other, at the default `READ COMMITTED`; only the successful receipt insert increments the counter: **2 deliveries, 1 receipt, counter from 0 to 1**. Concurrent deliveries were not tested. If the effect is an email through an external provider, this transaction does not cover the email; you need the provider's duplicate protection, or you reconcile or accept duplicates by contract. No email sending was tested here. ✅[^2][^4][^8][^13]

## References
- [Promise.all()](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all) — MDN, living. Backs: combining promises, no cancellation of the rest. [^1]
- [Transaction Isolation](https://www.postgresql.org/docs/17/transaction-iso.html) — PostgreSQL 17 manual. Backs: `READ COMMITTED`, re-checking conditions under concurrent writes. [^2]
- [Returning Data from Modified Rows](https://www.postgresql.org/docs/17/dml-returning.html) — PostgreSQL 17 manual. Backs: the shape of `RETURNING` results. [^3]
- [Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html) and [INSERT](https://www.postgresql.org/docs/17/sql-insert.html) — PostgreSQL 17 manual. Backs: scope of unique constraints and `ON CONFLICT`. [^4]
- [Explicit Locking](https://www.postgresql.org/docs/17/explicit-locking.html) — PostgreSQL 17 manual. Backs: advisory-lock participants, lock order, deadlocks. [^5]
- [Transactions](https://www.postgresql.org/docs/17/tutorial-transactions.html) — PostgreSQL 17 tutorial. Backs: all-or-nothing, `COMMIT`, `ROLLBACK`. [^6]
- [Transactions](https://github.com/typeorm/typeorm/blob/0.3.31/docs/docs/advanced-topics/2-transactions.md) and [EntityManager.ts](https://github.com/typeorm/typeorm/blob/0.3.31/src/entity-manager/EntityManager.ts) — TypeORM, 0.3.31. Backs: `EntityManager` and `QueryRunner` on one connection inside a transaction, no global manager, the isolation-level argument, rollback and rethrow when the callback throws. [^7]
- [postgres.sh](../../../research/batch-commands/postgres.sh) — the two-session script and its assertions on durable state; PostgreSQL 17.12. [^8]
- [Making retries safe with idempotent APIs](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) — Malcolm Featonby, Amazon Builders’ Library, living. Backs: caller-scoped identifiers, transactions, same key with different intent, retention and equivalent responses. [^9]
- [Serialization Failure Handling](https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html) — PostgreSQL 17 manual. Backs: status codes and retry scope. [^10]
- [Client Connection Defaults: Statement Behavior](https://www.postgresql.org/docs/17/runtime-config-client.html#GUC-LOCK-TIMEOUT) — PostgreSQL 17 manual. Backs: default and scope of `lock_timeout`. [^11]
- [Deadlines](https://grpc.io/docs/guides/deadlines/) and [Status Codes](https://grpc.io/docs/guides/status-codes/) — gRPC, living. Backs: deadlines, cancellation and uncertain write outcomes. [^12]
- [Transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) — AWS Prescriptive Guidance, living. Backs: dual writes, rollback, lost/duplicate message windows and receiver responsibility. [^13]
- [isolation-variants.sh](../../../research/batch-commands/isolation-variants.sh) — the two-session schedule of §2, seat update only (no outbox row), with B's `BEGIN ISOLATION LEVEL` varied (`READ COMMITTED`, `REPEATABLE READ`, `SERIALIZABLE`) and A ending with `COMMIT` or `ROLLBACK`, plus B under `SET LOCAL lock_timeout = '1s'` while A still holds seat 101; it checks with `pg_blocking_pids` that A blocks B before A ends and stops on any other result. Run on 2026-12-01 with `docker run --rm -i --network none -u postgres --entrypoint bash postgres:<tag> < isolation-variants.sh` on `postgres:17` (17.12) and `postgres:19` (19.0): after a commit B got 0 rows / `40001` "could not serialize access due to concurrent update" / `40001`; after a rollback 1 row at every level; with the lock timeout `55P03` "canceling statement due to lock timeout". One extra run by hand the same day on 17.12: B ran `BEGIN ISOLATION LEVEL REPEATABLE READ` (then `SERIALIZABLE`), A updated and committed, and only then B ran its `UPDATE`: 0 rows, no error, holder `A`. The unchanged `postgres.sh` also printed its four lines identically on 17.12, 18.7 and 19.0. Backs: §2 isolation levels, snapshot timing and rollback branch, §3 `55P03`. [^14]

## Related
- [Rerun the two-session test](verification-playbook.md) · [batch error contract](validation-and-error-contracts.md).
- [Synchronization within one process](../../concurrency/index.md) · [reading facts before writing](../functional-modeling/functional-core.md).

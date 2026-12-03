---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Two concurrent backends: PostgreSQL 18.3 and 19.0"]
last-updated: 2026-12-03
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-03 }
tags: [acid, mvcc, isolation, row-lock, deadlock, serialization, optimistic-lock]
---

# Transactions, snapshots and two writers

## Summary
**TL;DR:** `BEGIN`/`COMMIT` groups several changes into one unit; it does not by itself make every "read, then write" decision safe against other transactions. Choose the mechanism by **the rule that must always hold**: a constraint, a conditional update, a lock on the shared resource, or the `SERIALIZABLE` level with retries. ✅[^tx][^iso][^lock][^constraint]

**Use this when:** two requests claim the same job, overwrite a status, take the last seat, or check a rule that spans several rows.

**Depth:** what ACID means, the default snapshot at each level, rules for choosing a lock, two identical interleavings that end differently, and how to handle the errors.

## The four properties and where they stop

| Property | Example: moving 10 units from A to B | Do not conclude |
|---|---|---|
| **Atomicity** | Both updates commit together or roll back together. | An email already sent over the network does not roll back; `nextval()` does not give its number back either. ✅[^tx][^seq] |
| **Consistency** | A constraint such as `CHECK(balance>=0)` rejects a wrong value. | PostgreSQL does not know a rule such as "someone must stay on call" by itself; the application has to model it. ✅[^constraint][^iso] |
| **Isolation** | The snapshot decides which session sees which change. | The default does not run every transaction one after another. ✅[^iso] |
| **Durability** | With the usual durable-write configuration, an acknowledged commit is protected by the *write-ahead log* (WAL). | It does not replace a backup; `synchronous_commit=off` changes the promise for transactions that were just acknowledged. ✅[^wal] |

**Model:** reading is like looking at a photo instead of opening a ledger that someone is erasing. MVCC (*multi-version concurrency control*: the server keeps several versions of a row) lets a session read the right version while another session changes the row. A transaction still sees its own changes. A snapshot is not a lock that stops others from writing: two sessions can read the same snapshot and then update *two* different rows. ✅[^mvcc][^iso]

| `BEGIN ISOLATION LEVEL ...` | Data from other transactions that a plain `SELECT` sees | Boundary to remember |
|---|---|---|
| `READ UNCOMMITTED` | In PostgreSQL it behaves like `READ COMMITTED`. | You cannot turn on dirty reads this way. ✅[^iso] |
| `READ COMMITTED` (the default while the configuration is unchanged) | A new snapshot at the start of each statement. | Two reads can differ; an `UPDATE` that meets a row being changed can wait, then re-evaluate `WHERE` on the committed version. ✅[^iso] |
| `REPEATABLE READ` | The snapshot taken at the first statement that is not transaction control (including `SAVEPOINT`), `SET`/`RESET`/`SHOW`, `SET CONSTRAINTS`, `LOCK TABLE`, `LISTEN`/`UNLISTEN`/`NOTIFY` or `CHECKPOINT`; **not** the moment `BEGIN` was sent. Besides queries and data-changing statements, `COPY`, `DO`, `CREATE TEMP TABLE` and `EXPLAIN` also fix the snapshot. ✅[^iso][^pquery][^rerun] | PostgreSQL has no phantom reads at this level; a rule over several rows can still break (*write skew*). Updating a row that changed after the snapshot may need a retry. ✅[^iso] |
| `SERIALIZABLE` | A consistent snapshot, plus tracking of read–write dependencies. | Serializable transactions that commit must be equivalent to some serial order. It can report `40001` instead of blocking; the related write paths must all follow the same design. ✅[^iso][^retry] |

## Trying the same decision with two sessions

Two doctors, `1,2`, are on call. The rule: a doctor may leave the shift only after seeing that someone else is still on call. **Three actors:** A counts the doctors on call (both rows), then writes row 1; B counts the same way, then writes row 2; PostgreSQL hands out the snapshots and arbitrates the commits. `A → reads 2 → writes 1 = off → COMMIT`; `B → reads 2 → writes 2 = off → COMMIT or 40001`. Both sessions use the **same** isolation level in each run. ✅[^iso][^lab]

| Step | A | B | Meaning |
|---|---|---|---|
| 1 | `SELECT count(*) ... WHERE on_call` → 2 | Same query → 2 | Both reads finish before the first write. |
| 2 | `UPDATE roster SET on_call=false WHERE id=1` | `UPDATE ... WHERE id=2` | Two different rows; locking one row does not protect the counting condition. |
| 3, run at `REPEATABLE READ` | Commit | Commit | **0** left on call, which breaks the business rule. |
| 3, rerun from the start at `SERIALIZABLE` | Commit | In this trial schedule, gets `40001` at commit | **1** left. Do not rely on B always being the one cancelled. |

## Choose the smallest mechanism that protects the rule

| Rule | Pattern | Conditions and counter-example |
|---|---|---|
| Only one row per business key | `UNIQUE (tenant_id,ref)` + `INSERT ... ON CONFLICT ...` | Two `SELECT`s that see "not there yet" do not equal a constraint. `FOR UPDATE` locks the rows it finds, not a row that does not exist yet. ✅[^constraint][^ins][^lock] |
| Subtract only if enough is left | `UPDATE stock SET qty=qty-$2 WHERE id=$1 AND $2>0 AND qty >= $2 RETURNING qty` | Every writer must keep the same rule; 0 rows means nothing was updated (a missing id, an invalid amount, or not enough left). `NOT NULL` and `CHECK(qty>=0)` are the last line of defence. ✅[^iso][^upd][^constraint] |
| Do not overwrite a newer edit | `UPDATE draft SET body=$3,version=version+1 WHERE id=$1 AND version=$2 RETURNING version` | On 0 rows, read again or report a conflict; do not "retry" by overwriting blindly. Every write path must increment the version. ✅[^upd][^iso] |
| Read and then change the same row | `SELECT ... FOR UPDATE` **inside a transaction**, then update over the same connection | Blocks conflicting writers and lockers, but a plain `SELECT` still reads the visible version. `NOWAIT` raises an error instead of waiting; `SKIP LOCKED` skips locked rows, which suits taking jobs but not a report that needs every row. ✅[^lock][^sel] |
| A rule across several rows or tables | Create one place that owns a shared business lock, or coordinate every writer through the same parent row or advisory identifier, or use `SERIALIZABLE` and retry the whole transaction. | With the coordination option: take the lock first, then check every table with **separate statements** at `READ COMMITTED`. At `REPEATABLE READ`, locking the parent row without changing it does not refresh the snapshot of the child rows. Every writer must follow the same convention. [A separate analysis of advisory locks](advisory-locks.md). ✅[^iso][^lock] |

## Lock waits, cancellation and retries

- **Lock order:** transaction A holds row 1 and waits for row 2 while B holds row 2 and waits for row 1: a wait cycle (*deadlock*). PostgreSQL cancels one side with `40P01`. Keep transactions short, take resources of the same kind in the same order, and do not hold locks across slow network calls. This order guards against **that wait cycle**; it does not prove that every interaction with every other lock is safe. ✅[^lock][^codes]
- **Handle errors by code** (*SQLSTATE*, a 5-character code), not by comparing message text. `40001` → roll back and start the **whole** read–decide–write logic again; `40P01` can usually be retried the same way. `55P03` means a lock could not be obtained (including `NOWAIT`/`lock_timeout`); `23505` is a unique violation, which may be a normal business outcome. Do not automatically retry every integrity error. Capping the number of attempts or the deadline, and adding a random wait, are application policy. ✅[^retry][^codes][^timeouts]
- **Connection lifecycle:** a transaction belongs to one connection. With a pool, take one connection, `BEGIN`, run every query on that connection, `COMMIT` or `ROLLBACK`, and only then return it ✅[^tx]. The server sends the "success" signal to the client only after the WAL writing that `synchronous_commit` requires has finished ✅[^wal]; so when the response is lost right at commit, the transaction may have committed, and the application cannot conclude for sure that it failed just because the network dropped (an inference from that order). Use a request key to look up the outcome instead of repeating the side effect.

## References
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — PostgreSQL Global Development Group, living. Backs: grouping statements, rollback, session. [^tx]
- [Introduction](https://www.postgresql.org/docs/18/mvcc-intro.html) — same author, living. Backs: the MVCC introduction in the Concurrency Control chapter. [^mvcc]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — same author, living. Backs: each level, and write skew. [^iso]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — same author, living. Backs: row locks, waits, deadlocks. [^lock]
- [Serialization Failure Handling](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html) — same author, living. Backs: retrying the whole transaction. [^retry]
- [PostgreSQL Error Codes](https://www.postgresql.org/docs/18/errcodes-appendix.html) — same author, living. Backs: SQLSTATE. [^codes]
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — same author, living. Backs: what each constraint covers. [^constraint]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — same author, living. Backs: nextval. [^seq]
- [Write Ahead Log](https://www.postgresql.org/docs/18/runtime-config-wal.html) — same author, living. Backs: durable writes and the commit condition; `synchronous_commit` sets which WAL writing must finish before the server returns "success" to the client. [^wal]
- [SELECT](https://www.postgresql.org/docs/18/sql-select.html) — same author, living. Backs: locking, SKIP LOCKED. [^sel]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — same author, living. Backs: conflict handling. [^ins]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — same author, living. Backs: conditional updates. [^upd]
- [Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — same author, living. Backs: timeouts and transactions. [^timeouts]
- [Two backends in the lab](../../research/postgresql/application-lab/core.sql) — the real timeline and SQLSTATEs. [^lab]
- Review recheck, 2026-12-01: reran `core.sql` on PostgreSQL 18.3 (`postgres:latest`) and 19.0 (`postgres:19`); every `PASS` line passed, including write skew at `REPEATABLE READ` (0 doctors left on call) and `40001` at `SERIALIZABLE` (1 left); plus two `psql` sessions on 16.13, 17.12 and 19.0: `BEGIN ISOLATION LEVEL REPEATABLE READ`, one statement under test, the other session commits an `UPDATE`, then `SELECT`. `SET`, `SHOW`, `LOCK TABLE`, `SAVEPOINT`, `SET TRANSACTION`, `LISTEN` and `NOTIFY` did not fix the snapshot; `COPY (SELECT 1) TO STDOUT`, `DO`, `CREATE TEMP TABLE`, `PREPARE ... AS SELECT 1`, `DECLARE ... CURSOR`, `EXPLAIN SELECT 1` and `VALUES (1)` fixed it as `SELECT` does. A second run the same day on 16.13 and 19.0, done the same way: `SET CONSTRAINTS ALL DEFERRED`, `UNLISTEN *`, `CHECKPOINT` and `RESET work_mem` did not fix the snapshot either. Backs: the point at which `REPEATABLE READ` fixes its snapshot. [^rerun]
- [src/backend/tcop/pquery.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/tcop/pquery.c) — PostgreSQL Global Development Group, 2026. Backs: the list of utility commands that take no snapshot (`PlannedStmtRequiresSnapshot`). [^pquery]

## Related
- [Advisory locks on application identifiers](advisory-locks.md)
- [Handing off work and syncing across the transaction boundary](queues-and-events.md)

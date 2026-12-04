---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 16.13, 17.12, 18.3 and 19.0 (measured 2026-11-30 UTC, rechecked 2026-12-01, some checks also on 18.7)", "Re-run on x86-64 (linux/amd64): PostgreSQL 16.13, 17.12, 18.3 and 19.0 (2026-12-02)", "Re-run on Windows 11 x64 native (Smart App Control off): PostgreSQL 16.13, 17.12, 18.3 and 19.0, EDB Windows x64 builds (2026-12-02)", "How a session ends, Windows 11 x64 native (Smart App Control off) and Linux containers: PostgreSQL 16.13, 17.12, 18.3, 18.7 and 19.0, Node.js 24.22.1 with libuv 1.52.1 (2026-12-03)", "PostgreSQL 19 manual and source tag REL_19_0 (read 2026-11-30 and 2026-12-01)", "node-postgres 8.22.0 as the client", "transaction_timeout and prepared transactions: PostgreSQL 18.7 and 17.12, Docker images postgres:18 and postgres:17 (2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-03
synthesized-into: []
tags: [postgresql, transactions, isolation, read-committed, repeatable-read, serializable, snapshot, savepoint, serialization-failure, lost-update, write-skew, upsert, timeouts, two-phase-commit, notify]
ranked-sources: true
---

# PostgreSQL transactions and isolation levels, measured

## Summary
**TL;DR:** Every statement runs inside a transaction: one per statement in autocommit mode (one per message when several statements arrive in one simple-query message), or one per `BEGIN` … `COMMIT` block. After an error, a block rejects commands until it ends, or until `ROLLBACK TO SAVEPOINT` if a savepoint was set ✅[^pg-tutorial][^pg-protocol][^lab]. What a transaction sees comes from a snapshot: a new one for each statement at READ COMMITTED (the default), one per transaction at REPEATABLE READ and SERIALIZABLE, taken at the first query and not at `BEGIN` ✅[^pg-iso][^pg-applevel][^lab]. When two transactions write the same row, the second waits for the first to finish; if the first commits, READ COMMITTED re-checks and acts on the new row version (unless that commit moved the row to another partition, which gives `40001` at READ COMMITTED too), while the higher levels fail with `40001` and need a retry of the whole transaction ✅[^pg-iso][^pg-retry][^pg-update][^lab][^rerun]. SERIALIZABLE also catches read/write cycles such as write skew, but only among transactions that all run at that level ✅[^pg-iso][^pg-applevel][^lab].

**Use this when:** you choose an isolation level; you need to know whether a read-then-write in application code can lose an update; you handle `40001`, `40P01`, `25P02` or a timeout; you decide what to retry; you rely on a sequence, `NOTIFY` or `ON CONFLICT` under concurrency; you wonder why a check after a lock did not see another writer's row.

**Depth:** transaction boundaries (autocommit, transaction blocks, multi-statement queries, the aborted state); savepoints and subtransactions; transaction IDs; when each isolation level takes its snapshot and what freezes it; the four read phenomena, measured where marked; what happens when two writers meet on one row at each level, including `ON CONFLICT`; lost updates in four variants; serializable failures with the manual's example, `SIReadLock` and deferrable transactions; retry rules; statement, idle and transaction timeouts per version, and how a session they end reaches the client on native Windows; the parts that are not transactional (sequences) or deliver only on commit (`NOTIFY`); two-phase commit; durability. Behaviour marked as measured was run on 16.13, 17.12, 18.3 and 19.0; the rest restates the manual. Not covered: choosing a mechanism for a business rule ([transactions-and-locks.md](transactions-and-locks.md)); lock modes and lock waits ([locking-deep-dive.md](locking-deep-dive.md)); row-version storage and transaction ID wraparound ([the MVCC deep dive](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md)).

## 1. Mental model

**The problem.** Application code often reads a value, decides, and writes. With other sessions writing at the same time, the value read may be stale by the time the write lands: two transfers both read a balance of 100 and both write 110, so one transfer vanishes (§4.1). Whether that can happen, and what PostgreSQL does instead, depends on the transaction's boundaries and its isolation level.

**The thesis.** A transaction bundles steps into one all-or-nothing operation whose intermediate states other transactions do not see ✅[^pg-tutorial]. Isolation is implemented with snapshots (multiversion concurrency control, MVCC), so plain reads do not wait for row writes ✅[^pg-mvcc-intro]; the exceptions are a table-level `ACCESS EXCLUSIVE` lock ([locking-deep-dive.md](locking-deep-dive.md)) and the first query of a `SERIALIZABLE READ ONLY DEFERRABLE` transaction (§3.5). Among plain writes, waits came from two transactions writing the same row ✅[^pg-iso], inserting the same unique key, or deleting or changing the key of a parent row that an uncommitted insert referenced through a foreign key ✅[^lab]. The isolation level decides two things: when the snapshot is taken, and what happens after a write had to wait.

**Analogy.** A snapshot is a photograph of the whole database. At READ COMMITTED each statement takes a fresh photograph, like a reporter who rechecks before every sentence. At REPEATABLE READ the first query of the transaction takes one photograph and the transaction works from it to the end, like a reporter who writes the whole story from one morning briefing; if the facts changed meanwhile and the story tries to change them too, the editor rejects it (`40001`). SERIALIZABLE adds an editor who also rejects stories whose combined facts could not have happened in any one-after-another order.

**Artifact.** The smallest transaction that shows three of these ideas, with what PostgreSQL returned on all four versions ✅[^lab]:

```sql
BEGIN;
INSERT INTO t VALUES (1);
SAVEPOINT a;
INSERT INTO t VALUES (2);
SELECT 1/0;                 -- ERROR 22012 division by zero
ROLLBACK TO SAVEPOINT a;    -- undoes the insert of 2; the transaction is usable again
INSERT INTO t VALUES (3);
COMMIT;                     -- t now holds {1,3}
```

Without the savepoint, the same error would have left the block rejecting every command with `25P02` until `ROLLBACK`, and `COMMIT` would have rolled everything back (§3.1).

## 2. Concept architecture

| Part | What it is |
|---|---|
| Transaction | The unit that commits or rolls back as a whole ✅[^pg-tutorial] |
| Autocommit | Without `BEGIN`, each statement runs in its own transaction and commits if it succeeds ✅[^pg-begin] |
| Transaction block | Statements between `BEGIN` and `COMMIT`/`ROLLBACK` ✅[^pg-tutorial] |
| Implicit transaction block | Several statements sent in one simple-query message run as one transaction unless they contain transaction commands ✅[^pg-protocol] |
| Aborted state | After an error inside a block, every command except `COMMIT`, `ROLLBACK` and, if a savepoint was set, `ROLLBACK TO SAVEPOINT` is rejected ✅[^pg-tutorial] |
| Savepoint / subtransaction | A point to roll back to without ending the transaction; `SAVEPOINT` and PL/pgSQL `EXCEPTION` blocks start subtransactions ✅[^pg-tutorial][^pg-subxacts] |
| Virtual transaction ID (vxid) | Given to every transaction ✅[^pg-txid] |
| Transaction ID (xid) | 32-bit, assigned when the transaction first writes, or when it calls `pg_current_xact_id()` ✅[^pg-txid][^pg-info] |
| Snapshot | The set of committed work a statement can see ✅[^pg-iso] |
| Isolation level | READ UNCOMMITTED (behaves as READ COMMITTED), READ COMMITTED, REPEATABLE READ, SERIALIZABLE ✅[^pg-iso] |
| Serialization failure | SQLSTATE `40001`, raised at REPEATABLE READ and SERIALIZABLE to prevent anomalies ✅[^pg-retry]; also at any level when a concurrent `UPDATE` moved the target row to another partition ✅[^pg-update][^rerun], or when a conflict with recovery on a hot standby cancels a query or ends its session ✅[^src-postgres] |
| Predicate lock (`SIReadLock`) | SERIALIZABLE's record of what was read; never blocks ✅[^pg-iso] |

How they relate:

```
BEGIN ──► first query takes the snapshot (RR, SERIALIZABLE) ──► statements ──► COMMIT
              │                                   │                │
   READ COMMITTED: new snapshot per statement     │ error ──► aborted block ──► ROLLBACK (or COMMIT acting as ROLLBACK)
                                                  │
                         write meets a row another transaction is writing ──► wait ──► RC: re-check and continue
                                                                                      RR/SER: 40001 if the other committed
```

## 3. How it works

### 3.1 Boundaries and failure

1. **Autocommit.** Without `BEGIN`, every statement has an implicit `BEGIN` and, if it succeeds, `COMMIT` ✅[^pg-tutorial]. Some client libraries send `BEGIN` and `COMMIT` on their own ✅[^pg-tutorial].
2. **One message, one transaction.** When one simple-query message holds several statements, they run as one implicit transaction block, which commits at the end of the message or rolls back on an error ✅[^pg-protocol]. Measured: `INSERT INTO t VALUES (10); SELECT 1/0;` sent as one string left no row 10, while `INSERT INTO t VALUES (20)` and `SELECT 1/0` sent as two separate messages kept row 20 ✅[^lab]. Savepoints are not allowed in an implicit block ✅[^pg-protocol].
3. **The aborted state.** After an error in a block, the block rejects every command except `COMMIT` and `ROLLBACK`, and both of those roll back and close it ✅[^pg-tutorial]; if a savepoint was set before the error, `ROLLBACK TO SAVEPOINT` is the other way out, and the transaction continues ✅[^pg-tutorial][^lab]. Measured: the next `SELECT 1` failed with `25P02` ("current transaction is aborted, commands ignored until end of transaction block"), `pg_stat_activity.state` showed `idle in transaction (aborted)`, and `COMMIT` returned the command tag `ROLLBACK` ✅[^lab]; the manual states that `COMMIT` of an aborted transaction is identical to `ROLLBACK`, including the tag ✅[^pg-commit]. Drivers report it as an error code too: node-postgres 8.22.0 rejected the next query with `code = '25P02'` ✅[^lab].
4. **Locks end at the error, not at `ROLLBACK`.** In a block with no savepoint open, the server aborts the transaction when the error happens, which releases its locks, and only the block's failed state waits for `ROLLBACK` ✅[^src-xact]; measured on all four versions ✅[^lab] and detailed in [locking-deep-dive.md](locking-deep-dive.md) §3.1. Inside a savepoint or a PL/pgSQL `EXCEPTION` block, the server aborts only the subtransaction ✅[^src-xact], so only the locks taken since it are released ✅[^pg-explicit]; that case was not measured.
5. **Savepoints.** `ROLLBACK TO SAVEPOINT` discards the changes made after the savepoint, keeps it defined for another rollback, and releases savepoints defined after it ✅[^pg-tutorial]; locks taken after the savepoint are released as well ✅[^pg-explicit]. Each savepoint or PL/pgSQL `EXCEPTION` block starts a subtransaction, which gets its own transaction ID (subxid) only once it, or a subtransaction inside it, writes; up to 64 subxids are cached in shared memory per backend, and past that the storage I/O overhead rises sharply because entries must be looked up in `pg_subtrans` ✅[^pg-subxacts]. A subxid leaves that cache only when its subtransaction aborts, for example at `ROLLBACK TO SAVEPOINT`; `RELEASE SAVEPOINT` keeps it there until the top-level transaction ends ✅[^src-xact][^rerun]. Measured on all four versions with `pg_stat_get_backend_subxact()` read from a second session: 70 × (`SAVEPOINT`; `INSERT`; `RELEASE SAVEPOINT`) left `subxact_count = 64` and `subxact_overflowed = true`, and so did 70 PL/pgSQL `EXCEPTION` blocks that each inserted a row; 64 such released savepoints left 64 and `false`; 70 × (`SAVEPOINT`; `INSERT`; `ROLLBACK TO SAVEPOINT`; `RELEASE SAVEPOINT`) and 70 savepoints that only ran `SELECT 1` left 0 and `false` ✅[^rerun]. Without the `RELEASE`, 70 × (`SAVEPOINT s`; `INSERT`; `ROLLBACK TO SAVEPOINT s`) also left 64 and `true` on 16.13, 17.12, 18.7 and 19.0, with one name reused or a new name each time: `ROLLBACK TO` keeps the savepoint open, so the next `SAVEPOINT` nests inside it, and the next write first gives that still-open savepoint its own subxid ✅[^rerun]. The manual words this differently (§6.1).
6. **`BEGIN` inside a block** only warns and changes nothing ✅[^pg-begin].

### 3.2 Transaction IDs

Every transaction gets a virtual ID such as `4/12532` (backend number, local counter) ✅[^pg-txid]. A real transaction ID (xid) is assigned when the transaction first writes, so xid order is the order of first writes, not of `BEGIN` ✅[^pg-txid]; calling `pg_current_xact_id()` also assigns one ✅[^pg-info]. In `pg_locks`, read-only transactions show a `virtualxid` but no `transactionid`, and writers show both ✅[^pg-xact-locking]. The xid is 32 bits and wraps; how PostgreSQL keeps that safe is in [the MVCC deep dive](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md).

### 3.3 Snapshots and the four phenomena

The SQL standard defines levels by four phenomena (dirty read, nonrepeatable read, phantom read, serialization anomaly); PostgreSQL implements three distinct levels, maps READ UNCOMMITTED to READ COMMITTED, and its REPEATABLE READ also excludes phantoms ✅[^pg-iso]. Cells marked "measured" were run on all four versions ✅[^lab]: the dirty-read cell read a row another session had updated but not committed; the nonrepeatable and phantom cells had a second session commit an update and an insert between two reads of the first; the write-skew cells are the on-call run described below the table. The other cells restate the manual's Table 13.1 ✅[^pg-iso]:

| Level | Dirty read | Nonrepeatable read | Phantom read | Write skew (serialization anomaly) |
|---|---|---|---|---|
| READ UNCOMMITTED | No (measured: read 100, not the uncommitted 999, while `SHOW transaction_isolation` said `read uncommitted`) | Possible | Possible | Possible |
| READ COMMITTED | No | Yes (measured: 100, then 200) | Yes (measured: count 3, then 4) | Possible |
| REPEATABLE READ | No | No (measured: 100 until `COMMIT`) | No (measured: 3 until `COMMIT`) | Yes (measured: both doctors went off call) |
| SERIALIZABLE | No | No | No | No (measured: the second `COMMIT` failed with `40001`) |

The write-skew run is the on-call example worked step by step in [transactions-and-locks.md](transactions-and-locks.md): two doctors are on call, each transaction counts the on-call doctors (2), then takes a different doctor off call. Here it gave the same outcome on all four versions ✅[^lab].

**When the snapshot is taken.** READ COMMITTED takes a snapshot when each query begins ✅[^pg-iso]. REPEATABLE READ and SERIALIZABLE take theirs at the start of the first query or data-modification statement (`SELECT`, `INSERT`, `UPDATE`, `DELETE` or `MERGE`), so locks taken with `LOCK TABLE` before that come first ✅[^pg-applevel]. (The isolation page's shorter wording is "the first non-transaction-control statement" ✅[^pg-iso].) Neither list is complete: the source exempts a fixed list of statements, given in §5.1 ✅[^src-pquery]; measured on 16.13, 17.12 and 19.0, `SET`, `SHOW`, `LOCK TABLE`, `SAVEPOINT`, `SET TRANSACTION`, `LISTEN` and `NOTIFY` did not take the snapshot, while `COPY (SELECT 1) TO STDOUT`, `DO $$ BEGIN END $$`, `CREATE TEMP TABLE`, `PREPARE ... AS SELECT 1`, `DECLARE ... CURSOR`, `EXPLAIN SELECT 1` and `VALUES (1)` took it just as `SELECT` does ✅[^lab][^rerun]. The isolation level itself cannot change after that first statement ✅[^pg-set-tx]. Measured at REPEATABLE READ, with another session committing a new balance right after each step ✅[^lab]:

| First statements of the REPEATABLE READ transaction | Did the later `SELECT` see the other commit? |
|---|---|
| `BEGIN` only | Yes (111) |
| `BEGIN; SET LOCAL lock_timeout = '5s'` | Yes (222) |
| `BEGIN; LOCK TABLE acct IN ACCESS SHARE MODE` | Yes (444) |
| `BEGIN; SELECT 1` | No: it still saw 222 |

So any `SELECT`, even `SELECT 1` or `SELECT pg_advisory_xact_lock(...)`, freezes the snapshot ✅[^pg-applevel][^lab]. A lock taken by a `SELECT` is therefore taken after the snapshot, which is why the advisory "lock, then check" pattern needs READ COMMITTED, or SERIALIZABLE for every writer with retries ✅[^lab] ([advisory-locks.md](advisory-locks.md)).

### 3.4 Two writers, one row

A writer (`UPDATE`, `DELETE`, `SELECT FOR UPDATE`/`FOR SHARE`) looks for target rows as of its snapshot; if one of them is being changed by another transaction, it waits for that transaction to end ✅[^pg-iso]. What happens next depends on the level ✅[^pg-iso]:

| The other transaction then… | READ COMMITTED | REPEATABLE READ / SERIALIZABLE |
|---|---|---|
| rolls back | Proceeds with the row it found | Proceeds with the row it found |
| commits a change or delete | Skips a deleted row; otherwise re-evaluates its `WHERE` on the new row version and, if it still matches, acts on that version; if the change moved the row to another partition, fails with `40001` "tuple to be locked was already moved to another partition due to concurrent update" ✅[^pg-update][^rerun] | Fails with `40001`: "could not serialize access due to concurrent update", or "… due to concurrent delete" when an `UPDATE` or `DELETE` meets a row the other transaction deleted (`SELECT … FOR UPDATE` says "concurrent delete" on 19.0 and "concurrent update" on 16.13–18.7) ✅[^rerun] |

Measured on all four versions; times are from 17.12, and the other versions were within 4 ms, because the harness ends the first transaction after a scripted 400–700 ms delay ✅[^lab]:

- `UPDATE acct SET bal = bal + 10` in two READ COMMITTED transactions: the second waited 0.507 s, then added 10 to the first one's result; final balance 120 from 100.
- The manual's example: `website.hits` holds 9 and 10; T1 runs `UPDATE website SET hits = hits + 1`; T2's `DELETE FROM website WHERE hits = 10` waits, then deletes nothing (`DELETE 0`), final rows 10 and 11. The row that was 9 was not a target when T2's statement started, and the row that was 10 became 11, which no longer matches ✅[^pg-iso].
- `SELECT ... WHERE status = 'new' ORDER BY id LIMIT 1 FOR UPDATE` while another transaction set row 1 to `done`: at READ COMMITTED the wait ended with row 2, because locking stops only once enough rows are returned ✅[^pg-select]; at REPEATABLE READ it ended with `40001` ✅[^lab]. ([locking-deep-dive.md](locking-deep-dive.md) §6.2 lists this as a pitfall.)
- At REPEATABLE READ, the second `UPDATE` waited 0.505 s and failed with `40001` once the first committed; when the first rolled back instead, it proceeded ✅[^lab].

**`INSERT ... ON CONFLICT`.** With `DO UPDATE`, each proposed row is either inserted or updated, provided there is no independent error, even under high concurrency ✅[^pg-insert]; at READ COMMITTED, a conflicting row inserted by a transaction the statement cannot see is still updated ✅[^pg-iso]. At REPEATABLE READ the same statement can instead fail with `40001` (table below). Measured on all four versions ✅[^lab]. In the READ COMMITTED column a first transaction held an uncommitted insert of the same key; in the REPEATABLE READ column the second transaction had taken its snapshot, then another session inserted the key in autocommit mode, so there was nothing to wait for:

| Second statement | READ COMMITTED | REPEATABLE READ (conflicting row committed after the snapshot) |
|---|---|---|
| `... ON CONFLICT (k) DO NOTHING` | Waited 0.407 s (17.12; 0.403–0.407 s on the others), then `INSERT 0` | `40001` |
| `... ON CONFLICT (k) DO UPDATE SET n = u.n + 1` | Waited, then updated: `n = 2` | `40001` |
| `... ON CONFLICT (k) DO SELECT RETURNING k, n` | Run only against an already committed row: 19.0 returned it; 16.13–18.3: syntax error `42601` | — |

`DO SELECT` is new in PostgreSQL 19 and must have a `RETURNING` clause ✅[^pg-rel19][^pg-insert]. Against an uncommitted conflicting row, the manual says it waits for that transaction to commit or roll back, then returns the row if it was committed ✅[^pg-iso]; that case was not measured. Under concurrent load, 4 sessions × 200 `INSERT ... ON CONFLICT (k) DO UPDATE SET n = counters.n + 1` ended at exactly `n = 800` with no errors ✅[^lab].

### 3.5 Serializable transactions

SERIALIZABLE works like REPEATABLE READ plus monitoring for read/write dependency patterns that could cause a serialization anomaly; when it sees one, it fails a transaction with `40001` ✅[^pg-iso]. The pattern does not prove an anomaly, so a transaction can fail even though a one-at-a-time order existed: measured on 17.12, on an unindexed four-row table, one transaction read row 1 and updated row 2, the other read row 3 and updated row 4, and the second `COMMIT` still failed with `40001` ✅[^rerun]. The monitoring uses predicate locks, which show in `pg_locks` with mode `SIReadLock` and never block ✅[^pg-iso]; measured: each of two serializable transactions that read and then updated a two-row table held one page-level and one relation-level `SIReadLock` ✅[^lab]. A sequential scan always takes a relation-level predicate lock, which raises the failure rate ✅[^pg-iso].

The manual's example, run at both levels on all four versions ✅[^lab]: `mytab` holds class 1 values 10 and 20, class 2 values 100 and 200; A sums class 1 (30) and inserts `(2, 30)`, B sums class 2 (300) and inserts `(1, 300)`.

| Level | A `COMMIT` | B `COMMIT` | Rows afterwards |
|---|---|---|---|
| REPEATABLE READ | ok | ok | 6: both inserts, a result no serial order could give |
| SERIALIZABLE | ok | `40001`, detail "Reason code: Canceled on identification as a pivot, during commit attempt." | 5 |

Conditions that bound the guarantee:
- It covers a concurrent set of serializable transactions ✅[^pg-iso]. With one writer at READ COMMITTED and the other at SERIALIZABLE, both writers of a key-locked check-then-insert inserted the same key ✅[^lab] (the full case table is in [advisory-locks.md](advisory-locks.md)); the manual advises using SERIALIZABLE for all writes and checking that no other level is used ✅[^pg-applevel].
- Data read inside a serializable transaction is valid only once the transaction commits; the exception is a `SERIALIZABLE READ ONLY DEFERRABLE` transaction, which first waits for a snapshot that cannot be part of an anomaly ✅[^pg-iso]. Measured on 17.12 (16.13–19.0 within 2 ms): such a reader waited 0.710 s while a read-write serializable transaction was open; `pg_safe_snapshot_blocking_pids` returned that transaction's process ID and the wait event was `IPC` / `SafeSnapshot` ✅[^lab][^pg-info][^pg-stats]. `DEFERRABLE` has no effect unless the transaction is also SERIALIZABLE and READ ONLY ✅[^pg-set-tx].
- Unique-constraint violations between overlapping serializable transactions can still occur even after checking that the key is absent, when some serializable transactions insert keys without checking first; the manual avoids this by having all of them check ✅[^pg-iso]. Measured on 16.13 and 19.0: when both transactions checked that the key was absent and then inserted it, the second failed with `40001` ("Canceled on identification as a pivot, during write"); when only one of them checked, or neither did, the second failed with `23505` ✅[^rerun].
- Hot standby servers offer at most REPEATABLE READ ✅[^pg-caveats].

### 3.6 Retrying

| SQLSTATE | Meaning ✅[^pg-errcodes] | Retry? |
|---|---|---|
| `40001` | `serialization_failure` | Yes, always, the whole transaction ✅[^pg-retry] |
| `40P01` | `deadlock_detected` | Advisable ✅[^pg-retry] |
| `23505`, `23P01` | `unique_violation`, `exclusion_violation` | Sometimes: they may hide a concurrent decision, or be a lasting error ✅[^pg-retry] |
| `55P03` | `lock_not_available` | Not covered by the manual's retry advice; whether to retry a busy lock is the application's choice ✅[^pg-errcodes] |

Retrying means rerunning everything that decided which SQL to send and which values to use; PostgreSQL has no automatic retry because it cannot do that correctly, and one retry may not be enough ✅[^pg-retry]. Only transactions that update need retrying at REPEATABLE READ: read-only ones never get serialization conflicts there ✅[^pg-iso]. How to choose a mechanism so that fewer retries are needed is in [transactions-and-locks.md](transactions-and-locks.md); `55P03` from `lock_timeout` and `NOWAIT` is in [locking-deep-dive.md](locking-deep-dive.md) §3.6.

### 3.7 Timeouts that end transactions

Each defaults to `0` (off) on every version that has it; `transaction_timeout` does not exist on 16.13 ✅[^lab][^pg-client]:

| Setting | Limits | Measured result |
|---|---|---|
| `statement_timeout` | Each statement, from arrival to completion; in a multi-statement message, each statement separately ✅[^pg-client] | `57014` after 0.506 s with a 500 ms limit (17.12; 0.501–0.506 s on the others); inside a block the block then rejected commands with `25P02` ✅[^lab] |
| `idle_in_transaction_session_timeout` | Time the session sits idle inside an open transaction ✅[^pg-client] | The server ended the session: the client received `25P03` "terminating connection due to idle-in-transaction timeout" and the connection closed ✅[^lab]. Against native Windows servers, node-postgres 8.22.0 then also reported `ECONNRESET`, and once in six runs on 16.13 it received only `ECONNRESET`, without the `25P03` ✅[^lab]; why: below the table |
| `transaction_timeout` (PostgreSQL 17 and later) | The whole transaction, explicit or a single-statement one ✅[^pg-client][^pg-rel17] | `25P04` "terminating connection due to transaction timeout", connection closed, both for a block idle past the limit and for one `SELECT pg_sleep(1)` under 500 ms; on 16.13 `SET transaction_timeout` failed with `42704` ✅[^lab] |
| `idle_session_timeout` | Idle time outside a transaction; it also ends the session ✅[^pg-client] | Not measured in the 2026-11-30 lab. On 2026-12-03, with a 500 ms limit: `57P05` "terminating connection due to idle-session timeout", connection closed, on 16.13, 17.12, 18.3, 18.7 and 19.0 ✅[^lab-reset] |

If `transaction_timeout` is shorter than or equal to `idle_in_transaction_session_timeout` or `statement_timeout`, the longer one is ignored ✅[^pg-client]. After the two measured session-ending timeouts, node-postgres refused further queries on that client ("Client has encountered a connection error and is not queryable") ✅[^lab]. A connection pool therefore has to drop such a connection and open a new one; no pool was run, so that step is inferred.

**How the session ends, and why native Windows adds `ECONNRESET`.** Rechecked on 2026-12-03 with node-postgres 8.22.0 on Node.js 24.22.1, against EDB's Windows x64 builds of 16.13, 17.12, 18.3, 18.7 and 19.0, and against the `postgres` Docker images of the same five versions (the "blocked loop" rows keep the client's event loop busy from before the timeout fires until 1.5 s later) ✅[^lab-reset]:

| What ended the session | Windows server, Node.js on Windows | Linux container, Node.js in a container on its network | Linux container, Node.js on the Windows host through Docker Desktop's published port |
|---|---|---|---|
| `idle_in_transaction_session_timeout` (`25P03`), `transaction_timeout` (`25P04`, 17 and later), `idle_session_timeout` (`57P05`), `pg_terminate_backend()` (`57P01`) | The `FATAL` error, then `ECONNRESET read ECONNRESET` milliseconds later, then "Connection terminated unexpectedly": every run (105 of 105 idle-in-transaction, 84 of 84 transaction-timeout, 5 of 5 each for the other two) | The `FATAL` error, then end of stream, then "Connection terminated unexpectedly"; no `ECONNRESET` (30 of 30 idle-in-transaction, 24 of 24 transaction-timeout, 5 of 5 each for the other two) | For `25P03` and `57P01`, as in the Linux client column (5 of 5 each); the other two not run |
| The idle-in-transaction timeout with the client's event loop blocked | Only `ECONNRESET` and "Connection terminated unexpectedly": the `25P03` never reached the application (105 of 105 runs) | `25P03`, then end of stream (30 of 30) | `25P03`, then end of stream (5 of 5) |
| `client.end()` after a query | The socket still ended with `ECONNRESET`; node-postgres reported no error, because it was closing the connection itself | End of stream | End of stream |
| `statement_timeout` (`57014`), which ends only the statement | No `ECONNRESET` from the timeout: the session stayed open and answered the next query; the `ECONNRESET` logged on Windows at the end of each run came from `client.end()`, as in the row above. Corrected on 2026-12-04: this cell read "No `ECONNRESET`: the session stayed open and answered the next query", but every Windows run ends with `sock-error ECONNRESET` after `client.end()` | The same | The same |

Three behaviours together explain the Windows column:
1. **The backend never closes its socket.** Its exit handler marks the socket invalid and leaves it open until the process dies, so that a client can treat the close as a sign that the backend has exited; that code and comment are the same in REL_16_13, REL_17_12, REL_18_3, REL_18_7 and REL_19_0 ✅[^src-pqcomm]. With `log_min_messages = debug3` for the session, each version's log showed the `FATAL` line, then `proc_exit(1)`, the disconnection line and `exit(1)`, all within 1 ms ✅[^lab-reset].
2. **On Windows, the close at process exit is abortive.** An abortive close resets the connection: "any unsent data is lost", and a `recv` on the other side fails with `WSAECONNRESET` ✅[^ms-closesocket][^ms-graceful]. Microsoft's pages do not say what happens to a socket a process leaves open at exit. PostgreSQL found by experiment in 2021 that the kernel's close drops not-yet-sent data, such as the message saying why the process ended, and added an explicit `closesocket()` on Windows ✅[^pg-6051857]. The change was reverted, first in the back branches and on 2022-03-22 in the development branch, because walreceivers then failed to notice a walsender's close reliably ✅[^pg-29992a6]; a 2024 commit still lists "instability in the transmission of FATAL error messages" as not fixed ✅[^pg-a8458f5]. Without PostgreSQL: a Python 3.15.2 child process that sent 24 bytes and exited with the socket open reset the connection on Windows 11 Pro 10.0.26300 in 10 of 10 runs, exactly like an explicit `SO_LINGER` timeout of 0, while `close()` or `shutdown(SHUT_WR)` before the exit gave a normal end of stream. On Linux (the 6.18 kernel of Docker Desktop's WSL 2 machine), the same exit gave a normal end of stream ✅[^lab-reset].
3. **On Windows, a reset discards what the application has not read yet.** The Python client that first called `recv()` 300 ms after that child had exited got 0 bytes, then `WSAECONNRESET` (10054), in 10 of 10 runs on the same Windows build, and the same after a `SO_LINGER` 0 close; on Linux it got the 24 bytes, then end of stream, or after a `SO_LINGER` 0 close the 24 bytes, then `ECONNRESET` (104) ✅[^lab-reset]. Node.js 24.22.1 (libuv 1.52.1) waits for socket data with a zero-byte read and copies the bytes out only when its event-loop thread handles that completion ✅[^libuv-tcp]. The `FATAL` message therefore reaches node-postgres only if the loop thread reads it before the reset lands.

The 2026-12-02 run in which 16.13 delivered only `ECONNRESET` had the machine at 100 % CPU with a processor queue of 72 (`out-win64/run-window.txt` of the lab) ✅[^lab]. A loop thread that ran only after the reset had arrived explains it, and the blocked-loop row reproduces exactly that outcome on all five versions; the server version plays no part. Every unblocked repeat, ten on 2026-12-02 and 100 on 2026-12-03 under load from other jobs, received `25P03` first ✅[^lab][^lab-reset]. Not run: a client on Linux against a Windows server. From (2) and (3) it should get the `FATAL` error and then `ECONNRESET`, since on Linux the reset left unread data readable; that is inferred.

### 3.8 What is not undone, and what waits for commit

| Feature | Transactional? | Measured |
|---|---|---|
| Sequences (`nextval`, `serial`, identity) | No: a value is never handed out again after a rollback, so gaps appear ✅[^pg-seq] | S1 got 1 and rolled back; S2 got 2 meanwhile without waiting; the next call returned 3 ✅[^lab] |
| `NOTIFY` / `pg_notify` | Delivered only if and when the transaction commits; identical payloads on one channel in one transaction are delivered once ✅[^pg-notify] | `a`, `a`, `b` sent in one transaction arrived as `a`, `b` at `COMMIT`; a notification in a rolled-back transaction never arrived ✅[^lab] |
| `LISTEN` | Takes effect at commit ✅[^pg-listen] | A notification sent while the listener's `LISTEN` was uncommitted was not received; one sent after its commit was ✅[^lab] |
| `NOTIFY` payload | Shorter than 8000 bytes in the default configuration ✅[^pg-notify] | 7,999 bytes delivered; 8,000 bytes failed with `22023` "payload string too long" ✅[^lab] |
| `TRUNCATE`, table-rewriting `ALTER TABLE`, `REPACK (CONCURRENTLY)` | Not MVCC-safe: a transaction whose snapshot predates them, and which had not accessed the table before they started, sees the table empty ✅[^pg-caveats] | Not measured |
| System catalogs | Read outside the transaction's isolation: a new table is visible to an older REPEATABLE READ transaction, its rows are not ✅[^pg-caveats] | Not measured |

PostgreSQL 19 wakes only the backends listening on a notified channel ✅[^pg-rel19]. Job queues and event delivery built on these pieces are in [queues-and-events.md](queues-and-events.md).

### 3.9 Two-phase commit

`PREPARE TRANSACTION` detaches a transaction from its session and stores it on disk so an external transaction manager can later commit or roll it back from any session; it is not meant for applications ✅[^pg-prepare][^pg-2pc]. A prepared transaction keeps every lock it held, and if nothing tracks it, it can stay prepared indefinitely, which also holds back `VACUUM`; the manual therefore recommends `max_prepared_transactions = 0` without a transaction manager ✅[^pg-prepare]. Measured ✅[^lab]:

| Step | Result |
|---|---|
| Default settings (`max_prepared_transactions = 0`): `PREPARE TRANSACTION 'tx1'` | `55000` "prepared transactions are disabled"; the transaction ended (a following `ROLLBACK` reported "there is no transaction in progress") |
| With `max_prepared_transactions = 5`: update row 1, `PREPARE TRANSACTION 'tx1'`, disconnect | The session accepted a new query right after `PREPARE`, because the prepared transaction is no longer tied to it ✅[^pg-prepare]; `pg_prepared_xacts` listed `tx1` |
| Another session updates row 1 with a 500 ms `lock_timeout` | `55P03`: the prepared transaction still held the row lock; its `pg_locks` rows had no process ID |
| `COMMIT PREPARED 'tx1'` from that other session | Lock released; the update then succeeded |

**`transaction_timeout` does not end a prepared transaction.** The manual says prepared transactions are not subject to this timeout ✅[^pg-client]. Measured on 18.7 and 17.12, with `transaction_timeout = 1s` set for the whole server and `max_prepared_transactions = 5` ✅[^lab1204]:

| Step | Result |
|---|---|
| Session A: update row 1, `PREPARE TRANSACTION 'tx1'`, then sleep 3 s in the shell (the session is idle and outside any transaction) | Session A kept working; `pg_prepared_xacts` still listed `tx1`, prepared more than 1 s earlier |
| Control in session A: `BEGIN`, one query, sleep 3 s, then another query | `FATAL` `25P04` "terminating connection due to transaction timeout"; `psql` exited with code 2 |
| New session B, under the same 1 s limit: look up `tx1` and its locks, then update row 1 with a 500 ms `lock_timeout` | `tx1` prepared more than 3 s earlier; its `RowExclusiveLock` and `transactionid` lock rows have no process ID; the update failed with `55P03` |
| B: `COMMIT PREPARED 'tx1'`, then the update again | The update succeeded; no prepared transaction left |

None of the timeouts in §3.7 cleans up a forgotten prepared transaction: they act on a session or a statement, and a prepared transaction is detached from its session. Only `COMMIT PREPARED` or `ROLLBACK PREPARED`, run from any session, ends it, which is why the feature belongs with a transaction manager that tracks every prepared transaction. ✅[^pg-client][^pg-prepare][^lab1204]

### 3.10 Durability

A committed transaction is meant to survive a crash that follows its acknowledgment ✅[^pg-tutorial]. With `synchronous_commit` turned off for a transaction (asynchronous commit), the most recent commits can be lost in a crash, but the database recovers to a consistent state: the risk is data loss, not corruption ✅[^pg-async]. Not measured here.

## 4. Worked examples

### 4.1 Four ways to add 10 to one balance

Two sessions each add 10 to a balance of 100; the first commits 0.4–0.5 s after the second started its write. Same results on all four versions; the wait times are from 17.12, and the other versions were within 4 ms ✅[^lab]:

| Variant | Second session's write | Waited | Outcome | Final |
|---|---|---|---|---|
| READ COMMITTED, application reads 100 and writes 110 | `UPDATE acct SET bal = 110` | 0.503 s | Succeeds and overwrites | 110: one addition lost |
| READ COMMITTED, `SET bal = bal + 10` | `UPDATE acct SET bal = bal + 10` | 0.507 s | Re-evaluates on the committed row | 120 |
| REPEATABLE READ, application reads 100 and writes 110 | `UPDATE acct SET bal = 110` | 0.505 s | `40001`; retry needed | 110 until retried |
| READ COMMITTED, version check | `UPDATE doc SET ..., version = version + 1 WHERE id = 1 AND version = 1` | 0.407 s | `UPDATE 0`: the row's version had become 2 | Conflict detected, first write kept |

The fourth row is optimistic concurrency: the `WHERE` re-check of §3.4 turns a stale version into zero updated rows ✅[^pg-iso][^lab]. Repeating the first variant without transactions, with four sessions and 200 read-then-write increments each, gave `n = 200` instead of 800 and three `23505` errors on the first insert ✅[^lab]. The exact numbers vary between runs: a rerun gave `n` between 200 and 216 and one to three `23505` errors, always far below 800 ✅[^rerun]. A total near 200 fits rounds in which all four sessions mostly read the same `n` and wrote the same `n + 1`; that reading is inferred from the total, not traced statement by statement.

### 4.2 A failed transaction, step by step

PostgreSQL 17.12, one session plus a second session reading `pg_stat_activity`, times in seconds from the start ✅[^lab]:

| Time | Statement | Result |
|---|---|---|
| 0.016 | `BEGIN` | `BEGIN` |
| 0.016 | `INSERT INTO t VALUES (1)` | `INSERT 1` |
| 0.017 | `SELECT 1/0` | `22012` division by zero; the transaction is aborted |
| 0.018 | `SELECT 1` | `25P02` |
| 0.019 | (another session reads `pg_stat_activity`) | `idle in transaction (aborted)` |
| 0.021 | `COMMIT` | command tag `ROLLBACK` |
| 0.022 | `SELECT count(*) FROM t` | 0 |

## 5. Reference & invariants

### 5.1 What each level guarantees

The rows on snapshots, visibility and write conflicts were measured at READ COMMITTED and REPEATABLE READ, and write skew at REPEATABLE READ and SERIALIZABLE (§3.3–§3.5); the other cells, including the rest of the SERIALIZABLE column, restate the manual.

| | READ COMMITTED (default) | REPEATABLE READ | SERIALIZABLE |
|---|---|---|---|
| Snapshot taken | At each statement | At the first statement other than transaction control (including `SAVEPOINT`), `SET`/`RESET`/`SHOW`, `SET CONSTRAINTS`, `LOCK TABLE`, `LISTEN`/`UNLISTEN`/`NOTIFY`, `FETCH` or `CHECKPOINT` (19 also exempts `WAIT FOR`) ✅[^src-pquery][^rerun]: any `SELECT`/`INSERT`/`UPDATE`/`DELETE`/`MERGE`, and also, as measured, `COPY`, `DO`, `CREATE TEMP TABLE`, `PREPARE` of a statement, `DECLARE` or `EXPLAIN` | Same as REPEATABLE READ |
| Sees other transactions' commits mid-transaction | Yes | No | No |
| Writer meets a row changed and committed by another | Re-checks, continues; `40001` if the row was moved to another partition | `40001` | `40001` |
| Write skew between two transactions at this level | Possible | Possible | Prevented by `40001` |
| Needs a retry loop | Rarely for serialization failures: `40001` still comes from rows moved to another partition by a concurrent `UPDATE` and from hot-standby recovery conflicts, some of which close the connection (retry on a new one); also for `40P01` and any lock timeout you choose to retry | Yes | Yes |
| Extra waiting | — | — | Only `READ ONLY DEFERRABLE` waits ✅[^pg-iso] |

Sources: ✅[^pg-iso][^pg-applevel][^pg-update][^src-postgres][^lab][^rerun].

### 5.2 Settings that shape transactions

| Setting | Default (measured on 16.13–19.0) | Note |
|---|---|---|
| `default_transaction_isolation` | `read committed` ✅[^lab] | The level of each new transaction ✅[^pg-client] |
| `default_transaction_read_only` | Not measured | A read-only transaction rejected an `INSERT` with `25006` ✅[^lab] |
| `default_transaction_deferrable` | Not measured | No effect below SERIALIZABLE or on read-write transactions ✅[^pg-client] |
| `statement_timeout`, `idle_in_transaction_session_timeout`, `transaction_timeout` | `0`; `transaction_timeout` absent on 16.13 ✅[^lab] | §3.7 |
| `max_prepared_transactions` | `0` ✅[^lab] | §3.9 |

### 5.3 Invariants

| Invariant | Source |
|---|---|
| Every statement runs inside a transaction | ✅[^pg-tutorial] |
| A failed transaction block accepts only `COMMIT` or `ROLLBACK`, which both roll back, or `ROLLBACK TO SAVEPOINT` when a savepoint was set | ✅[^pg-tutorial][^pg-commit] |
| Plain reads do not wait for row writes, and writes to the same row wait for each other; a table-level `ACCESS EXCLUSIVE` lock does block reads ([locking-deep-dive.md](locking-deep-dive.md)), and a `SERIALIZABLE READ ONLY DEFERRABLE` transaction can wait before its first read (§3.5) | ✅[^pg-mvcc-intro][^pg-iso][^pg-explicit] |
| READ UNCOMMITTED never shows other transactions' uncommitted data | ✅[^pg-iso][^lab] |
| A serialization failure always has SQLSTATE `40001` | ✅[^pg-retry] |
| A sequence value is not handed out again after the transaction that took it rolls back. Exceptions: a crash before that transaction commits can leave the sequence in either state ✅[^pg-seq], `setval` sets the next value by hand ✅[^pg-seq], and a `CYCLE` sequence wraps around at its limit ✅[^pg-createseq] | ✅[^pg-seq][^lab] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

| Belief | What actually happens |
|---|---|
| "`BEGIN ISOLATION LEVEL REPEATABLE READ` takes the snapshot at `BEGIN`." | At the first query; `SET` and `LOCK TABLE` do not take it, but `COPY`, `DO`, `CREATE TEMP TABLE` or `EXPLAIN` do (§3.3) ✅[^pg-applevel][^lab][^rerun] |
| "READ COMMITTED gives each transaction a consistent view." | Two `SELECT`s in one transaction can see different data ✅[^pg-iso][^lab] |
| "REPEATABLE READ is serializable." | Both doctors went off call, and the manual's two inserts both committed ✅[^lab] |
| "SERIALIZABLE protects me even if other code uses READ COMMITTED." | Only transactions that all run SERIALIZABLE are covered ✅[^pg-iso][^pg-applevel] |
| "`COMMIT` after an error commits what succeeded." | It rolls back everything and returns `ROLLBACK` ✅[^pg-commit][^lab] |
| "A rolled-back insert gives its sequence number back." | It does not ✅[^pg-seq][^lab] |
| "A notification is sent when `NOTIFY` runs." | At commit, and never after a rollback ✅[^pg-notify][^lab] |
| "Retrying the failed statement is enough." | Retry the whole transaction, including the reads that led to it ✅[^pg-retry] |
| "`RELEASE SAVEPOINT` frees the subtransaction's place among the 64 cached subxids." The manual's subtransactions page (Rank 1) says the overhead grows with the subtransactions a transaction "keeps open (not rolled back or released)" ✅[^pg-subxacts] | Released subxids stay cached until the top-level transaction ends; only a rollback removes them. In the source (Rank 1), only the subtransaction abort path removes failed subxids from the backend's cache of running child XIDs, and the commit path run by `RELEASE` does not ✅[^src-xact]; measured on 16.13–19.0, 70 released writing savepoints left `subxact_count = 64` and `subxact_overflowed = true` (§3.1) ✅[^rerun]. The manual's parenthetical holds for rolled-back subtransactions only |
| "READ COMMITTED never raises `40001`." | It does when a concurrent `UPDATE` moved the target row to another partition ✅[^pg-update][^rerun], and on a hot standby when recovery conflicts with the session: the statement is cancelled with `40001`; inside a subtransaction or idle in a transaction, the session is terminated with `40001`, and a replayed `DROP DATABASE` terminates it with `57P04` ✅[^src-postgres] |

### 6.2 Pitfalls

| Pitfall | Symptom | Fix |
|---|---|---|
| Read in the application, write the computed value | Lost update (§4.1) ✅[^lab] | Write relative to the row (`bal = bal + 10`), lock the row first, use a version check, or REPEATABLE READ with retry |
| Checking after a `SELECT`-based lock at REPEATABLE READ | The check misses the holder's row ✅[^lab] | READ COMMITTED for lock-then-check, or SERIALIZABLE for every writer with retries ✅[^lab]; see [advisory-locks.md](advisory-locks.md) |
| Several statements sent as one string with no transaction commands in it | One error rolls back all of them ✅[^pg-protocol][^lab] | Send them as separate messages; wrapping them in `BEGIN`/`COMMIT` makes the all-or-nothing explicit but does not let some commit on their own ✅[^pg-protocol] |
| Long-lived open transactions | Locks held, and `VACUUM` cannot remove recently dead rows, so tables bloat ✅[^pg-client] | `idle_in_transaction_session_timeout`, `transaction_timeout` (17+); neither ends a prepared transaction (§3.9) ✅[^pg-client][^lab1204] |
| Many savepoints or `EXCEPTION` blocks that write, in one transaction | Past 64 subtransactions that wrote, the backend's subxid cache overflows and lookups go to `pg_subtrans` ✅[^pg-subxacts][^rerun] | Keep the subxids of one transaction at 64 or fewer: smaller transactions, no per-row `EXCEPTION` blocks. `RELEASE SAVEPOINT` does not free a subxid: it stays cached until the top-level transaction ends; only an abort removes it. So on a path that discards the savepoint's work anyway, roll back **and then release** it (`ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s`); a `ROLLBACK TO` that leaves the savepoint open still overflows in a loop (§3.1). Once the cache has overflowed, it stays marked as overflowed until the transaction ends, even after rollbacks empty it ✅[^src-xact][^rerun] |
| Forgotten prepared transactions | Locks held with no session ✅[^lab][^pg-prepare] | Keep `max_prepared_transactions = 0` unless a transaction manager is used ✅[^pg-prepare]. `transaction_timeout` does not end one: find it in `pg_prepared_xacts` and end it with `COMMIT PREPARED` or `ROLLBACK PREPARED` (§3.9) ✅[^pg-client][^lab1204] |
| Treating `ON CONFLICT` as safe at REPEATABLE READ | `40001` when the conflicting row came after the snapshot ✅[^lab] | Retry, or run the upsert at READ COMMITTED |
| Waiting for the SQLSTATE of a session-ending error (`25P03`, `25P04`, `57P05`, `57P01`) from a server on Windows | node-postgres reports `ECONNRESET` after the `FATAL` error, and a client on Windows that reads late gets only `ECONNRESET` (§3.7) ✅[^lab-reset]. A 2021 report on the pgsql-hackers list describes the same loss through libpq: "server closed the connection unexpectedly" instead of the `FATAL` message ✅[^kanis] | Handle `ECONNRESET` and "Connection terminated unexpectedly" like the `FATAL` error: drop that client and open a new connection |

### 6.3 Trade-offs

| Level | Gains | Costs |
|---|---|---|
| READ COMMITTED | No serialization failures from ordinary row conflicts (a row moved to another partition by a concurrent `UPDATE` still gives `40001` ✅[^pg-update]); fast and simple ✅[^pg-iso] | Statements see shifting data; business rules across rows need locks or constraints ✅[^pg-applevel] |
| REPEATABLE READ | One stable view for the whole transaction ✅[^pg-iso] | `40001` on write conflicts; write skew still possible ✅[^pg-iso][^lab] |
| SERIALIZABLE | Committed transactions behave as if run one at a time ✅[^pg-iso] | Monitoring overhead, `40001` retries, every participant must use it ✅[^pg-iso][^pg-applevel] |

## References

- [PostgreSQL: Documentation: 19: 3.4. Transactions](https://www.postgresql.org/docs/19/tutorial-transactions.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: all-or-nothing, autocommit, aborted state, savepoints, durability. [^pg-tutorial]
- [PostgreSQL: Documentation: 19: BEGIN](https://www.postgresql.org/docs/19/sql-begin.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: autocommit mode, `BEGIN` inside a block. [^pg-begin]
- [PostgreSQL: Documentation: 19: COMMIT](https://www.postgresql.org/docs/19/sql-commit.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `COMMIT` of an aborted transaction. [^pg-commit]
- [PostgreSQL: Documentation: 19: SET TRANSACTION](https://www.postgresql.org/docs/19/sql-set-transaction.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: when the level can change, `DEFERRABLE`. [^pg-set-tx]
- [PostgreSQL: Documentation: 19: 13.1. Introduction](https://www.postgresql.org/docs/19/mvcc-intro.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: MVCC, reads and writes do not block each other. [^pg-mvcc-intro]
- [PostgreSQL: Documentation: 19: 13.2. Transaction Isolation](https://www.postgresql.org/docs/19/transaction-iso.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: phenomena, the three levels, row re-checks, `ON CONFLICT` at READ COMMITTED, serializable behaviour. [^pg-iso]
- [PostgreSQL: Documentation: 19: 13.4. Data Consistency Checks at the Application Level](https://www.postgresql.org/docs/19/applevel-consistency.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: when the snapshot is frozen, serializable for all writes. [^pg-applevel]
- [PostgreSQL: Documentation: 19: 13.5. Serialization Failure Handling](https://www.postgresql.org/docs/19/mvcc-serialization-failure-handling.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `40001`, what to retry and how. [^pg-retry]
- [PostgreSQL: Documentation: 19: 13.6. Caveats](https://www.postgresql.org/docs/19/mvcc-caveats.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: commands that are not MVCC-safe, catalog access, hot standby. [^pg-caveats]
- [PostgreSQL: Documentation: 19: 13.3. Explicit Locking](https://www.postgresql.org/docs/19/explicit-locking.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: locks released on rollback to a savepoint. [^pg-explicit]
- [PostgreSQL: Documentation: 19: 54.2. Message Flow](https://www.postgresql.org/docs/19/protocol-flow.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: multi-statement messages as one implicit transaction. [^pg-protocol]
- [PostgreSQL: Documentation: 19: 67.1. Transactions and Identifiers](https://www.postgresql.org/docs/19/transaction-id.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: vxid and xid assignment. [^pg-txid]
- [PostgreSQL: Documentation: 19: 67.2. Transactions and Locking](https://www.postgresql.org/docs/19/xact-locking.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `virtualxid` and `transactionid` entries. [^pg-xact-locking]
- [PostgreSQL: Documentation: 19: 67.3. Subtransactions](https://www.postgresql.org/docs/19/subxacts.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: savepoints and `EXCEPTION` blocks as subtransactions, the 64-subxid cache. [^pg-subxacts]
- [PostgreSQL: Documentation: 19: 67.4. Two-Phase Transactions](https://www.postgresql.org/docs/19/two-phase.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: two-phase commit for external managers. [^pg-2pc]
- [PostgreSQL: Documentation: 19: PREPARE TRANSACTION](https://www.postgresql.org/docs/19/sql-prepare-transaction.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: prepared transactions keep locks, keep the feature disabled without a manager. [^pg-prepare]
- [PostgreSQL: Documentation: 19: 19.11. Client Connection Defaults](https://www.postgresql.org/docs/19/runtime-config-client.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: isolation defaults and every timeout. [^pg-client]
- [PostgreSQL: Documentation: 19: INSERT](https://www.postgresql.org/docs/19/sql-insert.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `ON CONFLICT` guarantees, `DO SELECT`. [^pg-insert]
- [PostgreSQL: Documentation: 19: UPDATE](https://www.postgresql.org/docs/19/sql-update.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: a concurrent `UPDATE` or `DELETE` of a row that another `UPDATE` moved to another partition fails with `40001`. [^pg-update]
- [PostgreSQL: Documentation: 19: SELECT](https://www.postgresql.org/docs/19/sql-select.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: locking stops once `LIMIT` is satisfied. [^pg-select]
- [PostgreSQL: Documentation: 19: 9.18. Sequence Manipulation Functions](https://www.postgresql.org/docs/19/functions-sequence.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `nextval` is not rolled back, `setval`, sequence state after a crash. [^pg-seq]
- [PostgreSQL: Documentation: 19: CREATE SEQUENCE](https://www.postgresql.org/docs/19/sql-createsequence.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `CYCLE` wraps around at the limit. [^pg-createseq]
- [PostgreSQL: Documentation: 19: NOTIFY](https://www.postgresql.org/docs/19/sql-notify.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: delivery at commit, folding of identical payloads, payload size. [^pg-notify]
- [PostgreSQL: Documentation: 19: LISTEN](https://www.postgresql.org/docs/19/sql-listen.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `LISTEN` takes effect at commit. [^pg-listen]
- [PostgreSQL: Documentation: 19: 28.4. Asynchronous Commit](https://www.postgresql.org/docs/19/wal-async-commit.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `synchronous_commit`, loss without corruption. [^pg-async]
- [PostgreSQL: Documentation: 19: 9.28. System Information Functions and Operators](https://www.postgresql.org/docs/19/functions-info.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `pg_safe_snapshot_blocking_pids`. [^pg-info]
- [PostgreSQL: Documentation: 19: 27.2. The Cumulative Statistics System](https://www.postgresql.org/docs/19/monitoring-stats.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: the `SafeSnapshot` wait event. [^pg-stats]
- [PostgreSQL: Documentation: 19: Appendix A. PostgreSQL Error Codes](https://www.postgresql.org/docs/19/errcodes-appendix.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: SQLSTATE names. [^pg-errcodes]
- [PostgreSQL: Documentation: 17: E.13. Release 17](https://www.postgresql.org/docs/17/release-17.html) — PostgreSQL Global Development Group, release notes (released 2024-09-26), 2024. Rank 1. Backs: `transaction_timeout` added. [^pg-rel17]
- [PostgreSQL: Documentation: 19: E.1. Release 19](https://www.postgresql.org/docs/19/release-19.html) — PostgreSQL Global Development Group, release notes (released 2026-11-19), 2026. Rank 1. Backs: `ON CONFLICT DO SELECT`, `NOTIFY` waking only listeners. [^pg-rel19]
- [src/backend/access/transam/xact.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/access/transam/xact.c) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: an error aborts the transaction and releases its locks before `ROLLBACK`; failed subxids leave the backend's cache of running child XIDs in `RecordTransactionAbort` (subtransaction abort), while `CommitSubTransaction` (`RELEASE SAVEPOINT`) does not remove them. [^src-xact]
- [src/backend/tcop/postgres.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/tcop/postgres.c) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: `report_recovery_conflict` cancels a hot-standby statement with "canceling statement due to conflict with recovery" and `ERRCODE_T_R_SERIALIZATION_FAILURE` (`40001`); inside a subtransaction or while idle in a transaction it terminates the session (`FATAL`, `40001`, "terminating connection due to conflict with recovery"), and a database conflict uses `ERRCODE_DATABASE_DROPPED` (`57P04`). [^src-postgres]
- [src/backend/tcop/pquery.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/tcop/pquery.c) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: the utility statements that take no snapshot (`PlannedStmtRequiresSnapshot`: transaction control, `LOCK`, `SET`/`RESET`, `SHOW`, `SET CONSTRAINTS`, `FETCH`, `LISTEN`, `NOTIFY`, `UNLISTEN`, `CHECKPOINT`, `WAIT`). [^src-pquery]
- [postgres/src/backend/libpq/pqcomm.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/libpq/pqcomm.c) — PostgreSQL source, tag REL_19_0, 2026; the same `socket_close` code and comment read at REL_16_13, REL_17_12, REL_18_3 and REL_18_7 on 2026-12-03. Rank 1. Backs: at backend exit, `socket_close` sets the socket to `PGINVALID_SOCKET` and leaves it open until the process dies, so that clients can wait for the close as proof the backend has exited. [^src-pqcomm]
- [On Windows, close the client socket explicitly during backend shutdown. · postgres/postgres@6051857](https://github.com/postgres/postgres/commit/6051857fc953a62db318329c4ceec5f9668fd42a) — Tom Lane, PostgreSQL commit, 2021-12-02. Rank 1. Backs: the explicit `closesocket()` keeps Winsock from dropping not-yet-sent data such as the termination message; the implicit close by the kernel behaves differently, found by experiment; the patch's comment calls the kernel's close an "abortive shutdown" that discards unsent data. [^pg-6051857]
- [Revert "graceful shutdown" changes for Windows. · postgres/postgres@29992a6](https://github.com/postgres/postgres/commit/29992a6a509b256efc4ac560a1586b51a64b2637) — Tom Lane, PostgreSQL commit, 2022-03-22. Rank 1. Backs: 6051857 and its follow-up ed52c37 reverted in HEAD and, earlier, in the back branches, because walreceivers failed to detect a walsender's close reliably. [^pg-29992a6]
- [Fix lost Windows socket EOF events. · postgres/postgres@a8458f5](https://github.com/postgres/postgres/commit/a8458f508a7a441242e148f008293128676df003) — Thomas Munro, PostgreSQL commit, 2024-07-13. Rank 1. Backs: graceful shutdown is still not used after the revert, and "instability in the transmission of FATAL error messages" remains. [^pg-a8458f5]
- [closesocket function (winsock.h)](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-closesocket) — Microsoft, Win32 API reference, updated 2022 (Corrected on 2026-12-04: was "updated 2024"; the page's source file in the MicrosoftDocs/sdk-api repository has `ms.date: 08/15/2022` and was last changed on 2022-08-19; the rendered page returned HTTP 429 on 2026-12-04). Rank 1. Backs: the default close is graceful; with `SO_LINGER` on and a zero timeout the close is hard or abortive, the circuit is reset, unsent data is lost, and `recv` on the remote side fails with `WSAECONNRESET`. [^ms-closesocket]
- [Graceful Shutdown, Linger Options, and Socket Closure](https://learn.microsoft.com/en-us/windows/win32/winsock/graceful-shutdown-linger-options-and-socket-closure-2) — Microsoft, Winsock docs, updated 2025. Rank 1. Backs: in an abortive shutdown any unsent data is lost; `closesocket` starts the shutdown sequence implicitly; the page does not mention process exit. [^ms-graceful]
- [libuv/src/win/tcp.c at v1.52.1](https://github.com/libuv/libuv/blob/v1.52.1/src/win/tcp.c) — libuv, tag v1.52.1 (the libuv of Node.js 24.22.1), 2026. Rank 1. Backs: `uv__tcp_queue_read` always posts a zero-byte overlapped `WSARecv`; `uv__process_tcp_read_req` then reads the data with non-blocking `WSARecv` calls on the loop thread and reports a socket error through the read callback. [^libuv-tcp]
- [PostgreSQL: Windows: Wrong error message at connection termination](https://www.postgresql.org/message-id/90b34057-4176-7bb0-0dbb-9822a5f6425b@greiz-reinsdorf.de) — Lars Kanis, pgsql-hackers mailing list, 2021-11-17. Rank 6. Backs: libpq on Windows sometimes reports "server closed the connection unexpectedly" instead of the server's `FATAL` message, because the server's connections end with a reset and an early reset makes `recv()` fail before earlier data is read. [^kanis]
- Local lab on PostgreSQL 16.13, 17.12, 18.3 and 19.0 (Docker images `postgres:16`, `postgres:17`, `postgres:latest`, `postgres:19`; default settings, plus extra containers with `max_prepared_transactions = 5` for two-phase commit), 2026-11-30 17:46–18:35 UTC (the window the run's session recorded; the raw output holds no clock times, see the lab README): a Node.js 24.22.1 harness driving several sessions through node-postgres 8.22.0 (TypeORM 0.3.31 for the driver check) and logging each statement's start, end, result and SQLSTATE; scripts, raw output and how to rerun them in `../../research/postgresql/concurrency-lab/` (`tx.mjs`, `locks.mjs`, `patterns.mjs`, `advisory.mjs`, `verify2.mjs`, `driver.mjs`). Runs: settings shown with `SHOW`; the aborted block; savepoints; one multi-statement message against separate statements; a dirty-read attempt at READ UNCOMMITTED, nonrepeatable and phantom reads at READ COMMITTED and REPEATABLE READ, write skew at REPEATABLE READ and SERIALIZABLE; four starts of a REPEATABLE READ transaction; the four lost-update variants and 4 × 200 concurrent increments; the `website.hits` example; `FOR UPDATE ... LIMIT 1` after a concurrent change; unique-key insert waits; a foreign-key check against `DELETE` of the parent; `ON CONFLICT` at READ COMMITTED and REPEATABLE READ, and `DO SELECT`; the on-call and `mytab` serializable examples with `SIReadLock`; two writers of a key-locked check-then-insert at READ COMMITTED, REPEATABLE READ, SERIALIZABLE and mixed levels; locks released on a division-by-zero error; how node-postgres and TypeORM report `55P03` and `25P02`; a deferrable reader; sequences; the three timeouts; a read-only transaction; `NOTIFY`/`LISTEN` timing, folding and payload size; prepared transactions. Same results on all four versions except where a version is named; wait times differ by a few milliseconds and are named with their version. The scripts re-ran unchanged on x86-64 (Windows 11 x64, Docker Desktop linux/amd64 engine, `postgres:16.13`, `postgres:17.12`, `postgres:18.3`, `postgres:19.0`, Node.js 24.22.1) on 2026-12-02 between 08:14 and 08:23 UTC, on a machine loaded by other jobs: same results and SQLSTATEs on all four versions, two-phase commit included. Only timing-dependent outcomes differed: the naive read-then-write counter again lost most increments, but ended above the 200–216 of the arm64 runs, while `ON CONFLICT DO UPDATE` reached 800; those counts are listed in the lab README and were not taken as a measurement (`out-amd64/`). They re-ran unchanged once more, natively on Windows 11 x64 (Smart App Control off; EDB Windows x64 builds of 16.13, 17.12, 18.3 and 19.0, started as the user with `initdb` and `pg_ctl` on loopback; Node.js 24.22.1) on 2026-12-02 between 16:48 and 16:59 UTC, on a machine loaded by other jobs: same results and SQLSTATEs on all four versions, two-phase commit included; the naive counter again lost most increments (`n` = 255–279) while `ON CONFLICT DO UPDATE` reached 800. After the idle-in-transaction and transaction timeouts ended a session, node-postgres also reported `ECONNRESET`, and in one of six 16.13 runs of the idle-in-transaction scenario the `25P03` message did not arrive at all (`out-win64/` and the lab README; why: §3.7). Backs: every ✅ marked with this note. [^lab]
- Review re-run, 2026-12-01, on PostgreSQL 16.13, 17.12, 18.3 and 19.0 (Docker images `postgres:16`, `postgres:17`, `postgres:latest`, `postgres:19`; default settings; macOS arm64 host). (1) The lab's `tx.mjs` and `patterns.mjs` scenarios and the `ON CONFLICT`, `FOR UPDATE ... LIMIT 1`, unique-insert, foreign-key and savepoint scenarios of `locks.mjs`, rerun with node-postgres 8.22.0: same results as the lab except the naive read-then-write counter, which ended at `n` = 204, 207, 203 and 216 with one to three `23505` errors (three more runs on 17.12: 200, 200, 205). (2) Two `psql` sessions per check, on all four versions unless named: `BEGIN; UPDATE pm SET part = 2 WHERE id = 1` on a list-partitioned table, committed after 1.5 s, while a READ COMMITTED `UPDATE`, `DELETE` or `SELECT ... FOR UPDATE` of that row waited, each then failing with `40001` "tuple to be locked was already moved to another partition due to concurrent update"; a committed `DELETE` of a row met by a REPEATABLE READ or SERIALIZABLE `UPDATE`: `40001` "could not serialize access due to concurrent delete"; `pg_stat_get_backend_subxact()` read from a second session after 70 or 64 × `SAVEPOINT s; INSERT ...; RELEASE SAVEPOINT s`, 70 × `SAVEPOINT s; INSERT ...; ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s`, 70 × `SAVEPOINT s; SELECT 1; RELEASE SAVEPOINT s` and a `DO` block with 70 inserting `EXCEPTION` blocks (results in §3.1); on 16.13, 17.12 and 19.0, `BEGIN ISOLATION LEVEL REPEATABLE READ`, one candidate statement, a committed `UPDATE` from another session, then `SELECT` (results in §3.3); on 16.13 and 19.0, two SERIALIZABLE transactions inserting the same primary key with and without a prior `SELECT` of it (results in §3.5); on 17.12, two SERIALIZABLE transactions on an unindexed four-row table, one reading row 1 and updating row 2, the other reading row 3 and updating row 4 (second `COMMIT`: `40001`). (3) A second set of `psql` runs, same day, on 16.13, 17.12, 18.7 (`postgres:18`) and 19.0, with `pg_stat_get_backend_subxact()` read from a second session on the same server: the savepoint shapes of (2) gave the same results; 70 × `SAVEPOINT s; INSERT ...; ROLLBACK TO SAVEPOINT s` without `RELEASE`, with one name and with 70 names, gave `subxact_count = 64`, `subxact_overflowed = true`, and 10 such iterations gave 9 and `false`; adding `RELEASE SAVEPOINT s` after each rollback gave 0 and `false`; 70 × `SAVEPOINT s; INSERT ...; RELEASE SAVEPOINT s` inside `SAVEPOINT outer`, then `ROLLBACK TO SAVEPOINT outer`, gave 0 and `true`. In the same runs: a committed `DELETE` met at REPEATABLE READ (16.13 and 19.0 also at SERIALIZABLE) by an `UPDATE` or `DELETE` gave `40001` "could not serialize access due to concurrent delete", and by `SELECT ... FOR UPDATE` gave "... due to concurrent update" on 16.13, 17.12 and 18.7 and "... due to concurrent delete" on 19.0; on 16.13 and 19.0, `SET CONSTRAINTS ALL DEFERRED`, `UNLISTEN *`, `CHECKPOINT` and `RESET work_mem` as the first statement of a REPEATABLE READ transaction did not take the snapshot (the later `SELECT` saw another session's commit); on 16.13 and 19.0, two SERIALIZABLE transactions inserting the same primary key gave `40001` when both had first selected the key and `23505` when only the first, only the second or neither had. Backs: every ✅ marked with this note. [^rerun]
- Connection-end lab, 2026-12-03, Intel Core i7-10750H laptop, Windows 11 Pro 10.0.26300, loaded by other jobs; scripts and raw output in `../../research/postgresql/concurrency-lab/windows-reset/`. (1) Windows 11 x64 native (Smart App Control off): `probe.mjs` (node-postgres 8.22.0, pg-protocol 1.16.1, Node.js 24.22.1 win32-x64), which logs every event of the raw socket and of the `pg` client, against EDB Windows x64 builds 16.13, 17.12, 18.3, 18.7 and 19.0 started as the user on loopback with default settings (`servers.ps1`): each scenario once with `log_min_messages = debug3` and `log_disconnections = on` for the probe's session (01:35–01:36 UTC: `statement_timeout`, idle-in-transaction timeout with and without a blocked event loop, `idle_session_timeout`, `pg_terminate_backend()`, `transaction_timeout`, `client.end()`), then 20 runs per version of the idle-in-transaction timeout, the same with a blocked loop, and `transaction_timeout` from 17.12 on (01:36–01:43 UTC). (2) The same probe in `node:24.22.1-bookworm-slim@sha256:be8204d4…` sharing the network of `postgres:16.13@sha256:5d143123…`, `postgres:17.12@sha256:97fb5337…`, `postgres:18.3@sha256:7e32e983…`, `postgres@sha256:64c8b0d3…` (18.7) and `postgres:19.0@sha256:4ea94de5…` containers (Docker Desktop 29.9.2, linux/amd64): each scenario once, then 5 runs each of the idle and blocked-loop cases and of `transaction_timeout`; and from the Windows host through each container's published port, each of four scenarios once (01:46–01:50 UTC, `linux-compare.sh`). No run against a container printed `ECONNRESET`. (3) `close_modes.py`, Python 3.15.2, 10 runs per pair of server close mode and client read timing, natively on Windows (01:43 UTC) and in `python@sha256:63bb298d…` (Python 3.15.2, linux/amd64, 01:44 UTC). The counts are outcomes, not timings; the gaps of 2–46 ms between the `FATAL` message and the reset are observations on a loaded machine. Backs: every ✅ marked with this note. [^lab-reset]
- Review-additions lab, 2026-12-04, Windows 11 Pro x64 host, Docker Desktop 29.9.2 linux/amd64; scripts and raw output in `../../research/postgresql/review-additions-2026-12-04/`. Images `postgres:18` (18.7, `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`) and `postgres:17` (17.12, `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`), each started with `-c max_prepared_transactions=5 -c transaction_timeout=1s`; `f12-prepare.sql` (session A) then `f12-check.sql` (session B). Raw output `out/f12-pg18.txt` and `out/f12-pg17.txt`, same line numbers in both: 37 (`tx1` after `PREPARE`), 46 (still listed after the 3 s sleep), 61 and 67 (control: `25P04`, `psql` exit code 2), 82 (`tx1` seen from session B), 89–90 (its locks with an empty `pid`), 96 (`55P03`), 102 and 108–114 (`COMMIT PREPARED`, `bal` 111, 0 left). [^lab1204]

## Related

- [transactions-and-locks.md](transactions-and-locks.md) — choosing a constraint, a conditional update, a row lock or SERIALIZABLE for a business rule, with the on-call example step by step
- [locking-deep-dive.md](locking-deep-dive.md) — lock modes, lock waits, deadlocks and monitoring
- [advisory-locks.md](advisory-locks.md) — locking keys before a check, and why it needs READ COMMITTED
- [queues-and-events.md](queues-and-events.md) — job queues, outbox and inbox, `LISTEN`/`NOTIFY` in an application
- [PostgreSQL MVCC and transaction ID wraparound](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md) — how row versions and snapshots are stored, and why transaction IDs must be frozen

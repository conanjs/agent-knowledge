---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 16.13, 17.12, 18.3 and 19.0 (measured 2026-11-30 UTC, re-run 2026-12-01)", "Re-run on x86-64 (linux/amd64): PostgreSQL 16.13, 17.12, 18.3 and 19.0 (2026-12-02)", "Re-run on Windows 11 x64 native (Smart App Control off): PostgreSQL 16.13, 17.12, 18.3 and 19.0, EDB Windows x64 builds (2026-12-02)", "Lock-table and dependency-lock re-runs: PostgreSQL 18.7 (measured 2026-12-01)", "PostgreSQL 19 manual and source tag REL_19_0 (read 2026-11-30)", "PostgreSQL 16.15, 17.11 and 18.6 release notes (read 2026-12-01)"]
last-updated: 2026-12-03
last-verified: 2026-12-02
synthesized-into: []
tags: [postgresql, locking, lock-modes, row-locks, lock-queue, deadlock, lock_timeout, nowait, skip-locked, pg_locks, pg_blocking_pids, log_lock_waits]
ranked-sources: true
---

# PostgreSQL locks: lock modes, the wait queue and deadlocks

## Summary
**TL;DR:** PostgreSQL takes most locks by itself: a statement locks each table it uses in one of eight table-level modes and each row it changes or locks in one of four row-level modes, and the locks stay until the transaction ends or rolls back to an earlier savepoint ✅[^pg-explicit]. Whether two requests conflict follows two fixed tables, which matched the manual cell by cell on 16.13, 17.12, 18.3 and 19.0 ✅[^lab]. A request that conflicts with a held lock, or with an earlier request that is still waiting, joins a queue, though a session that already holds a lock on the object goes ahead of a waiter it conflicts with (§3.4) ✅[^src-lmgr]; so one `ALTER TABLE` waiting behind an open transaction made a later plain `SELECT` wait too ✅[^lab]. A wait ends when the holder finishes; when `lock_timeout` fires (`55P03`); when `statement_timeout`, `transaction_timeout` (17 and later), a cancel or the end of the session stops it; or when deadlock detection, run after `deadlock_timeout` (1 s by default), aborts one transaction with `40P01`. `NOWAIT` fails with `55P03` at once instead of waiting for a row lock or for `LOCK TABLE`; a `SELECT ... NOWAIT` still waits for its table-level lock ✅[^pg-client][^pg-locks-conf][^pg-select][^lab][^rerun].

**Use this when:** you need to know which lock a statement takes and what it blocks; a query hangs and you must find the session in front of it; you choose an order for lock requests; you add `NOWAIT`, `SKIP LOCKED` or `lock_timeout`; you change the schema of a busy table; you read `pg_locks` or lock-wait lines in the server log.

**Depth:** the four kinds of locks inside the server; the eight table modes and the statements that take them, measured on four versions; both conflict tables, measured cell by cell; how row locks are stored and how row waiters line up; the queue rule and the "waiting schema change blocks readers" case with a timeline; deadlock detection with two measured deadlocks; `NOWAIT`, `SKIP LOCKED`, `lock_timeout` and the logging settings with their defaults per version; monitoring with `pg_locks`, `pg_blocking_pids`, `pg_stat_activity` and the server log; the shared lock table and fast-path locks. Not covered: advisory-lock patterns ([advisory-locks.md](advisory-locks.md)), isolation levels and serialization failures ([transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md)), choosing a mechanism for a business rule ([transactions-and-locks.md](transactions-and-locks.md)), job queues, outbox and inbox ([queues-and-events.md](queues-and-events.md)).

## 1. Mental model

**The problem.** Many sessions read and change the same tables at once, and some of that work is incompatible: dropping a table while another session reads it, or two sessions writing the same row. PostgreSQL handles most overlap without locks, through multiversion concurrency control (MVCC): each statement reads a snapshot, so reading a row never blocks writing it and writing never blocks reading ✅[^pg-mvcc-intro]; a table-level `ACCESS EXCLUSIVE` lock is the exception that does block plain reads (§3.1, §4.1). Locks cover the rest: commands lock tables so that they are not dropped or changed in incompatible ways while in use, and applications can lock explicitly where MVCC does not give the behaviour they need ✅[^pg-explicit].

**Analogy.** A library reading room. A table-level lock is a sign on the room's door: "open for reading" lets anyone in, "closed for renovation" keeps everyone out. A row-level lock is a "being edited" slip on one book: anyone may still read the book from a photocopy (the snapshot), but only one person at a time may write in it. The doorkeeper keeps one queue at the door: once a renovator waits there, readers who arrive later line up behind the renovator, even though the people inside are only reading.

**Artifact.** A query that answers "who waits for whom", run while a schema change waited behind an open transaction (PostgreSQL 19.0, a repeat of the steps in §4.1) ✅[^lab]:

```sql
SELECT a.pid, a.application_name AS app, a.state, a.wait_event_type, a.wait_event,
       pg_blocking_pids(a.pid) AS blocked_by, left(a.query, 40) AS query
FROM pg_stat_activity a
WHERE a.datname = current_database() AND a.pid <> pg_backend_pid()
  AND a.backend_type = 'client backend'
ORDER BY a.pid;
```

| pid | app | state | wait_event_type / wait_event | blocked_by | query |
|---|---|---|---|---|---|
| 360 | reader-1 | idle in transaction | Client / ClientRead | `{}` | `SELECT count(*) FROM q` |
| 361 | migration | active | Lock / relation | `{360}` | `ALTER TABLE q ADD COLUMN c int` |
| 362 | reader-2 | active | Lock / relation | `{361}` | `SELECT count(*) FROM q` |

Reader 2 is blocked by the migration, not by reader 1: the migration is a "soft" blocker, a waiting request that is ahead in the queue and conflicts with reader 2's request ✅[^pg-info].

## 2. Concept architecture

PostgreSQL uses four kinds of interprocess locks ✅[^src-lmgr]. SQL code mostly meets the third kind and row locks, which can make it wait; predicate locks never make it wait, but they are why SERIALIZABLE transactions can fail with `40001` ✅[^pg-iso]:

| Kind | Protects | Held for | Deadlock detection | Where to see it |
|---|---|---|---|---|
| Spinlock | Very short critical sections; mainly the building block of LWLocks ✅[^src-lmgr] | A few dozen instructions; waiters busy-loop | None ✅[^src-lmgr] | Not visible |
| Lightweight lock (LWLock) | Shared-memory data structures | Short; waiters sleep and are granted in arrival order | None ✅[^src-lmgr] | `wait_event_type = 'LWLock'` ✅[^pg-stats] |
| Regular ("heavyweight") lock | Tables and other objects, transaction IDs, waits for row locks, advisory locks | Usually until the transaction ends; session-level advisory locks until unlocked; relation-extension locks only while a table grows ✅[^src-lmgr][^pg-explicit][^src-lock] | Yes ✅[^src-lmgr] | `pg_locks`; `wait_event_type = 'Lock'` ✅[^pg-stats] |
| Predicate lock (`SIReadLock`) | What a serializable transaction has read | May outlive the transaction ✅[^pg-iso] | Never blocks, so never deadlocks ✅[^pg-iso] | `pg_locks`, mode `SIReadLock` ✅[^pg-iso] |

Around them sit:

| Part | What it is |
|---|---|
| Table-level lock modes | Eight modes, all table-level even when the name says "row"; their only real difference is which modes they conflict with ✅[^pg-explicit] |
| Row-level lock modes | Four modes stored in the row itself; they block only writers and lockers of the same row, never plain reads ✅[^pg-explicit] |
| Page-level locks | Short locks on table pages, released right after a row is fetched or updated; application code need not deal with them (§3.9) ✅[^pg-explicit] |
| Advisory locks | Locks on numbers whose meaning the application chooses ✅[^pg-explicit]; covered in [advisory-locks.md](advisory-locks.md) |
| Wait queue | Per locked object: requests that could not be granted, mostly in arrival order (§3.4 gives the exceptions) ✅[^src-lmgr] |
| `lock_timeout`, `NOWAIT`, `SKIP LOCKED`, `deadlock_timeout` | Ways a wait ends early (§3.6) |
| `pg_locks`, `pg_blocking_pids()`, `pg_stat_activity`, `log_lock_waits` | Ways to see locks and waits (§3.7) |

How the parts connect:

```
statement ──takes──► table lock (8 modes) ──conflict?──► wait queue ──► granted | 55P03 | 40P01
    │
    └──changes/locks rows──► row lock in the row header ──conflict?──► tuple lock + wait on the holder's transaction ID
```

## 3. How it works

### 3.1 Table-level lock modes

Every mode, from weakest to strongest. "Taken by" lists what the manual names ✅[^pg-explicit]; the last column is what a transaction holding the statement showed in `pg_locks` on all four versions ✅[^lab]:

| Mode | Conflicts with | Taken by (manual) | Measured |
|---|---|---|---|
| `ACCESS SHARE` | `ACCESS EXCLUSIVE` | `SELECT`; any query that only reads a table | `SELECT * FROM t` |
| `ROW SHARE` | `EXCLUSIVE`, `ACCESS EXCLUSIVE` | `SELECT` with `FOR UPDATE`, `FOR NO KEY UPDATE`, `FOR SHARE` or `FOR KEY SHARE` | `SELECT ... FOR KEY SHARE`, `SELECT ... FOR UPDATE` |
| `ROW EXCLUSIVE` | `SHARE`, `SHARE ROW EXCLUSIVE`, `EXCLUSIVE`, `ACCESS EXCLUSIVE` | `UPDATE`, `DELETE`, `INSERT`, `MERGE` | all four |
| `SHARE UPDATE EXCLUSIVE` | `SHARE UPDATE EXCLUSIVE`, `SHARE`, `SHARE ROW EXCLUSIVE`, `EXCLUSIVE`, `ACCESS EXCLUSIVE` | `VACUUM` (not `FULL`), `ANALYZE`, `CREATE INDEX CONCURRENTLY`, `CREATE STATISTICS`, `COMMENT ON`, `REINDEX CONCURRENTLY`, some `ALTER INDEX`/`ALTER TABLE` forms | `ANALYZE`, `COMMENT ON TABLE`; `VACUUM`, `CREATE INDEX CONCURRENTLY` and `REINDEX TABLE CONCURRENTLY` requested it |
| `SHARE` | `ROW EXCLUSIVE`, `SHARE UPDATE EXCLUSIVE`, `SHARE ROW EXCLUSIVE`, `EXCLUSIVE`, `ACCESS EXCLUSIVE` | `CREATE INDEX` (not `CONCURRENTLY`) | `CREATE INDEX` |
| `SHARE ROW EXCLUSIVE` | `ROW EXCLUSIVE`, `SHARE UPDATE EXCLUSIVE`, `SHARE`, `SHARE ROW EXCLUSIVE`, `EXCLUSIVE`, `ACCESS EXCLUSIVE` | `CREATE TRIGGER`, some `ALTER TABLE` forms | `CREATE TRIGGER`; `ADD CONSTRAINT ... FOREIGN KEY ... NOT VALID` on both tables |
| `EXCLUSIVE` | every mode except `ACCESS SHARE` | `REFRESH MATERIALIZED VIEW CONCURRENTLY` | on the materialized view |
| `ACCESS EXCLUSIVE` | every mode | `DROP TABLE`, `TRUNCATE`, `REINDEX`, `CLUSTER`, `VACUUM FULL`, `REFRESH MATERIALIZED VIEW`, many `ALTER TABLE` forms, `LOCK TABLE` without a mode; in 19 also `REPACK` | `ALTER TABLE ... ADD COLUMN`, `ALTER COLUMN ... SET DEFAULT`, `ADD CONSTRAINT ... CHECK ... NOT VALID`, `TRUNCATE`, `LOCK TABLE`, `REFRESH MATERIALIZED VIEW`; `VACUUM FULL` and, on 19.0, `REPACK` requested it |

Rules that hold for every mode:

1. Only `ACCESS EXCLUSIVE` blocks a plain `SELECT` ✅[^pg-explicit].
2. A transaction never conflicts with itself: it may take `ACCESS EXCLUSIVE` and later `ACCESS SHARE` on the same table ✅[^pg-explicit]. Some commands record extra, weaker entries this way: `TRUNCATE` showed `AccessExclusiveLock` and `ShareLock` on the same table ✅[^lab].
3. A lock is held until the transaction ends; there is no `UNLOCK TABLE` ✅[^pg-lock-cmd]. Locks taken after a savepoint are released when the transaction rolls back to it ✅[^pg-explicit]; measured: after `ROLLBACK TO SAVEPOINT`, another session read the table and updated the row at once ✅[^lab].
4. An error in a transaction block with no savepoint open releases the transaction's locks immediately: the server aborts the transaction, then keeps the block in an aborted state until `ROLLBACK` ✅[^src-xact]. Measured on all four versions: after `SELECT 1/0` the failed session held no locks at all, and another session read the table it had locked `ACCESS EXCLUSIVE` and updated the row it had locked, before the `ROLLBACK` ✅[^lab]. Two cases differ: inside a savepoint or a PL/pgSQL `EXCEPTION` block, an error aborts only the subtransaction, so only the locks taken since it are released ✅[^src-xact][^pg-explicit]; and session-level advisory locks survive a rollback ✅[^pg-explicit]. Both were measured on 16.13 and 19.0: after an error inside a savepoint, and after an error caught by a PL/pgSQL `EXCEPTION` block, another session read at once the table locked since the savepoint or inside the block, while the table locked before it stayed locked; a session-level advisory lock was still held after `ROLLBACK` ✅[^rerun].
5. `LOCK TABLE` outside a transaction block is an error, because the lock would last only until the statement ends ✅[^pg-lock-cmd]; measured: `25P01` "LOCK TABLE can only be used in transaction blocks" ✅[^lab].
6. `REPACK` is new in PostgreSQL 19: it takes `ACCESS EXCLUSIVE`, and with `CONCURRENTLY` only while it swaps the table and index files ✅[^pg-explicit][^pg-rel19]. On 16.13, 17.12 and 18.3 the word is a syntax error ✅[^lab].

### 3.2 The table-level conflict table

Requested mode (row) against a mode another transaction holds (column); `X` means the request waits. Measured by holding each mode in one session and requesting each mode with `NOWAIT` from another: all 64 cells matched the manual's Table 13.2 on all four versions ✅[^lab][^pg-explicit].

| Requested ↓ / Held → | ACCESS SHARE | ROW SHARE | ROW EXCL. | SHARE UPDATE EXCL. | SHARE | SHARE ROW EXCL. | EXCL. | ACCESS EXCL. |
|---|---|---|---|---|---|---|---|---|
| ACCESS SHARE | | | | | | | | X |
| ROW SHARE | | | | | | | X | X |
| ROW EXCLUSIVE | | | | | X | X | X | X |
| SHARE UPDATE EXCLUSIVE | | | | X | X | X | X | X |
| SHARE | | | X | X | | X | X | X |
| SHARE ROW EXCLUSIVE | | | X | X | X | X | X | X |
| EXCLUSIVE | | X | X | X | X | X | X | X |
| ACCESS EXCLUSIVE | X | X | X | X | X | X | X | X |

Reading it:
- `SHARE` does not conflict with itself, while `SHARE UPDATE EXCLUSIVE` does, which keeps two `VACUUM` runs apart ✅[^pg-explicit]. Measured: two transactions each ran `CREATE INDEX` on one table and held `SHARE` on it at the same time, and both indexes were created (all four versions) ✅[^lab].
- `ROW EXCLUSIVE` (any write) conflicts with `SHARE` (index build), so a plain `CREATE INDEX` stops writes until its transaction ends, while `CREATE INDEX CONCURRENTLY` takes `SHARE UPDATE EXCLUSIVE` and lets writes continue ✅[^pg-explicit]. In the measured run, both `SHARE` locks were still held after `CREATE INDEX` returned, until `COMMIT` ✅[^lab].
- Autovacuum holds `SHARE UPDATE EXCLUSIVE`, and a conflicting request interrupts it, except when it runs to prevent transaction ID wraparound ✅[^pg-vacuum].

### 3.3 Row-level locks

| Mode | Blocks (other transactions) | Taken by |
|---|---|---|
| `FOR UPDATE` | every row lock mode, `UPDATE`, `DELETE` | `SELECT ... FOR UPDATE`, every `DELETE`, an `UPDATE` that changes a column with a unique index usable by a foreign key ✅[^pg-explicit] |
| `FOR NO KEY UPDATE` | `FOR SHARE`, `FOR NO KEY UPDATE`, `FOR UPDATE`, `UPDATE`, `DELETE` | every other `UPDATE` ✅[^pg-explicit] |
| `FOR SHARE` | `FOR NO KEY UPDATE`, `FOR UPDATE`, `UPDATE`, `DELETE` | `SELECT ... FOR SHARE` ✅[^pg-explicit] |
| `FOR KEY SHARE` | `FOR UPDATE`, `DELETE`, an `UPDATE` that changes the key | `SELECT ... FOR KEY SHARE`; foreign-key checks (the level is "just strong enough to implement RI checks") ✅[^pg-explicit][^src-tuplock] |

Measured on all four versions, with one session holding each mode on a row and another requesting each mode with `NOWAIT`, or running a write with a 200 ms `lock_timeout` ✅[^lab]:

| Requested ↓ / Held → | FOR KEY SHARE | FOR SHARE | FOR NO KEY UPDATE | FOR UPDATE |
|---|---|---|---|---|
| FOR KEY SHARE | | | | X |
| FOR SHARE | | | X | X |
| FOR NO KEY UPDATE | | X | X | X |
| FOR UPDATE | X | X | X | X |
| `UPDATE` of a non-key column | | X | X | X |
| `UPDATE` setting the key column to its current value | | X | X | X |
| `UPDATE` changing the key value | X | X | X | X |
| `DELETE` | X | X | X | X |

The first four rows match the manual's Table 13.3, 16 of 16 cells ✅[^pg-explicit][^lab]. The two key rows show that what counts is a changed key value: the source describes the stronger lock as taken by "UPDATE operations if they modify any of the tuple's key fields" ✅[^src-tuplock], and an `UPDATE` that wrote the same key value back behaved like a non-key `UPDATE` ✅[^lab].

**Where row locks live.** A row lock is written into the row itself: the locking transaction's ID goes into the row header's `xmax`, and several concurrent lockers share a MultiXact ID ✅[^src-tuplock]. Nothing is kept in memory per locked row, so there is no limit on how many rows one transaction locks, but locking a row writes to the table page ✅[^pg-explicit]. Measured: a transaction that locked 10,000 rows `FOR UPDATE` had 4 entries in `pg_locks` (relation-level entries, its transaction ID and its virtual transaction ID) and none per row ✅[^lab]. MultiXact growth and freezing are covered in [the MVCC and wraparound deep dive](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md).

**How row waiters line up.** A session that finds a row locked first takes a heavyweight "tuple" lock on that row, then waits for the holder's transaction ID to finish; the tuple lock decides who goes next, so a stream of share-lockers cannot starve a waiting exclusive locker, and each backend holds or awaits at most one tuple lock ✅[^src-tuplock]. One exception: a session that already holds a weaker lock on the row and asks for a stronger one skips the tuple lock while others are locking the row, to avoid a deadlock ✅[^src-tuplock]; §3.5 shows the lock-upgrade deadlock that remains. Measured with S1 holding 10,000 rows, S2 and then S3 updating row 5 ✅[^lab]:

| Session | `pg_locks` entry it waits on | `wait_event` | `pg_blocking_pids` |
|---|---|---|---|
| S2 (first waiter) | `transactionid` `ShareLock` on S1's transaction, not granted; holds the `tuple` lock | `transactionid` | S1 |
| S3 (second waiter) | `tuple` `ExclusiveLock`, not granted | `tuple` | S2 |

When S1 committed, both updates went through within 5 ms; counted from their start, S2's statement had taken 0.613 s and S3's 0.313 s (19.0; within 2 ms on the others) ✅[^lab].

**What a row lock does not do.** It does not block reads ✅[^pg-explicit], and `SELECT FOR UPDATE` does not stop a later update by another transaction once the locker commits: the waiting writer then proceeds unless the locker actually updated the row ✅[^pg-applevel].

### 3.4 The wait queue

The lock manager follows two rules ✅[^src-lmgr]:

1. A request is granted at once if it conflicts with no held lock and no waiting request, or if the session already holds the same lock type.
2. Otherwise it joins the object's wait queue, at the end, unless the session already holds a lock that conflicts with a waiter's request; then it goes just ahead of that waiter, and if its request conflicts with no held lock and no waiting request ahead of that point, it is granted at once. When locks are released, waiters are woken in order, and a waiter whose request conflicts with an earlier, still waiting request stays behind it. The deadlock check may also move a later waiter ahead of earlier ones when that resolves a cycle.

`pg_blocking_pids()` reports both causes: a "hard" block (a held, conflicting lock) and a "soft" block (a conflicting request that is ahead in the queue) ✅[^pg-info]. Consequences measured on all four versions ✅[^lab]:

| Held | Waiting first | Arrives later | Later request waits? |
|---|---|---|---|
| `ACCESS SHARE` (reader in an open transaction) | `ACCESS EXCLUSIVE` (`ALTER TABLE`) | `ACCESS SHARE` (`SELECT`) | Yes, until the `ALTER` is granted and finishes |
| shared advisory lock | exclusive advisory request | shared advisory request | Yes: 1.009 s (19.0; 1.007–1.033 s on the others), until the exclusive request was granted and released |
| `ACCESS SHARE` | `ALTER TABLE` with `lock_timeout = 1s` | `SELECT` | Only until the `ALTER` gave up at its 1 s limit (timeline in §4.1) |

The first row is the common incident: a schema change on a busy table, waiting behind one open transaction, stops every new query on that table from sessions that hold no lock on it (§4.1). The open transaction itself is not queued behind the `ALTER`: on 16.13 and 19.0, the reader holding `ACCESS SHARE` then ran an `INSERT` (`ROW EXCLUSIVE`) and a `CREATE INDEX` (`SHARE`) at once while the `ALTER TABLE` still waited, and a third session's `INSERT` failed on its 500 ms `lock_timeout` ✅[^src-lmgr][^rerun].

### 3.5 Deadlocks

A deadlock is a cycle of waits: transaction 1 holds A and waits for B while transaction 2 holds B and waits for A ✅[^pg-explicit]. The server does not check for cycles on every wait: a waiting session sleeps, and only after `deadlock_timeout` (default `1s`) runs the deadlock check; if it finds a cycle it resolves it, usually by aborting the transaction of the session that ran the check ✅[^src-lmgr][^pg-locks-conf]. Which transaction is aborted is hard to predict and must not be relied on ✅[^pg-explicit]. The victim gets SQLSTATE `40P01` (`deadlock_detected`) ✅[^pg-errcodes], which the manual suggests retrying ✅[^pg-retry].

Two measured deadlocks, same result on all four versions ✅[^lab]:

| Case | What each transaction did | Who failed | When |
|---|---|---|---|
| Opposite order (the manual's accounts example) | T1 updated row 11111, T2 row 22222, T2 then waited for 11111, T1 for 22222 | T2, the first to wait | 1.004 s after T2 started waiting (19.0) |
| Lock upgrade | Both read the row `FOR SHARE`, then both ran `UPDATE` on it | T1, the first to wait | 1.007 s after T1 started waiting (17.12) |

The error carries the cycle; on 19.0 it read `deadlock detected`, with the detail `Process 161 waits for ShareLock on transaction 810; blocked by process 160. Process 160 waits for ShareLock on transaction 811; blocked by process 161.` ✅[^lab]. Each case was then rerun with the manual's matching defence, and no deadlock occurred ✅[^lab]: with both transactions updating the rows in the same order, T2 simply waited 1.508 s (19.0; 1.510–1.512 s on the others); with both taking `FOR UPDATE` first, the strongest mode they would need, the second transaction waited 0.305 s (17.12 and 19.0; 0.304–0.327 s on the others). The manual's two defences are to take locks on several objects in one consistent order, and to take the strongest mode you will need first ✅[^pg-explicit]. Advisory locks follow the same rule; sorting by text keys instead of lock identifiers is a trap described in [advisory-locks.md](advisory-locks.md).

### 3.6 Ending a wait early

| Tool | Scope | Result when it fires |
|---|---|---|
| `NOWAIT` on `LOCK TABLE` or `SELECT ... FOR ...` | This statement's lock requests; for `SELECT`, only the row locks: its `ROW SHARE` table lock is still taken the ordinary way ✅[^pg-select][^pg-lock-cmd] | `55P03`: "could not obtain lock on relation ..." from `LOCK TABLE`, "could not obtain lock on row in relation ..." from `SELECT` ✅[^lab] |
| `SKIP LOCKED` on `SELECT ... FOR ...` | Rows it cannot lock at once are left out; this gives an inconsistent view, meant for queue-like tables ✅[^pg-select]. As with `NOWAIT`, its `ROW SHARE` table lock is still taken the ordinary way ✅[^pg-select]: against a table held in `EXCLUSIVE` mode it waited until its 700 ms `lock_timeout` fired, after 707 ms (16.13 and 19.0) ✅[^rerun2] | Fewer rows: with rows 1–2 locked elsewhere, `ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED` returned row 3 ✅[^lab] |
| `lock_timeout` (default `0`, off) | Each lock acquisition separately, explicit or implicit; only while waiting for a lock ✅[^pg-client] | `55P03`, "canceling statement due to lock timeout" ✅[^lab] |
| `statement_timeout` (default `0`, off) | The whole statement, waiting or not ✅[^pg-client] | `57014`, "canceling statement due to statement timeout" ✅[^lab] |
| `deadlock_timeout` (default `1s`) | How long a waiter sleeps before checking for a deadlock ✅[^pg-locks-conf] | `40P01` only when a cycle exists |

When `statement_timeout` is non-zero, setting `lock_timeout` to it or more is pointless, because the statement timeout fires first ✅[^pg-client]. The scope of `lock_timeout` set with `SET LOCAL`, measured per call, is in [advisory-locks.md](advisory-locks.md).

What `SKIP LOCKED` changes for consumers of a job table, measured with three workers and six jobs, each worker claiming one job per transaction and holding it while it works ✅[^lab]:

| Claim statement | Work per job | All six done after | Behaviour |
|---|---|---|---|
| `SELECT id ... ORDER BY id LIMIT 1 FOR UPDATE` | 500 ms | 3.033 s (17.12) | Workers took turns: each waited for the row ahead of it, then took the next row once that one no longer matched |
| the same with `SKIP LOCKED` | 500 ms | 1.024 s (17.12) | Three jobs at a time, none claimed twice |
| `UPDATE jobs SET status = 'running' WHERE id = (SELECT id ... LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id` | 300 ms | 0.617 s (17.12) | One statement claims and marks; none claimed twice |

The design around such a table (leases, retries, outbox and inbox) is in [queues-and-events.md](queues-and-events.md).

### 3.7 Seeing locks and waits

- `pg_locks` lists the locks held and awaited by active processes of the whole server ✅[^pg-pg-locks]; `granted = false` marks a waiter, and `waitstart` was set only on waiting rows ✅[^lab]. Row locks are recorded in the rows, not in `pg_locks` ✅[^pg-xact-locking][^pg-pg-locks]; a row wait shows there as a `transactionid` or `tuple` entry (§3.3) ✅[^lab].
- `pg_blocking_pids(pid)` returns who blocks a process, hard or soft; a prepared transaction holding the lock appears as process ID 0 ✅[^pg-info].
- `pg_stat_activity.wait_event_type = 'Lock'` marks a heavyweight-lock wait, and `wait_event` names the lock type: `relation`, `tuple`, `transactionid`, `advisory`, `virtualxid` and others ✅[^pg-stats]. A session inside an open transaction whose client sends nothing shows `idle in transaction`, and `idle in transaction (aborted)` after an error ✅[^pg-stats].
- `log_lock_waits` logs a wait that lasts longer than `deadlock_timeout` ✅[^pg-logging]. It defaults to `on` in 19 and `off` before ✅[^pg-rel19][^lab]. Measured lines: on 19.0, at the default `deadlock_timeout` of 1 s, `process 156 still waiting for AccessExclusiveLock on relation 16585 of database 5 after 1005.104 ms` with `DETAIL: Process holding the lock: 155. Wait queue: 156, 157.`; on 16.13, in a session that turned the setting on and lowered `deadlock_timeout` to 300 ms, `process 173 acquired ShareLock on transaction 905 after 803.461 ms` ✅[^lab].
- `log_lock_failures` (new in 18, default `off`) logs lock failures, currently only those of `SELECT ... NOWAIT` ✅[^pg-logging][^pg-rel18]. Measured on 18.3 and 19.0: `process 183 could not obtain ShareLock on transaction 928`, `DETAIL: Process holding the lock: 182, Wait queue: .` ✅[^lab].

### 3.8 The lock table and fast-path locks

Heavyweight locks, advisory locks included, live in one shared-memory table of fixed size; if it fills up, no lock can be granted ✅[^pg-explicit]. It has room for `max_locks_per_transaction` objects per server process or prepared transaction; the setting is an average, so one transaction can lock more as long as all locks fit, and it does not count row locks ✅[^pg-locks-conf]. The default is 64 up to 18 and 128 from 19 ✅[^pg-rel19][^lab]; 19 also changed how lock space is sized, so that, per its release notes, a setting must be doubled to keep the capacity it had before ✅[^pg-rel19]. Measured in `psql` with one transaction that created tables until the lock table was full: it failed with `53200` "out of shared memory" and the hint `You might need to increase "max_locks_per_transaction".` (without the quotes on 16.13), after 12,872 tables on 16.13, 6,500 on 17.12, 14,904 on 18.3 (all at 64) and 8,700 on 19.0 (at 128) ✅[^lab]. Two re-runs gave the same counts on 17.12, 18.3 and 19.0 and 7,452 on 18.7, while the 16.13 count varied: 12,824–12,872 tables over three runs ✅[^rerun][^rerun2]. Tables are not lock entries: in a transaction of 100 `CREATE TABLE` statements, 16.13 and 18.3 held one lock per table (the new relation), while 17.12, 18.7 and 19.0 held two: the relation and an `object` lock on the table's row type, the composite type in `pg_type` created with the table; all five also held one `object` lock on the schema ✅[^rerun][^rerun2]. The minor release decides this, not the major version: the releases of 2026-08-13, 16.15, 17.11 and 18.6, take a shared lock on any object being depended on ✅[^pg-rel1615][^pg-rel1711][^pg-rel186], and 16.13 and 18.3 are earlier minor releases of their branches. Tables times locks per table puts the limit at about 13,000 lock entries on 16.13 and 17.12 and 14,900 on 18.3 and 18.7 at 64, and about 17,400 on 19.0 at 128 ✅[^lab][^rerun]. So one transaction locked far more objects than the setting's value; the setting was not changed on any one version, so how the count scales with it was not measured.

Weak table locks (`ACCESS SHARE`, `ROW SHARE`, `ROW EXCLUSIVE`) on unshared relations, indexes included, are usually recorded in a small per-backend "fast path" array instead of the shared table. That works only while no strong lock is recorded in the same one of 1,024 partitions of the lock space, which a strong lock on that relation always is; a strong locker first moves matching fast-path entries to the shared table ✅[^src-lmgr]. PostgreSQL 18 improved locking for queries that use many relations ✅[^pg-rel18], and the 19.0 source sizes the per-backend fast-path array from `max_locks_per_transaction` ✅[^src-lock]. Measured with one transaction reading 40 tables: 16 fast-path entries and 24 shared-table entries on 16.13 and 17.12, and 40 fast-path entries on 18.3 and 19.0 ✅[^lab]. `pg_locks.fastpath` shows which is which ✅[^pg-pg-locks].

### 3.9 Locks inside indexes and pages

Page-level locks, mentioned in §2, control access to table pages in the shared buffers ✅[^pg-explicit]. Index types differ: B-tree, GiST and SP-GiST use short page-level locks released after each index row; hash indexes hold bucket-level locks for the whole bucket, so they can deadlock; GIN uses short page locks but one value can cause many index insertions ✅[^pg-idx-locks]. For concurrent applications that index scalar data, the manual recommends B-tree ✅[^pg-idx-locks].

## 4. Worked examples

### 4.1 A schema change that stops readers

PostgreSQL 19.0, 2026-11-30 UTC; times in seconds from the start of the run ✅[^lab]:

| Time | Reader 1 (pid 155) | Migration (pid 156) | Reader 2 (pid 157) |
|---|---|---|---|
| 0.019 | `BEGIN; SELECT count(*) FROM q;` then idle in transaction: holds `ACCESS SHARE` on `q` | | |
| 0.020 | | `ALTER TABLE q ADD COLUMN c int` requests `ACCESS EXCLUSIVE`: waits | |
| 0.322 | | still waiting | `SELECT count(*) FROM q` requests `ACCESS SHARE`: waits behind the migration |
| ≈1.03 | | server log after 1,005 ms of waiting: `still waiting for AccessExclusiveLock ... Wait queue: 156, 157.` | |
| ≈1.33 | | | server log after 1,003 ms of waiting: `still waiting for AccessShareLock ... Wait queue: 156, 157.` |
| 2.032 | `COMMIT` | | |
| 2.035 | | granted; `ALTER` done after 2.015 s | |
| 2.036 | | | granted; `SELECT` done after 1.714 s |

Rerun with `SET lock_timeout = '1s'` in the migration's session: the `ALTER` failed with `55P03` after 1.008 s (1.005–1.007 s on the other versions), and reader 2, which had queued 0.3 s after it, finished at the same moment, while reader 1 still held its lock ✅[^lab]. A schema change on a busy table therefore needs a short `lock_timeout` and a retry. Which migration statements rewrite or scan a table, and their safer forms, are catalogued in [the ORM and migration problem classes](../performance/code-review/problem-classes-orm-and-migrations.md).

### 4.2 Unique keys make the second inserter wait

Inserting a key that an uncommitted transaction has just inserted waits for that transaction ✅[^lab]. Measured on all four versions (times from 19.0): S2's `INSERT` of key `A` waited on S1's transaction ID (`pg_locks`: `transactionid`, `ShareLock`, not granted). When S1 committed, S2 failed with `23505` after 0.406 s; when S1 rolled back, S2's insert succeeded after 0.405 s ✅[^lab]. At READ COMMITTED, `INSERT ... ON CONFLICT` waits the same way, then takes its alternative action; at REPEATABLE READ a conflicting row committed after the snapshot gives `40001` instead ([transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md), §3.4).

### 4.3 Foreign keys and `FOR KEY SHARE`

S1 inserted a child row that references parent `1` and kept its transaction open. With a 300 ms `lock_timeout`, S2 could update the parent's name at once, but `DELETE` of the parent and an `UPDATE` changing its key both failed with `55P03`; `FOR NO KEY UPDATE NOWAIT` on the parent succeeded and `FOR UPDATE NOWAIT` failed ✅[^lab]. That is the pattern of the `FOR KEY SHARE` row in §3.3: deletion, key changes and `FOR UPDATE` blocked, everything else allowed ✅[^pg-explicit], the mode the source calls just strong enough for foreign-key checks ✅[^src-tuplock]. The lock mode was inferred from these outcomes, not read from `pg_locks`.

## 5. Reference & invariants

### 5.1 Settings

| Setting | Default (measured) | Effect | Notes |
|---|---|---|---|
| `lock_timeout` | `0` on 16.13–19.0 ✅[^lab] | Aborts a statement whose lock wait exceeds the limit, per acquisition ✅[^pg-client] | `55P03` |
| `statement_timeout` | `0` ✅[^lab] | Aborts a statement that runs longer than the limit ✅[^pg-client] | `57014` |
| `deadlock_timeout` | `1s` ✅[^lab] | Wait before the deadlock check, and before a `log_lock_waits` line ✅[^pg-locks-conf] | Superuser or `SET` privilege ✅[^pg-locks-conf] |
| `log_lock_waits` | `off` on 16.13–18.3, `on` on 19.0 ✅[^lab] | Logs waits longer than `deadlock_timeout` ✅[^pg-logging] | Default changed in 19 ✅[^pg-rel19] |
| `log_lock_failures` | absent on 16.13 and 17.12, `off` on 18.3 and 19.0 ✅[^lab] | Logs `SELECT ... NOWAIT` failures ✅[^pg-logging] | Added in 18 ✅[^pg-rel18] |
| `max_locks_per_transaction` | `64` on 16.13–18.3, `128` on 19.0 ✅[^lab] | Size of the shared lock table per process ✅[^pg-locks-conf] | Server start only ✅[^pg-locks-conf] |
| `idle_in_transaction_session_timeout` | `0` ✅[^lab] | Ends a session idle inside a transaction, so it cannot hold locks indefinitely ✅[^pg-client] | `25P03` ✅[^lab] |

### 5.2 Errors

| SQLSTATE | Name ✅[^pg-errcodes] | Seen here when |
|---|---|---|
| `55P03` | `lock_not_available` | `NOWAIT` could not lock; `lock_timeout` fired ✅[^lab] |
| `40P01` | `deadlock_detected` | The deadlock check aborted this transaction ✅[^lab] |
| `57014` | `query_canceled` | `statement_timeout` fired ✅[^lab] |
| `25P01` | `no_active_sql_transaction` | `LOCK TABLE` outside a transaction block ✅[^lab] |
| `25P02` | `in_failed_sql_transaction` | Any command after an error in the same transaction block ✅[^lab] |
| `53200` | `out_of_memory` | The shared lock table was full ("out of shared memory") ✅[^lab] |
| `23505` | `unique_violation` | The waiting inserter's key was committed by the other transaction ✅[^lab] |

### 5.3 Invariants

| Invariant | Source |
|---|---|
| Table and row locks last until the transaction ends or rolls back to an earlier savepoint | ✅[^pg-explicit] |
| An error in a transaction block with no savepoint open releases its transaction-level locks before `ROLLBACK`; inside a savepoint only the locks taken since it are released | ✅[^src-xact][^lab][^rerun] |
| A transaction never conflicts with its own locks; a transaction can hold conflicting row locks in different subtransactions | ✅[^pg-explicit] |
| Row locks have no count limit and never block plain reads | ✅[^pg-explicit] |
| A lock request waits behind a conflicting waiting request, not only behind a conflicting holder, unless its session already holds that lock type, or holds a lock that conflicts with the waiting request (then it goes ahead of that waiter, and is granted at once if it conflicts with no held lock and no earlier waiter) | ✅[^src-lmgr][^pg-info][^lab][^rerun] |
| Unless deadlock detection, a timeout, a cancel or the end of the session ends it, a lock wait lasts until the conflicting lock is released | ✅[^pg-explicit] |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconceptions

| Belief | What actually happens |
|---|---|
| "A `SELECT` never waits for a lock." | It waits for `ACCESS EXCLUSIVE`, held or queued ahead of it: 1.714 s in §4.1 ✅[^pg-explicit][^lab] |
| "Row locks block readers." | They block only writers and lockers of the same row ✅[^pg-explicit] |
| "`ROW SHARE` and `ROW EXCLUSIVE` are row locks." | Both are table-level modes; the names are historical ✅[^pg-explicit] |
| "`SELECT FOR UPDATE` stops others from changing the row after I commit." | It only makes them wait until you commit or roll back ✅[^pg-applevel] |
| "Locks stay held until I send `ROLLBACK`." | With no savepoint open, they were gone right after the error, before `ROLLBACK` ✅[^src-xact][^lab]; session-level advisory locks are the exception and survive a rollback ✅[^pg-explicit] |
| "The deadlock victim is the younger (or older) transaction." | Usually the session that ran the deadlock check; not predictable ✅[^src-lmgr][^pg-explicit]. In both measured cases it was the first to wait ✅[^lab] |
| "`max_locks_per_transaction` caps one transaction at that many locks (64 by default up to 18)." | It sizes a shared table; one transaction locked thousands of tables before it was full ✅[^pg-locks-conf][^lab] |
| "Two `CREATE INDEX` builds on one table block each other." | `SHARE` is not self-conflicting ✅[^pg-explicit]; two uncommitted builds held it together ✅[^lab] |

### 6.2 Pitfalls

| Pitfall | Symptom | Fix |
|---|---|---|
| Schema change without `lock_timeout` | Every query on the table queues behind it (§4.1) ✅[^lab] | `SET lock_timeout` in the migration and retry; keep transactions short |
| A transaction left open in the client | `idle in transaction` sessions ✅[^pg-stats] that keep their locks ✅[^pg-client] | `idle_in_transaction_session_timeout` ✅[^pg-client]; commit before slow work |
| Lock upgrade | Two sessions take `FOR SHARE`, then both `UPDATE`: deadlock ✅[^lab] | Take the strongest needed mode first ✅[^pg-explicit] |
| Different lock order in different code paths | `40P01` when two such transactions meet: measured with two ✅[^lab] | One global order; retry `40P01` ✅[^pg-retry] |
| `ORDER BY` with `FOR UPDATE` at READ COMMITTED | Rows can come back out of order after a wait ✅[^pg-select] | Lock in a subquery and sort outside it, at the cost of locking every row the subquery returns ✅[^pg-select] |
| `LIMIT` with `FOR UPDATE` | Locking stops once enough rows are returned ✅[^pg-select]; after a wait the statement can return a different row than the first candidate at READ COMMITTED, or fail with `40001` at REPEATABLE READ (measured in [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.4) | Expect a different row than the first candidate; claim with `SKIP LOCKED` for queues |
| Many tables in one transaction (measured with plain tables) | `53200` "out of shared memory" ✅[^lab] | Raise `max_locks_per_transaction` (restart) ✅[^pg-locks-conf] |
| Hash index under write load | Deadlocks between index operations are possible ✅[^pg-idx-locks] | Prefer B-tree for concurrent scalar data ✅[^pg-idx-locks] |

### 6.3 Trade-offs

| Choice | Gains | Costs |
|---|---|---|
| Wait (default) | Simple; the statement eventually runs | Unbounded waits; queues build behind a blocked strong request ✅[^pg-explicit][^lab] |
| `lock_timeout` | Bounded wait per acquisition | Callers must handle `55P03` and retry ✅[^pg-client] |
| `NOWAIT` | Fails at once | In `SELECT`, only row locks fail fast: the `ROW SHARE` table lock still waits normally ✅[^pg-select] |
| `SKIP LOCKED` | No waiting between consumers | An inconsistent view, unsuitable for general queries ✅[^pg-select] |
| `LOCK TABLE` explicitly | One lock taken up front; with a self-conflicting mode that covers every later need, such as `SHARE ROW EXCLUSIVE` before updating, two such transactions cannot deadlock on an upgrade ✅[^pg-lock-cmd] | Blocks every conflicting session for the whole transaction; a non-self-conflicting mode such as `SHARE` followed by updates can deadlock ✅[^pg-lock-cmd][^pg-explicit] |

## References

- [PostgreSQL: Documentation: 19: 13.3. Explicit Locking](https://www.postgresql.org/docs/19/explicit-locking.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: table and row lock modes, conflict tables, page locks, deadlocks, advisory locks, the shared lock pool. [^pg-explicit]
- [PostgreSQL: Documentation: 19: 13.1. Introduction](https://www.postgresql.org/docs/19/mvcc-intro.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: MVCC, reading never blocks writing. [^pg-mvcc-intro]
- [PostgreSQL: Documentation: 19: 13.2. Transaction Isolation](https://www.postgresql.org/docs/19/transaction-iso.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: predicate locks never block, `SIReadLock`. [^pg-iso]
- [PostgreSQL: Documentation: 19: 13.4. Data Consistency Checks at the Application Level](https://www.postgresql.org/docs/19/applevel-consistency.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: what `SELECT FOR UPDATE` does not guarantee. [^pg-applevel]
- [PostgreSQL: Documentation: 19: 13.5. Serialization Failure Handling](https://www.postgresql.org/docs/19/mvcc-serialization-failure-handling.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: retrying deadlock failures. [^pg-retry]
- [PostgreSQL: Documentation: 19: 13.7. Locking and Indexes](https://www.postgresql.org/docs/19/locking-indexes.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: index locking by index type. [^pg-idx-locks]
- [PostgreSQL: Documentation: 19: LOCK](https://www.postgresql.org/docs/19/sql-lock.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `LOCK TABLE`, `NOWAIT`, no `UNLOCK`, transaction blocks only. [^pg-lock-cmd]
- [PostgreSQL: Documentation: 19: SELECT](https://www.postgresql.org/docs/19/sql-select.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: the locking clause, `NOWAIT`, `SKIP LOCKED`, `LIMIT` and `ORDER BY` caveats. [^pg-select]
- [PostgreSQL: Documentation: 19: 19.11. Client Connection Defaults](https://www.postgresql.org/docs/19/runtime-config-client.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `lock_timeout`, `statement_timeout`, `idle_in_transaction_session_timeout`. [^pg-client]
- [PostgreSQL: Documentation: 19: 19.12. Lock Management](https://www.postgresql.org/docs/19/runtime-config-locks.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `deadlock_timeout`, `max_locks_per_transaction`. [^pg-locks-conf]
- [PostgreSQL: Documentation: 19: 19.8. Error Reporting and Logging](https://www.postgresql.org/docs/19/runtime-config-logging.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `log_lock_waits`, `log_lock_failures`. [^pg-logging]
- [PostgreSQL: Documentation: 19: 53.14. pg_locks](https://www.postgresql.org/docs/19/view-pg-locks.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: what `pg_locks` lists, `fastpath`. [^pg-pg-locks]
- [PostgreSQL: Documentation: 19: 9.28. System Information Functions and Operators](https://www.postgresql.org/docs/19/functions-info.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `pg_blocking_pids`, hard and soft blocks. [^pg-info]
- [PostgreSQL: Documentation: 19: 27.2. The Cumulative Statistics System](https://www.postgresql.org/docs/19/monitoring-stats.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `pg_stat_activity` states, wait event type `Lock` and its events. [^pg-stats]
- [PostgreSQL: Documentation: 19: 67.2. Transactions and Locking](https://www.postgresql.org/docs/19/xact-locking.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: `virtualxid` and `transactionid` in `pg_locks`, row locks recorded in rows. [^pg-xact-locking]
- [PostgreSQL: Documentation: 19: 24.1. Routine Vacuuming](https://www.postgresql.org/docs/19/routine-vacuuming.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: autovacuum interrupted by conflicting locks. [^pg-vacuum]
- [PostgreSQL: Documentation: 19: Appendix A. PostgreSQL Error Codes](https://www.postgresql.org/docs/19/errcodes-appendix.html) — PostgreSQL Global Development Group, PostgreSQL 19 manual, 2026. Rank 1. Backs: SQLSTATE names. [^pg-errcodes]
- [PostgreSQL: Documentation: 18: E.7. Release 18](https://www.postgresql.org/docs/19/release-18.html) — PostgreSQL Global Development Group, release notes (released 2025-09-25), 2025. Rank 1. Backs: `log_lock_failures`, faster locking for many relations. [^pg-rel18]
- [PostgreSQL: Documentation: 18: E.2. Release 18.6](https://www.postgresql.org/docs/18/release-18-6.html) — PostgreSQL Global Development Group, release notes (released 2026-08-13), 2026. Rank 1. Backs: §3.8, a shared lock on any object a new object depends on. [^pg-rel186]
- [PostgreSQL: Documentation: 17: E.2. Release 17.11](https://www.postgresql.org/docs/17/release-17-11.html) — PostgreSQL Global Development Group, release notes (released 2026-08-13), 2026. Rank 1. Backs: §3.8, the same dependency lock in the 17 branch. [^pg-rel1711]
- [PostgreSQL: Documentation: 16: E.2. Release 16.15](https://www.postgresql.org/docs/16/release-16-15.html) — PostgreSQL Global Development Group, release notes (released 2026-08-13), 2026. Rank 1. Backs: §3.8, the same dependency lock in the 16 branch. [^pg-rel1615]
- [PostgreSQL: Documentation: 19: E.1. Release 19](https://www.postgresql.org/docs/19/release-19.html) — PostgreSQL Global Development Group, release notes (released 2026-11-19), 2026. Rank 1. Backs: `REPACK`, `log_lock_waits` on by default, `max_locks_per_transaction` 128. [^pg-rel19]
- [src/backend/storage/lmgr/README at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/README) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: the four lock kinds, fast path, the queue rules, deadlock detection. [^src-lmgr]
- [src/backend/access/heap/README.tuplock at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/access/heap/README.tuplock) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: row locks in the row header, MultiXacts, tuple-lock arbitration, which `UPDATE` takes which mode. [^src-tuplock]
- [src/backend/storage/lmgr/lock.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/lock.c) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: fast-path array sized from `max_locks_per_transaction`. [^src-lock]
- [src/backend/access/transam/xact.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/access/transam/xact.c) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: an error in a transaction block aborts the transaction and releases its locks, then the block waits in `TBLOCK_ABORT` for `ROLLBACK`. [^src-xact]
- Local lab on PostgreSQL 16.13, 17.12, 18.3 and 19.0 (Docker images `postgres:16`, `postgres:17`, `postgres:latest`, `postgres:19`; default settings), 2026-11-30 17:46–18:35 UTC (the window the run's session recorded; the raw output holds no clock times, see the lab README), with the monitoring query and the two `CREATE INDEX` builds repeated on 17.12 and 18.3 on 2026-12-01 00:10 UTC: a Node.js 24.22.1 harness driving several sessions through node-postgres 8.22.0, logging each statement's start, end and SQLSTATE; server log lines read with `docker logs`; the lock-table exhaustion run in `psql`. Scripts, raw output, server-log excerpts and how to rerun them: `../../research/postgresql/concurrency-lab/` (`locks.mjs`, `patterns.mjs`, `extra.mjs`, `verify2.mjs`, `artifact.mjs`, `cidx.mjs`, `tx.mjs`; `out/lock-table-exhaustion.txt`, `out/serverlog-*.txt`). Runs: both conflict tables (`NOWAIT` and 200 ms `lock_timeout`; the `LOCK TABLE ... NOWAIT` message read from the server log), the lock each statement took, two uncommitted `CREATE INDEX` builds on one table, 10,000 locked rows and two row waiters, foreign-key key-share locks, the lock queue with and without `lock_timeout` (also with the monitoring query of §1), a shared advisory request behind a waiting exclusive one, the accounts deadlock and the lock-upgrade deadlock and their reruns with the manual's defences, `NOWAIT` and `SKIP LOCKED`, queue claims by three workers, unique-key waits, savepoint rollback, release of locks on error, `LOCK TABLE` outside a block, `statement_timeout` and `idle_in_transaction_session_timeout`, 40 tables read in one transaction, tables created until the lock table was full, settings shown with `SHOW`. Same results on all four versions except where a version is named; wait times differ by a few milliseconds and are named with their version. The scripts re-ran unchanged on x86-64 (Windows 11 x64, Docker Desktop linux/amd64 engine, `postgres:16.13`, `postgres:17.12`, `postgres:18.3`, `postgres:19.0`, Node.js 24.22.1) on 2026-12-02 between 08:14 and 08:23 UTC: same results, SQLSTATEs, deadlock victims and `pg_locks` rows on all four versions, and the same `log_lock_failures` lines on 18.3 and 19.0; only timing-dependent counts and which worker claimed which job differed. The lock-table exhaustion run was not repeated there (`out-amd64/` and the lab README). They re-ran unchanged once more, natively on Windows 11 x64 (Smart App Control off; EDB Windows x64 builds of 16.13, 17.12, 18.3 and 19.0, started as the user with `initdb` and `pg_ctl` on loopback; Node.js 24.22.1) on 2026-12-02 between 16:48 and 16:59 UTC, on a machine loaded by other jobs: same results, SQLSTATEs, deadlock victims and `pg_locks` rows on all four versions, and the same `log_lock_failures` lines on 18.3 and 19.0; only timing-dependent counts, which worker claimed which job, the row order of two queries sorted by process id, and an extra `ECONNRESET` reported by the client after a timeout ended a session differed (`out-win64/` and the lab README; why the `ECONNRESET` appears: [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.7). Backs: every ✅ marked with this note. [^lab]
- Local review re-run on PostgreSQL 16.13, 17.12, 18.3, 18.7 and 19.0 (Docker images `postgres:16`, `postgres:17`, `postgres:latest`, `postgres:18`, `postgres:19`; default settings), 2026-12-01, with Node.js 24.22.1, node-postgres 8.22.0 and `psql`. The lab's `locks.mjs`, `verify2.mjs`, `extra.mjs` and `cidx.mjs` re-run unchanged on 16.13, 17.12, 18.3 and 19.0, with the same outcomes as [^lab]. The lab's lock-table exhaustion `DO` block on all five versions (12,871, 6,500, 14,904, 7,452 and 8,700 tables), and on each a transaction of 100 `CREATE TABLE` statements followed by a count of its `pg_locks` rows by lock type and mode. On 16.13 and 19.0: a session holding `ACCESS SHARE` from `SELECT count(*)` in an open transaction ran `INSERT` and `CREATE INDEX` on the table while another session's `ALTER TABLE ... ADD COLUMN` waited and a third session's `INSERT` ran under `lock_timeout = '500ms'`; with one session holding `LOCK TABLE ... IN EXCLUSIVE MODE`, another ran `SELECT ... FOR UPDATE NOWAIT` (failed after 706–708 ms on its 700 ms `lock_timeout`) and `LOCK TABLE ... IN ROW SHARE MODE NOWAIT` (failed after 1–2 ms); `LOCK TABLE` before and after a `SAVEPOINT`, then `SELECT 1/0`, and the same inside a PL/pgSQL `EXCEPTION` block, with another session reading both tables under a 300 ms `lock_timeout` before `ROLLBACK TO`; `pg_advisory_lock` taken in a transaction that rolled back, with another session's `pg_try_advisory_lock` afterwards. Backs: Summary, §3.1, §3.4, §3.8, §5.3. [^rerun]
- Local second review re-run on PostgreSQL 16.13, 17.12, 18.3, 18.7 and 19.0 (Docker images `postgres:16`, `postgres:17`, `postgres:latest`, `postgres:18`, `postgres:19`; default settings), 2026-12-01, with `psql` and Node.js 24.22.1 with node-postgres 8.22.0. The lab's lock-table exhaustion `DO` block on all five versions: 12,824, 6,500, 14,904, 7,452 and 8,700 tables. On each, one transaction of 100 `CREATE TABLE` statements, its `pg_locks` rows grouped by lock type, mode and `classid`: `relation` `AccessExclusiveLock` 100 and `object` `pg_namespace` 1 on all five, plus `object` `pg_type` 100 on 17.12, 18.7 and 19.0; on 19.0 the `pg_type` row locked for one new table was its composite row type (`typtype = 'c'`, `typrelid` = that table). On 16.13 and 19.0, with one session holding `LOCK TABLE ... IN EXCLUSIVE MODE`, another session under a 700 ms `lock_timeout`: `SELECT ... FOR UPDATE NOWAIT` and `SELECT ... FOR UPDATE SKIP LOCKED` failed with `55P03` "canceling statement due to lock timeout" after 702–707 ms, `LOCK TABLE ... IN ROW SHARE MODE NOWAIT` with "could not obtain lock on relation" after 1–2 ms; the queue-jump, savepoint and PL/pgSQL `EXCEPTION` checks of [^rerun] repeated with the same outcomes. Backs: §3.6, §3.8. [^rerun2]

## Related

- [advisory-locks.md](advisory-locks.md) — application-chosen locks, the per-acquisition scope of `lock_timeout`, sorting lock identifiers
- [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) — snapshots, isolation levels, serialization failures and retries
- [transactions-and-locks.md](transactions-and-locks.md) — choosing a constraint, a conditional update, a row lock or SERIALIZABLE for a business rule
- [queues-and-events.md](queues-and-events.md) — job claiming with `SKIP LOCKED`, outbox and inbox, `LISTEN`/`NOTIFY`
- [PostgreSQL MVCC and transaction ID wraparound](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md) — row versions, MultiXacts and freezing
- [ORM and migration problem classes](../performance/code-review/problem-classes-orm-and-migrations.md) — the lock each migration statement takes, and safer forms

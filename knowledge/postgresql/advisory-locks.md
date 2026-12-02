---
schema: knowledge-doc/v1
type: concept
topic: postgresql
status: verified
applies-to: ["PostgreSQL 16.13, 17.12, 18.3 and 19.0 (measured 2026-11-30 UTC, re-run 2026-12-01)", "Re-run on x86-64 (linux/amd64): PostgreSQL 16.13, 17.12, 18.3 and 19.0 (2026-12-02)", "Re-run on Windows 11 x64 native (Smart App Control off): PostgreSQL 16.13, 17.12, 18.3 and 19.0, EDB Windows x64 builds (2026-12-02)", "Outer hash-order SELECT: PostgreSQL 17.12 and 18.7, re-run on 16.13, 17.12 and 19.0 (measured 2026-12-01)", "PostgreSQL 17 SELECT evaluation documentation (read 2026-12-01)", "PostgreSQL 19 documentation and source tag REL_19_0 (read 2026-11-30)", "Lock-then-check pattern: explicit transaction at READ COMMITTED, the default isolation level", "Error surface: node-postgres 8.22.0, TypeORM 0.3.31"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [postgresql, advisory-lock, locking, deadlock, lock_timeout, pg_locks, unnest, savepoint, isolation]
---

# PostgreSQL advisory locks for serializing work on keys

## Summary
**TL;DR:** An advisory lock is a lock on an identifier your application chooses (one `bigint`, or a pair of `integer`s); the server's lock manager records who holds it, and another session making a blocking exclusive request for the same identifier, in the same key form and the same database, waits ✅[^1][^2][^3]. Locking the keys first and checking second serializes creation across tables of that database when every writer takes the same identifiers inside an explicit transaction at READ COMMITTED ✅[^16][^21][^22]; taking them in one order, sorted by the identifier, keeps those writers from deadlocking on these advisory locks ✅[^1][^21][^24].
**Use this when:** two requests must not create the same thing at the same time and there is no row yet to lock with `SELECT ... FOR UPDATE` (check-then-insert), or the check spans several tables.
**Not this doc:** row and table lock modes, lock queues and deadlocks in general → [locking-deep-dive.md](locking-deep-dive.md); transactions, MVCC snapshots and isolation levels → [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md); choosing between constraints, conditional updates, row locks and SERIALIZABLE → [transactions-and-locks.md](transactions-and-locks.md) (in Vietnamese); job queues, outbox and inbox → [queues-and-events.md](queues-and-events.md) (in Vietnamese). General reference: the PostgreSQL manual, chapter 13 "Concurrency Control".

## Problem
A "check, then insert" sequence races. Two transactions both check that key `ABC1` is free, both see no row, and both insert. Locking the row you are about to create cannot help: `SELECT ... FOR UPDATE` locks the rows the query retrieves ✅[^1], and that row does not exist yet. A unique constraint keeps a value unique among the rows of one table ✅[^13], so it cannot stop the same key from landing in two different tables. Measured with two flows writing two tables at READ COMMITTED and no constraint or trigger across them: while flow 1 had inserted `ABC1` into its table but not committed, flow 2 checked both tables, saw nothing, and inserted `ABC1` into the other table; both commits succeeded ✅[^16].

## Mental model
**Analogy:** a wall of numbered lockers in one building (one database). The building's caretaker (the lock manager) holds the keys and hands the key of locker `(80259, 1214360990)` to one transaction at a time. The caretaker has no idea that locker stands for order `ABC1`; your code decides that mapping. Anyone who walks past the wall without asking for a key is not stopped, and a locker with the same number in another building is a different locker.

**Artifact:** the lock-then-check sequence of one writer, as the statements its application sends over one connection. In statements 1 and 3, `$1` is the array of keys; in statement 2, `$1` is one identifier returned by statement 1. The application runs statement 2 once per returned row, in the returned order:

```sql
BEGIN ISOLATION LEVEL READ COMMITTED;    -- explicit: the server default can be changed
SET LOCAL lock_timeout = '5s';
-- 1. Keys to lock identifiers: deduplicated, sorted by the identifier itself
SELECT DISTINCT hashtext(k) AS h FROM unnest($1::text[]) AS k ORDER BY h;
-- 2. Sent once per row of statement 1, in that order ($1 = that row's h)
SELECT pg_advisory_xact_lock(80259, $1);
-- 3. Only now: check every table that counts, then write
SELECT count(*) FROM table_a WHERE key = ANY($1::text[]);
SELECT count(*) FROM table_b WHERE key = ANY($1::text[]);
INSERT INTO table_b (key) SELECT unnest($1::text[]);   -- only if both counts were 0
COMMIT;                                  -- releases the locks
```

## How it works
1. **The lock functions.** `pg_advisory_xact_lock(key bigint)` and `pg_advisory_xact_lock(key1 integer, key2 integer)` take an exclusive lock on one identifier, waiting if necessary, and return `void`; the `_shared` variants take a shared lock, and the `pg_try_` variants return `false` instead of waiting ✅[^2]. Every signature takes one identifier, so locking several keys means several calls ✅[^2]. The `xact` variants are transaction-level and the others are session-level, held until an explicit unlock or the end of the session ✅[^1].
2. **What counts as the same lock.** A request waits when another session holds a conflicting lock on the same identifier ✅[^2] in the same database ✅[^3], or asked for one earlier and is still waiting: the lock manager grants a request at once if it conflicts with no held and no waiting request, or if the session already holds that lock type ✅[^25], so a shared request queued behind a waiting exclusive one although only shared locks were held ✅[^24]; a session that already holds a lock conflicting with a waiter's request goes ahead of that waiter ✅[^25] (the general queue rule is in [locking-deep-dive.md](locking-deep-dive.md) §3.4). Measured on 16.13, 17.12, 18.3 and 19.0 ✅[^16][^17][^21][^24]: `EFG2` was granted while `ABC1` was held; the same `(80259, hash)` was granted at once in a second database; the `bigint` key `(80259::bigint << 32) | (hash::bigint & 4294967295)` (the mask keeps a negative hash from filling the high half) was granted while the integer pair `(80259, hash)` was held. The documentation states the rule: the one-`bigint` and two-`integer` key spaces do not overlap ✅[^2]. Inside one session, a further request for a lock it already holds, in the same mode, always succeeds ✅[^1][^25]; an exclusive request from a session holding the shared lock still waited for another session's shared lock ✅[^35]. With the two-integer form the first integer works as a namespace (a fixed number reserved for one feature) and the second identifies the item; `hashtext(text)` returns `integer` on all four measured versions ✅[^15][^21][^24], a 4-byte type ✅[^19].
3. **Where the lock state lives.** Advisory locks and ordinary locks share one shared-memory pool of the server; if it is exhausted, the server cannot grant any lock ✅[^1]. The pool has room for `max_locks_per_transaction` objects per server process or prepared transaction ✅[^10]; the setting's default was 64 on 16.13, 17.12 and 18.3 and 128 on 19.0 ✅[^21][^24], the release that raised it from 64 to 128 and changed how lock space is sized, so that 128 on 19 gives about the capacity 64 gave before ✅[^28] (what one transaction reached before the pool filled is in [locking-deep-dive.md](locking-deep-dive.md) §3.8). `pg_locks` is not a stored table but a view (`relkind = 'v'`) over the function `pg_lock_status()` ✅[^16], listing the locks held by active processes of the whole server ✅[^3]; a session connected to one database saw the advisory locks held in another, tagged by the `database` column ✅[^17]. A two-integer advisory lock shows the first key in `classid`, the second in `objid` and `objsubid = 2` ✅[^3]; `objid` has type `oid`, an unsigned 4-byte integer ✅[^12], so a negative hash such as -311865738 appears as 3983101558 (-311865738 + 2³²) ✅[^16]. The identifier's meaning is defined by the application, not by a table ✅[^1], so one identifier can coordinate cooperating writers of any tables in that database under the Summary's conditions; the measured example used two tables ✅[^22].
4. **When the lock is released.** A transaction-level lock ends with its transaction ✅[^1]; a lock taken after a savepoint is released when the transaction rolls back to that savepoint ✅[^1]. In a top-level transaction block without a savepoint, a statement error released the locks taken earlier before the client sent `ROLLBACK`; this was measured for a lock-timeout error and a division-by-zero error on 16.13, 17.12, 18.3 and 19.0 ✅[^17][^21][^24]; table and row locks behave the same way ([locking-deep-dive.md](locking-deep-dive.md) §3.1). The server's error path for a transaction block aborts the transaction, which releases its locks, and then keeps the block in an aborted state until `ROLLBACK` ✅[^26]. Outside an explicit transaction, each statement is its own transaction: a lock taken in autocommit mode was gone when the statement finished, and `SET LOCAL` only printed a warning ✅[^6][^21][^24].
5. **The isolation level decides whether the check sees the other writer.** At READ COMMITTED a `SELECT` sees data committed before that query began ✅[^14], so a check that runs after the lock is granted sees the rows of the writer that held it ✅[^21][^22]. At REPEATABLE READ the snapshot is taken at the start of the first query or data-modification statement (`SELECT`, `INSERT`, `UPDATE`, `DELETE` or `MERGE`) ✅[^27]; a `SET` or `LOCK TABLE` before it does not take it ([transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.3). In this pattern that statement runs before the lock is granted: the identifier query in the artifact, the lock call itself in the measured run. The later check therefore misses the holder's row: with the waiting writer at REPEATABLE READ, both writers inserted ✅[^21][^24]. With both writers at SERIALIZABLE, one of them failed with "could not serialize access due to read/write dependencies among transactions" ✅[^21][^24]; that level lets concurrent transactions commit only when a serial order with the same effect exists, and the failed one must be retried ✅[^14]. With only the waiting writer at SERIALIZABLE and the other at READ COMMITTED, both inserted ✅[^24]: the guarantee covers a concurrent set of serializable transactions ✅[^14], which is why the manual advises that level for all writes ✅[^27]. The default `default_transaction_isolation` was `read committed` on all four measured versions ✅[^21][^24].
6. **Lock order prevents deadlock, if it is the identifiers' order.** When transaction 1 holds `A` and waits for `B` while transaction 2 holds `B` and waits for `A`, PostgreSQL detects the deadlock and aborts one of them; the manual's remedy is to acquire locks on multiple objects in a consistent order ✅[^1]. The order must be that of the lock identifiers, not of the text keys: `BL0270589` and `BL0333387` both hash to -2072049459, so a transaction locking `[BL0270589, BL0300000]` and one locking `[BL0300000, BL0333387]`, each sorted by text, take the same two identifiers in opposite orders. Measured: "deadlock detected" when sorted by text, both succeeded when sorted by `hashtext` ✅[^21]. A transaction waiting on one identifier holds none of the later ones, because it has not reached them yet ✅[^16][^24]. In the saved lab run on 17.12 ✅[^24] (same outcome on 16.13, 18.3 and 19.0, where T2 waited 2.310–2.313 s; an earlier 17.12 run gave the same order ✅[^16]), T1 held `[ABC1, MNO5, XYZ9]` for about 3 s, T2 asked for `[ABC1, EFG2, FGH3]` and T3 for `[EFG2]`:

   | Time (s from start, 17.12) | T1 | T2 | T3 |
   |---|---|---|---|
   | 0.006 | holds ABC1, MNO5, XYZ9 | | |
   | 0.707 | | starts, waits on ABC1 | |
   | 1.211 | | still waiting | gets EFG2 at once (0.002 s) |
   | 3.020 | commits, locks released | gets ABC1, EFG2, FGH3 (after 2.313 s) | |
7. **The single-statement form and its limits.** Many codebases lock all keys in one statement: `SELECT pg_advisory_xact_lock($1, hashtext(k)) FROM (SELECT UNNEST($2::text[]) AS k ORDER BY 1) sorted_keys`, with `$1` the namespace and `$2` the array of keys. `UNNEST` expands the array into one row per element ✅[^7]; `ORDER BY 1` sorts by the first output column ✅[^8]; the parenthesized subquery is a derived table that may carry an alias such as `sorted_keys` ✅[^9]. For `$2 = {XYZ9,ABC1,MNO5}` (hashes measured on 17.12 ✅[^16]):

   | Step | Rows |
   |---|---|
   | `$2::text[]` | one value: `{XYZ9,ABC1,MNO5}` |
   | `UNNEST(...) AS k` | `XYZ9`, `ABC1`, `MNO5` |
   | `ORDER BY 1` | `ABC1`, `MNO5`, `XYZ9` |
   | outer `SELECT` | `pg_advisory_xact_lock(80259, 1214360990)`, then `(80259, 448166193)`, then `(80259, -311865738)` |

   The outer `SELECT` calls the lock function once per row: the function is volatile (`provolatile = 'v'`, the marking for functions with side effects whose calls must not be optimized away) and parallel-restricted (`'r'`, run only by the leader process) ✅[^11][^17], and the plan was `Subquery Scan` over `Sort` ✅[^16]. Its limits: it sorts by text, not by identifier (point 6), so the single statement itself deadlocked against another one when two keys shared a hash (Edge cases, "Two keys with the same `hashtext`"); and the outer query has no `ORDER BY` of its own, so its row order is formally unspecified ✅[^8], although every measured run came out sorted ✅[^16][^24]. The artifact's client loop has neither limit: it orders identifiers, and a sort chosen explicitly on the query that returns the rows guarantees their order ✅[^8]. A client loop is not mandatory: the outer hash-order SELECT below relies on the evaluation rule of the SELECT reference page; the manual's advisory-lock caution and what was measured follow in that section and in Edge cases.
8. **`lock_timeout` scope.** `lock_timeout` aborts a statement that waits longer than the limit to acquire a lock; the limit applies separately to each lock acquisition and can fire only while waiting for locks; `0`, the default, disables it ✅[^4]. `SET LOCAL` keeps a value until the end of the current transaction, except that rolling back to an earlier savepoint cancels it and a function with its own `SET` option restores the caller's value at exit ✅[^6]. Measured on 16.13, 17.12, 18.3 and 19.0 ✅[^17][^24]:

   | After `SET LOCAL lock_timeout = …` | Limited? | Measured |
   |---|---|---|
   | Each `pg_advisory_xact_lock` call | Yes, each call separately | One statement taking ABC1, then MNO5, with the holders releasing them at about 2.0 s and 4.0 s: total 4.0 s under a 3 s limit, no error, so each wait was about 2.0 s (4.002 s on 16.13–19.0 in the saved lab ✅[^24]; 4.05–4.19 s in a re-run ✅[^33]) |
   | A later `SELECT ... FOR UPDATE` in the same transaction | Yes | Error once the limit was reached |
   | Waiting that is not a lock wait (`pg_sleep`) | No | `pg_sleep(1.5)` finished under a 1 s limit |
   | Another session that did not run the `SET` | No | Waited until the holder committed, without error: 2.51–2.52 s on 16.13–19.0 in the saved lab ✅[^24], 2.53–2.56 s in a re-run ✅[^33] |
   | The same session after `COMMIT` or `ROLLBACK` | No | `SHOW lock_timeout` returned the session's previous value (`0` in these runs) |

   Because the limit counts per acquisition ✅[^4], the advisory waits of one transaction can add up to N × the limit for N identifiers (4.0 s under a 3 s limit for two, above ✅[^24]), unless something ends them sooner: `statement_timeout`, deadlock detection, a cancel, or a client-side timeout.
9. **How a failure surfaces.** A lock timeout fails the statement with SQLSTATE `55P03` ✅[^16], the code named `lock_not_available` ✅[^5]. After that, ordinary commands in the transaction fail with `25P02` ✅[^16] until the transaction ends with `ROLLBACK`, or with `COMMIT`, which then acts as `ROLLBACK` and returns that command tag ✅[^20][^21]; if a savepoint was set before the failed statement, `ROLLBACK TO SAVEPOINT` instead rolls back to it and lets the transaction continue ✅[^23][^21]. With node-postgres 8.22.0 the query promise rejected with a `DatabaseError` whose `code` was `55P03` (with a 1 s limit), and the next query with `25P02`; TypeORM 0.3.31 rejected with a `QueryFailedError` whose `driverError.code` was `55P03` ✅[^18]. A re-run against 16.13, 17.12, 18.3 and 19.0 gave the same classes and codes, after 1,001–1,006 ms ✅[^24] (1,002–1,007 ms in a second re-run ✅[^33]). Only these two client versions were tested; node-postgres 8.23 and TypeORM 1.x were not. `lock_timeout` sets no deadline on the client: with no client timeout configured, both clients waited for the server's error ✅[^18].

### One client query with ordered lock calls

The following is an alternative to statements 1 and 2 in the Mental model,
inside the same explicit transaction. Here `$1` is the namespace and `$2`
is the text-key array:

```sql
SELECT pg_advisory_xact_lock($1, lock_key)
FROM (
  SELECT DISTINCT hashtext(k) AS lock_key
  FROM unnest($2::text[]) AS k
) lock_keys
ORDER BY lock_key;
```

Deduplicate the actual integer identifiers, then sort them in the **outer**
query. PostgreSQL documents that output expressions are effectively evaluated
after sorting and limiting when those expressions are not referenced in
DISTINCT, ORDER BY or GROUP BY; the guarantee dates from 9.6 ✅[^29].
The manual's advisory-lock section still warns that queries with explicit
ordering and `LIMIT` need care, because the order in which SQL expressions
are evaluated decides which locks are taken, and that with `LIMIT` the lock
function may run before the limit applies ✅[^1]; what was measured is in
Edge cases.
The outer query above has no DISTINCT and sorts `lock_key`, not the lock
function's result. `ORDER BY 1` there would instead reference the lock
expression, losing the reason this construction works ✅[^29].
The inner DISTINCT only deduplicates integers, not lock calls.

For this query, hash calculation and ordering precede the lock calls; sorting
does not acquire any locks itself. A plan shown as `Subquery Scan` (lock
expression) above `Unique` above `Sort` above `Function Scan` (unnest) is a
tree, not a top-to-bottom execution timeline. Parent nodes ask their children
for rows; the Sort child prepares ordered integer keys before the parent
evaluates the lock expression for each returned key. In the measured plan,
the data path is unnest/hash -> Sort -> Unique -> lock expression, preserving
the documented output-evaluation condition above.
`Subquery Scan` is the name `EXPLAIN` prints for the `SubqueryScan` plan
node, which scans the rows of a subquery in `FROM`; PostgreSQL often needs
such a node above the subquery's plan to evaluate expressions it cannot push
into the subquery without risking a change in its meaning, and drops the
node when it would only pass rows through ✅[^36]. Here the subquery is
`lock_keys`, and the node evaluates `pg_advisory_xact_lock($1, lock_key)` for
each returned row: `EXPLAIN (VERBOSE)` shows it in that node's `Output:`
line, as `pg_advisory_xact_lock(80259, lock_keys.lock_key)` with `$1` already
bound, while plain `EXPLAIN` prints no `Output:` lines ✅[^30][^36][^37].
Selecting only `lock_key` from the same subquery planned as `Unique` above
`Sort`, with no `Subquery Scan` ✅[^37].

On PostgreSQL 17.12 and 18.7, the plan was Subquery Scan (lock expression)
above Unique above Sort (hash), and controlled interleavings confirmed the
second transaction waited on the first integer rather than taking the
second one out of order. All three corrections (this SELECT, client loop,
server-side PL/pgSQL loop) completed 400/400 natural collision-stress
transactions per version without errors ✅[^30].

For 10 disjoint keys, median-of-three-round p50 transaction latency in
milliseconds was 0.571/0.589 for this SELECT, 2.062/2.104 for a client loop,
and 0.574/0.581 for a server loop (17.12/18.7). p50 means half a round's
observations were at or below that value. Each strategy/workload used four
clients, 256 transactions/client/round and three rotated rounds; transaction
control was included, application work was not. This SELECT needs one
client query for locking; fetching identifiers then locking each needs
eleven for 10 identifiers. The server loop also uses one client query.
These measurements support avoiding unnecessary round trips, not a claim
that one form is universally fastest ✅[^30].

### Output evaluation: logical order versus execution

Think of sorting as arranging work tickets: if an expensive stamp is not
needed to decide ticket order, PostgreSQL can stamp only the selected
tickets. The SQL standard's conceptual order computes output expressions
before DISTINCT, ORDER BY and LIMIT; PostgreSQL's documented delayed
evaluation is an execution guarantee under the conditions above, not a
universal rule for all database engines ✅[^29].

For a scalar, row-dependent output function:

```sql
SELECT id, expensive_function(payload) AS result
FROM events
ORDER BY created_at DESC
LIMIT 10;
```

The function need not be evaluated for rows discarded by the limit; if
the query instead sorts by `result`, its value is needed before sorting.
This can avoid expensive evaluations on discarded rows. It does **not**
mean the server must sort the whole table: a suitable index can supply
ordered rows directly ✅[^29][^32]. Exact calls depend on how many rows are
returned and the expression's properties: fewer rows than the limit mean
fewer calls, and a set-returning function behaves differently (Edge cases).

## Worked example
One run of the artifact's pattern on PostgreSQL 17.12, READ COMMITTED, 2026-12-01, times in seconds from the start of flow A, measured by the client ✅[^33]. Flow A writes `login_req` for keys `{ABC1}` and waits 2 s before `COMMIT`; flow B starts 0.55 s later and writes `nonlogin_req` for keys `{MNO5, ABC1}`. `hashtext('ABC1')` = 1214360990, `hashtext('MNO5')` = 448166193. The same steps ran on 16.13, 18.3 and 19.0, with flow B waiting 1.457–1.464 s for `1214360990` ✅[^33]; an earlier 17.12 run on 2026-11-30 gave the same sequence ✅[^22].

| Time (s) | Flow A | Flow B |
|---|---|---|
| 0.006 | ids `1214360990`; lock granted; check: `existing=0`; `INSERT login_req ABC1` (not committed) | |
| 0.556 | sleeps before `COMMIT` | ids sorted by value: `448166193, 1214360990`; `448166193` granted at once; waits on `1214360990` |
| 2.019 | `COMMIT` returned | `1214360990` granted, after 1.463 s |
| 2.023 | | check: `existing=1`, so `ABC1` is already requested; inserts nothing |
| 2.024 | | `ROLLBACK`, locks released |

`pg_locks` while flow B waited (the same three rows on all four versions):

| objid | granted | session |
|---|---|---|
| 1214360990 | t | A |
| 448166193 | t | B |
| 1214360990 | f | B |

Final rows: `login_req` = `ABC1`, `nonlogin_req` = empty.

## Edge cases

PostgreSQL resolves a detected deadlock by aborting one participating
transaction, but its manual explicitly says which victim is chosen is
difficult to predict and must not be relied on. There is no application
contract that the first, last, oldest or newest transaction is the victim.
For the explicit top-level transactions used here, the application must
handle `40P01` and roll back; a survivor can proceed when the conflicting
locks are released, but is not thereby guaranteed to commit successfully
if another error occurs ✅[^1].

### Exact collision schedule behind the text-order pitfall

On both PostgreSQL 17.12 and 18.7:
`hashtext('BL0270589') = hashtext('BL0333387') = -2072049459` (H1),
while `hashtext('BL0300000') = -592234384` (H2). Text-sorted transaction A
requests `[BL0270589, BL0300000]`, hence H1 then H2; text-sorted B requests
`[BL0300000, BL0333387]`, hence H2 then H1. A holds H1, B holds H2, A
waits on B's H2, and B waits on A's H1. PostgreSQL aborted one transaction
with SQLSTATE `40P01` on each version, using the original SELECT unchanged.
Temporary blocker transactions coordinated arrival only. Without those
blockers, and with `deadlock_timeout` lowered to 100 ms, 200 simultaneous
pairs produced 3 victims/400 transactions on 17.12 and 2/400 on 18.7.
These deliberate collision inputs do not estimate production failure
rates ✅[^30]. A re-run with the same settings reproduced the controlled
deadlock on 16.13, 17.12 and 19.0 and gave 1, 8 and 1 victims/400, so the
count varies ✅[^33].

| Case | What happens | Why |
|---|---|---|
| One flow writes without taking the lock | The race is back: `ABC1` landed in both tables ✅[^16] | The system does not enforce advisory locks; only code that asks for the same identifier waits ✅[^1] |
| The waiting writer runs at REPEATABLE READ | The race is back even with the lock: both writers inserted ✅[^21][^24] | The snapshot was taken by the lock statement, before the holder committed ✅[^14] |
| Both writers run at SERIALIZABLE | One writer fails with a serialization error ✅[^21][^24] | Concurrent serializable transactions may commit only when a serial order with the same effect exists; here none did, so one was rolled back and must be retried ✅[^14] |
| Only the waiting writer runs at SERIALIZABLE, the other at READ COMMITTED | The race is back: both writers inserted ✅[^24] | The serializable checks cover a concurrent set of serializable transactions; a READ COMMITTED writer is outside that set ✅[^14][^27] |
| No explicit transaction (autocommit) | The lock is gone when its statement finishes, and `SET LOCAL` has no effect ✅[^21][^24] | Each statement is its own transaction; `SET LOCAL` outside a transaction block only warns ✅[^6] |
| Lock held longer than `lock_timeout` | `55P03` once the waiter's own limit is reached (a 5 s limit against a 7 s holder failed at 5.0 s), then `25P02` for its next ordinary command ✅[^16][^24] | The limit counts per acquisition, only for a session whose effective `lock_timeout` is non-zero ✅[^4]; a shorter `statement_timeout`, a cancel or a client timeout ends the wait first |
| Error after some identifiers were locked | They were free before `ROLLBACK` arrived (lock-timeout and division-by-zero errors, top-level transaction, 16.13, 17.12, 18.3 and 19.0) ✅[^17][^21][^24] | The underlying transaction was already aborted and its transaction-level locks gone ✅[^24][^26]; only the transaction block stays in the failed state until `ROLLBACK`, or `COMMIT`, which then rolls back ✅[^20] |
| Lock taken inside a savepoint | Released by `ROLLBACK TO SAVEPOINT`; locks taken before the savepoint stay ✅[^1][^17]; after an error inside the savepoint, the transaction is usable again only after `ROLLBACK TO SAVEPOINT` ✅[^21] | Rolling back to a savepoint cancels everything since it, locks included ✅[^1][^23] |
| Same identifier in another database, or in the other key form | Granted at once ✅[^17][^21][^24] | Advisory locks are local to each database ✅[^3]; the `bigint` and two-integer forms are different identifiers |
| Two keys with the same `hashtext` | False contention: `BL0333387` could not be locked while `BL0270589` was held. If keys are sorted by text, two transactions can deadlock; a constructed two-transaction run did ✅[^21], and so did the single-statement form of How it works §7 when pairs of such statements started together: in one sample of 300 rounds (600 statements) per version, with `deadlock_timeout` lowered to 50 ms, 4, 3 and 2 deadlocks on 17.12, 18.3 and 19.0 and none on 16.13 ✅[^24]; two re-runs gave 3 and 9 on 16.13, 10 and 4 on 17.12, 6 and 3 on 18.3, and 10 and 4 on 19.0 ✅[^33][^35]. The count depends on timing (0–9, 4–10, 3–6 and 2–10 over the three samples), and every measured version deadlocked | Both keys map to one identifier; text order and identifier order then disagree (How it works §6) |
| Same identifier requested twice in one session | Granted at once, even while another session waited for it ✅[^24] | A session that already holds an advisory lock gets every further request for it in the same mode at once, even while others wait ✅[^1][^25]; a shared holder's exclusive request still waited for another session's shared lock ✅[^35] |
| Session-level lock used with a connection pool | The lock can outlive the request and travel with the pooled connection. A key locked twice stayed held after one unlock and was free after the second ✅[^33]. Behind a transaction-mode pooler such as PgBouncer, which does not support session-level advisory locks ✅[^34], the unlock can reach another server connection, where `pg_advisory_unlock` returns `false` and the original lock stays held ✅[^1][^2] | Session-level locks stay held until unlocked or the session ends ✅[^1]; repeated session-level requests stack, one unlock per request ✅[^2] |
| Very many identifiers or sessions | The server can run out of lock slots and refuse every lock | Advisory and ordinary locks share one fixed-size pool ✅[^1][^10] |
| Long work while holding the lock (remote calls, file copies) | Waiters for the same identifiers wait that long; those with a non-zero `lock_timeout` fail once their limit is reached | The limit counts per acquisition ✅[^4]; keep remote calls before the lock where possible |
| Output expression contains a set-returning function | It is evaluated after sorting but before limiting, unlike the scalar example above | LIMIT cuts off the function's output rows ✅[^29] |
| Relying on LIMIT to hide a dangerous expression | A constant such as `1/0` can fail during planning even if its branch would not execute | Immutable constant subexpressions can be folded by the planner; LIMIT is not a general error-handling guard ✅[^31] |
| Manual pages disagree on `LIMIT` and lock functions | The advisory-lock section warns that in `SELECT pg_advisory_lock(id) FROM foo WHERE id > 12345 LIMIT 100` the `LIMIT` is not guaranteed to apply before the lock function runs ✅[^1]; the SELECT reference page says output expressions are effectively evaluated after sorting and limiting ✅[^29]. Measured on 19.0 over 100,000 rows with `pg_advisory_xact_lock`: that query, the same with `ORDER BY id DESC`, and an `ORDER BY id LIMIT 100` form forced into a parallel plan each took exactly 100 locks ✅[^33]; repeated on 16.13 and 19.0 with the manual's session-level `pg_advisory_lock`, each again took 100 ✅[^35] | The behaviour followed the SELECT page in these runs; where that is not enough, lock in a client loop or a PL/pgSQL loop, which call the function once per chosen identifier |
| Assuming another database engine evaluates output expressions after sorting and limiting | Not shown here: the cited guarantee is PostgreSQL's, and other engines were not tested | Logical clause order alone does not establish physical evaluation timing in another engine |
| Old text-order and new hash-order writers overlap | Consistent-order reasoning no longer covers the mixed set of writers | Every cooperating writer must acquire the same lock identifiers in the same order ✅[^1] |

## Trade-offs

| Option | Gains | Costs |
|---|---|---|
| Advisory lock per key | Works before any row exists and across several tables of one database ✅[^1][^22] | Every writer must take it inside an explicit transaction at READ COMMITTED (or all writers at SERIALIZABLE, with retries); one identifier order avoids deadlocks among them; not visible in the schema |
| Unique constraint | Enforced by the database for every writer | Applies among the rows of one table ✅[^13], and only when duplicates are always forbidden |
| `SELECT ... FOR UPDATE` on an existing parent row (one row per key, created beforehand) | Ordinary row lock, visible in the schema | Locks only rows the query retrieves ✅[^1], so the parent row must exist before both writers start |
| `SERIALIZABLE` isolation | Every committed serializable transaction behaves as if the transactions had run one after another ✅[^14] | Every participating transaction must run at that level and retry serialization failures ✅[^14] |

## Takeaways
- Take advisory locks inside an explicit transaction with the `xact` variant, at READ COMMITTED, and read the "does it exist?" state only after the lock is held. [rule-candidate]
- Every code path that creates the guarded thing must take the same identifiers with the same namespace and key form, in the same database; one path without it reopens the race. [rule-candidate]
- Deduplicate and sort the lock identifiers (`hashtext(key)`), not the text keys. Use sequential client calls or the outer hash-order SELECT above; do not infer evaluation order from an inner sort alone. [rule-candidate]
- Set `lock_timeout` with `SET LOCAL` inside the transaction: it limits every lock wait in the rest of the transaction, one acquisition at a time, so N identifiers can wait up to N × the limit. Map `55P03` to a "busy, try again" response and roll back.

## Verification status
- Verified: 140 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- [PostgreSQL: Documentation: 19: 13.3. Explicit Locking](https://www.postgresql.org/docs/19/explicit-locking.html) — PostgreSQL Global Development Group, version 19. Backs: §13.3.1 locks and savepoints, §13.3.2 row-level `FOR UPDATE`, §13.3.4 deadlocks, §13.3.5 advisory locks (application-defined meaning, transaction and session level, re-entry in one session, the caution about `LIMIT` and evaluation order) and the shared-memory lock pool. [^1]
- [PostgreSQL: Documentation: 19: 9.29. System Administration Functions](https://www.postgresql.org/docs/19/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS) — PostgreSQL Global Development Group, version 19. Backs: §9.29.10 advisory lock functions: signatures, waiting, `pg_try_` and shared variants, non-overlapping key spaces, stacking of session-level requests, `pg_advisory_unlock` returning `false` for a lock not held. [^2]
- [PostgreSQL: Documentation: 19: 53.14. pg_locks](https://www.postgresql.org/docs/19/view-pg-locks.html) — PostgreSQL Global Development Group, version 19. Backs: columns `classid`, `objid`, `objsubid`, `database`; locks of the whole server; advisory locks local to each database. [^3]
- [PostgreSQL: Documentation: 19: 19.11. Client Connection Defaults](https://www.postgresql.org/docs/19/runtime-config-client.html#GUC-LOCK-TIMEOUT) — PostgreSQL Global Development Group, version 19. Backs: `lock_timeout`. [^4]
- [PostgreSQL: Documentation: 19: Appendix A. PostgreSQL Error Codes](https://www.postgresql.org/docs/19/errcodes-appendix.html) — PostgreSQL Global Development Group, version 19. Backs: `55P03` is `lock_not_available`. [^5]
- [PostgreSQL: Documentation: 19: SET](https://www.postgresql.org/docs/19/sql-set.html) — PostgreSQL Global Development Group, version 19. Backs: `SET LOCAL` scope and its exceptions. [^6]
- [PostgreSQL: Documentation: 19: 9.20. Array Functions and Operators](https://www.postgresql.org/docs/19/functions-array.html) — PostgreSQL Global Development Group, version 19. Backs: `unnest`. [^7]
- [PostgreSQL: Documentation: 19: 7.5. Sorting Rows (ORDER BY)](https://www.postgresql.org/docs/19/queries-order.html) — PostgreSQL Global Development Group, version 19. Backs: `ORDER BY` an output-column number; unspecified order without a sort; order guaranteed only by an explicit sort. [^8]
- [PostgreSQL: Documentation: 19: 7.2. Table Expressions](https://www.postgresql.org/docs/19/queries-table-expressions.html) — PostgreSQL Global Development Group, version 19. Backs: §7.2.1.3 subqueries in `FROM`. [^9]
- [PostgreSQL: Documentation: 19: 19.12. Lock Management](https://www.postgresql.org/docs/19/runtime-config-locks.html) — PostgreSQL Global Development Group, version 19. Backs: `max_locks_per_transaction`. [^10]
- [PostgreSQL: Documentation: 19: 52.39. pg_proc](https://www.postgresql.org/docs/19/catalog-pg-proc.html) — PostgreSQL Global Development Group, version 19. Backs: `provolatile`, `proparallel`. [^11]
- [PostgreSQL: Documentation: 19: 8.19. Object Identifier Types](https://www.postgresql.org/docs/19/datatype-oid.html) — PostgreSQL Global Development Group, version 19. Backs: `oid` is an unsigned four-byte integer. [^12]
- [PostgreSQL: Documentation: 19: 5.5. Constraints](https://www.postgresql.org/docs/19/ddl-constraints.html) — PostgreSQL Global Development Group, version 19. Backs: §5.5.3 unique constraints. [^13]
- [PostgreSQL: Documentation: 19: 13.2. Transaction Isolation](https://www.postgresql.org/docs/19/transaction-iso.html) — PostgreSQL Global Development Group, version 19. Backs: READ COMMITTED and REPEATABLE READ snapshots; serializable behaviour and retries. [^14]
- [src/include/catalog/pg_proc.dat at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/include/catalog/pg_proc.dat) — PostgreSQL source, tag REL_19_0, 2026. Backs: the `hashtext` catalog entry (`prorettype => 'int4'`). [^15]
- Local test on PostgreSQL 17.12 (`postgres:17` Docker image), 2026-11-30 16:33–17:15 UTC: a T1/T2/T3 run with `pg_sleep` and `clock_timestamp()` timings and a `pg_locks` snapshot; two keys held 4 s and 8 s against a 5 s limit; `lock_timeout` against a 7 s holder, a later `FOR UPDATE`, `pg_sleep`, a session without `SET`, and after `COMMIT`/`ROLLBACK`; savepoints; a second database; two flows writing two tables without the lock in one flow; `EXPLAIN`, `pg_class.relkind`, `pg_get_viewdef('pg_locks')`. Backs: Summary, Problem, How it works §2–§3 and §6–§9, Edge cases. [^16]
- Local cross-version check on PostgreSQL 16.13, 17.12 and 19.0 (`postgres:16`, `postgres:17`, `postgres:19`), 2026-11-30 UTC: `hashtext` values, `objsubid`, `provolatile`/`proparallel`, per-acquisition limit (3 s limit, keys held 2 s and 4 s), later `FOR UPDATE`, `pg_sleep`, `SET LOCAL` reset, release on a lock-timeout error before `ROLLBACK`, savepoint release, second database, `pg_locks` seen from another database, a collision pair. Same results on all three. Backs: How it works §2–§4, §7–§8, Edge cases. [^17]
- Local test with node-postgres 8.22.0 and TypeORM 0.3.31 against PostgreSQL 17.12, 2026-11-30 UTC: a `pg` `Client` and a TypeORM `QueryRunner` transaction each waiting on a held advisory lock with a 1 s `lock_timeout`, no client timeout configured. Backs: How it works §9. [^18]
- [PostgreSQL: Documentation: 19: 8.1. Numeric Types](https://www.postgresql.org/docs/19/datatype-numeric.html) — PostgreSQL Global Development Group, version 19. Backs: `integer` is 4 bytes. [^19]
- [PostgreSQL: Documentation: 19: COMMIT](https://www.postgresql.org/docs/19/sql-commit.html) — PostgreSQL Global Development Group, version 19. Backs: `COMMIT` of an aborted transaction acts as `ROLLBACK`. [^20]
- Local review check on PostgreSQL 16.13, 17.12 and 19.0, 2026-11-30 UTC: two flows writing two tables under one lock at READ COMMITTED, REPEATABLE READ and SERIALIZABLE; a `hashtext` collision locked in text order and in identifier order; `SET LOCAL` and an advisory lock in autocommit mode; a `bigint` key against a held integer pair; `COMMIT` and `ROLLBACK TO SAVEPOINT` after an error; release on a division-by-zero error before `ROLLBACK`; `hashtext` return type; default `max_locks_per_transaction`, `max_connections`, `default_transaction_isolation`. Backs: Summary, How it works §2–§6, §9, Edge cases. [^21]
- Local worked-example run on PostgreSQL 17.12, 2026-11-30 17:33 UTC: the artifact's sequence for two flows and two tables, with `clock_timestamp()` at each step and a `pg_locks` snapshot. Backs: Summary, How it works §3 and §5, Worked example, Trade-offs. [^22]
- [PostgreSQL: Documentation: 19: ROLLBACK TO SAVEPOINT](https://www.postgresql.org/docs/19/sql-rollback-to.html) — PostgreSQL Global Development Group, version 19. Backs: rolling back to a savepoint and continuing. [^23]
- Local re-verification on PostgreSQL 16.13, 17.12, 18.3 and 19.0 (`postgres:16`, `postgres:17`, `postgres:latest`, `postgres:19` Docker images), 2026-11-30 17:46–18:20 UTC: one Node.js 24.22.1 harness driving several sessions through node-postgres 8.22.0. Checked: `hashtext` values and return type, catalog flags and plan, `objsubid`, the T1/T2/T3 run, per-acquisition limit (3 s limit, holders released at 2 s and 4 s) and a 5 s limit against a longer hold, `lock_timeout` scope, release on lock-timeout and division-by-zero errors (advisory, table and row locks), savepoints, autocommit, a second database, the `bigint` key form against a held integer pair, a shared request behind a waiting exclusive one, two flows at READ COMMITTED, REPEATABLE READ, SERIALIZABLE and mixed levels, the collision pair locked in text order, in identifier order and in 300 rounds of two simultaneous single-statement locks (`deadlock_timeout` 50 ms), a repeated request in one session, the node-postgres and TypeORM 0.3.31 error surface. Same results on all four except the deadlock counts of the 300 rounds and the default `max_locks_per_transaction`. Scripts, raw output and how to rerun them: `../../research/postgresql/concurrency-lab/` (`advisory.mjs`, `verify2.mjs`, `driver.mjs`, `tx.mjs`). The same four scripts re-ran unchanged on x86-64 (Windows 11 x64, Docker Desktop linux/amd64 engine, `postgres:16.13`, `postgres:17.12`, `postgres:18.3`, `postgres:19.0`, Node.js 24.22.1) on 2026-12-02 between 08:14 and 08:23 UTC, on a machine loaded by other jobs: same results, SQLSTATEs and lock rows on all four versions; only the deadlock counts of the 300 rounds differed: every version deadlocked again, more often than in the arm64 samples; the counts are listed in the lab README and were not taken as a measurement (`out-amd64/`). They re-ran unchanged once more, natively on Windows 11 x64 (Smart App Control off; EDB Windows x64 builds of 16.13, 17.12, 18.3 and 19.0, started as the user with `initdb` and `pg_ctl` on loopback; Node.js 24.22.1) on 2026-12-02 between 16:48 and 16:59 UTC, on a machine loaded by other jobs: same results, SQLSTATEs and lock rows on all four versions; every version deadlocked again in the 300 rounds, with counts listed in the lab README and not taken as a measurement (`out-win64/`). Backs: Summary, How it works §2–§9, Edge cases. [^24]
- [src/backend/storage/lmgr/README at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/storage/lmgr/README) — PostgreSQL source, tag REL_19_0, 2026. Backs: How it works §2, Edge cases (a lock request is granted at once if it conflicts with no held and no waiting request, or if the process already holds that lock type; a process holding a lock that conflicts with a waiter's request is inserted ahead of that waiter). [^25]
- [src/backend/access/transam/xact.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/access/transam/xact.c) — PostgreSQL source, tag REL_19_0, 2026. Backs: How it works §4, Edge cases (`AbortCurrentTransactionInternal` calls `AbortTransaction`, which releases the locks, and leaves a failed transaction block in `TBLOCK_ABORT` until `ROLLBACK`). [^26]
- [PostgreSQL: Documentation: 19: 13.4. Data Consistency Checks at the Application Level](https://www.postgresql.org/docs/19/applevel-consistency.html) — PostgreSQL Global Development Group, version 19. Backs: How it works §5, Edge cases (§13.4.1: serializable for all writes; §13.4.2: the statements that freeze a REPEATABLE READ snapshot). [^27]
- [PostgreSQL: Documentation: 19: E.1. Release 19](https://www.postgresql.org/docs/19/release-19.html) — PostgreSQL Global Development Group, version 19. Backs: How it works §3 (default of `max_locks_per_transaction` changed from 64 to 128). [^28]
- [PostgreSQL 17 SELECT: output expressions](https://www.postgresql.org/docs/17/sql-select.html#SQL-SELECT-LIST) — PostgreSQL Global Development Group, version 17, checked 2026-12-01. Backs: outer hash-order SELECT, logical versus physical evaluation, conditions on DISTINCT/ORDER BY/GROUP BY, set-returning exception, pre-9.6 limitation. [^29]
- Local OrbStack 2.2.5 / Docker 29.8.2 ARM64 experiment, 2026-12-01, PostgreSQL 17.12 and 18.7, 2 CPUs / 768 MiB per disposable container, Node.js 24.22.1 / pg 8.22.0. Server started with `deadlock_timeout` 100 ms. Script `../../research/postgresql/concurrency-lab/advisory-order-proof.cjs`; raw reports `../../research/postgresql/concurrency-lab/out/advisory-order-pg17.json` and `advisory-order-pg18.json`; instructions in that lab's README. Backs: exact unmodified-query deadlock schedule, three corrected ordering strategies, natural collision stress, EXPLAIN and rotated benchmarks. [^30]
- [PostgreSQL 17: expression evaluation rules](https://www.postgresql.org/docs/17/sql-expressions.html#SYNTAX-EXPRESS-EVAL) — PostgreSQL Global Development Group, version 17, checked 2026-12-01. Backs: immutable constant folding, planning-time division-by-zero and limits of CASE as an error guard. [^31]
- [PostgreSQL 17: indexes and ORDER BY](https://www.postgresql.org/docs/17/indexes-ordering.html) — PostgreSQL Global Development Group, version 17. Backs: an index can supply ORDER BY output directly, particularly with LIMIT. [^32]
- Local review re-run, 2026-12-01, Docker images `postgres:16` (16.13), `postgres:17` (17.12), `postgres:latest` (18.3) and `postgres:19` (19.0), default settings unless noted, Node.js 24.22.1 with node-postgres 8.22.0 and TypeORM 0.3.31. The lab's `advisory.mjs`, `verify2.mjs` and `driver.mjs` re-run unchanged on all four versions: same outcomes as [^24]; two keys under a 3 s limit 4.05–4.19 s; the session without the `SET` 2.53–2.56 s; driver errors after 1,002–1,007 ms; 300-round collision deadlocks 3, 10, 6 and 10 on 16.13, 17.12, 18.3 and 19.0. `advisory-order-proof.cjs` re-run on 16.13, 17.12 and 19.0 with `deadlock_timeout` 100 ms: controlled schedule `40P01` on all three; natural stress 1, 8 and 1 victims/400 with the original SQL and none with the three corrections; plan Subquery Scan, Unique, Sort. The artifact's two-flow sequence on all four versions (flow A `{ABC1}` holding its lock 2 s before `COMMIT`, flow B `{MNO5, ABC1}` starting 0.55 s later, client-side timings, a `pg_locks` snapshot while B waited). On 19.0, a 100,000-row table `foo(id int)`: `SELECT pg_advisory_xact_lock(id) FROM foo WHERE id > 12345 LIMIT 100`, the same with `ORDER BY id DESC`, and `... ORDER BY id LIMIT 100` with parallel costs set to 0 (plan: Limit over Gather Merge), each followed by a count of the session's advisory rows in `pg_locks`. On 16.13 and 19.0, `pg_advisory_lock(99)` taken twice in one transaction, then `ROLLBACK`, then one and two `pg_advisory_unlock(99)` calls, with another session's `pg_try_advisory_lock(99)` after each step. Backs: How it works §8 and §9, Worked example, Edge cases. [^33]
- [PgBouncer features](https://www.pgbouncer.org/features.html) — PgBouncer project, living. Backs: Edge cases (session-level advisory locks are not supported in transaction pooling mode). [^34]
- Local second review re-run, 2026-12-01, Docker images `postgres:16` (16.13), `postgres:17` (17.12), `postgres:latest` (18.3) and `postgres:19` (19.0), default settings unless noted, Node.js 24.22.1 with node-postgres 8.22.0 and TypeORM 0.3.31, and `psql`. The lab's `advisory.mjs` and `driver.mjs` re-run unchanged on all four versions: same outcomes as [^24]; 300-round collision deadlocks (`deadlock_timeout` 50 ms) 9, 4, 3 and 4 on 16.13, 17.12, 18.3 and 19.0. On 16.13 and 19.0: two sessions each holding `pg_advisory_lock_shared(5)`, then the first asking for `pg_advisory_lock(5)` under a 500 ms `lock_timeout` (`55P03` after 505 ms) and for `pg_advisory_lock_shared(5)` again (granted in 1–2 ms); over a 100,000-row table `foo(id int)`, `SELECT pg_advisory_lock(id) FROM foo WHERE id > 12345 LIMIT 100`, the same with `ORDER BY id DESC`, and `... ORDER BY id LIMIT 100` with parallel costs set to 0 (plan: Limit over Gather Merge), each followed by a count of the session's advisory rows in `pg_locks` (100 each). Backs: How it works §2, Edge cases. [^35]
- [src/include/nodes/plannodes.h at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/include/nodes/plannodes.h), [src/backend/commands/explain.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/commands/explain.c) and [src/backend/optimizer/plan/setrefs.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/optimizer/plan/setrefs.c) — PostgreSQL source, tag REL_19_0, 2026; the `SubqueryScan` comment and the `Subquery Scan` name are the same in REL_17_12. Backs: One client query with ordered lock calls (what a `Subquery Scan` node is for, `explain.c` mapping `T_SubqueryScan` to `Subquery Scan` and printing `Output:` only under `VERBOSE`, `setrefs.c` removing a trivial `SubqueryScan`). [^36]
- Local review re-run, 2026-12-02, Docker image `postgres:19` (19.0), default settings, `psql`: `PREPARE q(int, text[])` of the outer hash-order SELECT above, then `EXPLAIN (COSTS OFF) EXECUTE q(80259, '{XYZ9,ABC1,MNO5}')` (plan: Subquery Scan on lock_keys, Unique, Sort, Function Scan on unnest; no `Output:` lines) and the same with `VERBOSE` (`Output: pg_advisory_xact_lock(80259, lock_keys.lock_key), lock_keys.lock_key` on the Subquery Scan); and `EXPLAIN (VERBOSE, COSTS OFF) SELECT lock_key FROM (SELECT DISTINCT hashtext(k) AS lock_key FROM unnest('{a,b}'::text[]) AS k) lock_keys ORDER BY lock_key` (plan: Unique, Sort, Function Scan; no Subquery Scan). Backs: One client query with ordered lock calls. [^37]

## Related
- [locking-deep-dive.md](locking-deep-dive.md) — every table and row lock mode, the wait queue, deadlocks and lock monitoring
- [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) — snapshots and isolation levels, the reason REPEATABLE READ breaks this pattern
- [transactions-and-locks.md](transactions-and-locks.md) (in Vietnamese) — choosing the smallest mechanism that protects a rule: constraint, conditional update, row lock or SERIALIZABLE
- [queues-and-events.md](queues-and-events.md) (in Vietnamese) — job claiming with `SKIP LOCKED`, outbox and inbox
- `concurrency/shared-state-and-data-races.md` — the same "serialize access to shared state" idea inside one process
- `web-apis/http-error-mapping.md` — choosing the status code for a "busy, try again" failure

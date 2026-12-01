# Review: pg-locks (advisory-locks.md, locking-deep-dive.md)

Files: `knowledge/postgresql/advisory-locks.md` (ADV), `knowledge/postgresql/locking-deep-dive.md` (LDD). Lab: `research/postgresql/concurrency-lab/`.

## Findings (most severe first)

**F1** · LDD:223 (also ADV:43 cross-ref) · **error** · confidence high
- **Claim:** "failed with `53200` ... after 12,872 tables on 16.13, 6,500 on 17.12, 14,904 on 18.3 (all at 64) and 8,700 on 19.0 (at 128) ... at the same setting the count varied by version"
- **What is true:** The count is of *tables*, not of locked objects. On 17.12, 18.7 and 19.0 each `CREATE TABLE` holds 2 lock entries (relation `AccessExclusiveLock` + an `object` `AccessShareLock` on the object it depends on). On 16.13 and 18.3 it holds 1. Counted as lock entries, the capacity at 64 is about the same on 16.13 and 17.12 (~12.9k vs ~13.0k), and 18.3 = 18.7 (~14.9k). 19.0 at 128 gives ~17.4k. So the 2x "variation by version" comes from a minor-release change in what `CREATE TABLE` locks, not from the lock table. On today's 18.x (18.7) the same DO block stops at 7,452 tables, half of the 14,904 quoted for 18.3.
- **Evidence:**
  - In one transaction of 100 `CREATE TABLE`s, `pg_locks` for the backend showed: 16.13 `relation AccessExclusiveLock 100, object 1`; 18.3 the same; 17.12, 18.7 and 19.0 `object AccessShareLock 101, relation AccessExclusiveLock 100`.
  - Re-running the exact DO block from `out/lock-table-exhaustion.txt` gave 16.13 12,871; 17.12 6,500; 18.3 14,904; 18.7 7,452; 19.0 8,700 tables.
  - 18.6 release notes (https://www.postgresql.org/docs/18/release-18-6.html): "Prevent creation of dangling object dependencies by acquiring a shared lock on any object being depended on".
- **Suggested fix:** "Measured in `psql` with one transaction that created tables until the lock table was full: `53200` after 12,872 tables on 16.13, 6,500 on 17.12, 14,904 on 18.3 (7,452 on 18.7) at 64 and 8,700 on 19.0 at 128. Since 17.x/18.6, each `CREATE TABLE` holds two lock entries instead of one (it also locks the object it depends on), so these are about 13,000, 13,000, 14,900 and 17,400 lock entries. One transaction therefore held far more locks than the setting's value."

**F2** · ADV:64, ADV:93–100, ADV:200, ADV:216 · **gap** · confidence medium
- **Claim:** "the outer hash-order SELECT below is another documented way to enforce this order". The only source cited is the SELECT-list paragraph ([^29]).
- **What is true:** §13.3.5 of the manual, which ADV already cites as [^1], still warns about exactly this kind of query. It says that with "explicit ordering and `LIMIT` clauses, care must be taken to control the locks acquired because of the order in which SQL expressions are evaluated", and, about `SELECT pg_advisory_lock(id) FROM foo WHERE id > 12345 LIMIT 100`, that "the `LIMIT` is not guaranteed to be applied before the locking function is executed". The SELECT page (17 and 19, same wording) says output expressions are "effectively" evaluated after sorting and limiting. ADV never mentions the §13.3.5 caution. Its LIMIT edge-case row (ADV:200) cites the CASE/constant-folding page instead.
- **Evidence:**
  - https://www.postgresql.org/docs/19/explicit-locking.html#ADVISORY-LOCKS (quoted above).
  - https://www.postgresql.org/docs/19/sql-select.html#SQL-SELECT-LIST: "PostgreSQL will effectively evaluate output expressions after sorting and limiting, so long as those expressions are not referenced in DISTINCT, ORDER BY or GROUP BY".
  - My run on 19.0 found the behaviour safe: `LIMIT 100` with no ORDER BY, `ORDER BY id DESC LIMIT 100`, and a forced parallel plan (lock evaluated at Gather Merge) each took exactly 100 advisory locks. The re-run proof also kept hash order on 16.13, 17.12 and 19.0.
- **Suggested fix:** Add after ADV:96: "§13.3.5 of the same manual still warns that with ORDER BY and LIMIT the lock function may run before LIMIT applies; the SELECT reference page, newer (9.6), guarantees evaluation after sorting for expressions not used in DISTINCT/ORDER BY/GROUP BY, and runs on 16.13–19.0 matched it. Where that tension is unacceptable, use the client loop or the PL/pgSQL loop." Cite §13.3.5 in the LIMIT edge-case row.

**F3** · LDD:165, LDD:292 (§5.3 invariant), ADV:43 · **gap** (scope too narrow) · confidence high
- **Claim:** "A request is granted at once if it conflicts with no held lock and no waiting request, or if the session already holds the same lock type." and "A lock request waits behind a conflicting waiting request ... unless its session already holds that lock type".
- **What is true:** The exception is wider. A session that already holds *any* lock on the object that conflicts with a waiter's request is inserted ahead of that waiter. If its request conflicts with nothing ahead of that point, it is granted at once, even in a different mode. LDD rule 2 (L166) mentions the queue jump but not the immediate grant. The §5.3 invariant and the §1/§4.1 "every new query waits" framing omit it.
- **Evidence:**
  - `src/backend/storage/lmgr/README` (REL_19_0): a waiter that already holds a lock conflicting with an earlier waiter's request is inserted just ahead of the first such waiter, and if the request conflicts with nothing before that point it is granted without waiting.
  - My run (scripts/queuejump.mjs) on 16.13 and 19.0. S1 `BEGIN; SELECT count(*) FROM qj`, then S2 `ALTER TABLE qj ADD COLUMN c int` waits. S3 `INSERT` hit `55P03` after 505 ms. S1 `INSERT` (RowExclusive) was granted in 2 ms and S1 `CREATE INDEX` (Share) in 5–7 ms. `pg_locks` showed S2's `AccessExclusiveLock granted=false` throughout.
- **Suggested fix (LDD §5.3):** "A lock request waits behind a conflicting waiting request, not only behind a conflicting holder, unless its session already holds the same lock, or holds a lock that conflicts with that waiter's request (then it goes ahead of the waiter and is granted if nothing ahead conflicts)."

**F4** · LDD:16 (TL;DR) · **gap** (over-broad) · confidence high
- **Claim:** "`NOWAIT` does not wait at all and fails with `55P03` at once"
- **What is true:** That holds for `LOCK TABLE ... NOWAIT` and for row locks. `SELECT ... FOR UPDATE NOWAIT` (and `SKIP LOCKED`) still waits for its `ROW SHARE` table lock. LDD's own §3.6 and §6.3 say this, so the TL;DR contradicts the body.
- **Evidence:**
  - Manual: "NOWAIT and SKIP LOCKED apply only to the row-level lock(s) — the required ROW SHARE table-level lock is still taken in the ordinary way".
  - My run on 16.13 and 19.0 with S1 holding `LOCK TABLE nw IN EXCLUSIVE MODE` and S2 at `lock_timeout = 700ms`:
    - `SELECT * FROM nw FOR UPDATE NOWAIT` gave `55P03 canceling statement due to lock timeout` after 706–708 ms.
    - `LOCK TABLE nw IN ROW SHARE MODE NOWAIT` gave `55P03 could not obtain lock on relation "nw"` after 1–2 ms.
- **Suggested fix:** "`NOWAIT` fails with `55P03` at once instead of waiting for a row lock or for `LOCK TABLE`; a `SELECT ... FOR UPDATE NOWAIT` still waits for its table-level lock."

**F5** · LDD:114 vs `knowledge/performance/code-review/problem-classes-orm-and-migrations.md:114` · **gap** (cross-doc contradiction) · confidence high
- **Claim (other doc):** "No PostgreSQL 19 page read today states that a waiting `ACCESS EXCLUSIVE` request blocks later readers".
- **Conflict:** LDD §3.4 and §4.1 state it and measure it on 16.13–19.0. My re-run matches: reader 2 waited 1.716–1.720 s and `pg_blocking_pids` = the ALTER's pid. functions-info (`pg_blocking_pids`, "soft block") and the lmgr README support it.
- **Suggested fix:** As T-68 says: rewrite that note in problem-classes to cite functions-info and the lmgr README, and link LDD §4.1.

**F6** · ADV:196 · **gap** (missing conditions) · confidence high
- **Claim:** "Session-level lock used with a connection pool | The lock can outlive the request and travel with the pooled connection".
- **What is true:** Two points are missing.
  - Session-level requests stack: N acquisitions need N unlocks.
  - Under PgBouncer transaction pooling, session-level advisory locks are unsupported: the unlock can reach a different server connection, where it returns `false` with a warning and the lock stays held. `xact` locks are unaffected.
- **Evidence:**
  - functions-admin §9.29.10: "Multiple session-level lock requests stack, so that if the same resource identifier is locked three times there must then be three unlock requests".
  - https://www.pgbouncer.org/features.html: "Session-level advisory locks | Yes | Never".
  - My run on 16.13 and 19.0: lock(99) twice in a transaction, then ROLLBACK; the other session's try = false; after one unlock, try = false; after two unlocks, true; a third unlock returned `false`.
- **Suggested fix:** "Session-level locks stack (each acquisition needs its own unlock) and are not supported by PgBouncer transaction pooling, where the unlock may run on another server connection; use the `xact` variant behind a transaction pool."

**F7** · ADV:47–54, ADV:69, ADV:72, ADV:76, ADV:147–165 · **gap** (evidence not reproducible) · confidence medium
- **Claim:** Several numbers rest on runs [^16], [^17], [^18], [^21] and [^22] that have no saved script or output in the lab:
  - "total wait 3.7 s"
  - "3.5 s + 4.0 s = 7.5 s"
  - "Waited 5.5 s"
  - "after 1,006 ms" for [^18]
  - the T1/T2/T3 timestamps (16:33:22.945 …)
  - the worked-example timestamps (17:33:56.668 …) and its pids 104/110
- **What is true:** The lab README says `advisory.mjs` covers [^24] only. Its saved and re-run outputs show different values: 4.0 s for two keys under a 3 s limit; 2.5 s for the session without the SET; 1,002–1,006 ms for the drivers. The outcomes agree; the quoted numbers cannot be reproduced from the repo.
- **Evidence:** `out/advisory-17.txt` `W lock [MNO5,ABC1] ... (4.002s)` and `O-no-SET ... (2.515s)`; my re-run 4.049–4.186 s and 2.529–2.557 s.
- **Suggested fix:** Quote the saved-lab values (or mark the [^16]/[^17]/[^21]/[^22] numbers "from an unsaved run"), and add the worked-example and T1/T2/T3 scripts to the lab.

**F8** · ADV:194 · **nit** (data point superseded) · confidence high
- **Claim:** "4, 3 and 2 deadlocks on 17.12, 18.3 and 19.0 and none on 16.13". The doc already hedges this.
- **What is true:** The saved outputs match: 16 `{"ok":600}`, 17 4, 18 3, 19 2. A re-run deadlocked on 16.13 too: 3/600 (17.12 10, 18.3 6, 19.0 10). `advisory-order-proof.cjs` gave 1/400 natural deadlocks on 16.13 and reproduced the controlled `40P01` there.
- **Suggested fix:** "...in one sample 4, 3 and 2 deadlocks on 17.12, 18.3 and 19.0 and none on 16.13; a re-run gave 3 on 16.13, so every measured version deadlocks."

**F9** · ADV:177–181 and [^30] · **nit** (missing setting) · confidence high
- **Claim:** "200 simultaneous pairs produced 3 victims/400 transactions on 17.12 and 2/400 on 18.7".
- **What is true:** Measured with `deadlock_timeout = 100ms`, not the default 1 s. The JSON `environment.deadlock_timeout = '100ms'`; the README asks for a server started with `deadlock_timeout=100ms`. The 300-round counts in ADV:194 do state their 50 ms.
- **Suggested fix:** "...with `deadlock_timeout` lowered to 100 ms, 200 simultaneous pairs produced ..."

**F10** · LDD:201 · **nit** (missing condition) · confidence high
- **Claim:** "Setting `lock_timeout` to `statement_timeout` or more is pointless, because the statement timeout fires first"
- **What is true:** The manual adds "if `statement_timeout` is nonzero"; the default 0 disables it. `postgresql/operations-and-migrations.md:32` states the condition correctly ("Khi cả hai timeout đều dương").
- **Suggested fix:** "When `statement_timeout` is non-zero, setting `lock_timeout` to it or more is pointless, because the statement timeout fires first."

**F11** · LDD:225 · **nit** (misattributed version) · confidence high
- **Claim:** "the 19.0 source sizes the per-backend fast-path array from `max_locks_per_transaction`"
- **What is true:** The same `InitializeFastPathLocks` sizing ("Based on the max_locks_per_transaction GUC") is in REL_18_0. It is the PG 18 change, and the doc's own 18.3 measurement (40 fast-path entries) shows it.
- **Suggested fix:** "since PostgreSQL 18 the per-backend fast-path array is sized from `max_locks_per_transaction` (16 slots before)".

**F12** · ADV:76 · **nit** (incomplete API surface) · confidence high
- **Claim:** "TypeORM 0.3.31 rejected with a `QueryFailedError` whose `driverError.code` was `55P03`"
- **What is true:** `QueryFailedError` copies the driver error's own properties onto itself (`node_modules/typeorm/error/QueryFailedError.js`: `const { name: _, ...otherProperties } = driverError; ObjectUtils.assign(this, ...)`). So `err.code` is `55P03` too. Saved `out/driver-*.txt` and my re-run both print `e.code=55P03`.
- **Suggested fix:** "...a `QueryFailedError` whose `code` (copied from `driverError.code`) was `55P03`".

**F13** · ADV:43, ADV:216 · **nit** · confidence medium
- **Claim:** `hashtext(key)` is recommended as the identifier (rule-candidate).
- **What is true:** `hashtext` is an internal catalog function, not documented in the function chapters of the 19 manual (in the docs site search it appears only on bloom.html). Its values are not promised to stay the same across major versions. That is harmless for transaction-lived locks only if every writer computes it on the same server.
- **Suggested fix:** "`hashtext` is an internal, undocumented function; compute it in SQL on the same server for every writer, or use a documented hash if identifiers are computed elsewhere."

**F14** · ADV:43 · **nit** · confidence high
- **Claim:** "the `bigint` key `(80259 << 32) | hash`".
- **What is true:** For a negative hash, `| hash::bigint` sign-extends and corrupts the high half. The lab masks it: `(hashtext('ABC1')::bigint & 4294967295)` in `verify2.mjs`.
- **Suggested fix:** "the `bigint` key `(80259::bigint << 32) | (hash::bigint & 4294967295)`".

**F15** · ADV:76, ADV:143–144, ADV:201–202 · **nit** (KB-7 chat leftovers) · confidence medium
- Text that answers a chat rather than standing alone:
  - "These are the versions the tested application pins" (which application?).
  - '"always exactly 10 calls" is too broad (see Edge cases)': no edge-case row discusses "10 calls".
  - The row "Claiming this is a universal SQL/SQL Server rule".
  - "Old text-order and new hash-order writers" (assumes a migration in some codebase).
  - Also: [^29], [^31] and [^32] cite PG 17 pages while every other reference is 19; the wording is identical on 19.
- **Suggested fix:** Drop or generalise these: "Only node-postgres 8.22.0 and TypeORM 0.3.31 were tested." Delete the SQL Server row. Replace the "10 calls" sentence with "the number of calls depends on how many rows are returned". Point [^29] at /docs/19/.

**F16** · ADV:20, ADV:207–211 · **nit** (trade-off missing) · confidence low
- **Claim:** "A unique constraint ... cannot stop the same key from landing in two different tables".
- **What is true:** True of a constraint on those two tables. The usual constraint-based alternative, a shared key-registry table with a UNIQUE constraint that every writer inserts into (`ON CONFLICT DO NOTHING`), is not listed in Trade-offs.
- **Suggested fix:** Add a Trade-offs row: "Key-registry table with UNIQUE | Enforced for every writer that inserts into it, works before the target rows exist | One extra table and insert per key; every writer must use it."

## Checked and correct

### locking-deep-dive.md (about 95 of ~100 ✅ claims checked)

**Re-run** `locks.mjs`, `verify2.mjs`, `extra.mjs`, `cidx.mjs` on postgres:16 (16.13), postgres:17 (17.12), postgres:latest (18.3) and postgres:19 (19.0), default settings. This used a /tmp copy; `pnpm install --offline` worked (pg 8.22.0, typeorm 0.3.31, reflect-metadata 0.2.2). Result: **match** on every outcome; wait times are within a few ms, except the 3-worker claim, which took 0.78–0.79 s versus 0.617 s because four servers ran in parallel. In detail:
- **Conflict tables:** 0 of 64 and 0 of 16 cells differed from the manual.
- **Key-update rows:** `UPDATE id = same value . X X X` and `= new value X X X X`.
- **Lock per statement:** every row matched; on 16.13–18.3 REPACK gave `42601`, and on 19.0 it requested `AccessExclusiveLock`.
- **Lock queue:** `ALTER` took 2.017–2.020 s and reader 2 waited 1.716–1.720 s. With `lock_timeout = 1s` the `ALTER` failed with 55P03 after 1.001–1.003 s.
- **Deadlocks:** the accounts deadlock gave `40P01` to the first waiter after ~1.0 s; the same-order rerun waited 1.506–1.509 s.
- **Lock upgrade:** `40P01` for T1; the `FOR UPDATE`-first variant waited 0.306–0.308 s.
- **Fast path:** 16/24 entries on 16.13 and 17.12; 40/0 on 18.3 and 19.0.
- **Defaults:** `max_locks_per_transaction` 64/64/64/128; `log_lock_waits` off/off/off/on.
- **Other outcomes:** unique-key wait then `23505` (0.407–0.410 s); FK key-share; NOWAIT and SKIP LOCKED; savepoint release; `25P01`; `idle in transaction (aborted)` with 0 locks after `1/0`; two `CREATE INDEX` builds both holding `ShareLock`.

**Lock-table exhaustion re-run:** 16.13 12,871; 17.12 6,500; 18.3 14,904; 19.0 8,700 (see F1). Messages and hints match, including no quotes on 16.13.

**Saved outputs checked against the doc:** the server-log lines (`1005.104 ms`, `Wait queue: 156, 157.`, `803.461 ms`, `could not obtain ShareLock on transaction 928`), the artifact pids 360/361/362, and the job-queue timings 3.033 s and 1.024 s all match.

**Manual and source confirmed:**
- Table "acquired by" lists for all 8 modes, including REPACK and its CONCURRENTLY swap.
- Row-lock modes and the key-column rule; no row-count limit; page locks; deadlock wording.
- `deadlock_timeout` (1 s; also gates `log_lock_waits` lines).
- `lock_timeout`: per acquisition, lock waits only, default 0.
- `max_locks_per_transaction`: 128 on 19, "average", rows not counted, server start.
- `log_lock_waits` default on (19 release notes: "Enable server variable log_lock_waits by default"; no change in 18).
- `log_lock_failures`: added in 18, `SELECT NOWAIT` only.
- 19 release note "settings must now be doubled".
- `pg_blocking_pids` hard/soft blocks and pid 0; `pg_locks` row-lock note, `waitstart` and `fastpath`.
- lmgr README: four lock kinds, LWLock "arrival order", queue and wakeup rules, deadlock checker, 1024 strong-lock counters.
- README.tuplock: xmax/MultiXact, tuple-lock arbitration, upgrade exception, "just strong enough to implement RI checks".
- xact.c REL_19_0: `TBLOCK_INPROGRESS` → `AbortTransaction()` then `TBLOCK_ABORT`.
- Index locking §13.7; autovacuum interruption §24.1; SELECT locking caveats; LOCK page.
- SQLSTATE names.

**Extra measurement:** the "Neither case was measured" cases now are. After `SAVEPOINT; LOCK sx2; SELECT 1/0`, another session read sx2 before `ROLLBACK TO` while sx1 (locked before the savepoint) stayed locked. A PL/pgSQL EXCEPTION block behaved the same on 16.13 and 19.0. A session-level advisory lock survived `ROLLBACK`. LDD:100 and §5.3 can drop "not measured".

**Links:** all 24 reference URLs return 200. `/docs/19/release-18.html` redirects to `/docs/18/release-18.html`, whose title "18: E.7. Release 18" matches.

### advisory-locks.md (about 100 claims checked)

**Re-run** `advisory.mjs` and `driver.mjs` on 16.13, 17.12, 18.3 and 19.0: **match** on every outcome.
- **Hash values:** `ABC1` 1214360990, `MNO5` 448166193, `XYZ9` -311865738; `BL0270589` = `BL0333387` = -2072049459.
- **Catalog and plan:** `hashtext` returns `integer`; `pg_advisory_xact_lock` is `v`/`r`; `pg_locks` has relkind `v`; the plan is Subquery Scan over Sort.
- **pg_locks columns:** objsubid 1/2, classid/objid as oid (3983101558).
- **Waits and timeouts:**
  - T2 waits only on ABC1 while T3 gets EFG2.
  - Per-acquisition limit: two keys took 4.05–4.19 s under 3 s with no error.
  - 5 s limit: `55P03` at ~5.0 s, then `25P02`.
  - `pg_sleep(1.5)` was not limited; a later `FOR UPDATE` got `55P03`; `SHOW lock_timeout` was 0 after COMMIT/ROLLBACK.
- **Release and scope:**
  - Locks released on `55P03` and on `1/0` before ROLLBACK.
  - Savepoint release.
  - A second database: granted, and visible in `pg_locks` with `datname`.
  - The bigint form was granted while the int pair was held.
  - A shared request queued behind a waiting exclusive one (1.02–1.05 s).
  - Same key twice in one session: granted.
  - Autocommit: lock gone, and `SET LOCAL` warned.
- **Two flows:** READ COMMITTED serialised; REPEATABLE READ and mixed RC/SERIALIZABLE both inserted; both SERIALIZABLE gave `40001` "read/write dependencies".
- **Collision:** text order gave `40P01`, hash order succeeded.
- **Drivers:** node-postgres `DatabaseError code=55P03` after 1,002–1,004 ms, then `25P02`, and COMMIT tag `ROLLBACK`. TypeORM `QueryFailedError`, `driverError.code=55P03`.

**Re-run** `advisory-order-proof.cjs` on 16.13, 17.12 and 19.0 with `deadlock_timeout=100ms`:
- the controlled schedule gave `40P01` with the unmodified text-order SQL on all three;
- the ordered SQL, client loop and server loop each gave 400/400 in stress and ok/ok in forced interleavings;
- the plan was Subquery Scan → Unique → Sort.

Benchmark ratios were similar: the client loop was ~3.5–4x slower than the one-query forms. Absolute latencies are not comparable (three servers in parallel, no CPU limits). **Saved JSON checked:** the doc's 0.571/0.589, 2.062/2.104 and 0.574/0.581 ms are the exact medians of the three-round p50s; 3/400 and 2/400; and the plan.

**Manual confirmed:**
- §13.3.5: session vs transaction locks, rollback, "already holds ... always succeed", shared pool.
- §9.29.10: "these two key spaces do not overlap", the `pg_try_`/`_shared` variants, stacking.
- pg_locks advisory columns and "local to each database".
- The SELECT-list evaluation wording, identical on 17 and 19, and "before 9.6 ... no guarantees".
- SET LOCAL scope; COMMIT on an aborted transaction = ROLLBACK, including the tag.
- 13.4.2 snapshot-freezing statements; 13.4.1.
- oid is 4-byte unsigned; `provolatile`/`proparallel` meanings.
- 19 release notes (64→128, "doubled").
- `SELECT 1/0 FROM generate_series(1,10) LIMIT 0` fails at planning on 17.12 and 19.0, which supports the LIMIT edge-case row.

**Cross-doc:**
- ADV and LDD agree with each other.
- They agree with `transactions-and-locks.md` (lock then check in a separate statement at READ COMMITTED; 40P01/55P03 handling), `queues-and-events.md` (SKIP LOCKED), `transactions-and-isolation-deep-dive.md` and `software-design/batch-commands/atomic-writes-and-retries.md:32`.
- The only contradictions are F5 (problem-classes) and the F10 wording difference with operations-and-migrations.

## Not checked
- `patterns.mjs`, `tx.mjs` and `artifact.mjs` were not re-run; their saved outputs were checked for the values the two docs quote.
- `advisory-order-proof.cjs` was not re-run on 18.7.
- The OrbStack 2 CPU / 768 MiB limits were not reproduced, so benchmark absolute values were not verified, only ratios.
- The [^16], [^17], [^18], [^21] and [^22] runs (unsaved; see F7) cannot be re-run as written.
- The "118 claims" count in ADV's Verification status was not recounted.
- PgBouncer itself was not run (F6 rests on its feature page).

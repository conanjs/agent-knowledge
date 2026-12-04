---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Migration and role checks: 18.3 and 19.0", "NOT NULL routes, transaction_timeout with prepared transactions, pg_upgrade statistics: 18.7 and 17.12, pg_upgrade 17.12 to 18.7 (2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-04 }
tags: [pool, timeout, privileges, rls, migration, vacuum, monitoring, upgrade]
---

# Running PostgreSQL across an application's lifecycle

## Summary
**TL;DR:** Operational faults usually sit at a boundary: many processes share one connection limit; a migration holds a lock while the old application version is still running; or the user who runs the tests owns the table and so never sees the policies meant for ordinary users. Test with the right role, in the right deployment order, and with a way back, before you take a result as a guarantee. ✅[^conn][^alter][^rls]

**Use this when:** deploying a new service, changing a schema that already holds data, tracking down a connection backlog, or building an on-call checklist.

**Depth:** the connection budget, timeouts, privileges with several tenants, multi-phase migrations, cleaning up old row versions, monitoring and version upgrades.

## 1. Connections are a finite resource too

A pool is like a counter with a fixed number of clerks: more people in the queue do not create more clerks. **Three actors:** a request borrows a connection through the pool; the pool holds or returns a connection; PostgreSQL gives the connection its resources and executes the SQL. `request → pool queue → connection → backend → SQL`. A transaction of several statements must stay on the **same backend**. Session state (`SET`, temporary tables, named prepared statements, `LISTEN`, session-level advisory locks) is not request state. With a connection pooler that hands out connections per transaction, check what the specific product and version support; do not assume that one logical session is one fixed physical backend. ✅[^conn][^tx][^set][^listen][^prepare]

**A budgeting example, not a default:** if the DBA sets aside 80 connections for the service, 8 processes × a pool of 10 use all 80; during a rolling deploy with 12 processes, `12 × 10 = 120`, which is 40 over. Count the workers, the operations tools, the other services and the spare admin slots; shrink the pool per process or set a shared limit, then measure the wait to borrow a connection and the real load. Raising `max_connections` increases the server resources that must be set aside; it is not the default cure. ✅[^conn]

| Where is the timer? | Meaning | When it is not set |
|---|---|---|
| The request deadline / the connection-acquire timeout in the client | The application decides how long to wait for the pool and for the user; cancelling a request does not by itself prove that the server cancelled the statement or rolled back. | Set by the driver or the pool; PostgreSQL has no common value for it. |
| `statement_timeout` on the server | Limits **one statement** from the moment it reaches the server; time spent waiting for locks counts. | PG18 defaults to `0` = no limit from this mechanism. ✅[^timeouts] |
| `lock_timeout` on the server | Limits **each wait to acquire a lock**, not the total time of the transaction. When both timeouts are positive, setting it equal to or longer than `statement_timeout` is usually pointless, because the statement's limit runs out first. | PG18 defaults to `0` = no limit from this mechanism. ✅[^timeouts] |
| `idle_in_transaction_session_timeout` | Terminates a session that sits idle, waiting for a new command **inside** a transaction, so it does not hold locks and snapshots for too long. | PG18 defaults to `0`; it does not limit a query that is running. ✅[^timeouts] |
| `transaction_timeout` (since PG17) | Limits the **whole** of one transaction, both a transaction opened with `BEGIN` and the implicit transaction of a single statement; past the limit the server **terminates the session**. If it is shorter than or equal to `idle_in_transaction_session_timeout` or `statement_timeout`, the longer timeout is ignored. The measurement is in [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.7. Neither it nor `statement_timeout` cuts short a commit that is waiting for a synchronous standby (see [replication](replication-and-recovery.md) §1). It does not apply to prepared transactions (`PREPARE TRANSACTION`) ✅[^timeouts]: with `transaction_timeout=1s` for the whole server, a prepared transaction was still there, holding its row lock, after its session had been idle 3 s, while an ordinary open transaction was ended with `25P04` (18.7 and 17.12; details in the transactions deep dive §3.9). ✅[^lab1204] | Defaults to `0` on 18.3 and 19.0. ✅[^timeouts][^rerun] |

A pattern for a latency-sensitive transaction: `BEGIN; SET LOCAL lock_timeout='500ms'; SET LOCAL statement_timeout='2s'; ... COMMIT;`. The two values are examples, not recommendations for every workload. Confirm them with `SHOW` on the **right** database and role. If a statement fails, roll back before you reuse the connection; `SET LOCAL` stops applying when the transaction ends. ✅[^set][^timeouts][^tx]

## 2. Protect data in two layers

**Object layer:** keep the owner/migration role apart from the application role. Grant `USAGE` on the schema and only the table and sequence privileges that are needed; privileges on existing objects and `ALTER DEFAULT PRIVILEGES` for objects that **the right role** creates later are two different things. A schema is a namespace, not a separate database; do not put a schema in which untrusted users may `CREATE` into the `search_path` of privileged code. Use parameters for values. For libpq connections over the network, `sslmode=verify-full` checks the chain of trust and the host name; do not read "encrypted" as "talking to the right, authenticated host". ✅[^priv][^defpriv][^schema][^tls]

**Row layer (RLS, row-level security):** the `SELECT` privilege says whether you may query the table; a policy decides **which rows** you see. `USING` filters existing rows, `WITH CHECK` checks the new rows of an insert or an update. With RLS enabled and no policy for an ordinary user → by default, no rows are visible. The table owner normally bypasses RLS unless `FORCE ROW LEVEL SECURITY` is set; a superuser or a `BYPASSRLS` user is not the user to test tenant isolation with. RLS does not control whole-table operations such as `TRUNCATE`. ✅[^rls]

```sql
-- owned_note(owner_name name, memo text) has RLS enabled.
CREATE POLICY notes_read ON owned_note FOR SELECT USING (owner_name=current_user);
```

The lab has two rows, `('lab_reader','alpha')` and `('another_reader','beta')`. Results under `SET ROLE lab_reader`, which already has the SELECT privilege: before the policy, **0** rows; after the policy, **only `alpha`**. This example uses one database role for illustration; it does not follow that every end user of the system needs a role. If one shared login serves every tenant, that `current_user` does not tell the tenants apart by itself. The tenant context must come from a trusted authentication boundary and be managed over the connection's whole lifecycle. ✅[^rls][^lab]

## 3. Migrations while users are writing

**Example: adding a rule that a quantity is not negative.** There is an old row with `qty=-5`. Put the rule in force at once without scanning the whole table, fix the old data, then validate:

```sql
ALTER TABLE migration_demo ADD CONSTRAINT positive_qty CHECK (qty>=0) NOT VALID;
-- Deploy the new code; fix the old data according to the business rules, in batches.
ALTER TABLE migration_demo VALIDATE CONSTRAINT positive_qty;
```

Lab: after `NOT VALID`, inserting `qty=-1` **is rejected**; `VALIDATE` **fails** because the `-5` row already exists. Changing that row to 0 in the fixture and validating again succeeds (`convalidated=true`). `NOT VALID` does not mean the rule is off for every write; nor does it remove the need to take a lock when the schema changes. `CHECK(qty>=0)` on its own does not forbid `NULL`. ✅[^alter][^constraints][^lab]

The two steps take different locks, and that is why they are split: `ADD CONSTRAINT … CHECK … NOT VALID` takes `ACCESS EXCLUSIVE` but does not scan the table, so it holds the lock only briefly (still set `lock_timeout`); `VALIDATE CONSTRAINT` scans the whole table but holds only `SHARE UPDATE EXCLUSIVE`, so reads and writes keep running. ✅[^alter] The review lab on 18.3/19.0 read the session's own `pg_locks` inside the transaction: `AccessExclusiveLock` after `ADD … NOT VALID`, `ShareUpdateExclusiveLock` after `VALIDATE`. ✅[^rerun]

| Phase | What to do | If something goes wrong |
|---|---|---|
| Expand | Add backward-compatible columns; prepare the default values and the nullability. Adding a column with a non-volatile default (a constant, `now()`) does not rewrite the table; a volatile default (`random()`, `clock_timestamp()`), an identity column, a `STORED` generated column or a domain type with constraints **does** rewrite the whole table and its indexes. ✅[^alter] The review lab on 18.3/19.0 compared `pg_relation_filenode` before and after: it changed with `random()`, `clock_timestamp()`, identity and `STORED`; it did not change with `DEFAULT 5`, `DEFAULT now()` or PG18's `VIRTUAL` generated column. ✅[^rerun] | Tell **avoiding a rewrite** apart from **taking no lock**: `ADD COLUMN … DEFAULT 5` does not rewrite, but still holds `AccessExclusiveLock` (review lab). Limit the lock wait, choose a suitable window, check for blockers. ✅[^alter][^lock][^rerun] |
| Move the data | Write in a way that both versions accept; backfill by a stable key, in short batches, with checkpoints and a condition that does not overwrite newer values. | Restart from the checkpoint; count or sample the wrong values; monitor WAL, replica lag and dead tuples. ✅[^upd][^vac][^mon] |
| Build an index | On an ordinary table that is being written, `CREATE INDEX CONCURRENTLY` lets writes continue, but costs extra scans and waits. | It cannot run inside a transaction block, including the automatic wrapper of a migration tool. Check `pg_index.indisvalid` after a failure and deal with an invalid index on purpose. Do not read "concurrently" as "no lock of any kind". ✅[^ci] |
| Switch reads, then contract | Validate before relying on the rule, switch the read path, observe; drop the old structure only when no old writer is left and no application rollback may still be needed. | Rolling back the binary cannot bring back data that a `DROP` removed; you need a copy and a rehearsed recovery. ✅[^alter][^pitr] |

**Adding `NOT NULL` to a column that already holds data.** `CHECK(qty>=0)` lets `NULL` through, and a plain `ALTER COLUMN … SET NOT NULL` checks the rows by scanning the whole table while it holds `ACCESS EXCLUSIVE`. Two routes keep that scan out of the strong lock ✅[^alter][^lab1204]:

| Route | Steps | What the lab showed (18.7; 17.12 where the syntax exists) |
|---|---|---|
| 1. PostgreSQL 18: a not-null constraint added `NOT VALID` | `ALTER TABLE m2 ADD CONSTRAINT m2_v_nn NOT NULL v NOT VALID;`, fix the old rows, then `ALTER TABLE m2 VALIDATE CONSTRAINT m2_v_nn;`. PostgreSQL 18 is the first version that allows `NOT VALID` on a not-null constraint. ✅[^alter][^rel18] | `ADD`: `AccessExclusiveLock`, no scan; `pg_constraint` shows `contype n`, `convalidated f`. A new `NULL`: `23502: null value in column "v" of relation "m2" violates not-null constraint`. `VALIDATE` with an old `NULL` left: `23502: column "v" of relation "m2" contains null values`. After the repair, `VALIDATE` holds `ShareUpdateExclusiveLock` and sets `convalidated t`. On 17.12 the `ADD` is `42601: syntax error at or near "NOT"`. ✅[^lab1204] |
| 2. Any version since 12: a validated `CHECK` first | `ADD CONSTRAINT m_qty_nn CHECK (qty IS NOT NULL) NOT VALID;`, fix the rows, `VALIDATE CONSTRAINT m_qty_nn;`, then `ALTER COLUMN qty SET NOT NULL;`. A valid `CHECK` that proves no `NULL` can exist lets `SET NOT NULL` skip its scan, as long as the `CHECK` is not dropped in the same command; drop it afterwards if it is no longer wanted. ✅[^alter][^rel12] | With `SET client_min_messages = debug1`, `SET NOT NULL` printed `existing constraints on column "m.qty" are sufficient to prove that it does not contain nulls`, and in a new session the table's `seq_scan` counter was unchanged (2, `seq_tup_read` 1000). Without the `CHECK` it printed `verifying table "m_scan"` and `seq_scan` went from 1 to 2 (`seq_tup_read` 0 to 1000). Both forms still took `AccessExclusiveLock`. Same on 17.12. ✅[^lab1204] |

Three traps from the same run ✅[^lab1204]:
- A `CHECK (qty IS NOT NULL)` that is still `NOT VALID` proves nothing: `SET NOT NULL` scanned (`verifying table "m_nv"`).
- `SET NOT NULL` on a column whose not-null constraint is still `NOT VALID` validates it with a scan **while holding `AccessExclusiveLock`** (`verifying table "m3"`); the manual says `SET NOT NULL` validates such a constraint ✅[^alter]. Finish route 1 with `VALIDATE CONSTRAINT`, which takes only `SHARE UPDATE EXCLUSIVE`.
- While the constraint was `NOT VALID`, `pg_attribute.attnotnull` already read `t`. To know whether the old rows were checked, read `pg_constraint.convalidated`.

## 4. Cleanup, monitoring, upgrades

| Sign | Mechanism and check | Wrong conclusion to avoid |
|---|---|---|
| Many updates and deletes, and the table stays big | MVCC keeps old versions; a plain `VACUUM` gives the space back **for the table to reuse**, and `ANALYZE` updates the planner statistics. Look at `n_dead_tup`, `last_autovacuum` and `last_autoanalyze` in `pg_stat_user_tables`, together with the transaction age. | `n_dead_tup` is an **estimate**; a vacuum does not necessarily make the file smaller. `VACUUM FULL` rewrites the table and needs a strong lock; autovacuum never runs `FULL` by itself. ✅[^vac][^mon] |
| Few writes but a high transaction ID age | Freezing protects the comparison of transaction identifiers, which are finite. Long-open transactions, old prepared transactions and old replication slots all hold back the cleanup of old versions and freezing. A slot does not only retain WAL: a logical slot holds `catalog_xmin`, and the physical slot of a standby with `hot_standby_feedback` on holds `xmin`; check `age(xmin)` and `age(catalog_xmin)` in `pg_replication_slots`. ✅[^vac][^repcfg] Review lab on 18.3/19.0: a newly created logical slot had a `catalog_xmin`, the standby's slot had an `xmin` after feedback was turned on, and `VACUUM` on the primary reported 500 dead rows "not yet removable". ✅[^rerun] | Do not turn autovacuum off to avoid its cost while ignoring wraparound. There is a [dedicated doc on freezing](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md). ✅[^vac][^repcfg] |
| A sudden latency spike | Line up wait events, the connection count, WAL and checkpoints, I/O, temporary files, changed queries, replication and disk space on one time axis. | A high cache hit ratio does not prove low latency; a connection waiting on a lock still has a good cache. ✅[^mon][^wal] |
| Changing version | Tell a **minor** update within the same major version apart from a move to a new **major**. Read the release notes, check extensions and collations, try `pg_upgrade --check` if you choose an in-place upgrade, or use dump/restore or logical replication, depending on the downtime constraint. | `--check` checks the preconditions; it does not prove that the cutover or a rollback will succeed. Rehearse on a copy, and check the results and the important plans after the upgrade. ✅[^up][^pgu] After `pg_upgrade`, run the statistics step below. |

**Statistics after `pg_upgrade` to PostgreSQL 18.** Since 18, `pg_upgrade` carries most optimizer statistics into the new cluster. It does not carry statistics objects made with `CREATE STATISTICS` (extended statistics), custom statistics added by an extension, or the cumulative statistics behind the `pg_stat_*` views; `--no-statistics` turns the transfer off. At the end it tells you to run two commands, in this order: `vacuumdb --all --analyze-in-stages --missing-stats-only`, which analyzes only relations missing statistics for a column, an index expression or an extended statistics object, in three passes of growing statistics target; then `vacuumdb --all --analyze-only`, which analyzes every relation so the cumulative statistics that trigger autovacuum and autoanalyze exist again. ✅[^pgu][^vacuumdb][^rel18] Lab: a real upgrade from 17.12 to 18.7, and one from 18.7 to 18.7 with the same results; the new cluster ran with autovacuum off so no automatic `ANALYZE` interfered. ✅[^lab1204]

| Step | Result |
|---|---|
| `pg_upgrade --check` against a new cluster made by 18's default `initdb` | `old cluster does not use data checksums but the new one does`, exit 1. 18's `initdb` turns data checksums on by default and `pg_upgrade` needs matching settings ✅[^rel18]; `initdb --no-data-checksums` gave a compatible new cluster |
| End of `pg_upgrade` | `Some statistics are not transferred by pg_upgrade.`, then the two `vacuumdb` commands, exit 0 |
| The new cluster before any `ANALYZE` | `pg_stats` has the same rows as the old cluster (5 for `orders`, 1 for its expression index, 2 for `plain_t`) and `reltuples`/`relpages` are the same; `pg_stats_ext` has 0 rows although the statistics object `orders_city_zip` exists; `analyze_count` is 0. The estimate for `WHERE city = 'city1' AND zip = 'zip1'` is `rows=2`; the old cluster, with the functional dependency between the two columns, estimated `rows=200` |
| `vacuumdb --all --analyze-in-stages --missing-stats-only` | Three passes per database (1 target, 10 targets, default). `orders` was analyzed (`analyze_count` 3); `plain_t`, whose statistics had all been carried over, was not (0). Extended statistics are back and the estimate is `rows=200` again |
| `vacuumdb --all --analyze-only` | Every table analyzed once more (`orders` 4, `plain_t` 1) |

So on a schema that relies on extended statistics, such as the correlated columns in [query-performance](query-performance.md), estimates stay off until the first command has run: plan it into the upgrade window, not after it. ✅[^lab1204]

## References
- [Connections and Authentication](https://www.postgresql.org/docs/18/runtime-config-connection.html) — PostgreSQL Global Development Group, living. Backs: connection limits. [^conn]
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — same author, living. Backs: sessions and transactions. [^tx]
- [SET](https://www.postgresql.org/docs/18/sql-set.html) — same author, living. Backs: session and local scope. [^set]
- [LISTEN](https://www.postgresql.org/docs/18/sql-listen.html) — same author, living. Backs: listener state. [^listen]
- [PREPARE](https://www.postgresql.org/docs/18/sql-prepare.html) — same author, living. Backs: a session's prepared statements. [^prepare]
- [Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — same author, living. Backs: timeouts and their defaults. [^timeouts]
- [Privileges](https://www.postgresql.org/docs/18/ddl-priv.html) — same author, living. Backs: privileges on objects. [^priv]
- [ALTER DEFAULT PRIVILEGES](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html) — same author, living. Backs: future objects. [^defpriv]
- [Schemas](https://www.postgresql.org/docs/18/ddl-schemas.html) — same author, living. Backs: search_path. [^schema]
- [SSL Support](https://www.postgresql.org/docs/18/libpq-ssl.html) — same author, living. Backs: verify-full. [^tls]
- [Row Security Policies](https://www.postgresql.org/docs/18/ddl-rowsecurity.html) — same author, living. Backs: policies and their exceptions. [^rls]
- [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) — same author, living. Backs: NOT VALID, locks and rewrites; §3 `NOT VALID` allowed for not-null constraints, `SET NOT NULL` skips the scan when a valid `CHECK` proves no `NULL` and validates an invalid not-null constraint (read 2026-12-04). [^alter]
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — same author, living. Backs: null and CHECK. [^constraints]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — same author, living. Backs: the locks DDL takes. [^lock]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — same author, living. Backs: conditional backfill. [^upd]
- [CREATE INDEX](https://www.postgresql.org/docs/18/sql-createindex.html) — same author, living. Backs: concurrent builds and invalid indexes. [^ci]
- [Routine Vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) — same author, living. Backs: cleaning up versions, and freezing. [^vac]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — same author, living. Backs: monitoring. [^mon]
- [Replication](https://www.postgresql.org/docs/18/runtime-config-replication.html) — same author, living. Backs: WAL retention. [^repcfg]
- [Write Ahead Log](https://www.postgresql.org/docs/18/runtime-config-wal.html) — same author, living. Backs: checkpoints. [^wal]
- [Continuous Archiving and Point-in-Time Recovery](https://www.postgresql.org/docs/18/continuous-archiving.html) — same author, living. Backs: rolling data back. [^pitr]
- [Upgrading a PostgreSQL Cluster](https://www.postgresql.org/docs/18/upgrading.html) — same author, living. Backs: minor and major upgrades. [^up]
- [pg_upgrade](https://www.postgresql.org/docs/18/pgupgrade.html) — same author, living. Backs: compatibility checks; §4 statistics: most optimizer statistics transferred, not `CREATE STATISTICS` objects, extension statistics or cumulative statistics; the two `vacuumdb` commands; `--no-statistics` (read 2026-12-04). [^pgu]
- [vacuumdb](https://www.postgresql.org/docs/18/app-vacuumdb.html) — same author, living; read 2026-12-04. Backs: §4 `--missing-stats-only` (column, index expression or extended statistics object), `--analyze-in-stages` (three stages). [^vacuumdb]
- [Release 18](https://www.postgresql.org/docs/18/release-18.html) — same author, 2025 (released 2025-09-25); read 2026-12-04. Backs: §3 `NOT VALID` for not-null constraints; §4 `pg_upgrade` keeps optimizer statistics except extended statistics, `--no-statistics`, `vacuumdb --missing-stats-only`, `initdb` checksums on by default and `pg_upgrade` needing matching checksum settings. [^rel18]
- [Release 12](https://www.postgresql.org/docs/12/release-12.html) — same author, 2019 (released 2019-10-03); read 2026-12-04. Backs: §3 `SET NOT NULL` avoids the scan when column constraints prove there are no nulls, since 12. [^rel12]
- [Migration and RLS lab](../../research/postgresql/application-lab/planner-and-ddl.sql) — measured with an ordinary role and old data that breaks the rule. [^lab]
- Review lab on 2026-12-01 — images `postgres:latest` (18.3) and `postgres:19` (19.0), default settings: inside a transaction, ran each `ALTER TABLE` (`ADD CONSTRAINT … CHECK … NOT VALID`, `VALIDATE CONSTRAINT`, `ADD COLUMN` with a constant default, `now()`, `random()`, `clock_timestamp()`, identity, generated `STORED`/`VIRTUAL`), then read the session's own `pg_locks` and compared `pg_relation_filenode` before and after; read `pg_settings` for the timeouts; on a cluster with a streaming standby, created a logical slot, then read `xmin`/`catalog_xmin` in `pg_replication_slots`, and ran `VACUUM (VERBOSE)` on the primary with `hot_standby_feedback` on at the standby. Rerun the same day on the same two images: adding a column of a domain type with `CHECK (VALUE > 0)` (with and without a default) also changed `pg_relation_filenode`; with `synchronous_standby_names='*'` on the primary and the standby stopped, an `INSERT` under `statement_timeout=1000`, one under `transaction_timeout=1000`, and a `BEGIN … COMMIT` block under `transaction_timeout=1000` were all still at `wait_event=SyncRep` after 4 s, and stopped only on `pg_cancel_backend` (WARNING "already committed locally"; the session was still usable). Backs: the locks of NOT VALID/VALIDATE, rewrites when adding a column, the `transaction_timeout` default, timeouts not cutting a commit that waits for a synchronous standby, slots holding `xmin`. [^rerun]
- Review-additions lab, 2026-12-04 — [`research/postgresql/review-additions-2026-12-04/`](../../research/postgresql/review-additions-2026-12-04/README.md), `run.sh` on `postgres:18` (18.7, `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`) and `postgres:17` (17.12, `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`), Docker Desktop 29.9.2 linux/amd64. NOT NULL routes: `out/f8-pg18.txt` lines 24 and 32 (`AccessExclusiveLock`, `contype n`, `convalidated f`), 38 (`attnotnull t`), 44 (new NULL `23502`), 53 (`VALIDATE` with an old NULL), 69 and 77 (`ShareUpdateExclusiveLock`, `convalidated t`), 99 and 105 (`SET NOT NULL` over a NOT VALID not-null constraint: `verifying table "m3"`, `AccessExclusiveLock`), 130 (`verifying table "m_scan"`), 158 and 164 (`existing constraints … sufficient`, `AccessExclusiveLock`), 182 (`verifying table "m_nv"`); `out/f8-counters-pg18.txt` lines 19–20 and 39–40 (`seq_scan`, `seq_tup_read` before and after), 28 and 31; `out/f8-pg17.txt` line 20 (`42601`) and lines 147, 171; `out/f8-counters-pg17.txt` lines 19–20, 39–40. `transaction_timeout` and a prepared transaction: `out/f12-pg18.txt` and `out/f12-pg17.txt` lines 46, 61 and 82 (see the transactions deep dive). Statistics after `pg_upgrade`: `out/f16-upgrade-17-to-18.txt` lines 4, 64, 70–72 and 74–75 (checksums), 144–147 (the message), 32–34 and 162–164 (`pg_stats` rows before and after), 41 and 171 (`pg_stats_ext` before and after), 57, 197 and 227 (`rows=200`, `rows=2`, `rows=200`), 190–191 and 213–214 (`analyze_count`), 202–207 (three passes), 221 (extended statistics back), 237–238; `out/f16-upgrade-18-to-18.txt` lines 4, 64, 134, 161, 187. [^lab1204]

## Related
- [Replication and recovery](replication-and-recovery.md)
- [Indexes and plans](query-performance.md)

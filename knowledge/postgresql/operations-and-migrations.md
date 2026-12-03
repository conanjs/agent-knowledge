---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Migration and role checks: 18.3 and 19.0"]
last-updated: 2026-12-03
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-03 }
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
| `transaction_timeout` (since PG17) | Limits the **whole** of one transaction, both a transaction opened with `BEGIN` and the implicit transaction of a single statement; past the limit the server **terminates the session**. If it is shorter than or equal to `idle_in_transaction_session_timeout` or `statement_timeout`, the longer timeout is ignored. The measurement is in [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.7. Neither it nor `statement_timeout` cuts short a commit that is waiting for a synchronous standby (see [replication](replication-and-recovery.md) §1). | Defaults to `0` on 18.3 and 19.0. ✅[^timeouts][^rerun] |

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

## 4. Cleanup, monitoring, upgrades

| Sign | Mechanism and check | Wrong conclusion to avoid |
|---|---|---|
| Many updates and deletes, and the table stays big | MVCC keeps old versions; a plain `VACUUM` gives the space back **for the table to reuse**, and `ANALYZE` updates the planner statistics. Look at `n_dead_tup`, `last_autovacuum` and `last_autoanalyze` in `pg_stat_user_tables`, together with the transaction age. | `n_dead_tup` is an **estimate**; a vacuum does not necessarily make the file smaller. `VACUUM FULL` rewrites the table and needs a strong lock; autovacuum never runs `FULL` by itself. ✅[^vac][^mon] |
| Few writes but a high transaction ID age | Freezing protects the comparison of transaction identifiers, which are finite. Long-open transactions, old prepared transactions and old replication slots all hold back the cleanup of old versions and freezing. A slot does not only retain WAL: a logical slot holds `catalog_xmin`, and the physical slot of a standby with `hot_standby_feedback` on holds `xmin`; check `age(xmin)` and `age(catalog_xmin)` in `pg_replication_slots`. ✅[^vac][^repcfg] Review lab on 18.3/19.0: a newly created logical slot had a `catalog_xmin`, the standby's slot had an `xmin` after feedback was turned on, and `VACUUM` on the primary reported 500 dead rows "not yet removable". ✅[^rerun] | Do not turn autovacuum off to avoid its cost while ignoring wraparound. There is a [dedicated doc on freezing](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md). ✅[^vac][^repcfg] |
| A sudden latency spike | Line up wait events, the connection count, WAL and checkpoints, I/O, temporary files, changed queries, replication and disk space on one time axis. | A high cache hit ratio does not prove low latency; a connection waiting on a lock still has a good cache. ✅[^mon][^wal] |
| Changing version | Tell a **minor** update within the same major version apart from a move to a new **major**. Read the release notes, check extensions and collations, try `pg_upgrade --check` if you choose an in-place upgrade, or use dump/restore or logical replication, depending on the downtime constraint. | `--check` checks the preconditions; it does not prove that the cutover or a rollback will succeed. Rehearse on a copy, and check the results and the important plans after the upgrade. ✅[^up][^pgu] |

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
- [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) — same author, living. Backs: NOT VALID, locks and rewrites. [^alter]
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
- [pg_upgrade](https://www.postgresql.org/docs/18/pgupgrade.html) — same author, living. Backs: compatibility checks. [^pgu]
- [Migration and RLS lab](../../research/postgresql/application-lab/planner-and-ddl.sql) — measured with an ordinary role and old data that breaks the rule. [^lab]
- Review lab on 2026-12-01 — images `postgres:latest` (18.3) and `postgres:19` (19.0), default settings: inside a transaction, ran each `ALTER TABLE` (`ADD CONSTRAINT … CHECK … NOT VALID`, `VALIDATE CONSTRAINT`, `ADD COLUMN` with a constant default, `now()`, `random()`, `clock_timestamp()`, identity, generated `STORED`/`VIRTUAL`), then read the session's own `pg_locks` and compared `pg_relation_filenode` before and after; read `pg_settings` for the timeouts; on a cluster with a streaming standby, created a logical slot, then read `xmin`/`catalog_xmin` in `pg_replication_slots`, and ran `VACUUM (VERBOSE)` on the primary with `hot_standby_feedback` on at the standby. Rerun the same day on the same two images: adding a column of a domain type with `CHECK (VALUE > 0)` (with and without a default) also changed `pg_relation_filenode`; with `synchronous_standby_names='*'` on the primary and the standby stopped, an `INSERT` under `statement_timeout=1000`, one under `transaction_timeout=1000`, and a `BEGIN … COMMIT` block under `transaction_timeout=1000` were all still at `wait_event=SyncRep` after 4 s, and stopped only on `pg_cancel_backend` (WARNING "already committed locally"; the session was still usable). Backs: the locks of NOT VALID/VALIDATE, rewrites when adding a column, the `transaction_timeout` default, timeouts not cutting a commit that waits for a synchronous standby, slots holding `xmin`. [^rerun]

## Related
- [Replication and recovery](replication-and-recovery.md)
- [Indexes and plans](query-performance.md)

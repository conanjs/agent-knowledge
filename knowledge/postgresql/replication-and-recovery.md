---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 and named PostgreSQL 19 differences", "Physical and logical labs: 18.3 and 19.0", "Replica identity: 18.7 and 17.12 (2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-04 }
tags: [wal, replication, cdc, durability, backup, restore, pitr, failover]
---

# When a replica sees the data, and when a backup can save it

## Summary
**TL;DR:** The primary acknowledging a write, the standby writing the log to disk, and the standby **applying** the change are three different points. A standby also replays a valid delete. To get data back, you need a copy that still holds the old state, or a backup that can be recovered to a point **before** the delete. ✅[^wal][^standby][^pitr][^lab]

**Use this when:** a read right after a write is missing data, some tables must be kept in sync, the primary is being switched, or you need to prove that a backup can be restored.

**Depth:** WAL, synchronous and asynchronous commit, the replay position, physical and logical replication, the differences between 18 and 19, restoring a dump, and point-in-time recovery.

## 1. Following one commit through a physical replica

**Three actors:** the client sends the transaction; the primary produces and ships the WAL (*write-ahead log*: a log that holds enough to replay the changes); the standby receives and replays it. Think of an accounts ledger: **the book has been received** is not the same as **its entries have been posted to the report**. `client → primary → WAL sent → standby writes → durable flush → replay → new SELECT`. The WAL must be durable before the matching data pages need to be made durable; a commit does not mean that every table page has been written out separately at that moment. ✅[^intro][^wal][^standby]

| `synchronous_commit` on the primary | Promise, given a suitable synchronous standby and storage that works correctly | Do not conclude |
|---|---|---|
| `off` | Can report success before even the local flush; transactions just acknowledged can be lost in a crash. | It is not the same as turning `fsync` off; do not change it for the whole cluster just because some transactions can accept the loss. ✅[^wal] |
| `local` | Waits for the WAL to be durable on the primary, not for the standby. | Does not guarantee that what was just written can be read on the standby. ✅[^wal] |
| `remote_write` | Waits for the local flush and for the standby to write to its file system. | A crash of the standby's operating system is not a process crash: the data is not necessarily durable on that side's disk yet. ✅[^wal] |
| `on` (default) | Waits for the local flush and for the durable flush on the required synchronous standbys. | The standby may not have replayed yet. If `synchronous_standby_names` is empty (the default), it **does not wait for any standby**. ✅[^wal][^repcfg] |
| `remote_apply` | Also waits until the commit record has been replayed on the required synchronous standbys. | Does not apply to any replica you happen to pick, or to an old snapshot that is already open. Fewer synchronous standbys than the configuration asks for can make commits wait. ✅[^wal][^standby][^iso] |

If `synchronous_standby_names` is empty, all four modes **other than `off`** give only the local-flush guarantee, like `on`; choosing `remote_apply` on its own does not turn an asynchronous replica into a synchronous one. ✅[^wal][^repcfg]

**A commit that waits for a synchronous standby gets no deadline from the statement timeouts.** The commit may never finish if the synchronous standby has crashed. ✅[^standby] While it waits, `statement_timeout` and `transaction_timeout` cannot cut the wait short. Cancelling the backend (`pg_cancel_backend`, or a cancel sent by the client) only stops the wait: the transaction **has already committed locally**, and the client gets the WARNING "canceling wait for synchronous replication … The transaction has already committed locally" together with the success tag (`INSERT 0 1`). Do not treat a cancel or a client-side timeout as "not written". Review lab on 18.3/19.0, with `synchronous_standby_names='*'` on the primary: while replay was paused on the standby, `off`, `local`, `remote_write` and `on` returned at once (the standby still had 0 rows), while `remote_apply` sat at `wait_event=SyncRep`; with the standby stopped, `local` returned at once, while `on` was still at `SyncRep` after 4 s even with `statement_timeout=1s` or `transaction_timeout=1s`, and gave the WARNING above after `pg_cancel_backend`. With `synchronous_standby_names` empty, all four modes other than `off` returned at once even while replay was paused. ✅[^rerun]

**Experiment, two PostgreSQL processes with separate data directories:** the standby is running and confirmed to be in the `paused` state; the primary inserts the row `id=99` and commits, with no synchronous standby configured. A new read on the standby gets **0** rows. After resuming, and waiting until the replay position reaches the point taken on the primary **after the commit**, a new query gets **1**. So "the primary reported success" is not a *read-your-writes* contract on an arbitrary replica. The lab uses a Unix socket on one machine and does not measure real network latency. ✅[^lab][^admin][^standby]

**Designing read-after-write:** the simplest option is a new read on the primary that just acknowledged the write. The other is to pass along a WAL position (*log sequence number*, LSN) **no earlier than the commit record**, wait until the right standby, on the same WAL history, has applied up to that point, and only then open the read snapshot. The lab takes `pg_current_wal_flush_lsn()` after the commit, with `synchronous_commit=on` and no synchronous standby. With `off`, the flushed position can still be behind the transaction that was just acknowledged: do not treat that measurement as the same guarantee. PG18 can compare `pg_last_wal_replay_lsn()` with the target in a wait loop that has a deadline; past the deadline, switch to the primary or report "not yet in sync". PG19 adds `WAIT FOR LSN ... WITH (MODE 'standby_replay', TIMEOUT '10s')`; the lab ran it separately on 19.0. Do not compare raw LSN numbers between two clusters, or across timelines that branched after a failover. `write_lag`/`replay_lag` are not an exact countdown to catching up. ✅[^wait][^wal][^admin][^mon][^pitr][^lab]

**Reads on a standby can be cancelled.** Replay conflicts with a query running on the standby when it meets a `VACUUM` cleanup record that removes rows the query's snapshot can still see, or an `ACCESS EXCLUSIVE` lock taken on the primary. Replay waits at most `max_standby_streaming_delay` (default 30 s), then cancels the running statement; a session sitting idle in a transaction has its **whole connection terminated** (the manual states this for lock conflicts; the lab below saw it for cleanup conflicts too). `hot_standby_feedback=on` (default `off`) avoids cleanup conflicts, at the price of the primary keeping dead rows longer; it does not avoid lock conflicts. ✅[^hot][^repcfg] Review lab on 18.3/19.0, standby with `max_standby_streaming_delay=2s`, a 1,000-row table: a `REPEATABLE READ` transaction on the standby reads the table and then sits idle; the primary runs `DELETE` on 500 rows, then `VACUUM` (truncating 18 → 9 pages). After the wait limit, the standby session is terminated: `FATAL` `40001` "terminating connection due to conflict with recovery", detail "User query might have needed to see row versions that must be removed". If the session is running a statement at that moment (`pg_sleep`), only that statement is cancelled: `ERROR` `40001` "canceling statement due to conflict with recovery", with the same detail. With feedback on, same scenario: `VACUUM` leaves the 500 dead rows "not yet removable" and truncates no pages, and the standby transaction reads on and commits. But if the rows were deleted before the standby's snapshot (and the feedback had been updated), `VACUUM` still removes them and truncates the empty pages at the end of the table (18 → 9); the `ACCESS EXCLUSIVE` lock of that truncation still terminates a session holding a table lock, detail "User was holding a relation lock for too long". An application that reads from a replica must drop a terminated connection, open a new one and retry, or fall back to the primary. ✅[^rerun]

## 2. Sync at the cluster level, the table level or the business level?

| Mechanism | Unit and path | Fits | Boundary |
|---|---|---|---|
| Physical streaming | A cluster-level base backup + physical WAL, replayed by the standby | A standby and read load; primary and standby must have the same major version and the same hardware architecture | Cannot pick one table; an accidental delete is replayed too. Read queries on the standby can be cancelled, or the session terminated, when replay conflicts with them (§1). Avoid two primaries that both accept writes after a failover: fence off the old write path before switching the traffic. ✅[^standby][^hot][^fail] |
| Logical publication/subscription | The publisher publishes changes; by default the subscriber copies the initial data, then applies the changes to the published tables | Moving part of the data, including between compatible major versions | `UPDATE`/`DELETE` need a *replica identity* to find the right row at the target, usually the primary key. If the source uses an identity other than `FULL`, the target also needs a matching identity on the same or fewer columns. `FULL` can cost more. DDL is not carried over; a constraint or schema error can stop the apply. ✅[^pub][^sub][^restr][^conf] Without a usable identity, the `UPDATE`/`DELETE` fails **on the publisher**, in the application's own transaction (below). ✅[^pub][^lab1204] |
| Change data capture (CDC), reading the change stream | A consumer uses logical decoding and stores the position it has processed | Building a search index or a projection outside PostgreSQL | After a crash it can receive records again; a slot retains WAL if the consumer falls behind. Monitor `restart_lsn`, `confirmed_flush_lsn`, the WAL size and the retention limit; trade the disk limit against the risk of having to resync. ✅[^decode][^repcfg] |
| Business outbox | The application writes an intent with an `event_id`; a worker sends content with business meaning | For example "order approved", not just "UPDATE one row" | Needs a deduplication and ordering contract at the consumer; see [outbox](queues-and-events.md). |

**Logical lab:** two databases in one cluster, with the target table **created beforehand**. The publication publishes only `sync_item`; after the initial copy, the target saw `before`, then `[after,second]`, then `[after]`. `ADD COLUMN extra` did not create the column at the target; the target's identity sequence had still not handed out any number, even though the id values in the rows had been copied. The lab creates the logical slot before it creates the subscription in the same cluster, so that it does not wait on the very transaction that creates the slot. ✅[^lab][^sub][^restr]

**No replica identity: the source write fails.** A replica identity is the set of columns written to the WAL to say *which* row an `UPDATE` or `DELETE` changed, like the address on a change-of-details form; by default it is the primary key. A table in a publication that publishes updates or deletes, with identity `NOTHING`, or `DEFAULT` and no primary key, cannot take those statements: the error is raised on the publisher. `INSERT` works regardless. `FULL` makes the whole old row the identity, and the manual calls it a fallback, because without a suitable index the subscriber has to search for the row inefficiently. ✅[^pub][^alter] Lab on 18.7, same on 17.12 ✅[^lab1204]:

```sql
CREATE TABLE noid (a int, b text);               -- no primary key: identity DEFAULT finds no key
CREATE PUBLICATION p_all FOR TABLE noid, pk_t;   -- publishes insert, update, delete, truncate
INSERT INTO noid VALUES (3, 'z');                -- INSERT 0 1
UPDATE noid SET b = 'x2' WHERE a = 1;
-- ERROR:  55000: cannot update table "noid" because it does not have a replica identity and publishes updates
-- HINT:  To enable updating the table, set REPLICA IDENTITY using ALTER TABLE.
DELETE FROM noid WHERE a = 2;
-- ERROR:  55000: cannot delete from table "noid" because it does not have a replica identity and publishes deletes
ALTER TABLE noid REPLICA IDENTITY FULL;          -- then: UPDATE 1, DELETE 1
```

| Case | Result |
|---|---|
| The same `UPDATE`/`DELETE` on a table with a primary key, on a table in a publication with `publish = 'insert'`, on a table in no publication | `UPDATE 1`, `DELETE 1` |
| The server's `wal_level` | The error came at the default `replica` too (where `CREATE PUBLICATION` only warns `"wal_level" is insufficient to publish logical changes`): the check is on publication membership |
| `REPLICA IDENTITY USING INDEX` on a unique index over a nullable column | `42809: index "ui_a" cannot be used as replica identity because column "a" is nullable`; after `SET NOT NULL` the index is accepted and `UPDATE` works |
| `REPLICA IDENTITY NOTHING` on a table that has a primary key | The same `55000` error |
| End to end, `wal_level = logical`, a subscription in a second database of the same cluster: table with `FULL` and no key or index on either side | The subscriber applied the `UPDATE` and the `DELETE` |
| End to end: primary key on the publisher only, no key or index on the subscriber | The initial copy arrived; the first `UPDATE` stopped the apply worker: `logical replication target relation "public.pk_pub_only" has neither REPLICA IDENTITY index nor PRIMARY KEY and published relation does not have REPLICA IDENTITY FULL`, repeated on each restart (`apply_error_count` 1 on 18.7, 2 on 17.12 when read) |

So add the primary key (or a unique index on `NOT NULL` columns with `USING INDEX`) on both sides before a table joins a publication; keep `FULL` for tables that have no key, and give the subscriber an index it can use. ✅[^pub][^lab1204]

**An important version difference:** with PostgreSQL **18**, native logical replication does not sync sequence values. PostgreSQL **19** can publish sequences: an initial copy, or on request with `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`; it **does not stream every `nextval()` continuously**, and DDL still has to be coordinated. Do not take the **tables-only** publication result above as proof that PG19 lacks this feature. The sequence-refresh feature was checked against the manual, not run in the lab. ✅[^restr][^seq19][^rel19]

## 3. A backup is proven only when it restores

| Goal | Option | Check and limits |
|---|---|---|
| Move one database, or restore selected objects | `pg_dump -Fc`, then `pg_restore` into an empty database; the dump has a consistent snapshot. Cluster-level roles and tablespaces are not in a single-database dump. | The lab ran a real restore, then compared the **110,000** `feed` rows by count and by a checksum over four columns sorted by id; it also checked the unique constraint of `purchase`. It was the same cluster, so the roles already existed; this is not a test of restoring the whole environment. ✅[^dump][^restore][^lab] |
| Take the **whole cluster** back to just before the fault: PITR (*point-in-time recovery*) | A physical base backup that finished before the target point + an **unbroken** WAL chain from the start of the backup to that point. Recover into a new directory, with the right timeline and target. | The lab creates the restore point `lab_keep_42` after inserting 42, then deletes 42 on the primary. A separate cluster recovers to the restore point: the primary has **0**, the recovered cluster has **1**. An SQL dump cannot be the base for PITR. ✅[^base][^pitr][^lab] |
| Survive the loss of a whole region or a broken device | Keep separate backups, with access rights and encryption keys that can be recovered; rehearse a clean recovery | This doc uses two design measures that the PostgreSQL manual does not define: **RPO** (*recovery point objective*) = how much data, measured in time, you may lose; **RTO** (*recovery time objective*) = the accepted outage, measured from the incident until the application reads and writes correctly, not just the time to copy files. The manual states what can be lost under each configuration: asynchronous streaming loses transactions that committed but had not reached the standby, in proportion to the lag at failover; `synchronous_commit=on` with a synchronous standby loses no acknowledged transaction unless the primary and every synchronous standby lose their storage together; PITR has only the archived WAL segments, and `archive_timeout` caps the age of the part not yet archived. ✅[^standby][^wal][^pitr] After a failover there is also the time to build a new standby. ✅[^fail] The local lab does not measure these two targets. |

**Rehearsal checklist:** (1) choose data to check, from before and after a point in time; (2) recover in a cluster that takes no traffic; (3) check constraints, privileges, sequences for the next write and business queries, not just that the server opens its port; (4) record the data actually lost and the time until the service was open; (5) verify again after a major upgrade. Do not keep the only WAL store on the same disk as the primary, as the lab does for illustration. ✅[^pitr][^dump][^standby]

## References
- [Write-Ahead Logging](https://www.postgresql.org/docs/18/wal-intro.html) — PostgreSQL Global Development Group, living. Backs: the write order. [^intro]
- [Write Ahead Log](https://www.postgresql.org/docs/18/runtime-config-wal.html) — same author, living. Backs: the acknowledgement levels. [^wal]
- [Log-Shipping Standby Servers](https://www.postgresql.org/docs/18/warm-standby.html) — same author, living. Backs: streaming and synchronous standbys. [^standby]
- [Replication](https://www.postgresql.org/docs/18/runtime-config-replication.html) — same author, living. Backs: defaults and slot retention. [^repcfg]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — same author, living. Backs: old snapshots. [^iso]
- [System Administration Functions](https://www.postgresql.org/docs/18/functions-admin.html) — same author, living. Backs: LSN, pause and resume. [^admin]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — same author, living. Backs: the limits of the lag figures. [^mon]
- [WAIT](https://www.postgresql.org/docs/19/sql-wait.html) — same author, living. Backs: the PG19-only command. [^wait]
- [Failover](https://www.postgresql.org/docs/18/warm-standby-failover.html) — same author, living. Backs: fencing the old primary and restoring service. [^fail]
- [Publication](https://www.postgresql.org/docs/18/logical-replication-publication.html) — same author, living. Backs: identity and table changes; §2 `UPDATE`/`DELETE` without a usable replica identity fail on the publisher, `INSERT` always works, `FULL` as a fallback, a matching identity on the subscriber (read 2026-12-04). [^pub]
- [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) — same author, living; read 2026-12-04. Backs: §2 `REPLICA IDENTITY` forms; the option matters only when logical replication is in use. [^alter]
- [Restrictions](https://www.postgresql.org/docs/18/logical-replication-restrictions.html) — same author, living. Backs: DDL and sequences in 18. [^restr]
- [Conflicts](https://www.postgresql.org/docs/18/logical-replication-conflicts.html) — same author, living. Backs: conflicts at the target. [^conf]
- [Logical Decoding Concepts](https://www.postgresql.org/docs/18/logicaldecoding-explanation.html) — same author, living. Backs: the processed position, redelivery, slots. [^decode]
- [CREATE SUBSCRIPTION](https://www.postgresql.org/docs/18/sql-createsubscription.html) — same author, living. Backs: the same cluster, and slots. [^sub]
- [Replicating Sequences](https://www.postgresql.org/docs/19/logical-replication-sequences.html) — same author, living. Backs: PG19 sequences and the limits of refresh. [^seq19]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — same author, 2026. Backs: the new features. [^rel19]
- [pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html) — same author, living. Backs: what a dump covers. [^dump]
- [pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html) — same author, living. Backs: restoring an archive. [^restore]
- [pg_basebackup](https://www.postgresql.org/docs/18/app-pgbasebackup.html) — same author, living. Backs: the physical copy. [^base]
- [Continuous Archiving and Point-in-Time Recovery](https://www.postgresql.org/docs/18/continuous-archiving.html) — same author, living. Backs: the WAL chain, targets and timelines. [^pitr]
- [Hot Standby](https://www.postgresql.org/docs/18/hot-standby.html) — same author, living. Backs: conflicts between standby queries and replay, `hot_standby_feedback`. [^hot]
- [Recovery and replication experiment](../../research/postgresql/application-lab/run.sh) — the test on both versions. [^lab]
- Review lab on 2026-12-01 — images `postgres:latest` (18.3) and `postgres:19` (19.0), primary and streaming standby in two containers on a private Docker network (`pg_basebackup -R -X stream -C -S sb1`, standby with `max_standby_streaming_delay=2s`): `INSERT` at each `synchronous_commit` level with `synchronous_standby_names` empty or `'*'`, with the standby's replay paused or the standby stopped, reading `wait_event` after 2–4 s, then `pg_cancel_backend`; a `REPEATABLE READ` transaction on the standby while the primary ran `DELETE` + `VACUUM`, with and without `hot_standby_feedback`. Rerun the same day on the same two images, with the standby as a second postmaster in the same container (`pg_basebackup -R -X stream -C -S sb1`, `max_standby_streaming_delay=2s`), a 1,000-row table, `autovacuum_enabled=off`, `psql` with `\set VERBOSITY verbose`: a standby session idle after `SELECT count(*)` → `FATAL: 40001: terminating connection due to conflict with recovery`; a session running `SELECT pg_sleep(6), count(*)` → `ERROR: 40001: canceling statement due to conflict with recovery`; feedback on, then `DELETE` + `VACUUM` after the standby had opened its snapshot → `500 are dead but not yet removable`, `pages: 0 removed`, and the standby transaction committed normally; feedback on, `DELETE` first, then a 12 s wait for the feedback to update, and only then a snapshot opened on the standby and `VACUUM` → `truncated 18 to 9 pages`, and the standby session was terminated with the detail "User was holding a relation lock for too long". Backs: §1 commits waiting for a synchronous standby, standby reads cancelled or terminated. [^rerun]
- Review-additions lab, 2026-12-04 — [`research/postgresql/review-additions-2026-12-04/`](../../research/postgresql/review-additions-2026-12-04/README.md), `run.sh` on `postgres:18` (18.7, `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`) and `postgres:17` (17.12, `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`), Docker Desktop 29.9.2 linux/amd64. `out/f11-pg18.txt` (default `wal_level = replica`, line 12): lines 32 (the `wal_level` warning), 53 (`INSERT 0 1`), 55–56 and 59–60 (the two `55000` errors with their hints), 65–77 (key, insert-only publication, unpublished table: `UPDATE 1`/`DELETE 1`), 85–91 (`FULL`, then `UPDATE 1`, `DELETE 1`), 99 (`42809`), 110 (`USING INDEX` after `SET NOT NULL`), 116 (`NOTHING`); `out/f11-pg17.txt` lines 55 and 59. End to end (`wal_level = logical`): `out/f11-e2e-pg18.txt` lines 52 and 61–62 (publisher and subscriber rows after the `UPDATE` and `DELETE`), 82 (`apply_error_count` 1) and 92 (the apply error); `out/f11-e2e-pg17.txt` lines 61, 82 and 92. [^lab1204]

## Related
- [Rerun the lab](reproduce-lab.md)
- [Running the application and changing data while it serves](operations-and-migrations.md)

# Review additions lab, PostgreSQL part, 2026-12-04 (T-97)

Probes behind five additions approved under T-97 ("Decide on the scope additions the 2026-12-01 doc review did not
apply"). The findings come from `research/_audit/copilot-docs-review-2026-12-01/fixes/` (`pg-sql.md` F5,
`pg-ops.md` F8, F11 and F16, `pg-tx.md` F12). The Java item (virtual-thread pinning) is in
`research/java/vthread-pinning-2026-12-04/`.

**Plan and estimate (written before the main run):** smoke test of each SQL file on `postgres:18` first (done,
about 2 minutes), then `bash run.sh`, about 3 minutes: every case on PostgreSQL 18 and on 17, then two real
`pg_upgrade` runs. Behaviour, errors, exit codes and counts only; nothing here is a timing.

**Setup:** Windows 11 Pro x64 (10.0.26300), Docker Desktop 29.9.2 with the linux/amd64 engine (WSL 2), Git Bash.
Run 2026-12-04 00:49–00:51 UTC (`out/env.txt`). Images, pinned by tag and recorded by digest in `out/env.txt`:

| Image | Digest | `SELECT version()` | Size (unpacked) |
|---|---|---|---|
| `postgres:18` (local) | `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` | `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)` | 669,597,069 bytes |
| `postgres:17` (downloaded for this lab, approved for F16) | `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9` | `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1)` | 665,172,756 bytes |

Both images are Debian 13.8 with the same `libc6 2.41-12+deb13u5` and `libicu76 76.1-4`, which is why the
PostgreSQL 17 binaries copied out of `postgres:17` run inside the `postgres:18` container for `pg_upgrade`.
Every server ran with default settings except the options named below. Every `psql` run uses `-X -a`
(no `.psqlrc`, every input line echoed) with `\set VERBOSITY verbose`, so SQLSTATE codes and the source
location of each error are in the outputs.

## Files

| File | What it is |
|---|---|
| `run.sh`, `lib.sh` | The exact commands: start each container, run each SQL file, write `out/`, remove containers and volumes |
| `f5-without-overlaps.sql` | F5: `PRIMARY KEY`/`UNIQUE (room, period WITHOUT OVERLAPS)` with and without `btree_gist`, overlap, `empty`, plain `UNIQUE`, NULL room, hand-written `EXCLUDE` |
| `f8-not-null.sql` | F8: `ADD CONSTRAINT … NOT NULL … NOT VALID`, its lock, a new NULL, `VALIDATE` with and without an old NULL, `SET NOT NULL` with no CHECK, with a validated CHECK, with a `NOT VALID` CHECK, and over a `NOT VALID` not-null constraint, all under `client_min_messages = debug1` |
| `f8-counters-*.sql` | F8: `pg_stat_user_tables.seq_scan`/`seq_tup_read` read in a new session before and after `SET NOT NULL` on two 1,000-row tables |
| `f11-replica-identity.sql` | F11: `UPDATE`/`DELETE` on published tables with no key, with a key, insert-only publication, unpublished, `FULL`, `USING INDEX`, `NOTHING` (default `wal_level = replica`) |
| `f11-sub-*.sql` | F11 end to end (`wal_level = logical`): publisher and subscriber databases in one cluster; a `FULL` table with no key on either side, and a table with a key on the publisher only |
| `f12-prepare.sql`, `f12-check.sql` | F12: server started with `transaction_timeout=1s` and `max_prepared_transactions=5`; session A prepares `tx1`, sleeps 3 s in the shell, then runs a control transaction; session B looks for `tx1`, its locks, a blocked `UPDATE`, `COMMIT PREPARED` |
| `f16-old-cluster.sql`, `f16-new-cluster.sql`, `f16-after-analyze.sql`, `f16-upgrade.sh` | F16: a real `pg_upgrade` from 17.12 to 18.7 and from 18.7 to 18.7 (same image), statistics before and after, the two `vacuumdb` commands pg_upgrade prints |
| `out/env.txt` | Date, Docker, image digests and sizes, Debian packages, the `--help` lines of `pg_upgrade` and `vacuumdb` |
| `out/f5-pg18.txt`, `out/f5-pg17.txt` | F5 raw output |
| `out/f8-pg18.txt`, `out/f8-pg17.txt`, `out/f8-counters-pg18.txt`, `out/f8-counters-pg17.txt` | F8 raw output |
| `out/f11-pg18.txt`, `out/f11-pg17.txt`, `out/f11-e2e-pg18.txt`, `out/f11-e2e-pg17.txt` | F11 raw output |
| `out/f12-pg18.txt`, `out/f12-pg17.txt` | F12 raw output |
| `out/f16-upgrade-17-to-18.txt`, `out/f16-upgrade-18-to-18.txt` | F16 raw output |

## Results

| Case | 18.7 | 17.12 |
|---|---|---|
| F5 `PRIMARY KEY (room, period WITHOUT OVERLAPS)`, `room text`, no `btree_gist` | `42704: data type text has no default operator class for access method "gist"` (same for `integer`) | `42601: syntax error at or near "WITHOUT"` |
| F5 the same with `btree_gist` | Constraint `contype p`, `conperiod t`; index `booking_pkey` is GiST, `indisunique t`, `indisexclusion t` | — |
| F5 overlap `[09:59,10:01)` against `[09:00,10:00)` | `23P01: conflicting key value violates exclusion constraint "booking_pkey"` with a `DETAIL` naming both keys; back-to-back `[10:00,11:00)` and another room accepted | — |
| F5 `'empty'` | `23514: empty WITHOUT OVERLAPS value found in column "period" in relation "booking"` | — |
| F5 plain `UNIQUE (room, period)` | Overlap accepted; identical range `23505` | same |
| F5 `UNIQUE (…WITHOUT OVERLAPS)` (not PK), NULL room | Two overlapping rows with NULL room accepted; NULL period accepted; `empty` `23514` | — |
| F8 `ADD CONSTRAINT m2_v_nn NOT NULL v NOT VALID` | `AccessExclusiveLock`; `contype n`, `convalidated f`; `attnotnull t`; a new NULL `23502` | `42601: syntax error at or near "NOT"` |
| F8 `VALIDATE` with an old NULL | `23502: column "v" of relation "m2" contains null values` | — |
| F8 `VALIDATE` after repair | `ShareUpdateExclusiveLock`; `convalidated t` | — |
| F8 `SET NOT NULL`, no CHECK | `DEBUG: verifying table "m_scan"`, `AccessExclusiveLock`; `seq_scan` 1 → 2, `seq_tup_read` 0 → 1000 | same |
| F8 `SET NOT NULL`, validated `CHECK (qty IS NOT NULL)` | `DEBUG: existing constraints on column "m.qty" are sufficient to prove that it does not contain nulls`, `AccessExclusiveLock`; `seq_scan` 2 → 2, `seq_tup_read` 1000 → 1000 | same |
| F8 `SET NOT NULL`, CHECK still `NOT VALID` | `DEBUG: verifying table "m_nv"` (scans) | same |
| F8 `SET NOT NULL` over a `NOT VALID` not-null constraint | `DEBUG: verifying table "m3"`, `AccessExclusiveLock`; the constraint becomes `convalidated t` | — (no such constraint in 17) |
| F11 `UPDATE`/`DELETE`, no key, default identity, publication of all actions | `55000: cannot update table "noid" because it does not have a replica identity and publishes updates`, `HINT: To enable updating the table, set REPLICA IDENTITY using ALTER TABLE.`; `DELETE` likewise; `INSERT` works; also at `wal_level = replica` | same |
| F11 primary key / insert-only publication / unpublished / `FULL` / `USING INDEX` on a `NOT NULL` unique index | `UPDATE 1`, `DELETE 1` | same |
| F11 `USING INDEX` on a nullable column | `42809: index "ui_a" cannot be used as replica identity because column "a" is nullable` | same |
| F11 `REPLICA IDENTITY NOTHING` on a table with a key | `55000` as above | same |
| F11 end to end, `FULL` on the publisher, no key or index on either side | Subscriber shows the `UPDATE` (`x2`) and the `DELETE` | same |
| F11 end to end, key on the publisher only | Initial copy arrives; the `UPDATE` stops the apply worker: `logical replication target relation "public.pk_pub_only" has neither REPLICA IDENTITY index nor PRIMARY KEY and published relation does not have REPLICA IDENTITY FULL`; `apply_error_count` ≥ 1 | same |
| F12 prepared `tx1` under server-wide `transaction_timeout=1s`, session idle 3 s | `tx1` still listed from session A and from a new session B; its `RowExclusiveLock` and `transactionid` lock have no `pid`; B's `UPDATE` of the same row `55P03` under `lock_timeout=500ms`; `COMMIT PREPARED 'tx1'` ends it, then B's `UPDATE` succeeds (`bal` 111) | same |
| F12 control: ordinary `BEGIN` idle 3 s | `FATAL: 25P04: terminating connection due to transaction timeout`; psql exit 2 | same |
| F16 17.12 → 18.7, new cluster from 18 `initdb` defaults | Old `Data page checksum version: 0`, new `1`; `pg_upgrade --check`: `old cluster does not use data checksums but the new one does`, exit 1; with `initdb --no-data-checksums`: compatible | 18 → 18: both `1`, compatible |
| F16 `pg_upgrade` end | `Some statistics are not transferred by pg_upgrade.` and the two `vacuumdb` commands, exit 0 | same text on 18 → 18 |
| F16 new cluster before any `ANALYZE` (autovacuum off) | `pg_stats` rows as in the old cluster (orders 5, expression index 1, plain_t 2), `reltuples`/`relpages` the same; `pg_stats_ext` 0 rows, the `orders_city_zip` object exists; `analyze_count` 0; estimate `rows=2` (old cluster: `rows=200`) | same |
| F16 `vacuumdb --all --analyze-in-stages --missing-stats-only` | Three stages (1 target, 10 targets, default); `orders` analyzed (`analyze_count` 3), `plain_t` not (0); `pg_stats_ext` back, estimate `rows=200` | same |
| F16 `vacuumdb --all --analyze-only` | `orders` 4, `plain_t` 1 | same |

## Run

```bash
bash run.sh     # about 3 minutes; writes out/
```

## Not run

- **PostgreSQL 19.** Only `postgres:18` and `postgres:17` were approved. The fix files' earlier 19.0 runs are their own
  evidence; this lab adds nothing on 19.
- **`pg_upgrade` from versions older than 17,** `--link`/`--clone`/`--swap` modes and `--no-statistics`
  (`--help` lists it, `out/env.txt`); only the default copy mode ran.
- **Statistics of an extension** (the `pg_upgrade` manual names custom statistics added by an extension as not
  transferred): no such extension was installed.
- **F11 with a subscriber in another cluster:** the publisher and subscriber were two databases in one cluster, as in
  the application lab; the behaviour checked is per table, not per cluster.

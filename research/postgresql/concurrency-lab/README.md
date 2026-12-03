# PostgreSQL concurrency lab

Scripts and raw output behind four knowledge docs:
- `knowledge/postgresql/advisory-locks.md` (footnote [^24]);
- `knowledge/postgresql/locking-deep-dive.md` ([^lab]);
- `knowledge/postgresql/transactions-and-isolation-deep-dive.md` ([^lab]);
- `knowledge/performance/code-review/problem-classes-orm-and-migrations.md` ([^pg-queue-lab]; only `queue-soft-block.sh`, see "Lock-queue soft block" below).

Each script opens several connections ("sessions") to one PostgreSQL server and runs a scripted interleaving: one session takes a lock, another waits, a third observes `pg_locks`, and so on. Every statement is logged with its start and end time, its result or SQLSTATE, and how long it took. Comparing the same scenario across server versions is the point of the lab.

## Versions

| Item | Version |
|---|---|
| PostgreSQL | 16.13 (`postgres:16`), 17.12 (`postgres:17`), 18.3 (`postgres:latest` on 2026-11-30), 19.0 (`postgres:19`), Docker images on linux/arm64, default settings |
| Node.js | 24.22.1 |
| Client libraries | node-postgres (`pg`) 8.22.0; TypeORM 0.3.31 and `reflect-metadata` only for `driver.mjs` (`package.json`) |
| Run | 2026-11-30 17:46–18:35 UTC (see "Run window" below); `artifact.mjs` and `cidx.mjs` on 17.12 and 18.3 also 2026-12-01 00:10 UTC |
| Re-run on x86-64 | 2026-12-02 08:14–08:23 UTC, the same versions on linux/amd64 (see "x86-64 re-run" below) |
| Re-run on Windows x64 native | 2026-12-02 16:48–16:59 UTC, the same versions as Windows builds, no container (see "Windows x64 native re-run" below) |

### Run window

- The 2026-11-30 window is the one the run's session recorded. The files in `out/` cannot confirm or narrow it:
  - every line of `out/<script>-<version>.txt` carries seconds since its scenario started, not a clock time;
  - git keeps no file times, and all of `out/` arrived in one commit on 2026-12-01;
  - the `out/serverlog-*.txt` excerpts hold no timestamps, although the server's log lines start with one by default (the 2026-12-02 logs in `out-amd64/` do).

  The only clock time in `out/` is the note "measured 2026-11-30 ~18:05 UTC" in `out/lock-table-exhaustion.txt`.
- Until 2026-12-02 this README gave the end as 18:20, while `locking-deep-dive.md` and `transactions-and-isolation-deep-dive.md` gave 18:35. All three now give 17:46–18:35, the window that holds both records. `advisory-locks.md` keeps 17:46–18:20 for the advisory-lock checks it cites.

### Images

The 18.3 server was the `postgres:latest` image on the arm64 machine on 2026-11-30: `out/tx-18.txt` prints `PostgreSQL 18.3 ... on aarch64-unknown-linux-gnu`. Tags move: on 2026-12-02 Docker Hub's `postgres:latest` pointed to 19.0 and `postgres:18` to 18.7. The commands below therefore pin the four versions the lab measured.

## How to run

```bash
# one server per measured version, on loopback only; lib.mjs expects ports 55416–55419
for v in 16.13 17.12 18.3 19.0; do
  major=${v%%.*}
  docker run -d --name pglab$major -e POSTGRES_HOST_AUTH_METHOD=trust -p 127.0.0.1:554$major:5432 postgres:$v
done
npm install
node tx.mjs 17              # every scenario of one script against 17.x
node locks.mjs 19 deadlock  # one scenario
```

Two-phase commit needs `max_prepared_transactions > 0`, so `patterns.mjs` runs it against an extra container:

```bash
docker run -d --name pg2pc17 -e POSTGRES_HOST_AUTH_METHOD=trust -p 127.0.0.1:55517:5432 postgres:17.12 -c max_prepared_transactions=5
PG2PC_PORT=55517 node patterns.mjs 17
```

The 2026-12-02 x86-64 re-run issued these `docker run` commands from PowerShell, one per version, with the same tags and ports (Bash does not run on that machine). The loop above was not run as written.

The lock-table exhaustion check ran in `psql` inside each container; the exact `DO` block and its output are in `out/lock-table-exhaustion.txt`. Server log lines (`log_lock_waits`, `log_lock_failures`, deadlock reports) were read with `docker logs`; the excerpts are in `out/serverlog-<version>.txt`.

## Scripts

| Script | Scenarios |
|---|---|
| `lib.mjs` | The harness: sessions, timed statement log, `pg_locks` snapshot |
| `tx.mjs` | Settings, aborted transaction, savepoint, multi-statement message, dirty/nonrepeatable/phantom reads, REPEATABLE READ snapshot start, lost updates, the manual's `website.hits` and `mytab` examples, write skew, sequences, statement/idle/transaction timeouts, read-only, deferrable |
| `locks.mjs` | Both conflict tables, the lock each statement takes, row locks and row waiters, foreign-key key-share locks, the lock queue, deadlocks, `NOWAIT`/`SKIP LOCKED`, unique-key waits, `ON CONFLICT`, savepoint release, `FOR UPDATE` re-check, fast-path locks, lock-wait logging |
| `patterns.mjs` | Job queue with and without `SKIP LOCKED`, upsert against read-then-write counters, version check, `LISTEN`/`NOTIFY`, prepared transactions, session-level advisory locks |
| `advisory.mjs` | Every measured claim of `advisory-locks.md`: catalog facts, the worked example, `lock_timeout` scope, release on error, savepoints, a second database, two flows at each isolation level, the `hashtext` collision |
| `verify2.mjs` | Locks released on a division-by-zero error, autocommit, the `bigint` key form, a shared request behind a waiting exclusive one |
| `extra.mjs` | Lock-upgrade deadlock, claiming a job with `UPDATE ... RETURNING` |
| `artifact.mjs` | The "who waits for whom" query of `locking-deep-dive.md` §1 |
| `cidx.mjs` | Two uncommitted `CREATE INDEX` builds on one table |
| `driver.mjs` | How node-postgres and TypeORM report `55P03` and `25P02` |
| `advisory-order-proof.cjs` | Unmodified text-sorted advisory-lock SQL under a controlled deadlock schedule; forced ordering of three corrections; collision stress; four-client rotated benchmarks |
| `compare-runs.mjs` | Not a scenario: compares two output folders scenario by scenario (see "x86-64 re-run" and "Windows x64 native re-run") |
| `queue-soft-block.sh` | Not part of the Node.js harness: a bash and `psql` script, run inside the server's container, that shows a waiting `ACCESS EXCLUSIVE` request blocking a later reader without timing anything (see "Lock-queue soft block") |

### Single-statement advisory-order proof (2026-12-01)

The additional proof ran on OrbStack 2.2.5 / Docker 29.8.2, ARM64,
PostgreSQL 17.12 and 18.7, with 2 CPUs and 768 MiB per disposable container.
It used Node.js 24.22.1 and the already-declared `pg` 8.22.0 dependency.
The output is preserved in `out/advisory-order-pg17.json` and
`out/advisory-order-pg18.json`. These supplement, not replace, the older
18.3 results above.

Run only against a disposable local server: the script creates/replaces the
test-only `lab_lock_bls` function. For example, after starting a dedicated
server at loopback port 55417 with `deadlock_timeout=100ms`:

```bash
node advisory-order-proof.cjs 55417 /tmp/advisory-order-rerun.json
```

The first argument is the PostgreSQL port; the second is a new output file.
The script uses the local `postgres` user/database without a password.
Bind any trust-authenticated test server to loopback only.

Two temporary blocker transactions coordinate arrival; the two transactions
under test execute the original SQL unchanged. The natural stress check
removes the blockers and starts 200 pairs per strategy.
Benchmarks use four persistent clients, 256 transactions/client/round and
three rotated rounds. Each transaction includes BEGIN, SET LOCAL, locking
and COMMIT. The artificial-delay workload adds a 2 ms timer per lock-stage
client query; it is not a measurement of production network latency.

## x86-64 re-run (2026-12-02)

The same scripts, unchanged, on x86-64 instead of arm64, to check the commands above and to give a run whose clock times are recorded.

| Item | Value |
|---|---|
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), Docker Desktop 29.9.2 with its linux/amd64 engine |
| PostgreSQL | 16.13, 17.12, 18.3 and 19.0 from `postgres:16.13`, `postgres:17.12`, `postgres:18.3` and `postgres:19.0` (index digests `sha256:5d143123…`, `97fb5337…`, `7e32e983…` and `4ea94de5…` on 2026-12-02), `x86_64-pc-linux-gnu` builds, default settings; four more containers with `max_prepared_transactions=5` on ports 55516–55519 |
| Client | Node.js 24.22.1 (Windows x64); `npm install --ignore-scripts` gave pg 8.22.0, TypeORM 0.3.31 and reflect-metadata 0.2.2 |
| Run | 2026-12-02 08:14:33–08:23:16 UTC, in the order `tx`, `locks`, `patterns`, `advisory`, `verify2`, `extra`, `artifact`, `cidx`, `driver`, then `patterns` against the two-phase-commit servers; each script's start and end time is in `out-amd64/run-window.txt` |
| Load | Other lab jobs shared the machine: the load average of the WSL 2 virtual machine that runs the containers was 29.4 at the start and 23.5 at the end |
| Not re-run | The lock-table exhaustion `DO` block and `advisory-order-proof.cjs` |

`compare-runs.mjs` compares every scenario block of `out/` with `out-amd64/` (for `locks`, the four scenarios of `locks2-*` replace the older ones). It first removes what is expected to differ: times, durations, process ids, transaction ids and version build strings. The result is in `out-amd64/compare-with-arm64.txt`. Of 268 blocks (67 scenarios × 4 versions):
- 221 were identical;
- 12 differed only by a `NOTICE: table "..." does not exist, skipping` that the x86-64 run printed: its servers were new, while the arm64 `locks2-*` re-run and the arm64 `cidx-*` runs found those tables already there;
- 19 had the same lines in another order (statements that ended at the same moment);
- 16 differed in content, all in outcomes that depend on timing:

| Scenario | arm64, 2026-11-30 | x86-64, 2026-12-02 |
|---|---|---|
| `advisory.mjs` `collisionDeadlock`: deadlocks among 600 statements, on 16 / 17 / 18 / 19 | 0 / 4 / 3 / 2 | 40 / 84 / 63 / 23 |
| `patterns.mjs` `upsertCounter`: the naive counter after 4 × 200 read-then-write increments, on 16 / 17 / 18 / 19 | `n` = 200 / 200 / 200 / 200, three `23505` errors each | `n` = 243 / 248 / 244 / 237, with 3 / 2 / 3 / 3 `23505` errors. `ON CONFLICT DO UPDATE` reached 800 on both machines |
| `patterns.mjs` `queueSkipLocked` and `extra.mjs` `claimUpdateReturning` | Which worker claimed which job, and how long each claim waited | Other assignments and waits; on both machines every one of the six jobs was claimed exactly once |

These counts depend on scheduling, and the machine was loaded, so they are recorded here as observations, not compared with the ranges the docs give. Apart from these rows, every result, SQLSTATE, deadlock victim and `pg_locks` row matched.

The server logs, cut to each version's `locks.mjs` run, are `out-amd64/serverlog-locks-<version>.txt`. As on arm64, the `log_lock_failures` line (`LOG: process ... could not obtain ShareLock on transaction ...`) appears on 18.3 and 19.0 and not on 16.13 or 17.12.

## Windows x64 native re-run (2026-12-02)

The same scripts, unchanged, against PostgreSQL servers running natively on Windows instead of in Linux containers. Smart App Control was off on the machine at the time. Earlier that day it was on; it did not block this lab, because the x86-64 run's servers were in Linux containers.

| Item | Value |
|---|---|
| Machine | The machine of the x86-64 re-run: Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB RAM |
| PostgreSQL | 16.13, 17.12, 18.3 and 19.0 from EDB's Windows x64 binary zips (`postgresql-<version>-<build>-windows-x64-binaries.zip` on `get.enterprisedb.com`, builds 16.13-3, 17.12-2, 18.3-3, 19.0-2). For 17.12 and 19.0 the zip's SHA-256 matched EDB's `.sha256` file and `postgres.exe` is Authenticode-signed by EnterpriseDB. For 16.13 and 18.3, EDB serves no `.sha256` file and no signed binaries for any build (1, 2 or 3; checked on 2026-12-02), so those two were used on the strength of the HTTPS download alone; their SHA-256 values are `cc80253219c9893f…` (16.13-3) and `d5e16a9317216731…` (18.3-3). `SELECT version()` printed `PostgreSQL 16.13, compiled by Visual C++ build 1944, 64-bit` and, from 17 on, `PostgreSQL 17.12 on x86_64-windows, compiled by msvc-19.44.35230, 64-bit` (18.3: `msvc-19.44.35225`) |
| Servers | Run as the user, not as a service. Each cluster made with `initdb -U postgres -A trust -E UTF8 --locale=en-US` with `TZ=UTC` set for `initdb`, so that `timezone` and `log_timezone` are `UTC` as in the Docker image (`Etc/UTC`); otherwise default settings (`dynamic_shared_memory_type = windows`). Started with `pg_ctl -D <data> -l <log> -o "-c listen_addresses=127.0.0.1 -p <port>" -w start` on ports 55416–55419, plus four clusters with `-c max_prepared_transactions=5` on 55516–55519; all eight stopped with `pg_ctl -m fast stop` after the run. The `defaults` scenario printed the same settings as in the containers |
| Client | Node.js 24.22.1 (Windows x64), the same `node_modules` as the x86-64 re-run: pg 8.22.0, TypeORM 0.3.31, reflect-metadata 0.2.2 |
| Run | 2026-12-02 16:48:19–16:59:18 UTC, the order and commands of the x86-64 re-run; each script's start and end time is in `out-win64/run-window.txt` |
| Load | Other lab jobs shared the machine (wave A). Windows has no load average, so `run-window.txt` records the CPU use and processor queue length at each step: 100 % CPU and queue lengths of 10–133 until the `driver.mjs` runs, then 21–88 % |
| Not re-run | The lock-table exhaustion `DO` block and `advisory-order-proof.cjs`, as on x86-64 |

`node compare-runs.mjs out-amd64 out-win64` compares this run with the x86-64 one (`out-win64/compare-with-amd64.txt`), and `node compare-runs.mjs out out-win64` with the arm64 one (`out-win64/compare-with-arm64.txt`). `compare-runs.mjs` now also removes the Windows version strings; on `out` against `out-amd64` it still gives the counts above. Of the 268 blocks, against x86-64:
- 215 were identical;
- 23 had the same lines in another order (statements that ended at the same moment);
- 30 differed in content:

| Scenario | x86-64 containers, 2026-12-02 | Windows x64 native, 2026-12-02 |
|---|---|---|
| `advisory.mjs` `collisionDeadlock`: deadlocks among 600 statements, on 16 / 17 / 18 / 19 | 40 / 84 / 63 / 23 | 6 / 1 / 5 / 2 |
| `patterns.mjs` `upsertCounter`: the naive counter after 4 × 200 read-then-write increments, on 16 / 17 / 18 / 19 | `n` = 243 / 248 / 244 / 237, with 3 / 2 / 3 / 3 `23505` errors | `n` = 279 / 267 / 259 / 255, with 0 / 0 / 1 / 1 `23505` errors. `ON CONFLICT DO UPDATE` reached 800 on every version |
| `patterns.mjs` `queueSkipLocked` and `extra.mjs` `claimUpdateReturning` | Which worker claimed which job, and how long each claim waited | Other assignments and waits; every one of the six jobs was again claimed exactly once, in each variant |
| `tx.mjs` `idleInTxnTimeout` (all four) and `transactionTimeout` (17–19) | The client received the server's `FATAL` (`25P03` or `25P04`), then `Connection terminated unexpectedly` | After the `FATAL`, node-postgres also reported `ECONNRESET read ECONNRESET` on every version. On 16.13, `idleInTxnTimeout` received only `ECONNRESET`, without the `25P03` message. Repeated five times each on 16.13 and 17.12 after the run, `idleInTxnTimeout` received `25P03`, then `ECONNRESET`, every time (`out-win64/idle-repeat.txt`) |
| `artifact.mjs` `monitoringQueries` on 16 / 18 / 19 | Rows in one order | The same rows in another order: the queries sort by process id, and Windows process ids do not grow with start order as they did in the containers |
| `locks.mjs` `rowLocksStorage` (all four) | Five `pg_locks` rows | The same five rows up to the 900-character cut of `lib.mjs`'s output; the cut falls at another place because Windows process ids have more digits |

Apart from these rows, every result, SQLSTATE, deadlock victim and `pg_locks` row matched. Against arm64, the same eight scenarios differ (29 blocks: 19.0's deadlock count, 2, is the same as on arm64), plus the 12 `DROP ... IF EXISTS` notices described above.

The counts in the first two rows depend on scheduling, and the machine was loaded, so they are observations, not measurements, and are not compared with the ranges the docs give. The `ECONNRESET` lines are not timing counts, but they were seen only on one machine, with one client library; why the `25P03` message was lost once on 16.13 was not investigated in this run. The follow-up of 2026-12-03 (next section) found the cause.

## Connection resets on native Windows (2026-12-03)

Why node-postgres reports `ECONNRESET` after a session-ending `FATAL` against a Windows server, and why the `FATAL` itself can be lost. The explanation, with its sources, is in `knowledge/postgresql/transactions-and-isolation-deep-dive.md` §3.7 ([^lab-reset]); this section says what ran and how to rerun it. Everything is in `windows-reset/`.

| File | What it does |
|---|---|
| `probe.mjs` | One connection per run; logs every event of the raw socket (`data` with the message types and SQLSTATEs in it, `end` for a received FIN, `sock-error`, `close`) and of the `pg` client, with milliseconds since the timeout was armed. Scenarios: `stmt` (`statement_timeout`, then `client.end()`), `idle` (`idle_in_transaction_session_timeout`), `idle-busy` (the same with the event loop blocked for 1.5 s from just before the timeout fires), `session` (`idle_session_timeout`), `terminate` (`pg_terminate_backend()` from a second session), `txn` (`transaction_timeout`, 17 and later). `--debug-log` sets `log_min_messages = debug3` and `log_disconnections = on` for the probe's session |
| `servers.ps1` | Native servers from EDB's Windows x64 zips: 16.13, 17.12, 18.3, 18.7 and 19.0 on ports 56416, 56417, 56418, 56487 and 56419, made and started as in the Windows re-run above |
| `linux-compare.sh` | The probe against the `postgres` images of the same five versions: from a `node:24.22.1-bookworm-slim` container sharing the server's network, and from the host through the published port |
| `close_modes.py` | Without PostgreSQL: a child process sends 24 bytes, then exits with the socket open, or after `close()`, `shutdown(SHUT_WR)` or a zero-timeout `SO_LINGER` close; the client reads at once or only 300 ms after the child exited |

| Run (2026-12-03 UTC) | Output |
|---|---|
| Windows 11 x64 native (Smart App Control off), Node.js 24.22.1, pg 8.22.0: every scenario once with `--debug-log` on all five versions, 01:35–01:36 | `out/win-native-detail.txt`; server logs `out/win-serverlog-<version>.txt` (the 16.13 log starts with one trial pass at 01:30) |
| The same: `idle`, `idle-busy` and `txn`, 20 runs per version, 01:36–01:43 | `out/win-native-repeat.txt` |
| `close_modes.py`, 10 runs per mode pair, Python 3.15.2 native (01:43) and in `python@sha256:63bb298d…` (01:44) | `out/close-modes-win64.txt`, `out/close-modes-linux.txt` |
| `linux-compare.sh` under Git Bash, Docker Desktop 29.9.2 linux/amd64, 01:46–01:50 | `out/linux-compare.txt`; server logs `out/linux-serverlog-<version>.txt` |

Results, as counts of runs:

| Case | Windows server, Windows client | Linux container, Linux client | Linux container, Windows host client |
|---|---|---|---|
| `idle` | 105 of 105: `25P03`, then `ECONNRESET` | 30 of 30: `25P03`, then end of stream | 5 of 5: `25P03`, then end of stream |
| `idle-busy` | 105 of 105: only `ECONNRESET` | 30 of 30: `25P03`, then end of stream | 5 of 5: `25P03`, then end of stream |
| `txn` | 84 of 84: `25P04`, then `ECONNRESET` | 24 of 24: `25P04`, then end of stream | not run |
| `session`, `terminate` | 5 of 5 each: `57P05` or `57P01`, then `ECONNRESET` | 5 of 5 each: the `FATAL`, then end of stream | `terminate` 5 of 5: `57P01`, then end of stream |
| `stmt` | 5 of 5: `57014`, the session answered `SELECT 1`; `client.end()` then ended in `ECONNRESET` | 5 of 5: the same, `client.end()` ended in end of stream | 5 of 5: as on Linux |

| `close_modes.py` (10 runs each) | Windows | Linux |
|---|---|---|
| exit with the socket open, client reads at once | 24 bytes, then reset (10054) | 24 bytes, then end of stream |
| exit with the socket open, client reads late | 0 bytes, then reset (10054) | 24 bytes, then end of stream |
| `close()` or `shutdown(SHUT_WR)`, then exit | 24 bytes, then end of stream | 24 bytes, then end of stream |
| zero-timeout `SO_LINGER` close, client reads late | 0 bytes, then reset (10054) | 24 bytes, then reset (104) |

To rerun: `npm install` in this folder (gives pg 8.22.0), then from `windows-reset/`, in PowerShell `.\servers.ps1 init -PgRoot <zips> -Work <dir>` and `start`, `node probe.mjs 127.0.0.1 56416 win-16.13 stmt,idle,idle-busy,session,terminate,txn 1 --debug-log`, `.\servers.ps1 stop ...`; `bash linux-compare.sh`; `python -I close_modes.py 10` natively and in a Linux container. The machine was loaded by other jobs; the counts are outcomes, not timings.

The server logs, cut to each version's `locks.mjs` run, are `out-win64/serverlog-locks-<version>.txt`. As in both container runs, the `log_lock_failures` line (`LOG: process ... could not obtain ShareLock on transaction ...`) appears on 18.3 and 19.0 and not on 16.13 or 17.12, and each version logged the same number of `could not obtain lock`, `deadlock detected` and `still waiting` lines as on x86-64.

## Lock-queue soft block (2026-12-03)

`queue-soft-block.sh` checks one claim without timing anything: a reader holds `ACCESS SHARE` in an open transaction, an `ALTER TABLE` then waits for `ACCESS EXCLUSIVE`, and a later `SELECT`, whose `ACCESS SHARE` does not conflict with the held lock, waits too. Each step waits for a state in `pg_stat_activity` (`idle in transaction`, or `wait_event_type = 'Lock'`), never for a fixed time, so the order of events is set by the script, not by the machine's speed.

| Step | Session | What it shows |
|---|---|---|
| 1 | `A_reader` | `BEGIN; SELECT count(*) FROM t;` then idle in transaction, holding `ACCESS SHARE` |
| 1 (control) | `control1` | `LOCK TABLE t IN ACCESS SHARE MODE NOWAIT` succeeds: `A_reader`'s lock alone blocks no reader |
| 2 | `B_alter` | `ALTER TABLE t ADD COLUMN c int` waits |
| 3 (control) | `control2` | The same `NOWAIT` request now fails: `ERROR:  could not obtain lock on relation "t"` |
| 4 | `C_select` | `SELECT * FROM t WHERE id = 1` waits |
| 5, 6 | monitor | `pg_locks` rows for `t` and `pg_blocking_pids()` of each session, as session names |
| 7 | `A_reader` | `COMMIT`; `B_alter` and `C_select` then finish, and `C_select` prints the header `id \| c`: it ran after the `ALTER` |
| 9 | all | The same queue on a new table, with `lock_timeout=10s` for `B_alter` only (through `PGOPTIONS`): again `C_select` is blocked by `{B_alter}` alone |
| 10 | all | `B_alter` fails with `ERROR:  canceling statement due to lock timeout`; `C_select` then finishes, printing the header `id` only, while `A_reader` is still `idle in transaction` with its `AccessShareLock` granted. Only the outcome is used, not how long anything took |

| Item | Value |
|---|---|
| PostgreSQL | 19.0 (`PostgreSQL 19.0 (Debian 19.0-2.pgdg13+1) on x86_64-pc-linux-gnu`), image `postgres:19.0`, digest `sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`, linux/amd64, default settings except `POSTGRES_HOST_AUTH_METHOD=trust` (the container had no published port) |
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop 29.9.2 |
| Run | 2026-12-03 01:29:35–01:29:57 UTC (server log times), twice in one container: `out-queue/queue-soft-block-19.0-run1.txt` and `-run2.txt`, identical apart from process ids, the table's OID and the first run's `DROP TABLE IF EXISTS` notice. Steps 1–8 had also run twice at 01:24 UTC, before steps 9–10 were added, with the same output |

```bash
docker run -d --name pgq -e POSTGRES_HOST_AUTH_METHOD=trust postgres:19.0
# wait until "PostgreSQL init process complete" and the second "ready to accept connections" in docker logs pgq
docker cp queue-soft-block.sh pgq:/queue-soft-block.sh
docker exec pgq bash /queue-soft-block.sh     # in Git Bash, prefix MSYS_NO_PATHCONV=1
docker rm -f pgq
```

Key lines of run 1 (steps 5 and 6):

```
 application_name | same_pid | locktype |        mode         | granted | fastpath | has_waitstart
 A_reader         | t        | relation | AccessShareLock     | t       | f        | f
 B_alter          | t        | relation | AccessExclusiveLock | f       | f        | t
 C_select         | t        | relation | AccessShareLock     | f       | f        | t

 application_name |        state        | wait_event_type | wait_event | blocked_by_a_only | blocked_by_b_only | blocked_by
 A_reader         | idle in transaction | Client          | ClientRead | f                 | f                 | {}
 B_alter          | active              | Lock            | relation   | t                 | f                 | {A_reader}
 C_select         | active              | Lock            | relation   | f                 | t                 | {B_alter}
```

`pg_blocking_pids()` gives `C_select` only `B_alter`, a session that holds no lock on `t` and is waiting: a soft block in the terms of the PostgreSQL 19 manual (functions-info) and `src/backend/storage/lmgr/README`. `A_reader`, which holds the only granted lock, is not in `C_select`'s list, because `ACCESS SHARE` does not conflict with `ACCESS SHARE`. `log_lock_waits` (on by default in 19) logged `still waiting` lines only in steps 9–10, where the waits lasted longer than `deadlock_timeout` (1 s); the server log was not kept.

## Reading the output

`out/<script>-<version>.txt` (`locks2-*` is a re-run of four `locks.mjs` scenarios after a script fix and supersedes them; `2pc-*` is the two-phase-commit run). `out-amd64/` has the same files from the x86-64 re-run, without `locks2-*` (its `locks.mjs` already had the fix), and `out-win64/` from the Windows x64 native re-run. Each line is

```
[start→end] session statement -> command-tag row-count rows (duration)
```

with times in seconds from the start of the scenario. `--` lines are notes, `NOTICE` and `NOTIFICATION` lines are messages the client received, and `CLIENT-ERROR` lines are errors that arrived without a pending query (a server-ended session). Waits are set by the script's own delays (400, 500 or 700 ms), so a wait's length shows the order of events, not the server's speed.

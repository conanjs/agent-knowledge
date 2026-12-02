# PostgreSQL concurrency lab

Scripts and raw output behind three knowledge docs:
- `knowledge/postgresql/advisory-locks.md` (footnote [^24]);
- `knowledge/postgresql/locking-deep-dive.md` ([^lab]);
- `knowledge/postgresql/transactions-and-isolation-deep-dive.md` ([^lab]).

Each script opens several connections ("sessions") to one PostgreSQL server and runs a scripted interleaving: one session takes a lock, another waits, a third observes `pg_locks`, and so on. Every statement is logged with its start and end time, its result or SQLSTATE, and how long it took. Comparing the same scenario across server versions is the point of the lab.

## Versions

| Item | Version |
|---|---|
| PostgreSQL | 16.13 (`postgres:16`), 17.12 (`postgres:17`), 18.3 (`postgres:latest` on 2026-11-30), 19.0 (`postgres:19`), Docker images on linux/arm64, default settings |
| Node.js | 24.22.1 |
| Client libraries | node-postgres (`pg`) 8.22.0; TypeORM 0.3.31 and `reflect-metadata` only for `driver.mjs` (`package.json`) |
| Run | 2026-11-30 17:46–18:35 UTC (see "Run window" below); `artifact.mjs` and `cidx.mjs` on 17.12 and 18.3 also 2026-12-01 00:10 UTC |
| Re-run on x86-64 | 2026-12-02 08:14–08:23 UTC, the same versions on linux/amd64 (see "x86-64 re-run" below) |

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
| `compare-runs.mjs` | Not a scenario: compares two output folders scenario by scenario (see "x86-64 re-run") |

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

## Reading the output

`out/<script>-<version>.txt` (`locks2-*` is a re-run of four `locks.mjs` scenarios after a script fix and supersedes them; `2pc-*` is the two-phase-commit run). `out-amd64/` has the same files from the x86-64 re-run, without `locks2-*` (its `locks.mjs` already had the fix). Each line is

```
[start→end] session statement -> command-tag row-count rows (duration)
```

with times in seconds from the start of the scenario. `--` lines are notes, `NOTICE` and `NOTIFICATION` lines are messages the client received, and `CLIENT-ERROR` lines are errors that arrived without a pending query (a server-ended session). Waits are set by the script's own delays (400, 500 or 700 ms), so a wait's length shows the order of events, not the server's speed.

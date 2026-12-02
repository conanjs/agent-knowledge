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
| Run | 2026-11-30 17:46–18:20 UTC; `artifact.mjs` and `cidx.mjs` on 17.12 and 18.3 also 2026-12-01 00:10 UTC |

## How to run

```bash
# one server per version; lib.mjs expects ports 55416–55419
for v in 16 17 18 19; do
  img=postgres:$v; [ $v = 18 ] && img=postgres:18
  docker run -d --name pglab$v -e POSTGRES_HOST_AUTH_METHOD=trust -p 554$v:5432 $img
done
npm install
node tx.mjs 17              # every scenario of one script against 17.x
node locks.mjs 19 deadlock  # one scenario
```

Two-phase commit needs `max_prepared_transactions > 0`, so `patterns.mjs` runs it against an extra container:

```bash
docker run -d --name pg2pc17 -e POSTGRES_HOST_AUTH_METHOD=trust -p 55517:5432 postgres:17 -c max_prepared_transactions=5
PG2PC_PORT=55517 node patterns.mjs 17
```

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

## Reading the output

`out/<script>-<version>.txt` (`locks2-*` is a re-run of four `locks.mjs` scenarios after a script fix and supersedes them; `2pc-*` is the two-phase-commit run). Each line is

```
[start→end] session statement -> command-tag row-count rows (duration)
```

with times in seconds from the start of the scenario. `--` lines are notes, `NOTICE` and `NOTIFICATION` lines are messages the client received, and `CLIENT-ERROR` lines are errors that arrived without a pending query (a server-ended session). Waits are set by the script's own delays (400, 500 or 700 ms), so a wait's length shows the order of events, not the server's speed.

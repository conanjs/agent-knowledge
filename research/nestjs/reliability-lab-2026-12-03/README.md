# NestJS reliability packages lab (2026-12-03)

Sources and raw outputs behind the `[^reliability-lab]` claims in `knowledge/nestjs/concurrency/choosing-a-concurrency-guard.md` and `knowledge/nestjs/concurrency/replicas-and-scheduled-jobs.md`: `@nestjs/locks`, `@nestjs/idempotency` and `@nestjs/outbox`, each run as **two instances of one Nest application** against shared stores, with results shown as counts.

## Versions

| Item | Version |
|---|---|
| Packages under test | `@nestjs/locks` 0.0.6, `@nestjs/idempotency` 0.0.4, `@nestjs/outbox` 0.1.4 (with its dependency `@nestjs/store-kit` 0.1.3), all MIT. Each exists on npm as the latest version; the lockfile's `sha512` integrity of each matched `npm view <name>@<version> dist.integrity` on 2026-12-03 |
| NestJS | `@nestjs/core`, `common`, `platform-express` 12.6.3, `@nestjs/schedule` 12.0.4 (cron 4.4.0), `@nestjs/typeorm` 12.0.3 |
| Data | TypeORM 1.1.3, `pg` 8.23.1, `ioredis` 5.11.1 (TypeORM 1.1.3 declares the optional peer `ioredis@^5.0.4`, so `npm install` refuses `ioredis` 6) |
| Build | TypeScript 6.0.3 emitting CommonJS (the `tsconfig.json` of `knowledge/nestjs/lab-setup.md` Step 2), `@types/node` 24.19.4, `@types/pg` 8.23.1 |
| Containers (Docker 29.9.2, linux/amd64, on a Windows 11 x64 host) | `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c) for both app instances and the driver; `postgres:18.3` (sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db), `PostgreSQL 18.3 (Debian 18.3-1.pgdg13+1) on x86_64-pc-linux-gnu`; `redis:8.12.0` (sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed), `Redis server v=8.12.0`, used under the AGPLv3 option of Redis 8's licence |
| Docs | docs.nestjs.com `reliability/locks`, `reliability/idempotency` and `reliability/outbox`, read on 2026-12-03 from the docs repository's `content/reliability/` (last changed in commit `a38dac0`, 2026-11-27, so the same text as the docs commit `ec4a9e1` the NestJS docs cite) |

## What runs

One app (`src/main.ts`), started twice per run as containers `app-a` and `app-b` on one Docker network with `pg` and `redis`; `FEATURE` picks the package and `STORE` its store:

| `FEATURE` | `STORE=memory` | `STORE=pg` | `STORE=redis` |
|---|---|---|---|
| `locks` | the package's default `InMemoryLockStore` | `TypeOrmLockStore` | `RedisLockStore` |
| `idem` | the default `InMemoryIdempotencyStore` | `TypeOrmIdempotencyStore` | `RedisIdempotencyStore` |
| `outbox` | the default `InMemoryOutboxStore` | the package's `PostgresOutboxStore` with `fromTypeOrm(dataSource)` | not run: the outbox's store must commit with the application's rows, so it cannot live in Redis (the outbox page says so); Redis is the transport instead |

- The four store classes in `src/locks/stores.ts` and `src/idem/stores.ts` are the docs' TypeORM and Redis stores, copied from the pages with only the imports changed; `schema.sql` holds the docs' migrations for their tables.
- `@nestjs/locks`: `LabJobs` has two `@Cron('* * * * * *')` jobs, `plain` and `one` (`@OnOneInstance({ key: 'lab:one' })`); each run is a row in `lab_job_runs`. `POST /locks/critical` runs a section under `Locks.withLock('lab:critical')` (or `acquire()`), counting the holders inside it with a Redis `INCR`. `LOCK_TTL=3s`.
- `@nestjs/idempotency`: `POST /idem/pay/:order` with `@Idempotent({ required: true })`, `scope: false`; each handler run inserts a row in `lab_charges`, then pauses 1,000 ms so that duplicates overlap.
- `@nestjs/outbox`: `POST /outbox/orders` inserts a `lab_orders` row and calls `outbox.add(manager, …)` in one `dataSource.transaction()` (`fail=1` throws after `add()`). The transport `RedisStreamTransport` appends every publish to the Redis stream `lab:outbox` with the publishing instance, so a message published twice shows as two entries. Relay options: `pollInterval: '500ms'`, `lease: '6s'`, `publishTimeout: '4s'`, 5 attempts. For the kill runs, topic `kill.before` or `kill.after` makes the first instance that publishes the message hang before or after its `XADD` and write `lab:hung:<id>`; `run-lab.sh` then sends that container `SIGKILL` (`docker kill`). `POST /outbox/consume` is a consumer with an inbox: it reads the stream and processes every entry through `OutboxInbox.processInTransaction()`, writing one `lab_effects` row per processed message.
- `src/driver.ts` runs each step in a third container on the same network and counts in PostgreSQL and Redis; it measures no durations.

## How to run

```bash
npm install --no-audit --no-fund
npx tsc -p tsconfig.json
bash run-lab.sh                 # or: bash run-lab.sh locks | idem | outbox
```

`run-lab.sh` (Git Bash on Windows, or any bash with Docker) creates the network `r1203-w3-t73-net` and the containers `r1203-w3-t73-{pg,redis,a,b,drv}`, resets the tables (`schema.sql`) and Redis before each feature and store, and removes everything at the end. Each `out/linux-amd64/<feature>-<store>.txt` starts with two `#` lines (images with digests, UTC time, package versions), then every driver command (`## driver: …`) with its output and `exit=<code>`; `## docker kill` and `## docker start` lines mark the kills. `<feature>-<store>-a.log` and `-b.log` are the two instances' logs (`NO_COLOR=1`; the `locks` runs log at `debug`).

## Results

### `@nestjs/locks` (`locks-*.txt`)

| Check | `memory` | `pg` | `redis` |
|---|---|---|---|
| Startup log | `LocksStorage: InMemoryLockStore (the default: locks exclude callers in this process only, and are lost on restart)` | `LocksStorage: TypeOrmLockStore` | `LocksStorage: RedisLockStore` |
| `plain` `@Cron`, 7 ticks with both up | 2 runs in each of the 7 ticks | 2 runs in each of the 7 ticks | 2 runs in each of the 7 ticks |
| `@OnOneInstance` `one`, the same 7 ticks | 2 runs in each tick: 7 on a, 7 on b; both log `LabJobs.one runs on this instance (lease "lab:one:owner", fencing token 1)` | 1 run in each tick, all 7 on a; b counted 22 `job-skipped` events (`ownership-unavailable`) since its start and logged `DEBUG [Locks] Skipped LabJobs.one: it runs on another instance` | 1 run in each tick, all 7 on a; b: 18 skips |
| `withLock()` without `wait`, 5 rounds of 10 requests to each instance at once, section held 500 ms | 10 sections ran (5 on a, 5 on b), 90 got `409` from `LockNotAcquiredError`; **2 holders at once** | 5 sections ran, 95 `409`; **1 holder at most** | 5 sections ran, 95 `409`; **1 holder at most** |
| `withLock()` with `wait: '30s'`, 5 requests to each instance at once | 10 of 10 ran, 2 holders at once, each instance with its own tokens (`a7 b7 a8 b8 …`) | 10 of 10 ran, 1 holder at most, tokens strictly increasing in run order (`a151 b177 a186 … b219`) | 10 of 10 ran, 1 holder at most, tokens 7 to 16 strictly increasing |
| `acquire()` on b while a holds the lock | not run | resolved `null`; `withLock()` on b: `409` `Could not acquire the lock "lab:critical": another holder has it` | the same |
| `SIGKILL` of the owner (a) | not run | b's first `one` run 4 ticks after a's last (3 ticks with no run, `ttl` 3 s), then every tick: 8 runs; lease token 1 → 249 (`LabJobs.one runs on this instance (lease "lab:one:owner", fencing token 249)`); 0 ticks with 2 runs in the whole run | the same pattern: 8 runs on b, lease token 1 → 18, 0 ticks with 2 runs |
| a restarted | not run | next 6 ticks: 6 runs on b, 0 on a (a counted 15 skips) | 6 on b, 0 on a (14 skips) |

Inside an `@OnOneInstance()` job without `@WithoutOverlapping()`, `LocksContext.fencingToken` was the lease's token: the same value (1, then 249 or 18) for every run of one owner.

### `@nestjs/idempotency` (`idem-*.txt`)

| Step | `memory` | `pg` | `redis` |
|---|---|---|---|
| No key | `400` `IDEMPOTENCY_KEY_REQUIRED`, 0 handler runs | the same | the same |
| Key k1 to a, then 6 retries alternating b, a | **2 handler runs** (one per instance); b answered its own new result, then replayed it | **1 handler run**; 6 of 6 retries `201` with `Idempotent-Replayed: true` and a body equal to the first | **1 handler run**; the same 6 of 6 |
| k1 with another body | `422` `IDEMPOTENCY_KEY_REUSED` | the same | the same |
| Key k2, 10 requests at once (5 to a, 5 to b) | 2 handler runs; one `201` per instance, 8 `409` | **1 handler run**; one `201`, 9 `409` `IDEMPOTENCY_KEY_IN_USE` with `Retry-After: 1` | **1 handler run**; the same |
| k2, 10 more after the first finished | 10 replayed, 5 of them with a body equal to the first `201` (each instance replays its own) | 10 of 10 replayed with the first body; still 1 run | the same |

### `@nestjs/outbox` (`outbox-*.txt`)

| Step | `memory` | `pg` (`PostgresOutboxStore`) |
|---|---|---|
| 40 orders at once (20 through each instance), relays on both | 40 stream entries, each instance publishing its own 20 | 40 entries for 40 message ids, 0 published twice; a published 27 and b 13; `nest_outbox.messages` and `dead_letters` empty afterwards |
| 10 transactions that call `add()`, then throw | **10 of 10 published** although no order row exists; the store warned `InMemoryOutboxStore.add() received your transaction handle, and can't join it: …` | **0 published**, 0 order rows |
| `SIGKILL` of the instance that claimed the message, before its publish reached Redis (`kill.before`) | not run | **1 entry**, by b, after a's lease expired; message row gone, 0 dead letters |
| `SIGKILL` after the publish reached Redis, before the relay recorded it (`kill.after`) | not run | **2 entries**, one by a and one by b: published twice |
| Consumer with an inbox over the whole stream | not run | 43 entries for 42 message ids: 42 processed, 1 skipped as a duplicate; 42 effect rows for 42 ids |

## Not covered

`@WithoutOverlapping()`, fencing the writes with `LocksContext.fencingToken`, leader election, idempotency encryption, GraphQL and microservice contexts, the outbox's `local` transport with `@OnOutboxMessage()` handlers, retries and dead letters, and the packages' contract test suites (`@nestjs/*/testing`) were not run. No durations were measured; the counts tied to a time window (ticks in a window, the ticks without a run after a kill) depend on the machine's load, which other agents shared.

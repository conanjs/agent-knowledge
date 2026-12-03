# NestJS reliability packages lab (2026-12-03)

Sources and raw outputs behind the `[^reliability-lab]` claims in `knowledge/nestjs/concurrency/choosing-a-concurrency-guard.md` and `knowledge/nestjs/concurrency/replicas-and-scheduled-jobs.md`: `@nestjs/locks`, `@nestjs/idempotency` and `@nestjs/outbox`, each run as **two instances of one Nest application** against shared stores, with results shown as counts. A second session the same day extended it with `@WithoutOverlapping()`, writes fenced with `LocksContext.fencingToken` after a lost lease, the outbox's built-in `local` transport with `@OnOutboxMessage()` handlers, and retries and dead letters, each scenario run twice: see [Extension](#extension-withoutoverlapping-fenced-writes-the-outboxs-local-transport-retries-and-dead-letters).

## Versions

| Item | Version |
|---|---|
| Packages under test | `@nestjs/locks` 0.0.6, `@nestjs/idempotency` 0.0.4, `@nestjs/outbox` 0.1.4 (with its dependency `@nestjs/store-kit` 0.1.3), all MIT. Each exists on npm as the latest version; the lockfile's `sha512` integrity of each matched `npm view <name>@<version> dist.integrity` on 2026-12-03 |
| NestJS | `@nestjs/core`, `common`, `platform-express` 12.6.3, `@nestjs/schedule` 12.0.4 (cron 4.4.0), `@nestjs/typeorm` 12.0.3 |
| Data | TypeORM 1.1.3, `pg` 8.23.1, `ioredis` 5.11.1 (TypeORM 1.1.3 declares the optional peer `ioredis@^5.0.4`, so `npm install` refuses `ioredis` 6) |
| Build | TypeScript 6.0.3 emitting CommonJS (the `tsconfig.json` of `knowledge/nestjs/lab-setup.md` Step 2), `@types/node` 24.19.4, `@types/pg` 8.23.1 |
| Containers (Docker 29.9.2, linux/amd64, on a Windows 11 x64 host) | `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c) for both app instances and the driver; `postgres:18.3` (sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db), `PostgreSQL 18.3 (Debian 18.3-1.pgdg13+1) on x86_64-pc-linux-gnu`; `redis:8.12.0` (sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed), `Redis server v=8.12.0`, used under the AGPLv3 option of Redis 8's licence |
| Extension (second session) | The same packages, lockfile and images, 2026-12-03 14:01 to 14:21 UTC, same host and Docker; see [Extension](#extension-withoutoverlapping-fenced-writes-the-outboxs-local-transport-retries-and-dead-letters) |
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

The first session did not run `@WithoutOverlapping()`, fencing the writes with `LocksContext.fencingToken`, the outbox's `local` transport with `@OnOutboxMessage()` handlers, or retries and dead letters; the extension below ran them. Neither session ran leader election, idempotency encryption, GraphQL and microservice contexts, or the packages' contract test suites (`@nestjs/*/testing`). The extension did not run `@WithoutOverlapping()` with a run that crashes, a write already sent when its holder pauses, `LockStoreTimeoutError`, a handler slower than `publishTimeout` (`OutboxPublishTimeoutError`), the outbox's `lease-lost` event, transports other than `local` with retries, or `OutboxInbox.prune()`. No durations were measured; the counts tied to a time window (ticks in a window, the ticks without a run after a kill) depend on the machine's load, which other agents shared.

## Extension: `@WithoutOverlapping()`, fenced writes, the outbox's `local` transport, retries and dead letters

A second session on 2026-12-03 (14:01 to 14:21 UTC), on the same Windows 11 x64 host (Intel i7-10750H, Docker 29.9.2, linux/amd64, Git Bash), with the same packages, lockfile (`package-lock.json`) and images as the first run, extended the app with three features. Each scenario ran twice: run 1 as three invocations (`overlap`, `fence`, `outbox-local`), run 2 as one. Both instances, the driver and the stores ran in containers named `r1203-w7-t172-*` on the network `r1203-w7-t172-net`, removed with their anonymous volumes at the end of each invocation.

### What runs

| `FEATURE` | `STORE=memory` | `STORE=pg` | `STORE=redis` |
|---|---|---|---|
| `overlap` | the default `InMemoryLockStore` | `TypeOrmLockStore` | `RedisLockStore` |
| `fence` | not run: each instance has its own in-memory store, so no instance ever takes the job over | `TypeOrmLockStore` | `RedisLockStore` |
| `outbox-local` | not run (the first run showed the in-memory outbox store is per instance) | `PostgresOutboxStore` with `fromTypeOrm(dataSource)` | not run |

- `@WithoutOverlapping()` (`src/locks/overlap-lab.ts`): `OverlapJobs` has three `@Cron('* * * * * *')` jobs whose runs last `SLOW_MS=4500` ms, longer than the interval and than `LOCK_TTL=3s`: `slowPlain` (no lock decorator), `slowNoOverlap` (`@WithoutOverlapping({ key: 'lab:no-overlap' })` alone) and `slowOneNoOverlap` (`@OnOneInstance({ key: 'lab:one-no-overlap' })` with `@WithoutOverlapping()`, the docs' combination). Each run inserts a row in `lab_job_runs` with its `LocksContext.fencingToken` and `holders`, the number of runs of that job in progress at its start on both instances (a Redis `INCR` before the run, `DECR` after it). `GET /overlap/stats?from=&to=` counts the `LocksEvents.jobSkips$` events by job and reason, also by the second in which each was reported. The driver step `overlap-window 20` counts the runs that started in a window of 19 whole seconds.
- Fenced writes (`src/locks/fence-lab.ts`): `StockJob.reconcile`, every second, with `@OnOneInstance({ key: 'lab:stock' })` and `@WithoutOverlapping()`, is the docs' stock reconciliation ("Fence the writes"): it reads a count from Redis (`lab:warehouse`) and writes it to the one row of `lab_stock` with the run's `LocksContext.fencingToken`. It idles until the driver sets the mode: `unfenced` (`UPDATE lab_stock SET … WHERE id = 1`), `fenced` (`… WHERE id = 1 AND fencing_token <= $token`, the condition of the docs' `StockRepository`) or `signal` (`LocksContext.signal.throwIfAborted()`, then the fenced write). The scenario's first run reads 12 and holds it for `HOLD_MS=15000` ms; the driver (`fence-arm`) then changes the count to 9, and `run-lab.sh` freezes that container with `docker pause` (its process gets no CPU: no renewals, no writes) until the other instance has taken the job over and written (`fence-takeover`), then runs `docker unpause`; `fence-check` waits for the held run's write or stop. In `unfenced` and `fenced`, the job ignores its signal on purpose and writes what it read. Each write, refused write and stop is a row in `lab_writes`, with the token, the rows affected, the row's value right after the write, and whether `LocksContext.signal` had aborted (with its reason). Modes run in the order `unfenced`, `fenced`, `signal` on one pair of instances per store, so the holder alternates.
- The `local` transport (`src/outbox/local-lab.ts`): `OutboxModule` with no `transports`, so every message goes to the built-in `local` transport, which runs the `@OnOutboxMessage()` handlers on the instance whose relay claimed the message. Relay options as in the first run (`pollInterval: '500ms'`, `lease: '6s'`, `publishTimeout: '4s'`); `retry: { attempts: 5, backoff: { delay: '500ms', maxDelay: '2s' }, retryIf: (error) => !(error instanceof Error && error.message.startsWith('permanent:')) }`. Every handler call is a row in `lab_handler_calls` (autocommit, so it survives a kill) with `ctx.attempt`; every effect a row in `lab_handler_effects` (for `lab-in-tx`, written through `ctx.processInTransaction()` in the handler's own transaction). Topics and consumers:

| Topic | Consumers (`@OnOutboxMessage(topic, { consumer })`) | Handler behaviour |
|---|---|---|
| `local.order` | `lab-default` (default inbox), `lab-in-tx` (`processInTransaction()`), `lab-no-inbox` (`inbox: false`) | writes its effect |
| `local.kill` | the same three | writes its effect, then, on the first instance to run it, hangs (`lab-in-tx` inside its open transaction) and sets `lab:hung:<id>`; `run-lab.sh` sends that container `SIGKILL` (`docker kill`) once all three hung |
| `local.flaky` | `lab-flaky` | throws on attempts 1 and 2 |
| `local.always` | `lab-always` | throws until `lab:fixed:<id>` is set |
| `local.reject` | `lab-reject` | throws `NonRetryableMessageError` |
| `local.retryif` | `lab-retryif` | throws `Error('permanent: …')`, for which `retryIf` returns `false` |
| `local.mixed` | `lab-mixed-ok`, `lab-mixed-flaky` | the first succeeds; the second throws on attempt 1 |
| `local.partial-permanent` | `lab-pp-permanent`, `lab-pp-transient` | the first throws `NonRetryableMessageError` until `lab:fixed:<id>` is set; the second throws on attempt 1 |
| `local.nohandler` | none | — |

  `POST /outbox-local/requeue?id=` calls `OutboxDeadLetters.requeue(id)`. The driver's `outbox-local-requeue` sets `lab:fixed:<id>` for `local.always` and `local.partial-permanent`, not for `local.reject`, then requeues all three through instance b.

### How to run the extension

In a copy of this folder with the first run's `node_modules` (here `D:\Company\labs-windows\round-1203\w7-t172\lab`, copied from the first run's working folder), from Git Bash:

```bash
npx tsc -p tsconfig.json
LAB_PREFIX=r1203-w7-t172 RUN=1 bash run-lab.sh overlap        > run-overlap.run-1.log 2>&1
LAB_PREFIX=r1203-w7-t172 RUN=1 bash run-lab.sh fence          > run-fence.run-1.log 2>&1
LAB_PREFIX=r1203-w7-t172 RUN=1 bash run-lab.sh outbox-local   > run-outbox-local.run-1.log 2>&1
LAB_PREFIX=r1203-w7-t172 RUN=2 bash run-lab.sh overlap fence outbox-local > run-all.run-2.log 2>&1
```

`LAB_PREFIX` names the containers and the network (default `r1203-w3-t73`, the first run's); `RUN` adds `.run-<n>` to every output file (default: none, the first run's names). The extension also added `--pull never` to every `docker run` and `-v` to every `docker rm`, so a missing image fails instead of downloading, and the PostgreSQL and Redis containers' anonymous volumes go with them. Outputs: `out/linux-amd64/<feature>-<store>.run-<n>.txt` (same layout as the first run's; `## docker pause` and `## docker unpause` lines mark the pauses, and the last lines are the instances' log lines that matter, under `## <log> lines matching /…/`), the instances' logs `<feature>-<store>.run-<n>-a.log` and `-b.log` (`overlap` at `debug`), `versions.run-<n>.txt`, and each invocation's console output `run-*.log`.

A first `fence` attempt was stopped after its first scenario (`out/linux-amd64/aborted/`): the driver changed the warehouse count to 9 only after its next container had started, so the other instance's first 4 writes read 12. `fence-arm` now changes it right after the held run has read 12; the `overlap` run 1, which ran before that change, uses no `fence-*` step.

### Results: `@WithoutOverlapping()` (`overlap-*.run-*.txt`)

Every job fired every second on both instances; each run lasted 4.5 s; window of 19 ticks; "at once" counts runs of one job in progress on both instances together.

| Job | `memory` | `pg` | `redis` |
|---|---|---|---|
| `slowPlain`, no decorator | run 1 and run 2: 38 runs (19 on each), up to 10 at once | the same in both runs | the same in both runs |
| `slowNoOverlap`, `@WithoutOverlapping()` alone | run 1: 7 runs (a 4, b 3), **2 at once**; run 2: 8 runs (4 each), 2 at once; each instance's tokens from its own store (`a8 b8 a10 b10 …`) | run 1: 4 runs (a 2, b 2), **1 at most**, tokens `a68 a88 b110 b134`; run 2: 4 runs (b 3, a 1), 1 at most, `b46 b65 b89 a110`; tokens strictly increasing in both | run 1: 4 runs (a 1, b 3), 1 at most, `a8 b10 b12 b15`; run 2: 4 runs (all b), 1 at most, `b6 b8 b11 b13`; strictly increasing |
| `slowNoOverlap` skips (`run-lock-unavailable`) in the window | run 1: a 15, b 16; run 2: 15 and 15 | run 1: a 17, b 17; run 2: a 18, b 16 | run 1: a 18, b 16; run 2: a 19, b 15 |
| `slowOneNoOverlap`, `@OnOneInstance()` + `@WithoutOverlapping()` | run 1: 7 runs (a 4, b 3), 2 at once; run 2: 8 (4 each), 2 at once; only `run-lock-unavailable` skips on both | run 1: 4 runs, all on a, 1 at most, `LocksContext.fencingToken` `a66 a91 a111 a131`; a skipped 15 ticks (`run-lock-unavailable`), b all 19 (`ownership-unavailable`); run 2: the same counts, `a44 a67 a87 a113` | run 1: 4 runs, all on b, `b9 b11 b13 b14`; b skipped 15 (`run-lock-unavailable`), a 19 (`ownership-unavailable`); run 2: the same counts, `b7 b9 b10 b12` |

With every store, each instance's runs plus its skips added up to the 19 ticks. With a shared store, no run started while another run of the job was in progress on either instance, although every run outlasted `ttl` (the run lock is renewed every `ttl / 3`). With `@OnOneInstance()` added, `LocksContext.fencingToken` changed with every run (the run lock's token), where the first run's `@OnOneInstance()`-only job kept the lease's token. The debug log names each skip: `DEBUG [Locks] Skipped OverlapJobs.slowNoOverlap: a run is still in progress`, `… slowOneNoOverlap: it runs on another instance`.

### Results: fenced writes after a lost lease (`fence-*.run-*.txt`)

Each cell: the held run (instance, its run token, what it read), what its write did, and the writes the other instance made while the holder was paused.

| Mode | `pg` run 1 | `pg` run 2 | `redis` run 1 | `redis` run 2 |
|---|---|---|---|---|
| `unfenced` | a, token 32, read 12: **written, 1 row**, `in_stock` 9 → 12; b wrote 9 twelve times before it, tokens 39 to 66 | a, 31: written, 1 row, → 12; b 12 writes, 39 to 68 | a, 11: written, 1 row, → 12; b 12 writes, 13 to 24 | a, 10: written, 1 row, → 12; b 12 writes, 12 to 23 |
| `fenced` (`AND fencing_token <= $token`) | b, 114: **refused, 0 rows**, `in_stock` stayed 9 (token 151); a 12 writes, 122 to 151 | b, 108: refused, 0 rows; a 12 writes, 115 to 143 | b, 37: refused, 0 rows; a 12 writes, 39 to 50 | b, 38: refused, 0 rows; a 12 writes, 40 to 51 |
| `signal` (`throwIfAborted()` first) | a, 199: **stopped**, no write; b 11 writes, 206 to 232 | a, 186: stopped; b 11 writes, 193 to 219 | a, 66: stopped; b 11 writes, 68 to 78 | a, 61: stopped; b 12 writes, 63 to 74 |

In all 12 scenarios: the other instance's tokens were all greater than the held run's; when the held run reached its write, `LocksContext.signal` had already aborted with `LockLostError (detectedBy deadline): Lost the lock "lab:stock" (fencing token <n>): no renewal reached the store before it expired`; the unpaused instance logged two warnings, for the run lock and the lease, for example `WARN [Locks] Lost the lock "lab:stock" (fencing token 32): no renewal reached the store before it expired. Stop writing on its behalf, and fence what it guards with its token.`, and `LocksEvents.events$` counted one `lock-lost` with `detectedBy: 'deadline'` for each of `lab:stock` and `lab:stock:owner`; it wrote nothing else (its later ticks skipped, `ownership-unavailable`). In `signal` mode the job's rejection was logged by `@nestjs/schedule`: `ERROR [Scheduler] LockLostError: Lost the lock "lab:stock" (fencing token 199): …`. The signal aborted before the write because the paused process's renewal timers, due long before its 15 s hold ended, fired first when it was unpaused: a write already sent before a pause is not covered by this lab.

### Results: the outbox's `local` transport, retries and dead letters (`outbox-local-pg.run-*.txt`)

| Step | Run 1 | Run 2 |
|---|---|---|
| 40 `local.order` messages at once (20 through each instance), three consumers | each consumer: 40 calls, 40 effects for 40 message ids, 0 ids with 2 effects; a ran 15 messages, b 25; `nest_outbox.inbox`: 40 rows each for `lab-default` and `lab-in-tx`, none for `lab-no-inbox` | the same, a 18 and b 22 |
| `local.kill`: the instance running the handlers (a) killed after each handler's effect, before it returned | b delivered it again, with `ctx.attempt` 1 again: `lab-default` **2 effects**, `lab-in-tx` **1 effect** (a's rolled back with its transaction), `lab-no-inbox` **2 effects**; 1 inbox row each for `lab-default` and `lab-in-tx`; message published, 0 dead letters | the same |
| `local.flaky` | published at attempt 3: calls `a#1 a#2 b#3`, 1 effect | published at attempt 3: `a#1 b#2 a#3`, 1 effect |
| `local.always` | dead-lettered `exhausted`, attempts 5, 5 history entries, 5 calls (b, b, b, a, b) | the same, 5 calls on b |
| `local.reject` (`NonRetryableMessageError`) | dead-lettered `rejected` after 1 attempt, 1 call | the same |
| `local.retryif` (`retryIf` → `false`) | dead-lettered `rejected` after 1 attempt, 1 call | the same |
| `local.mixed` (one handler fails once) | published at attempt 2: `lab-mixed-ok` called once (skipped on the retry by its inbox), `lab-mixed-flaky` twice; 1 effect each | the same |
| `local.partial-permanent` (one handler non-retryable, one fails once) | attempt 1: `AggregateError: 2 handlers failed for "local.partial-permanent" […]`, retried; attempt 2: the transient handler succeeded, the permanent one threw again: dead-lettered `rejected`, attempts 2 | the same |
| `local.nohandler` | `OutboxNoHandlerError: No @OnOutboxMessage handler for topic "local.nohandler"` on each attempt; dead-lettered `exhausted` after 5 attempts | the same |
| Requeued after a fix: `local.always`, `local.partial-permanent` | both published; `lab-always` called once more, with `ctx.attempt` 1; `lab-pp-permanent` called once more and succeeded, `lab-pp-transient` not called again (its inbox had the id) | the same |
| Requeued without a fix: `local.reject` | dead-lettered `rejected` again: attempts 1, 2 history entries | the same |

The relays logged each retry and dead letter, for example `WARN [OutboxRelay] Retrying local.flaky 01a23c3f-… in 348ms (attempt 1 of 5 failed): Error: transient: local.flaky fails on attempt 1` and `WARN [OutboxRelay] Dead-lettered local.nohandler 01a23c3f-… after 5 attempt(s) (exhausted): OutboxNoHandlerError: …`; retries of one message ran on either instance. The delays in those lines are the backoff the relay drew, not measurements.

### Sources checked

The APIs used were checked against the docs pages and the installed packages (`node_modules/@nestjs/locks` 0.0.6, `@nestjs/outbox` 0.1.4, compiled `dist/` files with their typings):

- Docs: the copies of `content/reliability/locks.md` (sha256 `1bb91bc40dbf641ce87c346e96424f70b45e0794de1fc893835f2b6b6ab9b41f`) and `outbox.md` (sha256 `0537c6363907bd3392d528cb940096a86ec39932dd68bf943963a45ced305a1f`) the first run read: locks "Don't let a long run overlap itself", "Fence the writes", "Reference" (decorators, `LocksContext`, events, errors); outbox "Register the outbox", "Handle order.placed in-process", "Retries and the dead-letter queue", "Delivery guarantees", "Reference".
- `@nestjs/locks`: `dist/decorators/without-overlapping.decorator.d.ts` (skips a call while a run holds the lock, on any instance; `LocksContext` has the run's token, new per run); `dist/services/scheduled-jobs.service.js` lines 26 to 27 (the skip reasons' log text), 188 and 194 (`ownership-unavailable`, `run-lock-unavailable`), 213 (`const lock = (runLock ?? ownership)`: the context's lock is the run lock when there is one); `dist/context/locks.context.d.ts` lines 29 and 35 (`fencingToken`, `signal`); `dist/lock/lock.js` lines 101 and 144 (`lose('deadline')`, `lose('renewal')`); `dist/locks.service.js` lines 216 to 217 (the `Stop writing on its behalf` warning and the `lock-lost` event); `dist/errors/lock-lost.error.js` (the two messages).
- `@nestjs/outbox`: `dist/outbox.module.js` line 71 (`local` added to the relay's transports, as the dispatcher); `dist/services/outbox-dispatcher.service.js` lines 114 (`OutboxNoHandlerError`), 126 (dead-letter at once only when every failing handler threw `NonRetryableMessageError`), 136 (`attempt: message.attempts + 1`), 147 (`inbox.process()` around each handler); `dist/services/outbox-relay.service.js` lines 287 to 313 (`retryable`, `exhausted` or `rejected`, the two warnings); `dist/utils/backoff.util.js` lines 2 to 3 (defaults: 20 attempts, 1 s doubling to 5 min, equal jitter); `dist/errors/outbox-no-handler.error.js` line 3 ("Retried"); `dist/interfaces/outbox-handler.interface.d.ts` line 26 (a redelivery after a crash repeats the attempt number); `dist/services/outbox-inbox.service.js` line 35 (after a crash between `work` and the record, `work` can run twice); `dist/services/outbox-dead-letters.service.d.ts` line 17 (requeue: fresh retry budget, same id); `dist/interfaces/outbox-dead-letter.interface.d.ts` line 27 (history survives a requeue).

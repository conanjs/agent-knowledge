---
schema: knowledge-doc/v1
type: concept
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/schedule 12.0.4 (cron 4.4.0)", "PostgreSQL 17.12 via pg 8.23.1", "@nestjs/locks 0.0.6: two instances in node:24.22.1-bookworm-slim containers against postgres:18.3 and redis:8.12.0 (2026-12-03)", "@nestjs/locks 0.0.6 @WithoutOverlapping() and fenced writes: the same two-instance setup, each scenario run twice (2026-12-03)", "Node.js 24.22.1", "Node.js 24.22.1 on Windows 11 x64 native (re-run 2026-12-02)", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [nestjs, schedule, cron, replicas, distributed-lock, overlap, waitForCompletion, leader-election]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Scheduled jobs on several replicas

## Summary
**TL;DR:** `@nestjs/schedule` runs every `@Cron()`, `@Interval()` and `@Timeout()` job in every process of the application ✅[^docs-schedule] (a job on a provider that depends on a request-scoped one is not registered at all; see Edge cases): two replicas of an app with a once-a-second job ran it twice a second ✅[^lab]. To run each tick once, claim the tick in a store all replicas share (a unique key in PostgreSQL gave exactly one run per second on three replicas ✅[^lab]) or use `@OnOneInstance()` from `@nestjs/locks` with a lock store that all replicas share and that you register, because the package's default in-memory store excludes callers in one process only ✅[^docs-schedule][^docs-locks]: on two instances, an `@OnOneInstance()` job every second ran once per tick with the docs' PostgreSQL or Redis lock store registered, and twice per tick with the default ✅[^reliability-lab]. Separately, a job slower than its interval overlaps itself inside one process unless `waitForCompletion: true` skips the ticks that fire while it runs ✅[^docs-schedule][^lab].
**Use this when:** you add a scheduled job to a service that runs, or may run, as more than one instance, or a job can take longer than its interval.
**Not this doc:** the scheduling API itself (cron syntax, `SchedulerRegistry`) → the official Task scheduling page; guards in general → `nestjs/concurrency/choosing-a-concurrency-guard.md`.

## Problem
A job that runs at 02:00 to send invoices or reconcile stock is written and tested on one instance. In production the service runs on three, so the job sends three invoice batches. A job that sometimes takes longer than its interval starts a second copy beside the first. The usual quick fixes have gaps: a "run jobs" environment flag breaks during a rolling deploy that briefly has two flagged instances, and a Redis `SET NX` key with a time-to-live fails when its holder pauses longer than the time-to-live ✅[^docs-locks].

## Mental model
**Analogy:** three night guards in one building, each with an alarm clock set to 02:00 to lock the doors. All three wake up. Either they agree to sign a sheet at the front desk and only the first signature for that night counts (claim the tick), or one guard holds the building's only key and hands it over if he leaves (a lease). Separately, a guard who is still doing yesterday's round when the alarm rings again should ignore the alarm, not start a second round (no overlap).

**Artifact:**
```ts
@Cron('* * * * * *', { name: 'claimed' })
async claimed() {
  const tick = new Date(Math.floor(Date.now() / 1000) * 1000);           // this second
  const { rowCount } = await pool.query(
    'INSERT INTO cron_ticks (job, tick, replica) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
    ['claimed', tick, replicaId]);                                        // PRIMARY KEY (job, tick)
  if (rowCount === 1) await this.doWork();                                // only the first replica
}
```

## How it works
Three actors:
- **The scheduler in each process** — its job: fire timers and cron ticks, via `@nestjs/schedule`'s orchestrator and the `cron` package.
- **Your job method** — its job: do the work, via the decorated method.
- **A shared store** — its job: let replicas agree who runs, via a database row, a lock table or Redis.

1. **Every process schedules every job.** With three instances behind a load balancer, a nightly `@Cron('0 2 * * *')` runs three times ✅[^docs-schedule].
2. **When jobs start and stop.** The orchestrator mounts timeouts, intervals and cron jobs in `onApplicationBootstrap()` and clears them in `beforeApplicationShutdown()`, where it stops every cron job and awaits the promises those `stop()` calls return ✅[^src-orchestrator]. So jobs start only after every `onModuleInit()` finished (`nestjs/fundamentals/lifecycle-events.md`), and stop before the HTTP server closes. They also stop only after every `onModuleDestroy()` hook has finished, because the shutdown sequence awaits all `onModuleDestroy()` hooks before it calls `beforeApplicationShutdown()` ✅[^src-context]: a job can still fire while those hooks release what it uses (see Edge cases).
3. **Claiming a tick.** A row keyed by job name and tick time, inserted with `ON CONFLICT DO NOTHING`, is inserted by exactly one replica; the others get a row count of 0 ✅[^pg-insert][^lab]. Clock skew between replicas does not make one tick run twice, because each tick key is inserted once; it decides which replica wins (the one whose clock is ahead takes almost every tick) and moves when the work runs by up to the skew, and around a replica start two runs can come closer together than the period ✅[^review].
4. **`@nestjs/locks`.** `@OnOneInstance({ key })` next to `@Cron()`, `@Interval()` or `@Timeout()` makes the first instance to fire take a lease in a store every instance shares (PostgreSQL or Redis) and keep renewing it while it is up; the other instances skip their ticks instead of queuing them, and another instance takes over at its next tick if the owner stops ✅[^docs-schedule]. The package ships no shared store: you implement its `LockStore` interface on the database or Redis you already run and register it; with none registered it uses `InMemoryLockStore`, which excludes callers in one process only, so every instance would take the lock and run the job, and with `NODE_ENV=production` the application does not start unless `allowInMemoryStorage: true` is set ✅[^docs-locks]. `@WithoutOverlapping()` skips a tick while the previous run is still going ✅[^docs-schedule], on this instance or any other that shares the store ✅[^docs-locks]. The lock also offers an `AbortSignal` that aborts when the lease is lost and a fencing token that grows with every acquisition, so writes from a holder that paused past its lease can be refused ✅[^docs-locks]. In the lab (two instances, `ttl: '3s'`), the instance that fired first ran every tick, and the other skipped each tick with the reason `ownership-unavailable` in `jobSkips$` and, at `debug` level, `Skipped LabJobs.one: it runs on another instance`; after the owner was killed with `SIGKILL`, the other instance ran the job from the fourth tick after the owner's last run, under a new fencing token, and kept it when the killed instance came back ✅[^reliability-lab]. In a second session, `@WithoutOverlapping()` kept runs longer than the interval from overlapping across both instances with a shared store, and the late write of a holder frozen past its lease went through unless it was fenced with the token (see Worked example) ✅[^reliability-lab].
5. **Overlap in one process.** `waitForCompletion: true` on `@Cron()` stops new runs of the job until the current `onTick` completes, and skips the ticks that occur meanwhile ✅[^docs-schedule]. It works per process only ✅[^docs-locks].

## Worked example
A job that inserts one row per run into PostgreSQL; replicas are child processes of one test script; runs counted by distinct seconds ✅[^lab]:

| Variant | Replicas | Duration | Runs | Per second | Max concurrent runs in one process |
|---|---|---|---|---|---|
| Plain `@Cron('* * * * * *')` | 2 | ~5 s | 10 (by r1 and r2) | 2.00 | 1 |
| Tick claimed with `ON CONFLICT DO NOTHING` | 3 | ~8 s | 8 (by r1 and r2) | 1.00 | 1 |
| 2.5 s job every second, no option | 1 | ~6 s | 6 | 1.00 | 3 |
| 2.5 s job every second, `waitForCompletion: true` | 1 | ~6 s | 2 | — | 1 |

In the claimed variant, replica r3 never won a tick in 8 seconds: whichever process fires first wins, so the work is not spread evenly, only de-duplicated.

The same once-a-second job with `@OnOneInstance({ key: 'lab:one' })` from `@nestjs/locks` 0.0.6 and `LocksModule.forRoot({ ttl: '3s' })`, on two instances a and b of one application in containers, counted per tick (each tick is one second of the clock; no durations measured) ✅[^reliability-lab]:

| Lock store | Step | Runs of the job | Ticks with 2 runs | Skips counted by the instance that did not run |
|---|---|---|---|---|
| Default `InMemoryLockStore` | Both up, 7 ticks | 14: 7 on a, 7 on b | 7 of 7 | 0 |
| The docs' `TypeOrmLockStore` on PostgreSQL 18.3 | Both up, 7 ticks | 7, all on a | 0 | b: 22 since its start |
| The same | a killed with `SIGKILL` | 8 on b, from the fourth tick after a's last run; fencing token of the lease 1, then 249 | 0 in the whole run | — |
| The same | a restarted, next 6 ticks | 6, all on b | 0 | a: 15 |
| The docs' `RedisLockStore` on Redis 8.12.0 | Both up, 7 ticks | 7, all on a | 0 | b: 18 |
| The same | a killed with `SIGKILL` | 8 on b, from the fourth tick after a's last run; fencing token 1, then 18 | 0 in the whole run | — |
| The same | a restarted, next 6 ticks | 6, all on b | 0 | a: 14 |

A plain `@Cron` job beside it ran twice in every tick with each store.

Runs longer than the interval, in a second session: three jobs every second whose runs last 4.5 s, `LocksModule.forRoot({ ttl: '3s' })`, two instances, counted over a window of 19 ticks (38 calls of each job: 19 per instance); each row ran twice, and the two runs' counts are given as "run 1; run 2" ✅[^reliability-lab]:

| Job | Lock store | Runs started in the window | Most runs in progress at once | Calls skipped, by reason |
|---|---|---|---|---|
| Plain `@Cron('* * * * * *')` | Each of the three | 38 in each of the 6 runs (19 on each instance) | 10 in each run | none |
| `@WithoutOverlapping({ key: 'lab:no-overlap' })` | Default `InMemoryLockStore` | 7 (a 4, b 3); 8 (a 4, b 4) | 2; 2 | 31; 30, `run-lock-unavailable` |
| The same | The docs' `TypeOrmLockStore` on PostgreSQL 18.3 | 4 (a 2, b 2); 4 (a 1, b 3) | 1; 1 | 34; 34, `run-lock-unavailable` |
| The same | The docs' `RedisLockStore` on Redis 8.12.0 | 4 (a 1, b 3); 4 (b 4) | 1; 1 | 34; 34, `run-lock-unavailable` |
| `@OnOneInstance({ key: 'lab:one-no-overlap' })` with `@WithoutOverlapping()` | Default `InMemoryLockStore` | 7 (a 4, b 3); 8 (a 4, b 4) | 2; 2 | 31; 30, `run-lock-unavailable` |
| The same | `TypeOrmLockStore` | 4, all on a; 4, all on a | 1; 1 | 34; 34: a 15 `run-lock-unavailable`, b 19 `ownership-unavailable` |
| The same | `RedisLockStore` | 4, all on b; 4, all on b | 1; 1 | 34; 34: b 15 `run-lock-unavailable`, a 19 `ownership-unavailable` |

On each instance, its runs and its skips in the window added up to 19. With a shared store the job ran at most once at a time over both instances; with the in-memory store each instance kept its own runs apart, so two ran at once.

A late write after a lost lease: a stock job every second with `@OnOneInstance({ key: 'lab:stock' })` and `@WithoutOverlapping()`, `ttl: '3s'`, reads a count of 12 and holds it; its instance is frozen with `docker pause` while the count changes to 9; the other instance takes the job over and writes 9 every second under higher fencing tokens; then the frozen instance is resumed with `docker unpause`. Each mode ran 4 times, twice with each shared store ✅[^reliability-lab]:

| What the resumed run does | Its `LocksContext.signal` at that point | Rows its write changed | Count after it |
|---|---|---|---|
| `UPDATE … SET in_stock = 12` with no condition on the token | Aborted: `LockLostError` (`detectedBy: 'deadline'`) | 1 | 12, until the other instance's next run wrote 9 |
| The same with `WHERE fencing_token <= $token` | Aborted | 0 | 9 |
| Calls `signal.throwIfAborted()` before writing | Aborted | None: the run ended with `ERROR [Scheduler] LockLostError: Lost the lock "lab:stock" (fencing token 199): no renewal reached the store before it expired` | 9 |

In every scenario the resumed instance logged two `WARN [Locks] Lost the lock …` lines, for the run lock `lab:stock` and the lease `lab:stock:owner`, and made no other write.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `pg_try_advisory_xact_lock` inside a short transaction as the "once" check | Not reliable: the lock is released at commit, so a replica that fires a moment later can take it again | Transaction-level advisory locks end with their transaction ✅[^pg-lock] |
| A `RUN_JOBS=true` flag on one instance | Two flagged instances during a rolling deploy, none if that instance dies ✅[^docs-locks] | The flag is not coordinated |
| A Redis `SET NX` key with a time-to-live | A holder that pauses longer than the time-to-live and wakes up still writes ✅[^docs-locks] | No fencing ✅[^docs-locks] |
| The instance that holds an `@OnOneInstance()` lease dies without shutting down | No instance runs the job until the lease expires, then another takes it at its next tick: with `ttl: '3s'`, 3 ticks passed without a run between the killed owner's last run and the other instance's first, and no tick ran twice; the restarted instance did not take the job back ✅[^reliability-lab] | The holder renews the lease every `ttl / 3` while it is up, and `ttl` (default `'30s'`) is how soon another instance takes over after a crash ✅[^docs-locks]; the new owner keeps renewing, so the lease never becomes free for the restarted one |
| The instance that holds a job's locks stops running past `ttl` (a long garbage-collection pause, a VM migration; `docker pause` in the lab), then resumes | Another instance takes the job over at its next tick; the frozen run continues where it stopped, with the data it read before: its signal has aborted and the package logs `Lost the lock … Stop writing on its behalf, and fence what it guards with its token.`, yet an unfenced write still changed the row ✅[^reliability-lab] (see Worked example) | A frozen process cannot renew its lease or notice it expire; a job that ignores its signal keeps running, and only a write that compares fencing tokens refuses it ✅[^docs-locks] |
| A run lasts longer than `ttl` | The run lock is kept for the whole run: runs of 4.5 s with `ttl: '3s'` never overlapped on two instances with a shared store ✅[^reliability-lab] | A long job's run lock is renewed every `ttl / 3`, so `ttl` does not need to cover the run ✅[^docs-locks] |
| `@WithoutOverlapping()` with the default in-memory store on several instances | Each instance skips only its own overlapping ticks: 2 runs in progress at once on two instances ✅[^reliability-lab] | The in-memory store excludes callers in one process only ✅[^docs-locks] |
| A provider closes something a job uses (a pool, a client) in `onModuleDestroy()` | The job keeps firing until every `onModuleDestroy()` hook has finished: a `@Cron()` job every second and an `@Interval()` of 250 ms fired 12 times during a 2.5 s `onModuleDestroy()`, and never after `beforeApplicationShutdown()` ✅[^native] | Jobs are stopped in `beforeApplicationShutdown()`, which runs after all `onModuleDestroy()` hooks ✅[^src-orchestrator][^src-context]; close such resources in `onApplicationShutdown()` instead |
| A job method on a provider that injects a request-scoped provider, directly or through another dependency | The job is never registered: `@nestjs/schedule` logs `WARN [Scheduler] Cannot register cron job "<Class>@<method>" because it is defined in a non static provider.` (`timeout` or `interval` for those decorators), and the job never runs ✅[^src-explorer][^native] | The scheduler registers jobs only on providers whose dependency tree is static ✅[^src-explorer], and request scope bubbles up to every class that injects a request-scoped one (`nestjs/fundamentals/injection-scopes.md`). Resolve the scoped provider per run with `moduleRef.resolve()` and a new context id instead (`nestjs/concurrency/transactions-and-unit-of-work.md`) |
| Job still running when the process is told to stop | `beforeApplicationShutdown()` stops every cron job ✅[^src-orchestrator]; `stop()` waits for a running callback only when the job has `waitForCompletion: true`, otherwise it returns at once ✅[^src-cron] | Long jobs need their own cancellation, for example an `AbortSignal` |
| A job that throws or rejects | For a `@Cron()`, `@Interval()` or `@Timeout()` method, `@nestjs/schedule` catches the error and logs it with Nest's logger under the `Scheduler` context (`ERROR [Scheduler] Error: …`), and the job stays scheduled ✅[^src-explorer][^review]; a `CronJob` you create yourself and add with `SchedulerRegistry.addCronJob()` uses the cron package's `errorHandler`, or `console.error('[Cron] error in callback', …)` ✅[^src-cron] | The scheduler wraps every decorated method in a try/catch before it schedules it (a `@Cron()` method before handing it to the `cron` package) ✅[^src-explorer]; the `cron` package catches the errors of a callback you give a `CronJob` yourself ✅[^src-cron] |
| Job that is supposed to run but silently stopped or runs at the wrong time (crash, or a typo in the expression that still parses, such as `0 0 22 * * *` written for 02:00) | Nothing reports it unless something monitors that the job ran ✅[^docs-schedule]; an expression that does not parse is not silent: the application fails to start with a `CronError` ✅[^review] | A missing run is not an error |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Claim each tick with a unique key | Deterministic, no extra package ✅[^lab] | One table; work goes to whichever replica fires first, which under clock skew is the replica whose clock is ahead ✅[^review] |
| `@nestjs/locks` `@OnOneInstance` | Handover when the owner dies; fencing; `@WithoutOverlapping` ✅[^docs-locks]; the handover ran in the lab with the docs' PostgreSQL and Redis stores ✅[^reliability-lab]; with those stores `@WithoutOverlapping()` kept long runs apart across instances, and a write fenced with the token refused a frozen holder's late write ✅[^reliability-lab] | A new package, and a shared lock store you implement, register and operate; the default in-memory store does not coordinate replicas ✅[^docs-locks]: with it, two instances ran the job twice per tick ✅[^reliability-lab] |
| A dedicated scheduler process (one replica runs jobs) | Simple to reason about | Single point of failure; deploys must keep exactly one |
| Queue job schedulers (for example BullMQ) | At most one job per tick, however many workers run (one delayed job per scheduler at a time); retries from the job template's settings (`attempts`, `backoff`) ✅[^bullmq-schedulers] | Redis and a queue to operate; when workers are busy, jobs come less often than the interval ✅[^bullmq-schedulers] |

## Takeaways
- Assume every scheduled job runs on every replica; make each one either idempotent or claimed through a shared store. [rule-candidate]
- Add `waitForCompletion: true` (or `@WithoutOverlapping()`) to any job that can outlast its interval. [rule-candidate]
- Do not use a short transaction-level advisory lock as the "run once" check.
- Monitor that critical jobs actually ran.
- In a job guarded by `@nestjs/locks`, fence each write with `LocksContext.fencingToken` in the same statement and pass `LocksContext.signal` on: a holder frozen past its lease writes stale data when it resumes. [rule-candidate]

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probe `probe-cron-replicas`. [^lab]
- Review re-runs, 2026-12-02 — `probe-cron-replicas` rebuilt from this doc's description (the original probe source is not in the repository) and a small expression probe, run on a Windows 11 x64 host (shared machine), Docker linux/amd64, Intel i7-10750H, in `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53) against `postgres:17.12` (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9), with NestJS 12.6.3, @nestjs/schedule 12.0.4, cron 4.4.0 and pg 8.23.1. A `@Cron('* * * * * *')` method that throws: `ERROR [Scheduler] Error: job failed on run 1`, with a stack through `@nestjs/schedule/dist/schedule.explorer.js`, then 3 runs in about 2.5 s and no `[Cron] error in callback` line. Clock skew, simulated by shifting every `Date.now()` in replica r2 of 2 running the claimed job (not a real clock difference between hosts), about 8 s each: +600 ms gave 9 runs with 9 distinct tick labels, r2 8 and r1 1; +1,400 ms gave 10 runs with 10 distinct labels, r2 8 and r1 2, two of them 0.59 s apart near the start (label 42 by r1, label 44 by r2); −600 ms gave 9 runs with 9 distinct labels, r1 8 and r2 1. Expressions: `61 * * * * *` stopped startup with `CronError: Field value (61) is out of range`, `0 2 * * * x` with `CronError: Unknown alias: x`, and `0 0 22 * * *` started. The rebuilt probes and their outputs are in `research/nestjs/review-lab-2026-12-02/sync/`. [^review]
- `research/nestjs/review-lab-2026-12-02/` — native re-run on 2026-12-02, Windows 11 x64 native, Node 24.22.1 (official Windows x64 build), NestJS 12.6.3, @nestjs/schedule 12.0.4, cron 4.4.0, PostgreSQL 17.12 in Docker. `followup/probe-cron-shutdown-order`: a `@Cron('* * * * * *')` job, an `@Interval()` of 250 ms and a provider whose `onModuleDestroy()` waits 2.5 s; `app.close()` after 1.5 s gave 12 ticks while `onModuleDestroy()` ran and 0 after `beforeApplicationShutdown()`, and the HTTP server still listened during `beforeApplicationShutdown()`. `sync/probe-cron-scoped`: `WARN [Scheduler] Cannot register cron job "JobWithInjectedUow@tick" because it is defined in a non static provider.`, 0 runs of that job and 3 of a singleton job that resolves the scoped unit of work with a new context id in about 3 s; `fundamentals/verify/v-cron` logged the same warning for a cron job, an interval and a timeout. The other `sync/` cron probes showed the same behaviour as the container re-run above; counts tied to a time window differed: the throwing job ran 2 times in about 2.5 s instead of 3, and the +1,400 ms skew gave 9 runs with 9 distinct labels (r2 8, r1 1) instead of 10, with r1's one run 0.3 s after r2's previous one. [^native]
- `research/nestjs/reliability-lab-2026-12-03/` — lab run on 2026-12-03 on a shared Windows 11 x64 host (Docker 29.9.2, linux/amd64, Intel i7-10750H): one NestJS 12.6.3 application with `@nestjs/schedule` 12.0.4 (cron 4.4.0) and `@nestjs/locks` 0.0.6, started as two containers of `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c) on one Docker network with `postgres:18.3` (sha256:7e32e9833a6fb1c92c32552794cb6ed569d51b445a54907d35fc112ef39684db) and `redis:8.12.0` (sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed), TypeORM 1.1.3, pg 8.23.1, ioredis 5.11.1. A `@Cron('* * * * * *')` job with `@OnOneInstance({ key: 'lab:one' })` and a plain one recorded each run in PostgreSQL with its instance and second; `LOCK_TTL=3s`; the lock stores are the docs' `TypeOrmLockStore` and `RedisLockStore`, copied from the page; the owner was killed with `docker kill` (`SIGKILL`) and restarted with `docker start`. Outputs: `out/linux-amd64/locks-{memory,pg,redis}.txt` and both instances' logs. A second session the same day (14:01 to 14:21 UTC, containers `r1203-w7-t172-*`) ran, twice each: three jobs every second whose runs last 4.5 s (plain, `@WithoutOverlapping()`, and `@OnOneInstance()` with `@WithoutOverlapping()`) with each store, and a stock job whose lock holder was frozen with `docker pause` past `ttl`, then wrote unfenced, fenced with `WHERE fencing_token <= $token`, or after `signal.throwIfAborted()`, with each shared store. Outputs: `out/linux-amd64/overlap-{memory,pg,redis}.run-{1,2}.txt`, `fence-{pg,redis}.run-{1,2}.txt` and both instances' logs; `README.md` lists the package source lines checked. [^reliability-lab]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [Task scheduling](https://docs.nestjs.com/application/task-scheduling) — NestJS, living. Rank 1. Backs: jobs run in every process, `@OnOneInstance` and `@WithoutOverlapping` from `@nestjs/locks`, `waitForCompletion`, monitoring that jobs ran. [^docs-schedule]
- [Distributed locks](https://docs.nestjs.com/reliability/locks) — NestJS, living. Rank 1. Backs: the gaps of flags and `SET NX`, leases, `AbortSignal`, fencing tokens, `waitForCompletion` per instance, no store shipped (`LockStore` you implement and register), the in-memory default and its `NODE_ENV=production` check, `@WithoutOverlapping` across instances, a long run's lock renewed every `ttl / 3`, a job that ignores its signal running on. [^docs-locks]
- [scheduler.orchestrator.ts (12.0.4)](https://github.com/nestjs/schedule/blob/12.0.4/lib/scheduler.orchestrator.ts) — NestJS, 2026. Rank 1. Backs: jobs mounted in `onApplicationBootstrap()` and stopped in `beforeApplicationShutdown()`. [^src-orchestrator]
- [nest-application-context.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/nest-application-context.ts) — NestJS, 2026. Rank 1. Backs: the shutdown sequence awaits every `onModuleDestroy()` hook before `beforeApplicationShutdown()`. [^src-context]
- [schedule.explorer.ts (12.0.4)](https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts) — NestJS, 2026. Rank 1. Backs: every `@Cron()`, `@Interval()` and `@Timeout()` method wrapped in a try/catch that logs with `Logger('Scheduler')`; jobs registered only on providers whose dependency tree is static, with a `Cannot register … because it is defined in a non static provider.` warning otherwise. [^src-explorer]
- [job.ts (cron v4.4.0)](https://github.com/kelektiv/node-cron/blob/v4.4.0/src/job.ts) — kelektiv/node-cron maintainers, 2025. Rank 1. Backs: `stop()` waits only with `waitForCompletion`; callback errors are caught and logged. [^src-cron]
- [13.3. Explicit Locking (PostgreSQL 17)](https://www.postgresql.org/docs/17/explicit-locking.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: transaction-level advisory locks released at the end of the transaction. [^pg-lock]
- [INSERT (PostgreSQL 17)](https://www.postgresql.org/docs/17/sql-insert.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `ON CONFLICT DO NOTHING`. [^pg-insert]
- [Job Schedulers](https://docs.bullmq.io/guide/job-schedulers) — BullMQ, living. Rank 1. Backs: jobs never created more often than the repeat settings, one delayed job per scheduler, the next created when the last starts processing, jobs less frequent than the interval on a busy queue, template settings for every produced job. [^bullmq-schedulers]

## Related
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — the other guards.
- `nestjs/fundamentals/lifecycle-events.md` — when jobs start and stop relative to other hooks.
- `nestjs/concurrency/concurrency-model.md` — why replicas share nothing in memory.

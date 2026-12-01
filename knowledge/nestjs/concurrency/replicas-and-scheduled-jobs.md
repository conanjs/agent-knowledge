---
schema: knowledge-doc/v1
type: concept
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/schedule 12.0.4 (cron 4.4.0)", "PostgreSQL 17.12 via pg 8.23.1", "@nestjs/locks 0.0.6: docs only, not run in the lab", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [nestjs, schedule, cron, replicas, distributed-lock, overlap, waitForCompletion, leader-election]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Scheduled jobs on several replicas

## Summary
**TL;DR:** `@nestjs/schedule` runs every `@Cron()`, `@Interval()` and `@Timeout()` job in every process of the application ✅[^docs-schedule]: two replicas of an app with a once-a-second job ran it twice a second ✅[^lab]. To run each tick once, claim the tick in a store all replicas share (a unique key in PostgreSQL gave exactly one run per second on three replicas ✅[^lab]) or use `@OnOneInstance()` from `@nestjs/locks` ✅[^docs-schedule]. Separately, a job slower than its interval overlaps itself inside one process unless `waitForCompletion: true` skips the ticks that fire while it runs ✅[^docs-schedule][^lab].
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
2. **When jobs start and stop.** The orchestrator mounts timeouts, intervals and cron jobs in `onApplicationBootstrap()` and clears them in `beforeApplicationShutdown()`, where it stops every cron job and awaits the promises those `stop()` calls return ✅[^src-orchestrator]. So jobs start only after every `onModuleInit()` finished (`nestjs/fundamentals/lifecycle-events.md`), and stop before the HTTP server closes.
3. **Claiming a tick.** A row keyed by job name and tick time, inserted with `ON CONFLICT DO NOTHING`, is inserted by exactly one replica; the others get a row count of 0 ✅[^pg-insert][^lab]. Replica clocks must agree to the second for a per-second key; for minute or hour schedules the margin is wider.
4. **`@nestjs/locks`.** `@OnOneInstance({ key })` next to `@Cron()`, `@Interval()` or `@Timeout()` makes the first instance to fire take a lease in a store every instance shares (PostgreSQL or Redis) and keep renewing it while it is up; the other instances skip their ticks instead of queuing them, and another instance takes over at its next tick if the owner stops ✅[^docs-schedule]. `@WithoutOverlapping()` skips a tick while the previous run is still going ✅[^docs-schedule]. The lock also offers an `AbortSignal` that aborts when the lease is lost and a fencing token that grows with every acquisition, so writes from a holder that paused past its lease can be refused ✅[^docs-locks].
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

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `pg_try_advisory_xact_lock` inside a short transaction as the "once" check | Not reliable: the lock is released at commit, so a replica that fires a moment later can take it again | Transaction-level advisory locks end with their transaction ✅[^pg-lock] |
| A `RUN_JOBS=true` flag on one instance | Two flagged instances during a rolling deploy, none if that instance dies ✅[^docs-locks] | The flag is not coordinated |
| A Redis `SET NX` key with a time-to-live | A holder that pauses longer than the time-to-live and wakes up still writes ✅[^docs-locks] | No fencing ✅[^docs-locks] |
| Job still running when the process is told to stop | `beforeApplicationShutdown()` stops every cron job ✅[^src-orchestrator]; `stop()` waits for a running callback only when the job has `waitForCompletion: true`, otherwise it returns at once ✅[^src-cron] | Long jobs need their own cancellation, for example an `AbortSignal` |
| A job that throws or rejects | The error goes to the job's error handler, or `console.error('[Cron] error in callback', …)`; the job stays scheduled ✅[^src-cron] | The `cron` package catches callback errors ✅[^src-cron] |
| Job that is supposed to run but silently stopped (crash, typo in the expression) | Nothing reports it unless something monitors that the job ran ✅[^docs-schedule] | A missing run is not an error |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Claim each tick with a unique key | Deterministic, no extra package ✅[^lab] | One table; work goes to whichever replica fires first; clock skew matters for short periods |
| `@nestjs/locks` `@OnOneInstance` | Handover when the owner dies; fencing; `@WithoutOverlapping` ✅[^docs-locks] | A new package and a lock store |
| A dedicated scheduler process (one replica runs jobs) | Simple to reason about | Single point of failure; deploys must keep exactly one |
| Queue job schedulers (for example BullMQ) | One job per tick across workers, with retries | Redis and a queue to operate |

## Takeaways
- Assume every scheduled job runs on every replica; make each one either idempotent or claimed through a shared store. [rule-candidate]
- Add `waitForCompletion: true` (or `@WithoutOverlapping()`) to any job that can outlast its interval. [rule-candidate]
- Do not use a short transaction-level advisory lock as the "run once" check.
- Monitor that critical jobs actually ran.

## Verification status
- Verified: 26 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probe `probe-cron-replicas`. [^lab]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [Task scheduling](https://docs.nestjs.com/application/task-scheduling) — NestJS, living. Rank 1. Backs: jobs run in every process, `@OnOneInstance` and `@WithoutOverlapping` from `@nestjs/locks`, `waitForCompletion`, monitoring that jobs ran. [^docs-schedule]
- [Distributed locks](https://docs.nestjs.com/reliability/locks) — NestJS, living. Rank 1. Backs: the gaps of flags and `SET NX`, leases, `AbortSignal`, fencing tokens, `waitForCompletion` per instance. [^docs-locks]
- [scheduler.orchestrator.ts (12.0.4)](https://github.com/nestjs/schedule/blob/12.0.4/lib/scheduler.orchestrator.ts) — NestJS, 2026. Rank 1. Backs: jobs mounted in `onApplicationBootstrap()` and stopped in `beforeApplicationShutdown()`. [^src-orchestrator]
- [job.ts (cron v4.4.0)](https://github.com/kelektiv/node-cron/blob/v4.4.0/src/job.ts) — kelektiv/node-cron maintainers, 2025. Rank 1. Backs: `stop()` waits only with `waitForCompletion`; callback errors are caught and logged. [^src-cron]
- [13.3. Explicit Locking (PostgreSQL 17)](https://www.postgresql.org/docs/17/explicit-locking.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: transaction-level advisory locks released at the end of the transaction. [^pg-lock]
- [INSERT (PostgreSQL 17)](https://www.postgresql.org/docs/17/sql-insert.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `ON CONFLICT DO NOTHING`. [^pg-insert]

## Related
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — the other guards.
- `nestjs/fundamentals/lifecycle-events.md` — when jobs start and stop relative to other hooks.
- `nestjs/concurrency/concurrency-model.md` — why replicas share nothing in memory.

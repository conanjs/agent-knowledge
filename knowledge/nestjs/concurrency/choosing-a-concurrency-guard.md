---
schema: knowledge-doc/v1
type: reference
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3", "TypeORM 1.1.3 with pg 8.23.1 on PostgreSQL 17.12, READ COMMITTED", "async-mutex 0.5.0", "@nestjs/schedule 12.0.4", "Node.js 24.22.1 on Windows 11 x64 native for the REPEATABLE READ re-run (2026-12-02)", "@nestjs/locks 0.0.6, @nestjs/idempotency 0.0.4, @nestjs/outbox 0.1.4: docs only, not run in the lab", "Node.js 24.22.1", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, concurrency, locks, optimistic-locking, pessimistic-locking, advisory-lock, unique-constraint, idempotency, outbox, postgresql]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Choosing a concurrency guard in a NestJS service

## Summary
**TL;DR:** A catalog of the ways to stop concurrent requests, jobs and replicas from corrupting shared data in a NestJS service with PostgreSQL, each with what it guards, whether it works across replicas, the signal your code receives when it blocks something, and a lab result. The rule of thumb the results support: let the database decide (one atomic statement, a constraint, a row or advisory lock inside a transaction), and use in-process locks only for in-process resources ✅[^lab].
**Use this when:** you pick a guard for a check-then-write sequence, a counter, a state change, a duplicate submission or a job that must run once.
**Not this doc:** why singletons and replicas need guards → `nestjs/concurrency/concurrency-model.md`; carrying the transaction these guards run in → `nestjs/concurrency/transactions-and-unit-of-work.md`; jobs on several replicas → `nestjs/concurrency/replicas-and-scheduled-jobs.md`.

## Scope
Guards available to a NestJS 12 service on PostgreSQL 17 through TypeORM 1.1.3, plus the official NestJS reliability packages as their docs describe them. Terms: a **replica** is another process running the same application; **check-then-write** means reading whether something exists or is allowed, then writing based on that answer; a **lost update** is a write based on a value another writer has already changed. Lab rows ran on 2026-12-01 with 2 to 100 concurrent callers in one process, two processes of 100 calls each, or three replica processes claiming cron ticks ✅[^lab].

## Catalog
### Guards and what they protect

| Guard | Protects | Across replicas | What the losing caller gets | Lab result |
|---|---|---|---|---|
| In-process mutex (`async-mutex` `runExclusive`) | Any code section, one process | No ✅[^lab] | Waits for the holder | 1 process: 100 of 100 increments; 2 processes: about half lost (101 of 200 in the lab run; varies by run) ✅[^lab][^review-rerun] |
| One atomic statement: `UPDATE t SET n = n + 1` (`repository.increment`) | A counter or any value computable in SQL | Yes ✅[^lab] | Waits for the row lock, then applies to the new value ✅[^pg-iso] | 20 callers × 10: 200 of 200; 2 processes × 100: 200 of 200 ✅[^lab] |
| Conditional `UPDATE … WHERE id = $1 AND status = 'pending'` | A one-time state change | Yes | `affected = 0` ✅[^lab] | 20 concurrent approvals: exactly 1 affected row ✅[^lab]. A waiting updater re-evaluates the `WHERE` on the committed row ✅[^pg-iso] |
| Unique constraint or index | "At most one row with this key" | Yes | `QueryFailedError`, `driverError.code` `23505` (`unique_violation`) ✅[^lab][^pg-codes] | 20 concurrent inserts of one key: 1 succeeded, 19 failed ✅[^lab] |
| `INSERT … ON CONFLICT DO NOTHING` | Claiming a key once | Yes | Row count 0 ✅[^pg-insert][^lab] | 3 replicas claiming each cron tick: 8 runs in 8 seconds ✅[^lab] |
| Row lock: `SELECT … FOR UPDATE` (`lock: { mode: 'pessimistic_write' }`) in a transaction | Read-modify-write of existing rows | Yes | Waits until the holder commits ✅[^pg-lock] | 20 callers × 10: 200 of 200; 2 processes × 100: 200 of 200 ✅[^lab] |
| Version check in the `WHERE`: `UPDATE … SET …, version = version + 1 WHERE id = $1 AND version = $2` | Read-modify-write when conflicts are rare (optimistic locking) | Yes | `affected = 0`; reload and retry or report a conflict ✅[^lab] | Two writers loaded version 1: the first affected 1 row, the second 0 ✅[^lab] |
| TypeORM `@VersionColumn` with `save()` | Nothing: a counter only | — | Nothing; the stale write wins ✅[^lab] | Writer 2 saved over writer 1 and set the version back to 1 ✅[^lab]; the docs describe the column as incremented on `save`, not as a check ✅[^typeorm-entities] |
| TypeORM `findOne({ lock: { mode: 'optimistic', version } })` | Detecting that a row changed since you read it | Yes | `OptimisticLockVersionMismatchError: The optimistic lock on entity Profile failed, version 1 was expected, but is actually 2.` ✅[^lab] | A read-time check only, usable with `findOne`/`findOneBy` ✅[^typeorm-find] |
| Transaction-level advisory lock `pg_advisory_xact_lock(ns, hashtext(key))` on the identifiers in sorted order, then check, then write | Check-then-write across several rows or tables, including keys with no row yet | Yes | Waits; with `SET LOCAL lock_timeout`, `QueryFailedError` code `55P03` (`lock_not_available`) ✅[^lab][^pg-codes] | Two submissions sharing a key, 20 rounds: no lock 20 duplicates; lock taken in autocommit 20; lock-then-check in one transaction 0 ✅[^lab] |
| `pg_try_advisory_xact_lock` | Skip work another holder is doing | Yes | `false` immediately ✅[^pg-admin] | Not used alone for "once per tick": the lock is released at commit, so a later replica can take it again |
| `@nestjs/locks` (`@OnOneInstance`, `@WithoutOverlapping`, a lock service) | Jobs and code that must run on one instance; leader election | Only after you register a `LockStore` that every instance shares (the docs show PostgreSQL and Redis implementations you write yourself); the default in-memory store excludes callers in one process only ✅[^docs-locks] | The decorators skip the tick; `withLock()` rejects with `LockNotAcquiredError` and `acquire()` resolves `null`, unless a `wait` is set, which retries with backoff; a lost lease aborts an `AbortSignal`; fencing tokens let writers refuse stale holders ✅[^docs-locks] | Not run in the lab |
| `@nestjs/idempotency` (`@Idempotent()`) | Client retries of one operation (same `Idempotency-Key`) | Yes, with a shared store ✅[^docs-idem] | The stored result of the first run once it has finished; a duplicate that arrives while the first run is still in flight gets `409` (`IDEMPOTENCY_KEY_IN_USE`) with `Retry-After`, and the same key with a different body or URL gets `422` (`IDEMPOTENCY_KEY_REUSED`) ✅[^docs-idem] | Not run in the lab |
| `@nestjs/outbox` | Saving data and publishing an event as one unit | Yes ✅[^docs-outbox] | Events relayed after commit with retries, at least once; consumers must drop duplicates ✅[^docs-outbox] | Not run in the lab |
| `@Cron(expression, { waitForCompletion: true })` | A job overlapping itself in one process | No ✅[^docs-locks] | The tick is skipped ✅[^docs-schedule] | 2.5 s job every second: 2 runs in 6 s, never overlapping; without the option, 3 runs at once ✅[^lab] |

### Which guard for which situation

| Situation | First choice | Why |
|---|---|---|
| Counter, balance, stock decrement | One atomic `UPDATE`, with a `CHECK` or a `WHERE n >= $amount` for limits | No read in the application, so nothing to race ✅[^lab] |
| Status transition (pending → approved) | Conditional `UPDATE`, check `affected` | Exactly one winner ✅[^lab] |
| "Must be unique" (email, order reference, one request per document) within one table | Unique constraint; map `23505` to `409 Conflict` | The database enforces it for every writer; the losers get `23505` ✅[^lab][^pg-codes] |
| "Must be unique" across tables, or a check that reads several rows | Advisory locks on the sorted identifiers, taken first inside the transaction at READ COMMITTED, then check, then write | Serializes writers that use the same keys ✅[^lab] |
| Edit form over an existing row, conflicts rare | Version check in the `UPDATE`'s `WHERE` | No lock held while the user thinks ✅[^lab] |
| Job on N replicas that must run once per tick | Claim the tick with a unique key, or `@nestjs/locks` `@OnOneInstance` | Exactly one replica runs each tick, though which one wins is not balanced ✅[^lab]; leases handle long jobs ✅[^docs-locks] |
| Client retries | Idempotency key | Retries get the first result once it has finished ✅[^docs-idem] |
| Write data and publish a message | Transactional outbox | No transaction spans the database and the broker ✅[^docs-outbox] |

## Lookup notes
- **Lock-then-check only works inside one transaction.** The lab's "lock in autocommit" variant took the advisory lock in its own implicit transaction, which released it at once; the check and insert that followed raced as if there were no lock (20 of 20 rounds duplicated) ✅[^lab].
- **Sort the keys.** Two transactions that lock the same keys in different orders can deadlock; PostgreSQL then aborts one of them ✅[^pg-lock]. Sorting by the lock identifier, not by the key text, gives every writer the same order even when two keys share a hash: lock in the order returned by `SELECT DISTINCT hashtext(k) AS h FROM unnest($1::text[]) AS k ORDER BY h`, one call per row, or use the outer hash-order `SELECT` of `postgresql/advisory-locks.md`, which explains why an inner sort alone does not fix the order of the lock calls.
- **`hashtext()` can collide.** It returns an `integer` (`hashtext('K2')` = 270244769 in the lab) ✅[^lab], so many texts share each value; two unrelated keys with the same hash wait for each other, which costs time but not correctness.
- **Map database errors once.** `23505` and `55P03` reach NestJS as TypeORM `QueryFailedError` with the PostgreSQL code in `driverError.code` ✅[^lab]; without a filter they become `500 Internal server error` (`nestjs/request-pipeline/validation-and-errors.md`).
- **Isolation level matters.** The advisory-lock pattern relies on READ COMMITTED, where each statement sees data committed before it began ✅[^pg-iso]; at REPEATABLE READ every query sees a snapshot taken at the start of the transaction's first non-transaction-control statement ✅[^pg-iso], which in this pattern runs before the lock wait, so the check misses the other writer's row: the same lock-then-check design stored a key twice in 20 of 20 rounds at REPEATABLE READ, against 0 of 20 at READ COMMITTED ✅[^native].
- **Constraint names are generated.** TypeORM named the lab's unique constraint `UQ_5d217889d70428a09e2af5a332e` ✅[^lab]; name constraints explicitly if your error mapping matches on them.

## Takeaways
- Prefer a constraint or one atomic statement to any lock; add a lock only for check-then-write that spans rows or tables. [rule-candidate]
- Take advisory locks first, sorted by lock identifier, inside the same transaction as the check and the write. [rule-candidate]
- Do not treat TypeORM `@VersionColumn` as optimistic locking; put the version in the `UPDATE`'s `WHERE` and check the affected count. [rule-candidate]
- Set `SET LOCAL lock_timeout` on lock waits and map `55P03` to a retryable error.

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probes `probe-db-guards`, `probe-version-column`, `probe-two-processes`, `probe-singleton-races`, `probe-cron-replicas`. [^lab]
- Local review re-run, 2026-12-02, on a shared Windows 11 x64 host (Docker linux/amd64, Intel i7-10750H): `probe-two-processes` rebuilt from the lab's description, compiled with TypeScript 6.0.3 and run in `node:24.22.1-bookworm-slim` (digest `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`) with NestJS 12.6.3, pg 8.23.1 and async-mutex 0.5.0, against `postgres:17.12` (digest `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`). Two forked application contexts, each with its own `async-mutex`, 100 read-then-write increments each on one row: 111, 112 and 101 of 200 in one session, 100, 100 and 100 in another, 105, 100 and 120 in a third; the atomic `UPDATE` and `SELECT … FOR UPDATE` variants gave 200 in every run. [^review-rerun]
- `research/nestjs/review-lab-2026-12-02/concurrency/` — native re-run on 2026-12-02, Windows 11 x64 native, Node 24.22.1 (official Windows x64 build), NestJS 12.6.3, TypeORM 1.1.3, pg 8.23.1, against `postgres:17.12` in Docker (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9). `probe-db-guards`, two submissions sharing key K2, each locking the sorted `hashtext` identifiers with `pg_advisory_xact_lock` inside its transaction, then checking and inserting, 20 rounds: `lockthencheck: rounds with K2 twice 0 of 20; round 1: S1 inserted; S2 rejected K2` at READ COMMITTED and `lockthencheck_RR: rounds with K2 twice 20 of 20; round 1: S1 inserted; S2 inserted` at REPEATABLE READ; the container run of the review (`node:24.22.1-bookworm-slim`) gave the same counts. The probe's other rows gave this doc's lab results, except the generated unique-constraint name, which depends on the rebuilt table and column names (`UQ_e5eef0e3a5e7c2119af9d69a025`). [^native]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [Distributed locks](https://docs.nestjs.com/reliability/locks) — NestJS, living. Rank 1. Backs: `@OnOneInstance`, `@WithoutOverlapping`, leases in a shared store, the package shipping no shared store (a `LockStore` you implement; the default in-memory store excludes callers in one process only), `withLock()` rejecting with `LockNotAcquiredError` and `acquire()` resolving `null`, `wait` defaulting to one try and retrying with backoff, `AbortSignal`, fencing tokens, `waitForCompletion` working on one instance only. [^docs-locks]
- [Idempotency keys](https://docs.nestjs.com/reliability/idempotency) — NestJS, living. Rank 1. Backs: one run per `Idempotency-Key`, retries get the stored result, `409` `IDEMPOTENCY_KEY_IN_USE` with `Retry-After` while the first run is in flight, `422` `IDEMPOTENCY_KEY_REUSED` for a different request, shared stores. [^docs-idem]
- [Outbox](https://docs.nestjs.com/reliability/outbox) — NestJS, living. Rank 1. Backs: events saved in the same transaction and relayed with retries; delivery at least once, with consumer inboxes dropping duplicates; no transaction spans the database and the broker. [^docs-outbox]
- [Task scheduling](https://docs.nestjs.com/application/task-scheduling) — NestJS, living. Rank 1. Backs: `waitForCompletion` skips ticks while a run is in progress; jobs run on every instance. [^docs-schedule]
- [13.2. Transaction Isolation (PostgreSQL 17)](https://www.postgresql.org/docs/17/transaction-iso.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: a waiting updater re-evaluates its `WHERE` on the updated row; READ COMMITTED snapshots per statement; a REPEATABLE READ query sees a snapshot as of the start of the first non-transaction-control statement in the transaction. [^pg-iso]
- [13.3. Explicit Locking (PostgreSQL 17)](https://www.postgresql.org/docs/17/explicit-locking.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: row locks, deadlock detection, advisory locks. [^pg-lock]
- [9.28. System Administration Functions (PostgreSQL 17)](https://www.postgresql.org/docs/17/functions-admin.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `pg_try_advisory_xact_lock` returns `false` without waiting. [^pg-admin]
- [INSERT (PostgreSQL 17)](https://www.postgresql.org/docs/17/sql-insert.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `ON CONFLICT DO NOTHING`. [^pg-insert]
- [Appendix A. PostgreSQL Error Codes (PostgreSQL 17)](https://www.postgresql.org/docs/17/errcodes-appendix.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `23505 unique_violation`, `55P03 lock_not_available`. [^pg-codes]
- [Entities](https://typeorm.io/docs/entity/entities/) — TypeORM, living. Rank 1. Backs: `@VersionColumn` incremented on each `save`. [^typeorm-entities]
- [Find Options](https://typeorm.io/docs/working-with-entity-manager/find-options/) — TypeORM, living. Rank 1. Backs: `lock: { mode: 'optimistic', version }` only in `findOne`/`findOneBy`. [^typeorm-find]

## Related
- `nestjs/concurrency/concurrency-model.md` — why in-process guards stop at the process boundary.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — the transaction each database guard runs in.
- `nestjs/concurrency/replicas-and-scheduled-jobs.md` — once-per-tick jobs.
- `web-apis/http-error-mapping.md` — mapping conflicts to `409`.
- `postgresql/advisory-locks.md` — the advisory lock-then-check pattern in PostgreSQL in depth: ordered locking in one or several statements, isolation levels, `lock_timeout`, autocommit, hash collisions and deadlocks.

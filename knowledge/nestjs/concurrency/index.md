---
schema: topic-index/v1
kind: subtopic
topic: nestjs/concurrency
last-updated: 2026-12-03
---

# NestJS concurrency and synchronization

How to keep a NestJS 12 service correct when requests run concurrently and the service runs on several replicas: the event loop and shared singletons, per-request context with `AsyncLocalStorage`, getting one transaction to every repository, the database guards that settle races (constraints, atomic and conditional updates, row, version and advisory locks), and scheduled jobs on replicas. The deep dive follows one write operation through all layers; the five typed docs are distilled from it. `@nestjs/locks`, `@nestjs/idempotency` and `@nestjs/outbox` are covered from their official docs, with the results of a lab run of two instances on 2026-12-03 in `choosing-a-concurrency-guard.md` and `replicas-and-scheduled-jobs.md`; the deep dive describes them from the docs only. Not covered: concurrency concepts shared by every language (`concurrency/`) and PostgreSQL advisory locks in depth (`postgresql/advisory-locks.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [synchronization-deep-dive.md](synchronization-deep-dive.md) | deep-dive | One "submit each document once" operation through the event loop, the transaction and the database; four designs raced in the lab; invariants and misconceptions; synthesized into the five docs below | verified |
| [concurrency-model.md](concurrency-model.md) | concept | One event loop, interleaving at `await`, lost updates and leaked fields in singletons, blocking, why an in-process mutex stops at the process boundary | verified |
| [request-context-and-async-local-storage.md](request-context-and-async-local-storage.md) | concept | `AsyncLocalStorage` started in middleware, where it is visible, `nestjs-cls`, `@nestjs/observe`, cost against request scope | verified |
| [transactions-and-unit-of-work.md](transactions-and-unit-of-work.md) | concept | TypeORM transaction forms, nesting and savepoints, pool exhaustion, a request-scoped unit of work and where it breaks, `@nestjs-cls/transactional` | verified |
| [choosing-a-concurrency-guard.md](choosing-a-concurrency-guard.md) | reference | Fifteen guards with what they protect, whether they work across replicas, the error the loser gets, lab results; which to use when | verified |
| [replicas-and-scheduled-jobs.md](replicas-and-scheduled-jobs.md) | concept | `@Cron` on every replica, claiming ticks, `@nestjs/locks`, overlap and `waitForCompletion`, start and stop with the lifecycle | verified |

## References
- [Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage) — NestJS, living. Backs: subtopic scope.
- [Chapter 13. Concurrency Control (PostgreSQL 17)](https://www.postgresql.org/docs/17/mvcc.html) — PostgreSQL Global Development Group, living. Backs: subtopic scope.

## Related
- `concurrency/` — cross-language concurrency concepts.
- `nestjs/fundamentals/injection-scopes.md` — request scope, the alternative to ALS.

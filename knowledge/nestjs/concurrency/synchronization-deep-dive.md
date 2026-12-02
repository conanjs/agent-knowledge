---
schema: deep-dive/v1
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/common, @nestjs/platform-express, @nestjs/platform-fastify)", "@nestjs/typeorm 12.0.3 with TypeORM 1.1.3 and pg 8.23.1 on PostgreSQL 17.12, READ COMMITTED", "@nestjs/schedule 12.0.4", "nestjs-cls 7.1.0 with @nestjs-cls/transactional 4.0.4", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "@nestjs/locks, @nestjs/idempotency, @nestjs/outbox: docs only", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-updated: 2026-12-02
last-verified: 2026-12-02
synthesized-into:
  - { path: nestjs/concurrency/concurrency-model.md, on: 2026-12-02 }
  - { path: nestjs/concurrency/request-context-and-async-local-storage.md, on: 2026-12-02 }
  - { path: nestjs/concurrency/transactions-and-unit-of-work.md, on: 2026-12-02 }
  - { path: nestjs/concurrency/choosing-a-concurrency-guard.md, on: 2026-12-02 }
  - { path: nestjs/concurrency/replicas-and-scheduled-jobs.md, on: 2026-12-02 }
tags: [nestjs, concurrency, synchronization, transactions, advisory-lock, unit-of-work, async-local-storage, replicas, outbox, idempotency]
ranked-sources: true
---

# Synchronization in NestJS services: a deep dive

## Summary
**TL;DR:** Correctness under concurrency in a NestJS service is decided in three places: the event loop of one process (interleaving at every `await`), the transaction that carries a business operation (which connection each query uses), and the database that all replicas share (constraints, atomic statements and locks). This dive follows one "submit several documents for approval, each at most once" operation through all three, shows with lab runs where each common design breaks, and ends with the design that held: lock the keys first inside one transaction, check through that transaction, write and commit ✅[^lab], and publish side effects after the commit from an outbox ✅[^docs-outbox].
**Use this when:** you design or review a write path that must stay correct when the same request arrives twice, two users act on the same data, or the service runs on several replicas.
**Depth:** the concurrency model of one process and of replicas; request context; transaction propagation with TypeORM, a request-scoped unit of work and `@nestjs-cls/transactional`; database guards (atomic statements, constraints, row, version and advisory locks, `lock_timeout`); scheduled jobs on replicas; side effects after commit; a timeline of two racing submissions under four designs; a failure matrix.

## 1. Mental model
**The three layers.** Think of a bank with several branches (replicas). In each branch one clerk (the event loop) serves many customers by switching between them whenever one waits for the vault (an `await`). Each customer's paperwork travels in one folder (the transaction). The vault itself (the database) is shared by every branch, and only the vault's rules (constraints, locks) bind all branches at once.

```
 replica 1                         replica 2
 ┌───────────────────────────┐     ┌───────────────────────────┐
 │ event loop                │     │ event loop                │
 │  req A ─┐  req B ─┐       │     │  req C ─┐                 │
 │         ▼         ▼       │     │         ▼                 │
 │  singletons (A, B share)  │     │  singletons (own copies)  │
 │  tx of A │ tx of B        │     │  tx of C                  │
 └────┬─────┴──────┬─────────┘     └────┬──────────────────────┘
      │ connection │ connection         │ connection
      ▼            ▼                    ▼
 ┌──────────────────────────────────────────────────────────┐
 │ PostgreSQL: rows, constraints, row locks, advisory locks │  ← the only state all requests share
 └──────────────────────────────────────────────────────────┘
```

**Glossary.**
- **Interleaving:** two requests' code alternating on one thread, switching at `await` points.
- **Transaction:** a set of statements committed or rolled back together, on one database connection.
- **Unit of work:** in this doc, an object that starts a transaction and lets repositories find it. Fowler's pattern of the same name keeps the list of objects a business transaction changed and coordinates writing out their changes ✅[^fowler-uow].
- **Advisory lock:** a lock on a number the application chooses, held by the database's lock manager, not tied to any row ✅[^pg-lock].
- **Check-then-write:** reading whether an action is allowed, then writing based on the answer; correct only if nothing else writes in between.

## 2. Concept architecture
The operation: a client submits a list of document numbers; each number may be submitted only once, across every user and every replica. Seven actors:
- **Client** — its job: send `POST /submissions` with the numbers, via HTTP.
- **Request pipeline** — its job: validate the body and route it, via guards, pipes and the handler (`nestjs/request-pipeline/request-lifecycle.md`).
- **Submission service (singleton)** — its job: run the business rules, via its methods, shared by every concurrent request.
- **Transaction holder** — its job: give repositories the current transaction, via a request-scoped unit of work or an ALS-based `TransactionHost`.
- **Repositories** — their job: read and write rows, via the transaction's entity manager.
- **PostgreSQL** — its job: enforce constraints and grant locks, via SQL.
- **Other replicas and jobs** — their job: run the same code concurrently, via their own processes.

Which guard each layer can provide:

| Layer | Guard it can provide | Reaches other replicas |
|---|---|---|
| Event loop | Synchronous code between two `await`s; an in-process mutex ✅[^lab] | No ✅[^lab] |
| Transaction holder | All writes of one operation commit or roll back together ✅[^typeorm-tx] | Through the database only |
| Database | Unique constraints, conditional and atomic updates, row locks, advisory locks ✅[^lab] | Yes ✅[^lab] |

## 3. How it works
### 3.1 The event loop interleaves at `await`
JavaScript runs on one thread per process; while it runs one callback it serves nobody else ✅[^node-loop]. Nest shares connection pools and singleton services across requests ✅[^docs-scopes]. So two requests in one process never run JavaScript at the same instant, but a read, an `await`, then a write on shared state is a race; the lab lost 99 of 100 increments that way ✅[^lab].

### 3.2 Request context
Per-request values (user, request id, the open transaction) cannot live in a singleton's fields. `AsyncLocalStorage` carries a store through every asynchronous operation created inside `run()` ✅[^node-als]; started in middleware, it reached every later stage of the request ✅[^lab][^docs-als]. Request scope is the built-in alternative; it bubbles up to every dependent class ✅[^docs-scopes].

### 3.3 The transaction must reach every query
Only queries sent through the transaction's entity manager belong to the transaction ✅[^typeorm-tx]. A field-based, request-scoped unit of work holds one transaction per request in one field; a second transactional call in the same request overwrites or clears it ✅[^lab]. An ALS-based transaction host keeps one transaction per async chain and supports propagation modes such as `Required` and `RequiresNew` ✅[^cls-tx].

### 3.4 The database is the referee
- A unique constraint lets exactly one of many concurrent inserts of a key succeed; the others fail with `23505` ✅[^lab][^pg-codes].
- At READ COMMITTED, a statement sees rows committed before it began, and an `UPDATE` that waited for another writer re-evaluates its `WHERE` on the new row version ✅[^pg-iso].
- `pg_advisory_xact_lock(key1, key2)` takes an exclusive transaction-level lock on an application-chosen pair of integers, waiting if needed, and it is released at the end of the transaction ✅[^pg-admin][^pg-lock].
- `SET LOCAL lock_timeout` makes a statement that waits too long fail with `55P03` (`lock_not_available`) ✅[^lab][^pg-codes].

### 3.5 Lock-then-check
For a rule that spans tables or keys with no row yet, the sequence that held in the lab, inside one transaction at READ COMMITTED:
1. **Service → PostgreSQL (in the transaction):** `SET LOCAL lock_timeout = '…'`.
2. **Service → PostgreSQL:** advisory-lock every key, deduplicated and sorted by the lock identifier (the hash), not by the key text, so all writers take the same identifiers in the same order even when two keys share a hash.
3. **Service → PostgreSQL (same transaction):** check which keys are already used. Because the check starts after the lock is granted, it sees rows committed by the previous holder ✅[^pg-iso].
4. **Service → PostgreSQL:** write the rows and, if a message must go out, an outbox row in the same transaction ✅[^docs-outbox].
5. **PostgreSQL:** commit releases the locks ✅[^pg-lock].
6. **Outbox relay (after commit):** publishes the message, with retries ✅[^docs-outbox].

A cheaper check before the transaction can reject obvious duplicates early, but only the check inside step 3 decides.

### 3.6 Side effects and retries
Saving data and publishing a message are writes to two systems with no shared transaction ✅[^docs-outbox]. The outbox saves the message in the same transaction and relays it after commit, with retries ✅[^docs-outbox]. Client retries of a request whose response was lost are handled by an idempotency key: one run per key, later retries get the stored result ✅[^docs-idem].

### 3.7 Scheduled work
Every replica runs every `@Cron()` job ✅[^docs-schedule]. A job that must run once per tick needs a shared claim: a unique key or a lease ✅[^lab][^docs-locks].

## 4. Worked examples
### 4.1 Two submissions that share a document, four designs
Submission S1 = {K1, K2}, submission S2 = {K3, K2}, sent at the same moment; each design ran 20 rounds in the lab, with a 50 ms pause between check and insert to widen the window ✅[^lab].

| Design | Rounds with K2 stored twice | Round 1 results |
|---|---|---|
| Check, then insert, in one transaction, no lock | 20 of 20 | both inserted |
| Advisory lock taken in autocommit, then check and insert in a transaction | 20 of 20 | both inserted |
| Lock the keys sorted by their hash, check, insert, all in one transaction | 0 of 20 | S1 inserted, S2 rejected (`K2` already submitted) |
| Unique constraint on the document number (separate run, 20 inserts of one key) | 0 duplicates | 1 inserted, 19 × `23505` |

**Timeline of the lock-then-check design** (one round):

| Step | S1 (connection 1) | S2 (connection 2) |
|---|---|---|
| 1 | `BEGIN`; locks hash(K1), hash(K2) in sorted order | `BEGIN`; tries hash(K2) first or second, by sort order |
| 2 | holds both locks | waits on hash(K2) |
| 3 | checks K1, K2: none used; inserts | still waiting |
| 4 | `COMMIT`: locks released | granted; checks K3, K2: K2 now used (sees S1's committed row) |
| 5 | — | returns "rejected: K2" and rolls back |

In the lab's round 1 S1 won and S2 was rejected; in an earlier run of the same probe (keys sorted by text instead of by hash) S2 won round 1. Which submission wins depends on which transaction gets the contested lock first; the guarantee is that exactly one of them stores K2 ✅[^lab].

### 4.2 Where a field-based unit of work breaks
A request-scoped unit of work with one `manager` field, and a request that runs two transactional calls ✅[^lab]:

| Call shape | Expected rows | Rows left |
|---|---|---|
| One `withTransaction` per request, 5 concurrent requests | 5 rows, 5 transactions | 5 rows, 5 transactions (correct) |
| Two calls with `Promise.allSettled`, the first fails after its insert | B | A and B: A's insert went through B's transaction, B's through autocommit |
| Nested call, outer fails at the end | none | `inner` and `outer-2` |

The same shapes with `@nestjs-cls/transactional` left exactly the expected rows ✅[^lab].

### 4.3 What a lock wait looks like to the caller
Another transaction held the advisory lock on K9 for 1 second; the caller set `lock_timeout = '200ms'` and got, after 224 ms, `QueryFailedError` with code `55P03` and message `canceling statement due to lock timeout` ✅[^lab]. Without a filter that maps it, NestJS answers `500 Internal server error` ✅[^docs-filters].

## 5. Reference & invariants
| Invariant | Holds when | Breaks when |
|---|---|---|
| A business operation is atomic | Every query goes through the operation's transaction manager ✅[^typeorm-tx] | A repository uses the default manager, or a field-based unit of work is shared by nested or parallel calls ✅[^lab] |
| A check sees concurrent winners | The check runs after the lock is granted, in the same transaction, at READ COMMITTED ✅[^pg-iso][^lab] | The lock is taken in another transaction, or the check runs before the lock ✅[^lab] |
| Concurrent writers do not deadlock on advisory locks | All writers lock the deduplicated lock identifiers (the hashes, not the key texts) in one sorted order ✅[^pg-lock] | Orders differ, including keys sorted by text when two keys share a hash; PostgreSQL then aborts one transaction with a deadlock error (`40P01`) ✅[^pg-lock][^pg-codes][^review] |
| A per-request value stays with its request | Kept in locals, arguments, request scope or ALS ✅[^lab] | Kept in a singleton field across an `await` ✅[^lab] |
| A job runs once per tick across replicas | A shared claim decides ✅[^lab] | It relies on process memory or a short transaction-level try-lock |
| A side effect matches the committed data | Published from an outbox after commit ✅[^docs-outbox] | Published inside the transaction or before commit |

## 6. Trade-offs, pitfalls & misconceptions
| Misconception or pitfall | Reality |
|---|---|
| "Node.js is single-threaded, so there are no races." | There are no thread-level data races; there are interleavings at `await`, and replicas run in parallel ✅[^lab]. The docs' "fully safe" refers to the first ✅[^docs-scopes] |
| "Wrapping it in a transaction prevents duplicates." | At READ COMMITTED, two transactions that both check and then insert both see nothing and both insert; 20 of 20 rounds duplicated ✅[^lab] |
| "An advisory lock call anywhere before the insert is enough." | In autocommit the lock ends with its own statement's transaction; 20 of 20 rounds duplicated ✅[^lab] |
| "`@VersionColumn` gives optimistic locking." | TypeORM 1.1.3's `save()` wrote over a newer version without a check ✅[^lab] |
| "A mutex makes it safe." | Only in one process: across two, about half the increments were lost (101 of 200 survived in the lab run; the count varies by run) ✅[^lab][^review] |
| "A request-scoped unit of work is one transaction per request, so it is safe." | Only with one transactional call at a time per request ✅[^lab] |
| "A 409 from a race is a bug." | It is the correct answer for the loser; map `23505` and the re-check's rejection to `409 Conflict`, and `55P03` to a retryable error |
| Holding locks across slow work | A lock lasts until commit; keep the transaction to the database statements only |
| Sorting keys by their text before hashing them into lock identifiers | `hashtext()` returns an `integer` ✅[^lab], so two different keys can share a value; writers that sort by text can then take the same two identifiers in opposite orders and deadlock. Sort by the identifier itself |

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probes `probe-singleton-races`, `probe-two-processes`, `probe-request-context`, `probe-tx-patterns`, `probe-uow-request-scoped`, `probe-cls-transactional`, `probe-db-guards`, `probe-version-column`, `probe-cron-replicas`. [^lab]
- Review re-runs, 2026-12-02 — probes rebuilt from this doc's descriptions (the original probe sources are not in the repository), run on a Windows 11 x64 host (shared machine), Docker linux/amd64, Intel i7-10750H, against `postgres:17.12` (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9) with NestJS 12.6.3, pg 8.23.1 and async-mutex 0.5.0. `probe-db-guards` in `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53): keys `doc-259810` and `doc-73795` share the `hashtext` value -1662012332, and `doc-365120` and `doc-392150` share -1627036650; two writers that locked `["doc-73795","doc-392150"]` and `["doc-259810","doc-365120"]`, each in key-text order, ended `40P01 deadlock detected` and `committed`. Two processes, each with its own async-mutex, each running 100 concurrent read-then-write increments of one row: 106 of 200 survived (forked Node.js processes, `node:24.22.1-alpine`); in a second rebuild with forked Nest application contexts (`node:24.22.1-bookworm-slim`, sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c), 111, 112 and 101 survived in three runs. The rebuilt probes and their outputs are in `research/nestjs/review-lab-2026-12-02/` (`sync/` and `concurrency/`). [^review]
- [Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes) — NestJS, living. Rank 1. Backs: shared singletons and pools, "fully safe", scope bubbling. [^docs-scopes]
- [Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage) — NestJS, living. Rank 1. Backs: ALS started in middleware is available to later stages. [^docs-als]
- [Exception filters](https://docs.nestjs.com/exception-filters) — NestJS, living. Rank 1. Backs: unrecognized exceptions become `500 Internal server error`. [^docs-filters]
- [Task scheduling](https://docs.nestjs.com/application/task-scheduling) — NestJS, living. Rank 1. Backs: every process runs every job. [^docs-schedule]
- [Distributed locks](https://docs.nestjs.com/reliability/locks) — NestJS, living. Rank 1. Backs: leases in a shared store. [^docs-locks]
- [Idempotency keys](https://docs.nestjs.com/reliability/idempotency) — NestJS, living. Rank 1. Backs: one run per key, stored results for retries. [^docs-idem]
- [Transactional outbox](https://docs.nestjs.com/reliability/outbox) — NestJS, living. Rank 1. Backs: no transaction spans database and broker; outbox saved in the same transaction and relayed after commit. [^docs-outbox]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: JavaScript runs on the event loop thread. [^node-loop]
- [Asynchronous context tracking (Node.js v24)](https://nodejs.org/docs/latest-v24.x/api/async_context.html) — Node.js project, living. Rank 1. Backs: the store follows async operations created in `run()`. [^node-als]
- [Transactions](https://typeorm.io/docs/transactions/) — TypeORM, living. Rank 1. Backs: use the provided transactional entity manager for every operation. [^typeorm-tx]
- [@nestjs-cls/transactional](https://papooch.github.io/nestjs-cls/plugins/available-plugins/transactional) — Ondřej Švanda (nestjs-cls author), living. Rank 1. Backs: `TransactionHost`, propagation modes. [^cls-tx]
- [13.2. Transaction Isolation (PostgreSQL 17)](https://www.postgresql.org/docs/17/transaction-iso.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: READ COMMITTED visibility; re-evaluation of a waiting `UPDATE`. [^pg-iso]
- [13.3. Explicit Locking (PostgreSQL 17)](https://www.postgresql.org/docs/17/explicit-locking.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: advisory locks, transaction-level release, deadlock detection, locking in a consistent order to avoid deadlocks. [^pg-lock]
- [9.28. System Administration Functions (PostgreSQL 17)](https://www.postgresql.org/docs/17/functions-admin.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `pg_advisory_xact_lock` signatures and behaviour. [^pg-admin]
- [Appendix A. PostgreSQL Error Codes (PostgreSQL 17)](https://www.postgresql.org/docs/17/errcodes-appendix.html) — PostgreSQL Global Development Group, living. Rank 1. Backs: `23505`, `55P03`, `40P01` (`deadlock_detected`). [^pg-codes]
- [Unit of Work](https://martinfowler.com/eaaCatalog/unitOfWork.html) — Martin Fowler (the pattern catalog of *Patterns of Enterprise Application Architecture*), living. Rank 3. Backs: the pattern's own definition in the glossary. [^fowler-uow]

## Related
- `nestjs/concurrency/concurrency-model.md`, `nestjs/concurrency/request-context-and-async-local-storage.md`, `nestjs/concurrency/transactions-and-unit-of-work.md`, `nestjs/concurrency/choosing-a-concurrency-guard.md`, `nestjs/concurrency/replicas-and-scheduled-jobs.md` — the typed docs distilled from this dive.
- `concurrency/structured-concurrency.md` — owning and cancelling concurrent work.
- `software-design/ddd/aggregates.md` — sizing the consistency boundary one transaction protects.
- `postgresql/advisory-locks.md` — the advisory lock-then-check pattern in PostgreSQL in depth: isolation levels, `lock_timeout`, autocommit, hash collisions and deadlocks, measured on PostgreSQL 16 to 19.
- `postgresql/transactions-and-isolation-deep-dive.md` — when each isolation level takes its snapshot, which is why lock-then-check needs READ COMMITTED (or SERIALIZABLE for every writer, with retries).

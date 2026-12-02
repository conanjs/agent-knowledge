# Fixes: nest-concurrency (PR #44, branch kb/nestjs), Windows pass, 2026-12-02

Worktree `D:\Company\ak-wt\pr44-nestjs`; edited only the four owned files; no git command that changes state.

Applied: 17 (2 error, 5 gap, 9 nit, 1 cross-item). Not applied: 1.

## Own re-run (checked before applying)
- Work folder `D:\Company\labs-windows\review\work-nest-concurrency-fix\lab` (copies of the reviewer's probes plus
  compile checks); saved output `D:\Company\labs-windows\review\work-nest-concurrency-fix\outputs-fix-2026-12-02.txt`.
- Images: `node:24.22.1-bookworm-slim` (`sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`),
  `postgres:17.12` (`sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`); containers
  `kbrevw-nest-concurrency-fix-*` on a private network, removed at the end.
- Installed: NestJS 12.6.3 (Express 5.3.0, Fastify 5.12.8), @nestjs/schedule 12.0.4, TypeScript 6.0.3, pg 8.23.1,
  async-mutex 0.5.0, @nestjs/locks 0.0.6, @nestjs/idempotency 0.0.4, @nestjs/outbox 0.1.4.
- Results:
  - await kinds: same as the reviewer (100 ×3 for `Promise.resolve()` and an async function with no I/O; 1 ×3 for
    `setImmediate`, 0 ms and 1 ms timers).
  - Root path: Express `forRoutes('*path')` gave no store on `GET /`; `'{*path}'` gave one on both adapters.
  - The corrected artifact ran on both adapters; its middleware received `IncomingMessage`/`ServerResponse`.
  - Compile checks: the old artifact gave `TS7006` for `req`, `_res`, `next`; the typed one compiled. The old cron form
    gave `TS2353`; `@Cron('* * * * * *', { waitForCompletion: true })` compiled. `Cron(cronTime, options?)` in typings.
  - Emitter: `req-1` / `undefined` / `req-1` with `AsyncResource.bind`.
  - Two processes with own mutex: 100, 100, 100 (reviewer's saved session: 111, 112, 101); atomic and `FOR UPDATE` 200.
  - Installed sources: `@nestjs/locks` ships only `in-memory-lock.store.js`; `@nestjs/idempotency` has
    `IDEMPOTENCY_KEY_REUSED`/422 and `IDEMPOTENCY_KEY_IN_USE`/409.
- Pages opened 2026-12-02: docs.nestjs.com `reliability/idempotency`, `reliability/locks`, `reliability/outbox`,
  `middleware`, `recipes/async-local-storage` (uses `'*path'`, untyped params); nodejs.org `dont-block-the-event-loop`
  (no "worker_threads"; Worker Pool via C++ add-on or Child Process/Cluster; serialization cost; pool sizing),
  v24 `worker_threads`, `async_context` (listener context, `AsyncResource.bind`), `events` (same async context as
  `emit()`); postgresql.org 17 `mvcc.html` (title "Chapter 13. Concurrency Control").

## Applied
- CM-1 (error) → `concurrency-model.md:17` → TL;DR: interleave "at every `await` that waits for I/O or a timer",
  footnotes `[^node-loop][^lab][^review-rerun]`.
  → `:53` → step 3 renamed "Interleaving happens at `await`s that wait"; the original sentence kept, now conditional on a
  pending promise; added the settled-promise case (100 of 100 against 1 of 100) ✅[^review-rerun]. Takeaway "Treat
  every `await` … as a race" kept.
- CG-1 (error) → `choosing-a-concurrency-guard.md:41` → losing-caller cell: stored result once finished; in-flight
  duplicate `409` `IDEMPOTENCY_KEY_IN_USE` with `Retry-After`; different body or URL `422` `IDEMPOTENCY_KEY_REUSED`.
  → `:55` → same claim in the situation table: "Retries get the first result once it has finished".
  → `:80` → `[^docs-idem]` Backs extended.
- CG-2 (gap) → `choosing-a-concurrency-guard.md:40` → Across replicas: only with a shared `LockStore` you implement and
  register; the default in-memory store excludes callers in one process only. Losing caller: decorators skip the tick;
  `withLock()` rejects with `LockNotAcquiredError`, `acquire()` resolves `null`, unless `wait` is set (retries with
  backoff); the `AbortSignal` and fencing-token text kept.
  → `:79` → `[^docs-locks]` Backs extended.
- RC-1 (gap) → `request-context-and-async-local-storage.md:36` → artifact `.forRoutes('{*path}')` with a comment.
  → `:76` → new Edge cases row for `'*path'` (Express `GET /` has no store; Fastify has one; braces make it optional).
  → `:92` → takeaway names `forRoutes('{*path}')`.
  → `:103` → new reference `[^docs-middleware]`; `[^docs-als]` Backs now notes the recipe binds `'*path'`.
- CM-2 (gap) → `concurrency-model.md:98` → Trade-offs row: `worker_threads` ✅[^node-workers] or a pool of child
  processes ✅[^node-loop]; costs "Message passing (objects are serialized) and pool sizing" ✅[^node-loop].
  "or a queue" removed: the cited page does not support it (KB-13 reason: unverifiable against the cited source).
  → `:115` → new reference `[^node-workers]`; `[^node-loop]` Backs extended.
- RC-2 (gap) → `request-context-and-async-local-storage.md:50` → step 3 conditional on `emit()` inside the request;
  listeners run in the async context of `emit()`, not `on()` ✅[^node-events][^node-als].
  → `:65` → table row "listener called by `emitter.emit()` during the request".
  → `:77` → new Edge cases row (listener fired outside the request: `undefined`; `AsyncResource.bind()`).
  → Backs of `[^node-als]` and `[^node-events]` extended.
- CG-3 (gap) → `choosing-a-concurrency-guard.md:42` → "Events relayed after commit with retries, at least once;
  consumers must drop duplicates". `[^docs-outbox]` Backs extended.
- CM-3 (nit, misleading: one race outcome given as fixed) → `concurrency-model.md:17`: "lost about half of 200 … (101 of
  200 survived in the lab run; the count varies from run to run)". `:77`: "101 (one run; 100 to 112 in six review
  re-runs ✅[^review-rerun])". `:88`, `:90`: "(101 of 200 in the lab run)". The lab number 101 is unchanged, so it
  still equals the deep dive's.
- CG-4 (nit, as CM-3) → `choosing-a-concurrency-guard.md:29` → "2 processes: about half lost (101 of 200 in the lab
  run; varies by run) ✅[^lab][^review-rerun]".
- CG-5 (nit, wrong) → `choosing-a-concurrency-guard.md:22` → "2 to 100 concurrent callers in one process, two
  processes of 100 calls each, or three replica processes claiming cron ticks" (the cron row used 3 replicas, so it
  was added to the reviewer's wording).
- CG-6 (nit, wrong: does not type-check) → `choosing-a-concurrency-guard.md:43` → "`@Cron(expression, {
  waitForCompletion: true })`".
- CG-8 (nit, misleading) → `choosing-a-concurrency-guard.md:60` → the claim about sorting by lock identifier is kept;
  the ambiguous "`ORDER BY` over the hashed keys" is replaced by the client-loop query or the outer hash-order `SELECT`,
  with a link to `postgresql/advisory-locks.md` for why an inner sort alone is not enough.
- CG-9 (nit, the cited source does not back "every writer") → `choosing-a-concurrency-guard.md:51` → "…; the losers
  get `23505` ✅[^lab][^pg-codes]".
- CG-10 (nit, misleading "deterministic") → `choosing-a-concurrency-guard.md:54` → "Exactly one replica runs each tick,
  though which one wins is not balanced ✅[^lab]". This is backed by the same 2026-12-01 probe (`probe-cron-replicas`),
  where r3 never won, as stated in `replicas-and-scheduled-jobs.md:61`.
- RC-3 (nit, does not compile under the lab's strict tsconfig) → `request-context-and-async-local-storage.md:30-36` →
  `import type { IncomingMessage, ServerResponse } from 'node:http'`; parameters typed `(req: IncomingMessage, _res:
  ServerResponse, next: () => void)`.
- IX-1 (nit, wrong title; schema asks for "not covered") → `index.md:24` → "Chapter 13. Concurrency Control
  (PostgreSQL 17)". `index.md:10` → "Not covered: concurrency concepts shared by every language (`concurrency/`) and
  PostgreSQL advisory locks in depth (`postgresql/advisory-locks.md`)".
- Cross-item 1 from nest-sync (checked: `postgresql/advisory-locks.md` exists in the worktree; no nestjs/concurrency
  doc linked it; it covers ordering, isolation levels, `lock_timeout`, 25P02, collisions and deadlocks) →
  `choosing-a-concurrency-guard.md:96` → Related entry merged with CG-8's: "`postgresql/advisory-locks.md` — the
  advisory lock-then-check pattern in PostgreSQL in depth: ordered locking in one or several statements, isolation
  levels, `lock_timeout`, autocommit, hash collisions and deadlocks."
- Re-run records (new local-artifact references `[^review-rerun]`): `concurrency-model.md:111`,
  `choosing-a-concurrency-guard.md:77`, `request-context-and-async-local-storage.md:100`. Each gives what ran, the image
  digests, the machine (shared Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H), the date and the results, and
  uses no timing. New results cite `[^review-rerun]`, not `[^lab]`, because the 2026-12-01 lab did not run them.
- Front-matter and counts: `last-verified`/`last-updated` set to 2026-12-02 in the three docs; `index.md`
  `last-updated` set to 2026-12-02. `applies-to` unchanged, because the re-run used only versions already listed.
  Verification status: `concurrency-model.md:107` 25 → 30 ✅; `choosing-a-concurrency-guard.md:73` 50 ✅ (unchanged);
  `request-context-and-async-local-storage.md:96` 25 → 29 ✅; 0 ⚠️ in all three (counted in the body).

## Not applied
- CG-7 (nit, `choosing-a-concurrency-guard.md:63`) → the reviewer marks the text correct, and it is not misleading or
  mis-cited. Adding the REPEATABLE READ measurement would be a scope addition; `postgresql/advisory-locks.md`, now
  linked, already covers it.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` (worktree root):
`knowledge validate: 698 docs, 66 deep dives, 190 indexes (legacy docs skipped) — 2026-12-02` → `FAIL (1)`.

The FAIL and the warnings are not in my files. The only FAIL is `KD-9 nestjs/concurrency/replicas-and-scheduled-jobs.md`
(Verification-status date 2026-12-01 against front-matter 2026-12-02), plus a `KD-9` count warning on the same file;
that file belongs to nest-sync and is being edited concurrently. The other warnings (KD-6, DD-4) are in other topics
and existed before this pass. No FAIL or warning names any of the four nest-concurrency files.

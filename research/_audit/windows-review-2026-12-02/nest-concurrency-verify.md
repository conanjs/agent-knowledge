# Verify: nest-concurrency fixes (PR #44, branch kb/nestjs), Windows pass, 2026-12-02

Worktree `D:\Company\ak-wt\pr44-nestjs`. Scope: only the lines the fix pass changed in the four owned files
(`git diff` per file: 50 added and 40 removed lines). No git command that changes state.

Result: 3 problems found, 3 fixed (all in the owned files). Every other changed claim checked out.

## How it was checked
- Own re-run, work folder `D:\Company\labs-windows\review\work-nest-concurrency-verify\lab` (the fix pass's probes,
  copied and read first, plus a new `socket-close-context.cjs`); saved output
  `D:\Company\labs-windows\review\work-nest-concurrency-verify\outputs-verify-2026-12-02.txt`.
- Images: `node:24.22.1-bookworm-slim` (`sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`),
  `postgres:17.12` (`sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`); containers
  `kbrevw-nest-concurrency-verify-*` on a private network, removed at the end.
- Installed and printed: Node.js v24.22.1, NestJS 12.6.3 (Express 5.3.0, Fastify 5.12.8), @nestjs/schedule 12.0.4,
  @nestjs/locks 0.0.6, @nestjs/idempotency 0.0.4, @nestjs/outbox 0.1.4, TypeScript 6.0.3, pg 8.23.1, async-mutex 0.5.0.
- Pages opened 2026-12-02: docs.nestjs.com `reliability/locks`, `reliability/idempotency`, `reliability/outbox`,
  `middleware`, `recipes/async-local-storage`, `techniques/queues`; nodejs.org `dont-block-the-event-loop`, v24
  `worker_threads`, `async_context`, `events`; postgresql.org 17 `mvcc.html`.

## Problems found and fixed
1. **KB-13: correct content erased (CM-2).** `concurrency-model.md:98`: the fix removed "or a queue" as unverifiable,
   but https://docs.nestjs.com/techniques/queues says queues "Break up monolithic tasks that may otherwise block the
   Node.js event loop" by delegating CPU-intensive work to other processes. Restored as "or a queue whose jobs run in
   other processes ✅[^docs-queues]", added the reference `[^docs-queues]` (`:116`, Rank 1), count 30 → 31 ✅.
2. **Variation range too narrow (CM-3).** `concurrency-model.md:77` said "100 to 112 in six review re-runs". This
   re-run of `probe-two-processes` gave 105, 100 and 120 of 200 (atomic and `FOR UPDATE`: 200 in all runs). Changed to
   "100 to 120 in nine review re-runs"; the `[^review-rerun]` entries in `concurrency-model.md:111` and
   `choosing-a-concurrency-guard.md:77` now list the third session. The lab number 101 is unchanged, so it still
   equals the deep dive's (`synchronization-deep-dive.md:156`).
3. **✅ only partly earned (RC-2 edge row).** `request-context-and-async-local-storage.md:77` cites `[^review-rerun]`
   for `undefined` with two examples (a socket `close`, a timer-driven emitter), but the record covered only the timer
   case. Ran it: a `close` listener registered on the request's socket inside `als.run()` read `undefined` when the
   socket closed, and `req-1` with `AsyncResource.bind()`. Added to the record at `:100` ("in three sessions").

## Changed claims confirmed (no edit needed)
- **CM-1** (`concurrency-model.md:17`, `:53`): await kinds re-run: `Promise.resolve()` and an async function with no
  I/O 100, 100, 100; `setImmediate`, 0 ms and 1 ms timers 1, 1, 1. The wording "does not return to the event loop"
  matches `javascript/best-practices/nodejs-event-loop-and-threads.md:238`.
- **CM-2 rest**: worker_threads page: "Workers (threads) are useful for performing CPU-intensive JavaScript
  operations"; event-loop page: own pool "using Child Process or Cluster", objects serialized, Worker count against
  cores. No "worker_threads" on that page, so the split citation is right.
- **CG-1**: idempotency page: 409 `IDEMPOTENCY_KEY_IN_USE` with `Retry-After` while the first runs; 422
  `IDEMPOTENCY_KEY_REUSED` for a different body or URL; installed interceptor lines 258-266 agree.
- **CG-2**: locks page: "the package doesn't ship one"; in-memory store "excludes callers in one process only";
  `withLock()` rejects with `LockNotAcquiredError`, `acquire()` resolves `null`; "`wait` defaults to `0` (try once);
  a longer wait retries with backoff"; the tutorial's stores are Drizzle and TypeORM on PostgreSQL, and Redis.
  Installed `dist/stores/` holds only `in-memory-lock.store.*`.
- **CG-3**: outbox page: "The overall guarantee is at least once, with consumer inboxes absorbing the duplicates".
- **CG-4, CG-5, CG-10**: 101 equals the deep dive; `lab-setup.md:100` lists `@Cron` on two and three replicas;
  `replicas-and-scheduled-jobs.md:61` records r3 never winning.
- **CG-6**: installed typing `Cron(cronTime, options?)`; `@Cron('* * * * * *', { waitForCompletion: true })` compiled,
  the old form gave `TS2353`.
- **CG-8 and cross-item**: the query in the doc ran on PostgreSQL 17.12 (`{K2,K1,K2,K3}` → 3 sorted distinct values,
  `K2` = 270244769); it is the same text as `postgresql/advisory-locks.md:31`, and `:254` gives the inner-sort warning.
- **CG-9**: unchanged claim, now also backed by the lab row (1 of 20 inserts succeeded).
- **RC-1, RC-3**: `forRoutes('*path')`: Express `GET /` no store, Fastify store; `'{*path}'`: store on both. The doc's
  artifact compiled under `strict: true` (old form: `TS7006` ×3) and its middleware received `IncomingMessage` and
  `ServerResponse` on both adapters. Middleware page: "`abcd/` with no additional characters does not match", braces
  make it optional. The recipe uses `'*path'` with untyped parameters.
- **RC-2**: emitter re-run `req-1` / `undefined` / `req-1`; events page: ordinary emitters' listeners "run in the same
  async context as the emit()"; async_context page: listeners "may be run in a different execution context than the
  one that was active when eventEmitter.on() was called", with an `AsyncResource.bind` example.
- **IX-1**: page title "PostgreSQL: Documentation: 17: Chapter 13. Concurrency Control"; `concurrency/` and
  `postgresql/advisory-locks.md` exist.
- **KB-13**: every other removed line was wrong, imprecise, or kept in a longer form.
- **Counts** (body markers): `concurrency-model.md` 31 ✅ / 0 ⚠️ (line says 31), `choosing-a-concurrency-guard.md`
  50 / 0 (50), `request-context-and-async-local-storage.md` 29 / 0 (29).
- **KB-2**: no personal names, handles or `C:\Users\<name>` paths in the added lines.

## Caveats
- The reviewer's report also lists an earlier, unsaved session (112, 123, 104). The doc's range counts only the nine
  recorded runs, so it says "in nine review re-runs".
- The await-kinds and two-process results are counts, not timings, so the shared machine does not affect them.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` (worktree root):
`knowledge validate: 698 docs, 66 deep dives, 190 indexes (legacy docs skipped) — 2026-12-02` → `FAIL (2)`. Both
FAILs are `KB-12` in `nestjs/fundamentals/lifecycle-events.md`, which another group is editing at the same time.
None of the FAILs or warnings is in the four nest-concurrency files.

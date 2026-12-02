# Review: nest-concurrency (PR #44, branch kb/nestjs), Windows pass, 2026-12-02

Files reviewed, every line: `knowledge/nestjs/concurrency/concurrency-model.md`,
`knowledge/nestjs/concurrency/choosing-a-concurrency-guard.md`,
`knowledge/nestjs/concurrency/request-context-and-async-local-storage.md`,
`knowledge/nestjs/concurrency/index.md` (worktree `D:\Company\ak-wt\pr44-nestjs`, read only).

Counts: 2 error, 5 gap, 10 nit; 3 cross-items.

Lab used for every re-run below (rebuilt from the docs' descriptions, because the original probe scripts are not in the repo; see Not checked):
- Work folder: `D:\Company\labs-windows\review\work-nest-concurrency\lab` (`src\probe-*.ts`, `package.json`, `tsconfig.json` copied from `nestjs/lab-setup.md` step 2). Saved output of the last re-run: `D:\Company\labs-windows\review\work-nest-concurrency\outputs-rerun-2026-12-02.txt`.
- Images: `node:24.22.1-bookworm-slim` (digest `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`, pulled 2026-12-02), `postgres:17.12` (digest `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`).
- Containers `kbrevw-nest-concurrency-node` and `kbrevw-nest-concurrency-pg` on private network `kbrevw-nest-concurrency-net`, no published port; removed at the end.
- Installed and printed: node v24.22.1; @nestjs/core, common, platform-express, platform-fastify 12.6.3; @nestjs/typeorm 12.0.3; typeorm 1.1.3; pg 8.23.1; @nestjs/schedule 12.0.4; nestjs-cls 7.1.0; async-mutex 0.5.0; typescript 6.0.3; @nestjs/locks 0.0.6; @nestjs/idempotency 0.0.4; @nestjs/outbox 0.1.4; express 5.3.0; fastify 5.12.8. `select version()`: `PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu`.
- Build and run: `npx tsc -p tsconfig.json && node dist/<probe>.js` inside the node container.

## Findings (most severe first)

### CM-1 · `concurrency-model.md:17` and `:53` · error · confidence high
**Claim:** "they interleave at every `await`" (line 17); "An async handler runs until its first `await`; the event loop then runs other ready callbacks, including other requests' handlers, before resuming it" (line 53).
**What is true:** Only an `await` whose promise is still pending (I/O, timer, `setImmediate`) returns to the event loop and lets another request's handler run. An `await` on an already-settled promise resumes from the microtask queue before the event loop takes any new I/O or timer callback, so no newly arrived request runs in between. The lab behind the doc only used `await sleep(1)` (a timer). The statement also contradicts the existing doc `javascript/best-practices/nodejs-event-loop-and-threads.md:238` ("`process.nextTick`, `queueMicrotask` and `await` on resolved values do not let timers or I/O run; `setImmediate` or real I/O does"), which `concurrency-model.md` lists under Related.
**Evidence:** probe `probe-await-kinds.ts` (read `count`, await X, write `count + 1`; 100 concurrent `POST`s on NestJS 12.6.3 Express, 3 runs each):
```
read, await Promise.resolve(), write; 100 concurrent POSTs, 3 runs: 100, 100, 100
read, await async fn with no I/O, write; 100 concurrent POSTs, 3 runs: 100, 100, 100
read, await setImmediate, write; 100 concurrent POSTs, 3 runs: 1, 1, 1
read, await setTimeout 0, write; 100 concurrent POSTs, 3 runs: 1, 1, 1
read, await setTimeout 1, write; 100 concurrent POSTs, 3 runs: 1, 1, 1
```
**Suggested fix:** Line 17, replace the first sentence with: "A NestJS process runs all request handlers on one JavaScript thread, so two requests never execute JavaScript at the same instant, but they interleave at every `await` that waits for I/O or a timer ✅[^node-loop][^lab]." Line 53, replace step 3 with: "3. **Interleaving happens at `await`s that wait.** An async handler runs until its first `await`; if the awaited promise is still pending (a query, a network call, a timer), the event loop runs other ready callbacks, including other requests' handlers, before resuming it ✅[^lab]. An `await` on an already-settled promise does not return to the event loop: read, `await Promise.resolve()`, write kept 100 of 100 increments, while awaiting `setImmediate` or a 0 ms timer kept 1 of 100 ✅[^lab]. Code with no `await` between a read and a write cannot be interleaved: the synchronous `count += 1` gave 100 of 100 ✅[^lab]." Keep the takeaway "Treat every `await` between a read and a write of shared state as a race" (it is the safe rule, because whether a promise is already settled is rarely visible at the call site).

### CG-1 · `choosing-a-concurrency-guard.md:41` · error · confidence high
**Claim:** `@nestjs/idempotency` row, "What the losing caller gets": "The stored result of the first run ✅[^docs-idem]".
**What is true:** A retry gets the stored result only after the first run has finished. In the concurrent case this catalog is about, a duplicate that arrives while the first run is still in flight is rejected with `409` `IDEMPOTENCY_KEY_IN_USE` and a `Retry-After` header; a reused key with a different body or URL gets `422` `IDEMPOTENCY_KEY_REUSED`.
**Evidence:** https://docs.nestjs.com/reliability/idempotency: a duplicate that arrives while the first request is still running gets 409 `IDEMPOTENCY_KEY_IN_USE` with `Retry-After`, and the handler does not run twice; a key reused for a different request gets 422 `IDEMPOTENCY_KEY_REUSED`. Installed source at the pinned version, `@nestjs/idempotency@0.0.4` `dist/interceptors/idempotency.interceptor.js:256-268`: `code: 'IDEMPOTENCY_KEY_REUSED', status: 422` and, for `acquired.state === 'in-flight'`, `code: 'IDEMPOTENCY_KEY_IN_USE', status: 409, message: 'A request with this idempotency key is still being processed.'`.
**Suggested fix:** Replace the cell with: "The stored result of the first run once it has finished; a duplicate that arrives while the first run is still in flight gets `409` (`IDEMPOTENCY_KEY_IN_USE`) with `Retry-After`, and the same key with a different body or URL gets `422` (`IDEMPOTENCY_KEY_REUSED`) ✅[^docs-idem]".

### CG-2 · `choosing-a-concurrency-guard.md:40` · gap · confidence high
**Claim:** `@nestjs/locks` row: "Across replicas: Yes, through a shared PostgreSQL or Redis store ✅[^docs-locks]"; "What the losing caller gets: Skips the tick, or waits".
**What is true:** The package ships no PostgreSQL or Redis store. Out of the box it uses an in-memory store that excludes callers in one process only (startup fails under `NODE_ENV=production` unless `allowInMemoryStorage` is set, but not in other environments). Cross-replica exclusion holds only after you implement `LockStore` on a shared database and register it. For the lock service, the loser does not wait by default: `withLock()` rejects with `LockNotAcquiredError` and `acquire()` resolves `null`; it waits (retrying with backoff) only when a `wait` option is given. The decorators skip the tick.
**Evidence:** https://docs.nestjs.com/reliability/locks: the locks need a store every instance shares "and the package doesn't ship one"; the default in-memory store "excludes callers in one process only"; `wait` "defaults to `0` (try once)". Installed `@nestjs/locks@0.0.6`: `dist/stores/` contains only `in-memory-lock.store.js`; `dist/storage/locks.storage.js:19` "InMemoryLockStore (the default: locks exclude callers in this process only, and are lost on restart)"; `dist/locks.service.js:40` "throws LockNotAcquiredError if taken", `:105` "Rejects with `LockNotAcquiredError` if another holder kept the lock for `wait` (default: don't wait)".
**Suggested fix:** "Across replicas" cell: "Only after you register a `LockStore` that every instance shares (the docs show PostgreSQL and Redis implementations you write yourself); the default in-memory store excludes callers in one process only ✅[^docs-locks]". "Losing caller" cell: "The decorators skip the tick; `withLock()` rejects with `LockNotAcquiredError` and `acquire()` resolves `null`, unless a `wait` is set, which retries with backoff; a lost lease aborts an `AbortSignal`; fencing tokens let writers refuse stale holders ✅[^docs-locks]".

### RC-1 · `request-context-and-async-local-storage.md:33-34`, `:73`, `:88` · gap · confidence high
**Claim:** The artifact binds the ALS middleware with `.forRoutes('*path')`; takeaway: "Start the context in module-bound middleware matching every route".
**What is true:** On the Express adapter `forRoutes('*path')` does not match the root path `/`, so a handler at `/` has no store. On Fastify it matches. `forRoutes('{*path}')` (braces make the wildcard optional) matched `/` on both adapters. The NestJS ALS recipe uses `'*path'` too, so a reader copying either gets the gap.
**Evidence:** probe `probe-middleware-root.ts` (controller with `GET /` and `GET /a/b`, functional ALS middleware):
```
express forRoutes('*path'): GET / -> {"id":null}; GET /a/b -> {"id":"n"}
express forRoutes('{*path}'): GET / -> {"id":"r"}; GET /a/b -> {"id":"n"}
fastify forRoutes('*path'): GET / -> {"id":"r"}; GET /a/b -> {"id":"n"}
fastify forRoutes('{*path}'): GET / -> {"id":"r"}; GET /a/b -> {"id":"n"}
```
and `probe-request-context.ts`: `express GET / (req-3, root path, middleware forRoutes('*path')) 200: guard=undefined interceptor-before=undefined root-handler=undefined interceptor-tap=undefined`. https://docs.nestjs.com/middleware: with `abcd/*splat`, "`abcd/` with no additional characters does not match"; "To match it as well, wrap the wildcard in braces to make it optional", example `'abcd/{*splat}'`.
**Suggested fix:** Artifact line 34: `.forRoutes('{*path}');`. Add an Edge cases row: "| Middleware bound with `forRoutes('*path')`, as in the NestJS recipe | On Express, `GET /` has no store; on Fastify it has one ✅[^lab] | A wildcard without braces needs at least one character after the slash; `'{*path}'` makes it optional and covered `/` on both adapters ✅[^lab][^docs-middleware] |", with the reference "- [Middleware](https://docs.nestjs.com/middleware) — NestJS, living. Rank 1. Backs: named wildcards, braces make a wildcard optional. [^docs-middleware]". Takeaway line 88: "Start the context in module-bound middleware bound with `forRoutes('{*path}')`, which also matches `/`, and start one explicitly in cron jobs and queue consumers."

### CM-2 · `concurrency-model.md:98` · gap · confidence high
**Claim:** "Move CPU work to worker threads or a queue | Keeps the event loop responsive ✅[^node-loop]".
**What is true:** The cited page does not mention `worker_threads` or job/message queues. It recommends moving work off the event loop onto a Worker Pool (a C++ add-on on the libuv pool, or your own pool built with Child Process or Cluster) and partitioning work. Worker threads are backed by the Node.js `worker_threads` docs.
**Evidence:** https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop: "For a complicated task, move the work off of the Event Loop onto a Worker Pool"; own pool "using Child Process or Cluster"; the strings "worker_threads"/"worker threads" do not occur on the page. https://nodejs.org/docs/latest-v24.x/api/worker_threads.html: "Workers (threads) are useful for performing CPU-intensive JavaScript operations."
**Suggested fix:** "| Move CPU work off the event loop, to `worker_threads` ✅[^node-workers] or a pool of child processes ✅[^node-loop] | Keeps the event loop responsive ✅[^node-loop] | Message passing and pool sizing ✅[^node-loop] |", and add "- [Worker threads (Node.js v24)](https://nodejs.org/docs/latest-v24.x/api/worker_threads.html) — Node.js project, living. Rank 1. Backs: workers for CPU-intensive JavaScript. [^node-workers]".

### RC-2 · `request-context-and-async-local-storage.md:48` and `:63` · gap · confidence high
**Claim:** "The store follows awaits, timers and synchronous emitters. Promises, `setTimeout` callbacks and `EventEmitter` listeners called synchronously by `emit()` ran with the request's store".
**What is true:** A listener runs in the async context of the code that calls `emit()`, not of the code that called `on()`. The lab result holds because `emit()` ran inside the request. A listener registered during a request but fired by an `emit()` outside it (a socket `close`, a shared emitter driven by a timer) sees no store unless it is wrapped with `AsyncResource.bind()`. The doc states no such condition and has no edge-case row for it.
**Evidence:** `emitter-context.cjs` (plain Node.js 24.22.1):
```
listener registered in run(), emitted inside run(): req-1
listener registered in run(), emitted outside run(): undefined
same, wrapped in AsyncResource.bind: req-1
```
https://nodejs.org/docs/latest-v24.x/api/async_context.html: "Event listeners triggered by an EventEmitter may be run in a different execution context than the one that was active when eventEmitter.on() was called", with an `AsyncResource.bind` example. https://nodejs.org/docs/latest-v24.x/api/events.html: listeners on ordinary emitters "run in the same async context as the emit()".
**Suggested fix:** Line 48: "3. **The store follows awaits, timers and synchronous emitters.** Promises, `setTimeout` callbacks and `EventEmitter` listeners ran with the request's store when `emit()` was called inside the request ✅[^lab]; `EventEmitter` calls listeners synchronously, in registration order, in the async context of the `emit()` call, not of the `on()` call ✅[^node-events][^node-als]." Add an Edge cases row: "| A listener registered during a request but fired by an `emit()` outside it (a socket `close`, a shared emitter driven by a timer) | `getStore()` is `undefined` ✅[^lab] | Listeners run in the context of the `emit()` call; wrap the listener in `AsyncResource.bind()` to keep the request's store ✅[^node-als] |".

### CG-3 · `choosing-a-concurrency-guard.md:42` · gap · confidence medium
**Claim:** `@nestjs/outbox` row: "Events relayed with retries after commit ✅[^docs-outbox]".
**What is true:** The relay delivers at least once: a relay that dies mid-publish lets another instance publish the same message after its lease expires, so consumers must drop duplicates. A catalog of guards should state the duplicate case, since readers pick the outbox to avoid inconsistent side effects.
**Evidence:** https://docs.nestjs.com/reliability/outbox: "The overall guarantee is **at least once**, with consumer inboxes absorbing the duplicates"; every instance runs its relay against the same tables, and an instance that dies mid-publish can lead to a second publish after the lease expires.
**Suggested fix:** "| Events relayed after commit with retries, at least once; consumers must drop duplicates ✅[^docs-outbox] |".

### CM-3 · `concurrency-model.md:17`, `:77`, `:88`, `:90` · nit · confidence high
**Claim:** "two processes guarded by their own mutex still lost 99 of 200 database increments"; table "Observed 101".
**What is true:** The count is a race outcome that varies from run to run; the doc quotes one run as if it were fixed. Re-runs on this machine: 112, 123, 104, 111, 112, 101 (so 77 to 99 lost). The conclusion (about half lost, never 200) holds.
**Evidence:** `probe-two-processes.ts` (two forked Nest application contexts, each with its own `async-mutex`, 100 concurrent read-then-write increments on one PostgreSQL 17.12 row via pg 8.23.1), two sessions of 3 runs: `observed 112`, `123`, `104`; `observed 111`, `112`, `101`. Atomic `UPDATE`: 200 in all 6 runs; `SELECT … FOR UPDATE`: 200 in all 6 runs.
**Suggested fix:** Line 17: "two processes guarded by their own mutex still lost about half of 200 database increments (101 of 200 survived in the lab run; the count varies from run to run) ✅[^lab]." Line 77 Observed cell: "101 (one run; 101–123 in six re-runs)".

### CG-4 · `choosing-a-concurrency-guard.md:29` · nit · confidence high
**Claim:** "2 processes: 101 of 200".
**What is true / Evidence:** as CM-3 (re-runs 101–123).
**Suggested fix:** "1 process: 100 of 100 increments; 2 processes: about half lost (101 of 200 in the lab run; varies by run) ✅[^lab]".

### CG-5 · `choosing-a-concurrency-guard.md:22` · nit · confidence medium
**Claim:** "Lab rows ran on 2026-12-01 with 2 to 20 concurrent callers".
**What is true:** The mutex row (line 29) came from 100 concurrent requests in one process, and the two-process rows from two processes of 100 calls each (`concurrency-model.md:72`, `:77`).
**Suggested fix:** "Lab rows ran on 2026-12-01 with 2 to 100 concurrent callers in one process, or two processes of 100 calls each ✅[^lab]."

### CG-6 · `choosing-a-concurrency-guard.md:43` · nit · confidence high
**Claim:** Row name "`@Cron({ waitForCompletion: true })`".
**What is true:** `@Cron()` takes the cron expression first and options second; the shown call shape does not type-check. The probe used `@Cron('* * * * * *', { name: 'slowwait', waitForCompletion: true })`.
**Suggested fix:** "`@Cron(expression, { waitForCompletion: true })`".

### CG-7 · `choosing-a-concurrency-guard.md:63` · nit · confidence high
**Claim:** "at REPEATABLE READ the snapshot is taken earlier and the check can miss the other writer's row" (no marker, in a `verified` doc).
**What is true:** Correct, and now measured: the same lock-then-check design run at REPEATABLE READ stored K2 twice in 20 of 20 rounds.
**Evidence:** `probe-db-guards.ts`: `advisory design lockthencheck: rounds with K2 twice 0 of 20; round 1: S1 inserted; S2 rejected K2` and `advisory design lockthencheck_RR: rounds with K2 twice 20 of 20; round 1: S1 inserted; S2 inserted`. https://www.postgresql.org/docs/17/transaction-iso.html: a repeatable read query "sees a snapshot as of the start of the first non-transaction-control statement in the _transaction_".
**Suggested fix:** "at REPEATABLE READ the snapshot is taken at the transaction's first statement, before the lock wait ✅[^pg-iso], so the check misses the other writer's row: the same design stored a key twice in 20 of 20 rounds at REPEATABLE READ."

### CG-8 · `choosing-a-concurrency-guard.md:60-61`, `:90-94` · nit · confidence medium
**Claim:** "Sorting by the lock identifier (`ORDER BY` over the hashed keys, not over the key text) gives every writer the same order"; Related does not list `postgresql/advisory-locks.md`.
**What is true:** The knowledge base already has the canonical doc on this subject, `postgresql/advisory-locks.md`, which shows the safe forms (sequential client calls in the order of `SELECT DISTINCT hashtext(k) AS h … ORDER BY h`, or an outer hash-order `SELECT`) and warns that an inner sort alone does not fix the order in which lock calls are evaluated (its line 254). A bare "`ORDER BY` over the hashed keys" can be read as the inner-sort form. KB-8 prefers a link to repeating the content.
**Suggested fix:** Replace the parenthesis with "(lock in the order returned by `SELECT DISTINCT hashtext(k) AS h FROM unnest($1::text[]) k ORDER BY h`, one call per row, or use the outer hash-order `SELECT` in `postgresql/advisory-locks.md`; an inner sort alone does not fix the evaluation order)", and add to Related: "- `postgresql/advisory-locks.md` — the canonical advisory-lock doc: ordered locking in one or several statements, collisions, autocommit and SERIALIZABLE behaviour."

### CG-9 · `choosing-a-concurrency-guard.md:51` · nit · confidence medium
**Claim:** "The database enforces it for every writer ✅[^pg-codes]".
**What is true:** The error-codes appendix only backs the code `23505 unique_violation`; the "every writer" behaviour is backed by the lab row (1 of 20 inserts succeeded, 19 failed with `23505`).
**Suggested fix:** "The database enforces it for every writer; the losers get `23505` ✅[^lab][^pg-codes]".

### CG-10 · `choosing-a-concurrency-guard.md:54` · nit · confidence medium
**Claim:** "Unique claim is deterministic ✅[^lab]".
**What is true:** The outcome "exactly one run per tick" is guaranteed, but which replica wins is not deterministic or balanced: the replicas doc reports r3 never won in 8 s, and the re-run here gave r1 5 ticks, r3 3, r2 none.
**Evidence:** `probe-cron-replicas.ts`: `claimed, 3 replicas, ~8 s: total runs 8 by replica [{"replica":"r1","n":5},{"replica":"r3","n":3}]`.
**Suggested fix:** "Exactly one replica runs each tick, though which one wins is not balanced ✅[^lab]; leases handle long jobs ✅[^docs-locks]".

### RC-3 · `request-context-and-async-local-storage.md:33` · nit · confidence high
**Claim:** Artifact `consumer.apply((req, _res, next) => als.run(…))`.
**What is true:** Under the lab's own `tsconfig.json` (`"strict": true`, `nestjs/lab-setup.md` step 2) the untyped arrow does not compile, because `apply()` takes `Function`, which gives no contextual parameter types.
**Evidence:** the artifact pasted verbatim into a module `configure()` and compiled with `npx tsc -p tsconfig.json --noEmit`: `error TS7006: Parameter 'req' implicitly has an 'any' type.` (also `_res`, `next`).
**Suggested fix:** "consumer.apply((req: IncomingMessage, _res: ServerResponse, next: () => void) => als.run({ requestId: String(req.headers['x-request-id']) }, () => next()))" with `import type { IncomingMessage, ServerResponse } from 'node:http';` (functional middleware receives the raw Node.js request on both adapters).

### IX-1 · `index.md:10`, `:24` · nit · confidence medium
**Claim:** Reference "[PostgreSQL Documentation: Concurrency Control]"; the opening paragraph states only what the subtopic covers.
**What is true:** The page title is "Chapter 13. Concurrency Control". `topic-index.schema.md` asks for one paragraph saying what the topic covers "and what it does NOT cover".
**Evidence:** https://www.postgresql.org/docs/17/mvcc.html, title "PostgreSQL: Documentation: 17: Chapter 13. Concurrency Control".
**Suggested fix:** Reference: "- [Chapter 13. Concurrency Control (PostgreSQL 17)](https://www.postgresql.org/docs/17/mvcc.html) — PostgreSQL Global Development Group, living. Backs: subtopic scope." Append to the paragraph: "Not covered: concurrency concepts shared by every language (`concurrency/`) and PostgreSQL lock internals (`postgresql/advisory-locks.md`)."

## Cross-items

### For nest-sync · `knowledge/nestjs/concurrency/replicas-and-scheduled-jobs.md:17`, `:48` · gap · confidence high
**Claim:** "or use `@OnOneInstance()` from `@nestjs/locks`" (line 17); "take a lease in a store every instance shares (PostgreSQL or Redis)" (line 48).
**What is true:** `@nestjs/locks` ships no shared store. Without a `LockStore` you implement and register, `@OnOneInstance()` uses the default in-memory store, which excludes callers in one process only, so every replica still runs the job (startup fails only under `NODE_ENV=production` without `allowInMemoryStorage`).
**Evidence:** https://docs.nestjs.com/reliability/locks: the locks need a store every instance shares "and the package doesn't ship one"; the in-memory store "excludes callers in one process only". Installed `@nestjs/locks@0.0.6`: `dist/stores/` holds only `in-memory-lock.store.js`; `dist/storage/locks.storage.js:19` "InMemoryLockStore (the default: locks exclude callers in this process only, and are lost on restart)".
**Suggested fix:** Line 48: "`@OnOneInstance({ key })` next to `@Cron()`, `@Interval()` or `@Timeout()` makes the first instance to fire take a lease in a store every instance shares, which you implement (`LockStore`, on PostgreSQL or Redis) and register, because the package ships only an in-memory store that excludes callers in one process ✅[^docs-locks]; …" (rest unchanged). Line 17: "…or use `@OnOneInstance()` from `@nestjs/locks` with a shared lock store you register ✅[^docs-schedule][^docs-locks]."

### For nest-sync · `knowledge/nestjs/concurrency/synchronization-deep-dive.md:156` · nit · confidence high
**Claim:** "Only in one process: 101 of 200 across two ✅[^lab]".
**What is true:** The count varies per run; six re-runs gave 112, 123, 104, 111, 112, 101 (two forked Nest application contexts, own `async-mutex` each, 100 read-then-write increments each, PostgreSQL 17.12).
**Suggested fix:** "Only in one process: about half of 200 increments survived across two (101 in the lab run; it varies by run) ✅[^lab]".

### For nest-overview · `knowledge/nestjs/best-practices.md:61` and `knowledge/nestjs/lab-setup.md:90-102`, `:125` · gap (lab-setup) and nit (best-practices) · confidence high
**Claim:** best-practices NB-19 "Two processes with their own mutex: 101 of 200 ✅[^lab]"; lab-setup lists probes `probe-singleton-races` … `probe-validation` "all run on 2026-12-01" and its reference says "probes and outputs described in this doc".
**What is true:** (1) The 101 is one run of a race; re-runs gave 101–123. (2) No probe script and no saved output is committed anywhere in the PR (`research/` has no nestjs folder; a grep for `probe-singleton-races` finds only the docs), so every `✅[^lab]` in the `nestjs/` docs points at runs nobody can re-run as written. Reviewers had to rebuild the probes from prose; other labs in this repo commit their scripts (for example `research/postgresql/concurrency-lab/`).
**Suggested fix:** best-practices line 61: "Two processes with their own mutex: about half lost (101 of 200 in the lab run; varies by run) ✅[^lab]". lab-setup: commit the probe sources and their outputs under `research/nestjs/lab/` and change the reference to "- `research/nestjs/lab/` — the NestJS lab of 2026-12-01: probe sources and saved outputs; Node.js 24.22.1, TypeScript 6.0.3 emitting CommonJS, NestJS 12.6.3, macOS 26.1 arm64, PostgreSQL 17.12 and Redis 7.4.12 in Docker 29.8.2. [^lab]".

## Checked and correct

### concurrency-model.md (25 ✅ markers; count matches line 107)
- Labs re-run (all on the images above):
  - `node dist/probe-singleton-races.js`: sync 100/100/100 (doc 100, match); read-await-write 1/1/1 (doc 1, match); `runExclusive` 100/100/100 (doc 100, match); field 196, 199, 198, then 199, 193 wrong of 200 (doc 195 and 198, match in kind); local 0 wrong (match); `Scope.REQUEST` 0 wrong, "controllers constructed 200, services constructed 200" (match).
  - `node dist/probe-blocking.js` (server forked): `/fast` alone median 6.0 ms; `/fast` 30 ms after `/cpu`: 271.0, 272.4, 276.1, 266.3, 281.0, median 272.4 ms (doc 1.5 ms and 274.1 ms, 271–277). Not compared: shared machine, x86-64; direction matches (about 270 ms of the 300 ms loop).
  - `node dist/probe-two-processes.js`: atomic `UPDATE n = n + 1` 200 ×6 and `SELECT … FOR UPDATE` then `UPDATE` 200 ×6 (match); mutex variant see CM-3.
- Sources confirmed: https://docs.nestjs.com/fundamentals/injection-scopes ("almost everything is shared across incoming requests", connection pool and singleton services, no thread-per-request model, "fully safe", request scope bubbles up); https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop (title matches; JavaScript runs in the Event Loop, Worker Pool for expensive tasks such as file I/O, a blocked thread "cannot handle requests from any other clients").
- Related paths exist: `concurrency/shared-state-and-data-races.md`, `javascript/best-practices/nodejs-event-loop-and-threads.md`.

### choosing-a-concurrency-guard.md (50 ✅ markers; count matches line 73)
- Lab re-run `node dist/probe-db-guards.js` (TypeORM 1.1.3, pg 8.23.1, PostgreSQL 17.12, READ COMMITTED), all match the doc:
  - `atomic increment 20x10: 200`; `conditional update … sum 1`; `unique: fulfilled 1 rejected 19 class QueryFailedError … driverError.code 23505`; `pessimistic_write 20x10: 200`.
  - Version in `WHERE`: `writer1 affected 1 writer2 affected 0`.
  - `@VersionColumn` + `save()`: `after writer1 save: {"id":2,"name":"writer1","version":2}`, `writer2 save: no error`, `after writer2 save: {"id":2,"name":"writer2","version":1}` (version set back to 1, as the doc says).
  - `optimistic findOne error: OptimisticLockVersionMismatchError: The optimistic lock on entity Profile failed, version 1 was expected, but is actually 2.` (exact text match).
  - `hashtext K2: { h: 270244769, t: 'integer' }` (match).
  - Advisory designs, 20 rounds each: no lock 20 of 20; lock in autocommit 20 of 20; lock-then-check 0 of 20, round 1 "S1 inserted; S2 rejected K2" (match).
  - `lock_timeout: after 202 ms QueryFailedError code 55P03 message "canceling statement due to lock timeout"` (code and message match; timing not compared).
  - `pg_try_advisory_xact_lock while held: false after 2 ms`; `ON CONFLICT DO NOTHING affected: first 1 second 0` (match).
- Lab re-run `node dist/probe-cron-replicas.js` (@nestjs/schedule 12.0.4): no option, ~6 s: 6 runs, max concurrent 3; `waitForCompletion`, ~6 s: 2 runs, max concurrent 1; 3 replicas claiming ticks with `ON CONFLICT DO NOTHING`, ~8 s: 8 runs (all match lines 33 and 43).
- Sources confirmed: PostgreSQL 17 transaction-iso (READ COMMITTED per-statement snapshot; a waiting updater re-evaluates `WHERE` on the updated row version), explicit-locking (FOR UPDATE blocks until the transaction ends; deadlocks detected, one transaction aborted; transaction-level advisory locks released at transaction end), functions-admin (`pg_advisory_xact_lock(int, int)`; `pg_try_advisory_xact_lock` returns `false` without waiting), sql-insert (`ON CONFLICT DO NOTHING` avoids the insert; command tag count), errcodes (`23505 unique_violation`, `55P03 lock_not_available`); TypeORM Entities (`@VersionColumn` is set on each `save`, no check described) and Find Options (`lock` only in `findOne`/`findOneBy`, `{ mode: "optimistic", version }`); docs.nestjs.com locks (`@OnOneInstance`, `@WithoutOverlapping` skip, leases renewed every `ttl / 3`, `AbortSignal`, fencing tokens, `waitForCompletion` "on one instance"), idempotency (one run per key, replay of stored result), outbox (same transaction, relay with retries, no transaction spans both systems), task scheduling (`waitForCompletion` skips ticks; "The scheduler runs every job in every process").
- Pinned package versions exist on npm: @nestjs/locks 0.0.6, @nestjs/idempotency 0.0.4, @nestjs/outbox 0.1.4 (and every other pin in `applies-to`).
- Fifteen catalog rows (matches `index.md:19`). Related paths exist (`web-apis/http-error-mapping.md`).

### request-context-and-async-local-storage.md (25 ✅ markers; count matches line 92)
- Lab re-run `node dist/probe-request-context.js`, Express and Fastify, `x-request-id: req-1`: guard, interceptor before, pipe, handler, service after `await`, `setTimeout` (5 ms), listener of `emitter.emit()`, interceptor `tap()` all `req-1` on both adapters; exception filter on `req-2`: `req-2` on both (all 18 cells match the table at lines 55-65).
- Cost re-run `node dist/probe-scope-cost.js` (server forked, 4,000 requests at concurrency 20, 7 interleaved rounds, `process.cpuUsage()` deltas): singleton 305.3 µs, request-scoped 560.2 µs, ALS 264.2 µs (ratios 1.84 and 0.87; doc 25.4/57.6/30.2 µs, 2.27 and 1.19). Not compared: shared machine, x86-64, Docker on Windows; direction matches for request scope (more CPU than singletons and than ALS). The doc's ratios match its own figures: 30.2 ÷ 25.4 = 1.19, 57.6 ÷ 25.4 = 2.27.
- Sources confirmed: https://docs.nestjs.com/recipes/async-local-storage (thread-local comparison; no built-in abstraction; middleware "is the first thing a request hits"; `nestjs-cls` `ClsModule` for transports beyond HTTP, `ClsService` `get`/`set`/`getId()`, typed store, `run`/`runWith` in tests, "third-party package"; `@nestjs/observe` keeps a store "for every request, job, and message it instruments", `setAttribute`/`getAttribute` throw outside a traced context; obscured code flow and "God objects" warnings). Node.js v24 async_context (`run()` synchronous, store visible to async operations created inside, `getStore()` `undefined` outside). Node.js v24 events (listeners called synchronously in registration order). https://papooch.github.io/nestjs-cls/ (proxy providers replace request-scoped providers where request scope is unsupported: passport strategies, cron controllers, websocket gateways, queue consumers; Transactional plugin). Installed nestjs-cls 7.1.0 typings declare `getId(): string` and `runWith(store, callback)`.
- docs repo commit `ec4a9e1` exists in nestjs/docs.nestjs.com (full SHA ec4a9e1cd35e2f5fb46cd86f4851eaffd1f66fdb).

### index.md
- Validator (`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`, read only): `PASS (5 warning(s))`, none on the four files. Every Docs row's Type and Status match the docs' front-matter; six rows for six v1 docs; summaries match the docs.

## Not checked
- The original lab: no probe script or saved output of the 2026-12-01 NestJS lab is in the repo, so every re-run above is a reconstruction from the docs' descriptions (same package versions and tsconfig). A difference in the original setup cannot be excluded; numbers were compared only where the description fixes the setup.
- Timing values (blocking probe, `lock_timeout` elapsed time, CPU per request): not compared: shared machine, x86-64.
- The exact generated constraint name `UQ_5d217889d70428a09e2af5a332e` (`choosing-a-concurrency-guard.md:64`): it is derived from the table and column names, which the doc does not give; the re-run produced a different `UQ_` name for its own table, consistent with "generated".
- `@nestjs/locks`, `@nestjs/idempotency`, `@nestjs/outbox` behaviour was not run; checked against their docs and the installed source at the pinned versions only.
- `@nestjs/observe` was not installed or run (docs only). `nestjs-cls` proxy providers and its HTTP/other-transport setup were not run.
- CPU cost on Fastify and the `nestjs-cls` variant: not measured (the docs report Express only).

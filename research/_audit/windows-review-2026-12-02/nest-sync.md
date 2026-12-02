# Review: nest-sync (PR #44, NestJS 12 synchronization docs), Windows pass 2026-12-02

Worktree read: `D:\Company\ak-wt\pr44-nestjs` (branch kb/nestjs, read only). Abbreviations:
- DD = `knowledge/nestjs/concurrency/synchronization-deep-dive.md`
- TX = `knowledge/nestjs/concurrency/transactions-and-unit-of-work.md`
- RJ = `knowledge/nestjs/concurrency/replicas-and-scheduled-jobs.md`

Labs: the NestJS probes the docs cite (`probe-db-guards`, `probe-tx-patterns`, `probe-uow-request-scoped`, `probe-cls-transactional`, `probe-version-column`, `probe-cron-replicas`, `probe-singleton-races`, `probe-two-processes`) are not saved anywhere in the repository (see F6). They were rebuilt from the docs' descriptions in `D:\Company\labs-windows\review\work-nest-sync\src\` and run in Linux containers. Outputs are saved next to them as `out-*.txt`.
- Images: `node:24.22.1-alpine` sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53 (pulled 2026-12-02; the brief listed it as present, but it was not), `postgres:17.12` sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9 (`PostgreSQL 17.12 (Debian 17.12-1.pgdg13+1) on x86_64-pc-linux-gnu`).
- Packages: npm, exact versions from `lab-setup.md`: @nestjs/core, common and platform-express 12.6.3; @nestjs/typeorm 12.0.3; typeorm 1.1.3; pg 8.23.1; @nestjs/schedule 12.0.4 (which pins cron 4.4.0); nestjs-cls 7.1.0; @nestjs-cls/transactional 4.0.4; @nestjs-cls/transactional-adapter-typeorm 2.0.4; async-mutex 0.5.0; typescript 6.0.3; @types/node 24.19.4; @types/pg 8.23.1. Each probe prints the versions it loaded.
- Containers `kbrevw-nest-sync-*` on a private network with no host port. All were removed at the end.
- Timing values: "not compared: shared machine, x86-64". Only their direction and shape were checked.
- The structural validator, run read-only in the container: `PASS (5 warning(s))`. None of the warnings is in these three files.

## Findings (most severe first)

### F1 · RJ:70 · error · confidence high
**Claim:** "A job that throws or rejects | The error goes to the job's error handler, or `console.error('[Cron] error in callback', …)`; the job stays scheduled ✅[^src-cron] | The `cron` package catches callback errors ✅[^src-cron]".
**What is true:** for `@Cron()`, `@Interval()` and `@Timeout()` methods, @nestjs/schedule 12.0.4 wraps the method in its own try/catch and logs the error with Nest's `Logger('Scheduler')`. The error never reaches the cron package. `CronOptions` has no `errorHandler`, so a decorated job cannot have the cron error handler at all. The cron package's handler and its `console.error('[Cron] error in callback', …)` apply only to a `CronJob` you build yourself and register with `SchedulerRegistry.addCronJob()`. "The job stays scheduled" is correct.
**Evidence:**
- https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts (read with `gh api … ?ref=12.0.4`): line 12 `private readonly logger = new Logger('Scheduler');`; line 71 `const cronFn = this.wrapFunctionInTryCatchBlocks(methodRef, instance);` (the same at lines 82 and 100 for timeouts and intervals); lines 153–158 `wrapFunctionInTryCatchBlocks` → `catch (error) { this.logger.error(error); }`.
- `node_modules/@nestjs/schedule/dist/decorators/cron.decorator.d.ts` (12.0.4): `CronOptions` lists name, timeZone, utcOffset, unrefTimeout, waitForCompletion, disabled, threshold and initialDelay. It has no errorHandler.
- Re-run (`probe-cron-replicas`, variant `throws`, `out-cron.txt`): `ERROR [Scheduler] Error: job failed on run 1 … at async CronJob.<anonymous> (file:///lab/node_modules/@nestjs/schedule/dist/schedule.explorer.js:121:17)`. Three runs in 2.5 s, so the job stays scheduled. No `[Cron] error in callback` line was printed.

**Suggested fix:** What happens: "For a `@Cron()`, `@Interval()` or `@Timeout()` method, `@nestjs/schedule` catches the error and logs it with Nest's logger under the `Scheduler` context (`ERROR [Scheduler] Error: …`), and the job stays scheduled ✅[^src-explorer]; a `CronJob` you create yourself and add with `SchedulerRegistry.addCronJob()` uses the cron package's `errorHandler`, or `console.error('[Cron] error in callback', …)` ✅[^src-cron]". Why: "The scheduler wraps every decorated method in a try/catch before handing it to the `cron` package ✅[^src-explorer]". Add a reference: `- [schedule.explorer.ts (12.0.4)](https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts) — NestJS, 2026. Rank 1. Backs: decorated jobs wrapped in try/catch and logged with Logger('Scheduler'); jobs in non-static providers not registered. [^src-explorer]`

### F2 · TX:93 · error · confidence high
**Claim:** "Field-based unit of work used from a cron job or queue consumer | Not available without a request ✅[^docs-moduleref] | Request-scoped providers need a request or a context id ✅[^docs-moduleref]".
**What is true:**
- The cited page says that a scoped provider *is* available outside a request: `moduleRef.resolve()` with a context id from `ContextIdFactory.create()` returns an instance from its own DI sub-tree, with `REQUEST` undefined. The doc's own Why column says the same, so the two columns contradict each other.
- What a reader actually meets is different: a `@Cron()` method on a provider that injects the request-scoped unit of work (directly or through a repository) is never registered. @nestjs/schedule only logs a WARN line, and the job never runs.
- `nestjs/fundamentals/injection-scopes.md:71` (same PR) already says "`ModuleRef.resolve()` with a context id can".

**Evidence:**
- https://docs.nestjs.com/fundamentals/module-ref: "The `resolve()` method returns a unique instance of the provider from its own DI container sub-tree". The page adds that `ContextIdFactory.create()` "returns a new unique identifier", and that manually created sub-trees have an undefined `REQUEST` provider (`registerRequestByContextId()` supplies one).
- https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts line 128: `Cannot register cron job "${wrapper.name}@${key}" because it is defined in a non static provider.`
- Re-run `probe-cron-scoped` (`out-cron-scoped.txt`): `WARN [Scheduler] Cannot register cron job "JobWithInjectedUow@tick" because it is defined in a non static provider.` and then "runs of the job that injects the request-scoped unit of work = 0; runs of the job that resolves it with a context id = 3; UnitOfWork instances built = 3".

**Suggested fix:** What happens: "A `@Cron()` method on a provider that injects the request-scoped unit of work is never registered: `@nestjs/schedule` logs `Cannot register cron job \"…\" because it is defined in a non static provider.` and the job never runs ✅[^lab]. A singleton job can still get a fresh unit of work per run with `moduleRef.resolve(UnitOfWork, ContextIdFactory.create())` ✅[^docs-moduleref][^lab]". Why: "Injecting a request-scoped provider makes the job's provider request-scoped, and the scheduler registers jobs only on static providers; `resolve()` builds the scoped provider in a DI sub-tree of its own, with `REQUEST` undefined ✅[^docs-moduleref]". Adding the same edge case to RJ would also help, because RJ's Summary says every job runs in every process.

### F3 · RJ:17, RJ:48, RJ:77 (also RJ:83) · gap · confidence high
**Claim:** "or use `@OnOneInstance()` from `@nestjs/locks` ✅[^docs-schedule]". Also: "`@OnOneInstance({ key })` … makes the first instance to fire take a lease in a store every instance shares (PostgreSQL or Redis)". The Trade-offs row "Handover when the owner dies; fencing" gives no condition.
**What is true:**
- `@nestjs/locks` ships no shared store. With no store registered it uses `InMemoryLockStore`, which excludes callers in one process only, so every instance would take the lock and run the job.
- With `NODE_ENV=production` and no store, the application does not start unless `allowInMemoryStorage: true` is set.
- `@WithoutOverlapping()` also works across instances through the store. It is not the per-process alternative to `waitForCompletion` that RJ:83 implies.

**Evidence:** https://docs.nestjs.com/reliability/locks:
- "With nothing registered, the module uses `InMemoryLockStore`, which excludes callers in one process only."
- "With `NODE_ENV=production` and nothing registered, the application doesn't start".
- Kept in memory across several instances, "every instance of the app would take the same lock and run the same job".
- On `@WithoutOverlapping()`: a tick that finds the lock held "is skipped, on this instance or any other".

https://docs.nestjs.com/application/task-scheduling points to the locks page "to register the module and the store".

**Suggested fix:**
- RJ:17: "…or use `@OnOneInstance()` from `@nestjs/locks` with a lock store all replicas share (PostgreSQL or Redis); its default in-memory store coordinates one process only ✅[^docs-schedule][^docs-locks]."
- RJ:48, add: "The package ships no store: with none registered it uses `InMemoryLockStore`, which excludes callers in one process only, and with `NODE_ENV=production` the application does not start unless `allowInMemoryStorage: true` is set ✅[^docs-locks]. `@WithoutOverlapping()` uses the same store, so it skips a tick while a run is going on this instance or any other ✅[^docs-locks]."
- Trade-offs Costs: "A new package and a lock store you register and operate (the default in-memory store does not coordinate replicas)".

### F4 · DD:144 · gap · confidence high
**Claim:** invariant "Concurrent writers do not deadlock on advisory locks | Holds when: All writers lock keys in one sorted order".
**What is true:** sorting the *keys* is not enough. When two keys share a `hashtext` value, writers that sort by key text take the same two lock identifiers in opposite orders and deadlock. DD:88 and DD:160 say exactly this, so the invariant contradicts the doc's own later finding (checklist j).
**Evidence:** re-run of `probe-db-guards` (`out-db-guards.txt`). It found colliding pairs `doc-259810 & doc-73795 -> -1662012332` and `doc-365120 & doc-392150 -> -1627036650`. Writers `["doc-73795","doc-392150"]` and `["doc-259810","doc-365120"]` each lock in key-text order, and the result was `["40P01 deadlock detected","committed"]`. https://www.postgresql.org/docs/17/explicit-locking.html: "The best defense against deadlocks is generally to avoid them by being certain that all applications using a database acquire locks on multiple objects in a consistent order."
**Suggested fix:** Holds when: "All writers lock the deduplicated lock identifiers (the hashes, not the key texts) in one sorted order ✅[^pg-lock][^lab]". Breaks when: "Orders differ, including keys sorted by text when two keys share a hash; PostgreSQL then aborts one transaction with `40P01` ✅[^pg-lock][^lab]".

### F5 · RJ:47, RJ:76 · gap · confidence medium
**Claim:** "Replica clocks must agree to the second for a per-second key; for minute or hour schedules the margin is wider." Trade-offs: "clock skew matters for short periods". Neither claim is marked, and neither has a source.
**What is true:** with the artifact's scheme, skew does not make a tick run twice. Each replica labels a tick by its own clock, and the primary key lets each label be inserted once. What skew changes:
- which replica wins: the one whose clock is ahead takes almost every tick;
- when the work runs: up to the skew earlier than on the other replicas;
- the spacing: around a start or a clock step, two runs can come closer together than the period.

**Evidence:** `probe-cron-replicas` with `ONLY=skew` (`out-cron-skew.txt`): 2 replicas, the `claimed` job, and r2's `Date.now()` (used by luxon/cron and the label) shifted by the given amount. This is a simulation, not real clock skew.
- +600 ms: "distinct labels 9 of 9", runs per replica `{"r1":1,"r2":8}`, ticks `33@33.070:r1 34@33.450:r2 …`
- +1400 ms: "distinct labels 10 of 10", `{"r1":2,"r2":8}`, `42@42.088:r1 44@42.679:r2 43@43.003:r1 …`
- −600 ms: "distinct labels 9 of 9", `{"r2":1,"r1":8}`

**Suggested fix:**
- RJ:47: "Clock skew does not make a tick run twice, because each tick key can be inserted once; it decides which replica wins (the one whose clock is ahead takes almost every tick) and shifts when the work runs by up to the skew ✅[^lab]."
- RJ:76 Costs: "One table that grows by a row per tick; work goes to whichever replica fires first, which under clock skew is the replica whose clock is ahead".

### F6 · DD:163, TX:115, RJ:91 (every ✅[^lab]) · gap · confidence high
**Claim:** each doc's `[^lab]` entry says the probes ran on 2026-12-01 and points to `nestjs/lab-setup.md`.
**What is true:** no probe source and no saved output exists in the repository. The only description is a one-line table row per probe in `lab-setup.md`. The other lab-backed docs in this repo keep their scripts and outputs under `research/<topic>/…-lab/`, for example `research/postgresql/concurrency-lab/out`. So none of the 26 to 51 lab-backed claims per doc can be re-run as written. This review had to rebuild every probe from the prose.
**Evidence:**
- A Grep for `probe-db-guards|probe-cron-replicas|probe-uow-request-scoped` over the worktree (excluding node_modules) finds only the six `knowledge/nestjs/` docs.
- `git diff --stat origin/main...HEAD` lists 20 files, all under `knowledge/`.

**Suggested fix:** add the probes and their outputs to the PR, for example under `research/nestjs/concurrency-lab/` (source plus `out/*.txt`). Then change each `[^lab]` entry to: "`research/nestjs/concurrency-lab/` — the NestJS 12.6.3 lab (…) with the probe sources and their outputs of 2026-12-01; probes `…`." See the cross-item for `lab-setup.md`.

### F7 · RJ:71 · nit · confidence high
**Claim:** "Job that is supposed to run but silently stopped (crash, typo in the expression) | Nothing reports it unless something monitors that the job ran".
**What is true:** an invalid expression is not silent. The application fails to start with a `CronError`. Only a typo that still parses runs silently, and it runs at the wrong time.
**Evidence:** `probe-cron-typo` (`out-cron-typo.txt`):
- `"61 * * * * *": startup failed: CronError: Field value (61) is out of range`
- `"0 2 * * * x": startup failed: CronError: Unknown alias: x`
- `"0 0 22 * * *": application started`

**Suggested fix:** Case: "Job that silently stopped running or runs at the wrong time (crash, descheduled container, an expression typo that still parses, such as `0 0 22 * * *` for 02:00; an unparsable expression fails at startup with `CronError`) ✅[^lab]".

### F8 · RJ:79 · nit · confidence medium
**Claim:** "Queue job schedulers (for example BullMQ) | One job per tick across workers, with retries". The claim has no marker and no source.
**What is true:** a BullMQ job scheduler keeps one delayed job and creates the next one when that job starts, so busy workers make runs come less often than the interval. Retries come from the template's `attempts` and `backoff`.
**Evidence:** https://docs.bullmq.io/guide/job-schedulers ("Job Schedulers | BullMQ"): there is "always one job associated to the scheduler in the "Delayed" status". The page says the next job is created when the last one starts processing, and that a busy queue can make jobs arrive less often. The template example sets `attempts: 5`, and "All jobs produced by this scheduler will use the given settings".
**Suggested fix:** Gains: "One job per scheduler at a time across workers, retries from the job template ✅[^bullmq-schedulers]". Costs: "Redis and a queue to operate; runs come late when workers are busy ✅[^bullmq-schedulers]". Add the reference at Rank 1.

### F9 · RJ:46 · nit · confidence high
**Claim:** "So jobs start only after every `onModuleInit()` finished …, and stop before the HTTP server closes."
**What is true:** this is correct, but it leaves out one point. Jobs are stopped in `beforeApplicationShutdown()`, which runs after every `onModuleDestroy()`, so a tick can still fire while other providers' `onModuleDestroy()` hooks tear things down.
**Evidence:** `node_modules/@nestjs/core/nest-application-context.js` (12.6.3) `runShutdownSequence`: `await this.prepareClose(); await this.callDestroyHook(); await this.callBeforeShutdownHook(signal); await this.dispose(); await this.callShutdownHook(signal);`.
**Suggested fix:** "…and stop after every `onModuleDestroy()` hook and before the HTTP server closes, so a tick can still fire while `onModuleDestroy()` hooks run."

### F10 · DD:21 · nit · confidence medium
**Claim:** TL;DR "…lock the keys first inside one transaction, check through that transaction, write, commit, and publish side effects after the commit ✅[^lab]".
**What is true:** the lab tested lock, check, write and commit. Publishing after commit (the outbox) is backed only by the docs (DD:90–92 cite `[^docs-outbox]`), and no probe ran it.
**Suggested fix:** "…lock the keys first inside one transaction, check through that transaction, write and commit ✅[^lab], and publish side effects after the commit from an outbox ✅[^docs-outbox]."

### F11 · DD:180–183 (Related) · nit · confidence high
**Claim:** Related lists only `nestjs/`, `concurrency/` and `software-design/` docs.
**What is true:** `knowledge/postgresql/advisory-locks.md`, a verified doc already on main, covers the same lock-then-check pattern in more depth: the autocommit pitfall, the REPEATABLE READ and SERIALIZABLE cases, `25P02` after `55P03`, and the exact text-sort collision deadlock. `postgresql/transactions-and-isolation-deep-dive.md:110` covers the snapshot timing behind it. DD §3.5 and §6 restate these without a link (KB-8: link, short summary).
**Suggested fix:** add to Related: "- `postgresql/advisory-locks.md` — the advisory lock-then-check pattern in PostgreSQL: isolation levels, lock_timeout, collisions and deadlocks, measured on 16–19." and "- `postgresql/transactions-and-isolation-deep-dive.md` — when a statement takes its snapshot, which is why lock-then-check needs READ COMMITTED."

### F12 · DD:47 · nit · confidence medium
**Claim:** "**Unit of work:** an object that starts a transaction and lets repositories find it."
**What is true:** that describes this doc's transaction holder. The pattern's own definition is about tracking changed objects and writing them out together.
**Evidence:** https://martinfowler.com/eaaCatalog/unitOfWork.html ("Unit of Work"): "Maintains a list of objects affected by a business transaction and coordinates the writing out of changes" (…).
**Suggested fix:** "**Unit of work:** in this doc, a request-scoped object that starts a transaction and lets repositories find it (Fowler's pattern of the same name tracks changed objects and writes them out together)."

### F13 · TX:33–39 · nit · confidence high
**Claim:** the artifact `UnitOfWork` uses `this.ds.manager`.
**What is true:** the class declares no `ds`, so the snippet does not compile as written (TS2339). A reader who copies it also lacks the constructor that injects the `DataSource`.
**Suggested fix:** add `constructor(private readonly ds: DataSource) {}` as the class's first member.

### F14 · DD:170 · nit · confidence high
**Claim:** reference title "[Outbox](https://docs.nestjs.com/reliability/outbox)".
**What is true:** the page is titled "Transactional outbox", and `nestjs/learning-path.md:47` uses that name.
**Suggested fix:** "- [Transactional outbox](https://docs.nestjs.com/reliability/outbox) — NestJS, living. Rank 1. …"

### F15 · DD:34 · nit · confidence high
**Claim:** in the replica diagram, the line `│  singletons (shared by A, B)    │  singletons (own copies)  │` runs past the first box.
**What is true:** that line has no right border for replica 1's box, so the two boxes merge on it.
**Suggested fix:** shorten the label to fit the 27-character box, for example `│  singletons (shared)      │     │  singletons (own copies)  │`.

## Cross-items

- **nest-overview** · `knowledge/nestjs/lab-setup.md:90-102, 125` · gap · confidence high.
  - **Claim:** "The probes behind each `nestjs/` doc, all run on 2026-12-01 ✅[^lab]" and the reference "probes and outputs described in this doc".
  - **What is true:** the doc names each probe in one table row, but neither the probe sources nor their outputs exist in the repository, so no `[^lab]` claim in the `nestjs/` docs can be re-run as written. The nest-sync review had to rebuild nine probes from prose.
  - **Evidence:** a Grep for the probe names over the PR #44 worktree (excluding node_modules) finds only `knowledge/nestjs/` docs. `git diff --stat origin/main...HEAD` lists 20 files, all under `knowledge/`. Other labs keep their sources under `research/<topic>/…-lab/`.
  - **Suggested fix:** commit the probes and outputs, for example under `research/nestjs/concurrency-lab/`, and replace the reference with "- `research/nestjs/concurrency-lab/` — the probe sources and their outputs of 2026-12-01 (Node.js 24.22.1, TypeScript 6.0.3, NestJS 12.6.3, macOS 26.1 arm64, PostgreSQL 17.12 and Redis 7.4.12 in Docker 29.8.2). [^lab]".
- **nest-overview** · `knowledge/nestjs/best-practices.md:66` (NB-24) · gap · confidence high.
  - **Claim:** "claim each tick or use `@OnOneInstance()`".
  - **What is true:** `@OnOneInstance()` coordinates replicas only with a registered shared lock store. With none, `@nestjs/locks` uses `InMemoryLockStore`, "which excludes callers in one process only", and with `NODE_ENV=production` the application does not start unless `allowInMemoryStorage: true` is set.
  - **Evidence:** https://docs.nestjs.com/reliability/locks, the same quotes as F3.
  - **Suggested fix:** "claim each tick or use `@OnOneInstance()` with a lock store all replicas share (its default in-memory store coordinates one process only)".
- **nest-fundamentals** · `knowledge/nestjs/fundamentals/injection-scopes.md:71` · gap · confidence high.
  - **Claim:** "Request-scoped provider used by a cron job, queue worker or `app.get()` | No HTTP request exists to build it from; `app.get()` cannot return it, `ModuleRef.resolve()` with a context id can".
  - **What is true:** this is correct, but it leaves out the failure a reader meets first. A `@Cron()`, `@Interval()` or `@Timeout()` method on a provider whose dependency tree is request-scoped is never registered. @nestjs/schedule 12.0.4 logs only a WARN, and the job never runs.
  - **Evidence:** https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts line 128, `Cannot register cron job "${wrapper.name}@${key}" because it is defined in a non static provider.` Re-run `probe-cron-scoped` (`D:\Company\labs-windows\review\work-nest-sync\out-cron-scoped.txt`): `WARN [Scheduler] Cannot register cron job "JobWithInjectedUow@tick" because it is defined in a non static provider.`, 0 runs in about 3 s. The singleton job that used `moduleRef.resolve(UnitOfWork, ContextIdFactory.create())` ran 3 times.
  - **Suggested fix:** add to What happens: "a `@Cron()`, `@Interval()` or `@Timeout()` method on a provider that injects it is not registered at all: `@nestjs/schedule` logs `Cannot register cron job \"…\" because it is defined in a non static provider.` and the job never runs".
- **nest-concurrency** · `knowledge/nestjs/concurrency/choosing-a-concurrency-guard.md` (Related, and the advisory-lock row at line 38) · nit · confidence high.
  - **What is true:** the doc does not link `knowledge/postgresql/advisory-locks.md`, the verified doc on main that already covers the same pattern in more depth: the isolation levels, `25P02` after `55P03`, single-statement evaluation order and collision deadlocks. No `nestjs/concurrency/` doc links any `postgresql/` doc (a Grep for `postgresql/` over them found none).
  - **Suggested fix:** add to Related: "- `postgresql/advisory-locks.md` — the advisory lock-then-check pattern in PostgreSQL, isolation levels, lock_timeout, collisions and deadlocks."

## Checked and correct

### DD (`synchronization-deep-dive.md`): about 50 claims checked
Re-runs, all in `D:\Company\labs-windows\review\work-nest-sync\`.

**`node dist/probe-db-guards.js`** (`out-db-guards.txt`) — match:
- check then insert with no lock: "20 of 20";
- advisory lock in autocommit: "20 of 20";
- lock keys sorted by hash, check, insert in one transaction: "0 of 20". Round 1 went "S1 rejected (K2), S2 inserted", which DD:123 allows ("Which submission wins depends…");
- unique constraint: "inserted 1, errors {"23505":19}";
- `lock_timeout`: "after 204 ms: QueryFailedError code=55P03 message="canceling statement due to lock timeout"" against the doc's 224 ms (timing not compared: shared machine, x86-64);
- `hashtext` type: `integer`;
- the text-sort collision deadlock (§6): reproduced (`40P01 deadlock detected`).

**`probe-uow-request-scoped`** (`out-uow.txt`) — §4.2 matches:
- 5 requests: 5 rows in 5 transactions;
- staggered, A throws: rows `A(B), B(autocommit)`;
- nested: `inner(inner), outer-2(autocommit)`;
- §4.3: an unmapped `QueryFailedError` returned `HTTP 500 {"statusCode":500,"message":"Internal server error"}`.

**`probe-cls-transactional`** (`out-cls.txt`) — match: "left exactly the expected rows".

**`probe-tx-patterns`** (`out-tx-patterns.txt`), `@VersionColumn` — match: "stale b (loaded at version 1): saved without error; final {"title":"from-b","version":1}". `out-version-sql.txt` shows the UPDATE sets `"version" = 1` with no version in the WHERE. That is consistent with `choosing-a-concurrency-guard.md:36` ("set the version back to 1").

**`probe-races`** (`out-races.txt`), rebuilt — direction matches; the counts are not compared:
- singleton read, await, write over 100 concurrent requests kept 21, against the doc's 1 kept (99 lost). The count depends on the await length and how the requests arrive.
- in-process mutex, 2 processes × 100: 106 of 200 against the doc's 101 of 200.

Sources opened and confirmed:
- docs.nestjs.com: injection-scopes ("fully safe", shared pools, bubbling), async-local-storage ("available in all enhancers and the rest of the system"; "obscures the code flow"), exception-filters (`{"statusCode":500,"message":"Internal server error"}`), task-scheduling ("runs every job in every process"), reliability/locks (leases), reliability/idempotency ("each `Idempotency-Key` runs the handler once, and retries get its result"), reliability/outbox ("no transaction spans both"; outbox row in "the same database transaction"; retries with backoff).
- Node.js: Don't Block the Event Loop; async_context `run()` ("The store is accessible to any asynchronous operations created within the callback").
- TypeORM Transactions ("ALWAYS use the provided instance of entity manager"; "QueryRunner provides a single database connection").
- nestjs-cls transactional (propagation modes, default `Required`; `tx` falls back to the non-transactional client). The adapter source (`TransactionalAdapterTypeOrm`) uses `manager.transaction()`, which is savepoints, for `Nested`.
- PostgreSQL 17: transaction-iso (READ COMMITTED visibility and the re-check of a waiting UPDATE), explicit-locking (advisory locks, transaction-level release, deadlock detection), functions-admin (`pg_advisory_xact_lock(key1 integer, key2 integer)`: "Obtains an exclusive transaction-level advisory lock, waiting if necessary"), errcodes (`23505` unique_violation, `55P03` lock_not_available).
- Reference titles, publishers and years match, except Outbox (F14).
- The docs repo commit `ec4a9e1` exists (2026-11-30).

### TX (`transactions-and-unit-of-work.md`): 34 ✅ claims, all checked
**`node dist/probe-tx-patterns.js`** (`out-tx-patterns.txt`):
- callback throws: caller gets "boom", 0 rows — match;
- the docs' QueryRunner sample with a failing second save: "resolved; rows 0" — match;
- nested `ds.transaction`: rows `["inner"]` — match;
- `manager.transaction` inside: `START TRANSACTION, SAVEPOINT typeorm_1, RELEASE SAVEPOINT typeorm_1, ROLLBACK`, 0 rows — match;
- `Promise.all` on one transaction manager: the same backend pid (108, 108), 404 ms against the doc's 423 ms — match in shape, timing not compared;
- pool of 2: "still waiting" at 2,000 ms, ran at 2,004 ms against the doc's 2,014 ms — match, timing not compared.

**`probe-uow-request-scoped`** (`out-uow.txt`):
- 5 requests: 5 rows in 5 transactions, with UnitOfWork, repository and service each constructed 5 times per 5 requests (bubbling) — match.
- Staggered, A throws: timeline `6: A starts | 11: B starts | 33: A inserts through B | 40: A rolls back | 73: B inserts through autocommit | 88: B commits`; rows A and B — match against the doc's 3/8/33/38/70/80.
- Together, B throws, 3 runs: B through autocommit in every run. A went through B's transaction in runs 1 and 2 and its own in run 3; the doc had run 1 through B and runs 2–3 through its own. Which split happens is timing-dependent. Rows were `B` only or `A, B`, as the doc says.
- Nested: `inner`, `outer-2` — match.

**`probe-cls-transactional`** (`out-cls.txt`):
- "5 rows, 5 distinct txids; constructed during them: repo 0, service 0";
- together, B throws: `["A"]`;
- staggered, A throws: `["B"]`;
- nested with Required and RequiresNew: `["inner-requires-new"]`;
- outside: `active=false`.

All match.

Sources:
- docs.nestjs.com/data/typeorm: "We recommend the `QueryRunner` class, because it gives you full control over the transaction". The `catch` only rolls back. The `finally` says "you need to release a manually instantiated query runner".
- Also opened: TypeORM Transactions, nestjs-cls transactional, NestJS async-local-storage ("third-party package"; "obscures the code flow"), injection-scopes, module-ref.

### RJ (`replicas-and-scheduled-jobs.md`): 26 ✅ claims, all checked
**`node dist/probe-cron-replicas.js`** (`out-cron.txt`):
- plain on 2 replicas, about 5 s: "runs 10 (by r1 and r2), distinct seconds 5" (2.00/s) — match;
- claimed on 3 replicas, about 8 s: "runs 8 … distinct seconds 8" (1.00/s) — match;
- 2.5 s job, no option: 7 runs in about 6 s against the doc's 6, max 3 concurrent — match;
- `waitForCompletion`: 2 runs, max 1 — match;
- shutdown: without `waitForCompletion`, `close()` took 4 ms and the run's end row was never written; with it, `close()` took 1,306 ms and the run finished. This matches the edge-case row.

Three more `claimed` runs (`out-cron-claimed.txt`) gave runs per replica `{"r1":3,"r3":5}`, `{"r2":3,"r3":5}` and `{"r2":3,"r3":5}` (8 each). The first run had all three replicas winning. So "work is not spread evenly, only de-duplicated" holds. Which replica gets nothing varies from run to run.

Sources:
- `scheduler.orchestrator.ts` at 12.0.4 (read with `gh api`, because github.com returned 503 to the page fetcher): `onApplicationBootstrap()` mounts timeouts, intervals and cron jobs; `beforeApplicationShutdown()` clears them and `await Promise.all(completions)` of `cronJob.stop()` — confirmed.
- cron `src/job.ts` at v4.4.0 (released 2025-12-09): `stop()` returns a promise that waits only `if (this.waitForCompletion)`; `fireOnTick` catches errors and calls `console.error('[Cron] error in callback', error)`, with the scope caveat in F1. `@nestjs/schedule` 12.0.4 depends on `cron` 4.4.0 exactly (npm).
- `@nestjs/locks` latest is 0.0.6 (npm).
- docs: task-scheduling ("three instances behind a load balancer … runs three times"; `@OnOneInstance` leases, skip instead of queue, takeover at the next tick; `waitForCompletion` text; job-silence monitoring), reliability/locks (`RUN_JOBS=true`, `SET NX` TTL pause, fencing tokens "greater than every token the key had before", `AbortSignal` on lease loss, `waitForCompletion` "on one instance").
- PostgreSQL 17: INSERT (`ON CONFLICT DO NOTHING`; the command-tag count), explicit-locking (transaction-level release).

## Not checked

- `@nestjs/locks`, `@nestjs/idempotency` and `@nestjs/outbox` were not run. The docs mark them "docs only", and they were checked against their official pages only.
- Row locks, conditional and atomic updates (DD §2 table, DD Depth line) were not re-run here. They belong to `choosing-a-concurrency-guard.md`, which another group reviews.
- DD §3.2's ALS-in-middleware lab claim was not re-run (it is owned by `request-context-and-async-local-storage.md`). It was checked against the docs only.
- The original probe code could not be compared with the rebuilt probes, because the originals are not in the repository (F6). Every "match" above means "the same behaviour with probes rebuilt from the doc's description", not "the same script".
- No timing value was compared (shared machine, x86-64; the original lab ran on macOS arm64).
- The clock-skew result (F5) comes from overriding `Date.now()` in one replica, not from a real clock difference between hosts.
- github.com HTML pages returned HTTP 503 to the page fetcher, so the GitHub sources were read through the GitHub API at the same tags. A direct HEAD request then returned 200 for both cited URLs and for `schedule.explorer.ts` at 12.0.4.

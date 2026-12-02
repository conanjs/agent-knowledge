# Follow-up: the 10 findings the fix passes did not apply (PR #44, kb/nestjs), 2026-12-02

The fix passes left 10 entries under "Not applied" (`nest-*-fixes.md`): 4 in nest-sync, 1 in nest-concurrency, 2 in nest-fundamentals and 3 in nest-overview. V asked to finish them on the Windows machine: widen the scope where needed, collect data, run tests and get exact Windows evidence. This pass may edit any file in the worktree, `research/` included.

## Setup

- **Machine:** Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H. It was shared with other agents during this pass. Smart App Control was off; while it was on, earlier that day, native Node.js binaries and Git Bash were blocked, so every earlier lab ran in Linux containers.
- **Native runs**, labelled "Windows 11 x64 native, Node 24.22.1":
  - the official Node.js 24.22.1 Windows x64 build and npm 11.19.1, run from PowerShell 7.6.9;
  - packages pinned as the docs name them: NestJS 12.6.3, @nestjs/schedule 12.0.4 (cron 4.4.0), TypeORM 1.1.3, pg 8.23.1, TypeScript 6.0.3 and the rest of each group's `package.json`.
- **Database:** `postgres:17.12` (sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9) in Docker Desktop (linux/amd64). It was published on a random loopback port (`-p 127.0.0.1::5432`) and removed at the end.
- **Redis:** none of the 10 findings needed it. Redis ships no Windows build of its own: its install page sends Windows users to Memurai, the "official Redis partner for Windows compatibility", or to WSL (https://redis.io/docs/latest/operate/oss_and_stack/install/archive/install-redis/install-redis-on-windows/, read 2026-12-02).
- **Sources read on 2026-12-02** through the GitHub API at the pinned refs:
  - `nestjs/nest` v12.6.3: `packages/core/nest-application-context.ts`, `packages/core/nest-application.ts`, `packages/common/enums/shutdown-signal.enum.ts`;
  - `nestjs/schedule` 12.0.4: `lib/schedule.explorer.ts`, `lib/scheduler.orchestrator.ts`;
  - `nestjs/docs.nestjs.com` ec4a9e1 and master: `content/fundamentals/lifecycle-events.md` (identical);
  - `nodejs/node` v24.22.1: `doc/api/process.md`, `doc/api/child_process.md`, `doc/api/events.md`.
  - Live pages: postgresql.org/docs/17/transaction-iso.html, nodejs.org/docs/latest-v24.x/api/process.html, docs.nestjs.com/fundamentals/lifecycle-events. Every new or changed URL answered HTTP 200.
- **Published lab:** every probe source and raw output of this pass is in `research/nestjs/review-lab-2026-12-02/` (see finding 2).

## Results

| # | Finding (source) | Result | Changed |
|---|---|---|---|
| 1 | F2 follow-up: RJ lacks the non-static-provider case (nest-sync) | Extended | `concurrency/replicas-and-scheduled-jobs.md` TL;DR, Edge cases, References |
| 2 | F6: probe sources and outputs not in the repository (nest-sync) | Applied, scope added | new `research/nestjs/review-lab-2026-12-02/`; `[^review]` entries of the deep dive, TX and RJ; `lab-setup.md`; `best-practices.md` |
| 3 | F9: RJ:46, jobs stop after `onModuleDestroy()` (nest-sync) | Applied | `replicas-and-scheduled-jobs.md` How it works 2, Edge cases |
| 4 | F11: deep dive Related links to `postgresql/` (nest-sync) | Extended | `synchronization-deep-dive.md` Related |
| 5 | CG-7: REPEATABLE READ claim without marker (nest-concurrency) | Applied | `choosing-a-concurrency-guard.md` Lookup notes, References, `applies-to` |
| 6 | Cross-item NB-7, singleton-only `APP_*` order (nest-fundamentals → nest-overview) | Unchanged: already applied | none |
| 7 | Cross-item `lab-setup.md:125`, probes not published (nest-fundamentals → nest-overview) | Applied with 2 | `lab-setup.md` |
| 8 | Cross-items 1, 3, 5, the commit part (nest-overview) | Applied with 2 | see 2 |
| 9 | N8: NB-14 `enableShutdownHooks()` "always" (nest-overview) | Applied, and extended | `best-practices.md` NB-14; `fundamentals/lifecycle-events.md` How it works 6, Edge cases |
| 10 | `knowledge/index.md` (nest-overview: "no finding touches it") | Unchanged | none |

Counts: 6 applied (two of them also extended), 2 extended, 2 unchanged.

## Per finding

### 1. F2 follow-up: a job on a provider that depends on a request-scoped one (RJ)
- **Finding:** the fix pass corrected TX:94. The reviewer suggested adding the same case to RJ, whose Summary says every job runs in every process. Not applied then because it was a scope addition.
- **Source:** `schedule.explorer.ts` at 12.0.4.
  - Lines 39–42: `wrapper.isDependencyTreeStatic() ? this.lookupSchedulers(…) : this.warnForNonStaticProviders(…)`.
  - Lines 127–128, 136–137 and 145–146: `Cannot register cron job` / `timeout` / `interval` `"${wrapper.name}@${key}" because it is defined in a non static provider.`
- **Native runs:**
  - `sync/probe-cron-scoped` printed `WARN [Scheduler] Cannot register cron job "JobWithInjectedUow@tick" because it is defined in a non static provider.`, then `runs of the job that injects the request-scoped unit of work = 0; runs of the job that resolves it with a context id = 3; UnitOfWork instances built = 3`. The container run of the review gave the same.
  - `fundamentals/verify/v-cron` printed the three warnings for `Jobs@everySecond`, `Jobs@tick` and `Jobs@once`, then `after 2.5 s: Jobs runs=0, StaticJobs interval runs=11`. The container gave 12.
- **Change:**
  - RJ Edge cases: a new row with the warning text, its cause, and the `moduleRef.resolve()` alternative (linked, not repeated).
  - TL;DR: a parenthesis pointing to that row.
  - `[^src-explorer]` Backs is widened, and a new `[^native]` local reference is added.

### 2. F6 and the "commit" part of cross-items 1, 3, 5 and lab-setup:125: probe sources not in the repository
- **Finding:** every `[^lab]` in `knowledge/nestjs/` points at `lab-setup.md`, but no probe source or output was committed. The fix passes could not edit `research/`, so they added a text fallback that names this gap.
- **Fact:** the original 2026-12-01 macOS probes were not kept, so they cannot be published.
- **Done:** the four review groups' rebuilds, plus this pass's new probes, are now in `research/nestjs/review-lab-2026-12-02/`:
  - `sync/`, `concurrency/`, `fundamentals/`, `overview/` and `followup/`, each with its pinned `package.json` and `tsconfig.json`, `src/`, `out/linux-amd64/` (the review, fix and verify container outputs; `followup/` has none, because its probes are new in this pass) and `out/windows-native/` (this pass);
  - a `run-probes.ps1` that runs every non-timing probe of a group;
  - a README with the versions, the probe → doc map, how to run, the native-vs-container comparison and the timing commands.
- **Changes to the copies:**
  - the PostgreSQL host comes from `PGHOST` and `PGPORT` instead of a container name;
  - two package names were neutralised;
  - local lab paths in stack traces were replaced with `<lab>`.
- **Native run:** every non-timing probe of the four groups was compiled with `npx tsc -p tsconfig.json` (exit 0 everywhere) and run.
  - The behaviour matched the containers, except signal handling (see 9).
  - Race and time-window counts vary on both, for example mutex across two processes 104, 104 and 110 of 200 natively.
- **Doc changes:**
  - `lab-setup.md`: the probe-table sentence names the published folder; Needs gets a Windows line; a new `[^native]` reference; `applies-to` adds the native platform. The Windows line rests on a literal run of Steps 1–4 in an empty folder: both `npm install --save-exact` commands exited 0, and `npx tsc -p tsconfig.json && node dist/probe-smoke.js` printed `200 {"msg":"hello"}` (`overview/out/windows-native/lab-setup-steps-1-4.txt`).
  - `best-practices.md` Lookup note: it now says that the original sources are not published and that the rebuilds are. KB-13: the old sentence's content is kept.
  - The `[^review]` entries of the deep dive, TX and RJ name the published folder.
  - `[^lab]` itself is unchanged, because it describes the 2026-12-01 run.

### 3. F9: jobs stop after every `onModuleDestroy()` (RJ:46)
- **Finding:** "stop before the HTTP server closes" is correct, but it leaves out that jobs keep firing during `onModuleDestroy()`. Not applied then because the sentence was correct.
- **Sources:**
  - `nest-application-context.ts` v12.6.3, lines 307–318, `runShutdownSequence`: `prepareClose()`, `callDestroyHook()`, `callBeforeShutdownHook(signal)`, `dispose()`, `callShutdownHook(signal)`.
  - `scheduler.orchestrator.ts` 12.0.4, lines 44–48: `beforeApplicationShutdown()` clears timeouts and intervals and closes the cron jobs.
- **Native run** (new probe `followup/probe-cron-shutdown-order`): a `@Cron('* * * * * *')` job, an `@Interval` of 250 ms, and a provider whose `onModuleDestroy()` takes 2.5 s; `app.close()` after 1.5 s.
  - Output: `ticks while onModuleDestroy() ran: 12; ticks after beforeApplicationShutdown(): 0`.
  - The HTTP server reported `listening=true` in `beforeApplicationShutdown` and `false` in `onApplicationShutdown`.
- **Change:**
  - How it works 2 adds the ordering ✅[^src-context].
  - A new Edge cases row gives the measured case and the fix: close such resources in `onApplicationShutdown()`.
  - New references: `[^src-context]` (Rank 1) and `[^native]`.

### 4. F11: Related links from the deep dive to the PostgreSQL docs
- **Finding:** `postgresql/advisory-locks.md` and `postgresql/transactions-and-isolation-deep-dive.md` cover the same lock-then-check pattern and its snapshot timing, but the deep dive did not link them. Not applied then as a scope addition; it is in the doc's topic.
- **Checked:**
  - both files exist on the branch;
  - `advisory-locks.md` `applies-to` lists PostgreSQL 16.13 to 19.0;
  - `transactions-and-isolation-deep-dive.md` line 110 says the pattern "needs READ COMMITTED, or SERIALIZABLE for every writer with retries".
- **Change:** two Related entries, worded to match those docs. `choosing-a-concurrency-guard.md` already links `advisory-locks.md`, from the concurrency fix pass.

### 5. CG-7: the REPEATABLE READ sentence had no marker
- **Finding:** "at REPEATABLE READ the snapshot is taken earlier and the check can miss the other writer's row" is correct but unmarked in a verified doc. Measuring it was called a scope addition.
- **Source:** https://www.postgresql.org/docs/17/transaction-iso.html (title "13.2. Transaction Isolation"): a repeatable read query "sees a snapshot as of the start of the first non-transaction-control statement in the transaction".
- **Native run** (`concurrency/probe-db-guards`, Node on Windows, PostgreSQL 17.12):
  - `advisory design lockthencheck: rounds with K2 twice 0 of 20; round 1: S1 inserted; S2 rejected K2`;
  - `advisory design lockthencheck_RR: rounds with K2 twice 20 of 20; round 1: S1 inserted; S2 inserted`.
  - The review's container run gave the same.
- **Change:**
  - The Lookup note now cites `[^pg-iso]` for the snapshot rule and `[^native]` for 20 of 20 against 0 of 20.
  - `[^pg-iso]` Backs is widened, a new `[^native]` reference is added, and `applies-to` names the native run.
  - The `[^native]` entry also records that the generated constraint name differs in the rebuild (`UQ_e5eef0e3a5e7c2119af9d69a025`), because it depends on the table name.

### 6. Cross-item NB-7 (nest-fundamentals → nest-overview)
- **Status:** the nest-fundamentals fix pass listed it as "owned by nest-overview". The nest-overview fix pass applied it as its cross-item 4, and its verify pass checked it. `best-practices.md:39` holds the singleton-only wording with `[^src-scanner][^src-guards][^src-filters]`.
- **Native re-check** (`fundamentals/pipeline/probe-pipeline-order`):
  - `SCOPED_APP_GUARD=1` → `… guard (useGlobalGuards) | guard (APP_GUARD) …`;
  - `SCOPED_APP_FILTER=1` → `fail=plain handler -> 403 {"filter":"filter (global, APP_FILTER)",…}` and `fail=middleware (module-bound) -> 403 {"filter":"filter (global, useGlobalFilters)",…}`.
  - Both are the same as the container.
- **Change:** none.

### 7 and 8. The remaining "commit" parts
Done with finding 2. The fix pass's text fallback in `lab-setup.md` ("The probe sources and raw outputs are not published, except `probe-smoke`") stays, because it is still true of the 2026-12-01 sources (KB-13).

### 9. N8: `enableShutdownHooks()` marked "always"
- **Finding:** the Lifecycle Events page names two limits:
  - shutdown-hook listeners consume resources, so they are off by default, and several apps in one process (parallel tests) make Node.js warn about too many listeners;
  - on Windows, `SIGTERM` never works.
  - The fix pass judged the text not wrong and the notes a scope addition.
- **Sources:**
  - `content/fundamentals/lifecycle-events.md` lines 79, 96 and 98 (ec4a9e1, identical on master);
  - Node.js v24 `process.md` "Signal events": on Windows, `process.kill()` and `subprocess.kill()` with `SIGINT`, `SIGTERM` or `SIGKILL` cause unconditional termination;
  - `shutdown-signal.enum.ts` v12.6.3: the default list is `SIGHUP` … `SIGTERM`, without `SIGBREAK`;
  - `nest-application-context.ts` lines 405–441: after the hooks, Nest re-sends the signal with `process.kill(process.pid, signal)`, or calls `process.exit(0)` under `useProcessExit`.
- **Native runs:**

| Case | Hooks | Exit |
|---|---|---|
| `subprocess.kill('SIGTERM')`, default list (`followup/probe-shutdown-signals`) | none | parent sees `code=null signal=SIGTERM` |
| `subprocess.kill('SIGINT')`, default list | none | `code=null signal=SIGINT` |
| process sends itself `SIGTERM` after `enableShutdownHooks()` (`fundamentals/lifecycle/probe-lifecycle`; container: all hooks, `signal=SIGTERM`) | none | parent sees `code=1 signal=null`, with or without `useProcessExit` |
| Ctrl+C via `GenerateConsoleCtrlEvent` to the app's own console (`followup/send-console-ctrl.ps1 -Event 0`) | `onModuleDestroy`, `beforeApplicationShutdown(SIGINT)`, `onApplicationShutdown(SIGINT)` | 1; 0 with `useProcessExit: true` |
| Ctrl+Break, default list (`-Event 1`) | none | `0xC000013A` |
| Ctrl+Break with `['SIGINT','SIGBREAK','SIGTERM']` | all three with `(SIGBREAK)`, then `ERROR [NestApplicationContext] Error happened during shutdown`, `Error: kill ENOSYS` | 1; 0 with `useProcessExit: true` |
| 12 application contexts with `enableShutdownHooks()` in one process (`followup/probe-shutdown-listeners`) | n/a | after the 11th: one `MaxListenersExceededWarning` per default signal (11), for example `11 SIGHUP listeners added to [process]. MaxListeners is 10`; 12 `SIGTERM` listeners, 0 after `close()` |

- **Change:**
  - `best-practices.md` NB-14:
    - Practice: "once, in `main.ts`, not in every test application";
    - Evidence: the Windows behaviour and the listener warning ✅[^docs-lifecycle][^native];
    - a new `[^native]` reference.
    - Applies stays `always`, because the catalog's Applies values have no platform scope; the Situation cell already limits the practice to a service under a process manager.
  - `fundamentals/lifecycle-events.md` (extended, in topic):
    - How it works 6 adds the Windows emulation ✅[^node-signals], the native outcomes ✅[^native], the missing `SIGBREAK` ✅[^src-signals][^native] and the `kill ENOSYS` failure ✅[^native];
    - the listener Edge-case row adds the measured threshold;
    - new references `[^src-signals]` and `[^native]`; `[^node-signals]` Backs widened; `applies-to` adds the native platform.

### 10. `knowledge/index.md`
- **Finding:** the nest-overview fix pass listed it only to say that no finding touched it.
- **Checked:** the `nestjs/` row says "24 best practices", and `best-practices.md` still has NB-1 to NB-24. It says "3 subtopics + 4 docs", and `nestjs/` still has `concurrency/`, `fundamentals/` and `request-pipeline/` plus `best-practices.md`, `lab-setup.md`, `learning-path.md` and `versions-and-migration.md`.
- **Change:** none. No number in the row changed, and a lab folder under `research/` is not listed in knowledge indexes.

## Claim counts and front matter

| Doc | ✅ before → after | ⚠️ |
|---|---|---|
| `concurrency/replicas-and-scheduled-jobs.md` | 36 → 41 | 0 |
| `concurrency/choosing-a-concurrency-guard.md` | 50 → 52 | 0 |
| `fundamentals/lifecycle-events.md` | 40 → 45 | 0 |
| `best-practices.md` | 31 → 33 | 0 |
| `lab-setup.md` | 18 → 20 | 0 |
| `concurrency/transactions-and-unit-of-work.md`, `concurrency/synchronization-deep-dive.md` | unchanged (References and Related only) | 0 |

- Counts are of ✅ in the body, outside References and Verification status, which is the method that gives the old stated numbers.
- `last-updated` and `last-verified` were already 2026-12-02. `applies-to` gained the native platform only in the docs that now cite a native run. No new front-matter keys.

## Timing (prepared, not run)

No timing claim is among the 10 findings. The published lab holds three timing probes, which were compiled natively but not run, because the machine was shared. `fundamentals/scopes/probe-cost` ran once as a smoke test (`N=40 ROUNDS=1`, 5 s, numbers meaningless).

For a quiet pass, run from `research/nestjs/review-lab-2026-12-02/` after `npm install` and `npx tsc -p tsconfig.json` in `concurrency/` and `fundamentals/`:

```powershell
cd concurrency;  node dist/probe-blocking.js     # 300 ms busy loop against an unrelated request
cd concurrency;  node dist/probe-scope-cost.js   # server CPU per request: 3 chains x 7 rounds x 4,000 requests
cd fundamentals; node dist/scopes/probe-cost.js  # same measurement, N=4000 ROUNDS=7 by default
```

Run times are not measured. From the request counts, expect a few seconds for the first command and under two minutes for each of the others. They back `concurrency-model.md` (about 270 ms delay) and the CPU numbers of `injection-scopes.md` and `request-context-and-async-local-storage.md` (25.4 / 57.6 / 30.2 µs, 2.27×, 1.19×).

## Checks

- Validator: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`. These are the same 5 warnings as before this pass, all outside `nestjs/`.
- `pnpm run verify-before-commit` (Node 24.22.1, Windows native): the validator gives `PASS (5 warning(s))`, then `128 scenarios (124 passed, 4 failed)`. The 4 failures are the known `evaluate-research` `stage1` scenarios at lines 62, 79, 95 and 110 of `evaluate-research.feature`: Windows path separators in the expected output (T-105, fixed on `kb/windows-tools-t105`, not on this branch).
- review-knowledge-doc checklist (a–j): every changed doc was read in full.
  - a: each new sentence names its run and date, and none answers an unstated question.
  - b: the Edge-case rows give the case, the result and the reason.
  - c: the native signal results are written out once, in `lifecycle-events.md`; `best-practices.md` keeps a one-line summary and a link.
  - e: every new claim has ✅ with a Rank 1 source or the `[^native]` run, and every new URL answers HTTP 200.
  - g: no unit was removed. The CG-7 sentence was made precise, not dropped, and the old Lookup-note content in `best-practices.md` was kept.
  - h: no new front-matter keys.
  - i: the Windows results are scoped to "a native Windows run", Node.js 24.22.1, NestJS 12.6.3, and the default or the passed signal list.
  - j: the "`SIGINT` does" sentence is narrowed in the same item (Ctrl+C runs the hooks, while `subprocess.kill('SIGINT')` does not).
  - `--urls` was not run over the whole knowledge base; the new and changed URLs were checked one by one.

## Verify pass (2026-12-02)

A fresh check of this pass's commit, on the same machine:
- **Sources** re-read at the pinned refs: `nest-application-context.ts` v12.6.3 (lines 307–319 and 405–442), `shutdown-signal.enum.ts` v12.6.3, `schedule.explorer.ts` and `scheduler.orchestrator.ts` 12.0.4, the Lifecycle Events page at ec4a9e1 and master (identical), Node.js v24.22.1 `process.md` (and the live v24 page), PostgreSQL 17 `transaction-iso.html`. Each says what the docs cite it for.
- **Probes** re-run natively from a fresh `npm install` of the committed lab (Node 24.22.1, `postgres:17.12` with the digest above): `followup/` (all three), the five `send-console-ctrl.ps1` cases, `fundamentals/` `lifecycle`, `nohooks`, `extra-listener` and `v-cron`, `sync/probe-cron-scoped`, `concurrency/probe-db-guards`, and `lab-setup.md` Steps 1–4 in an empty folder. Every result the docs state was reproduced.
- **Fixed:**
  - `lifecycle-events.md` How it works 6: under `useProcessExit: true` Nest calls `process.exit(0)` instead of re-sending `SIGBREAK`; the sentence read as if it re-sent in both cases. It now cites `[^src-context]` too.
  - `lifecycle-events.md` listener row: the probe counted only `SIGTERM` listeners after `close()`, so "removed every listener" now cites `[^src-context]` (which removes every signal listener it added) and gives the measured 12 → 0.
  - `replicas-and-scheduled-jobs.md` `[^native]`: "the same results as the container re-run" was not true of the counts tied to a time window (throwing job 2 runs against 3; +1,400 ms skew 9 runs against 10); it now says so.
  - `lab-setup.md`: no `probe-version-column` was rebuilt under that name; the sentence now names where its checks are.
  - This record, finding 2: `followup/` has no `out/linux-amd64/`.
- Claim counts unchanged: the fixes changed wording and footnotes, not the number of ✅.

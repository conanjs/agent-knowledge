# Verify: nest-sync (PR #44), Windows pass 2026-12-02

Worktree: `D:\Company\ak-wt\pr44-nestjs`. Scope: only the lines the fix pass changed in `knowledge/nestjs/concurrency/synchronization-deep-dive.md` (DD), `transactions-and-unit-of-work.md` (TX) and `replicas-and-scheduled-jobs.md` (RJ), read with `git diff` (DD +17/-15, TX +9/-6, RJ +15/-12: 41 added lines, each compared with the 33 removed ones). No git command that changes state was run.

## Evidence opened or re-run
- `nestjs/schedule` `lib/schedule.explorer.ts` at tag 12.0.4 (GitHub API; tag commit 2026-11-13): line 12 `new Logger('Scheduler')`; lines 40-42 register only when `wrapper.isDependencyTreeStatic()`, else warn; lines 128, 137, 146 hold three different warnings (`Cannot register cron job`, `Cannot register timeout`, `Cannot register interval`); lines 153-160 `try { await methodRef.call(...) } catch (error) { this.logger.error(error) }`.
- `lib/scheduler.orchestrator.ts` at 12.0.4: intervals and timeouts go to `setInterval`/`setTimeout`, only cron jobs to `new CronJob({ onTick: target })`.
- `kelektiv/node-cron` `src/job.ts` at v4.4.0 (GitHub API, identical to the saved copy): lines 260-277 catch sync errors and rejected promises (with or without `waitForCompletion`) and call `errorHandler` or `console.error('[Cron] error in callback', …)`.
- docs.nestjs.com repo at commit ec4a9e1 (2026-11-30): `reliability/locks.md` lines 179, 354, 360-363, 704 (no store shipped, `LockStore` you implement, in-memory store excludes one process only, `NODE_ENV=production` startup error with `allowInMemoryStorage`, `@WithoutOverlapping` "on this instance or any other"); `fundamentals/module-reference.md` lines 89 and 163 (own DI sub-tree, `REQUEST` undefined for `ContextIdFactory.create()`); `fundamentals/provider-scopes.md` (REQUEST scope bubbles up the chain); `reliability.routes.ts` (outbox page title "Transactional outbox"; the page heading is "Outbox", and the doc's other references also use the route titles).
- BullMQ `docs/gitbook/guide/job-schedulers/README.md` (master): "only generate new jobs when the last job begins processing", jobs "less frequently than the specified repetition interval", always one job in "Delayed", template `attempts`/`backoff`, jobs "never … created more often than the given repeat settings".
- postgresql.org/docs/17: explicit-locking.html ("acquire locks on multiple objects in a consistent order"); errcodes-appendix.html (`40P01 deadlock_detected`). martinfowler.com/eaaCatalog/unitOfWork.html (definition matches the paraphrase). `classify-source.mjs` gives tier B (no rule) for the four new URLs, so the authors' ranks stand; Rank 3 for the Fowler catalog page is conservative.
- Saved outputs in `work-nest-sync`: out-cron, out-cron-scoped, out-cron-skew, out-cron-typo, out-db-guards, out-races, and the probe sources; `work-nest-concurrency/outputs-rerun-2026-12-02.txt` and `probe-two-processes.ts` (forked Nest application contexts). Every number in the three `[^review]` entries matches these files.
- Image digests (`docker images --digests`): `postgres:17.12` sha256:97fb5337…, `node:24.22.1-alpine` sha256:06d7adf3…, `node:24.22.1-bookworm-slim` sha256:be8204d4…: all match the docs.
- Own re-run, 2026-12-02, `postgres:17.12` (same digest), shared Windows 11 x64 host, Docker linux/amd64: `hashtext` gives `doc-259810`/`doc-73795` -1662012332 and `doc-365120`/`doc-392150` -1627036650; two psql sessions locking `pg_advisory_xact_lock(1, hashtext(k))` in key-text order: one `COMMIT`, one `ERROR: 40P01: deadlock detected`; the same keys locked in hash order (distinct, sorted): both committed.

## Problems found and fixed (3)
1. TX:94 (wording broader than the source). The row quoted `Cannot register cron job "…"` as the log line for `@Cron()`, `@Interval()` and `@Timeout()`; the explorer logs `Cannot register interval` / `Cannot register timeout` for the other two. Added "(`interval` or `timeout` in place of `cron job` for the other two decorators)". Check mark count unchanged.
2. RJ:70, Why column (wrong for two of three decorators). "wraps every decorated method in a try/catch before handing it to the `cron` package": intervals and timeouts never reach the `cron` package. Now "before it schedules it (a `@Cron()` method before handing it to the `cron` package)" ✅[^src-explorer].
3. RJ:79, BullMQ Gains (KB-13: correct content erased). The old "One job per tick across workers" was replaced by "One delayed job at a time per scheduler, however many workers run", which drops the no-duplicates point. Now "At most one job per tick, however many workers run (one delayed job per scheduler at a time); retries …" ✅[^bullmq-schedulers], and the RJ:101 Backs adds "jobs never created more often than the repeat settings" (the page's hint says so).

## Confirmed without change
- F1 (RJ:70 What happens), F2 (TX:94 rest of the row), F3 + cross-item 1 (RJ:17, 48, 77, 95), F4 (DD:144, re-run above), F5 (RJ:47, 76), F7 (RJ:71), F8 Costs (RJ:79), F10 (DD:21), F12 (DD:47, 180), F13 (TX:36: `ds` now declared), F14 (DD:171), F15 (DD:34: every box line is 64 characters, inner bars at column 29), cross-item 2 (DD:156, 164; 101 equals `concurrency-model.md` and `choosing-a-concurrency-guard.md`).
- KB-13: the other removed lines were wrong or are kept in the new text (RJ:47's "clocks must agree to the second" was unsourced and wrong; TX:94's "need a request or a context id" survives as the `resolve()` path).
- Counts: TX body 37 check marks, RJ 36, 0 unverified in both, equal to their Verification status lines (HEAD had 34 and 26). DD has no count line (deep-dive/v1).
- `synthesized-into` dates 2026-12-02: the derived docs already carry the changed DD content (`choosing-a-concurrency-guard.md:29, 60, 68` sort by identifier and keep 101 with "varies by run").
- KB-2 and paths: no company name, host, user handle or `C:\Users\<name>` path added; "Martin Fowler" is a source author, like the existing nestjs-cls entry.

## Noted, not changed
- RJ:92 `[^review]`: "two of them 0.59 s apart (label 42 by r1, label 44 by r2)" is true; the closest pair in out-cron-skew was 0.32 s (label 44 by r2, then label 43 by r1). The body claim only says "closer than the period", so no change.
- RJ:70 "the job stays scheduled" also covers `@Timeout()`, which runs once anyway; harmless.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `FAIL (1)`: `KD-9 nestjs/fundamentals/lifecycle-events.md: Verification status says last verified 2026-12-01, front-matter says 2026-12-02`, plus a new KD-9 count warning in the same file. That file belongs to another group and was being edited during this pass (modified 16:50). No FAIL or warning names DD, TX or RJ; the other five warnings are the old ones (KD-6, DD-4 in `ai-agents/`, `documentation/`, `software-design/`).

Each Edit triggered the PostToolUse hook, which failed with no stderr (Git Bash blocked); Select-String and the validator confirm the edits landed.

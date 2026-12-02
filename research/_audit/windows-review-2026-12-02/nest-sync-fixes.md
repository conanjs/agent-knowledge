# Fixes: nest-sync (PR #44), Windows pass 2026-12-02

Worktree: `D:\Company\ak-wt\pr44-nestjs`. Files edited (only these): `knowledge/nestjs/concurrency/synchronization-deep-dive.md` (DD), `transactions-and-unit-of-work.md` (TX), `replicas-and-scheduled-jobs.md` (RJ). No git command that changes state was run.

Evidence checked before applying:
- schedule.explorer.ts at 12.0.4, read through the GitHub API. Line 12 `new Logger('Scheduler')`. Lines 71, 82 and 100 wrap methods with `wrapFunctionInTryCatchBlocks`. Lines 153–158 `catch (error) { this.logger.error(error); }`. Line 128 holds the `Cannot register cron job … non static provider` warning, behind `wrapper.isDependencyTreeStatic()`.
- docs.nestjs.com: reliability/locks says "the package doesn't ship one", the in-memory store "excludes callers in one process only", the app does not start under `NODE_ENV=production`, the `LockStore` is one you implement, and `@WithoutOverlapping` skips "on this instance or any other". The module-ref page says `resolve()` builds its own sub-tree with an undefined `REQUEST`. The reliability/outbox page title is "Transactional outbox".
- Other sources: the BullMQ Job Schedulers page; Fowler's Unit of Work catalog page; the PostgreSQL 17 errcodes page (`40P01 deadlock_detected`); cron job.ts v4.4.0 `errorHandler`, lines 269–277.
- Saved outputs in `D:\Company\labs-windows\review\work-nest-sync\`: out-cron, out-cron-scoped, out-cron-skew, out-cron-typo, out-db-guards and out-races.
- Saved output in `work-nest-concurrency\outputs-rerun-2026-12-02.txt`: two-process mutex runs 111, 112 and 101.
- Image digests confirmed with `docker images --digests`.

## Applied
- **F1** (error), RJ:70 (throws row). For decorated methods, the row now says @nestjs/schedule catches the error and logs `ERROR [Scheduler] …`, and the job stays scheduled ✅[^src-explorer][^review]. The cron `errorHandler` and `console.error('[Cron] error in callback')` now apply only to a `CronJob` you add yourself ✅[^src-cron]. The Why column says the explorer wraps decorated methods in a try/catch. Added reference `[^src-explorer]` (schedule.explorer.ts 12.0.4, Rank 1) at RJ:97.
- **F2** (error), TX:94 (cron job / queue consumer row). The old "Not available without a request" contradicted its own Why column and its source, so it was replaced with:
  - a decorated method on a provider that injects the unit of work is never registered: a WARN `Cannot register cron job … non static provider.` and 0 runs ✅[^src-explorer][^review];
  - a singleton can still use `moduleRef.resolve(UnitOfWork, ContextIdFactory.create())` ✅[^docs-moduleref][^review].
  The Why column now covers scope bubbling ✅[^docs-scopes], registration only on static dependency trees ✅[^src-explorer], and a sub-tree with an undefined `REQUEST` ✅[^docs-moduleref]. Added `[^src-explorer]` (TX:122), a `[^review]` entry (TX:117) and "@nestjs/schedule 12.0.4" to `applies-to`, and widened the `[^docs-moduleref]` Backs.
- **F3 + cross-item 1** (gap), RJ:17, RJ:48, RJ:77, RJ:95.
  - RJ:17: `@OnOneInstance()` now needs "a lock store that all replicas share and that you register", because the default in-memory store excludes callers in one process only ✅[^docs-schedule][^docs-locks].
  - RJ:48 adds that the package ships no shared store: you implement `LockStore` and register it. With none registered, `InMemoryLockStore` makes every instance take the lock and run the job, and under `NODE_ENV=production` startup fails without `allowInMemoryStorage: true` ✅[^docs-locks]. `@WithoutOverlapping()` now reads "on this instance or any other that shares the store" ✅[^docs-locks].
  - RJ:77 Costs: "a shared lock store you implement, register and operate; the default in-memory store does not coordinate replicas" ✅[^docs-locks].
  - The RJ:95 `[^docs-locks]` Backs is widened.
  - RJ:83 (takeaway) is left as is: it is still correct.
- **F4** (gap), DD:144 (advisory-lock invariant).
  - Holds when: "all writers lock the deduplicated lock identifiers (the hashes, not the key texts) in one sorted order" ✅[^pg-lock].
  - Breaks when: "…including keys sorted by text when two keys share a hash; … deadlock error (`40P01`)" ✅[^pg-lock][^pg-codes][^review].
  - `[^pg-codes]` Backs gains `40P01`, and `[^pg-lock]` Backs gains the consistent lock order.
- **F5** (gap), RJ:47 and RJ:76.
  - The unsourced "clocks must agree to the second" sentence became: "skew does not make one tick run twice; it decides which replica wins (the one ahead), moves the work by up to the skew, and around a replica start two runs can come closer than the period" ✅[^review].
  - The Costs cell "clock skew matters for short periods" became "…which under clock skew is the replica whose clock is ahead" ✅[^review].
  - The `[^review]` entry (RJ:92) says the skew was simulated by shifting `Date.now()`, and that the machine was shared.
- **F7** (nit; the text was wrong because an unparsable expression is not silent), RJ:71. The case now reads "silently stopped or runs at the wrong time (crash, or a typo that still parses, such as `0 0 22 * * *` written for 02:00)". It adds "an expression that does not parse … fails to start with a `CronError`" ✅[^review].
- **F8** (nit; misleading and unsourced), RJ:79 (BullMQ row).
  - Gains: "One delayed job at a time per scheduler, however many workers run; retries from the job template's settings" ✅[^bullmq-schedulers].
  - Costs adds: "when workers are busy, jobs come less often than the interval" ✅[^bullmq-schedulers].
  - Added the reference `[^bullmq-schedulers]` (BullMQ Job Schedulers, Rank 1) at RJ:101.
- **F10** (nit; the claim cited `[^lab]`, which did not test it), DD:21. The TL;DR now reads "write and commit ✅[^lab], and publish side effects after the commit from an outbox ✅[^docs-outbox]".
- **F12** (nit; it defined a known pattern's name with a different meaning), DD:47. The glossary entry now starts "in this doc, …". It adds Fowler's definition ✅[^fowler-uow] and a new reference at DD:180: martinfowler.com/eaaCatalog/unitOfWork.html, Rank 3, the same rank as V's rule for Fowler's companion site refactoring.com. No rule covers martinfowler.com.
- **F13** (nit; the code would not compile), TX:36. Added `constructor(private readonly ds: DataSource) {}`.
- **F14** (nit; wrong title), DD:171. The reference title "Outbox" is now "Transactional outbox".
- **F15** (nit; broken diagram), DD:34. The line is now `│  singletons (A, B share)  │     │  singletons (own copies)  │`, which fits the 27-character box.
- **Cross-item 2** (nit; one race outcome stated as fixed), DD:156. The cell now reads: "across two, about half the increments were lost (101 of 200 survived in the lab run; the count varies by run)" ✅[^lab][^review]. The lab number stays 101, the same as the nest-concurrency edits in `concurrency-model.md` and `choosing-a-concurrency-guard.md`, which keep 101 and add "varies by run".
  - The `[^review]` entry (DD:164) records only the re-run values seen in saved outputs: 106 (nest-sync rebuild, forked Node.js processes, `node:24.22.1-alpine`) and 111, 112 and 101 (nest-concurrency rebuild, forked Nest contexts, `node:24.22.1-bookworm-slim` sha256:be8204d4…).
  - The values 112, 123 and 104 from the cross-item's first session are not in any saved output file, so they were not cited.
- **Re-run records.** Each doc gets a local `[^review]` References entry with what ran, the images and digests, "Windows 11 x64 host (shared machine), Docker linux/amd64, Intel i7-10750H", the date 2026-12-02 and the results. No local path is cited.
- **Front matter and counts.**
  - All three docs: `last-updated` and `last-verified` are now 2026-12-02.
  - DD: the five `synthesized-into … on:` dates are now 2026-12-02, so the DD-4 staleness rule does not warn. The derived docs agree with the changed DD content: TX and RJ were fixed here; `choosing-a-concurrency-guard.md:60` already sorts by identifier and keeps 101 with "varies by run"; `request-context-and-async-local-storage.md` is not touched by these changes.
  - Verification status: TX 34 → 37 ✅, RJ 26 → 36 ✅, 0 ⚠️ in both.

## Not applied
- **F2 follow-up** (add the same non-static-provider case to RJ): a scope addition. RJ's sentence "runs every job in every process" is still true for every registered job.
- **F6** (gap; the probe sources and outputs are not in the repository): the fix means committing them under `research/nestjs/…`. The fix brief forbids editing `research/`, and the `[^lab]` entries point at `lab-setup.md`, which belongs to another group. This review's own probes are recorded per doc in `[^review]` instead.
- **F9** (nit, RJ:46, jobs stop after `onModuleDestroy()`): the sentence is correct, so this is an addition (scope).
- **F11** (nit, Related links to `postgresql/advisory-locks.md` and `postgresql/transactions-and-isolation-deep-dive.md`): no text is wrong; adding Related links is scope.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`. All five warnings were there before (KD-6 and DD-4 in `ai-agents/`, `documentation/` and `software-design/`); none is in these three files.

Note: every Edit triggered the agent-config project's PostToolUse hook (`scripts/claude-doc-hook.sh`), which failed with no stderr because Git Bash is blocked on this machine. The edits were applied, as Grep and the validator run confirmed.

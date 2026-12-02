# Verify: nest-fundamentals fixes (PR #44, branch kb/nestjs), Windows pass, 2026-12-02

Worktree `D:\Company\ak-wt\pr44-nestjs`. Scope: only the lines the fix pass changed in the seven owned files
(`git diff` per file: 69 added and 53 removed lines in `fundamentals/index.md`, `injection-scopes.md`,
`lifecycle-events.md`, `modules-and-dependency-injection.md`, `request-pipeline/request-lifecycle.md` and
`validation-and-errors.md`; `request-pipeline/index.md` has no diff). No git command that changes state.

Result: 5 problems found, 5 fixed (all in the owned files). Every other changed claim checked out.

## How it was checked
- Sources downloaded to `D:\Company\labs-windows\review\work-nest-fundamentals-verify\fetch\`:
  - nest `v12.6.3`: `nest-application-context.ts`, `nest-application.ts`, `nest-application-options.interface.ts`,
    `express-adapter.ts`, `injector.ts`, `scanner.ts`, `router-exception-filters.ts`, the guards, pipes and
    interceptors context creators, `base-exception-filter.ts`, `validation.pipe.ts`, `nest-factory.ts`,
    `exceptions-zone.ts`.
  - `@nestjs/schedule` `12.0.4` `lib/schedule.explorer.ts`. The npm registry lists 12.0.4 with peers `^11 || ^12`.
  - class-transformer `v0.5.1` README.
  - Node.js `v24.22.1` `doc/api/process.md`.
  - docs.nestjs.com at `ec4a9e1cd35e2f5fb46cd86f4851eaffd1f66fdb` (2026-11-30): `provider-scopes.md`,
    `module-reference.md`, `faq/errors.md`, `migration.md`, `exception-filters.md`, `application/validation.md`,
    `nav-items.ts`, `fundamentals.routes.ts`, `faq.routes.ts`.
- My own re-run in a separate lab (`...\work-nest-fundamentals-verify\lab\`; the fixer's probes plus three new probes:
  `v-scopes`, `v-nested`, `v-cron`). Setup:
  - Image: `node:24.22.1-alpine` (`sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`).
  - Machine: Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H.
  - Container `kbrevw-nest-fundamentals-verify` (`--rm`, gone).
  - Printed versions: Node.js v24.22.1, core/common/platform-express 12.6.3, @nestjs/schedule 12.0.4,
    class-validator 0.15.1, class-transformer 0.5.1, TypeScript 6.0.3, pg 8.23.1.
  - Raw outputs: `lab\out\`.

## Problems found and fixed
1. **✅ not earned for a mechanism (gap).** `lifecycle-events.md:52`: "new requests get `503 Service Unavailable`
   from `beforeClose()` on". The cited sources do not show that moment. `[^src-options]` says only "during the
   shutdown process", and `[^src-app]` only says that `prepareClose()` calls `beforeClose()`. Added `[^src-express]`
   (`express-adapter.ts` v12.6.3: `beforeClose()` sets `isShuttingDown` at :371; the `return503OnClosing` middleware
   answers 503 when it is set at :483-487). Count unchanged.
2. **Backs line misstated the order (nit, wrong).** `lifecycle-events.md:99` `[^src-context]` said "including
   `prepareClose()` first". In `runShutdownSequence()` (:312-313), the wait for a running initialization comes first.
   It now reads "the wait for a running initialization, then `prepareClose()` before the destroy hooks".
3. **Wording broader than its source (nit).** `injection-scopes.md:73`: "the page says only that the request is
   accessed differently". `provider-scopes.md:156` also mentions microservice message handlers, for the
   `AsyncLocalStorage` alternative. It now reads "the page says the request is accessed differently but names no
   token", which is what `:98` and `:219` show. Count unchanged.
4. **✅ not earned for two of four kinds (gap).** `request-lifecycle.md:47`: "A request-scoped or transient `APP_*`
   provider goes into a separate list that Nest appends after the static global list" was backed by
   `[^src-scanner][^src-filters]`, and by the re-run for guards only. Added three references:
   - `[^src-guards]`: `guards-context-creator.ts:148` `globalGuards.concat(scopedGuards)`
   - `[^src-interceptors]`: `:147`
   - `[^src-pipes]`: `:139`

   Count unchanged.
5. **Condition broader than the source (nit).** `validation-and-errors.md:75`: "a `statusCode` from 400 to 599 and a
   `message`". `isHttpError()` (`base-exception-filter.ts:118-125`) requires `typeof message === 'string'` and
   `message !== ''`. It now says "a non-empty `message`", matching How it works 7.

## Changed claims confirmed (no edit needed)
- **F1** (`lifecycle-events.md:63`): `injector.ts:272-275` and `:498` set the level from dependencies in any module.
  The re-run printed `OrderRepo=L2 OrderService=L3 OrderController=L4` and `DbPool=L1 Clock=L1`.
- **F3, F10** (`:53`): Node.js `process.md:756-759`: 128 + signal number; a listener removes the default.
  - `unsubscribeFromProcessSignals()` runs at the end of the sequence, and `process.kill()` comes after it
    (`:318`, `:427`).
  - Extra listener: the probe ran twice and was still running 3 s later.
  - No-hooks child: the parent saw `code=null signal=SIGTERM`, and `sh` reported exit status `143`.
  - `[^lab]` already records `null`/`SIGTERM` (Worked example, line 69).
- **F4** (`:52`, `:85`): `runShutdownSequence()` order (:312-317); `prepareClose()` → `beforeClose()`
  (`nest-application.ts:103-104`); options JSDoc: "while allowing existing in-flight requests to complete", `@default
  false`. Re-run: `200 {"ok":true}` / `503 Service Unavailable`.
- **F9**: the `receivedSignal` guard (:411-416) ignores a second signal, and `shutdownPromise ??=` (:299) shares one
  sequence between `close()` and a signal.
- **F15, F14**: the two Mental model blocks, copied verbatim from the docs into files, pass `tsc --noEmit` (exit 0).
  The lifecycle block was checked with the real `pg` 8.23.1 `Pool` types, not a stub.
- **F7** (`injection-scopes.md:71`): `ExceptionsZone` `DEFAULT_TEARDOWN = () => process.exit(1)`, and the app
  proxy uses `rethrow` only when `abortOnError === false` (`nest-factory.ts:346-348`).
  - Default options: Nest logged `InvalidClassScopeException`, then `exit event, code=1`, and the `catch` never ran.
  - `abortOnError: false`: the call was caught.
  - `REQUEST` was `undefined` with a manual context id, and `{"marker":"my-req"}` after
    `registerRequestByContextId()`. This matches `module-reference.md:163-169`.
- **F11**: `injector.ts:451-457` returns `parentInquirer.instance`. Re-run: `typeof=object`, not the class,
  `instanceof` true, not the `app.get()` object, `constructor.name=InvoiceService`. The object has no own keys, and
  `app.get()`'s has `log`.
- **F12**: `provider-scopes.md:98` names `CONTEXT` for GraphQL only.
- **Cross-item 1**: `schedule.explorer.ts:39-42`, `:127-146`. Re-run: three `WARN [Scheduler] Cannot register cron
  job "Jobs@everySecond" …` / `interval` / `timeout` lines, `Jobs runs=0` in 2.5 s, and a static provider's interval
  ran 12 times.
- **F6, F13, cross-item 2** (`modules-and-dependency-injection.md`):
  - F6: case 4b re-ran identically (`A2Service.b keys=[] … === B2_SERVICE: false`).
  - F13: `faq/errors.md` has "Cannot resolve dependency" (:5, "most common error message" :9) and "Circular
    dependency" (:81).
  - Cross-item 2: the causes at :25 and :46-48, and the migration guide at :205-207. `/faq/common-errors` →
    `ErrorsComponent` (`faq.routes.ts:52`).
  - KB-13: "forwardRef() cannot fix it" is kept in a more precise form, and the factory-called-once Why is kept.
- **F2** (`request-lifecycle.md:16`, `:47`, `:72`):
  - Source: `scanner.ts:757-765`; `router-exception-filters.ts:59-61` (static context: static filters only),
    `:80`, `:84-97`.
  - Re-run, scoped guard: `guard (useGlobalGuards) | guard (APP_GUARD)`.
  - Re-run, scoped filter: a plain-controller error went to `filter (global, APP_FILTER)`; a middleware error went to
    `useGlobalFilters` in both runs.
- **F5, F16, F17, F8** (`validation-and-errors.md`):
  - F5: `isHttpError()` covers http-errors, `FastifyError`/`FST_ERR_VALIDATION`, and plain 400–599 objects.
    `getHttpErrorMessage()` covers `expose === false`, and the docs hint is at `exception-filters.md:18`.
    Re-run: `418` for the plain object, `500` for an `Error` with `statusCode = 409`.
  - F16: `validation.pipe.ts:394`.
  - F17: re-run `["page must not be less than 1","page must be an integer number"]`.
  - F8: the Validation page has no `ValidateNested`/`@Type`, so removing "nested validation" from Backs is correct.
    The class-transformer README "Working with nested objects" says `@Type` names the nested type.
  - The fixer's nested re-run ran with `whitelist`, which strips an undecorated `lines`. My `v-nested` also ran
    `ValidationPipe()` and an `@IsArray()`-only `lines`. All four cases returned only `customer must be a string`, so
    "Nested rules do not run" holds.
- **F18** (`fundamentals/index.md:20`): `nav-items.ts` lists `Custom providers` first under Fundamentals.
  `fundamentals.routes.ts` redirects the section root to `custom-providers` (title `Custom providers`).
- **Front matter**: no new keys; dates are 2026-12-02. Each `applies-to` addition has evidence: the Linux re-run, and
  `@nestjs/schedule 12.0.4`.
- **KB-13**: each of the 53 removed lines is either wrong, or kept in a longer or corrected form.
- **Counts** (body markers, status line excluded), before and after my edits: injection-scopes 38 ✅, lifecycle-events
  40, modules 32, request-lifecycle 37, validation-and-errors 40, all 0 ⚠️. Each status line matches. Every footnote
  marker has a reference entry, and every entry is used.
- **KB-2**: the added lines have no personal names, handles, `C:\Users\<name>` or other local paths, and no temp path
  is cited.

## Caveats
- The `[^rerun]` entries record the fixer's run. My run reproduced every recorded result, so the entries were left
  unchanged.
- The 503 behaviour is backed for the Express adapter, which is the only adapter in this doc's `applies-to`. Fastify
  was not checked.
- Every PostToolUse hook on an edit or write printed "blocking error" with no output, but each edit was saved.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` (worktree root):
`knowledge validate: 698 docs, 66 deep dives, 190 indexes (legacy docs skipped) — 2026-12-02` → `PASS (5 warning(s))`.
All five warnings (KD-6, DD-4) are outside the owned files.

# Review report: nest-fundamentals (PR #44, kb/nestjs), Windows review 2026-12-02

Files reviewed, every line: `knowledge/nestjs/fundamentals/index.md`, `fundamentals/injection-scopes.md`,
`fundamentals/lifecycle-events.md`, `fundamentals/modules-and-dependency-injection.md`, `request-pipeline/index.md`,
`request-pipeline/request-lifecycle.md`, `request-pipeline/validation-and-errors.md` (worktree `D:\Company\ak-wt\pr44-nestjs`).

Lab: `D:\Company\labs-windows\review\work-nest-fundamentals\`. Image `node:24.22.1-alpine`,
digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`. Packages pinned as the docs name:
`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `@nestjs/platform-fastify` 12.6.3, `reflect-metadata` 0.2.2,
`rxjs` 7.8.2, `class-validator` 0.15.1, `class-transformer` 0.5.1, `zod` 4.6.7, `typescript` 6.0.3, `@types/node` 24.19.4;
`tsconfig.json` copied from `nestjs/lab-setup.md` step 2 (plus `"include": ["src"]`). The original probe sources are not in
the repo, so every probe below was rewritten from the docs' descriptions. Every run used
`docker run --rm --name kbrevw-nest-fundamentals-<x> -v D:\Company\labs-windows\review\work-nest-fundamentals:/lab -w /lab node:24.22.1-alpine sh -c "npx tsc -p tsconfig.json && node dist/<probe>.js"`.
Source checked at tag v12.6.3 (raw files from `raw.githubusercontent.com/nestjs/nest/v12.6.3/...`, and the compiled
12.6.3 packages from npm).

Counts: 1 error, 7 gaps, 10 nits.

## Findings (most severe first)

### F1 — `fundamentals/lifecycle-events.md:59` — error — confidence high
- **Claim:** "| 198 → 261 ms | `OrderRepo`, then `OrderService`, then `OrderController`, 21 ms apart | Levels 1, 2, 3 of `OrdersModule`, one after another |"
- **What is true:** the hierarchy level counts dependencies in other modules too. `OrderRepo` depends on `DbPool` (level 1 in
  `CoreModule`), so it is level 2; `OrderService` is 3 and `OrderController` is 4. The order the doc shows is right; the
  level numbers are not.
- **Evidence:** `injector.ts` v12.6.3: `wrapper.hierarchyLevel = Math.max(depth, propertiesDepth) + 1`, where `depth` is
  the highest `hierarchyLevel` of the resolved constructor parameters, whatever module they come from. Re-run
  `node dist/lifecycle/probe-lifecycle.js` printed the container's levels:
  `module OrdersModule distance=2 OrderRepo=L2 OrderService=L3 OrderController=L4` and
  `module CoreModule distance=3 DbPool=L1 Clock=L1`.
- **Suggested fix:** "| 198 → 261 ms | `OrderRepo`, then `OrderService`, then `OrderController`, 21 ms apart | Levels 2, 3, 4: a level counts dependencies in any module, and `OrderRepo` sits one above `DbPool` (level 1) |"

### F2 — `request-pipeline/request-lifecycle.md:47` (also `:16` TL;DR and `:72` Edge cases) — gap — confidence high
- **Claim:** "`APP_*` providers are added to the application's global list while `NestFactory.create()` scans the modules; `useGlobal*()` appends to the same list when you call it, after `create()`"; TL;DR "because both go into one list in registration order"; Edge cases "The `useGlobalFilters()` one wins when registered later".
- **What is true:** this holds only for singleton (default-scope) `APP_*` providers. A request-scoped or transient `APP_*`
  provider goes into a separate list (`globalRequestGuards`, `globalRequestFilters`, ...) that is appended after the whole
  static list on each request. So a request-scoped `APP_GUARD` runs after the `useGlobalGuards()` guard, a request-scoped
  `APP_FILTER` is tried before the `useGlobalFilters()` filter for controller errors, and it is not applied at all to
  errors thrown in middleware.
- **Evidence:** `scanner.ts` v12.6.3 `applyApplicationProviders()`: `if (this.isRequestOrTransient(scope!)) { ... return applyRequestProvidersMap[type](instanceWrapper); }`, which calls `addGlobalRequestGuard` / `addGlobalRequestFilter`;
  `router-exception-filters.ts` `getGlobalMetadata()`: `return globalFilters.concat(scopedFilters)`, and for the static
  context (middleware) it returns `globalFilters` only and warns "Global exception filters (APP_FILTER) with request or
  transient scope are not applied to exceptions thrown outside of controllers, e.g. in middleware ...". Re-run:
  `SCOPED_APP_GUARD=1 node dist/pipeline/probe-pipeline-order.js express` →
  `middleware (global, app.use) | middleware (module-bound) | guard (useGlobalGuards) | guard (APP_GUARD) | guard (controller) | guard (route) | ...`
  (singleton run: `guard (APP_GUARD) | guard (useGlobalGuards)`).
  `SCOPED_APP_FILTER=1`, route without its own filters: `fail=plain handler -> 403 {"filter":"filter (global, APP_FILTER)",...}`
  (singleton run: `{"filter":"filter (global, useGlobalFilters)",...}`); middleware error in both runs:
  `{"filter":"filter (global, useGlobalFilters)",...}`.
- **Suggested fix:** How it works 3: "Singleton `APP_*` providers are added to the application's global list while `NestFactory.create()` builds the modules, and `useGlobal*()` appends to the same list when you call it, after `create()`, so in the lab every singleton `APP_*` component ran before its `useGlobal*()` counterpart. A request-scoped or transient `APP_*` provider goes into a separate list that Nest appends after the static list on each request: it runs after the `useGlobal*()` components, a scoped `APP_FILTER` is tried before them, and a scoped `APP_FILTER` never sees errors thrown in middleware." TL;DR: replace "because both go into one list in registration order" with "because singleton `APP_*` providers and `useGlobal*()` share one list in registration order (a request-scoped `APP_*` provider runs after them)". Edge cases row: "The `useGlobalFilters()` one wins when registered later and the `APP_FILTER` is a singleton; a request-scoped `APP_FILTER` wins for controller errors and is skipped for middleware errors".

### F3 — `fundamentals/lifecycle-events.md:49` — gap — confidence high
- **Claim:** "The re-sent signal finds no listener (Nest removed them), so Node.js's default handling ends the process".
- **What is true:** Nest removes only its own listeners. If anything else in the process still listens to that signal
  (another library, a second Nest app in tests) the default handling stays off, and if anything keeps the event loop alive
  the process keeps running after the shutdown hooks.
- **Evidence:** Node.js v24 docs, Signal events: "If one of these signals has a listener installed, its default behavior
  will be removed." `nest-application-context.ts` `unsubscribeFromProcessSignals()` removes only the entries of
  `this.shutdownCleanupRefs`. Re-run `node dist/lifecycle/probe-extra-listener.js` (child adds one extra `SIGTERM` listener
  and a `setInterval`, then `enableShutdownHooks()` and `process.kill(process.pid, 'SIGTERM')`):
  `child: Pool.onApplicationShutdown(SIGTERM)`, `child: another library's SIGTERM listener ran` (twice),
  `parent: child still running 3 s after SIGTERM; killing it`.
- **Suggested fix:** "When no other listener for that signal is left (Nest removes only its own), the re-sent signal ends the process through Node.js's default handling; if another library still listens to it and something keeps the event loop alive, the process keeps running after the hooks."

### F4 — `fundamentals/lifecycle-events.md:48` (and Takeaway `:81`) — gap — confidence high
- **Claim:** "On `close()` or a signal, the context waits for a still-running initialization, then runs `onModuleDestroy()` for all modules, `beforeApplicationShutdown(signal)`, closes the servers (`dispose()`), and runs `onApplicationShutdown(signal)`"; Takeaway "stop accepting work in `beforeApplicationShutdown()`".
- **What is true:** a step is missing. Before any hook, `close()` calls `prepareClose()`, which calls the HTTP adapter's
  `beforeClose()`. With the v12 application option `return503OnClosing: true`, new requests get `503 Service Unavailable`
  (with `Connection: close`) from that point, while in-flight requests finish. Without it the server keeps answering
  normally through `onModuleDestroy()` and `beforeApplicationShutdown()`.
- **Evidence:** `nest-application-context.ts` v12.6.3 `runShutdownSequence()`: `await this.initializationPromise?.catch(...); await this.prepareClose(); await this.callDestroyHook(); ...`;
  `nest-application.ts` `prepareClose()` calls `this.httpAdapter.beforeClose?.()`; `express-adapter.js` with
  `options?.return503OnClosing` answers `res.status(503).send('Service Unavailable')` once `isShuttingDown`;
  `nest-application-options.interface.d.ts` 12.6.3: "Whether to return 503 Service Unavailable for new requests during the
  shutdown process, while allowing existing in-flight requests to complete. @default false". Re-run
  `node dist/lifecycle/probe-503.js` (request sent 100 ms into `close()`, during a 500 ms `onModuleDestroy`):
  `return503OnClosing=false: ... -> 200 {"ok":true}` and `return503OnClosing=true: ... -> 503 Service Unavailable`.
- **Suggested fix:** How it works 4: "On `close()` or a signal, the context waits for a still-running initialization, calls the HTTP adapter's `beforeClose()` (with the application option `return503OnClosing: true`, new requests get `503` from here on), runs `onModuleDestroy()` for all modules, `beforeApplicationShutdown(signal)`, closes the servers (`dispose()`), and runs `onApplicationShutdown(signal)`." Takeaway: "Release resources in `onApplicationShutdown()`, which runs after the HTTP server is closed; to refuse new requests during the earlier hooks, create the app with `return503OnClosing: true`."

### F5 — `request-pipeline/validation-and-errors.md:43` (also `:16` TL;DR and `:74` Edge cases) — gap — confidence high
- **Claim:** "The built-in global filter handles `HttpException` and its subclasses; anything else becomes `{"statusCode":500,"message":"Internal server error"}`"; TL;DR "answers any non-HTTP error with a fixed `500` body that hides the message".
- **What is true:** errors shaped like HTTP errors are not turned into the generic 500: a `FastifyError` (or
  `FST_ERR_VALIDATION`), an `http-errors` error (boolean `expose`, `status === statusCode`), and a non-`Error` object with
  an integer `statusCode` from 400 to 599 and a non-empty `message` keep their status, and their message is sent unless
  `expose` is `false`. A plain `Error`, even with a `statusCode` field, still gets the generic 500.
- **Evidence:** `base-exception-filter.ts` v12.6.3 `handleUnknownError()`: `const body = this.isHttpError(exception) ? { statusCode: exception.statusCode, message: this.getHttpErrorMessage(exception) } : { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, ... }`, and `isHttpError()` lists the three shapes above. Re-run `node dist/validation/probe-unknown-errors.js`:
  `POST /plain-object -> 418 {"statusCode":418,"message":"db host 10.0.0.5 refused"}`,
  `POST /error-with-status -> 500 {"statusCode":500,"message":"Internal server error"}`.
- **Suggested fix:** How it works 7: "The built-in global filter handles `HttpException` and its subclasses. Any other `Error` becomes `{"statusCode":500,"message":"Internal server error"}`; errors shaped like HTTP errors (a `FastifyError`, an `http-errors` error, or a non-`Error` object with a `statusCode` from 400 to 599 and a `message`) keep their status and, unless `expose` is `false`, their message." Edge cases row: "| A non-HTTP `Error` | Fixed `500` body; the message is not sent | ... |" plus a row "| A thrown plain object with `statusCode` and `message` | Sent with that status and message | The filter treats it as an HTTP error |".

### F6 — `fundamentals/modules-and-dependency-injection.md:76` — gap — confidence high
- **Claim:** "| Cycle through a factory provider | `CircularDependencyException`, and `forwardRef()` cannot fix it ✅[^lab] |".
- **What is true:** the lab case behind this row (Worked example row 4) has no `forwardRef()`. With `forwardRef()` on both
  sides the exception disappears and startup succeeds, but the class receives an empty placeholder object instead of the
  factory's result. So `forwardRef()` does not fix the cycle, and it hides it.
- **Evidence:** re-run `node dist/di/probe-di.js`, case 4b (`A2Service` injects `@Inject(forwardRef(() => 'B2_SERVICE'))`; the factory has `inject: [forwardRef(() => A2Service)]`):
  `[4b factory cycle with forwardRef] created` and
  `A2Service.b keys=[] typeof object; B2_SERVICE keys=["a"]; A2Service.b === B2_SERVICE: false; B2_SERVICE.a === A2Service: true`.
- **Suggested fix:** "| Cycle through a factory provider | `CircularDependencyException` ✅[^lab]. Adding `forwardRef()` on both sides removes the error but not the cycle: the class then receives an empty placeholder object instead of the factory's result ✅[^lab] | A factory function cannot be called more than once ✅[^lab] |"

### F7 — `fundamentals/injection-scopes.md:71` — gap — confidence medium
- **Claim:** "`app.get()` cannot return it, `ModuleRef.resolve()` with a context id can ✅[^docs-moduleref]".
- **What is true:** `app.get()` throws `InvalidClassScopeException`, but with the default `abortOnError: true` Nest's
  application proxy catches it and calls `process.exit(1)`, so a `try/catch` around `app.get()` never runs. The cited
  Module reference page covers `moduleRef.get()`, not `app.get()`. Also, in a sub-tree from `ContextIdFactory.create()`
  an injected `REQUEST` is `undefined`.
- **Evidence:** `errors/exceptions-zone.js` 12.6.3: `const DEFAULT_TEARDOWN = () => process.exit(1);`; `nest-factory.js`
  `createExceptionZone()` uses `rethrow` only when `abortOnError === false`. Re-run `node dist/scopes/probe-scopes.js`: with
  default options the process ended with exit code 1 at the `app.get(UnitOfWork)` line inside `try/catch` and printed
  nothing more; with `abortOnError: false`:
  `D: app.get(UnitOfWork) -> InvalidClassScopeException: UnitOfWork is marked as a scoped provider. Request and transient-scoped providers can't be used in combination with "get()" method. Please, use "resolve()" instead.`,
  `D: moduleRef.resolve(UnitOfWork, contextId) twice -> same instance: true`,
  `D: NeedsRequest.req with a manual context id: undefined`. Module reference page: manually created context ids
  "represent DI sub-trees in which the `REQUEST` provider is `undefined`".
- **Suggested fix:** "No HTTP request exists to build it from. `app.get()` throws `InvalidClassScopeException`, and with the default `abortOnError: true` Nest exits the process instead of letting you catch it ✅[^lab]; `ModuleRef.resolve()` with a context id returns an instance, in which `REQUEST` is `undefined` unless you register one with `registerRequestByContextId()` ✅[^docs-moduleref]"

### F8 — `request-pipeline/validation-and-errors.md:70`, `:94`, `:97` — gap — confidence high
- **Claim:** Edge cases: "class-validator validates a nested object only with `@ValidateNested()`, and only when the value is an instance of a class, which `@Type(() => LineDto)` makes class-transformer build ✅[^cv-readme]"; References: `[^docs-validation]` "Backs: ... nested validation".
- **What is true:** the class-validator README backs the first half only; it does not mention `@Type`. The NestJS
  Validation page does not cover nested validation, `@ValidateNested` or `@Type` at all.
- **Evidence:** class-validator README v0.15.1, "Validating nested objects": "Please note that nested object _must_ be an
  instance of a class, otherwise `@ValidateNested` won't know what class is target of validation."; no `@Type` anywhere in
  the README. https://docs.nestjs.com/application/validation (read 2026-12-02): no `@ValidateNested`, nested DTO or `@Type()`
  text. The behaviour itself holds: re-run `POST /nonested` (no `@ValidateNested`/`@Type`) with `lines.0.qty = 0` →
  `400 {"message":["customer must be a string"],...}` (the nested rule did not run); with them →
  `"lines.0.qty must not be less than 1"`.
- **Suggested fix:** Edge cases Why: "class-validator validates a nested object only with `@ValidateNested()` and only when the value is an instance of a class ✅[^cv-readme]; `@Type(() => LineDto)` makes class-transformer build that instance ✅[^lab]". References `[^docs-validation]`: drop "nested validation" from Backs.

### F9 — `fundamentals/lifecycle-events.md:48` — nit — confidence high
- **Claim:** "a second signal during shutdown waits for the same sequence instead of starting another ✅[^src-context]".
- **What is true:** a second signal during a signal-triggered shutdown is ignored: its handler returns at once because
  `receivedSignal` is set. Awaiting the same promise applies to a signal that arrives during an explicit `close()` (or
  `close()` during a signal shutdown). The effect the doc describes (no second sequence) holds.
- **Evidence:** `nest-application-context.ts` `listenToShutdownSignals()`: `if (this.receivedSignal) { // Another signal's handler is already shutting down ... return; }`; `shutdown()`: `this.shutdownPromise ??= this.runShutdownSequence(signal)`. Re-run child `double` (second `SIGTERM` 50 ms in, 300 ms per `onModuleDestroy`): `destroy hooks called: 8` (once each), `child double exit code=null signal=SIGTERM`.
- **Suggested fix:** "a second signal during a signal-triggered shutdown is ignored, and a signal that arrives during an explicit `close()` awaits the same sequence instead of starting another ✅[^src-context]".

### F10 — `fundamentals/lifecycle-events.md:49` — nit — confidence medium
- **Claim:** "on non-Windows platforms the default for `SIGTERM` and `SIGINT` exits with code 128 + signal number" next to the lab line (`:65`) "the child process ended with exit code `null` and signal `SIGTERM`".
- **What is true:** both hold, from different observers: a parent using `child_process` sees code `null` and signal
  `SIGTERM`; a shell reports 143 (128 + 15). The doc leaves the reader to reconcile them.
- **Evidence:** Node.js v24 Signal events: "reset the terminal mode before exiting with code `128 + signal number`". Re-run
  `node dist/lifecycle/probe-nohooks.js` → `parent sees exit code=null signal=SIGTERM`; same child run from `sh` →
  `shell exit status: 143`.
- **Suggested fix:** "on non-Windows platforms the default for `SIGTERM` and `SIGINT` ends the process by that signal (a parent process sees signal `SIGTERM` and exit code `null`; a shell shows 128 + signal number, 143 for `SIGTERM`), and installing a listener removes that default ✅[^node-signals]".

### F11 — `fundamentals/injection-scopes.md:41` — nit — confidence high
- **Claim:** "Injecting `INQUIRER` into a transient provider gives the class it is being built for".
- **What is true:** it gives the instance being built (the consumer object); its `constructor.name` names the class.
- **Evidence:** `injector.ts` v12.6.3 `resolveConstructorParams()`: `if (this.isInquirer(param, parentInquirer)) { ... return parentInquirer && parentInquirer.instance; }`. Re-run: `@Inject(INQUIRER) parent: object`, `parent.constructor.name` → `owner=InvoiceService` (a class would give `Function`).
- **Suggested fix:** "Injecting `INQUIRER` into a transient provider gives the instance it is being built for (its `constructor.name` names the class), for example to name a logger after its owner ✅[^docs-scopes]."

### F12 — `fundamentals/injection-scopes.md:73` — nit — confidence medium
- **Claim:** "| Microservice or GraphQL handlers | Inject `CONTEXT` instead of `REQUEST` in GraphQL ✅[^docs-scopes] |".
- **What is true:** the row's case names microservices but gives no answer for them; the Injection scopes page names no
  token for microservices, only that the request is accessed "slightly differently".
- **Evidence:** https://docs.nestjs.com/fundamentals/injection-scopes, Request provider section (read 2026-12-02).
- **Suggested fix:** "| GraphQL handlers | Inject `CONTEXT` instead of `REQUEST` ✅[^docs-scopes] | The GraphQL context, not the HTTP request, is the per-request object ✅[^docs-scopes] |"

### F13 — `fundamentals/modules-and-dependency-injection.md:16` (and Takeaway `:89`) — nit — confidence medium
- **Claim:** "Most startup errors are a missing export or import (`UnknownDependenciesException`) or a dependency cycle (`CircularDependencyException`) ✅[^lab]".
- **What is true:** the lab shows these two errors occur; it cannot show they are "most" startup errors. The same message
  also covers a provider missing from `providers`, or an `undefined` parameter type (missing decorator metadata, a barrel
  cycle), which the message's own "Potential solutions" list.
- **Evidence:** re-run case 1 printed the three "Potential solutions", the first being "Is CheckoutModule a valid NestJS module?".
- **Suggested fix:** "Two common startup errors are a missing export or import (`UnknownDependenciesException`) and a dependency cycle (`CircularDependencyException`) ✅[^lab]."

### F14 — `fundamentals/modules-and-dependency-injection.md:31-41` — nit — confidence high
- **Claim:** the Mental model artifact declares `CheckoutModule` (whose `providers` lists `CheckoutService`) before `class CheckoutService`.
- **What is true:** pasted as one file, it does not compile, and transpiled without type-checking it would throw the
  load-time `ReferenceError` that Worked example row 6 warns about.
- **Evidence:** the block copied verbatim into `src/artifacts/other-artifacts.ts`, `npx tsc --noEmit` →
  `error TS2449: Class 'CheckoutService' used before its declaration.`
- **Suggested fix:** move `@Injectable() class CheckoutService {...}` above `CheckoutModule`, or head the block "three files: pricing.module.ts, checkout.service.ts, checkout.module.ts".

### F15 — `fundamentals/lifecycle-events.md:27-36` — nit — confidence high
- **Claim:** the Mental model artifact (`DbPool` with `this.connect()` / `this.end()`, and `main.ts` with top-level `await`).
- **What is true:** under the lab's own CommonJS build it does not compile: `connect` and `end` are not defined, and
  top-level `await` is not allowed in a CommonJS file.
- **Evidence:** verbatim copy in `src/artifacts/lifecycle-artifact.ts`, `npx tsc --noEmit` →
  `TS2339: Property 'connect' does not exist on type 'DbPool'`, `TS2339: Property 'end' ...`,
  `TS1309: The current file is a CommonJS module and cannot use 'await' at the top level.` (twice).
- **Suggested fix:** give `DbPool` a field (`private readonly pool = new Pool();` with `await this.pool.connect()` / `await this.pool.end()`) and wrap main.ts in `async function bootstrap() { ... } bootstrap();`.

### F16 — `request-pipeline/validation-and-errors.md:37` — nit — confidence high
- **Claim:** "`ValidationPipe` skips an argument whose declared type is `String`, `Boolean`, `Number`, `Array`, `Object`, `Buffer` or `Date`, or has no type ✅[^src-pipe]".
- **What is true:** it also skips arguments of custom parameter decorators unless `validateCustomDecorators: true`.
- **Evidence:** `validation.pipe.ts` v12.6.3 `toValidate()`: `if (type === 'custom' && !this.validateCustomDecorators) { return false; }`.
- **Suggested fix:** "`ValidationPipe` skips an argument whose declared type is `String`, `Boolean`, `Number`, `Array`, `Object`, `Buffer` or `Date`, or has no type, and an argument of a custom parameter decorator unless `validateCustomDecorators: true` ✅[^src-pipe]."

### F17 — `request-pipeline/validation-and-errors.md:56` — nit — confidence medium
- **Claim:** "`GET /orders?page=2` (`@Query() q: PageQuery`, `@IsInt() page`) | `400 …"page must be an integer number"`", while Edge cases `:72` says `page=abc` is "rejected by `@IsInt()` and `@Min(1)`".
- **What is true:** the two rows describe different `PageQuery` classes. With `@Min(1)` on `page` (as `:72` needs), the
  `page=2` response also lists `page must not be less than 1`, because the string `"2"` fails `@Min(1)` too.
- **Evidence:** re-run with `class PageQuery { @IsInt() @Min(1) page: number; }` and `{ whitelist: true, transform: true }`:
  `GET /orders?page=2 -> 400 {"message":["page must not be less than 1","page must be an integer number"],...}`.
- **Suggested fix:** "| `{ whitelist: true, transform: true }` | `GET /orders?page=2` (`@Query() q: PageQuery`, `@IsInt() @Min(1) page`) | `400` with `page must not be less than 1` and `page must be an integer number`: the DTO property stayed a string |"

### F18 — `fundamentals/index.md:20` — nit — confidence high
- **Claim:** "[NestJS documentation: Fundamentals](https://docs.nestjs.com/fundamentals/custom-providers)".
- **What is true:** the URL is the "Custom providers" page; the title does not match the page (checklist e).
- **Evidence:** the URL serves the Custom providers page (HTTP 200, 2026-12-02; its content is custom provider tokens,
  `useClass`, `useValue`, `useFactory`), not an overview of Fundamentals.
- **Suggested fix:** "- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living. Backs: subtopic scope (the first page of the Fundamentals section)."

## Cross-items

### For nest-overview — `knowledge/nestjs/best-practices.md:39` (NB-7)
- **Claim:** "`APP_*` ran before `useGlobal*()`; the later global filter won ✅[^lab]".
- **What is true:** holds only for singleton `APP_*` providers. A request-scoped or transient `APP_*` provider goes into a
  separate list appended after the static one: a scoped `APP_GUARD` ran after the `useGlobalGuards()` guard, and a scoped
  `APP_FILTER` caught a controller error ahead of the `useGlobalFilters()` filter and was skipped for middleware errors.
- **Evidence:** `scanner.ts` v12.6.3 `applyApplicationProviders()` (scoped providers go to `applyRequestProvidersMap`);
  `router-exception-filters.ts` `getGlobalMetadata()` (`globalFilters.concat(scopedFilters)`; static context returns
  `globalFilters` only). Lab: `SCOPED_APP_GUARD=1` → `guard (useGlobalGuards) | guard (APP_GUARD)`; `SCOPED_APP_FILTER=1` →
  `fail=plain handler -> 403 {"filter":"filter (global, APP_FILTER)",...}`.
- **Suggested fix:** evidence cell: "Singleton `APP_*` providers ran before `useGlobal*()` and the later global filter won ✅[^lab]; a request-scoped `APP_*` provider runs after them (`request-pipeline/request-lifecycle.md`)".

### For nest-overview — `knowledge/nestjs/lab-setup.md:125` (and the probe table `:90-102`)
- **Claim:** "The NestJS lab of 2026-12-01 ...; probes and outputs described in this doc." Every `[^lab]` in the
  `nestjs/` docs points here.
- **What is true:** the probe sources and their saved outputs are not in the repository: a search of the worktree (outside
  `node_modules`) finds `probe-di`, `probe-lifecycle`, `probe-pipeline-order`, `probe-validation`,
  `probe-uow-request-scoped`, `probe-request-context` only inside `knowledge/nestjs/*.md`. A reviewer must rewrite each
  probe from the prose, and timing claims (for example the 7-round CPU table) cannot be compared with a saved output.
- **Suggested fix:** commit the probes and outputs (for example under `research/nestjs/lab-2026-12-01/`) and cite that path, or add: "The probe sources and raw outputs are not published; each worked example states the setup needed to rebuild it."

## Checked and correct

Validator: `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` in `node:24.22.1-alpine` with the
worktree mounted read-only → `PASS (5 warning(s))`, none in my seven files. Verification counts match the ✅ markers in
the body (injection-scopes 32, lifecycle 34, modules 30, request-lifecycle 33, validation 34). All 27 cited URLs return
HTTP 200 (six GitHub URLs answered 503 at first and 200 on retry). Every `Related` path exists. No company names, hosts or
secrets (KB-2); each doc stands alone (KB-7); no copied blocks found (KB-8; the CPU numbers repeated in
`concurrency/request-context-and-async-local-storage.md` are a short summary with a link). Numbers match across docs
(25.4 / 57.6 / 30.2 µs, 2.27×, 1.19×).

### `fundamentals/modules-and-dependency-injection.md`
- Lab re-run `node dist/di/probe-di.js` (image above): match on all six rows. Row 1 message identical, including the
  three "Potential solutions" and the Common errors link; row 2 `same PriceCalculator in CartService and QuoteService: true`;
  row 3 `TAX_RATE resolves to 0.2` with no warning even with `logger: ['warn','error']`; row 4 message identical;
  row 5 `CService.d.c is the same CService: true` (classes in two files); row 6
  `ReferenceError: Cannot access 'BService' before initialization` at the emitted `__metadata("design:paramtypes", [BService])` line.
- `@Optional()` edge case: match. Subclass with its own constructor → `UnknownDependenciesException`; subclass without one →
  `SubNoCtor.dep = undefined` (created).
- Sources confirmed: Modules page (encapsulation, exports as public interface, re-export, singleton modules, `@Global()`
  registered once, helpers or database connections); Providers page (type annotation resolved from emitted metadata);
  Custom providers (string/symbol tokens, `@Inject()`); Circular dependency (both sides, indeterminate order, module
  `forwardRef`, barrel files, `Scope.REQUEST` cycles); Migration guide (`@Optional()` and the 12.1 adjustment);
  `module.ts` v12.6.3 (`_providers` is a `Map` keyed by token; `addCustomValue` calls `collection.set(providerToken, ...)`).

### `fundamentals/injection-scopes.md`
- Lab re-run `node dist/scopes/probe-scopes.js`: match. Bubbling: `{"UnitOfWork":5,"DocRepository":5,"SubmitService":5,"SubmitController":5}`
  for 5 concurrent requests, and an unrelated singleton built 0 times. `INQUIRER`: `id=1 owner=InvoiceService`,
  `id=2 owner=PaymentService`, `InvoiceService` still a singleton. Hooks: `ScopedWithInit constructed 3 times for 3 requests; onModuleInit ran 0 times`.
- CPU cost, `node dist/scopes/probe-cost.js` (4,000 requests at concurrency 20, 7 interleaved rounds, server forked):
  medians single 127.1 µs, scoped 273.6 µs, ALS 137.8 µs; ratios 2.15 and 1.08 against the doc's 2.27 and 1.19. Not
  compared: shared machine, x86-64. Direction matches. The doc's medians agree with its own round lists (sorted middle
  values 25, 58, 30) and its ratios (57.6 ÷ 25.4 = 2.27, 30.2 ÷ 25.4 = 1.19, +127%).
- Sources confirmed: Injection scopes page (three scopes, garbage collection after the request, `REQUEST` bubbles, transient
  does not, `REQUEST` and `CONTEXT`, `INQUIRER`, "strongly recommend" singleton, the ~5% hint, durable providers and that
  durability bubbles); Lifecycle Events ("not triggered for request-scoped classes"); Module reference (`resolve()` with a
  context id); Async Local Storage recipe ("inherently obscures the code flow"); `get-instances-grouped-by-hierarchy-level.ts`
  (`if (!wrapper.isDependencyTreeStatic()) continue;`).

### `fundamentals/lifecycle-events.md`
- Lab re-run `node dist/lifecycle/probe-lifecycle.js`: order match on every row (DbPool and Clock start together, module
  class after its providers, OrderRepo → OrderService → OrderController about 20 ms apart, OrdersModule then AppModule,
  eight bootstrap calls only after all inits; `close()` destroy order `AppModule(class), OrderController, OrderService, OrderRepo, OrdersModule(class), DbPool, Clock, CoreModule(class)`;
  `(undefined)` arguments). Absolute times not compared: shared machine, x86-64 (the runs start near 3,100 ms because
  module loading is slow here). Level numbers: mismatch, see F1.
- `SIGTERM` child: `exit code=null signal=SIGTERM`, no `exit` listener output; `useProcessExit: true`:
  `exit listener ran, code=0`, `exit code=0 signal=null`; rejected `onModuleInit` → `startup failed: OrderRepo init failed`;
  rejected `onModuleDestroy` → error logged, all 8 destroy hooks and later phases still ran; no `enableShutdownHooks()` →
  no hook output, `signal=SIGTERM`.
- Sources confirmed: Lifecycle Events page (distance order, global modules first, awaited per module, reverse shutdown,
  must enable listeners, too-many-listeners warning, Windows `SIGINT` works and `SIGTERM` never works); Migration guide
  ("Lifecycle hooks are now called by component hierarchy level"); `on-module-init.hook.ts` (ascending levels,
  `Promise.all`, module class last), `on-module-destroy.hook.ts` (descending, `Promise.allSettled`, `Logger.error`),
  `injector.ts` (level rule), `nest-application-context.ts` (init then bootstrap, all `ShutdownSignal` values by default,
  `process.kill(process.pid, signal)`, `useProcessExit` → `process.exit(0)`), `nest-application.ts` `dispose()` (socket
  module, microservices module, HTTP adapter, then connected microservices).

### `request-pipeline/request-lifecycle.md`
- Lab re-run `node dist/pipeline/probe-pipeline-order.js express` and `... fastify`: match on every row of the Worked
  example and the Artifact order, including Fastify's
  `500 {"filter":"filter (global, useGlobalFilters)","message":"res.code is not a function"}` with the filter run twice.
- Extra runs: an Express-style filter on Fastify fails inside the filter (`res.status(...).json is not a function`); a filter
  that answers through `getHttpAdapter().reply(...)` handles a middleware error on Fastify (`403 {"filter":...}`), which
  backs the `HttpAdapterHost` takeaway (`fastify-adapter.js` `reply()` wraps a native response).
- Sources confirmed: Request lifecycle FAQ (middleware order, global → controller → route, "globally bound" covers both
  forms, pipes last parameter first, interceptors first-in last-out and `catchError`, filters route → controller → global,
  one filter per exception, `try/catch` bypasses filters, middleware errors reach only global filters); HTTP adapters page
  (raw `req`/`res` in Fastify middleware, wrappers for guards, interceptors and filters); Exception filters page
  (`HttpAdapterHost`, `httpAdapter.reply`); `application-config.ts` (`useGlobal*()` concatenates, `addGlobal*()` pushes);
  `router-exception-filters.ts` (`filters.reverse()`); `nest-factory.js` (`applyApplicationProviders()` runs inside `create()`).

### `request-pipeline/validation-and-errors.md`
- Lab re-run `node dist/validation/probe-validation.js` (class-validator 0.15.1, class-transformer 0.5.1, zod 4.6.7): match on
  all 15 rows of the Worked example (the `page=2` row carries one more message because my `PageQuery` had `@Min(1)`, see
  F17), byte for byte where the doc quotes a body (list and grouped bodies, the
  `StandardSchemaValidationPipe` messages, `ParseIntPipe`, the `errorCode` body, the generic 500), plus Edge cases: interface
  body never validated (`{"customer":7,"x":1}` passed with `whitelist`), `page=abc` with implicit conversion → 400; `cause`
  not in the 409 body.
- Sources confirmed: Validation page (`whitelist`, `forbidNonWhitelisted`, `transform`, primitive conversion, params arrive
  as strings, `ParseIntPipe`/`ParseBoolPipe`, interfaces not validated, `errorFormat`, `z.object()` strips and
  `z.strictObject()` rejects, `StandardSchemaValidationPipe` default `transform: true`); Exception filters page (built-in
  filter, default 500 body, `errorCode` serialized, `cause` never serialized); Migration guide (`errorFormat`, `schema`
  option on `@Body()`/`@Query()`/`@Param()`/`@RawBody()`, `StandardSchemaValidationPipe`, `errorCode`, class-validator still
  supported with `ClassSerializerInterceptor`); `validation.pipe.ts` (skip list, `plainToInstance` then `validate`, return
  per option, named-parameter conversion, list vs grouped shapes); `standard-schema-validation.pipe.ts` (`transform = true`).

### `fundamentals/index.md`, `request-pipeline/index.md`
- Front matter, Docs rows (type and status match each doc), References and Related checked; only F18 found.

## Not checked
- The original probe sources and saved outputs: not in the repository, so the macOS arm64 numbers (the 155–309 ms
  timeline, the per-round µs values, the "Apple M2, load average 3.3–10.7" note) could not be compared with saved output;
  my probes are rebuilt from the docs' descriptions.
- Timing values on this machine: not compared (shared machine, x86-64); only direction and internal arithmetic checked.
- The pinned docs commit `ec4a9e1` of docs.nestjs.com: I read the live pages on 2026-12-02.
- Durable providers and `ContextIdStrategy` (docs only, no lab run); GraphQL `CONTEXT`; the microservice and WebSocket
  parts of `dispose()` beyond reading the source.
- Windows signal behaviour (`SIGTERM` never works, `SIGINT` works): checked against the docs only; all runs were in Linux
  containers, because locally built executables cannot start on this host.
- KB-13 (revisions do not erase): these are new docs with no earlier version to compare.

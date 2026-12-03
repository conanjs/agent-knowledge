---
schema: knowledge-doc/v1
type: concept
topic: nestjs/request-pipeline
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/common, @nestjs/platform-express, @nestjs/platform-fastify)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, request-lifecycle, middleware, guards, interceptors, pipes, exception-filters, express, fastify, app_guard]
ranked-sources: true
---

# NestJS request lifecycle: the order of middleware, guards, interceptors, pipes and filters

## Summary
**TL;DR:** A NestJS HTTP request passes middleware, then guards, then interceptors (inbound), then pipes, then the handler, then interceptors again in reverse; an uncaught exception at any stage skips the rest and goes to the nearest exception filter ✅[^docs-lifecycle][^lab]. At each stage global components run before controller ones, and controller ones before route ones; global components registered with `APP_*` providers ran before those added with `app.useGlobal*()` in the lab, because singleton `APP_*` providers and `useGlobal*()` share one list in registration order (a request-scoped `APP_*` provider runs after them) ✅[^lab][^src-config][^src-scanner][^rerun]. Filters are the reverse: route first, then controller, then the most recently registered global ✅[^docs-lifecycle][^src-filters].
**Use this when:** you decide where to put authentication, logging, validation or error mapping, a component runs earlier or later than expected, or an error is handled by the wrong filter.
**Not this doc:** validation details and error bodies → `nestjs/request-pipeline/validation-and-errors.md`; per-request context across these stages → `nestjs/concurrency/request-context-and-async-local-storage.md`.

## Problem
Middleware, guards, interceptors, pipes and filters can each be bound globally, to a controller or to a route, and some can be registered in two global ways. With a dozen components on one route, it is hard to tell which one sees the request first, which one sees the error, and whether a guard that rejects still lets a logging interceptor run. Putting authorization in middleware, or expecting an interceptor's "after" code to run on errors, are typical results.

## Mental model
**Analogy:** airport departures. The street entrance (middleware) sees every traveller before anyone knows their flight. Passport control (guards) decides who may go on. The gate agent (interceptor) greets you on the way in and again when the plane returns. Baggage check (pipes) inspects and repacks what you carry. The flight is the handler. If something goes wrong at any point, you are sent to the nearest help desk (filter): the gate's own desk before the terminal's general one.

**Artifact:** the order observed in the lab for one successful `GET /order?q=1` ✅[^lab]:
```
middleware (global, app.use) → middleware (module-bound)
→ guard: APP_GUARD → useGlobalGuards → controller → route
→ interceptor in: APP_INTERCEPTOR → useGlobalInterceptors → controller → route
→ pipe: APP_PIPE → useGlobalPipes → controller → route → param
→ handler
→ interceptor out: route → controller → useGlobalInterceptors → APP_INTERCEPTOR
```

## How it works
Six kinds of actors handle a request:
- **Middleware** — its job: run code before Nest picks a route handler, via `app.use()` (global) or `MiddlewareConsumer` in a module (matched by path).
- **Guards** — their job: allow or deny the request, via `canActivate()` returning a boolean.
- **Interceptors** — their job: wrap the handler, via `intercept(context, next)` and the Observable `next.handle()` returns.
- **Pipes** — their job: transform or validate each handler argument, via `transform(value, metadata)`.
- **The handler** — its job: do the work, via the controller method.
- **Exception filters** — their job: turn an uncaught exception into a response, via `catch(exception, host)`.

1. **Middleware first.** Global middleware (`app.use()`) runs before module-bound middleware; inside a stage, middleware runs in the order it is bound; across modules, middleware of global modules first, then the root module's, then other modules by distance from the root ✅[^docs-lifecycle].
2. **Guards, interceptors and pipes: global → controller → route.** Components bound in the same decorator run in the order listed ✅[^docs-lifecycle]. "Global" covers both `app.useGlobal*()` and the `APP_GUARD`, `APP_INTERCEPTOR`, `APP_PIPE` and `APP_FILTER` provider tokens ✅[^docs-lifecycle].
3. **Two kinds of global, one list for singletons.** Singleton `APP_*` providers are added to the application's global list while `NestFactory.create()` scans the modules; `useGlobal*()` appends to the same list when you call it, after `create()` ✅[^src-scanner][^src-config]. So in the lab every singleton `APP_*` component ran before its `useGlobal*()` counterpart ✅[^lab]. A request-scoped or transient `APP_*` provider goes into a separate list that Nest appends after the static global list on each request ✅[^src-scanner][^src-guards][^src-interceptors][^src-pipes][^src-filters]: in the re-run a request-scoped `APP_GUARD` ran after the `useGlobalGuards()` guard, a request-scoped `APP_FILTER` was tried before the `useGlobalFilters()` filter for a controller error, and it never saw an error thrown in middleware ✅[^rerun]. `APP_*` providers can inject dependencies; instances passed to `useGlobal*()` are created by you, outside the container.
4. **Pipes per parameter.** When several parameters have pipes, they are processed from the last parameter to the first; parameter-level pipes run after controller- and route-level pipes ✅[^docs-lifecycle].
5. **Interceptors wrap.** Their "before" code runs global → controller → route; the Observable resolves first-in, last-out, so the "after" side runs route → controller → global ✅[^docs-lifecycle][^lab]. Errors from pipes, the handler or services can be read in an interceptor's `catchError` ✅[^docs-lifecycle].
6. **Exceptions jump to a filter.** An uncaught exception skips the rest of the lifecycle ✅[^docs-lifecycle]. Nest tries route filters, then controller filters, then global ones, and one exception reaches one filter ✅[^docs-lifecycle]. The router builds the list global + controller + route and reverses it, so among global filters the last registered is tried first ✅[^src-filters]: an error from middleware reached the `useGlobalFilters()` filter, not the `APP_FILTER` one ✅[^lab]. Exceptions thrown in middleware reach only global filters, because no handler has been selected yet ✅[^docs-lifecycle].

## Worked example
Every component logs its name; one query parameter tells a chosen component to throw `ForbiddenException`. Same results on Express and Fastify unless marked ✅[^lab]:

| Failure point | Status and body | Components that ran, after the two middleware |
|---|---|---|
| none | `200 {"ok":true}` | 4 guards, 4 interceptors in, 5 pipes, handler, 4 interceptors out |
| route guard returns `false` | `403 {"filter":"filter (route)","message":"Forbidden resource"}` | 4 guards, then the route filter. No interceptor ran |
| parameter pipe throws | `403 …"failed at pipe (param)"` from the route filter | 4 guards, 4 interceptors in, 5 pipes, then the route filter. No interceptor "after" ran |
| handler throws | `403 …"failed at handler"` from the route filter | … handler, then the route filter. No interceptor "after" ran |
| route interceptor throws before `next.handle()` | `403 …` from the route filter | 4 guards, 4 interceptors in, route filter |
| module-bound middleware throws | Express: `403` from the `useGlobalFilters()` filter. Fastify: `500 {"filter":"filter (global, useGlobalFilters)","message":"res.code is not a function"}` | No guard ran. On Fastify the filter ran twice: its own `res.code(...)` failed, and that error went to the same filter |

The Fastify row is the one difference: on Fastify, middleware receives the raw Node.js `req` and `res` instead of Fastify's wrappers ✅[^docs-adapters], and a global filter handling a middleware error got that raw response, which has no `code()` method ✅[^lab]. A filter that answers through `HttpAdapterHost.httpAdapter.reply(...)` lets the adapter pick the right call ✅[^docs-filters].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A guard returns `false` | `403` with message `Forbidden resource`; interceptors and pipes never run ✅[^lab] | Guards run before interceptors ✅[^docs-lifecycle] |
| Logging in an interceptor's `tap()` | Does not see failed requests ✅[^lab] | On error the Observable errors; only `catchError` sees it ✅[^docs-lifecycle] |
| Authorization in middleware | Middleware cannot see which handler will run ✅[^docs-lifecycle] | Middleware runs before a route handler is selected ✅[^docs-lifecycle] |
| `APP_FILTER` and `useGlobalFilters()` both catch everything | The `useGlobalFilters()` one wins when registered later and the `APP_FILTER` is a singleton ✅[^lab]; a request-scoped `APP_FILTER` wins for controller errors and is skipped for middleware errors ✅[^rerun] | Global filters are tried in reverse registration order ✅[^src-filters]; request-scoped global filters are appended after the static ones, and the static context used for middleware errors has none of them ✅[^src-filters] |
| You catch an error yourself with `try/catch` | No filter runs ✅[^docs-lifecycle] | Filters run only for uncaught exceptions ✅[^docs-lifecycle] |
| Filter written for Express used on Fastify, or for middleware errors on Fastify | Fails inside the filter ✅[^lab] | Different response objects; guards, interceptors and filters get Fastify's wrappers, middleware gets the raw objects ✅[^docs-adapters] |

## Takeaways
- Put authentication and authorization in guards, not middleware; register app-wide guards with `APP_GUARD` so they can use dependency injection. [rule-candidate]
- Log request outcomes in an interceptor with both `tap` and `catchError`, or in a filter, so failures are logged too.
- Register each app-wide component one way only, `APP_*` or `useGlobal*()`, so their relative order is obvious. [rule-candidate]
- Write global filters against `HttpAdapterHost` so they work on every adapter and for middleware errors.

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where every behaviour marked with this note ran on 2026-12-01; probe `probe-pipeline-order` on Express and Fastify. [^lab]
- `nestjs/lab-setup.md` — re-run on 2026-12-02 of `probe-pipeline-order` on Express, NestJS 12.6.3 in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H. With singleton `APP_*` providers every Express row of the Worked example matched. With `APP_GUARD` registered as `Scope.REQUEST`: `guard (useGlobalGuards) | guard (APP_GUARD) | guard (controller) | guard (route)`. With `APP_FILTER` registered as `Scope.REQUEST`, a handler error on a controller without its own filters went to `filter (global, APP_FILTER)` (singleton run: `filter (global, useGlobalFilters)`), and a module-bound middleware error went to `filter (global, useGlobalFilters)` in both runs. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Rank 1. Backs: the stage order, binding levels, global meaning both forms, pipe parameter order, interceptor first-in last-out, filter order, middleware errors and global filters. [^docs-lifecycle]
- [Exception filters](https://docs.nestjs.com/exception-filters) — NestJS, living. Rank 1. Backs: platform-agnostic filters with `HttpAdapterHost`. [^docs-filters]
- [HTTP adapters](https://docs.nestjs.com/http/performance) — NestJS, living. Rank 1. Backs: Fastify middleware receives raw `req`/`res`; guards, interceptors and filters get Fastify's wrappers. [^docs-adapters]
- [scanner.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/scanner.ts) — NestJS, 2026. Rank 1. Backs: singleton `APP_*` providers added to the global lists during scanning; request-scoped and transient ones to separate request lists. [^src-scanner]
- [application-config.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/application-config.ts) — NestJS, 2026. Rank 1. Backs: one global list per kind, appended in call order. [^src-config]
- [guards-context-creator.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/guards/guards-context-creator.ts) — NestJS, 2026. Rank 1. Backs: request-scoped and transient global guards appended after the static ones (`globalGuards.concat(scopedGuards)`). [^src-guards]
- [interceptors-context-creator.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/interceptors/interceptors-context-creator.ts) — NestJS, 2026. Rank 1. Backs: request-scoped and transient global interceptors appended after the static ones (`globalInterceptors.concat(scopedInterceptors)`). [^src-interceptors]
- [pipes-context-creator.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/pipes/pipes-context-creator.ts) — NestJS, 2026. Rank 1. Backs: request-scoped and transient global pipes appended after the static ones (`globalPipes.concat(scopedPipes)`). [^src-pipes]
- [router-exception-filters.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/router/router-exception-filters.ts) — NestJS, 2026. Rank 1. Backs: global + scoped filters concatenated and reversed; request-scoped global filters appended after the static ones and left out of the static context used outside controllers, such as middleware. [^src-filters]

## Related
- `nestjs/request-pipeline/validation-and-errors.md` — what pipes and the default filter return.
- `nestjs/fundamentals/modules-and-dependency-injection.md` — why `APP_*` providers can inject dependencies.
- `web-apis/http-error-mapping.md` — choosing status codes for errors.
- `error-handling/handle-errors-once.md` — one place that turns an error into a response.

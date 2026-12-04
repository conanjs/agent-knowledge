---
schema: deep-dive/v1
topic: nestjs/fundamentals
status: draft
applies-to: ["NestJS 12.6.3 (@nestjs/common, @nestjs/core, @nestjs/platform-express with Express 5.3.0, @nestjs/platform-fastify with Fastify 5.12.8)", "rxjs 7.8.2, class-validator 0.15.1, class-transformer 0.5.1, Zod 4.6.7", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: nestjs/fundamentals/dynamic-modules-and-module-reference.md, on: 2026-12-04 }
  - { path: nestjs/request-pipeline/execution-context-and-custom-decorators.md, on: 2026-12-04 }
  - { path: nestjs/request-pipeline/interceptors-and-serialization.md, on: 2026-12-04 }
  - { path: nestjs/request-pipeline/routing-and-route-conflicts.md, on: 2026-12-04 }
tags: [nestjs, dynamic-modules, async-providers, ModuleRef, lazy-loading, DiscoveryService, execution-context, reflector, custom-decorators, interceptors, serialization, routing, route-conflicts]
ranked-sources: true
---

# NestJS fundamentals and pipeline pages: a deep dive

## Summary
**TL;DR:** The NestJS 12 pages between "modules and providers" and "a running request" fit one story. At startup, dynamic modules turn options into providers (awaiting async factories first), and `ModuleRef`, `LazyModuleLoader` and `DiscoveryService` let code reach the container after it is built ✅[^docs-dynamic][^docs-moduleref][^docs-lazy][^docs-discovery]. Per request, the router picks one handler (on Express in declaration order, unless v12's `routeResolutionStrategy: 'specificity'` is set) ✅[^docs-controllers][^lab]; guards and interceptors then see an `ExecutionContext` that names the handler and class, read decorator metadata through `Reflector`, and interceptors wrap the handler's result, which a serializer finally shapes ✅[^docs-context][^docs-interceptors][^docs-serialization][^lab].
**Use this when:** you want the whole path from module configuration to the response bytes in one place, or you are deciding which of these features a library or service needs.
**Depth:** dynamic modules (`register`/`forRoot`/`forFeature`, `ConfigurableModuleBuilder`, extras, async options), async providers, `ModuleRef` (`get`, `strict`, `resolve`, context ids), lazy loading and its limits, `DiscoveryService`; `ArgumentsHost`, `ExecutionContext`, `Reflector` and its merge rules, parameter decorators, `applyDecorators`, `validateCustomDecorators`; interceptor nesting, errors, `@Res()`, short-circuits, timeouts; `ClassSerializerInterceptor` and `StandardSchemaSerializerInterceptor`; route order, v12 `routeConflictPolicy` and `routeResolutionStrategy` on Express and Fastify, wildcards. Every behaviour in §4 was run in the lab of 2026-12-04.

## 1. Mental model
A NestJS application has two lives. **Build time** happens once: modules are read, options are resolved, providers are constructed, routes are registered. **Request time** repeats: one route is chosen, the pipeline runs around the handler, the result is shaped and sent.

```
BUILD TIME (NestFactory.create → init)                REQUEST TIME (per call)
┌────────────────────────────────────┐                ┌──────────────────────────────────────────┐
│ dynamic modules: register()/forRoot│                │ router: picks ONE handler                │
│   options → provider (await async) │                │   (Express: declaration order, or v12    │
│ providers constructed              │                │    'specificity'; Fastify: specificity)  │
│ routes registered ── v12 checks ───┼──► conflicts?  │ guards ── read metadata via Reflector    │
│ ModuleRef / Discovery available    │                │ interceptors (outer → inner) → handler   │
│ LazyModuleLoader: later, on demand │                │ interceptors (inner → outer) on result   │
└────────────────────────────────────┘                │ serializer shapes the result → response  │
                                                      └──────────────────────────────────────────┘
```

**Analogy:** a theatre. Build time is setting the stage: the props are ordered (async factories), each scene gets its own configured props (`register()`), and the stage map is posted (routes). Request time is a performance: the usher sends each guest to one seat (router), the stage manager reads the director's notes for the scene (`Reflector`), assistants act before and after the scene (interceptors), and the wardrobe check at the exit makes sure no prop leaves the building (serializer).

## 2. Concept architecture
| Concept | Life | What it is | Typed doc |
|---|---|---|---|
| Dynamic module | build | A module returned by a static method, with options bound as a provider ✅[^docs-dynamic] | `nestjs/fundamentals/dynamic-modules-and-module-reference.md` |
| Async provider | build | A `useFactory` returning a promise; dependents wait ✅[^docs-async] | same |
| `ModuleRef`, `LazyModuleLoader`, `DiscoveryService` | after build | Look up, load on demand, list and filter the container's contents ✅[^docs-moduleref][^docs-lazy][^docs-discovery] | same |
| Router and route conflicts | build (register) and request (match) | Express first-match in registration order; v12 diagnostics and specificity sort ✅[^docs-controllers] | `nestjs/request-pipeline/routing-and-route-conflicts.md` |
| `ArgumentsHost`, `ExecutionContext`, `Reflector`, custom decorators | request | Transport-neutral access to arguments, handler and class, and decorator metadata ✅[^docs-context][^docs-decorators] | `nestjs/request-pipeline/execution-context-and-custom-decorators.md` |
| Interceptors and serializers | request | Wrappers around the handler; response shaping by class decorators or a schema ✅[^docs-interceptors][^docs-serialization] | `nestjs/request-pipeline/interceptors-and-serialization.md` |

## 3. How it works
### 3.1 Options become providers
A `register()` method returns `{ module, providers, exports, … }`; the options object is one of those providers, so the module's services receive it by injection ✅[^docs-dynamic]. `ConfigurableModuleBuilder` writes `register()` and `registerAsync()` for you and gives the options token; `setExtras()` handles flags such as `isGlobal` that change the module definition without entering the options ✅[^docs-dynamic]. With an async factory, Nest awaits the promise before building any class that injects it ✅[^docs-async].

### 3.2 Reaching the container afterwards
`ModuleRef.get()` returns a singleton from the current module (or anywhere with `strict: false`); scoped providers need `resolve()`, which builds a new sub-tree per call unless a context id is shared ✅[^docs-moduleref]. `LazyModuleLoader.load()` builds a module on demand and caches it, but skips lifecycle hooks and cannot add controllers, middleware or global enhancers ✅[^docs-lazy]. `DiscoveryService` lists every provider and controller wrapper and reads tags set with its `createDecorator()` ✅[^docs-discovery].

### 3.3 One handler per request
Express matches the first registered route, and Nest registers in declaration order, so a parametric route declared first shadows a literal one ✅[^docs-controllers]. Fastify and the Node adapter rank by specificity themselves ✅[^docs-controllers]. v12 adds `routeConflictPolicy` (report `duplicate` and `shadow` pairs at startup, as `warn` or `error`) and `routeResolutionStrategy: 'specificity'` (sort before registering), both opt-in: the defaults are `'off'` for each kind of conflict and `'declaration'` ✅[^docs-controllers]. (Corrected on 2026-12-04: this said "both off by default"; `routeResolutionStrategy` has no `'off'` value, its default is `'declaration'`.)

### 3.4 Context and metadata
Guards, interceptors and filters get an `ArgumentsHost` (the raw arguments and `getType()`) or an `ExecutionContext` (plus `getHandler()` and `getClass()`) ✅[^docs-context]. Decorators only write metadata; `Reflector.get`, `getAllAndOverride` and `getAllAndMerge` read it from the handler, the class, or both ✅[^docs-context]. Parameter decorators compute a handler argument from the context, and pipes skip them unless told otherwise ✅[^docs-decorators].

### 3.5 Wrapping the handler
An interceptor runs code, calls `next.handle()`, and transforms the returned `Observable`; not calling `handle()` skips the handler ✅[^docs-interceptors]. Response mapping does not apply when the handler writes the response through `@Res()` without `passthrough` ✅[^docs-interceptors]. Serialization is an interceptor too: class-transformer's `instanceToPlain()` on class instances, or v12's schema run on the result ✅[^docs-serialization].

## 4. Worked examples
All rows come from `research/nestjs/fundamentals-pipeline-2026-12-04/out/` ✅[^lab], except the two rows marked "re-run", which come from `t200-rerun/out/` ✅[^rerun].

### 4.1 Build time
| Probe case | Observed |
|---|---|
| `register({ prefix: 'usr' })` in one module, `register({ prefix: 'ord' })` in another | two `IdGenerator` instances, `usr_1` and `ord_1` |
| `setExtras` `isGlobal: true` | a module that does not import it can inject `IdGenerator`; the options hold only `prefix` |
| `registerAsync` with a 200 ms factory | factory resolved → provider → consumer → `onModuleInit` → `createApplicationContext` resolved |
| factory rejects | startup rejects with the factory's error |
| `ModuleRef.get()` of another module's provider; with `strict: false` | `UnknownElementException`; found |
| `get()` of a transient; `resolve()` ×2; `resolve()` ×2 with one context id | `InvalidClassScopeException`; two instances; one instance |
| `LazyModuleLoader.load()` ×2, then `GET /lazy` | same `ModuleRef`; constructor ran, no hooks; `404` |
| `DiscoveryService.createDecorator()` tag: `'experimental'` on two providers and a controller, `'stable'` on a third provider | all four found with their flag; the request-scoped one has `isDependencyTreeStatic() = false` (corrected on 2026-12-04: this row said "tag on two providers and a controller, all three found"; the probe also tags `Billing` with `'stable'`, and the run lists it) |
| Re-run: a request-scoped `PerRequest`, its `wrapper.instance` read in `onApplicationBootstrap`, then two requests to a controller that injects it | `wrapper.instance`: `instanceof PerRequest=true`, `n=undefined`, constructor runs 0; requests: `n=1`, `n=2`; each request instance `=== wrapper.instance`: `false` |

### 4.2 Request time
| Probe case | Observed |
|---|---|
| Express, `@Get(':id')` before `@Get('me')`, `GET /users/me` | `findOne(id=me)`; with `'specificity'`: `findMe()`; on Fastify: `findMe()` |
| `shadow: 'warn'` / `'error'`; `duplicate: 'error'` | a warning naming both handlers / `RouteConflictException` at startup / `RouteConflictException` listing `DupA#a` and `DupB#b` |
| Fastify, `/names/:id` and `/names/:username` | Nest warns, then Fastify refuses to start: `Method 'GET' already declared` |
| class `@Roles(['user'])`, handler `@Roles(['admin'])` | `getAllAndOverride` → `["admin"]`; `getAllAndMerge` → `["admin","user"]` |
| custom param decorator with a DTO type, global `ValidationPipe` | invalid body accepted (`201`); with `new ValidationPipe({ validateCustomDecorators: true })` passed to the decorator itself: `400` |
| global, controller and method interceptors | before: global → controller → method; after: method → controller → global; on a throw, no `map`, but `tap({ error })` and `finalize` in each |
| `@Res()` with a mapping interceptor | mapping skipped; `passthrough: true` restores it |
| `ClassSerializerInterceptor` with a plain object; with `@SerializeOptions({ type })` | `password` leaked; `password` removed |
| Re-run: `ClassSerializerInterceptor` with `{ a: { b: { c: new UserEntity(row) } } }`; with `{ items: [new UserEntity(row), { ...row2 }], total: 2 }` | `password` removed; the instance's removed, the plain element's `"password":"secret-hash"` sent |
| `StandardSchemaSerializerInterceptor`, a result that fails the schema | `500`, issues in the log |

## 5. Reference & invariants
| Invariant | Source |
|---|---|
| `register()` = per importing module; `forRoot()` = once for the app; `forFeature()` = per module on top of `forRoot()` | ✅[^docs-dynamic] |
| Async factory resolved ⇒ dependents constructed; rejected ⇒ app does not start | ✅[^docs-async][^lab] |
| `ModuleRef.get()` never returns transient or request-scoped providers | ✅[^docs-moduleref][^lab] |
| Lazy modules: cached, no lifecycle hooks, no controllers, middleware, global modules or global enhancers | ✅[^docs-lazy][^lab] |
| `getAllAndOverride(key, [handler, class])`: handler value first; `getAllAndMerge`: both | ✅[^docs-context][^lab] |
| `ValidationPipe` ignores custom param decorators unless `validateCustomDecorators: true` | ✅[^docs-decorators][^lab] |
| Interceptors run global → controller → route on the way in, and route → controller → global on the way out (documented; the lab ran one global, one controller and one method interceptor) | ✅[^docs-lifecycle][^lab] |
| `ClassSerializerInterceptor` needs class instances, or `@SerializeOptions({ type })`; `type` converts the returned value, or each element of a top-level array, not plain objects nested deeper (re-run, §6) | ✅[^docs-serialization][^lab][^rerun] |
| Express matches in registration order; `routeConflictPolicy` and `routeResolutionStrategy` default to `'off'` and `'declaration'` | ✅[^docs-controllers] |

## 6. Trade-offs, pitfalls & misconceptions
- **"`routeConflictPolicy: { shadow: 'warn' }` fixes the shadow."** It only logs; the request still reaches the first-registered handler ✅[^lab].
- **"Lazy modules are like Angular's."** The docs call the feature functionally different despite the name ✅[^docs-lazy].
- **"`tap()` logs every request."** `tap(fn)` misses failed requests ✅[^docs-interceptors][^lab].
- **"A plain wrapper object breaks `ClassSerializerInterceptor`."** The docs warn that a plain object such as `{ user: new UserEntity() }` is not serialized correctly ✅[^docs-serialization], yet in the lab the nested instance still lost its `@Exclude()` field ✅[^lab]. The re-run tried deeper and mixed shapes: a `UserEntity` two and three levels down in plain objects, in an array inside a plain object and in an array inside an array lost `password` every time, while a plain object with the same fields kept it, also next to an instance in the same array ✅[^rerun]. With `@SerializeOptions({ type: UserEntity })`, a top-level mixed array was converted element by element (no leak), but a plain wrapper `{ items: [...] }` was converted itself, gaining `"label":"user-undefined"`, and its plain element still leaked `password` ✅[^rerun]. What leaks is a plain object at any depth, not the wrapper: class-transformer 0.5.1 types a nested object by its own constructor, and Nest applies `type` only to the returned value or to each element of a top-level array ✅[^rerun]. Returning instances (or setting `type` on a top-level value) as the docs say remains our advice, since the docs promise nothing about nested values. (Updated on 2026-12-04: this read "The lab shows one case only; follow the docs ⚠️ unverified (analysis, ours: one nested level was tested, deeper or mixed shapes were not).", before the re-run tried them.)
- **Pick one serializer per response.** Both serializers can be bound in one app; a schema per response is stricter because undeclared fields never leave ✅[^docs-serialization], while class decorators fail open on plain objects ✅[^lab].
- **Async factories and readiness.** Startup failing on a rejected factory is useful when the dependency is required, and harmful when it is optional: an optional dependency should resolve to a fallback instead of rejecting ⚠️ unverified (analysis, ours).
- **Discovery and scoped providers.** For a request-scoped provider the wrapper's `isDependencyTreeStatic()` is `false` ✅[^lab]. Its `wrapper.instance` was not the instance either of two requests used, and not a constructed instance at all: in the re-run it was an object with the class's prototype whose constructor had not run (`n=undefined`, no own keys, 0 constructor runs), one of its methods ran on it without an error and returned `PerRequest n=undefined`, the two requests got two other, constructed instances (`n=1`, `n=2`, both `!==` `wrapper.instance`), and `wrapper.instance` stayed the same unconstructed object afterwards ✅[^rerun]. Nest 12.6.3 creates that object with `Object.create(prototype)` at startup and skips loading request-scoped providers in the static context ✅[^rerun]. So code that calls methods on `wrapper.instance` should skip wrappers with `isDependencyTreeStatic() === false` (our advice, from that run). (Updated on 2026-12-04: the reason read "because a per-request instance is not the one a request will use ⚠️ unverified (analysis, ours)", before the re-run compared the instances.)

## References
- [`research/nestjs/fundamentals-pipeline-2026-12-04/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, Express 5.3.0, Fastify 5.12.8, rxjs 7.8.2, class-validator 0.15.1, class-transformer 0.5.1, Zod 4.6.7; six probes in `src/`, raw outputs in `out/`. [^lab]
- [`research/nestjs/fundamentals-pipeline-2026-12-04/t200-rerun/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/t200-rerun/README.md) — lab re-run of 2026-12-04 for T-200, cases E2 and E3, in the same image (`sha256:be8204d4…`, `--network none`), installed with `npm ci --offline` from the lab's unchanged `package-lock.json` (158 of 158 versions match, `out/verify-install.txt` line 2); one run each. E2 `src/e2-serializer-nested.ts`, `out/e2-serializer-nested-run.txt`: nested and array instances lines 13–20, mixed arrays lines 23–28, `type` on a mixed array and a wrapper lines 31–34. E3 `src/e3-discovery-request-scope.ts`, `out/e3-discovery-request-scope-run.txt`: the wrapper at bootstrap lines 5–9, the requests lines 12–13, identity lines 16–21. Installed source `out/excerpts.txt`: `class-serializer.interceptor.js` lines 6–28, `TransformOperationExecutor.js` lines 31–42, `instance-loader.js` lines 44–61, `injector.js` lines 63–75 and 85–94, `instance-wrapper.js` lines 97–103. [^rerun]
- [Controllers](https://docs.nestjs.com/controllers) — NestJS, living. Rank 1. Backs: §3.3, route conflicts and resolution order, wildcards. [^docs-controllers]
- [Dynamic modules](https://docs.nestjs.com/fundamentals/dynamic-modules) — NestJS, living. Rank 1. Backs: §3.1, naming guidelines, `ConfigurableModuleBuilder`. [^docs-dynamic]
- [Asynchronous providers](https://docs.nestjs.com/fundamentals/async-providers) — NestJS, living. Rank 1. Backs: async factories delay dependents. [^docs-async]
- [Module reference](https://docs.nestjs.com/fundamentals/module-ref) — NestJS, living. Rank 1. Backs: §3.2 `ModuleRef`. [^docs-moduleref]
- [Lazy loading modules](https://docs.nestjs.com/fundamentals/lazy-loading-modules) — NestJS, living. Rank 1. Backs: §3.2 lazy loading and its limits. [^docs-lazy]
- [Discovery service](https://docs.nestjs.com/fundamentals/discovery-service) — NestJS, living. Rank 1. Backs: §3.2 discovery. [^docs-discovery]
- [Execution context](https://docs.nestjs.com/fundamentals/execution-context) — NestJS, living. Rank 1. Backs: §3.4 context and `Reflector`. [^docs-context]
- [Custom route decorators](https://docs.nestjs.com/custom-decorators) — NestJS, living. Rank 1. Backs: §3.4 parameter decorators. [^docs-decorators]
- [Interceptors](https://docs.nestjs.com/interceptors) — NestJS, living. Rank 1. Backs: §3.5 interceptors. [^docs-interceptors]
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Rank 1. Backs: §5 interceptor order in and out. [^docs-lifecycle]
- [Serialization](https://docs.nestjs.com/application/serialization) — NestJS, living. Rank 1. Backs: §3.5 serializers. [^docs-serialization]

## Related
- `nestjs/fundamentals/dynamic-modules-and-module-reference.md`, `nestjs/request-pipeline/execution-context-and-custom-decorators.md`, `nestjs/request-pipeline/interceptors-and-serialization.md`, `nestjs/request-pipeline/routing-and-route-conflicts.md` — the typed docs synthesized from this dive.
- `nestjs/fundamentals/modules-and-dependency-injection.md` — static modules and the container.
- `nestjs/request-pipeline/request-lifecycle.md` — the order of pipeline components.

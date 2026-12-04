---
schema: knowledge-doc/v1
type: concept
topic: nestjs/fundamentals
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/common, @nestjs/core, @nestjs/platform-express)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md]
tags: [nestjs, dynamic-modules, ConfigurableModuleBuilder, async-providers, ModuleRef, lazy-loading, DiscoveryService, forRoot, register]
ranked-sources: true
---

# NestJS dynamic modules, async providers, module reference and lazy loading

## Summary
**TL;DR:** A dynamic module is a module built at run time by a static method (`register()`, `forRoot()`, `forFeature()`) that returns the same metadata as `@Module()` plus `module`; each call can bind different options, so `register({ prefix: 'usr' })` and `register({ prefix: 'ord' })` gave two separate service instances ✅[^docs-dynamic][^lab]. `ConfigurableModuleBuilder` generates `register()` and `registerAsync()`, and with `registerAsync` (or any `async` `useFactory`) Nest awaits the factory before building anything that injects it; a rejected factory makes startup fail ✅[^docs-dynamic][^docs-async][^lab]. At run time, `ModuleRef` looks providers up by token (`get()` for singletons, `resolve()` for scoped ones), `LazyModuleLoader` loads a module on demand without its lifecycle hooks or controllers, and `DiscoveryService` lists providers and controllers with their metadata ✅[^docs-moduleref][^docs-lazy][^docs-discovery][^lab].
**Use this when:** you write a configurable library module, load configuration before the app starts, look up providers by token at run time, cut startup time with lazy modules, or build a plugin that finds tagged providers.
**Not this doc:** static modules, exports and dependency errors → `nestjs/fundamentals/modules-and-dependency-injection.md`; scopes → `nestjs/fundamentals/injection-scopes.md`; hook order → `nestjs/fundamentals/lifecycle-events.md`.

## Problem
A static `@Module()` has fixed providers, so a reusable module (an ID generator, a database client) cannot take options from the module that imports it. Options often come from an async source (a config service, a secrets store), so they are not known when the import line is written. Some code also needs a provider chosen at run time, not by constructor type, and some modules are heavy and needed only for rare jobs.

## Mental model
**Analogy:** a dynamic module is a flat-pack kit with an order form. `register()` fills in the form (prefix, URL) and ships a kit configured for one buyer; another buyer gets another kit. `forRoot()` is a single kit for the whole building. `registerAsync()` is an order form that waits for the details to arrive by post before the kit is assembled. `ModuleRef` is the building's directory; `LazyModuleLoader` is a storage room opened only when needed.

**Artifact:**
```ts
const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } = new ConfigurableModuleBuilder<{ prefix: string }>()
  .setExtras({ isGlobal: false }, (definition, extras) => ({ ...definition, global: extras.isGlobal }))
  .build();
@Module({ providers: [IdGenerator], exports: [IdGenerator] })
class IdGeneratorModule extends ConfigurableModuleClass {}
// imports: [IdGeneratorModule.register({ prefix: 'usr' })]
// imports: [IdGeneratorModule.registerAsync({ useFactory: async () => ({ prefix: await loadPrefix() }) })]
```

## How it works
1. **Dynamic module.** A static method returns a `DynamicModule`: the `@Module()` properties plus `module` ✅[^docs-dynamic]. The options become a provider (a plain value bound to a token) that the module's services inject ✅[^docs-dynamic].
2. **Naming.** `register()` configures the module for the calling module only; `forRoot()` configures it once for reuse; `forFeature()` adjusts the `forRoot()` setup for one module; each usually has an `…Async()` form that resolves the options through dependency injection ✅[^docs-dynamic].
3. **`ConfigurableModuleBuilder`.** `build()` returns `ConfigurableModuleClass` (with `register()` and `registerAsync()`) and `MODULE_OPTIONS_TOKEN`; `setClassMethodName('forRoot')` renames them; `setExtras()` adds options, such as `isGlobal`, that change the module definition but are not part of the options object ✅[^docs-dynamic]. The async form takes exactly one of `useFactory`, `useClass` or `useExisting` ✅[^docs-dynamic].
4. **Async providers.** A `useFactory` that returns a `Promise` delays every class that injects it until the promise resolves ✅[^docs-async]. In the lab, the options factory resolved, then `IdGenerator`, then the consumer were constructed, then `onModuleInit` ran, then `createApplicationContext` resolved ✅[^lab].
5. **`ModuleRef`.** `get(token)` returns a provider of the current module; `{ strict: false }` searches the whole application ✅[^docs-moduleref]. `get()` refuses transient and request-scoped providers; `resolve()` builds them, a new instance per call unless you pass one context id from `ContextIdFactory.create()` ✅[^docs-moduleref][^lab]. `create(Class)` instantiates a class that is not registered as a provider ✅[^docs-moduleref].
6. **Lazy loading.** `LazyModuleLoader.load(() => Module)` loads a module on demand and caches it: the second call returns the cached instance ✅[^docs-lazy][^lab]. Lifecycle hooks are not invoked in lazy modules; lazy modules cannot be global, global enhancers do not apply to them, and controllers, gateways, resolvers and middleware registered in them do not work ✅[^docs-lazy].
7. **Discovery.** With `DiscoveryModule` imported, `DiscoveryService.getProviders()` and `getControllers()` return `InstanceWrapper`s (instance, token, class), optionally limited with `include: [Module]`; `DiscoveryService.createDecorator()` tags classes, and `getMetadataByDecorator()` reads the tag ✅[^docs-discovery].

## Worked example
One `IdGeneratorModule` built with `ConfigurableModuleBuilder` and `setExtras({ isGlobal })`, plus a `ModuleRef` and a lazy module in a second app ✅[^lab]. The last row comes from the 2026-12-04 re-run ✅[^rerun]:

| Setup | Output |
|---|---|
| `UsersModule` imports `register({ prefix: 'usr' })`, `OrdersModule` imports `register({ prefix: 'ord' })` | `users id: usr_1 (generator #1); orders id: ord_1 (generator #2); same instance: false` |
| `register({ prefix: 'id', isGlobal: true })`; `FeatureModule` injects `IdGenerator` without importing it | works: `id_2`; options keys: `prefix` (no `isGlobal`) |
| same without `isGlobal` | `UnknownDependenciesException: Nest can't resolve dependencies of the FeatureService (?) …` |
| `registerAsync({ useFactory })` waiting 200 ms | `options factory: start`, `options factory: resolved`, `IdGenerator #5 constructed`, `Consumer constructed`, `Consumer.onModuleInit`, `createApplicationContext resolved` |
| `registerAsync` whose factory throws `config server unreachable` | `createApplicationContext` rejects with `Error: config server unreachable` |
| `moduleRef.get(OtherService)` (another module, not exported) | `UnknownElementException: Nest could not find OtherService element …`; with `{ strict: false }`: found |
| `moduleRef.get(TransientService)` | `InvalidClassScopeException: … can't be used in combination with "get()" method. Please, use "resolve()" instead.` |
| `resolve(TransientService)` twice; then twice with one context id | `same instance: false`; `same instance: true` |
| `lazyModuleLoader.load(() => LazyModule)` twice; `GET /lazy` | `same ModuleRef: true`; `LazyService constructed` but no `onModuleInit` or `onApplicationBootstrap` line; `404 Cannot GET /lazy` |
| `DiscoveryService` with `@FeatureFlag('experimental')` on two providers and a controller | `flagged: name=SearchV2 flag=experimental`, `flagged: name=PerRequest flag=experimental isDependencyTreeStatic=false`, `controller XController flag=experimental` |
| `PerRequest` (request-scoped, constructor sets `n`), its wrapper's `instance` kept in `onApplicationBootstrap`, then two `GET /r` to a controller that injects it | `instance: constructor=PerRequest instanceof PerRequest=true`, `instance.n=undefined`, `constructor runs so far: 0`; `{"n":1,…}`, `{"n":2,…}`; `request 1 instance === wrapper.instance at bootstrap: false`, the same for request 2 |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two `register()` calls with different options | Two instances of the module's providers ✅[^lab] | Each dynamic module binds its own options provider ✅[^docs-dynamic] |
| Async options factory fails | The app does not start ✅[^lab] | Dependents wait for the promise ✅[^docs-async] |
| `ModuleRef.get()` across modules | Fails by default, works with `strict: false` ✅[^lab] | Default lookup is the current module ✅[^docs-moduleref] |
| Hooks or routes in a lazy module | Not run, and routes answer `404` ✅[^lab] | Documented limits of lazy loading ✅[^docs-lazy] |
| Request-scoped provider seen through `DiscoveryService` | Listed, with `isDependencyTreeStatic() = false` ✅[^lab]; its `instance` is an object with the class's prototype whose constructor never ran (`n=undefined`), not the instance either of two requests got: they got two other instances, `n=1` and `n=2` ✅[^rerun] | A new instance is created for each request ✅[^docs-scopes]; at startup Nest 12.6.3 only creates the wrapper's object with `Object.create(prototype)` and skips loading request-scoped providers ✅[^rerun]; so check the flag before calling methods on `instance` (our advice, from that run). Updated on 2026-12-04: the advice read "(our advice, not tested; the deep dive's §6 keeps the reasoning as an open analysis)" before the re-run compared the instances. Corrected on 2026-12-04: this cell said "Its instances exist per request; check the flag before using `instance`" with the lab as its source, but the lab only printed the flag; the per-request instances are documented on the Injection scopes page |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Hand-written `register()` | Full control ✅[^docs-dynamic] | Async variants are complex to write ✅[^docs-dynamic] |
| `ConfigurableModuleBuilder` | `register` and `registerAsync`, generated token, extras ✅[^docs-dynamic] | Options shape fixed by the builder's generic type (`new ConfigurableModuleBuilder<IdGeneratorModuleOptions>()`) ✅[^docs-dynamic] |
| Lazy modules | Load rarely used code on demand, cached after the first load ✅[^docs-lazy] | No hooks, controllers, middleware or global enhancers ✅[^docs-lazy] |

## Takeaways
- Build configurable modules with `ConfigurableModuleBuilder`, and offer the async form for options that come from configuration. [rule-candidate]
- Put readiness work (connections, remote config) in async factories so the app starts only when they succeed.
- Use `ModuleRef.resolve()` with a shared context id when several scoped lookups must see the same instance.
- Keep lazy modules to plain services; do not put controllers or hook-dependent code in them. [rule-candidate]

## Verification status
- Verified: 36 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/fundamentals-pipeline-2026-12-04/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`; probes `src/dynamic-modules.ts`, `src/module-ref-lazy.ts`, `src/discovery.ts`, raw outputs `out/dynamic-modules.txt`, `out/module-ref-lazy.txt`, `out/discovery.txt`. [^lab]
- [`research/nestjs/fundamentals-pipeline-2026-12-04/t200-rerun/`](../../../research/nestjs/fundamentals-pipeline-2026-12-04/t200-rerun/README.md) — lab re-run of 2026-12-04 for T-200, case E3, in the same image (`sha256:be8204d4…`, `--network none`), installed with `npm ci --offline` from the lab's unchanged `package-lock.json`; probe `src/e3-discovery-request-scope.ts`, raw output `out/e3-discovery-request-scope-run.txt`: the wrapper at bootstrap lines 5–9, the requests lines 12–13, identity lines 16–21; installed source `out/excerpts.txt` lines 44–61 (`instance-loader.js`), 63–75 and 85–94 (`injector.js`), 97–103 (`instance-wrapper.js`). [^rerun]
- [Dynamic modules](https://docs.nestjs.com/fundamentals/dynamic-modules) — NestJS, living. Rank 1. Backs: `DynamicModule`, options as a provider, naming guidelines, `ConfigurableModuleBuilder`, `setClassMethodName`, `setExtras`, `useFactory`/`useClass`/`useExisting`. [^docs-dynamic]
- [Asynchronous providers](https://docs.nestjs.com/fundamentals/async-providers) — NestJS, living. Rank 1. Backs: an async `useFactory` delays its dependents. [^docs-async]
- [Module reference](https://docs.nestjs.com/fundamentals/module-ref) — NestJS, living. Rank 1. Backs: `get()`, `strict: false`, `resolve()` and context ids, `create()`. [^docs-moduleref]
- [Lazy loading modules](https://docs.nestjs.com/fundamentals/lazy-loading-modules) — NestJS, living. Rank 1. Backs: `LazyModuleLoader`, caching, no hooks, no global modules or enhancers, no controllers or middleware. [^docs-lazy]
- [Discovery service](https://docs.nestjs.com/fundamentals/discovery-service) — NestJS, living. Rank 1. Backs: `DiscoveryModule`, `getProviders`, `getControllers`, `include`, `createDecorator`, `getMetadataByDecorator`. [^docs-discovery]
- [Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes) — NestJS, living. Rank 1. Backs: Edge cases, a request-scoped provider gets a new instance per request. [^docs-scopes]
- `nestjs/fundamentals/fundamentals-and-pipeline-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/fundamentals/modules-and-dependency-injection.md` — static modules and the container.
- `nestjs/fundamentals/injection-scopes.md` — why `get()` refuses scoped providers.
- `nestjs/fundamentals/lifecycle-events.md` — the hooks lazy modules skip.

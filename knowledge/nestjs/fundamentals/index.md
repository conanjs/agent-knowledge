---
schema: topic-index/v1
kind: subtopic
topic: nestjs/fundamentals
last-updated: 2026-12-04
---

# NestJS fundamentals

How a NestJS 12 application is put together: modules and their exports, how the container resolves providers, what each injection scope costs, and in which order lifecycle hooks run at startup and shutdown; dynamic modules and async options, module reference, lazy loading and discovery, with a deep dive that follows them into the request pipeline. Not covered yet: platform agnosticism and testing (see `nestjs/learning-path.md` for the official pages).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [modules-and-dependency-injection.md](modules-and-dependency-injection.md) | concept | Encapsulation and exports, shared instances, tokens, duplicate tokens, cycles and `forwardRef`, with the exact startup errors | verified |
| [injection-scopes.md](injection-scopes.md) | concept | Default, request and transient scopes, bubbling, `INQUIRER`, durable providers, no hooks on request-scoped classes, measured CPU cost | verified |
| [lifecycle-events.md](lifecycle-events.md) | concept | v12 hook order by module distance and hierarchy level, parallel levels, shutdown sequence, signals and `enableShutdownHooks()` | verified |
| [dynamic-modules-and-module-reference.md](dynamic-modules-and-module-reference.md) | concept | `register`/`forRoot`/`forFeature`, `ConfigurableModuleBuilder` and extras, async options and providers, `ModuleRef` `get`/`resolve`, lazy loading limits, `DiscoveryService` | verified |
| [fundamentals-and-pipeline-deep-dive.md](fundamentals-and-pipeline-deep-dive.md) | deep-dive | From module options at build time to the shaped response: dynamic modules, container access, routing and v12 route conflicts, execution context, decorators, interceptors and serialization; one claim of our own analysis is marked ⚠️ (updated on 2026-12-04 from "three": a lab re-run settled the nested-serialization and scoped-discovery ones) | draft |

## References
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living. Backs: subtopic scope (the first page of the documentation's Fundamentals section).

## Related
- `nestjs/request-pipeline/` — what happens to a request once the app runs.
- `nestjs/concurrency/` — what shared singletons mean under load.

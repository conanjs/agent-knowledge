---
schema: knowledge-doc/v1
type: concept
topic: nestjs/fundamentals
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/common, @nestjs/platform-express)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "macOS 26.1 arm64 (CPU measurements)", "Windows 11 x64 native, Smart App Control off, Express 5.3.0 (CPU measurements on a quiet machine, 2026-12-03)", "@nestjs/schedule 12.0.4 (source read 2026-12-02)", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [nestjs, injection-scopes, request-scope, transient, durable-providers, inquirer, performance]
ranked-sources: true
---

# NestJS injection scopes

## Summary
**TL;DR:** A provider is a singleton unless you ask otherwise: `Scope.REQUEST` builds a new instance for every request, and `Scope.TRANSIENT` builds a new instance for every class that injects it ✅[^docs-scopes]. Request scope spreads upward: every class that depends on a request-scoped provider becomes request-scoped too, even when its own decorator sets no scope ✅[^docs-scopes][^lab]. In the lab, a controller over three request-scoped providers cost 57.6 µs of server CPU per request against 25.4 µs for the same chain as singletons ✅[^lab]; natively on Windows the same chains cost 1.7 to 1.8 times the singleton chain ✅[^quiet].
**Use this when:** you choose a provider's lifetime, a class gets constructed per request without you asking for it, or you weigh request scope against `AsyncLocalStorage` for per-request data.
**Not this doc:** the default singleton and module wiring → `nestjs/fundamentals/modules-and-dependency-injection.md`; per-request data without request scope → `nestjs/concurrency/request-context-and-async-local-storage.md`; why per-request data must not live in a singleton's fields → `nestjs/concurrency/concurrency-model.md`.

## Problem
A singleton is shared by every concurrent request, so a value that belongs to one request (the user, a tenant, an open transaction) cannot sit in its fields. Request scope solves that, but it has three costs that are easy to miss: it spreads to every class above the scoped one, it costs CPU and garbage on every request, and lifecycle hooks such as `onModuleInit()` never run on request-scoped instances.

## Mental model
**Analogy:** a restaurant kitchen. Singleton staff (the chef, the dishwasher) serve every table. A request-scoped item is a table's order slip: a new one per table, thrown away after the meal. If a waiter's job description says "carry this table's slip", that waiter must be assigned per table too, and so must the head waiter who directs them: the per-table need climbs the chain. A transient item is a personal apron: every employee who asks gets their own, but the employee does not become per-table.

**Artifact:**
```ts
@Injectable({ scope: Scope.REQUEST })
class UnitOfWork { /* holds this request's transaction */ }

@Injectable()                    // no scope here...
class DocRepository { constructor(private readonly uow: UnitOfWork) {} }

@Controller()                    // ...nor here, yet both are built per request
class SubmitController { constructor(private readonly repo: DocRepository) {} }
```

## How it works
1. **The three scopes.** `DEFAULT`: one instance shared by the whole application. `REQUEST`: a new instance for each incoming request, garbage-collected after the request. `TRANSIENT`: not shared; each consumer that injects it gets its own instance ✅[^docs-scopes].
2. **Scope bubbles up the chain.** A controller that depends on a request-scoped provider is request-scoped itself, and so is everything between them; classes that do not depend on the scoped provider stay singletons ✅[^docs-scopes]. Transient dependencies do not bubble: a singleton that injects a transient provider stays a singleton ✅[^docs-scopes].
3. **`REQUEST` and `INQUIRER`.** Injecting the `REQUEST` token gives the incoming request object, and makes the injecting provider request-scoped ✅[^docs-scopes]. Injecting `INQUIRER` into a transient provider gives an object of the class it is being built for, not the class itself; its `constructor.name` names that class ✅[^src-injector][^rerun], for example to name a logger after its owner ✅[^docs-scopes]. In the re-run that object was an instance of `InvoiceService` but not the same object that `app.get(InvoiceService)` returned ✅[^rerun]. In the lab, `InvoiceService` and `PaymentService` each got their own transient logger, with ids 1 and 2 and owners `InvoiceService` and `PaymentService` ✅[^lab].
4. **No lifecycle hooks on request-scoped instances.** The hooks in the lifecycle chapter are not triggered for request-scoped classes ✅[^docs-lifecycle]. In the lab, a request-scoped provider with `onModuleInit()` was constructed 3 times for 3 requests and `onModuleInit` ran 0 times ✅[^lab]. The source skips any instance whose dependency tree is not static when it groups instances for the hooks ✅[^src-hooks].
5. **Durable providers.** For multi-tenant applications, a `ContextIdStrategy` can map many requests to one shared sub-tree per tenant; a provider declared `{ scope: Scope.REQUEST, durable: true }` is then built once per tenant instead of once per request, and durability bubbles up like request scope ✅[^docs-scopes].
6. **Cost.** Nest still creates every request-scoped instance on each request, and the docs strongly recommend the default singleton scope unless a provider must be request-scoped ✅[^docs-scopes].

## Worked example
**Bubbling.** A request-scoped `UnitOfWork`, injected by `DocRepository`, injected by `SubmitService`, injected by `SubmitController`; only `UnitOfWork` declares a scope. Five concurrent `POST /submit/:ref` requests ✅[^lab]:

| Class | Declared scope | Constructed during the 5 requests |
|---|---|---|
| `UnitOfWork` | `Scope.REQUEST` | 5 |
| `DocRepository` | none | 5 |
| `SubmitService` | none | 5 |
| `SubmitController` | none | 5 |

**Cost.** Three controllers answered `GET` with a small JSON body, each over a chain of three providers. The server ran in its own process; the client sent 4,000 requests at concurrency 20 per variant, in 7 interleaved rounds after a warm-up, and read the server's `process.cpuUsage()` before and after each batch. CPU per request = (CPU after − CPU before) ÷ 4,000 ✅[^lab]:

| Variant | Server CPU per request, median of 7 rounds | Rounds (µs) |
|---|---|---|
| Three singletons | 25.4 µs | 39, 33, 25, 23, 24, 31, 25 |
| Three request-scoped (`REQUEST` injected at the bottom) | 57.6 µs | 117, 66, 58, 53, 53, 65, 54 |
| Three singletons reading an `AsyncLocalStorage` store set by middleware | 30.2 µs | 30, 29, 30, 30, 43, 31, 40 |

57.6 ÷ 25.4 = 2.27, so the request-scoped chain cost about 2.3 times the server CPU of the singleton chain in this lab; 30.2 ÷ 25.4 = 1.19 for the `AsyncLocalStorage` chain. These figures include Express's own per-request work and belong to this machine (Apple M2, 8 cores, macOS 26.1, one-minute load average between 3.3 and 10.7 around the run); the ratio, not the microseconds, is the finding.

The same three chains on Windows 11 x64 native (Intel i7-10750H, Express 5.3.0), run alone on a quiet machine, in two builds of the probe rebuilt from the description above; they differ in the warm-up (500 or 2,000 requests per variant) and in what the bottom provider returns: in `probe-scope-cost` the request-scoped provider and the middleware read an `x-request-id` header, while in `scopes/probe-cost` the request-scoped provider returns a constant and the middleware stores a constant ✅[^quiet]:

| Variant | `scopes/probe-cost`: median of 7 rounds | Rounds (µs) | `probe-scope-cost`: median of 7 rounds | Rounds (µs) |
|---|---|---|---|---|
| Three singletons | 82.3 µs | 141, 82, 78, 102, 86, 82, 78 | 97.8 µs | 125, 98, 90, 86, 98, 109, 94 |
| Three request-scoped (`REQUEST` injected at the bottom) | 148.5 µs | 242, 149, 156, 176, 141, 137, 133 | 164.0 µs | 277, 152, 152, 199, 164, 160, 164 |
| Three singletons reading an `AsyncLocalStorage` store set by middleware | 101.5 µs | 153, 98, 102, 102, 86, 110, 98 | 109.5 µs | 113, 125, 98, 129, 110, 94, 94 |

Request scope cost 1.81 and 1.68 times the singleton chain, `AsyncLocalStorage` 1.23 and 1.12 times ✅[^quiet]. The order is the same as on macOS (singleton, then `AsyncLocalStorage`, then request scope), but the request-scope ratio is lower than the 2.27 measured there, and each microsecond figure is 2.6 to 3.9 times the macOS one, on another CPU and operating system. Measure the ratio on your own machine before relying on its size.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A request-scoped provider deep in a shared module | Every controller that reaches it, through any chain, becomes request-scoped ✅[^docs-scopes] | Scope bubbles and cannot be turned off for `REQUEST` ✅[^docs-scopes] |
| `onModuleInit()` on a request-scoped provider | Never called ✅[^lab] | Hooks are not triggered for request-scoped classes ✅[^docs-lifecycle] |
| Request-scoped provider used by a cron job, queue worker or `app.get()` | No HTTP request exists to build it from. A `@Cron()`, `@Interval()` or `@Timeout()` method on a provider that injects it is not registered at all: `@nestjs/schedule` logs `Cannot register cron job "…" because it is defined in a non static provider.` (`interval` or `timeout` for the other two) and the job never runs ✅[^src-schedule]. `app.get()` throws `InvalidClassScopeException`, and with the default `abortOnError: true` Nest exits the process with code 1 instead of letting a `try/catch` around the call run ✅[^rerun]. `ModuleRef.resolve()` with a context id returns an instance, in which `REQUEST` is `undefined` unless you register one with `registerRequestByContextId()` ✅[^docs-moduleref][^rerun] | Request scope is tied to an incoming request or a context id ✅[^docs-moduleref]; the scheduler registers jobs only on providers whose dependency tree is static ✅[^src-schedule] |
| The docs' "~5% latency" hint | The lab measured +127% server CPU for a three-provider chain on a trivial handler ✅[^lab]; a native Windows run measured +68% and +81% ✅[^quiet] | The docs say a properly designed application should not see latency rise by more than about 5% ✅[^docs-scopes]; latency includes network and handler time that the lab's trivial handler does not have, so both can hold. Measure your own handler |
| Microservice or GraphQL handlers | In GraphQL, inject `CONTEXT` instead of `REQUEST` ✅[^docs-scopes]; for microservices the page says the request is accessed differently but names no token ✅[^docs-scopes] | Different transport objects ✅[^docs-scopes] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Singleton with per-request data passed as arguments | Cheapest; explicit data flow | Long parameter lists through many layers |
| `Scope.REQUEST` | Per-request state in fields, injectable `REQUEST` ✅[^docs-scopes] | Bubbles up; about 2.3× server CPU in the macOS lab ✅[^lab], 1.7× to 1.8× natively on Windows ✅[^quiet]; no lifecycle hooks ✅[^docs-lifecycle] |
| `AsyncLocalStorage` (by hand or `nestjs-cls`) | Per-request state with singletons; 1.19× in the macOS lab ✅[^lab], 1.12× to 1.23× natively on Windows ✅[^quiet] | Implicit context; the docs warn it obscures the code flow ✅[^docs-als] |
| Durable providers | One sub-tree per tenant, not per request ✅[^docs-scopes] | A `ContextIdStrategy` to write and keep correct |

## Takeaways
- Keep providers singleton unless they must hold per-request state; prefer `AsyncLocalStorage` for request context. [rule-candidate]
- Before marking a provider `Scope.REQUEST`, list every class above it: all of them will become request-scoped.
- Never put setup work in `onModuleInit()` of a request-scoped provider; it does not run. [rule-candidate]
- Measure scope costs on your own handler with server CPU time, not with one client-side throughput run.

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where every behaviour marked with this note ran on 2026-12-01; probes `probe-uow-request-scoped`, `probe-di`, `probe-request-context`. [^lab]
- `nestjs/lab-setup.md` — re-run on 2026-12-02 of the scope probes, NestJS 12.6.3 in `node:24.22.1-alpine` (digest `sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53`) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H. A transient logger with `@Inject(INQUIRER) parent: object` built for the singleton `InvoiceService`: `typeof` `object`, not the class, `instanceof InvoiceService` true, not the object `app.get(InvoiceService)` returned, `constructor.name` `InvoiceService`. `app.get()` on a request-scoped provider inside `try/catch`: with default options the process exited with code 1 and the `catch` never ran; with `abortOnError: false` it threw `InvalidClassScopeException: UnitOfWork is marked as a scoped provider. …`. `moduleRef.resolve(UnitOfWork, contextId)` twice gave the same instance, and an injected `REQUEST` in that sub-tree was `undefined`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- `research/nestjs/review-lab-2026-12-02/timing-windows-native-2026-12-03.txt` — quiet-machine timing run on 2026-12-03 (2026-12-02 17:35 UTC), Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel i7-10750H, the official Node.js 24.22.1 Windows x64 build, NestJS 12.6.3 on Express 5.3.0, TypeScript 6.0.3, run alone with no other lab job. Two probes rebuilt from the Worked example's description, each with three controllers over chains of three providers (singletons; request-scoped with `REQUEST` injected at the bottom; singletons reading an `AsyncLocalStorage` store set by middleware), the server in a forked process reporting `process.cpuUsage()`, 7 interleaved rounds of 4,000 requests at concurrency 20 per variant: `node dist/scopes/probe-cost.js` in `fundamentals/` (500 warm-up requests per variant) and `node dist/probe-scope-cost.js` in `concurrency/` (2,000 warm-up requests per variant). Medians and rounds as in the Worked example. [^quiet]
- [Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes) — NestJS, living. Rank 1. Backs: the three scopes, bubbling, transient not bubbling, `REQUEST`, `INQUIRER`, `CONTEXT`, the performance note and ~5% hint, durable providers. [^docs-scopes]
- [Lifecycle Events](https://docs.nestjs.com/fundamentals/lifecycle-events) — NestJS, living. Rank 1. Backs: hooks not triggered for request-scoped classes. [^docs-lifecycle]
- [Module reference](https://docs.nestjs.com/fundamentals/module-ref) — NestJS, living. Rank 1. Backs: `get()` versus `resolve()` with a context id for scoped providers; `REQUEST` is `undefined` in a sub-tree from `ContextIdFactory.create()` unless set with `registerRequestByContextId()`. [^docs-moduleref]
- [Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage) — NestJS, living. Rank 1. Backs: the warning that implicit context obscures code flow. [^docs-als]
- [get-instances-grouped-by-hierarchy-level.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/hooks/utils/get-instances-grouped-by-hierarchy-level.ts) — NestJS, 2026. Rank 1. Backs: instances with a non-static dependency tree are skipped for hooks. [^src-hooks]
- [injector.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/injector/injector.ts) — NestJS, 2026. Rank 1. Backs: an `INQUIRER` parameter resolves to `parentInquirer.instance`, an object, not the class. [^src-injector]
- [schedule.explorer.ts (@nestjs/schedule 12.0.4)](https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts) — NestJS, 2026. Rank 1. Backs: cron, interval and timeout methods on a provider whose dependency tree is not static are only warned about, never registered. [^src-schedule]

## Related
- `nestjs/concurrency/request-context-and-async-local-storage.md` — the alternative to request scope.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — a request-scoped unit of work and where it breaks.
- `nestjs/fundamentals/lifecycle-events.md` — the hooks request-scoped classes miss.

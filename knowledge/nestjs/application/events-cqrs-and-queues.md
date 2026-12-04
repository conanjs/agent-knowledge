---
schema: knowledge-doc/v1
type: concept
topic: nestjs/application
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/event-emitter 12.0.3 (eventemitter2 6.4.9)", "@nestjs/cqrs 12.1.3", "@nestjs/bullmq 12.0.2: docs only, not run", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/application/application-techniques-deep-dive.md]
tags: [nestjs, events, event-emitter, eventemitter2, cqrs, command-bus, event-bus, sagas, aggregate-root, queues, bullmq, redis]
ranked-sources: true
---

# NestJS events, CQRS and queues

## Summary
**TL;DR:** Three ways to hand work to other code, in order of durability. `@nestjs/event-emitter` calls in-process listeners, mostly inside `emit()` itself; an event emitted before or during `onApplicationBootstrap` may be missed (in the lab, one emitted from `onModuleInit` reached no listener), and `emit()` does not wait for async listeners while `emitAsync()` does ✅[^docs-events][^lab]. `@nestjs/cqrs` routes commands and queries to exactly one handler each and events to any number, in memory, and the default publisher does not wait for event handlers, whose errors go to the `UnhandledExceptionBus`, not to the caller ✅[^docs-cqrs][^lab]; with `rethrowUnhandled: true` they still miss the caller and end a default Node.js process as an uncaught exception instead ✅[^rerun]. `@nestjs/bullmq` stores jobs in Redis (or a PostgreSQL backend), so they survive restarts and can be processed by other processes ✅[^docs-queues]; the lab did not run it.
**Use this when:** you decouple modules with events, adopt CQRS, or decide whether a side effect needs a durable queue.
**Not this doc:** publishing events after a database commit (the outbox) → `nestjs/concurrency/choosing-a-concurrency-guard.md`; messages between services → `nestjs/microservices/`.

## Problem
"Fire an event" can mean three very different guarantees: the listener runs now in this process, it runs soon in this process, or it runs eventually somewhere even if this process dies. Code written for one often assumes another, so an order is confirmed while its email listener has crashed, an event fired during startup reaches nobody, or a command's caller believes the follow-up work succeeded.

## Mental model
**Analogy:** a shout across the office (event emitter: whoever is at their desk hears it now), a ticket on the team's internal board (CQRS buses: one owner per command, anyone may react to events, but the board is wiped if the office closes), and a parcel handed to a courier (a queue: it is written down and delivered even if the sender goes home).

**Artifact:**
```ts
@OnEvent('order.created', { priority: 10 }) high(p) {}          // sync, runs inside emit()
@OnEvent('order.created', { async: true })  later(p) {}          // deferred, after every sync listener
await this.commandBus.execute(new PlaceOrderCommand('o-1'));      // → { orderId: 'o-1' } from the one handler
@Processor('audio') class AudioConsumer extends WorkerHost { async process(job) {} } // Redis-backed
```

## How it works
1. **Event emitter registration.** `EventEmitterModule.forRoot()` registers `@OnEvent` listeners in the `onApplicationBootstrap` hook; events emitted before or during that hook may be missed, and `EventEmitterReadinessWatcher.waitUntilReady()` waits for registration ✅[^docs-events].
2. **Listener order.** Higher `priority` runs first (default `0`); `async: true`, `nextTick` or `promisify` listeners are deferred until after every synchronous listener, whatever their priority ✅[^docs-events]. With `wildcard: true`, `order.*` matches one segment and `order.**` several ✅[^docs-events].
3. **Listener errors.** By default (`suppressErrors: true`) an error thrown by a listener is logged, not rethrown ✅[^docs-events].
4. **CQRS buses.** `CommandBus.execute()` resolves to the handler's return value; `QueryBus.execute()` likewise; the `Command<T>` and `Query<T>` base classes type that value ✅[^docs-cqrs].
5. **Aggregates.** `EventPublisher.mergeObjectContext()` lets an `AggregateRoot` publish; `apply()` queues events until `commit()`; `commit()` clears them as soon as it hands them to the bus, and with the default in-memory publisher it does not wait for handlers ✅[^docs-cqrs].
6. **Event handler errors.** Event handlers run asynchronously; an unhandled error is logged and pushed to `UnhandledExceptionBus` (or rethrown with `rethrowUnhandled: true`) ✅[^docs-cqrs]. "Rethrown" does not mean "to the caller": in the 2026-12-04 re-run, with `rethrowUnhandled: true` (a sync throw and an async rejection, one run each), `commandBus.execute()` resolved normally, and the error, thrown again inside the handler's RxJS subscription, reached the process as an `uncaughtException` on a later timer tick, which ended a process without an `uncaughtException` listener with exit code 1 ✅[^rerun]. The error also ended that handler's subscription: in a process that kept running, the handler received none of the next two events, while a second handler of the same event received all three ✅[^rerun]. Sagas map event streams to commands, dispatched asynchronously, in memory only ✅[^docs-cqrs].
7. **Queues.** `@nestjs/bullmq` wraps BullMQ; BullMQ persists jobs in Redis, or in PostgreSQL through a `backendFactory`; a consumer is a `@Processor('name')` class extending `WorkerHost`; `attempts` defaults to 1 ✅[^docs-queues]. Jobs left by an unfinished session are processed again when the queue restarts ✅[^docs-queues].

## Worked example
Lab runs of the event emitter (`wildcard: true`) and CQRS; BullMQ was not run ✅[^lab]. The two `rethrowUnhandled: true` rows come from the 2026-12-04 re-run ✅[^rerun]:

| Action | Observed |
|---|---|
| `emit('order.created')` in a provider's `onModuleInit` | `emit` returned `false`; no listener ran |
| `emit('order.created', { id: 1 })` after startup | inside `emit()`: `priority10`, `plain`, `order.*`, `order.**`; 50 ms later: the `async: true` listener with priority 20 |
| `emit('order.delayed.out_of_stock')` | only `order.**` |
| a listener throws, default `suppressErrors` | logged with its stack; `emit` returned `true`; the other listeners ran |
| a listener throws, `suppressErrors: false` | `emit` returned `true`, then the error surfaced as an `uncaughtException` |
| `emit('order.slow')` with a 100 ms async listener; then `await emitAsync('order.slow')` | after `emit`: listener not finished; after `emitAsync`: both finished, results `["slow-result",null,null]` |
| `commandBus.execute(new PlaceOrderCommand('o-1'))`, handler applies `OrderPlacedEvent` and calls `commit()` | order of log lines: `applied (uncommitted=1)`, `event handler: OrderPlaced start`, `saga-dispatched command: SendReceipt`, `commit() returned [null]; uncommitted=0`, `execute() resolved with {"orderId":"o-1"}`, `event handler: OrderPlaced end` |
| `commandBus.execute(new UnhandledCommand())` | `CommandHandlerNotFoundException: No handler found for the command: "UnhandledCommand".` |
| `eventBus.publish(new PaymentFailedEvent('o-2'))`, handler throws | `publish()` returned; log `"FailingHandler" has thrown an unhandled exception.`; `UnhandledExceptionBus` received `handler failed for o-2` |
| `CqrsModule.forRoot({ rethrowUnhandled: true })`, a command whose aggregate commits `PaymentFailedEvent`, the first of two handlers throws; `uncaughtException` listener installed | `execute()` resolved with `{"paymentId":"p-1","status":"failed-recorded"}`; then `process 'uncaughtException' … Error: handler failed for p-1`; no `UnhandledExceptionBus` or log line; after two more events: throwing handler 1 call, second handler 3 calls |
| same, no `uncaughtException` listener | `execute()` resolved, then Node.js printed the error from `rxjs/…/reportUnhandledError.js:13` and exited with code 1 |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Emitting during startup hooks | From `onModuleInit` (the case the lab ran): lost silently, `emit()` returned `false` ✅[^lab]; the docs say any event emitted before or during `onApplicationBootstrap` may be missed ✅[^docs-events] | Listeners register in `onApplicationBootstrap` ✅[^docs-events] |
| `priority` on an `async: true` listener | Still runs after every sync listener ✅[^lab] | Deferred listeners leave the priority order ✅[^docs-events] |
| `suppressErrors: false` | The error does not reach `emit()`'s caller; the process saw an `uncaughtException` ✅[^lab] | The error was raised after `emit()` had already returned ✅[^lab] |
| Command succeeds, event handler fails | The caller gets success ✅[^lab] | Event handlers are asynchronous; failures go to `UnhandledExceptionBus` ✅[^docs-cqrs] |
| Same, with `rethrowUnhandled: true` | The caller still gets success; then an `uncaughtException` (exit code 1 without a listener), and the throwing handler stops receiving events ✅[^rerun] | Each handler has its own RxJS subscription without an error callback; the rethrown error ends it, and RxJS throws the error from a timer ✅[^rerun] |
| The process restarts while an event or saga is in flight | Not resumed: sagas run in memory ✅[^docs-cqrs] | For work that must survive restarts the docs point to durable sagas with `@nestjs/workflows` ✅[^docs-cqrs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Event emitter | Simple decoupling in one process ✅[^docs-events] | No persistence, startup gap, errors only logged by default ✅[^docs-events] |
| CQRS buses | Typed commands and queries, aggregates, sagas ✅[^docs-cqrs] | Event handlers fail out of the caller's sight ✅[^docs-cqrs] |
| BullMQ queue | Jobs persist and can be consumed by other processes; they are retried only when `attempts` is above its default of 1 ✅[^docs-queues] | Needs Redis or PostgreSQL; jobs must be serializable ✅[^docs-queues] |

## Takeaways
- Do not emit events from constructors or `onModuleInit`; wait for `EventEmitterReadinessWatcher.waitUntilReady()`. [rule-candidate]
- Subscribe to `UnhandledExceptionBus` in every app that uses `@nestjs/cqrs`; set `rethrowUnhandled` only when the first event-handler error should crash the process, because the failing handler stops receiving events. [rule-candidate] (Updated on 2026-12-04: this read "Subscribe to `UnhandledExceptionBus` (or set `rethrowUnhandled`) in every app that uses `@nestjs/cqrs`", before the re-run showed what `rethrowUnhandled` does.)
- Put side effects that must happen (emails, payments) in a durable queue or an outbox, not in in-memory events. [rule-candidate]

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/application-techniques-2026-12-04/`](../../../research/nestjs/application-techniques-2026-12-04/README.md) — the lab of 2026-12-04: `@nestjs/event-emitter` 12.0.3 and `@nestjs/cqrs` 12.1.3 on NestJS 12.6.3 and Node.js 24.22.1 in `node:24.22.1-bookworm-slim`; probes `src/events.ts`, `src/cqrs.ts`, raw outputs `out/events.txt`, `out/cqrs.txt`. [^lab]
- [`research/nestjs/application-techniques-2026-12-04/t200-rerun/`](../../../research/nestjs/application-techniques-2026-12-04/t200-rerun/README.md) — lab re-run of 2026-12-04 for T-200, case E1: `@nestjs/cqrs` 12.1.3 in the same image (`sha256:be8204d4…`, `--network none`), installed with `npm ci --offline` from the lab's unchanged `package-lock.json`; probe `src/e1-cqrs-rethrow.ts`, one run per mode. With `rethrowUnhandled: true` and listeners: `out/e1-cqrs-rethrow-sync-observe.txt` lines 6–26 (`execute() resolved` line 10, `uncaughtException` line 11, counts line 24) and `out/e1-cqrs-rethrow-async-observe.txt` lines 6–26; without listeners: `out/e1-cqrs-rethrow-sync-default.txt` lines 10–28 and `out/e1-cqrs-rethrow-async-default.txt` lines 10–19 (`exit=1`); control without the option `out/e1-cqrs-rethrow-control.txt` lines 6–32; installed source `out/excerpts.txt` lines 16–18, 26 and 54–63. [^rerun]
- [Events](https://docs.nestjs.com/application/events) — NestJS, living. Rank 1. Backs: registration in `onApplicationBootstrap`, readiness watcher, priority, deferred listeners, wildcards, `suppressErrors`. [^docs-events]
- [CQRS](https://docs.nestjs.com/recipes/cqrs) — NestJS, living. Rank 1. Backs: buses and return types, `AggregateRoot`, `commit()`, asynchronous event handlers, `UnhandledExceptionBus`, `rethrowUnhandled`, sagas, durable sagas. [^docs-cqrs]
- [Queues](https://docs.nestjs.com/application/queues) — NestJS, living. Rank 1. Backs: BullMQ on Redis or PostgreSQL, `@Processor` and `WorkerHost`, `attempts`, restart behaviour, serializable data. [^docs-queues]
- `nestjs/application/application-techniques-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — the outbox for side effects after commit.
- `nestjs/fundamentals/lifecycle-events.md` — the `onApplicationBootstrap` hook listeners wait for.
- `nestjs/application/application-techniques-deep-dive.md` — all application techniques together.

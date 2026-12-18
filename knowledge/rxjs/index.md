---
schema: topic-index/v1
kind: topic
topic: rxjs
last-updated: 2026-12-18
---

# RxJS

RxJS covers how Observables, Subjects and subscriptions behave at run time, from the RxJS source and guide, with each behaviour run. It does not cover the catalogue of operators, or how a framework wires Observables into its pipeline (see `nestjs/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [observable-subject-and-teardown.md](observable-subject-and-teardown.md) | concept | A long-lived stream from `new Observable`: lazy subscribe function, teardown on unsubscribe/error/complete, a per-stream Subject forwarded with `subject.subscribe(subscriber)`, async setup with `open().catch(subscriber.error)` and a `closed` flag, NestJS gRPC server streaming — run on RxJS 7.8.1 | verified |
| [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md) | concept | The basics: a lazy Observable runs on `subscribe()`, the observer `{ next, error, complete }` and the Subscriber that wraps it, Subscription as a container, Subject and ReplaySubject, and who subscribes in NestJS (HTTP `lastValueFrom`, `@Sse()`, gRPC server, gRPC client) — run on RxJS 7.8.1 | verified |
| [subject-and-replaysubject.md](subject-and-replaysubject.md) | concept | `Subject` as a list of listeners (snapshot on `next`, stopped after `complete`/`error`), `ReplaySubject` buffer (unbounded by default, replays after `complete`), the relay gap where a plain Subject drops a frame, and which common explanations are not exact — RxJS 7.8.2, measured | verified |

## References
- [Observable](https://rxjs.dev/guide/observable) — RxJS guide, living. Backs: topic scope.
- [Subject](https://rxjs.dev/guide/subject) — RxJS guide, living. Backs: topic scope.

## Related
- `nestjs/`
- `redis/`

---
schema: knowledge-doc/v1
type: concept
topic: rxjs
status: verified
applies-to: ["RxJS 7.8.1 (lab) and 7.8.2 (source read)", "@nestjs/core 11.2.4 HTTP and @Sse() handlers", "@nestjs/microservices 11.2.4 gRPC client and server", "Node.js 24.22.1"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [rxjs, observable, observer, subscriber, subscribe, subscription, subject, replaysubject, lastvaluefrom, nestjs, sse, grpc, beginner]
---

# Observable, Observer and Subscriber: what `subscribe()` connects

## Summary
**TL;DR:** An `Observable` is a function waiting to be called: the callback given to `new Observable(callback)` runs only when someone calls `observable.subscribe(observer)`, once per call. The `observer` is the listener, an object with `next`, `error` and `complete`. RxJS wraps it in a `Subscriber` and passes that to the callback, so `subscriber.next(v)` reaches `observer.next(v)`. `subscribe()` returns a `Subscription`, whose `unsubscribe()` stops the execution and runs its cleanup. In NestJS the framework is the one calling `subscribe()`: on an HTTP handler's result (only the last value is sent), on an `@Sse()` handler's result (every value is an event), and on a gRPC handler's result (every value is a frame).
**Use this when:** you see `new Observable(...)`, `.subscribe(...)`, `Subject` or `Subscription` for the first time, or need to know who subscribes to an Observable that a NestJS handler returns.
**Not this doc:** long-lived streams that hold resources, async setup and teardown races → [observable-subject-and-teardown.md](observable-subject-and-teardown.md).

## Problem
A reader sees a service return `new Observable((subscriber) => { … })`, and a client call `grpcService.method(request)` followed by `.subscribe({ next, error, complete })`. Nothing in the code says when the callback runs, where `subscriber` comes from, or why calling the method did not already send the request. Without that, the order of a streaming handler cannot be followed, and code is written that expects work to happen at creation time.

## Mental model
**Analogy:** a newspaper subscription. The publisher's plan (the Observable) prints nothing until a reader signs up. Signing up (`subscribe`) gives the publisher a delivery address (the observer), and from then on every issue (`next`), a "we stopped printing" letter (`complete`) or a "we failed" letter (`error`) is delivered there. The receipt you get (the `Subscription`) is what you use to cancel. A `Subject` is a newsstand: whoever brings it an issue (`subject.next`) has it copied to everyone currently on its list.

**Artifact:** the four pieces, with what each line does.

```ts
const numbers$ = new Observable<number>((subscriber) => {   // (1) only stored; nothing runs yet
  subscriber.next(1);                                       // (3) observer.next(1)
  subscriber.next(2);                                       //     observer.next(2)
  subscriber.complete();                                    //     observer.complete()
  return () => console.log('cleanup');                      // (4) runs after complete or unsubscribe
});

const observer = {                                          // the listener: next / error / complete
  next: (v: number) => console.log('got', v),
  error: (e: unknown) => console.log('failed', e),
  complete: () => console.log('done'),
};

const subscription = numbers$.subscribe(observer);          // (2) now the callback runs
subscription.unsubscribe();                                  // stop early (here it already completed)
// prints: got 1, got 2, done, cleanup
```

| Name | What it is | Who creates it |
|---|---|---|
| Observable | A stored callback that produces values when subscribed | Your code, or a library (a gRPC client method returns one) |
| Observer | An object `{ next, error, complete }` (or one `next` function) | Whoever calls `subscribe()` |
| Subscriber | RxJS's wrapper around that observer, passed to the callback | RxJS, inside `subscribe()` |
| Subscription | The handle returned by `subscribe()`; `unsubscribe()` cancels | RxJS |

## How it works
1. **Creating does nothing.** `new Observable(callback)` stores the callback. Observables are lazy: subscribing is like calling a function, and each `subscribe()` starts its own execution ✅[^1]. Measured: the callback had run 0 times after creation and 2 times after two `subscribe()` calls ✅[^6].
2. **`subscribe(observer)` wraps the observer.** When the argument is not already a `Subscriber`, RxJS wraps it in a `SafeSubscriber` and passes that wrapper to the callback ✅[^2]. Measured: the callback's parameter was not the observer object itself, it was a `Subscriber` instance ✅[^6]. So `subscriber` in `new Observable((subscriber) => …)` is "the observer of whoever subscribed", seen through RxJS's wrapper.
3. **The wrapper keeps the rules.** After `complete()` or `error()`, further `next()` calls are ignored: measured, `next(2)` after `complete()` never reached the observer ✅[^6]. After `error` or `complete`, the subscriber unsubscribes itself, so the cleanup runs ✅[^2][^6].
4. **The returned function is the cleanup (teardown).** It runs on `unsubscribe()`, after `complete` and after `error` ✅[^1][^6].
5. **A Subscription can hold several cleanups.** `new Subscription()` is an empty container; `add(x)` puts a cleanup or another subscription in it, and one `unsubscribe()` runs them all. If the container was already unsubscribed, `add(x)` runs `x` at once ✅[^3][^6]. Code uses this when a "cancel" function must exist before the thing it cancels has been created.
6. **A Subject is a list of observers.** `subject.subscribe(observer)` adds the observer to the Subject's list, and `subject.next(v)` sends `v` to everyone on the list ✅[^4]. A plain Subject keeps no past values: a value sent before anyone subscribed is lost ✅[^6]. A `ReplaySubject` records values and replays them to a later subscriber ✅[^4]; measured, it delivered `early` and `late` ✅[^6].
7. **Subscribe chains.** An Observable built on another one subscribes to it inside its own callback. NestJS builds its interceptor chain this way: each `next.handle()` is a `defer(...)` Observable, so subscribing to the outer one subscribes to each layer down to the handler ✅[^5].

### Who calls `subscribe()` in NestJS 11.2.4
| Where the Observable is | Who subscribes, and what is done with each value | Source |
|---|---|---|
| Returned by an HTTP handler | Nest calls `lastValueFrom(observable)`: it subscribes, waits for `complete`, and sends only the last value as the response body ✅[^5][^6] | `router-response-controller` `transformToResult` |
| Returned by an `@Sse()` handler (or by its Promise) | Nest awaits the result, then subscribes and writes every value as one SSE event; it unsubscribes when the client disconnects ✅[^5] | `router-response-controller` `sse()` |
| Returned by a gRPC server-streaming handler | Nest subscribes and writes every value to the call; a client cancel unsubscribes ✅[^7] | `server-grpc` `writeObservableToGrpc` |
| Returned by a gRPC client method (`client.getService(...).method(req)`) | Nobody until your code subscribes. The request is sent inside the Observable's callback, so **calling the method sends nothing**; `subscribe()` sends it, each response message is `next`, and `unsubscribe()` calls `call.cancel()` ✅[^8] | `client-grpc` `createStreamServiceMethod` |

## Worked example
A gateway relays a gRPC server stream as SSE, using the pieces above. One run, step by step:

| Step | Code | What happens |
|---|---|---|
| 1 | `const grpc$ = client.watch({ token })` | An Observable is returned; no request has left the gateway |
| 2 | `grpc$.subscribe({ next: (f) => frames.next(f) })` | The gRPC request is sent; each frame from the server calls `next` |
| 3 | `frames = new ReplaySubject()` holds frames | A frame that arrives before the SSE side subscribes is kept |
| 4 | The `@Sse()` handler returns `new Observable((subscriber) => { frames.subscribe(...) })` | Nothing runs until Nest subscribes |
| 5 | Nest subscribes after the handler's Promise resolves | The callback runs; replayed and new frames become SSE events through `subscriber.next` |
| 6 | The browser closes the tab | Nest unsubscribes; the cleanup unsubscribes from `grpc$`, which calls `call.cancel()` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| An HTTP handler returns an Observable that emits 3 values | Only the third is sent ✅[^5][^6] | `lastValueFrom` resolves with the last value |
| An HTTP handler returns an Observable that never completes | The response never finishes | `lastValueFrom` waits for `complete` ✅[^5] |
| A gRPC client call is created but never subscribed | No request is sent | The call is made inside the Observable's callback ✅[^8] |
| `observable.subscribe(...)` is called twice | Two executions: for a gRPC client Observable, two requests | Each subscribe runs the callback again ✅[^1][^8] |
| `subject.next(v)` before anyone subscribed | `v` is lost; a `ReplaySubject` would keep it ✅[^4][^6] | A Subject only forwards to its current list |
| `subscription.add(cleanup)` after `unsubscribe()` | `cleanup` runs at once ✅[^3][^6] | The container is already closed |

## Takeaways
- Read `new Observable(cb)` as "store `cb`"; read `.subscribe(observer)` as "call `cb` now, delivering to `observer`".
- `subscriber` inside the callback is the subscribing side's observer, wrapped by RxJS; `subscriber.next(v)` calls their `next(v)`.
- In NestJS, return the Observable and let the framework subscribe; return an HTTP handler's Observable only if it completes. [rule-candidate]
- A gRPC client method returns an unsent request: subscribe to send it, unsubscribe to cancel it.

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18

## References
- [Observable](https://rxjs.dev/guide/observable) — RxJS guide, living (read for RxJS 7). Backs: lazy, one execution per subscribe; subscribing is like calling a function; the returned function disposes the execution. [^1]
- [src/internal/Observable.ts, src/internal/Subscriber.ts at 7.8.1](https://github.com/ReactiveX/rxjs/blob/7.8.1/src/internal/Observable.ts) — RxJS source, tag 7.8.1. Backs: `subscribe` wraps a non-`Subscriber` in `SafeSubscriber`; `_error` and `_complete` unsubscribe in `finally`. [^2]
- [src/internal/Subscription.ts at 7.8.1](https://github.com/ReactiveX/rxjs/blob/7.8.1/src/internal/Subscription.ts) — RxJS source, tag 7.8.1 (same `add` in the installed 7.8.2). Backs: `add` on a closed subscription executes the finalizer at once; otherwise it is stored and run on `unsubscribe`. [^3]
- [Subject](https://rxjs.dev/guide/subject) — RxJS guide, living. Backs: a Subject registers observers in a list and multicasts `next` to them; `ReplaySubject` records values and replays them to new subscribers. [^4]
- [packages/core at v11.2.4: router/router-response-controller.ts, router/router-execution-context.ts, interceptors/interceptors-consumer.ts](https://github.com/nestjs/nest/blob/v11.2.4/packages/core/router/router-response-controller.ts) — NestJS source, tag v11.2.4 (same code in the installed `@nestjs/core` 11.2.4). Backs: `transformToResult` returns `lastValueFrom(observable)`; an SSE handler's result goes to `sse()`, which subscribes and writes each value, and unsubscribes on disconnect; interceptors chain `defer(...)` Observables. [^5]
- Local test with RxJS 7.8.1 on Node.js 24.22.1, 2026-12-18: callback run count, the callback's parameter versus the observer object, `next` after `complete`, teardown after complete/error/unsubscribe, `Subscription.add` after `unsubscribe`, a value sent to a Subject and a ReplaySubject before subscribe, `lastValueFrom(of('a','b','c'))`. Script and output: `../../research/rxjs/teardown-lab/` (checks 1, 2, 6, 8–11). Backs: How it works §1–§6, Edge cases. [^6]
- [packages/microservices/server/server-grpc.ts at v11.2.4](https://github.com/nestjs/nest/blob/v11.2.4/packages/microservices/server/server-grpc.ts) — NestJS source, tag v11.2.4. Backs: `writeObservableToGrpc` subscribes to the handler's Observable, writes each value, unsubscribes on `cancelled`. [^7]
- [packages/microservices/client/client-grpc.ts at v11.2.4](https://github.com/nestjs/nest/blob/v11.2.4/packages/microservices/client/client-grpc.ts) — NestJS source, tag v11.2.4 (same code in the installed `@nestjs/microservices` 11.2.4). Backs: `createStreamServiceMethod` returns `new Observable(...)` that makes the call inside its callback, maps `data` to `next`, and calls `call.cancel()` in its teardown. [^8]

## Related
- [observable-subject-and-teardown.md](observable-subject-and-teardown.md) — a long-lived stream with async setup, a per-stream Subject and a counter slot.
- [../nestjs/microservices/grpc-and-brokers.md](../nestjs/microservices/grpc-and-brokers.md) — gRPC transport setup in NestJS.

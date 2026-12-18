---
schema: knowledge-doc/v1
type: concept
topic: rxjs
status: verified
applies-to: ["RxJS 7.8.1", "@nestjs/microservices 11.2.4 gRPC server streaming", "@nestjs/core 11.2.4 @Sse()", "Node.js 24.22.1"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [rxjs, observable, subject, subscriber, teardown, unsubscribe, cold, hot, grpc, server-streaming, nestjs, async]
---

# Observable, Subject and teardown for a long-lived stream

## Summary
**TL;DR:** `new Observable(fn)` runs `fn` only when something subscribes, and once per subscriber. The function that `fn` returns, the teardown, runs when the stream ends for any reason: unsubscribe, `error` or `complete`. For a long-lived push stream, keep a `Subject` per stream as the place other code pushes into, forward it with `subject.subscribe(subscriber)`, keep `fn` synchronous, and run async setup as `open().catch((e) => subscriber.error(e))`, with a `closed` flag for a cancel that lands during an `await`.
**Use this when:** writing or reading a server-streaming handler (NestJS gRPC, SSE) that returns an `Observable`, or any stream that holds a resource (a counter slot, a registry entry, a timer) that must be freed when the client leaves.
**Not this doc:** what Observable, Observer, Subscriber and `subscribe()` are, and who subscribes in NestJS → [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md); NestJS gRPC setup and error codes → [nestjs/microservices/grpc-and-brokers.md](../nestjs/microservices/grpc-and-brokers.md); the counter slot itself → [redis/lua-scripts-atomic-counters.md](../redis/lua-scripts-atomic-counters.md).

## Problem
A server keeps one open stream per client and pushes a frame whenever an outside event arrives. Opening the stream needs async work (reserve a slot in a shared counter). Leaving the stream must free that slot and stop further pushes. Three bugs are common:
- the setup is written as `new Observable(async (subscriber) => …)`, so errors thrown after the first `await` never reach the client;
- the client leaves while the setup is still awaiting, the teardown has nothing to free yet, and the slot reserved a moment later is never released;
- events are pushed straight into the framework's `subscriber`, so code elsewhere holds a reference that outlives the stream.

## Mental model
**Analogy:** a phone line installed for one caller. Building the line (the subscribe function) only starts when the caller picks up. The caller talks to a switchboard socket (the `Subject`) that the rest of the building can plug messages into. When the caller hangs up, the line is taken down (the teardown) whatever the reason: the caller hung up, the line failed, or the call was finished.

**Artifact:** one stream that reserves a slot, registers itself and is fed by outside events.

```ts
watch(token: string): Observable<Frame> {
  return new Observable<Frame>((subscriber) => {     // runs on each subscribe, synchronously
    const claims = readClaims(token);                 // a sync throw here becomes subscriber.error
    const frames = new Subject<Frame>();              // where outside code pushes
    let closed = false;
    let acquired = false;
    let entry: Entry | undefined;

    const open = async () => {
      acquired = await limiter.acquire(token);        // the client may leave during this await
      if (closed) {
        if (acquired) await release(token);           // teardown already ran: free the slot here
        return;
      }
      if (!acquired) throw new TooManyStreamsError();
      frames.subscribe(subscriber);                   // forward frames to the client (before the first next)
      entry = { orderIds: new Set(claims.orderIds), frames };
      registry.add(entry);                            // outside code now finds this stream
      frames.next({ kind: 'connected' });
    };

    open().catch((error: unknown) => subscriber.error(error));

    return () => {                                    // teardown: unsubscribe, error or complete
      closed = true;
      if (entry) registry.delete(entry);
      if (acquired) void release(token);              // release() catches its own errors
    };
  });
}
```

## How it works
Four actors:
- **Framework (NestJS gRPC server)** — its job: subscribe to the returned Observable and write each value to the call, via `writeObservableToGrpc`.
- **Subscribe function** — its job: set up one stream and return its teardown, via the callback passed to `new Observable`.
- **`frames` Subject** — its job: receive pushes from outside code and forward them, via `next` and its list of observers.
- **Outside code (an event handler)** — its job: find matching streams and push a frame, via `entry.frames.next(...)`.

```text
[Framework]                  [Subscribe function]                 [frames Subject]      [Outside code]
handler returns Observable
subscribe({next,error,complete})
  │ ──────────────────────► readClaims (sync)
  │                         open() starts ─ await acquire ─┐
  │ ◄── teardown returned ─ return () => {…}               │
  │                                                         ▼
  │                         frames.subscribe(subscriber) ─► observers = [subscriber]
  │                         registry.add(entry)
  │ ◄── next(connected) ─────────────────────────────────── next
  │                                                                              event arrives
  │ ◄── next(payment) ───────────────────────────────────── next ◄──────────── entry.frames.next
client cancels
unsubscribe ──────────────► teardown: closed = true, registry.delete, release
                            frames drops the subscriber
```

1. **Framework → Subscribe function: nothing runs at creation.** Observables are lazy: subscribing is like calling a function, and each subscriber gets its own execution ✅[^1]. Measured: the subscribe function had run 0 times after `new Observable`, and 2 times after two `subscribe()` calls ✅[^7].
2. **Framework: who subscribes.** For a server-streaming method, the NestJS gRPC server awaits the handler's result, turns it into an Observable, and calls `source.subscribe({ next, error, complete })`: `next` writes to the call, `error` emits the error on the call, and a `cancelled` event from the client unsubscribes ✅[^5]. In every case the subscription's teardown ends the call ✅[^5].
3. **Subscribe function: synchronous part.** The framework passes a `Subscriber` into the function. A synchronous throw inside the function is caught and delivered as `subscriber.error` ✅[^2][^7], so a bad token rejected by `readClaims` becomes a normal error reply.
4. **Subscribe function: async part.** `open()` is an `async` function called without `await`, with `.catch(subscriber.error)`. The subscribe function itself must not be `async`: its return value is the teardown, and an `async` function returns a Promise. Measured on RxJS 7.8.1: a Promise returned as teardown made `unsubscribe()` throw `UnsubscriptionError` ("finalizer.unsubscribe is not a function"), and an error thrown after an `await` inside an `async` subscribe function became an unhandled rejection instead of reaching `error` ✅[^7].
5. **Subject: forwarding.** A Subject is both an Observable and an Observer, and multicasts each `next` to every registered observer ✅[^3]. `frames.subscribe(subscriber)` registers the framework's subscriber. When the value passed to `subscribe` is already a `Subscriber`, RxJS uses it directly instead of wrapping it ✅[^2], and adds the Subject's inner subscription to it, so the outer subscriber's teardown also removes it from the Subject's list ✅[^2][^4][^7].
6. **Subject: order matters.** A Subject is hot: a value sent before anyone subscribes is lost; measured, `next('early')` before `subscribe` was never received ✅[^7]. So `frames.subscribe(subscriber)` comes before `frames.next(connected)` and before outside code can find the stream.
7. **Teardown: when.** The teardown runs on `unsubscribe()`, and after `error` or `complete`, because the subscriber unsubscribes itself in a `finally` after forwarding them ✅[^2][^7]. The RxJS guide calls it the custom unsubscribe function returned from the subscribe function ✅[^1].
8. **Teardown: what.** It sets `closed = true`, removes the entry so outside code stops pushing to a dead stream, and releases the slot if one was acquired. `void release(token)` only marks the Promise as intentionally not awaited; it does not handle a rejection ✅[^6], so `release` must catch its own errors.
9. **The cancel-during-await race.** If the client leaves while `open()` waits on `acquire`, the teardown runs first and sees `acquired = false`, so it frees nothing. When `acquire` then resolves to `true`, `open()` sees `closed`, releases the slot itself, and stops. Measured: teardown saw `acquired` false, then `open()` released once ✅[^7].

## Worked example
A stream for token T watching order `A-1001`, limit 3, two slots already used.

| Time | Actor | What happens | Slot count |
|---|---|---|---|
| 10:00:00.000 | Framework | Subscribes; `readClaims` passes; `open()` starts `acquire` | 2 |
| 10:00:00.004 | `open()` | `acquire` returns true; `frames.subscribe(subscriber)`; entry added; `connected` sent | 3 |
| 10:03:12 | Outside code | Event for `A-1001` arrives; `entry.frames.next(payment)`; client receives it | 3 |
| 10:09:00 | Client | Cancels the call; framework unsubscribes; teardown removes the entry and releases | 2 |
| 10:09:05 | Outside code | Event for `A-1001`; no entry matches; nothing sent | 2 |

Second run: the client cancels at 10:00:00.002, during `acquire`. The teardown runs with `acquired = false`. At 10:00:00.004 `acquire` returns true, `open()` sees `closed`, releases: the count goes 2 → 3 → 2, and no frame is sent.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `new Observable(async (subscriber) => …)` | Errors after the first `await` are unhandled rejections; `unsubscribe()` throws `UnsubscriptionError` ✅[^7] | The returned Promise is taken as the teardown ✅[^2][^7] |
| `subject.subscribe({ next: (v) => subscriber.next(v), … })` instead of `subject.subscribe(subscriber)` | Same values reach the client, but after the client leaves the Subject still holds the wrapper: 1 observer left versus 0 ✅[^7] | An object literal is wrapped in a new subscriber that the outer subscriber does not own ✅[^2] |
| `frames.next(connected)` before `frames.subscribe(subscriber)` | `connected` is lost ✅[^7] | A plain Subject keeps no past values; a `ReplaySubject` or `BehaviorSubject` does ✅[^3] |
| Client leaves during `await acquire` | Without the `closed` check, the slot is never released | The teardown already ran with nothing to free (How it works §9) |
| Error thrown after `connected` was sent | Framework emits it on the call, then the teardown runs ✅[^5][^7] | `error` unsubscribes in a `finally` ✅[^2] |
| `release()` rejects inside the teardown | Unhandled rejection unless `release` catches | `void` does not handle a rejection ✅[^6] |
| Two subscribers to the same returned Observable | Two independent executions: two slots, two entries ✅[^1][^7] | Cold Observable: one execution per subscribe |
| Nobody ever subscribes, but work started before the Observable was returned (an `async` NestJS `@Sse()` handler that opened an upstream call, and the client left while it was resolving) | The teardown never runs. NestJS 11.2.4 does not subscribe to the returned Observable once the client has gone; it only aborts the `@SseSignal()` signal ✅[^8] | Free such work from the abort signal as well, not only from the teardown |

## Takeaways
- Keep the subscribe function synchronous; run async setup as `open().catch((e) => subscriber.error(e))`. [rule-candidate]
- Check a `closed` flag after every `await` in the setup, and free anything acquired if the teardown already ran. [rule-candidate]
- Forward a per-stream Subject with `subject.subscribe(subscriber)`, subscribing before the first `next`. [rule-candidate]
- Put every cleanup of a subscription in the teardown: it runs for unsubscribe, error and complete. Work started before anyone subscribes needs its own cleanup path (an abort signal), because an Observable that is never subscribed has no teardown to run.

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18

## References
- [Observable](https://rxjs.dev/guide/observable) — RxJS guide, living (read for RxJS 7). Backs: lazy, unicast executions; subscribing is like calling a function; returning a custom unsubscribe function; `unsubscribe()` cancels the execution. [^1]
- [src/internal/Observable.ts, src/internal/Subscriber.ts at 7.8.1](https://github.com/ReactiveX/rxjs/blob/7.8.1/src/internal/Observable.ts) — RxJS source, tag 7.8.1. Backs: `subscribe` uses a `Subscriber` as is (`isSubscriber`) and wraps anything else in a `SafeSubscriber`; the result of `_subscribe` is added to the subscriber; `_trySubscribe` sends a sync throw to `error`; `Subscriber._error` and `_complete` call `unsubscribe()` in `finally`. [^2]
- [Subject](https://rxjs.dev/guide/subject) — RxJS guide, living. Backs: a Subject multicasts to many observers, is both Observable and Observer; `BehaviorSubject` and `ReplaySubject` keep past values. [^3]
- [src/internal/Subject.ts at 7.8.1](https://github.com/ReactiveX/rxjs/blob/7.8.1/src/internal/Subject.ts) — RxJS source, tag 7.8.1. Backs: `_innerSubscribe` pushes the subscriber to `observers` and returns a `Subscription` that removes it. [^4]
- [packages/microservices/server/server-grpc.ts at v11.2.4](https://github.com/nestjs/nest/blob/v11.2.4/packages/microservices/server/server-grpc.ts) — NestJS source, tag v11.2.4 (same code in the installed `@nestjs/microservices` 11.2.4). Backs: `createStreamServiceMethod` awaits the handler and calls `writeObservableToGrpc`, which subscribes with `{ next, error, complete }`, unsubscribes on `cancelled`, and ends the call in its teardown. [^5]
- [no-floating-promises](https://typescript-eslint.io/rules/no-floating-promises/) — typescript-eslint, living. Backs: `ignoreVoid` defaults to true; voiding a Promise does not handle it, and its rejection stays unhandled; the rule needs type information. [^6]
- Local test with RxJS 7.8.1 on Node.js 24.22.1, 2026-12-18: subscribe-function run count, teardown after unsubscribe/complete/error, `subject.subscribe(subscriber)` versus an observer literal (values received and observers left), sync versus async throw, a Promise returned as teardown, a value sent before subscribe, a cancel during a pending `await`. Script and output: `../../research/rxjs/teardown-lab/`. Backs: How it works §1, §3–§7, §9, Worked example, Edge cases. [^7]
- [packages/core/router/router-response-controller.ts at v11.2.4](https://github.com/nestjs/nest/blob/v11.2.4/packages/core/router/router-response-controller.ts) — NestJS source, tag v11.2.4 (same code in the installed `@nestjs/core` 11.2.4). Backs: `sse()` sets `closeRequested` when the client disconnects and then does not subscribe the returned Observable; `finalize` aborts the request's `AbortController` on every terminal path. [^8]

## Related
- [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md) — the basics this doc builds on.
- [redis/lua-scripts-atomic-counters.md](../redis/lua-scripts-atomic-counters.md) — the acquire and release scripts behind the slot.
- [nestjs/microservices/grpc-and-brokers.md](../nestjs/microservices/grpc-and-brokers.md) — gRPC transport setup and status codes in NestJS.
- [software-design/messaging/delivery-semantics-and-idempotent-consumer.md](../software-design/messaging/delivery-semantics-and-idempotent-consumer.md) — how events reach every server that holds streams.

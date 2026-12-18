---
schema: knowledge-doc/v1
type: concept
topic: rxjs
status: verified
applies-to: ["RxJS 7.8.2", "Node.js 24.22.1"]
last-verified: 2026-12-18
last-updated: 2026-12-18
tags: [rxjs, subject, replaysubject, multicast, hot-observable, late-subscriber, buffer, relay]
---

# RxJS `Subject` and `ReplaySubject`: a list of listeners, with or without memory

## Summary
**TL;DR:** A plain `Observable` runs a stored function for each subscriber. A `Subject` stores no function: `subscribe(observer)` only adds the observer to a list, and `next(v)` sends `v` to everyone on the list at that moment. A value sent while the list is empty is lost. A `ReplaySubject` also keeps the values it has sent (all of them by default, or the last `n`) and replays them to each new subscriber, even after it has completed. Use a `Subject` when the listener is attached before the first value; use a `ReplaySubject` when values can arrive before the listener attaches.
**Use this when:** you see `new Subject()` or `new ReplaySubject()` and need to know what `.subscribe()` and `.next()` do inside it, or you relay values from one stream (a gRPC call, a Redis message) to another that subscribes later.
**Not this doc:** what an Observable, observer and subscriber are → [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md); stream teardown and async setup → [observable-subject-and-teardown.md](observable-subject-and-teardown.md).

## Problem
A service keeps one `frames` object per open stream so that other code (a Redis message handler, for example) can push into the stream later. Readers ask two things. First: `new Subject()` takes no callback, so what does `frames.subscribe(subscriber)` run? Second: a relay gets a frame from upstream before the downstream side has subscribed; is that frame delivered or dropped? The answer depends on the Subject type, and on the order of `subscribe` and `next`.

## Mental model
**Analogy:** a `Subject` is a live radio broadcast: whoever is tuned in hears it, whoever tunes in later missed it. A `ReplaySubject` is a broadcast with a recorder: a late listener first hears the recording, then the live show. After the show ends, a late listener of the recording still hears the recording and then "the end"; a late listener of the live show only hears "the end".

**Artifact:** what each type does, as simplified code (the real classes add `closed`, error and completion state):

```ts
class SimpleObservable<T> {              // new Observable(fn): fn runs once per subscribe
  constructor(private fn: (s: Observer<T>) => void) {}
  subscribe(observer: Observer<T>) { this.fn(observer); }
}

class SimpleSubject<T> {                  // new Subject(): no fn, only a list
  protected observers: Observer<T>[] = [];
  subscribe(observer: Observer<T>) { this.observers.push(observer); }
  next(v: T) { for (const o of [...this.observers]) o.next(v); }   // snapshot of the list
}

class SimpleReplaySubject<T> extends SimpleSubject<T> {
  private buffer: T[] = [];
  constructor(private size = Infinity) { super(); }
  next(v: T) { this.buffer.push(v); if (this.buffer.length > this.size) this.buffer.shift(); super.next(v); }
  subscribe(observer: Observer<T>) { super.subscribe(observer); for (const v of [...this.buffer]) observer.next(v); }
}
```

## How it works
1. **A Subject is both ends.** It is an Observable (others call `subscribe`) and an Observer (others call `next`, `error`, `complete`) ✅[^1]. That is why code can hand `frames` to a message handler that calls `frames.next(event)`, while the stream's subscriber listens with `frames.subscribe(subscriber)`.
2. **`subscribe` adds to a list; `next` walks it.** Each `next` sends the value to the observers registered at that moment ✅[^1][^3]. Measured: two listeners added before `next('payment')` both received it, and neither received `early`, sent before they subscribed ✅[^3].
3. **`next` walks a snapshot.** RxJS copies the list (`currentObservers = Array.from(observers)`) before looping ✅[^2]. Measured: a listener added from inside a `next` callback did not get that same value, only the next one ✅[^3].
4. **After `complete` or `error`, a Subject is stopped.** Later `next` calls are ignored, and a late subscriber gets `complete` or the same error at once, with no values ✅[^2][^3].
5. **Passing a `Subscriber` reuses it.** When the argument is already a `Subscriber` (for example the `subscriber` inside `new Observable((subscriber) => frames.subscribe(subscriber))`), RxJS uses it as is; an object literal is wrapped in a new `Subscriber` ✅[^2][^3]. The teardown doc measures what that changes on unsubscribe.
6. **`ReplaySubject(bufferSize = Infinity, windowTime = Infinity)`.** `next` stores the value (and, with a `windowTime`, its expiry time), trims the buffer, then sends it like a Subject ✅[^2]. A new subscriber is added to the list first, then gets a copy of the buffer, then live values ✅[^2]. With no arguments the buffer is unbounded ✅[^2][^3].
7. **A ReplaySubject replays after it has completed.** A late subscriber gets the buffered values, then `complete` ✅[^2][^3]. A plain Subject gives that subscriber only `complete`.
8. **`BehaviorSubject`** is the third common type: it holds exactly one current value (given at creation) and sends it to each new subscriber ✅[^1].

## Worked example
A relay receives frames from an upstream stream and must hand them to a downstream subscriber that attaches a little later (after an `await`, after response headers are written, and so on). Measured with RxJS 7.8.2 ✅[^3]:

| Step | `Subject` | `ReplaySubject()` |
|---|---|---|
| Upstream frame `payment` arrives; `frames.next('payment')` | List is empty | Buffer = `[payment]` |
| Downstream calls `frames.subscribe(...)` | Gets nothing: `payment` is lost | Gets `payment` at once |
| Next frame | Delivered | Delivered |

And for `ReplaySubject(2)` after `next('m1')`, `next('m2')`, `next('m3')`: a new subscriber gets `m2`, `m3`, then `m4` when it is sent ✅[^3].

Order matters for a plain Subject. Inside one stream's setup:

```ts
const frames = new Subject<Frame>();
frames.subscribe(subscriber);          // 1. attach the output first
handles.add({ keys, frames });         // 2. let other code push into it
frames.next({ kind: 'connected' });    // 3. the first frame reaches the subscriber
```

Swap 1 and 3, and `connected` is lost ✅[^3].

## Edge cases
| Case | What happens | Notes |
|---|---|---|
| `subject.next(v)` with no subscriber | `v` is dropped ✅[^3] | Use `ReplaySubject` or subscribe first |
| Subscribe from inside a `next` callback | The new listener misses the current value ✅[^3] | Snapshot of the list |
| Subscribe after `complete()` | Subject: only `complete`; ReplaySubject: buffer, then `complete` ✅[^3] | |
| Subscribe after `error(e)` | Subject: the error at once ✅[^3] | |
| `next` after `complete()` | Ignored ✅[^2][^3] | Also for ReplaySubject: nothing new is buffered |
| `new ReplaySubject()` on a long stream | Every value is kept until the subject is dropped ✅[^2] | Pass a `bufferSize` if values are many or large |
| `ReplaySubject(0)` | Treated as 1 (`Math.max(1, bufferSize)`) ✅[^2] | |

### Common explanations that are not exact
| Claim | What the source and the lab show |
|---|---|
| "The `{ next, error, complete }` object you pass is the `subscriber` the callback gets" | It is wrapped in a `Subscriber` unless it already is one ✅[^2][^3]; see [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md) |
| "A NestJS HTTP handler that returns an Observable sends the first value" | Nest sends the last value, after `complete` (`lastValueFrom`); see [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md) |
| "A `@GrpcMethod` returning an Observable always streams like `@Sse()`" | Only for an rpc declared with a response stream; see [nestjs/microservices/grpc-stream-errors-and-metadata.md](../nestjs/microservices/grpc-stream-errors-and-metadata.md) |
| "A ReplaySubject keeps the last N values" | Only when N is given; the default is unbounded ✅[^2][^3] |

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| `Subject`, subscribed before the first `next` | No memory per stream | Every value sent before subscribing is lost |
| `ReplaySubject()` (unbounded) | Nothing is lost across a gap between producer and consumer | Holds every value for the subject's lifetime |
| `ReplaySubject(n)` / `windowTime` | Bounded memory | Older values are dropped for late subscribers |
| `BehaviorSubject(initial)` | Late subscribers always get the current state | Only one value; needs an initial value |

## Takeaways
- Read `subject.subscribe(o)` as "add `o` to the list" and `subject.next(v)` as "send `v` to the list as it is now".
- With a plain Subject, subscribe the output before the first `next`. [rule-candidate]
- In a relay where the consumer subscribes after values may arrive, use a `ReplaySubject`, bounded if the stream is long. [rule-candidate]

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-18
- Lab run 2026-12-18 with RxJS 7.8.2 on Node.js 24.22.1: `../../research/rxjs/subject-replay-lab/`.

## References
- [Subject](https://rxjs.dev/guide/subject) — RxJS guide, living. Backs: a Subject is an Observable and an Observer, multicasts to its registered observers, `BehaviorSubject` holds a current value, `ReplaySubject` records values for new subscribers. [^1]
- [RxJS 7.8.2 `Subject.ts` and `ReplaySubject.ts`](https://github.com/ReactiveX/rxjs/blob/7.8.2/src/internal/ReplaySubject.ts) — ReactiveX, tag 7.8.2 (read in the installed `dist/cjs/internal/Subject.js`, `ReplaySubject.js`, `Observable.js`, 2026-12-18). Backs: the snapshot `currentObservers`, `isStopped`/`hasError` and `_checkFinalizedStatuses`, `isSubscriber`, ReplaySubject defaults `Infinity`, `Math.max(1, …)`, inner subscribe before the buffer copy is replayed. [^2]
- Local lab, 2026-12-18: `../../research/rxjs/subject-replay-lab/subject-replay.cjs` and `output.txt`. Backs: every "measured" statement and the Worked example. [^3]

## Related
- [observable-observer-and-subscriber.md](observable-observer-and-subscriber.md) — the basics this doc builds on.
- [observable-subject-and-teardown.md](observable-subject-and-teardown.md) — one Subject per stream, teardown, async setup.
- [nestjs/request-pipeline/sse-handler-lifecycle.md](../nestjs/request-pipeline/sse-handler-lifecycle.md) — the gap between a handler's Promise and Nest's subscription, where a ReplaySubject is needed.

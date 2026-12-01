---
schema: knowledge-doc/v1
type: concept
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/platform-express)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "PostgreSQL 17.12 via pg 8.23.1", "async-mutex 0.5.0", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [nestjs, concurrency, event-loop, singleton, race-condition, lost-update, mutex, replicas]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# The NestJS concurrency model: one event loop, shared singletons, many replicas

## Summary
**TL;DR:** A NestJS process runs all request handlers on one JavaScript thread, so two requests never execute JavaScript at the same instant, but they interleave at every `await` ✅[^node-loop][^lab]. Singletons are shared by every concurrent request ✅[^docs-scopes], so a read, an `await`, then a write on a singleton's field loses updates (100 concurrent increments left the counter at 1), and a per-request value in a field leaks to other requests (195 of 200 answers wrong) ✅[^lab]. A mutex inside the process fixes that process only: two processes guarded by their own mutex still lost 99 of 200 database increments ✅[^lab].
**Use this when:** you write state into a provider, debug results that are wrong only under load, add a lock, or plan to run more than one instance of a service.
**Not this doc:** per-request data without fields → `nestjs/concurrency/request-context-and-async-local-storage.md`; which database guard to use → `nestjs/concurrency/choosing-a-concurrency-guard.md`; the end-to-end story → `nestjs/concurrency/synchronization-deep-dive.md`; data races between threads in other languages → `concurrency/shared-state-and-data-races.md`.

## Problem
Developers coming from thread-per-request servers read "single-threaded" as "no concurrency bugs". Three kinds of bugs still appear in NestJS services, and only under concurrent load:
- **Lost update:** two requests read the same value, both `await` something, both write back.
- **Leaked request data:** a singleton stores "the current user" in a field; another request overwrites it during an `await`.
- **Blocking:** one request runs a long synchronous loop and every other request waits.

And when the service runs as several replicas (copies of the process behind a load balancer), any lock or cache that lives in one process's memory stops protecting anything.

## Mental model
**Analogy:** one cook with many orders. The cook (the event loop) works on one order at a time and never does two things at once. But every time an order needs the oven (an `await` on the database or the network), the cook puts it aside and picks up another order. If two orders share one notepad (a singleton's field), the cook can write order B's note over order A's while A is in the oven. A second kitchen (a replica) has its own cook and its own notepads: a "do not disturb" sign in kitchen 1 means nothing in kitchen 2.

**Artifact:** the lost update, as code:
```ts
@Injectable()
class CounterService {
  private count = 0;
  async incrementUnsafe() {
    const current = this.count;   // 1. read
    await sleep(1);               // 2. yield: other requests run here
    this.count = current + 1;     // 3. write back a stale value
  }
}
```

## How it works
Three actors decide what runs when:
- **The event loop** — its job: run one JavaScript callback at a time, via the queue of ready callbacks.
- **Your handler** — its job: run synchronously until its next `await`, via the async function's code.
- **Other processes (replicas)** — their job: run the same code with their own memory, via the operating system.

1. **One thread runs JavaScript.** Node.js runs JavaScript in the event loop, and uses a worker pool for some expensive tasks such as file I/O; while the event loop runs one callback, it cannot serve other clients ✅[^node-loop].
2. **Nest shares almost everything.** Connection pools and singleton services are shared across incoming requests; Node.js does not use the thread-per-request model ✅[^docs-scopes].
3. **Interleaving happens at `await`.** An async handler runs until its first `await`; the event loop then runs other ready callbacks, including other requests' handlers, before resuming it ✅[^lab]. Code with no `await` between a read and a write cannot be interleaved: the synchronous `count += 1` gave 100 of 100 ✅[^lab].
4. **An in-process mutex serializes one process.** `async-mutex`'s `runExclusive()` makes the second caller wait until the first callback's promise settles; 100 concurrent locked increments gave 100 ✅[^lab].
5. **Replicas share only external state.** Two processes have two heaps and two mutexes. Anything both must agree on has to be decided by a shared system, usually the database: a single atomic `UPDATE`, a row lock, a unique constraint or an advisory lock ✅[^lab].

```
process 1 (event loop)               PostgreSQL                 process 2 (event loop)
 req A: read n=5 ───────────────────►                ◄──────────── req C: read n=5
 req A: await ...  (mutex 1 held)                      (mutex 2 held)  req C: await ...
 req A: write n=6 ──────────────────►  n=6
                                        n=6  ◄──────────────────── req C: write n=6   (lost)
```

## Worked example
Three probes on NestJS 12.6.3: HTTP rows on the Express adapter, the two-process rows as application contexts writing to PostgreSQL 17.12 ✅[^lab]:

| Scenario | Setup | Expected | Observed |
|---|---|---|---|
| Synchronous increment | 100 concurrent `POST /sync`, `count += 1` | 100 | 100 |
| Read, `await`, write | 100 concurrent `POST /unsafe` | 100 | 1 |
| Same, inside `mutex.runExclusive()` | 100 concurrent `POST /locked` | 100 | 100 |
| User id kept in a singleton field across an `await` of 0–5 ms | 200 concurrent `GET /field/userN` | 0 wrong | 195 wrong (198 in a second run) |
| Same value kept in a local variable | 200 concurrent `GET /local/userN` | 0 wrong | 0 wrong |
| Same field, but the service is `Scope.REQUEST` | 200 concurrent requests | 0 wrong | 0 wrong; 200 controllers and 200 services constructed |
| A 300 ms busy loop in one handler | `GET /fast` sent 30 ms after `GET /cpu`, server in its own process, 5 runs | `GET /fast` alone: median 1.5 ms | median 274.1 ms (271–277 ms) |
| Two processes, each with its own `async-mutex`, 100 read-then-write increments each on one PostgreSQL row | 2 × 100 | 200 | 101 |
| Two processes, one atomic `UPDATE counters SET n = n + 1` | 2 × 100 | 200 | 200 |
| Two processes, `SELECT … FOR UPDATE` then `UPDATE` in a transaction | 2 × 100 | 200 | 200 |

The blocked request waited about 270 ms, the rest of the 300 ms loop after it arrived: it could not even be parsed until the loop ended.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The docs call singletons "fully safe" | True for memory safety: two threads never touch one object ✅[^docs-scopes]. Not true for a read–`await`–write sequence: 1 of 100 increments survived ✅[^lab] | "Safe" there means no thread-level data race; interleaving at `await` is still possible ✅[^lab] |
| A field set and read with no `await` in between | Correct ✅[^lab] | Synchronous code runs to completion ✅[^node-loop] |
| A `Map` cache or counter in a singleton, several replicas | One independent copy per replica. Caches were not measured; the same separation showed in the two-process probe, where each process's mutex guarded only its own 100 increments (101 of 200) ✅[^lab] | Each process has its own memory |
| CPU-heavy work in a handler (measured with a 300 ms busy loop) | Every request on that process waits ✅[^lab] | The event loop is blocked ✅[^node-loop] |
| An in-process mutex as the guard for shared data | Serializes the callers of one process (100 of 100 on an in-memory counter) ✅[^lab]; stops protecting a database row as soon as a second process writes it (101 of 200) ✅[^lab] | A second process has its own mutex |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Stateless singletons, state in the database | Correct with any number of replicas | Every guarantee must be expressed in SQL or another shared store |
| In-process mutex (`async-mutex`) | Simple; serializes one process ✅[^lab] | Useless across replicas ✅[^lab]; a slow holder delays every waiter |
| Request scope for per-request fields | Correct per request ✅[^lab] | About 2.3× server CPU per request in the lab (`nestjs/fundamentals/injection-scopes.md`) |
| Move CPU work to worker threads or a queue | Keeps the event loop responsive ✅[^node-loop] | Message passing and pool sizing |

## Takeaways
- Never keep per-request data in a singleton's fields; pass it as arguments or use `AsyncLocalStorage`. [rule-candidate]
- Treat every `await` between a read and a write of shared state as a race; make the write atomic in the database instead. [rule-candidate]
- Do not rely on an in-process mutex or cache for correctness in a service that runs, or may one day run, as more than one replica. [rule-candidate]
- Keep CPU-heavy work off request handlers.

## Verification status
- Verified: 25 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probes `probe-singleton-races`, `probe-blocking`, `probe-two-processes`. [^lab]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes) — NestJS, living. Rank 1. Backs: almost everything shared across requests; no thread-per-request model; singletons "fully safe". [^docs-scopes]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: JavaScript runs in the event loop; a blocked thread cannot serve other clients; the worker pool. [^node-loop]

## Related
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — database-side guards for the cases above.
- `nestjs/concurrency/request-context-and-async-local-storage.md` — per-request data without fields or request scope.
- `concurrency/shared-state-and-data-races.md` — data races in multi-threaded languages.
- `javascript/best-practices/nodejs-event-loop-and-threads.md` — keeping the event loop free.

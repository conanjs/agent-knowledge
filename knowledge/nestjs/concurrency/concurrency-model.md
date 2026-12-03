---
schema: knowledge-doc/v1
type: concept
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/platform-express)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "PostgreSQL 17.12 via pg 8.23.1", "async-mutex 0.5.0", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)", "timings: macOS arm64 lab of 2026-12-01, and Windows 11 x64 native (Smart App Control off), Node.js 24.22.1, Express 5.3.0, on a quiet machine on 2026-12-03"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [nestjs, concurrency, event-loop, singleton, race-condition, lost-update, mutex, replicas]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# The NestJS concurrency model: one event loop, shared singletons, many replicas

## Summary
**TL;DR:** A NestJS process runs all request handlers on one JavaScript thread, so two requests never execute JavaScript at the same instant, but they interleave at every `await` that waits for I/O or a timer ✅[^node-loop][^lab][^review-rerun]. Singletons are shared by every concurrent request ✅[^docs-scopes], so a read, an `await`, then a write on a singleton's field loses updates (100 concurrent increments left the counter at 1), and a per-request value in a field leaks to other requests (195 of 200 answers wrong) ✅[^lab]. A mutex inside the process fixes that process only: two processes guarded by their own mutex still lost about half of 200 database increments (101 of 200 survived in the lab run; the count varies from run to run) ✅[^lab][^review-rerun].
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
3. **Interleaving happens at `await`s that wait.** An async handler runs until its first `await`; if the awaited promise is still pending (a query, a network call, a timer), the event loop runs other ready callbacks, including other requests' handlers, before resuming it ✅[^lab]. An `await` on an already-settled promise does not return to the event loop: read, `await Promise.resolve()`, write kept 100 of 100 increments, while awaiting `setImmediate` or a 0 ms timer kept 1 of 100 ✅[^review-rerun]. Code with no `await` between a read and a write cannot be interleaved: the synchronous `count += 1` gave 100 of 100 ✅[^lab].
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
| Same, Windows 11 x64 native, run alone on a quiet machine | `GET /fast` sent 30 ms after `GET /cpu`, server in its own process, 5 runs | `GET /fast` alone: median 1.0 ms (0.9–1.4 ms) | median 269.7 ms (269.2–271.0 ms) ✅[^quiet] |
| Two processes, each with its own `async-mutex`, 100 read-then-write increments each on one PostgreSQL row | 2 × 100 | 200 | 101 (one run; 100 to 120 in nine review re-runs ✅[^review-rerun]) |
| Two processes, one atomic `UPDATE counters SET n = n + 1` | 2 × 100 | 200 | 200 |
| Two processes, `SELECT … FOR UPDATE` then `UPDATE` in a transaction | 2 × 100 | 200 | 200 |

The blocked request waited about 270 ms, the rest of the 300 ms loop after it arrived: it could not even be parsed until the loop ended. The native Windows run gave the same wait, 269.2 to 271.0 ms ✅[^quiet], so the delay comes from the loop's length, not from the machine.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The docs call singletons "fully safe" | True for memory safety: two threads never touch one object ✅[^docs-scopes]. Not true for a read–`await`–write sequence: 1 of 100 increments survived ✅[^lab] | "Safe" there means no thread-level data race; interleaving at `await` is still possible ✅[^lab] |
| A field set and read with no `await` in between | Correct ✅[^lab] | Synchronous code runs to completion ✅[^node-loop] |
| A `Map` cache or counter in a singleton, several replicas | One independent copy per replica. Caches were not measured; the same separation showed in the two-process probe, where each process's mutex guarded only its own 100 increments (101 of 200 in the lab run) ✅[^lab] | Each process has its own memory |
| CPU-heavy work in a handler (measured with a 300 ms busy loop) | Every request on that process waits ✅[^lab] | The event loop is blocked ✅[^node-loop] |
| An in-process mutex as the guard for shared data | Serializes the callers of one process (100 of 100 on an in-memory counter) ✅[^lab]; stops protecting a database row as soon as a second process writes it (101 of 200 in the lab run) ✅[^lab] | A second process has its own mutex |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Stateless singletons, state in the database | Correct with any number of replicas | Every guarantee must be expressed in SQL or another shared store |
| In-process mutex (`async-mutex`) | Simple; serializes one process ✅[^lab] | Useless across replicas ✅[^lab]; a slow holder delays every waiter |
| Request scope for per-request fields | Correct per request ✅[^lab] | About 2.3× server CPU per request in the macOS lab, 1.7× to 1.8× natively on Windows (`nestjs/fundamentals/injection-scopes.md`) |
| Move CPU work off the event loop, to `worker_threads` ✅[^node-workers], a pool of child processes ✅[^node-loop] or a queue whose jobs run in other processes ✅[^docs-queues] | Keeps the event loop responsive ✅[^node-loop] | Message passing (objects are serialized) and pool sizing ✅[^node-loop] |

## Takeaways
- Never keep per-request data in a singleton's fields; pass it as arguments or use `AsyncLocalStorage`. [rule-candidate]
- Treat every `await` between a read and a write of shared state as a race; make the write atomic in the database instead. [rule-candidate]
- Do not rely on an in-process mutex or cache for correctness in a service that runs, or may one day run, as more than one replica. [rule-candidate]
- Keep CPU-heavy work off request handlers.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probes `probe-singleton-races`, `probe-blocking`, `probe-two-processes`. [^lab]
- Local review re-run, 2026-12-02, on a shared Windows 11 x64 host (Docker linux/amd64, Intel i7-10750H): probes rebuilt from this doc's descriptions, compiled with TypeScript 6.0.3 under the lab's `tsconfig.json` and run in `node:24.22.1-bookworm-slim` (digest `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`) with NestJS 12.6.3 on Express, against `postgres:17.12` (digest `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`) through pg 8.23.1, with async-mutex 0.5.0. A singleton's counter read, then `await` X, then written back, 100 concurrent `POST`s, 3 runs per X, in three sessions: `await Promise.resolve()` and an `async` function with no I/O kept 100, 100, 100; `setImmediate`, a 0 ms timer and a 1 ms timer kept 1, 1, 1. Two forked application contexts, each with its own `async-mutex`, 100 read-then-write increments each on one row: 111, 112 and 101 of 200 in one session, 100, 100 and 100 in another, 105, 100 and 120 in a third; one atomic `UPDATE`, and `SELECT … FOR UPDATE` then `UPDATE`, gave 200 in every run. Counts only; no timing from this machine is used. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^review-rerun]
- `research/nestjs/review-lab-2026-12-02/timing-windows-native-2026-12-03.txt` — quiet-machine timing run on 2026-12-03 (2026-12-02 17:35 UTC), Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel i7-10750H, the official Node.js 24.22.1 Windows x64 build, NestJS 12.6.3 on Express 5.3.0, TypeScript 6.0.3, run alone with no other lab job: `node dist/probe-blocking.js` from `concurrency/` of that lab (a probe rebuilt from this doc's description: a 300 ms `Date.now()` busy loop in `GET /cpu`, `GET /fast` sent 30 ms later, 20 warm-up requests, 5 runs each). `GET /fast` alone 1.0, 1.0, 0.9, 1.2, 1.4 ms; 30 ms after `GET /cpu` 271.0, 270.0, 269.7, 269.2, 269.7 ms. [^quiet]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes) — NestJS, living. Rank 1. Backs: almost everything shared across requests; no thread-per-request model; singletons "fully safe". [^docs-scopes]
- [Don't Block the Event Loop (or the Worker Pool)](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop) — Node.js project, living. Rank 1. Backs: JavaScript runs in the event loop; a blocked thread cannot serve other clients; the worker pool; offloading to your own pool of child processes, its serialization cost and pool sizing. [^node-loop]
- [Worker threads (Node.js v24)](https://nodejs.org/docs/latest-v24.x/api/worker_threads.html) — Node.js project, living. Rank 1. Backs: workers (threads) for CPU-intensive JavaScript operations. [^node-workers]
- [Queues](https://docs.nestjs.com/techniques/queues) — NestJS, living. Rank 1. Backs: queues break up monolithic tasks that may otherwise block the Node.js event loop, by delegating CPU-intensive work to other processes. [^docs-queues]

## Related
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — database-side guards for the cases above.
- `nestjs/concurrency/request-context-and-async-local-storage.md` — per-request data without fields or request scope.
- `concurrency/shared-state-and-data-races.md` — data races in multi-threaded languages.
- `javascript/best-practices/nodejs-event-loop-and-threads.md` — keeping the event loop free.

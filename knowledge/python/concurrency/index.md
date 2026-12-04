---
schema: topic-index/v1
kind: subtopic
topic: python/concurrency
last-updated: 2026-12-04
---

# Python concurrency

Running work at the same time in Python: threads and the global interpreter lock (GIL), processes and the `multiprocessing` start methods, the `concurrent.futures` executors, subinterpreters and the free-threaded build; single-threaded concurrency with `asyncio` coroutines, tasks, cancellation and timeouts; and synchronization: locks, conditions, semaphores, events, barriers and queues for threads, processes and tasks, and the bridges between threads and an event loop. Measured in CPython 3.15.2, in both the default GIL build and the free-threaded build (`python3.15t`). Not covered: cross-language theory such as structured concurrency and data races (see `concurrency/`); the practices that follow from these docs are in `python/best-practices/concurrency-and-synchronization.md`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [threads-processes-and-the-gil.md](threads-processes-and-the-gil.md) | concept | The GIL and what it means for threads; `threading` and `queue` basics; data races; `multiprocessing` start methods; the three executors; subinterpreters; the free-threaded build; CPU timings measured on both builds (4 threads: 0.98x with the GIL, 3.61x without) | verified |
| [asyncio-coroutines-and-tasks.md](asyncio-coroutines-and-tasks.md) | concept | Coroutines versus tasks, `asyncio.run`, cooperative switching at `await`, `gather` versus `TaskGroup`, cancellation, timeouts, `to_thread`, queues and semaphores, async iteration, debug mode, 3.14 introspection | verified |
| [synchronization-primitives.md](synchronization-primitives.md) | concept | How to choose and combine synchronization primitives: what each one guards, the same primitive in `threading`, `multiprocessing` and `asyncio`, a bounded producer-consumer pipeline run on both builds, and the mistakes that lose updates or hang | verified |
| [synchronization-deep-dive.md](synchronization-deep-dive.md) | deep-dive | The lab notebook for synchronization: 30 examples of the primitives for threads (run on both builds), processes and `asyncio` (run on the default build), with their verbatim output, including lost updates, lost wake-ups, deadlock detection, thread-safe calls into the event loop, `ContextVar` versus `threading.local`, and process-shared values | verified |
| [subinterpreters.md](subinterpreters.md) | concept | `concurrent.interpreters` and `InterpreterPoolExecutor` (3.14+): isolation, what crosses between interpreters (copies, `memoryview`, `Queue`), `NotShareableError` and `ExecutionFailed`, extension modules that refuse to load, and why they are not a sandbox; lab on 3.15.2 | verified |
| [subinterpreters-deep-dive.md](subinterpreters-deep-dive.md) | deep-dive | The lab notebook for subinterpreters: 14 probes with their raw output on 3.15.2, the executor's exception path in its source, a compiled single-phase extension, and three places where the lab and a first reading of the docs differ | draft |

## References
- [Concurrent Execution](https://docs.python.org/3/library/concurrency.html) — Python Software Foundation, living. Backs: subtopic scope.
- [asyncio — Asynchronous I/O](https://docs.python.org/3/library/asyncio.html) — Python Software Foundation, living. Backs: subtopic scope.

## Related
- `concurrency/` — structured concurrency, blocking in async runtimes, shared state and data races across languages.
- `python/learning-path.md` — the order to read the `python/` docs in.

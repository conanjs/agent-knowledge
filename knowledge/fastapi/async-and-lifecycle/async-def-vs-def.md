---
schema: knowledge-doc/v1
type: concept
topic: fastapi/async-and-lifecycle
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "AnyIO 4.16.0", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, anyio, async, thread-pool, blocking, run_in_threadpool, to_thread, capacity-limiter]
derived-from: [fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md]
ranked-sources: true
---

# FastAPI `async def` versus `def`: the event loop and the thread pool

## Summary
**TL;DR:** FastAPI awaits an `async def` path operation function on the event loop, and runs one declared with plain `def` in an external thread pool that it then awaits, because calling it directly would block the server; dependencies follow the same rule ✅[^async]. The pool is AnyIO's default worker thread limiter: 40 tokens, shared by `def` endpoints, sync dependencies, `FileResponse`, `UploadFile` and sync background tasks ✅[^st-pool]. A blocking call inside `async def` holds up every other request: in the lab, five concurrent `time.sleep(0.5)` requests took 2.63 s and a `/ping` sent with them waited 2.62 s ✅[^lab].
**Use this when:** choosing `async def` or `def` for a path operation or dependency, calling a blocking library from async code, sizing the thread pool, or a FastAPI service is slow under load while its CPU is mostly idle.
**Not this doc:** when `yield` cleanup runs and the dependency `scope` values → `fastapi/dependencies/`; lifespan and background tasks → `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md`; streaming responses → `fastapi/async-and-lifecycle/websockets-and-streaming.md`; why a blocking call stalls any cooperative event loop → `concurrency/blocking-in-async-runtimes.md`.

## Problem
One keyword decides where FastAPI runs a function, and a wrong choice passes every functional test and fails only under concurrency. A production team believed FastAPI handled requests on many operating-system (OS) threads and event loops; in fact `async def` handlers run on a single event loop on the main thread and only sync handlers run on a thread pool, so the synchronous message-queue call inside their `async def` webhook handler blocked the whole web server ✅[^shippo]. Their first load test, 500 requests per second offered for 5 seconds, gave 59% success at 42 requests per second (RPS) ✅[^shippo]. The other choice has a ceiling too: every `def` function FastAPI or Starlette sends to the pool shares the same 40 tokens ✅[^st-pool].

## Mental model
**Analogy:** the event loop is one waiter serving many tables. Whenever a dish needs time (an `await`), the waiter moves on to another table. A `def` function is a dish only the back kitchen can make, and the kitchen has 40 cooks. If the waiter starts cooking at one table (a blocking call inside `async def`), every table waits; if 41 dishes are ordered at once, the 41st waits for a free cook.

**Artifact:** where each function runs.
```python
@app.get("/a")
async def a():                        # awaited on the event-loop thread
    return (await client.get(url)).json()   # must never block

@app.get("/b")
def b():                              # runs on an AnyIO worker thread: 1 of 40 tokens
    return requests.get(url).json()   # blocking is fine here

def helper():                         # FastAPI does not call it: it runs where you call it
    ...
```

## How it works
1. **Path operation functions.** When a route is built, FastAPI computes `is_coroutine` once for the endpoint ✅[^routing]. On each request a coroutine function is awaited directly; any other callable is passed to `run_in_threadpool` and awaited ✅[^routing].
2. **Dependencies.** A plain dependency that is a coroutine function is awaited; any other callable runs through `run_in_threadpool` ✅[^deps-src]. A `yield` dependency written as an async generator becomes an async context manager; a sync generator becomes a context manager wrapped with `contextmanager_in_threadpool` ✅[^deps-src]. Sub-dependencies may mix both kinds, and the `def` ones run on a thread from the pool instead of being awaited ✅[^async].
3. **What the lab saw.** A `def` dependency and a `def` handler ran on a thread named `AnyIO worker thread`; an `async def` dependency and handler ran on the event-loop thread ✅[^lab]. A sync `yield` dependency's setup and cleanup, and the `__init__` of a class used as a dependency, also ran on a worker thread ✅[^lab].
4. **Functions you call yourself.** FastAPI only decides for the functions it calls for you, path operation functions and dependencies; a `def` utility function you call is called directly, as written, not in a thread pool, and an `async def` one must be awaited by your code ✅[^async].
5. **Background tasks and streams.** A `BackgroundTask` awaits an async callable and runs a sync one through `run_in_threadpool` ✅[^background]. `StreamingResponse` uses an async iterable as it is and wraps a sync iterable with `iterate_in_threadpool` ✅[^responses]; for `EventSourceResponse`, FastAPI iterates an async generator directly and wraps a sync one the same way ✅[^routing].
6. **WebSocket endpoints.** FastAPI's WebSocket handler awaits the endpoint directly and has no thread-pool branch ✅[^routing]. In the lab a plain `def` WebSocket endpoint failed with `TypeError: 'NoneType' object can't be awaited` ✅[^lab].
7. **The pool and its limit.** Starlette runs synchronous code with `anyio.to_thread.run_sync` ✅[^st-pool]. The default AnyIO worker thread limiter has 40 tokens, so `to_thread.run_sync` calls without an explicit `limiter` spawn at most 40 threads ✅[^anyio]. The limit is shared with other libraries; FastAPI's sync dependencies use the same capacity ✅[^st-pool]. Setting `anyio.to_thread.current_default_thread_limiter().total_tokens = 100` raises it to 100 ✅[^st-pool], and more threads may cost performance and memory ✅[^st-pool].
8. **Offloading one call from `async def`.** `run_in_threadpool`, imported from `fastapi.concurrency`, sends one blocking call to the pool and awaits it, as in `await run_in_threadpool(producer.send_message, body_str)` ✅[^shippo]. AnyIO copies the current context into the worker thread, so context variables can be read there, but changes made in the thread do not propagate back to the calling task ✅[^anyio]. While the task waits for the thread it is shielded from cancellation by default ✅[^anyio].

## Worked example
Lab probes `p01` and `p02`: requests sent in process through httpx's ASGI transport, no network ✅[^lab].

| Probe | Handler | Observed |
|---|---|---|
| `p02` | 5 concurrent `async def` handlers calling `time.sleep(0.5)`, plus one `/ping` | 2.63 s in all; `/ping` answered after 2.62 s |
| `p02` | the same with `def` handlers | 0.57 s; `/ping` after 0.07 s |
| `p02` | `async def` with `await asyncio.sleep(0.5)` | 0.53 s; `/ping` after 0.03 s |
| `p01` | 100 concurrent `def` handlers sleeping 1 s, default limiter | `total_tokens` 40; peak 40 running at once; 5.69 s |
| `p01` | the same after `total_tokens = 100` | peak 100 running at once; 1.87 s |

Reading the table: 5 × 0.5 s = 2.5 s, so the five blocking `async def` requests ran one after another and the ping queued behind them; `def` moved the sleeps to worker threads and the loop stayed free. With 40 tokens, calls 41 to 100 waited for a free token; with 100 tokens the run took 1.87 ÷ 5.69 ≈ 0.33 of the time.

The production team's fix, in the same load test: moving the blocking call to `run_in_threadpool` gave 78% success at 55 RPS, and raising the pool to 100 threads 85% at 61 RPS; then creating the queue client once instead of per request brought 99% success at 150 RPS; then a plain `def` handler, an `async def` dependency that reads the body, and a limit of 200 threads brought 100% at 195 RPS ✅[^shippo].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A blocking call inside a dependency | The team's profile found a dependency, `Producer = Depends(Producer)`, building a queue client that called the queue service on every request; the post says this still blocked the main server thread ✅[^shippo] | The post does not show the class; in 0.168.1 any non-coroutine dependency goes through `run_in_threadpool` ✅[^deps-src], so a sync class constructor would run on a worker (as in the lab ✅[^lab]). The fix that held either way: build the client once ✅[^shippo], for example as a lifespan dependency, which FastAPI recommends for startup and shutdown logic ✅[^lifespan] |
| A 41st concurrent `def` call | Waits until a token is free ✅[^lab] | 40 tokens by default ✅[^anyio] |
| Many slow `def` endpoints next to sync dependencies and `FileResponse` | They compete for the same 40 tokens ✅[^st-pool] | FastAPI's Stream Data page advises plain `def` to avoid blocking file reads ✅[^stream] but does not mention the shared limit |
| Trivial compute-only path operation declared `def` "for speed" | Slower, not faster: in FastAPI the effect is the opposite of the tiny gain other frameworks give ✅[^async] | The call is sent to the thread pool and awaited ✅[^async] |
| `async def` endpoint calling a blocking `def` helper | The helper is called directly, not in the thread pool ✅[^async], so it blocks the loop like any blocking call inside `async def` | FastAPI only dispatches the functions it calls for you ✅[^async] |
| `asyncio`'s default thread pool executor | Not limited by the 40 tokens ✅[^anyio] | AnyIO's default limiter does not affect `asyncio`'s default executor ✅[^anyio] |
| Cancelling a request whose task waits on a worker thread | The task stays shielded until the thread finishes; with `abandon_on_cancel=True` it may be cancelled, but the thread keeps running and only its result is ignored ✅[^anyio] | Python cannot stop code running in a thread ✅[^anyio] |
| A plain `def` WebSocket endpoint | `TypeError` in the lab ✅[^lab] | The WebSocket path awaits the endpoint ✅[^routing] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `async def` + an async library | Runs on the loop; FastAPI's advice when a library tells you to call it with `await` ✅[^async] | One forgotten blocking call stalls every request ✅[^lab] |
| Plain `def` | Safe for blocking libraries; FastAPI's advice for libraries without `await` support, including most database libraries, and when you just don't know ✅[^async] | Takes one of 40 shared tokens per call ✅[^st-pool] |
| `async def` + `run_in_threadpool` for one call | Keeps the rest of the handler async ✅[^shippo] | Same shared pool; the team later replaced it with a plain `def` handler and listed "avoiding explicit calls to the worker thread pool" in its summary ✅[^shippo] |
| Raising `total_tokens` | More concurrent sync work: 100 tokens cut the lab run from 5.69 s to 1.87 s ✅[^lab] | May have a performance and memory impact ✅[^st-pool] |

## Takeaways
- Declare a path operation or dependency `async def` only if everything it calls is awaited or trivially fast; otherwise use plain `def`. [rule-candidate]
- Never call a blocking library from `async def` without offloading it; a blocking helper you call yourself is not offloaded for you. [rule-candidate]
- Count the 40 tokens across `def` endpoints, sync dependencies, sync background tasks and file responses before blaming the server; raise `total_tokens` at startup only after measuring.
- Never declare a WebSocket endpoint with plain `def`. [rule-candidate]
- Create clients and pools once, not in a per-request dependency.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Concurrency and async / await](https://fastapi.tiangolo.com/async/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: `def` in an external thread pool, dependencies and sub-dependencies, utility functions, trivial compute, which keyword to choose. [^async]
- [Lifespan Dependencies](https://fastapi.tiangolo.com/advanced/lifespan/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: lifespan dependencies recommended for startup and shutdown logic. [^lifespan]
- [Stream Data](https://fastapi.tiangolo.com/advanced/stream-data/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: plain `def` advised for blocking file reads. [^stream]
- [fastapi/routing.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: `is_coroutine`, endpoint dispatch, `EventSourceResponse` iteration, the WebSocket handler. [^routing]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: dependency dispatch, `yield` dependencies and `contextmanager_in_threadpool`. [^deps-src]
- [Thread Pool](https://starlette.dev/threadpool/) — Starlette, living (read 2026-12-16). Rank 1. Backs: what uses the pool, `anyio.to_thread.run_sync`, 40 tokens shared, raising the limit and its cost. [^st-pool]
- [starlette/responses.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/responses.py) — Starlette, 2026. Rank 1. Backs: `StreamingResponse` and `iterate_in_threadpool`. [^responses]
- [starlette/background.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/background.py) — Starlette, 2026. Rank 1. Backs: sync background tasks through `run_in_threadpool`. [^background]
- [Working with threads (docs/threads.rst at 4.16.0)](https://github.com/agronholm/anyio/blob/4.16.0/docs/threads.rst) — AnyIO, 2026. Rank 1. Backs: the default limiter of 40, context copying, cancellation shielding, `abandon_on_cancel`, `asyncio`'s executor not affected. [^anyio]
- [Why is my FastAPI throughput so low?](https://goshippo.com/blog/why-is-my-fastapi-throughput-so-low) — Shippo engineering blog, 2024. Rank 4. Backs: the misconception and its harm, the load-test figures, `run_in_threadpool` in a handler, the blocking dependency, the summary of the fix. [^shippo]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p01`, `p02`, `p03`, `p15`. [^lab]
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the full investigation, with the production case step by step.
- `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md` — creating clients once at startup; sync background tasks on the pool.
- `fastapi/async-and-lifecycle/websockets-and-streaming.md` — sync and async iterators in streaming responses.
- `fastapi/dependencies/` — dependency caching, `yield` dependencies and their scopes.
- `concurrency/blocking-in-async-runtimes.md` — why a blocking call stalls a cooperative event loop, across languages.
- `python/concurrency/asyncio-coroutines-and-tasks.md` — coroutines, tasks and the `asyncio` event loop.
- `python/concurrency/threads-processes-and-the-gil.md` — what worker threads can and cannot speed up.
- `python/concurrency/synchronization-primitives.md` — `asyncio.to_thread` and locks.

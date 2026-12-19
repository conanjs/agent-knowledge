---
schema: deep-dive/v1
topic: fastapi/async-and-lifecycle
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "AnyIO 4.16.0 (docs)", "Python >= 3.11"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: fastapi/async-and-lifecycle/async-def-vs-def.md, on: 2026-12-16 }
  - { path: fastapi/async-and-lifecycle/lifespan-and-background-tasks.md, on: 2026-12-16 }
  - { path: fastapi/async-and-lifecycle/middleware.md, on: 2026-12-16 }
  - { path: fastapi/async-and-lifecycle/websockets-and-streaming.md, on: 2026-12-16 }
tags: [fastapi, starlette, anyio, async, thread-pool, background-tasks, lifespan, middleware, websockets, streaming, sse]
ranked-sources: true
---

# FastAPI async execution and request lifecycle

## Summary
**TL;DR:** FastAPI awaits an `async def` path operation function directly, but runs one declared with plain `def` in an external thread pool and awaits that, because calling it directly would block the server ✅[^1] The thread pool is AnyIO's, 40 tokens by default, and it is shared: FastAPI's sync dependencies draw from the same capacity ✅[^11] Around the handler sit lifespan dependencies (startup to shutdown), background tasks (after the response), a middleware stack, WebSocket endpoints and streaming responses, each covered below.
**Use this when:** choosing `async def` or `def` for a handler or dependency, offloading a blocking call, sizing the thread pool, creating shared clients at startup, deciding between `BackgroundTasks` and a task queue, writing middleware, or building WebSocket, streaming or server-sent-event endpoints on FastAPI 0.168.1.
**Depth:** how FastAPI 0.168.1 and Starlette 1.10.0 dispatch path operations, dependencies, `yield` dependencies, background tasks and stream iterators (read in the source at those tags); the thread-pool limit; lifespan dependencies, the lifespan handler and the deprecated `on_event`; middleware order, `BaseHTTPMiddleware` versus pure ASGI middleware; WebSocket dependencies and disconnects; `StreamingResponse`, `FileResponse` and `EventSourceResponse`; one measured production case; pitfalls and two open conflicts. No code was run for this doc.

## 1. Mental model

**The problem.** A team at Shippo assumed FastAPI spread requests over many OS threads and event loops; in fact async handlers run on a single event loop on the main thread, so one blocking call inside their `async def` handler blocked the whole web server ✅[^15]

**The thesis.** Blocking work belongs in worker threads: AnyIO describes running such code in worker threads so that the event loop keeps running other tasks while the thread runs the blocking call ✅[^14] FastAPI applies this only to the functions it calls for you, path operation functions and dependencies; a utility function you call yourself runs exactly as you call it, so a plain `def` helper is called directly, not in a thread pool ✅[^1]

**Analogy.** The event loop is a single waiter who takes many tables' orders and never stands still; whenever a dish needs cooking (an `await`), the waiter moves on to another table. A `def` function is a dish only a cook in the back kitchen (the thread pool) can make; the kitchen has a fixed number of cooks. If the waiter starts cooking at a table (a blocking call inside `async def`), every other table waits.

**Concrete artifact.**

```python
@app.get("/a")
async def a():            # awaited on the event loop: must not block
    return await client.get(...)

@app.get("/b")
def b():                  # run in the external thread pool, then awaited
    return requests.get(...).json()
```

**Scope.** This doc covers execution mode, the thread pool, background tasks, lifespan, middleware, WebSockets and streaming. Why blocking stalls any cooperative loop, and `asyncio` itself, are in the docs under Related; dependency scopes beyond "where does it run", security, project layout, testing and deployment are other FastAPI subtopics.

## 2. Concept architecture

| Part | What it is | Owner |
|---|---|---|
| `BackgroundTasks` | Comes directly from `starlette.background`; FastAPI re-exports it so you do not import the single-task `BackgroundTask` by mistake ✅[^3] | Starlette, re-exported |
| Lifespan dependency | `Depends(dep, scope="lifespan")`: a resource created once at startup, shared across requests, available until shutdown ✅[^2] | FastAPI |
| Lifespan handler | Starlette's lower-level lifespan interface, passed as `FastAPI(lifespan=...)` ✅[^2] | Starlette |
| HTTP middleware function | A function under `@app.middleware("http")`; it receives the request and a `call_next` function ✅[^4] | FastAPI |
| Default middleware | Every Starlette app includes `ServerErrorMiddleware` (always the outermost layer) and `ExceptionMiddleware` (exception handlers) ✅[^10] | Starlette |
| Pure ASGI middleware | Middleware written against the ASGI interface directly, as a chain of ASGI apps; Starlette's own middleware classes are built this way ✅[^10] | ASGI |
| WebSocket endpoint | When the connection closes, `await websocket.receive_text()` raises `WebSocketDisconnect`, which the endpoint can catch ✅[^5] | FastAPI / Starlette |
| `EventSourceResponse`, `ServerSentEvent` | Server-sent events (SSE): yield from a path operation with `response_class=EventSourceResponse`, both imported from `fastapi.sse`; added in FastAPI 0.135.0 ✅[^7] | FastAPI |

How the parts relate: a request passes through the middleware stack to a route; the route solves its dependencies, calls the path operation function, and sends the response; background tasks attached to that response run after it; lifespan dependencies and the lifespan handler bracket all requests of one application. Each function FastAPI calls is either awaited on the event loop or sent to the shared thread pool.

## 3. How it works

### 3.1 Path operation functions
1. When a route is built, FastAPI computes `is_coroutine = _is_coroutine_callable(dependant.call)` once for the endpoint ✅[^8]
2. On each request, a non-generator endpoint is awaited directly when it is a coroutine function and otherwise called through `run_in_threadpool`; a generator endpoint (SSE, JSON Lines, or a raw stream with an explicit response class) is called directly to create the generator, which is then iterated as §3.7 describes ✅[^8]

### 3.2 Dependencies
1. A plain (non-generator) dependency that is a coroutine function is awaited; any other callable runs through `run_in_threadpool` ✅[^9]
2. A `yield` dependency written as an async generator becomes an async context manager; a sync generator becomes a context manager that is wrapped with `contextmanager_in_threadpool` before it is entered ✅[^9]

### 3.3 The thread pool
- Starlette uses the thread pool for `def` endpoints, `FileResponse`, `UploadFile`, synchronous `BackgroundTask` functions, and other cases that may not be documented ✅[^11]
- The pool has 40 tokens by default, so at most 40 threads run at the same time; the limit is shared with other libraries, and FastAPI's sync dependencies use it too ✅[^11]

### 3.4 Background tasks
1. A `BackgroundTask` awaits an async callable directly and runs a sync callable through `run_in_threadpool` ✅[^13]
2. `BackgroundTasks` runs its tasks one at a time, in the order they were added, awaiting each before the next ✅[^13]
3. A plain `Response` sends `http.response.start` and the body, and only then awaits its background task ✅[^12]
4. If the path operation returns a `Response` whose `background` is `None`, FastAPI attaches the request's `BackgroundTasks` to it; a response that already has a background keeps its own ✅[^8]

### 3.5 Lifespan
1. When an `APIRouter` gets no `lifespan`, it uses `_DefaultLifespan`, which runs the `on_startup` / `on_shutdown` handlers; when a `lifespan` is given, that context is used instead ✅[^8] For the application itself, the docs state that passing a lifespan handler to `FastAPI()` makes FastAPI skip the deprecated event handlers (§6.10).
2. `_DefaultLifespan` runs startup handlers one after another in registration order: async handlers are awaited, sync handlers are called directly ✅[^8]
3. Lifespan dependencies are solved at startup with no request, and their cache is yielded as lifespan state under a FastAPI key, together with the owning app ✅[^8]

### 3.6 Middleware order
Each middleware added with `@app.middleware()` or `app.add_middleware()` wraps the application: the last one added is the outermost, so it runs first on the request and last on the response ✅[^4] Starlette's `ServerErrorMiddleware` stays outside all of them (§2).

### 3.7 Streaming
- `StreamingResponse` uses an async iterable as it is and wraps a sync iterable with `iterate_in_threadpool` ✅[^12]
- On a server speaking ASGI spec version 2.4 or later, an `OSError` while streaming becomes `ClientDisconnect`; on older versions the response also listens for `http.disconnect` in a task group and cancels the streaming ✅[^12]
- For `EventSourceResponse`, an async generator is iterated directly and a sync generator is wrapped with `iterate_in_threadpool` ✅[^8]
- The SSE response is a `StreamingResponse` with media type `text/event-stream`, `Cache-Control: no-cache` and `X-Accel-Buffering: no` (for Nginx proxies) ✅[^8]

### 3.8 WebSockets
- A WebSocket route's dependencies are solved with the WebSocket in place of the request, and the endpoint is then awaited directly; the WebSocket path has no thread-pool branch ✅[^8]
- `Depends`, `Security`, `Cookie`, `Header`, `Path` and `Query` work in WebSocket endpoints the same way as in other path operations ✅[^5]

## 4. Worked examples

### 4.1 A blocking call in production (Shippo, 2024)
A webhook handler declared `async def` called a synchronous SQS send. All load tests used Vegeta at 500 requests per second for 5 seconds unless noted.

| Step | Change | Success | Throughput |
|---|---|---|---|
| 0 | Blocking call inside `async def` | 59% | 42 RPS ✅[^15] |
| 3 | SQS client created once (singleton) instead of per request | 99% | 150 RPS ✅[^15] |
| 4 | Handler made plain `def`, an async dependency reads the body, thread limit 200 | 100% | 195 RPS ✅[^15] |

Steps 1 and 2 of the post (moving the call into `run_in_threadpool`, then raising the thread limit to 100 in the lifespan, as in §4.2) are left out of the table. Step 3 removed a hidden cost found by profiling: a dependency that built a new SQS client on every request (§6.2).

### 4.2 Raising the thread limit
```python
import anyio.to_thread

limiter = anyio.to_thread.current_default_thread_limiter()
limiter.total_tokens = 100
```
This raises the default thread pool from 40 to 100 tokens ✅[^11]

### 4.3 Middleware order
`app.add_middleware(MiddlewareA)` followed by `app.add_middleware(MiddlewareB)` runs the request through MiddlewareB, then MiddlewareA, then the route, and the response through the route, MiddlewareA, then MiddlewareB ✅[^4]

### 4.4 A background task
`POST /send-notification/{email}` takes `background_tasks: BackgroundTasks`, calls `background_tasks.add_task(write_notification, email, message="some notification")`, and returns `{"message": "Notification sent in the background"}` ✅[^3]

### 4.5 Lifespan dependencies
- `Depends(github_client, scope="lifespan")` makes FastAPI call `github_client()` once at startup; its `async with` block opens the client, `yield` hands it to requests, and the block exits and closes the client at shutdown; with several worker processes, each worker has its own client ✅[^2]

### 4.6 WebSockets
- In the chat example, closing one browser tab raises `WebSocketDisconnect`, and every other client receives a message such as `Client #1596980209979 left the chat` ✅[^5]

### 4.7 Streaming
- The streamed bytes carry no `Content-Type` by default; a subclass `class PNGStreamingResponse(StreamingResponse): media_type = "image/png"` sets it ✅[^6]

### 4.8 Pure ASGI middleware
```python
class ASGIMiddleware:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        ...  # HTTP-only work
        await self.app(scope, receive, send)
```
The minimal form stores the wrapped app and forwards `scope`, `receive` and `send`; middleware that handles only HTTP passes other scope types straight through ✅[^10]

## 5. Reference & invariants

### 5.1 Values
| Item | Value |
|---|---|
| Default AnyIO worker thread limiter | 40: any `to_thread.run_sync` call without an explicit `limiter` spawns at most 40 threads ✅[^14] |
| `FileResponse` | Reads in 64 KiB chunks and accepts at most 100 ranges ✅[^12] |
| SSE keep-alive | A ping comment every 15 seconds without a message ✅[^7] |

### 5.2 Rules
- For a library you call with `await`, declare the path operation with `async def`; for a library that talks to a database, an API or the file system without `await` support (currently most database libraries), declare it with plain `def`; if you just don't know, use plain `def` ✅[^1]
- For trivial compute-only path operations, `async def` is better unless they perform blocking I/O: plain `def` there would cost, not save, time ✅[^1]
- A lifespan dependency may only depend on other dependencies with `scope="lifespan"`; FastAPI raises `DependencyScopeError` otherwise ✅[^9]
- A lifespan dependency must be initialized by running the application's lifespan; otherwise a request using it raises `DependencyScopeError`, whose message says to use `TestClient` as a context manager in tests ✅[^9]
- To implement `BaseHTTPMiddleware`, you must override `async def dispatch(request, call_next)` ✅[^10]
- ASGI middleware must be callables that accept `scope`, `receive` and `send` ✅[^10]
- ASGI middleware should be stateless: connection-specific state belongs inside `__call__`; otherwise concurrent requests typically read and write each other's variables, most likely causing bugs ✅[^10]
- In a WebSocket dependency, raise `WebSocketException` rather than `HTTPException` ✅[^5]

## 6. Trade-offs, pitfalls & misconceptions

| Choice | Pick | When | See |
|---|---|---|---|
| Handler or dependency | `async def` | it awaits async libraries, or is trivial compute with no blocking I/O | §5.2 |
| Handler or dependency | `def` | it calls a blocking library; mind the shared 40-token pool | §5.2, §6.3 |
| Follow-up work | `BackgroundTasks` | small tasks that need the same app's objects | §6.5 |
| Follow-up work | Celery-style queue | heavy work that need not share the process | §6.5 |
| Middleware | pure ASGI | context variables must flow, or the body is read | §6.6 |
| WebSocket broadcast | shared broker | more than one worker process | §6.7 |

### 6.1 Misconception: "FastAPI handles requests on many OS threads and event loops"
False for `async def` handlers: they run on a single event loop on the main thread, and only sync handlers run on the thread pool ✅[^15] Harm: Shippo's blocking SQS call inside an `async def` handler blocked the whole web server, which could not handle other requests while it ran ✅[^15] Do instead, in Shippo's own summary of its fix: raise the worker thread pool size for sync requests, remove blocking calls from async requests and from dependency resolution, and avoid explicit calls to the worker thread pool ✅[^15]

### 6.2 A blocking call hidden in a dependency
Shippo's profile showed a dependency, `Producer = Depends(Producer)`, building an SQS client that validated the queue on every request; the post says dependency resolution follows the same async/thread rules, so this synchronous call still blocked the main server thread ✅[^15] The post does not show the class, and the 0.168.1 source sends any non-coroutine dependency through `run_in_threadpool` (§3.2), so how it reached the event loop is unclear; what holds either way is that creating the client once brought the test to 150 RPS (§4.1). For resources such as clients and pools, FastAPI recommends lifespan dependencies for startup and shutdown logic ✅[^2]

### 6.3 `def` is not unlimited
FastAPI's Stream Data page says that in many cases reading a file or a file-like object would block, and advises declaring the path operation with plain `def` so FastAPI runs it on a threadpool worker ✅[^6]. The condition that page leaves out: the pool it relies on holds 40 tokens shared by `def` endpoints, sync dependencies, `FileResponse`, `UploadFile` and sync background tasks (§3.3). Raising the limit is possible (§4.2), but more threads may have a performance and memory impact ✅[^11]

### 6.4 Misconception: "FastAPI has no native SSE support"
A practitioner post states this and uses `sse_starlette`'s `EventSourceResponse` instead ✅[^18] It is out of date: FastAPI ships `EventSourceResponse` and `ServerSentEvent` in `fastapi.sse` since 0.135.0 (§2). The post states no harm of its own; the built-in response, with its keep-alive pings and anti-buffering headers, is described in §3.7 and §5.1.

### 6.5 `BackgroundTasks` is not a job queue
For heavy computation that does not need the same process, FastAPI points to bigger tools such as Celery, which tend to require more complex configuration and a message/job queue manager such as RabbitMQ or Redis, but run tasks in several processes and servers ✅[^3] `BackgroundTasks` fits when tasks need objects of the same app, or are small, like an email notification ✅[^3] Tasks run one after another (§3.4), so a slow task delays every task added after it.

### 6.6 `BaseHTTPMiddleware` and context variables
Current Starlette docs: `BaseHTTPMiddleware` stops changes to a `ContextVar` from propagating upwards, so a value set in the endpoint is not the value a middleware reads; placed earlier in the stack, it also breaks context variables for later pure ASGI middleware ✅[^10] Do instead: write pure ASGI middleware, which overcomes these limitations ✅[^10]

Upgrade history (Starlette in 2022, status in 1.10.0 not confirmed by a saved page):
- If `dispatch` read the request body, `call_next` could not get it: the request could deadlock or lose its first packet ✅[^16]

### 6.7 WebSocket broadcast with several workers
FastAPI's in-memory `ConnectionManager` example works only while the process runs and only within a single process; for a sturdier broadcast backed by Redis, PostgreSQL or others the docs point to `encode/broadcaster` ✅[^5] Harm reported in 2019: under gunicorn with several workers, a push reached only the WebSocket clients of the worker that handled it; the user fixed it with Redis pub/sub telling every worker to broadcast ✅[^17]

⚖️ open conflict (both Rank 6, same thread, no Rank 1 source settles it): can a multi-worker broadcast work without an external service?
- One answer doubts it, since workers are separate processes, and proposes each worker subscribing to one shared notification source ✅[^17]
- The user who hit the problem suggests that without Redis, a bit more code might achieve the same result ✅[^17]

### 6.8 Proxies buffering streams
Behind Nginx with default settings, SSE events pile up in Nginx's buffer and reach the browser all at once at the end, because Nginx buffers the full upstream response; `proxy_buffering off` fixes it ✅[^18] Nginx's `proxy_read_timeout` defaults to 60 seconds, so a longer stream is cut mid-response unless it is raised ✅[^18] FastAPI's `EventSourceResponse` already sends `X-Accel-Buffering: no` for Nginx (§3.7).

### 6.9 Cleanup when the client disconnects
- Per-stream cleanup placed in `try`/`finally` inside the generator runs even when the client disconnects mid-stream ✅[^18] If the server crashes mid-stream, the `finally` block never runs; the author adds a 5-minute TTL to the Redis counter as a safety net ✅[^18]

### 6.10 Lifespan surprises
- The `@app.on_event("startup")` and `@app.on_event("shutdown")` decorators are deprecated, and passing a lifespan handler to `FastAPI()` makes FastAPI skip them ✅[^2]
- A mounted sub-application has its own lifespan; starting the main application runs only the main application's lifespan ✅[^2]
- Sync startup handlers registered with `on_event` are called directly, not in the thread pool (§3.5).

### 6.11 When does `yield` cleanup run relative to middleware and background tasks?
⚖️ open conflict (both Rank 1):
- FastAPI's middleware page says the exit code of dependencies with `yield` runs after the middleware, and background tasks run after all the middleware ✅[^4]
- The 0.168.1 source closes the function exit stack before the response is sent, and the request exit stack only after `await response(...)` returns, which includes the response's background task (§3.4) ✅[^8] `yield` dependencies with `scope="function"` use the function stack; other scopes use the request stack ✅[^9]

## References
- [Concurrency and async / await](https://fastapi.tiangolo.com/async/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: Summary, §1, §5.2. [^1]
- [Lifespan Dependencies](https://fastapi.tiangolo.com/advanced/lifespan/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: §2, §4.5, §6.2, §6.10. [^2]
- [Background Tasks](https://fastapi.tiangolo.com/tutorial/background-tasks/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: §2, §4.4, §6.5. [^3]
- [Middleware](https://fastapi.tiangolo.com/tutorial/middleware/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: §2, §3.6, §4.3, §6.11. [^4]
- [WebSockets](https://fastapi.tiangolo.com/advanced/websockets/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: §2, §3.8, §4.6, §5.2, §6.7. [^5]
- [Stream Data](https://fastapi.tiangolo.com/advanced/stream-data/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: §4.7, §6.3. [^6]
- [Server-Sent Events (SSE)](https://fastapi.tiangolo.com/tutorial/server-sent-events/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: §2, §5.1. [^7]
- [fastapi/routing.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: §3.1, §3.4, §3.5, §3.7, §3.8, §6.11. [^8]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: §3.2, §5.2, §6.11. [^9]
- [Middleware](https://starlette.dev/middleware/) — Starlette, living (read 2026-12-16). Rank 1. Backs: §2, §4.8, §5.2, §6.6. [^10]
- [Thread Pool](https://starlette.dev/threadpool/) — Starlette, living (read 2026-12-16). Rank 1. Backs: Summary, §3.3, §4.2, §6.3. [^11]
- [starlette/responses.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/responses.py) — Starlette, 2026. Rank 1. Backs: §3.4, §3.7, §5.1. [^12]
- [starlette/background.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/background.py) — Starlette, 2026. Rank 1. Backs: §3.4. [^13]
- [Working with threads (docs/threads.rst at 4.16.0)](https://github.com/agronholm/anyio/blob/4.16.0/docs/threads.rst) — AnyIO, 2026. Rank 1. Backs: §1, §5.1. [^14]
- [Why is my FastAPI throughput so low?](https://goshippo.com/blog/why-is-my-fastapi-throughput-so-low) — Shippo engineering blog, 2024. Rank 4. Backs: §1, §4.1, §6.1, §6.2. [^15]
- [Remaining bugs/limitations of BaseHTTPMiddleware - and what to do about them (Discussion #1729)](https://github.com/Kludex/starlette/discussions/1729) — Starlette contributors, 2022. Rank 6. Backs: §6.6 upgrade history. [^16]
- [Websocket Broadcast (Discussion #8312)](https://github.com/fastapi/fastapi/discussions/8312) — FastAPI users, 2019. Rank 6. Backs: §6.7. [^17]
- [How I Implemented End-to-End SSE Streaming: From LLM to Browser Through Nginx](https://dev.to/martin_palopoli/how-i-implemented-end-to-end-sse-streaming-from-llm-to-browser-through-nginx-4bjo) — Martin Palopoli, DEV Community, undated (Apr 7). Rank 6. Backs: §6.4, §6.8, §6.9. [^18]

## Related
- `knowledge/concurrency/blocking-in-async-runtimes.md` — why a blocking call stalls a cooperative event loop, across languages.
- `knowledge/concurrency/structured-concurrency.md` — task groups and cancellation.
- `knowledge/python/concurrency/asyncio-coroutines-and-tasks.md` — coroutines, tasks and the `asyncio` event loop.
- `knowledge/python/concurrency/threads-processes-and-the-gil.md` — threads, processes and the GIL.
- `knowledge/python/concurrency/synchronization-primitives.md` — `asyncio.to_thread` and locks.
- `knowledge/operations/config-at-startup.md` — loading configuration at startup.
- `knowledge/web-apis/http-error-mapping.md` — mapping errors to status codes.
- `knowledge/deno/web/websockets-sse-and-routing.md` — WebSockets and the SSE wire format in another runtime.

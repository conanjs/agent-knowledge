# Plan: FastAPI async and lifecycle (deep dive)

## Question
In FastAPI 0.168.1 (on Starlette 1.10.0, AnyIO >= 4.1, Uvicorn 0.57.0, Python 3.11+), how does the framework run handlers and dependencies (event loop versus thread pool), and how do the request-lifecycle features around a handler work: background tasks, lifespan, middleware, WebSockets and streaming responses (including server-sent events, if FastAPI or Starlette ships them)? What must a user do, and what goes wrong?

The deep dive feeds four typed docs: `async-def-vs-def` (concept), `lifespan-and-background-tasks` (concept), `middleware` (concept), `websockets-and-streaming` (concept).

## Sub-questions per profile

- **taxonomy**: name and define the parts, in FastAPI's and Starlette's own words: path operation function, dependency, `async def` / `def` (coroutine vs plain function), event loop, external thread pool / worker thread, AnyIO capacity limiter (`total_tokens`), `run_in_threadpool` / `anyio.to_thread.run_sync`, `BackgroundTasks` / `BackgroundTask`, lifespan (the async context manager, lifespan `state`), startup/shutdown events (`on_event`, deprecated), middleware (`@app.middleware("http")`, `BaseHTTPMiddleware`, pure ASGI middleware, `add_middleware`), WebSocket endpoint and `WebSocketDisconnect`, `StreamingResponse`, `FileResponse`, server-sent events (`EventSourceResponse` or equivalent, if one exists in current FastAPI/Starlette). Must find: which of these are FastAPI names and which are Starlette or AnyIO names, and which are current versus deprecated in the versions above.
- **ground-truth**: the mechanism and exact values from official docs and source at tags 0.168.1 / 1.10.0: how FastAPI decides to call a function directly or in the thread pool (for path operations, dependencies, `yield` dependencies, background tasks, iterators fed to `StreamingResponse`); the default thread-pool size (AnyIO's default capacity limiter tokens) and how to change it; when background tasks run relative to sending the response and what happens on an exception; lifespan order (startup before the first request, shutdown after the last), how `state` reaches requests, and what happens when both `lifespan` and `on_event` are given; middleware ordering (`add_middleware` order versus execution order, where FastAPI's own exception middleware sits); WebSocket accept/receive/send/close, dependencies in WebSocket routes, `WebSocketDisconnect` and close codes; `StreamingResponse` with sync and async iterators, `FileResponse` headers, and SSE support if shipped.
- **practitioner**: how experienced users apply this in production: choosing `async def` vs `def` for real libraries (sync DB drivers, `requests`, CPU-bound work), raising or lowering the thread-pool limit, offloading with `run_in_threadpool` / `anyio.to_thread`, using lifespan to create and close shared clients/pools, when to choose a task queue (Celery, ARQ etc.) over `BackgroundTasks`, writing pure ASGI middleware, WebSocket connection managers and broadcasting across workers, streaming large files and LLM-style token streams. Must find: concrete code with real inputs and outputs, and the conditions each advice holds under.
- **pitfall**: misconceptions and failure modes, each with the harm: "`async def` is always faster", blocking calls (`time.sleep`, `requests`, sync DB drivers) inside `async def` freezing every request on the worker; thread-pool exhaustion (including by sync dependencies and sync streaming iterators); `BackgroundTasks` used for long or must-not-lose jobs (lost on crash/restart, ties up the worker); `BaseHTTPMiddleware` limits (contextvars, streaming, background tasks, reading the body); middleware order surprises (CORS, exception handlers); `on_event` mixed with `lifespan`; WebSocket disconnects not handled, in-memory connection managers with several workers; client disconnects during a `StreamingResponse` and cleanup; buffering proxies breaking streaming/SSE. Must find: what breaks, for whom, how badly, and what to do instead, from a source.

## Out of scope
- Other runs of this topic: ASGI basics, routing, parameters, validation, OpenAPI, error path (request-flow); `Depends`, caching, `yield` dependency scopes and exit order beyond "is it run in the thread pool" (dependencies); OAuth2/JWT/CORS configuration (security; CORS appears here only as a middleware-order example); `APIRouter`, settings, SQLAlchemy sessions, testing (applications); Uvicorn workers, `fastapi run`, proxies and their buffering settings in depth, performance tuning, release history (deployment-and-upgrades).
- The Python language, `asyncio` and threads themselves, and blocking in event loops in general. Already covered, linked under Related, not repeated:
  - `knowledge/concurrency/blocking-in-async-runtimes.md` (why a blocking call stalls a cooperative loop, `asyncio.to_thread`)
  - `knowledge/concurrency/structured-concurrency.md` (task groups, cancellation)
  - `knowledge/python/concurrency/asyncio-coroutines-and-tasks.md`, `knowledge/python/concurrency/threads-processes-and-the-gil.md`, `knowledge/python/concurrency/synchronization-primitives.md`
  - `knowledge/operations/config-at-startup.md` (loading config at startup)
  - `knowledge/web-apis/http-error-mapping.md`, `knowledge/error-handling/`
  - `knowledge/deno/web/websockets-sse-and-routing.md` (SSE wire format, another runtime; link only)

## Run settings
- `topic:` `fastapi/async-and-lifecycle` (exists, empty subtopic index)
- `MODE`: full-verified
- `CAP`: 4 sources per profile
- `applies-to` expected: FastAPI 0.168.1, Starlette 1.10.0, AnyIO 4.x, Uvicorn 0.57.0, Python >= 3.11
- No code probes (caller's instruction: the harness has no FastAPI image; the caller runs a container lab). Open behaviour questions go to the report's "For the lab:" line.

## Seeds
- taxonomy: https://fastapi.tiangolo.com/async/
- ground-truth: https://fastapi.tiangolo.com/advanced/events/ , https://fastapi.tiangolo.com/tutorial/background-tasks/ , https://fastapi.tiangolo.com/tutorial/middleware/
- practitioner: https://fastapi.tiangolo.com/advanced/websockets/
- pitfall: none
- Fallback if the docs site refuses: Markdown source in fastapi/fastapi at tag 0.168.1 (`docs/en/docs/...`).

## Token estimate
- 4 workers x ~135k = ~540k
- judge: up to 80 claims x ~2,600 = ~210k per round; 1 to 3 rounds = ~210k-630k
- orchestrator (reading passages, writing, patching): ~150k-250k
- total: ~0.9M (one judge round) to ~1.4M (two patch rounds)

---
schema: topic-index/v1
kind: subtopic
topic: fastapi/async-and-lifecycle
last-updated: 2026-12-16
---

# FastAPI async and lifecycle

How FastAPI 0.168.1 on Starlette 1.10.0 runs code over one request and over the application's life: which functions are awaited on the event loop and which go to AnyIO's 40-token thread pool, blocking calls and how to offload them, lifespan dependencies, the lifespan handler and the deprecated `on_event`, `TestClient` and lifespan, `BackgroundTasks`, middleware order and the stack FastAPI builds, `BaseHTTPMiddleware` versus pure ASGI middleware, the order of `yield` cleanup, middleware and background tasks in one request, WebSocket endpoints and broadcasting, `StreamingResponse`, `FileResponse` and server-sent events, client disconnects and proxy buffering. Not covered here: `yield` dependency scopes in depth (`fastapi/dependencies/`), CORS and security middleware (`fastapi/security/`), Uvicorn workers and proxy deployment (`fastapi/deployment-and-upgrades/`), `UploadFile`, JSON Lines streaming, WebSocket close codes other than 1008, and what happens to background tasks when a process crashes or restarts.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [async-def-vs-def.md](async-def-vs-def.md) | concept | What FastAPI awaits on the loop and what it sends to the thread pool, the 40-token limit and how to raise it, blocking inside `async def`, `run_in_threadpool` | verified |
| [lifespan-and-background-tasks.md](lifespan-and-background-tasks.md) | concept | Lifespan dependencies, the lifespan handler and state, deprecated `on_event`, `TestClient` and lifespan, `BackgroundTasks` timing, order and failures | verified |
| [middleware.md](middleware.md) | concept | Add order versus run order, the stack FastAPI builds, `BaseHTTPMiddleware` versus pure ASGI, context variables, body reading, cleanup and background tasks relative to middleware | verified |
| [websockets-and-streaming.md](websockets-and-streaming.md) | concept | WebSocket endpoints, dependencies, disconnects and multi-worker broadcast; `StreamingResponse`, `FileResponse`, `EventSourceResponse`, client disconnects, proxy buffering | verified |
| [async-and-lifecycle-deep-dive.md](async-and-lifecycle-deep-dive.md) | deep-dive | The full investigation: dispatch in the source, a production case, pitfalls and two open conflicts | verified |

## References
- [FastAPI: concurrency and async / await](https://fastapi.tiangolo.com/async/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

---
schema: knowledge-doc/v1
type: concept
topic: fastapi/async-and-lifecycle
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "AnyIO 4.16.0 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, lifespan, lifespan-dependencies, on_event, startup, shutdown, testclient, background-tasks]
derived-from: [fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md]
ranked-sources: true
---

# FastAPI lifespan and background tasks

## Summary
**TL;DR:** `Depends(dep, scope="lifespan")` creates a resource once at startup, shares it across requests and keeps it until shutdown; FastAPI recommends these lifespan dependencies for startup and shutdown logic, still accepts a Starlette lifespan handler, and has deprecated `@app.on_event` ✅[^lifespan]. `BackgroundTasks` run in the same process after the response is sent ✅[^bg][^responses], one after another; when one raises, the rest do not run ✅[^st-bg], and in the lab the client had already received 200 ✅[^lab]. In tests the lifespan runs only when `TestClient` is used as a context manager ✅[^lab][^deps-src].
**Use this when:** creating a database pool, HTTP client or model at startup, moving from `on_event` to lifespan, a test cannot see a resource created at startup, or deciding between `BackgroundTasks` and a job queue.
**Not this doc:** where sync and async functions run → `fastapi/async-and-lifecycle/async-def-vs-def.md`; how background tasks sit relative to middleware → `fastapi/async-and-lifecycle/middleware.md`; `yield` dependency scopes in general → `fastapi/dependencies/`.

## Problem
Some resources must exist once per process, not once per request: database connection pools, HTTP clients and machine-learning models are FastAPI's own examples ✅[^lifespan]. Creating them in a per-request dependency costs a setup on every request; creating them at import time leaves no clean shutdown. After the response, small follow-up work such as an email notification should not delay the client ✅[^bg]. Three things then go wrong quietly: a test client that never runs startup, `on_event` handlers that stop running once a lifespan handler is added, and `BackgroundTasks` treated as a durable job queue.

## Mental model
**Analogy:** a shop. The lifespan is opening and closing: the lights and the till are set up once in the morning, every customer uses them, and they are switched off at night. A background task is paperwork the clerk files after handing over the receipt: the customer has already left, the filings are done one after another, and if one filing fails, the rest of that customer's pile is dropped.

**Artifact:**
```python
async def http_client():
    async with AsyncClient() as client:   # at startup
        yield client                      # shared by every request
    # the block exits at shutdown and closes the client

Client = Annotated[AsyncClient, Depends(http_client, scope="lifespan")]

@app.post("/orders/{order_id}")
async def create_order(order_id: int, client: Client, tasks: BackgroundTasks):
    tasks.add_task(notify, order_id)      # runs after the response is sent
    return {"accepted": order_id}
```

## How it works
**Lifespan**
1. **Lifespan dependencies.** A lifespan dependency may be `def` or `async def`; if the resource needs no cleanup it returns it, otherwise it yields it and FastAPI runs the code after `yield` at shutdown ✅[^lifespan]. It may depend on other lifespan dependencies ✅[^lifespan], and only on them: every parameter must be a dependency with `scope="lifespan"`, or FastAPI raises `DependencyScopeError` ✅[^deps-src].
2. **Startup.** FastAPI solves the lifespan dependencies at startup with no request, and yields their cache as lifespan state under a FastAPI key, together with the owning app ✅[^routing]. Routes added with `include_router()` belong to the main application: if only one of them uses a lifespan dependency, it is still initialized at startup ✅[^lifespan]. `FastAPI(dependencies=[Depends(create_db_and_tables, scope="lifespan")])` runs a task at startup even when no endpoint uses its value ✅[^lifespan].
3. **Requests.** A request whose lifespan dependency was not initialized raises `DependencyScopeError`, whose message says to run the application's lifespan and, in tests, to use `TestClient` as a context manager ✅[^deps-src].
4. **Lifespan handler.** FastAPI also accepts Starlette's lower-level lifespan interface: pass the handler as `FastAPI(lifespan=...)`; written with `@asynccontextmanager`, the code before `yield` runs at startup and the code after it at shutdown ✅[^lifespan]. In the lab, a dict yielded by the handler reached `request.state` ✅[^lab].
5. **Routers and `on_event`.** An `APIRouter` without a `lifespan` uses `_DefaultLifespan`, which runs the `on_startup` and `on_shutdown` handlers ✅[^routing]; startup handlers run one after another in registration order, async ones awaited and sync ones called directly ✅[^routing]. Including a router copies its startup and shutdown handlers into the parent and merges its lifespan context with the parent's ✅[^routing]. `on_event` carries the deprecation message "on_event is deprecated, use lifespan dependencies instead." ✅[^routing]

**Background tasks**
1. **One object per request.** `BackgroundTasks` comes directly from `starlette.background`; FastAPI re-exports it so that you do not import the single-task `BackgroundTask` by mistake ✅[^bg]. A `BackgroundTasks` parameter may be declared in the path operation, a dependency or a sub-dependency, and FastAPI merges all of them into one object ✅[^bg].
2. **Sync or async.** A task function may be `async def` or `def` ✅[^bg]: an async callable is awaited, a sync one runs through `run_in_threadpool` ✅[^background].
3. **Order.** `BackgroundTasks` runs its tasks one at a time in the order they were added, awaiting each before the next ✅[^background].
4. **After the response.** A plain `Response` sends the start message and the body, and only then awaits its background ✅[^responses]; a `StreamingResponse` awaits it after streaming ends ✅[^responses].
5. **Attaching.** If the path operation returns a `Response` whose `background` is `None`, FastAPI attaches the request's `BackgroundTasks` to it; if the response already has a background, FastAPI attaches nothing ✅[^routing].
6. **Within the request.** In the lab, with an `@app.middleware("http")` middleware, a background task ran after the middleware's code after `call_next`, and before the cleanup of the default-scope and `scope="request"` `yield` dependencies ✅[^lab]; those resources were still open inside the task, while a `scope="function"` resource was already closed ✅[^lab].

## Worked example
Lab probe `p09`: a lifespan handler that appends `startup`, yields `{"pool": "pool-1"}` and appends `shutdown`; the endpoint returns `getattr(request.state, "pool", None)` ✅[^lab].

| Step | Code | Endpoint returned | Events |
|---|---|---|---|
| 1 | `c = TestClient(app)`, then `c.get("/")` | `{"pool": null}` | `[]` |
| 2 | `with TestClient(app) as c: c.get("/")` | `{"pool": "pool-1"}` | `["startup"]` |
| 3 | after the `with` block | — | `["startup", "shutdown"]` |

Lab probe `p15`, `GET /bg-error`: the handler adds two tasks, the first raising `RuntimeError`, and returns `{"ok": True}` ✅[^lab]. With `TestClient(app, raise_server_exceptions=False)` the client got 200 `{"ok": true}`, the log showed `task 1 raises`, and the second task never ran ✅[^lab]. With the default `raise_server_exceptions=True`, `TestClient` re-raised the `RuntimeError` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `TestClient(app)` without `with` | No startup, no shutdown; lifespan state missing from `request.state` ✅[^lab] | The lifespan runs only when the client is entered ✅[^lab]; a lifespan dependency then raises `DependencyScopeError` ✅[^deps-src] |
| `@app.on_event("startup")` next to `FastAPI(lifespan=...)` | The `on_event` handlers are skipped ✅[^lifespan] | Only a router built without a `lifespan` uses `_DefaultLifespan`, which runs the `on_startup` and `on_shutdown` handlers ✅[^routing] |
| A blocking sync `on_event` startup handler | Called directly, not in the thread pool ✅[^routing] | `_DefaultLifespan` only awaits async handlers ✅[^routing] |
| A mounted sub-application | Its lifespan does not run; starting the main application runs only the main lifespan ✅[^lifespan] | A mounted application has its own lifespan ✅[^lifespan] |
| Several worker processes | Each worker has its own lifespan resource, for example its own client ✅[^lifespan] | Workers are covered in `fastapi/deployment-and-upgrades/` |
| A background task raises | The response was already sent; the tasks added after it do not run ✅[^st-bg][^lab] | Tasks run in order, and an exception stops the rest ✅[^st-bg] |
| A slow background task | Delays every task added after it in the same request ✅[^background] | Each task is awaited before the next ✅[^background] |
| Returning `JSONResponse(..., background=task)` and also using `BackgroundTasks` | The tasks in `BackgroundTasks` are not attached ✅[^routing] | FastAPI attaches them only when `background` is `None` ✅[^routing] |
| A `scope="function"` `yield` resource used in a background task | Already closed when the task runs, in the lab ✅[^lab] | Scopes are covered in `fastapi/dependencies/` |
| Heavy computation that need not share the process | Use a bigger tool such as Celery, which needs more configuration and a message or job queue manager such as RabbitMQ or Redis, but runs tasks in several processes and servers ✅[^bg] | `BackgroundTasks` fits small tasks, or tasks that need the same app's variables and objects ✅[^bg] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Lifespan dependency | Recommended; path operations and dependencies reach the resource through `Depends()` ✅[^lifespan] | Its parameters may only be lifespan dependencies ✅[^deps-src] |
| Lifespan handler (`FastAPI(lifespan=...)`) | Works with a handler you or a library already have ✅[^lifespan] | Turns off any `on_event` handlers ✅[^lifespan] |
| `@app.on_event` | Existing code keeps running | Deprecated ✅[^lifespan] |
| `BackgroundTasks` | No extra infrastructure; can use the app's objects ✅[^bg] | Same process, sequential, stops at the first exception ✅[^st-bg] |
| A task queue such as Celery | Runs in several processes and servers ✅[^bg] | More complex configuration and a queue manager ✅[^bg] |

## Takeaways
- Create pools, clients and models with lifespan dependencies, not per-request dependencies or import-time globals. [rule-candidate]
- In tests, always enter `TestClient` with `with` when the app has a lifespan or lifespan dependencies. [rule-candidate]
- Do not mix `on_event` with a lifespan handler; migrate the handlers into the lifespan.
- Catch and log exceptions inside each background task; an uncaught one silently drops the tasks after it. [rule-candidate]
- Use `BackgroundTasks` only for small follow-ups; anything that must survive or scale goes to a task queue.

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Lifespan Dependencies](https://fastapi.tiangolo.com/advanced/lifespan/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: lifespan dependencies, use cases, included routers, mounted applications, workers, the lifespan handler, `on_event` deprecated and skipped. [^lifespan]
- [Background Tasks](https://fastapi.tiangolo.com/tutorial/background-tasks/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: after the response, `def` or `async def`, the re-export, merging across dependencies, Celery versus `BackgroundTasks`. [^bg]
- [Background Tasks](https://starlette.dev/background/) — Starlette, living (read 2026-12-16). Rank 1. Backs: tasks run in order; an exception stops the following tasks. [^st-bg]
- [fastapi/routing.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: lifespan dependencies solved at startup, `_DefaultLifespan`, router merging, the `on_event` deprecation, attaching `BackgroundTasks`. [^routing]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: `DependencyScopeError` for non-lifespan parameters and for an uninitialized lifespan dependency. [^deps-src]
- [starlette/responses.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/responses.py) — Starlette, 2026. Rank 1. Backs: the background runs after the body is sent. [^responses]
- [starlette/background.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/background.py) — Starlette, 2026. Rank 1. Backs: async and sync tasks, sequential execution. [^background]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p09`, `p13`, `p15`. [^lab]
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the full investigation.
- `fastapi/async-and-lifecycle/async-def-vs-def.md` — why sync background tasks and sync lifespan dependencies use the thread pool.
- `fastapi/async-and-lifecycle/middleware.md` — the full order of middleware, cleanup and background tasks in one request.
- `fastapi/dependencies/` — `yield` dependencies and their `scope` values.
- `operations/config-at-startup.md` — loading and validating configuration at startup.
- `concurrency/structured-concurrency.md` — task groups and cancellation, the model under AnyIO.

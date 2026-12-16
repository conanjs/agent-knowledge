---
schema: knowledge-doc/v1
type: reference
topic: fastapi
status: verified
applies-to: ["FastAPI 0.168.1 on Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0", "Uvicorn 0.57.0 with fastapi-cli 0.0.34", "pydantic-settings 2.16.4, SQLAlchemy 2.1.10, PyJWT 2.15.1, pwdlib 0.4.2", "Python 3.15.3, lab in Docker (python:3.15.3-slim) on Windows 11, 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, best-practices, catalog, dependency-injection, async, lifecycle, security, testing, deployment]
ranked-sources: true
---

# FastAPI best practices

## Summary
**TL;DR:** Forty practices for writing FastAPI 0.168.1 services, each with the situation it applies to, what to do, when it matters, and the evidence: a run in this knowledge base's lab ✅[^lab] or an official source, through the doc that explains it. Most of them come down to four rules: put input and output rules in signatures and models, never block the event loop, know when `yield` cleanup runs, and trust only what a dependency has checked.
**Use this when:** you write or review FastAPI code, or need one line to justify a review comment.
**Not this doc:** the explanations behind each practice → the doc in its Evidence column; Python language practices → `python/`; status codes and error bodies across frameworks → `web-apis/http-error-mapping.md`.

## Scope
Practices `FB-1` to `FB-44`, grouped by area. **Applies:** `always` (no reason to do otherwise), `workers` (matters once more than one process runs the app), `proxy` (matters behind a reverse proxy or load balancer), `upgrade` (matters when moving to a newer FastAPI). Every practice is backed by a doc under `knowledge/fastapi/`; paths below are relative to that folder. Lab rows name the probe (`p01` to `p27`) in `research/fastapi/lab-2026-12-16/`.

## Catalog
### Request flow, validation and errors

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| FB-1 | A fixed path and a parameterized path can match the same URL | Declare the fixed path (`/users/me`) before the parameterized one (`/users/{user_id}`) | always | With `/users/{user_id}` (an `int`) declared first, `GET /users/me` matched it and returned 422 `int_parsing` (`p08`) ✅[^lab]; `request-flow/request-lifecycle.md` |
| FB-2 | A route returns stored data | Give it an output model without secret fields; never return such data in a `Response` you build yourself | always | The response model filters the output to the declared fields ✅[^response-model]; a `JSONResponse` returned directly skipped the filter and sent the extra field (`p07`) ✅[^lab]; `request-flow/validation-and-serialization.md` |
| FB-41 | Returning many objects as JSON | Declare a return type or `response_model` and no `response_class`; drop `ORJSONResponse` | always, upgrade | A return type took 6.49 ms per request for 2,000 objects against 32.40 ms for plain dicts and 32.00 ms with `response_class=ORJSONResponse`, and `ORJSONResponse` raised `FastAPIDeprecationWarning` (`p23`) ✅[^lab]; `deployment-and-upgrades/versions-and-upgrades.md` |
| FB-3 | One entity is read, written and stored | Use separate input, output and database models rather than `response_model_exclude` | always | The docs build input, output and database models for one user ✅[^extra-models]; `request-flow/validation-and-serialization.md` |
| FB-4 | A partial update (`PATCH`) | Dump the input with `exclude_unset=True` and merge it into the stored model | always | Defaults in the input model would otherwise overwrite stored values ✅[^body-updates]; `request-flow/validation-and-serialization.md` |
| FB-5 | A query parameter should be optional | Give it a default (`= None`); `X \| None` alone keeps it required | always | The docs show `q: str \| None` without a default as still required ✅[^query]; `request-flow/parameters-and-openapi.md` |
| FB-6 | A route takes `Form` or `File` parameters | Add `python-multipart` to the app's dependencies | always | Without it, defining the route raised `RuntimeError` (`p20`) ✅[^lab]; `request-flow/parameters-and-openapi.md` |
| FB-7 | A custom handler for HTTP errors | Register it for `starlette.exceptions.HTTPException`, not `fastapi.HTTPException` | always | The docs say a handler for Starlette's class also catches errors Starlette raises ✅[^errors]; a router 404 reached only the handler registered for Starlette's class (`p08`) ✅[^lab]; `request-flow/error-handling.md` |
| FB-8 | Returning error details | Never send `exc.body`, `str(exc)` or internal messages to clients; map errors to safe public messages | always | The docs warn that the exception holds the file name and line, which can leak information about the system ✅[^errors]; `request-flow/error-handling.md` |
| FB-9 | A handler returned a value and the client got 500 | Treat it as a bug: the value did not match the response model | always | A return value missing a required field (`ResponseValidationError`) gave 500 with the plain-text body `Internal Server Error` (`p07`, `p20`) ✅[^lab]; `request-flow/validation-and-serialization.md` |

### Dependencies

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| FB-10 | A dependency has side effects or must return a fresh value | Declare it with `use_cache=False` | always | By default one value is shared per request; `use_cache=False` called it again (`p04`) ✅[^lab]; `dependencies/dependency-injection.md` |
| FB-11 | An `except` block in a `yield` dependency | Re-raise, or raise an `HTTPException`; never swallow the exception | always | A swallowed exception gave 500 and `FastAPIError` "Response not awaited" (`p06`, `p14`) ✅[^lab]; the docs require re-raising ✅[^yield]; `dependencies/yield-dependencies-and-scopes.md` |
| FB-12 | Cleanup after `yield` | Put it in `finally`, so it runs on the error path too | always | Since 0.74.0, `yield` dependencies receive the exception, and the notes advise `try`/`finally` ✅[^relnotes]; `dependencies/yield-dependencies-and-scopes.md` |
| FB-13 | A `yield` resource the response body does not need | Declare it `scope="function"`; keep the default for a resource a streaming response reads | always | `function` scope closed before the response; the default and `request` scopes closed after the body and the background tasks (`p05`, `p13`) ✅[^lab]; `dependencies/yield-dependencies-and-scopes.md` |
| FB-14 | A background task needs the database | Give it its own session and pass it ids, not the request's session | always, upgrade | In 0.168.1 a default-scope `yield` resource of the request was still open in the task (`p13`) ✅[^lab], but the exit timing changed in 0.106.0, 0.118.0 and 0.121.0 ✅[^relnotes]; `dependencies/yield-dependencies-and-scopes.md` |
| FB-15 | Limiting how many requests use a resource at once | Put `max_concurrency` on the dependency that creates it and reuse one `Annotated` alias everywhere | always | A shared alias peaked at 3 concurrent uses; two separate `Depends()` of the same function peaked at 6 (`p11`) ✅[^lab]; `dependencies/dependency-options.md` |
| FB-16 | Overriding a dependency in tests | Key `app.dependency_overrides` on the exact object inside `Depends(...)` and reset the dict in teardown | always | The docs reset with `app.dependency_overrides = {}` ✅[^overrides]; a callable instance worked as a key and the original's sub-dependencies did not run (`p12`) ✅[^lab]; `dependencies/dependency-injection.md` |
| FB-17 | Checking OAuth2 scopes | Check `security_scopes.scopes` by membership, never by position | always | The lab got `["items", "me"]` where the docs list `["me", "items"]` (`p12`) ✅[^lab]; `dependencies/dependency-injection.md` |

### Async, lifecycle and middleware

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| FB-18 | Choosing `async def` or `def` | Use `async def` only if everything inside is awaited or trivially fast; otherwise plain `def` | always | The docs give this rule ✅[^async]; five `time.sleep(0.5)` calls in `async def` took 2.63 s together and a `/ping` waited 2.62 s, while `def` did not block (`p02`) ✅[^lab]; `async-and-lifecycle/async-def-vs-def.md` |
| FB-19 | Many slow `def` endpoints or sync dependencies | Count them against the 40-token thread pool before blaming the server; raise `total_tokens` at startup only after measuring | always | The pool is shared and defaults to 40 tokens ✅[^st-pool]; 100 one-second `def` calls peaked at 40 and took 5.69 s, and 1.87 s with 100 tokens (`p01`) ✅[^lab]; `async-and-lifecycle/async-def-vs-def.md` |
| FB-20 | Pools, clients and models the app shares | Create them with lifespan dependencies, not per request or at import time; migrate `on_event` handlers | always, upgrade | The docs recommend lifespan dependencies for startup and shutdown logic ✅[^lifespan]; `on_event` warned "on_event is deprecated" (`p21`) ✅[^lab]; `async-and-lifecycle/lifespan-and-background-tasks.md` |
| FB-21 | Tests for an app with a lifespan | Enter `TestClient` with `with` | always | Without `with`, no lifespan ran (`p09`) ✅[^lab]; `applications/testing.md` |
| FB-22 | Several background tasks in one request | Catch and log exceptions inside each task | always | When the first task raised, the client still got 200 and the second task never ran (`p15`) ✅[^lab]; `async-and-lifecycle/lifespan-and-background-tasks.md` |
| FB-23 | Heavy or must-not-lose work after a response | Use a task queue such as Celery; keep `BackgroundTasks` for small follow-ups | always | The docs point heavy computation to Celery and a queue manager ✅[^bg]; `async-and-lifecycle/lifespan-and-background-tasks.md` |
| FB-24 | Registering several middleware | Add them in reverse of the order they should see the request: the last added runs first | always | The last added is the outermost and runs first on the request ✅[^mw]; `async-and-lifecycle/middleware.md` |
| FB-25 | Middleware that sets context variables (request ids, tracing) | Write it as pure ASGI middleware, not on `BaseHTTPMiddleware` | always | Starlette documents the context-variable limitation of `BaseHTTPMiddleware` ✅[^st-mw]; the two kinds behaved differently in the lab (`p10`) ✅[^lab]; `async-and-lifecycle/middleware.md` |
| FB-26 | A WebSocket endpoint | Declare it `async def` and catch `WebSocketDisconnect` around the receive loop | always | A `def` WebSocket endpoint failed with `TypeError` (`p15`) ✅[^lab]; the docs catch `WebSocketDisconnect` to remove the connection ✅[^ws]; `async-and-lifecycle/websockets-and-streaming.md` |
| FB-27 | Broadcasting WebSocket messages | Use a shared broker (Redis pub/sub, a message queue, `encode/broadcaster`) as soon as there is more than one worker | workers | The docs' in-memory manager works only in one process and point to `encode/broadcaster` ✅[^ws]; `async-and-lifecycle/websockets-and-streaming.md` |
| FB-28 | Server-sent events | Use `fastapi.sse.EventSourceResponse` (0.135.0+), and put per-stream cleanup in the generator's `finally` | always | The docs added `fastapi.sse` in 0.135.0 ✅[^sse]; it sent `cache-control: no-cache` and `x-accel-buffering: no`, and a client disconnect from a `StreamingResponse` ran its generator's `finally` (`p16`) ✅[^lab]; `async-and-lifecycle/websockets-and-streaming.md` |

### Security

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| FB-29 | Protecting a route | Depend on a function that verifies the token or key, never on the scheme object alone | always | `OAuth2PasswordBearer` returns the token unchecked ✅[^oauth2-src], and `APIKeyHeader` returns any non-empty key ✅[^apikey-src]; `security/security-utilities.md` |
| FB-30 | Comparing passwords or keys | Use `secrets.compare_digest()` on bytes, never `==` | always | The docs use `compare_digest` to resist timing attacks ✅[^basic]; `security/security-utilities.md` |
| FB-31 | Issuing and checking JWTs | Generate `SECRET_KEY` with `openssl rand -hex 32` and load it from settings; pass `algorithms=[...]` to `jwt.decode()`; use PyJWT and `pwdlib[argon2]` | always | The docs' JWT tutorial uses these ✅[^jwt]; an expired token gave 401 (`p19`) ✅[^lab]; `security/jwt-bearer-auth.md` |
| FB-32 | Clients that expect 403 for missing credentials | Expect 401 with `WWW-Authenticate` on FastAPI ≥ 0.122.0; override `make_not_authenticated_error` only for clients that need 403 | upgrade | The docs describe the change and the override ✅[^auth-status]; `HTTPBearer` with no header gave 401 with `WWW-Authenticate: Bearer`, and the override gave 403 (`p19`) ✅[^lab]; `security/security-utilities.md` |
| FB-33 | CORS for a browser front end | List origins explicitly, never `["*"]` with credentials; list every method the front end sends | always | The docs say wildcards cannot be used with credentials ✅[^cors]; in Starlette 1.10.0 that combination echoed the request's Origin, and the default `allow_methods` (GET) failed a `POST` preflight with 400 (`p19`) ✅[^lab]; `security/cors.md` |
| FB-34 | Browser code must read 500 responses cross-origin | Wrap the whole app in `CORSMiddleware` instead of `add_middleware` | always | Starlette documents wrapping for CORS headers on error responses ✅[^st-mw]; a 500 had no CORS headers unless the app was wrapped (`p19`) ✅[^lab]; `security/cors.md` |

### Applications and tests

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| FB-35 | Splitting an API across files | Use `APIRouter` and `include_router`; use `mount` only for a separate application with its own docs | always | The docs split one app with routers ✅[^bigger] and mount independent apps ✅[^subapps]; `applications/project-structure.md` |
| FB-36 | Tests for an app with mounted sub-applications | Register overrides on each mounted app too | always | The parent's overrides did not reach a mounted sub-app (`p17`) ✅[^lab]; `applications/testing.md` |
| FB-42 | A dependency override in tests is ignored | Import the dependency through the same module name the app uses, with only the project root on `sys.path` | always | One file imported as `deps` and as `app.deps` gave two functions; the override keyed on the other one was ignored (`p24`) ✅[^lab]; `applications/testing.md` |
| FB-43 | Case-sensitive settings names | Do not rely on `case_sensitive=True` for environment variables on Windows | always | With `APP_NAME` set, `case_sensitive=True` still filled `app_name` on Windows 11 but not on Linux (`p25`) ✅[^lab]; `applications/settings.md` |
| FB-37 | Reading configuration | Get settings only through an `@lru_cache` `get_settings()` dependency | always | The docs use this so tests can override settings ✅[^settings]; `applications/settings.md` |
| FB-38 | An async SQLAlchemy session per request | One engine per app; one `yield` session per request from `async_sessionmaker(expire_on_commit=False)`; install `sqlalchemy[asyncio]` | always | With `expire_on_commit=True` an attribute read after commit raised `MissingGreenlet`; without greenlet SQLAlchemy asked for `sqlalchemy[asyncio]`; the `yield` session rolled back a flushed row (`p18`) ✅[^lab]; `applications/database-sessions.md` |
| FB-39 | The HTTP client for Starlette's test client | Install httpx2 rather than httpx | upgrade | Under `-W error`, `import fastapi.testclient` failed with a deprecation warning that asks for `httpx2` (`p17`) ✅[^lab]; `applications/testing.md` |

### Running and upgrading

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| FB-40 | Running in a container, behind a proxy, and upgrading | Use the exec form of `CMD`; set `--forwarded-allow-ips` to the proxy's addresses; pin FastAPI (not Starlette) and upgrade only after tests pass | always, proxy, upgrade | The docs require the exec form for a graceful shutdown ✅[^docker] and advise pinning FastAPI and leaving Starlette unpinned ✅[^versions]; exec form ran the lifespan shutdown while shell form exited 137 without it (`p22`), and forwarded headers from an untrusted address were ignored (`p21`) ✅[^lab]; `deployment-and-upgrades/running-in-production.md`, `deployment-and-upgrades/behind-a-proxy.md`, `deployment-and-upgrades/versions-and-upgrades.md` |
| FB-44 | Choosing `--workers` on one server | Measure resident memory per worker and size the count to the memory available; add or remove a worker with `SIGTTIN` / `SIGTTOU` instead of a restart | workers | A 200 MiB buffer created at import made each of two workers hold about 256 MB; `SIGTTIN` and `SIGTTOU` took the workers from 2 to 3 and back (`p26`) ✅[^lab]; `deployment-and-upgrades/running-in-production.md` |

## Lookup notes
- Open conflicts kept in the subtopic docs, not settled here: whether wildcard origins with credentials are rejected (docs) or echoed (Starlette 1.10.0 code and the lab) — `security/cors.md`; multi-worker WebSocket broadcast — `async-and-lifecycle/websockets-and-streaming.md`; whether to run Gunicorn in front of Uvicorn — `deployment-and-upgrades/`.
- Nginx buffering (`p27`): nginx 1.29.8 with default proxy settings did not delay streamed chunks for a client reading at once, so no practice here claims a delay; the Nginx advice in `async-and-lifecycle/websockets-and-streaming.md` rests on nginx's docs and a practitioner post.

## Takeaways
- Review a FastAPI change against FB-1, FB-2, FB-11, FB-18 and FB-29 first: each of them turns an app that passes simple tests into a wrong status code (FB-1, FB-11), a data leak (FB-2), a stalled server (FB-18) or a route that accepts any token (FB-29).
- When an upgrade crosses 0.106.0, 0.118.0, 0.121.0 or 0.122.0, re-test FB-13, FB-14 and FB-32.

## Verification status
- Verified: 64 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p01` to `p27`, each with its output under `out/`. [^lab]
- [Concurrency and async / await](https://fastapi.tiangolo.com/async/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: which keyword to choose. [^async]
- [Thread Pool](https://starlette.dev/threadpool/) — Starlette, living (read 2026-12-16). Rank 1. Backs: the shared pool and its 40 tokens. [^st-pool]
- [Response Model - Return Type](https://fastapi.tiangolo.com/tutorial/response-model/) — FastAPI, living. Rank 1. Backs: the response model filters the output. [^response-model]
- [Extra Models](https://fastapi.tiangolo.com/tutorial/extra-models/) — FastAPI, living. Rank 1. Backs: input, output and database models. [^extra-models]
- [Body - Updates](https://fastapi.tiangolo.com/tutorial/body-updates/) — FastAPI, living. Rank 1. Backs: defaults overwriting stored data, `exclude_unset`. [^body-updates]
- [Handling Errors](https://fastapi.tiangolo.com/tutorial/handling-errors/) — FastAPI, living. Rank 1. Backs: the two `HTTPException` classes, the leak warning. [^errors]
- [Dependencies with yield](https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/) — FastAPI, 2026. Rank 1. Backs: re-raising in `except`. [^yield]
- [Query Parameters and String Validations (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/query-params-str-validations.md) — FastAPI, 2026. Rank 1. Backs: required versus `None`. [^query]
- [fastapi/security/oauth2.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/oauth2.py) — FastAPI, 2026. Rank 1. Backs: `OAuth2PasswordBearer` returns the token unchecked. [^oauth2-src]
- [fastapi/security/api_key.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/api_key.py) — FastAPI, 2026. Rank 1. Backs: API key extraction and `check_api_key`. [^apikey-src]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: 0.74.0, 0.106.0, 0.118.0 and 0.121.0 entries. [^relnotes]
- [Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/) — FastAPI, living. Rank 1. Backs: `app.dependency_overrides` and its reset. [^overrides]
- [Lifespan Dependencies](https://fastapi.tiangolo.com/advanced/lifespan/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: lifespan dependencies recommended for startup and shutdown logic. [^lifespan]
- [Background Tasks](https://fastapi.tiangolo.com/tutorial/background-tasks/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: Celery versus `BackgroundTasks`. [^bg]
- [Middleware](https://fastapi.tiangolo.com/tutorial/middleware/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: add order versus run order. [^mw]
- [Middleware](https://starlette.dev/middleware/) — Starlette, living (read 2026-12-16). Rank 1. Backs: the `BaseHTTPMiddleware` limitation, wrapping for CORS on error responses. [^st-mw]
- [WebSockets](https://fastapi.tiangolo.com/advanced/websockets/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: `WebSocketDisconnect`, the in-memory manager and `encode/broadcaster`. [^ws]
- [Server-Sent Events (SSE)](https://fastapi.tiangolo.com/tutorial/server-sent-events/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: `fastapi.sse` since 0.135.0. [^sse]
- [HTTP Basic Auth](https://fastapi.tiangolo.com/advanced/security/http-basic-auth/) — FastAPI, living. Rank 1. Backs: `compare_digest`, timing attacks. [^basic]
- [OAuth2 with Password (and hashing), Bearer with JWT tokens](https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/) — FastAPI, living. Rank 1. Backs: `SECRET_KEY`, PyJWT, pwdlib. [^jwt]
- [Use Old 403 Authentication Error Status Codes](https://fastapi.tiangolo.com/how-to/authentication-error-status-code/) — FastAPI, living. Rank 1. Backs: 401 since 0.122.0, the override. [^auth-status]
- [CORS (Cross-Origin Resource Sharing)](https://fastapi.tiangolo.com/tutorial/cors/) — FastAPI, living. Rank 1. Backs: the wildcard note. [^cors]
- [Bigger Applications - Multiple Files](https://fastapi.tiangolo.com/tutorial/bigger-applications/) — FastAPI, living. Rank 1. Backs: `APIRouter` and `include_router`. [^bigger]
- [Sub Applications - Mounts](https://fastapi.tiangolo.com/advanced/sub-applications/) — FastAPI, living. Rank 1. Backs: independent sub-applications with `app.mount`. [^subapps]
- [Settings and Environment Variables](https://fastapi.tiangolo.com/advanced/settings/) — FastAPI, living. Rank 1. Backs: `get_settings` with `@lru_cache`, overriding settings in tests. [^settings]
- [FastAPI in Containers - Docker](https://fastapi.tiangolo.com/deployment/docker/) — FastAPI, 2026. Rank 1. Backs: the exec form of `CMD`. [^docker]
- [About FastAPI versions](https://fastapi.tiangolo.com/deployment/versions/) — FastAPI, 2026. Rank 1. Backs: pinning FastAPI, not Starlette; tests before upgrading. [^versions]

## Related
- `fastapi/learning-path.md` — where each practice's topic sits in the official docs.
- `fastapi/lab-setup.md` — running the lab behind the lab results above.
- `python/` — language practices.
- `concurrency/blocking-in-async-runtimes.md` — blocking calls in event loops across languages.
- `web-apis/http-error-mapping.md` — status codes and error bodies.

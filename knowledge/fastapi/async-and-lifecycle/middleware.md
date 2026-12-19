---
schema: knowledge-doc/v1
type: concept
topic: fastapi/async-and-lifecycle
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "AnyIO 4.16.0 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, middleware, asgi, basehttpmiddleware, contextvars, middleware-order, background-tasks, yield-dependencies]
derived-from: [fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md]
ranked-sources: true
---

# FastAPI middleware: order, `BaseHTTPMiddleware` and pure ASGI

## Summary
**TL;DR:** Every middleware added with `@app.middleware()` or `app.add_middleware()` wraps the application, so the last one added is the outermost: it runs first on the request and last on the response ✅[^mw]. `@app.middleware("http")` registers the function as a Starlette `BaseHTTPMiddleware` ✅[^app-src], which stops context-variable changes made downstream from reaching it ✅[^st-mw][^lab]; pure ASGI (Asynchronous Server Gateway Interface) middleware has no such limit ✅[^st-mw]. In the lab, a `scope="function"` `yield` cleanup ran before the middleware's code after `call_next`; the background task and the other `yield` cleanups ran after it ✅[^lab].
**Use this when:** adding middleware and deciding its position, a value set in a context variable disappears between the endpoint and a middleware, a middleware reads the request body, or you need to know whether cleanup and background tasks happen before or after your middleware's response code.
**Not this doc:** `yield` dependency scopes in general → `fastapi/dependencies/`; background tasks themselves → `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md`; CORS (Cross-Origin Resource Sharing) settings → `fastapi/security/`.

## Problem
Middleware runs for every request ✅[^mw], so its mistakes are global. Three are common. Middleware is listed in code in one order and executes in the reverse order. The convenient `@app.middleware("http")` form breaks context variables set below it for any code above it ✅[^st-mw]. And the FastAPI middleware page states that `yield` exit code and background tasks run after the middleware ✅[^mw], while the 0.168.1 source splits `yield` cleanup in two places ✅[^routing]: code that assumes one order will meet the other.

## Mental model
**Analogy:** a set of nested envelopes. Each `add_middleware()` call puts the whole letter, earlier envelopes included, into a new outer envelope. On the way in, the outermost envelope is opened first; on the way back, the reply is sealed into the innermost envelope first and the outermost last.

**Artifact:** the stack FastAPI 0.168.1 builds, outermost first ✅[^app-src], for `app.add_middleware(A)` followed by `app.add_middleware(B)` ✅[^mw]:

| Layer (outermost first) | Added by |
|---|---|
| `ServerErrorMiddleware` | FastAPI |
| `ExceptionTelemetryMiddleware` | FastAPI |
| `AppBodyLimitMiddleware` | FastAPI |
| `B` (added last) | you |
| `A` (added first) | you |
| `ExceptionMiddleware` (your exception handlers) | FastAPI |
| `AsyncExitStackMiddleware` | FastAPI |
| router → route → path operation | FastAPI |

Request: B → A → route. Response: route → A → B ✅[^mw].

## How it works
1. **Function middleware.** `@app.middleware("http")` decorates a function that receives the request and `call_next`; `call_next(request)` passes the request to the path operation and returns its response, which the function may change before returning it ✅[^mw]. FastAPI 0.168.1 implements the decorator as `self.add_middleware(BaseHTTPMiddleware, dispatch=func)` ✅[^app-src].
2. **Class middleware on `BaseHTTPMiddleware`.** A subclass must override `async def dispatch(request, call_next)` ✅[^st-mw]. It should not modify its state outside `__init__`; state belongs in `dispatch` or is passed explicitly ✅[^st-mw].
3. **Order.** Each new middleware wraps the application; the last added is the outermost and the first added the innermost; the outermost runs first on the request path and last on the response path ✅[^mw]. FastAPI places all user middleware between its own outer layers (`ServerErrorMiddleware`, `ExceptionTelemetryMiddleware`, `AppBodyLimitMiddleware`) and its inner ones (`ExceptionMiddleware`, `AsyncExitStackMiddleware`) ✅[^app-src]. `ServerErrorMiddleware` is always the outermost layer; `ExceptionMiddleware` holds the exception handlers ✅[^st-mw].
4. **Context variables.** `BaseHTTPMiddleware` prevents changes to a `ContextVar` from propagating upwards: a value the endpoint sets is not the value the middleware reads afterwards, and a `BaseHTTPMiddleware` placed earlier in the stack disrupts context variables for later pure ASGI middleware ✅[^st-mw]. A comment in FastAPI's source gives the cause: user middleware creates a new copy of the context by using a new AnyIO task group ✅[^app-src].
5. **Pure ASGI middleware.** ASGI middleware must be a callable that accepts `scope`, `receive` and `send` ✅[^st-mw]; the usual form is a class that stores the wrapped app in `__init__` and calls it from `async def __call__` ✅[^st-mw]. `scope["type"]` is `"http"`, `"websocket"` or `"lifespan"`, so HTTP-only middleware passes other types straight through ✅[^st-mw]. Wrapping `send` lets it inspect or change the response by reacting to `http.response.start` and `http.response.body` messages, and wrapping `receive` lets it read or change the request body through `http.request` messages ✅[^st-mw]. Starlette's own middleware classes are written this way, and the approach overcomes the limitations of `BaseHTTPMiddleware` ✅[^st-mw].
6. **Sharing data with endpoints.** A pure ASGI middleware may store information in the `scope` dict for the app and endpoints; that is a convention, not part of the ASGI specification, so keys should be unlikely to clash ✅[^st-mw].

## Worked example
Lab probe `p15`: one `GET /order` with an `@app.middleware("http")` middleware that logs after `call_next`, a `scope="function"` and a `scope="request"` async `yield` dependency, a sync `yield` dependency with the default scope, a sync class dependency, and one background task ✅[^lab]. The log, in order ✅[^lab]:

| # | Event | Thread (logged for the sync parts only) |
|---|---|---|
| 1 | sync `yield` dependency: setup | AnyIO worker |
| 2 | sync class dependency: `__init__` | AnyIO worker |
| 3 | handler returns | — |
| 4 | `scope="function"` `yield` dependency: cleanup | — |
| 5 | middleware: code after `call_next` | — |
| 6 | background task | — |
| 7 | sync `yield` dependency (default scope): cleanup | AnyIO worker |
| 8 | `scope="request"` `yield` dependency: cleanup | — |

Lab probe `p10`: the middleware set a context variable to `set-by-middleware` before `call_next`; the `async def` endpoint saw that value and set `set-by-endpoint`; after `call_next` the middleware still read `set-by-middleware` ✅[^lab]. A pure ASGI middleware, reading the same variable after the app returned, saw `set-by-endpoint` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| When does `yield` cleanup run relative to middleware? FastAPI's middleware page | "If you have dependencies with yield, the exit code will run after the middleware" ✅[^mw]; background tasks run after all the middleware ✅[^mw] | The page does not distinguish dependency scopes |
| The same question, 0.168.1 source | The function exit stack closes before the response is sent; the request exit stack closes only after `await response(...)` returns, which includes the background task ✅[^routing]. `scope="function"` dependencies use the function stack, other scopes the request stack ✅[^deps-src] | Two nested `AsyncExitStack`s per request ✅[^routing] |
| The same question, lab | Function-scope cleanup ran before the middleware's code after `call_next`; the background task, the default-scope cleanup and the request-scope cleanup ran after it ✅[^lab] | For 0.168.1 the page holds for default and `scope="request"` dependencies and for background tasks, not for `scope="function"` |
| `BaseHTTPMiddleware` reads the body before `call_next` | A 2022 Starlette discussion reported that `call_next` then could not get the body: a deadlock or a missing first packet ✅[^disc1729]. In the lab on Starlette 1.10.0, a middleware that awaited `request.body()` before `call_next` did not lose it: the endpoint read the same 5-byte body ✅[^lab] | Starlette's current page lists only the context-variable limitation ✅[^st-mw] |
| Reading the whole body in middleware | A Starlette contributor warned in 2022 that middleware calling `.body()` loads the body in memory and defeats streaming request bodies ✅[^disc1729] | Wrapping `receive` handles the body message by message instead ✅[^st-mw] |
| Context variable set in the endpoint, read in `@app.middleware("http")` | The middleware still sees its own value ✅[^lab] | The downstream app runs in a task distinct from the upstream one ✅[^disc1729] |
| A pure ASGI middleware keeps per-request data on `self` | Concurrent requests typically read and write each other's values, most likely causing bugs ✅[^st-mw] | One instance serves all connections; per-connection state belongs in `__call__` ✅[^st-mw] |
| A pure ASGI middleware that rewrites the response body | The `Content-Length` header must be updated to match ✅[^st-mw] | Headers are sent in `http.response.start`, before the body ✅[^st-mw] |
| Lifespan messages | A pure ASGI middleware is also called with `scope["type"] == "lifespan"` ✅[^st-mw][^lab] | Guard on the scope type ✅[^st-mw] |
| CORS headers on error responses | Starlette recommends wrapping the entire application with `CORSMiddleware`, so even a response from `ServerErrorMiddleware` carries `Access-Control-Allow-Origin` ✅[^st-mw] | Middleware added the normal way sits inside `ServerErrorMiddleware` ✅[^app-src] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `@app.middleware("http")` | Shortest form; request and response objects ✅[^mw] | `BaseHTTPMiddleware` limits on context variables ✅[^st-mw] |
| `BaseHTTPMiddleware` subclass | Configurable through `__init__`, same request/response interface ✅[^st-mw] | Same limits ✅[^st-mw] |
| Pure ASGI middleware | Greater control, works across frameworks and servers, no `BaseHTTPMiddleware` limits ✅[^st-mw] | Works on raw ASGI messages; must keep `Content-Length` right and stay stateless ✅[^st-mw] |

## Takeaways
- Add middleware in reverse of the order you want it to run on the request: the last added runs first. [rule-candidate]
- Write middleware that sets or reads context variables (request ids, tracing) as pure ASGI middleware, never on `BaseHTTPMiddleware`. [rule-candidate]
- Keep per-request state inside `__call__` or `dispatch`, never on the middleware instance. [rule-candidate]
- Do not rely on `yield` cleanup having run when your middleware's code after `call_next` runs, unless the dependency is `scope="function"`.
- Prefer wrapping `receive` over `request.body()` when middleware needs the request body.

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Middleware](https://fastapi.tiangolo.com/tutorial/middleware/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: `@app.middleware("http")`, `call_next`, execution order, the `yield` exit code and background tasks after middleware. [^mw]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026 (saved by the dependencies run of 2026-12-16). Rank 1. Backs: the decorator as `BaseHTTPMiddleware`, the middleware stack, the comment on context copies. [^app-src]
- [fastapi/routing.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: the request and function exit stacks around the response. [^routing]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: which exit stack each dependency scope uses. [^deps-src]
- [Middleware](https://starlette.dev/middleware/) — Starlette, living (read 2026-12-16). Rank 1. Backs: default middleware, `BaseHTTPMiddleware` usage and limitation, pure ASGI middleware, scope types, wrapping `send` and `receive`, `Content-Length`, statelessness, the `scope` convention, CORS on error responses. [^st-mw]
- [Remaining bugs/limitations of BaseHTTPMiddleware - and what to do about them (Discussion #1729)](https://github.com/Kludex/starlette/discussions/1729) — Starlette contributors, 2022. Rank 6. Backs: the body-reading problem in 2022, the separate-task cause, the streaming warning. [^disc1729]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p10`, `p15`. [^lab]
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the full investigation, including the open conflict this doc's lab run settles for 0.168.1.
- `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md` — what background tasks are and what they are not for.
- `fastapi/dependencies/` — `yield` dependencies and their `scope` values.
- `fastapi/security/` — CORS and other security middleware.
- `web-apis/http-error-mapping.md` — mapping errors to status codes.
- `operations/structured-logging.md` — request-scoped log context, a common use of context variables in middleware.

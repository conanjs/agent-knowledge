---
schema: knowledge-doc/v1
type: concept
topic: fastapi/request-flow
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "ASGI 3.0", "Pydantic 2.14.4 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, asgi, uvicorn, routing, route-order, path-operation, request-lifecycle]
derived-from: [fastapi/request-flow/request-flow-deep-dive.md]
ranked-sources: true
---

# FastAPI request lifecycle: from the ASGI server to the response

## Summary
**TL;DR:** An ASGI (Asynchronous Server Gateway Interface) server such as Uvicorn owns the sockets and calls the application once per connection; under HTTP, one connection scope is one request ✅[^asgi][^fa-alt]. FastAPI is a Starlette subclass: the request passes the app's middleware stack, the router tries the routes in declaration order, and the first match reads the body, validates every declared input, calls the path operation function and turns its return value into a response ✅[^fa-app][^st-routing][^fa-routing].
**Use this when:** you need to know which layer handles which part of a request, a fixed path such as `/users/me` is answered by a parameterized route, or you are choosing where to hook code (middleware, route, exception handler).
**Not this doc:** validation and response models → `fastapi/request-flow/validation-and-serialization.md`; where each parameter comes from and OpenAPI → `fastapi/request-flow/parameters-and-openapi.md`; error responses → `fastapi/request-flow/error-handling.md`; middleware order in detail → `fastapi/async-and-lifecycle/middleware.md`; which thread runs the function → `fastapi/async-and-lifecycle/async-def-vs-def.md`.

## Problem
A path operation function looks like a plain Python function, so the layers around it are easy to forget. Two of them change what the function sees. Routes are matched in declaration order, so a general route declared first can capture a request meant for a more specific one ✅[^st-routing]; in the lab, `GET /users/me` went to an earlier `/users/{user_id}` route and got a 422 instead of reaching the `/users/me` handler ✅[^lab]. And the function runs only after every declared input has passed validation: with any error, FastAPI raises `RequestValidationError` and never calls it ✅[^fa-routing].

## Mental model
**Analogy:** a building's mailroom. The postal service (the ASGI server) delivers every letter to the mailroom on a standard form and takes replies back the same way. Security desks at the entrance (middleware) see every letter in and every reply out. The sorter (the router) compares the address with a list of pigeonholes from the top down and drops the letter in the first one that fits, even if a better one sits lower. The clerk at the pigeonhole (the route) checks the form against the fields it expects, rejects it with a list of every problem, and only then hands it to the person who does the work (your function).

**Artifact:** a minimal app and the vocabulary FastAPI's docs use for it.
```python
from fastapi import FastAPI

app = FastAPI()                     # the application: class FastAPI(Starlette)

@app.get("/users/me")               # path operation decorator: path "/users/me", operation GET
async def read_me() -> dict:        # path operation function
    return {"user": "me"}

@app.get("/users/{user_id}")        # declared second, so tried second
async def read_user(user_id: int) -> dict:
    return {"user_id": user_id}
```

| Term | Meaning |
|---|---|
| Path | The last part of the URL, from the first `/`: `/items/foo` in `https://example.com/items/foo`; also called an endpoint or a route ✅[^fa-first] |
| Operation | One of the HTTP methods, the name OpenAPI gives them ✅[^fa-first] |
| Path operation decorator | `@app.get("/")`: tells FastAPI that the function below handles path `/` with operation `get` ✅[^fa-first] |
| Path operation function | The function below the decorator, which FastAPI calls whenever it receives a request to that path with that operation ✅[^fa-first] |

## How it works
**Five actors:**
- **ASGI server (Uvicorn)** — its job: own the network connections, via the ASGI events it exchanges with the application.
- **FastAPI application** — its job: wrap the router in middleware, via `build_middleware_stack`.
- **Router (`APIRouter`)** — its job: pick a route, via matching the path against each route in order.
- **Route (`APIRoute`)** — its job: turn the request into arguments and the return value into a response, via the request handler in `fastapi/routing.py`.
- **Path operation function** — its job: your logic, via the arguments FastAPI passes in.

```
[ASGI server]          [FastAPI app]                 [router]             [APIRoute]                     [your function]
socket ── HTTP ──▶ http.request event
                    │
                    └──▶ ServerErrorMiddleware … your middleware … ExceptionMiddleware
                                                     │
                                                     └──▶ route 1? route 2? … first match
                                                                              │
                                                                              ├─ read body
                                                                              ├─ validate inputs ── errors ──▶ RequestValidationError
                                                                              └─ call ──────────────────────▶ return value
                                                                              ◀──────────────────────────────┘
                                                                              build Response
◀── response events ◀── (back out through the same middleware) ◀──────────────┘
```

1. **Server → application.** ASGI has two parts: a protocol server that terminates sockets and turns them into connections and per-connection event messages, and an application that lives inside the server, is called once per connection and handles those events ✅[^asgi]. Under HTTP the connection scope lasts one request and holds most of the request data; the body is streamed in through events ✅[^asgi]. The application receives `http.request` and `http.disconnect` in order and sends the matching response events back ✅[^asgi]. Uvicorn is a server, not a web framework: routing by path is left to Starlette or FastAPI ✅[^fa-alt].
2. **Application → middleware stack.** In 0.168.1 the app class is `class FastAPI(Starlette)` ✅[^fa-app]. Starlette provides the basic web microframework; FastAPI adds automatic data validation, serialization and documentation on top, based on type hints through Pydantic ✅[^fa-alt]. Its `build_middleware_stack` wraps `self.router` in FastAPI's own layers and the user's middleware, with `ServerErrorMiddleware` outermost and the router innermost ✅[^fa-app]. One of those layers, `AppBodyLimitMiddleware`, receives the app's `max_body_size` ✅[^fa-app]: the total request body in bytes, files and multipart overhead included; `None` inherits the enclosing default or means no limit, and `0` allows only an empty body ✅[^fa-app]. The full order and what it means for your middleware is in `fastapi/async-and-lifecycle/middleware.md`.
3. **Middleware → router → route.** `APIRouter` subclasses Starlette's `Router`, and `APIRoute` subclasses Starlette's `Route` ✅[^fa-routing]. Incoming paths are matched against each route in order; when more than one route could match, list the more specific routes first ✅[^st-routing].
4. **Route, once, at declaration.** When a route is declared, FastAPI reads the function's signature to decide each parameter's source (`fastapi/request-flow/parameters-and-openapi.md`) ✅[^fa-deps], and it takes the response model from `response_model` or, without one, from the return annotation ✅[^fa-routing].
5. **Route, on each request: inputs.** The route reads the body: `request.form()` for a form body, otherwise the raw bytes, parsed as JSON only for a JSON content type ✅[^fa-routing]. It then validates the path, query, header and cookie values and the body, collecting every error in one list ✅[^fa-deps]. It runs the function only when that list is empty; otherwise it raises `RequestValidationError` with the errors and the received body ✅[^fa-routing].
6. **Route → function → response.** A returned `Response` instance is used as the response as it is; any other value is validated and serialized through the response model, or through `jsonable_encoder` when the route has none ✅[^fa-routing]. When the status code allows no body, the body is emptied ✅[^fa-routing]. Details: `fastapi/request-flow/validation-and-serialization.md`.
7. **Errors on the way out.** An exception raised below `ExceptionMiddleware` meets the app's exception handlers there; a handler registered for `500` or `Exception` goes to `ServerErrorMiddleware` instead ✅[^fa-app]. Details: `fastapi/request-flow/error-handling.md`.

## Worked example
The lab declared the parameterized route first ✅[^lab]:
```python
@app.get("/users/{user_id}")
def user(user_id: int): return {"user_id": user_id}

@app.get("/users/me")
def me(): return {"me": True}
```
1. `GET /users/me` arrives; the router tries `/users/{user_id}` first, and it matches with `user_id = "me"`, because routes are tried in order ✅[^st-routing].
2. The route validates `"me"` against `int`, which fails, so FastAPI raises `RequestValidationError` and does not call `user()` ✅[^fa-routing].
3. The client got status 422 with an error of type `int_parsing`; the `me()` handler never ran ✅[^lab].

Declaring `/users/me` before `/users/{user_id}` makes the fixed path tested first ✅[^st-routing].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Fixed path declared after a parameterized one typed `int` | 422 `int_parsing` for the fixed path, in the lab ✅[^lab] | The general route matches first, then its validation fails ✅[^st-routing][^fa-routing] |
| Same, with the parameter typed `str` | A user on FastAPI 0.92.0 saw `/users/me` handled by `/users/{userId}`, with `"me"` taken as the user ID; moving `/users/me` first fixed it ✅[^gh-order] | The parameter there is typed `str`, so `"me"` passes validation and the parameterized handler runs ✅[^gh-order] |
| `GET /items` for a route declared as `/items/` | Redirected with status 307 to `/items/` ✅[^fa-app] | `redirect_slashes` defaults to `True` ✅[^fa-app] |
| Any input fails validation | The function is not called ✅[^fa-routing] | Errors are collected first and raised as one `RequestValidationError` ✅[^fa-routing] |
| The function returns a `Response` | No response-model validation or filtering ✅[^fa-routing] | The object is used as the response directly ✅[^fa-routing] |

## Takeaways
- Declare fixed paths (`/users/me`) before parameterized paths that could match them (`/users/{user_id}`). [rule-candidate]
- Put input rules in the signature and models, not in the function body: the function only ever sees validated input.
- Put code that must see every request in middleware, and code for one exception class in an exception handler, not in each function.
- Read a 422 on a path you did not expect as a routing hint: check which route matched before debugging validation.

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [First Steps](https://fastapi.tiangolo.com/tutorial/first-steps/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: path, operation, path operation decorator and function. [^fa-first]
- [Alternatives, Inspiration and Comparisons](https://fastapi.tiangolo.com/alternatives/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: Uvicorn as an ASGI server without routing. [^fa-alt]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: `class FastAPI(Starlette)`, the middleware stack, `max_body_size`, where `500`/`Exception` handlers go, `redirect_slashes`. [^fa-app]
- [fastapi/routing.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: `APIRoute`/`APIRouter` base classes, body reading, the function running only without errors, the response model choice, building the response. [^fa-routing]
- [fastapi/dependencies/utils.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: signature analysis at declaration, collecting all input errors. [^fa-deps]
- [Routing](https://www.starlette.dev/routing/) — Starlette, living (read 2026-12-16). Rank 1. Backs: routes matched in order, specific routes first. [^st-routing]
- [ASGI specification (specs/asgi.rst at asgiref 3.11.0)](https://raw.githubusercontent.com/django/asgiref/3.11.0/specs/asgi.rst) — django/asgiref, ASGI version 3.0 (2019). Rank 1. Backs: protocol server and application, the HTTP connection scope, `http.request` and `http.disconnect`. [^asgi]
- [FastAPI is getting confused between /users/{userId} and users/me endpoint (Discussion #9179)](https://github.com/fastapi/fastapi/discussions/9179) — fastapi/fastapi discussions, 2023. Rank 6. Backs: Edge cases, the route-order report on 0.92.0. [^gh-order]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probe `p08`. [^lab]
- `fastapi/request-flow/request-flow-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/request-flow/request-flow-deep-dive.md` — the full investigation of the request flow, with every source.
- `fastapi/request-flow/validation-and-serialization.md` — what happens to inputs and return values inside the route.
- `fastapi/request-flow/parameters-and-openapi.md` — how each parameter's source is decided, and the generated schema.
- `fastapi/request-flow/error-handling.md` — the exception handlers and the 500 path.
- `fastapi/async-and-lifecycle/middleware.md` — the middleware stack in detail.
- `fastapi/async-and-lifecycle/async-def-vs-def.md` — which thread runs the path operation function.
- `fastapi/dependencies/dependency-injection.md` — dependencies, solved in the same step as the parameters.
- `python/typing/type-hints-and-generics.md` — the type hints FastAPI reads.
- `concurrency/blocking-in-async-runtimes.md` — blocking calls inside an event loop.

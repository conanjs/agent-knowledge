---
schema: knowledge-doc/v1
type: concept
topic: fastapi/request-flow
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, httpexception, requestvalidationerror, exception-handlers, 422, 500, error-responses]
derived-from: [fastapi/request-flow/request-flow-deep-dive.md]
ranked-sources: true
---

# FastAPI error handling: `HTTPException`, validation errors and exception handlers

## Summary
**TL;DR:** FastAPI ships two default handlers: an `HTTPException` becomes `{"detail": ...}` with the exception's status code, and a `RequestValidationError` becomes a 422 with `{"detail": [<errors>]}` ✅[^fa-exch]. It installs them with `setdefault`, so a handler you register for the same class replaces them ✅[^fa-app]. Register HTTP error handlers for Starlette's `HTTPException`, the parent class ✅[^fa-err]: in the lab, a handler for FastAPI's class missed the router's own 404 ✅[^lab]. An exception no handler covers ends as a 500 ✅[^lab].
**Use this when:** you change the error body format, a custom handler does not fire for some errors, you wonder whether to answer invalid input with 400 or 422, or a handler returns a bare `Internal Server Error`.
**Not this doc:** which status code fits which error, and problem-details bodies → `web-apis/http-error-mapping.md`; where to catch and log errors in general → `error-handling/`; how the 422 items are produced → `fastapi/request-flow/validation-and-serialization.md`.

## Problem
Three mistakes are common. A custom handler registered for `fastapi.HTTPException` misses the HTTP errors Starlette raises itself, such as an unknown path or a wrong method, so the API answers in two formats ✅[^fa-err][^hb][^lab]. A custom validation handler that echoes the received body or the raw exception can reveal more than intended ✅[^fa-err]. And an error inside the app that no handler covers reaches the client as a plain 500, whatever format the other errors use ✅[^lab].

## Mental model
**Analogy:** a hospital reception with a list of specialists, one per complaint. Each exception is a patient; reception looks up the complaint (the exception class) and sends the patient to that specialist (the handler). A specialist listed for a narrow complaint (FastAPI's `HTTPException`) does not see patients with the broader one it belongs to (Starlette's `HTTPException`). A patient nobody listed goes to the emergency room at the entrance (`ServerErrorMiddleware`), which only says "500".

**Artifact:** which handler answers which exception in a default 0.168.1 app ✅[^fa-app][^fa-exch][^lab]:

| Raised | Default handler | Response |
|---|---|---|
| `HTTPException` (Starlette's or FastAPI's) | `http_exception_handler` | `{"detail": exc.detail}`, the exception's status and headers; no body when the status allows none |
| `RequestValidationError` | `request_validation_exception_handler` | 422, `{"detail": jsonable_encoder(exc.errors())}` |
| `WebSocketRequestValidationError` | `websocket_request_validation_exception_handler` | WebSocket closed with code 1008 (policy violation) |
| Anything else, such as `ResponseValidationError` or `RuntimeError` | none | 500 |

## How it works
**Four actors:**
- **Your code** — its job: signal an HTTP error, via `raise HTTPException(...)`.
- **FastAPI** — its job: signal invalid input, via `RequestValidationError`.
- **`ExceptionMiddleware`** — its job: run the handler registered for the exception's class, via the app's `exception_handlers`.
- **`ServerErrorMiddleware`** — its job: answer whatever is left with a 500, via the handler registered for `500` or `Exception`, if any.

1. **Raising.** `HTTPException` is a normal Python exception with extra data for APIs, so you raise it rather than return it; raised inside a utility function that the path operation function calls, it ends the request right away ✅[^fa-err]. `raise HTTPException(status_code=404, detail="Item not found")` gives the client a 404 with `{"detail": "Item not found"}` ✅[^fa-err]. Its `detail` can be any value that converts to JSON, such as a dict or a list, and it accepts `headers` ✅[^fa-err].
2. **Two classes.** FastAPI's `HTTPException` inherits from Starlette's; the only difference is that FastAPI's accepts any JSON-able `detail`, while Starlette's accepts only strings ✅[^fa-err]. Starlette raises its own class: calling a POST endpoint with GET gives a Starlette `HTTPException` with 405, which comes back as `{"detail":"Method Not Allowed"}` ✅[^hb].
3. **Default handlers.** At start-up the app calls `exception_handlers.setdefault(...)` for `HTTPException`, imported from `starlette.exceptions`, for `RequestValidationError` and for `WebSocketRequestValidationError`; a handler passed in for one of these classes therefore wins ✅[^fa-app]. Their responses are in the Mental model table ✅[^fa-exch].
4. **Where handlers run.** When the middleware stack is built, a handler registered for `500` or `Exception` goes to `ServerErrorMiddleware`, the outermost layer; every other handler goes to `ExceptionMiddleware`, inside the user's middleware ✅[^fa-app].
5. **Custom handlers.** `@app.exception_handler(SomeError)` registers a handler, using Starlette's exception utilities; it receives the `Request` and the exception ✅[^fa-err]. To replace the 422 response, register one for `RequestValidationError` ✅[^fa-err]. To add behaviour and keep the default responses, import `http_exception_handler` and `request_validation_exception_handler` from `fastapi.exception_handlers` and await them at the end of your handler ✅[^fa-err].
6. **The 500 path.** The docs say that a return value that does not match the response model gives a server error instead of incorrect data ✅[^fa-resp]; in code that is a `ResponseValidationError` ✅[^fa-routing], and none of the default handlers covers it ✅[^fa-app]. In the lab it reached the client as a 500 with the plain-text body `Internal Server Error` ✅[^lab]. With an `@app.exception_handler(Exception)` registered, a route raising `RuntimeError` sent that handler's own JSON body instead ✅[^lab].

```python
from fastapi.exception_handlers import http_exception_handler
from starlette.exceptions import HTTPException as StarletteHTTPException

@app.exception_handler(StarletteHTTPException)       # the parent class: catches both kinds
async def log_and_reuse(request, exc):
    print(f"HTTP error: {exc!r}")
    return await http_exception_handler(request, exc)  # keep the default body
```

## Worked example
The lab's `p08` registered one handler on each of two apps, both returning `{"handled_by": ...}`, and sent the same two requests to each ✅[^lab]:

| Handler registered for | `GET /raise` (route raises `HTTPException(418)`) | `GET /nope` (no such route) |
|---|---|---|
| `fastapi.HTTPException` | `{"handled_by": "fastapi.HTTPException handler"}` | `{"detail": "Not Found"}` (the default handler) |
| `starlette.exceptions.HTTPException` | `{"handled_by": "starlette HTTPException handler"}` | `{"handled_by": "starlette HTTPException handler"}` |

The router's 404 is a Starlette `HTTPException`, so only the handler for the parent class saw it; this is why the docs say handlers should be registered for Starlette's class ✅[^fa-err][^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| You want 400 instead of 422 for invalid input | Possible by overriding the `RequestValidationError` handler ✅[^gh-422]; a 2019 comment noted that the generated docs then do not show the new status code ✅[^gh-422], and in the lab the schema listed a `422` `Validation Error` response per operation ✅[^lab] | The maintainer's 2019 reasons for 422: the request uses HTTP and JSON correctly but its contents are invalid, and a separate status lets clients handle all automatic validation errors as one class, apart from the app's own 400s ✅[^gh-422] |
| Malformed JSON | 422 `json_invalid` in 0.168.1 ✅[^fa-routing][^lab]; a 2022 commenter argued that syntactically invalid JSON should get 400 ✅[^gh-422] | The decode error is turned into a `RequestValidationError` ✅[^fa-routing]; other body-parsing failures get a 400 ✅[^fa-routing] |
| Echoing `exc.body` or the error back to the client | The docs say you could return the received body to the user while developing ✅[^fa-err], but warn that the exception holds the file name and line of the error, so returning it as a string could leak information about your system ✅[^fa-err]. A blog warns that internal error messages can expose credentials, API keys and personally identifiable information (PII) ✅[^hb] | The default 422 items also carry an `input` key with the data received ✅[^lab] |
| The docs' sample 422 body | The Handling Errors page shows `"msg": "value is not a valid integer"`, `"type": "type_error.integer"` ✅[^fa-err]; with Pydantic 2.14.4 the lab got type `int_parsing` and `Input should be a valid integer, unable to parse string as an integer` ✅[^lab] | The page's own text output shows the newer message ✅[^fa-err]; do not match on the sample's `msg` or `type` |
| `HTTPException` with a status that allows no body | A `Response` with no body, keeping status and headers ✅[^fa-exch] | The default handler checks the status first ✅[^fa-exch] |
| An unhandled exception: does the server keep running? | The post contradicts itself: it says the request gets a 500 while the server keeps running ✅[^hb] (Rank 4); the same post later says a global `Exception` handler prevents the server from crashing ✅[^hb] (Rank 4) | The post does not test either statement |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Keep the default handlers | Consistent bodies; the schema already lists the 422 response ✅[^lab] | The `{"detail": ...}` format is FastAPI's, not your API's |
| Custom handlers that call the defaults | Logging or metrics with unchanged bodies ✅[^fa-err] | One more layer to maintain |
| Custom bodies or status codes | Your own error format | The generated docs do not follow on their own ✅[^gh-422] |

## Takeaways
- Register HTTP error handlers for `starlette.exceptions.HTTPException`, not `fastapi.HTTPException`. [rule-candidate]
- Keep 422 for automatic validation errors and use other 4xx codes for errors your own code raises. [rule-candidate]
- Never send `exc.body`, `str(exc)` or internal messages to clients; map errors to safe public messages. [rule-candidate]
- Register an `Exception` handler if every error, the 500 included, must use your error format.
- Pick status codes and the error body shape with `web-apis/http-error-mapping.md`; this doc covers only how FastAPI routes the exceptions.

## Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Handling Errors](https://fastapi.tiangolo.com/tutorial/handling-errors/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: raising `HTTPException`, `detail` and headers, the two classes, custom and default handlers, reusing them, the received body and the leak warning, the sample 422 body. [^fa-err]
- [Response Model - Return Type](https://fastapi.tiangolo.com/tutorial/response-model/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: a server error for an invalid return value. [^fa-resp]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: the default handlers and `setdefault`, where `500`/`Exception` handlers go. [^fa-app]
- [fastapi/exception_handlers.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/exception_handlers.py) — FastAPI, 2026. Rank 1. Backs: the default handlers' responses. [^fa-exch]
- [fastapi/routing.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: `ResponseValidationError`, malformed JSON as a validation error, the 400 for other parse failures. [^fa-routing]
- [FastAPI Error Handling: Types, Methods, and Best Practices](https://www.honeybadger.io/blog/fastapi-error-handling) — Honeybadger Developer Blog, 2026. Rank 4. Backs: the 405 from Starlette, the PII warning, the self-contradicting statements on unhandled exceptions. [^hb]
- [Why status 422 instead of 400 when invalid (header, query, etc.) parameters in the request? (Discussion #7953)](https://github.com/fastapi/fastapi/discussions/7953) — fastapi/fastapi discussions, 2019–2022. Rank 6. Backs: Edge cases and Trade-offs, 422 versus 400. [^gh-422]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p07`, `p08`, `p19`, `p20`. [^lab]
- `fastapi/request-flow/request-flow-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/request-flow/request-flow-deep-dive.md` — the full investigation of the request flow, with every source.
- `web-apis/http-error-mapping.md` — mapping errors to status codes and problem details.
- `error-handling/` — handle errors once; library versus application errors.
- `fastapi/request-flow/validation-and-serialization.md` — where `RequestValidationError` and `ResponseValidationError` come from.
- `fastapi/request-flow/request-lifecycle.md` — where `ExceptionMiddleware` and `ServerErrorMiddleware` sit.
- `fastapi/async-and-lifecycle/middleware.md` — the full middleware stack.
- `fastapi/security/cors.md` — CORS (Cross-Origin Resource Sharing) headers on error responses.

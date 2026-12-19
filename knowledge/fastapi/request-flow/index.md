---
schema: topic-index/v1
kind: subtopic
topic: fastapi/request-flow
last-updated: 2026-12-16
---

# FastAPI request flow

How one HTTP request travels through a FastAPI 0.168.1 app: the ASGI (Asynchronous Server Gateway Interface) server and Starlette underneath, the middleware stack in outline, route matching in declaration order, how each parameter's source is decided, body parsing and Pydantic validation with the 422 body, the response model and its filtering options, input versus output models, OpenAPI and the docs pages, `HTTPException`, the default exception handlers, custom handlers and the 500 path. Not covered here: dependencies (`fastapi/dependencies/`), `async def` versus `def`, middleware in detail and streaming (`fastapi/async-and-lifecycle/`), security and CORS (`fastapi/security/`), routers, project layout and testing (`fastapi/applications/`), WebSockets, custom response classes, and the details of `jsonable_encoder`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [request-lifecycle.md](request-lifecycle.md) | concept | ASGI server, app, middleware, router, route and function in sequence; route order; the lab's `/users/me` 422 | verified |
| [validation-and-serialization.md](validation-and-serialization.md) | concept | Body parsing and the 422, the response model and its filtering, returning a `Response` directly, input versus output models, `ResponseValidationError` | verified |
| [parameters-and-openapi.md](parameters-and-openapi.md) | reference | Where each parameter is read from, the markers, required versus optional, `python-multipart`, OpenAPI and docs settings and defaults | verified |
| [error-handling.md](error-handling.md) | concept | `HTTPException` (FastAPI's versus Starlette's), the default handlers, custom and reused handlers, the 500 path, 422 versus 400 | verified |
| [request-flow-deep-dive.md](request-flow-deep-dive.md) | deep-dive | The full investigation: source walk-through in ten steps, worked examples, misconceptions and open conflicts | verified |

## References
- [FastAPI tutorial: first steps](https://fastapi.tiangolo.com/tutorial/first-steps/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

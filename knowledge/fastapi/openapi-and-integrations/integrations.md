---
schema: knowledge-doc/v1
type: reference
topic: fastapi/openapi-and-integrations
status: verified
applies-to: ["FastAPI 0.168.1 (docs pages fetched 2026-12-16; source and docs source at tag 0.168.1)", "a2wsgi"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [fastapi, apiroute, route-class, custom-request, get-route-handler, gzip, wsgi, a2wsgi, flask, django, graphql, strawberry, ariadne, graphene, opentelemetry, otlp, telemetry]
derived-from: [fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md]
ranked-sources: true
---

# FastAPI integration points: custom route classes, WSGI apps, GraphQL and OpenTelemetry

## Summary
**TL;DR:** Four ways to plug other code into a FastAPI 0.168.1 app: a custom `APIRoute` class whose `get_route_handler()` wraps every request of a router or app ✅[^custom-route]; a WSGI (Web Server Gateway Interface) app such as Flask mounted under a path with `WSGIMiddleware` from `a2wsgi` ✅[^wsgi]; any GraphQL library compatible with ASGI (Asynchronous Server Gateway Interface), Strawberry being the recommended one ✅[^graphql]; and OpenTelemetry, configured with the `telemetry` dictionary and `OTEL_*` environment variables ✅[^app-src][^otel].
**Use this when:** you need to read or change the request body before validation (gzip, msgpack, logging), add a header to every response of one router, mount Flask or Django next to FastAPI, add GraphQL, or send traces, metrics and logs to a monitoring service.
**Not this doc:** schema and docs customization → `fastapi/openapi-and-integrations/customizing-openapi-and-docs.md`; operation IDs (identifiers), callbacks and webhooks → `fastapi/openapi-and-integrations/callbacks-webhooks-and-clients.md`; mounting sub-applications in general → `fastapi/applications/applications-deep-dive.md`; middleware → `fastapi/async-and-lifecycle/middleware.md`.

## Scope
FastAPI 0.168.1 and the official pages for custom `Request` and `APIRoute` classes, WSGI, GraphQL and OpenTelemetry. Debugging with `uvicorn.run` and serving a frontend are not covered: the research run saved no source for them.

**Terms.** ASGI and WSGI are the Python standards that connect a web server to an app: FastAPI is ASGI ✅[^graphql], Flask and Django apps are WSGI ✅[^wsgi]. Analogy: two plug shapes; `WSGIMiddleware` is the travel adapter. Example: `app.mount("/v1", WSGIMiddleware(flask_app))` ✅[^wsgi]. A custom route class decides how each path operation's handler is built. Analogy: a receptionist placed in front of every clerk of one department, so each visitor passes through your code first. Example: `GzipRoute` in the first table below. In OpenTelemetry, a trace records one HTTP (Hypertext Transfer Protocol) request and the timed operations that handled it, and each timed operation is a span ✅[^otel]. Analogy: a trace is a receipt, each span one line on it. Example: a trace with a `GET /items/{item_id}` span ✅[^otel]. A provider supplies the objects that record traces, metrics or logs, and its configuration controls how that data is processed and exported ✅[^otel]; in the analogy, the provider is the till that prints the receipts. OTLP is the OpenTelemetry protocol for sending telemetry ✅[^otel].

## Catalog
### Custom `Request` and `APIRoute` classes
| Item | Value or effect |
|---|---|
| Use cases | Converting non-JSON (JavaScript Object Notation) bodies such as msgpack to JSON, decompressing gzip bodies, logging all request bodies ✅[^custom-route] |
| Custom `Request` | A `Request` subclass, for example `GzipRequest` overriding `body()` to decompress only when `Content-Encoding` contains `gzip`, caching the result in `_body` ✅[^custom-route] |
| Building one | `GzipRequest(request.scope, request.receive)`: the `scope` dict and the `receive` function, both from the ASGI specification, are what a new `Request` needs ✅[^custom-route] |
| Custom `APIRoute` | A subclass of `fastapi.routing.APIRoute` overriding `get_route_handler()`, which returns the function that receives a request and returns a response ✅[^custom-route] |
| Install for the whole app | `app.router.route_class = GzipRoute` ✅[^custom-route] |
| Install for one router | `APIRouter(route_class=TimedRoute)`: only that router's path operations use it ✅[^custom-route] |
| Body in an error handler | A route class that wraps the handler in `try`/`except RequestValidationError` can still read `await request.body()` and raise `HTTPException(status_code=422, detail={"errors": ..., "body": ...})` ✅[^custom-route] |

### WSGI apps (Flask, Django)
| Item | Value or effect |
|---|---|
| Package | `a2wsgi`, added with for example `uv add a2wsgi` ✅[^wsgi] |
| Import | `from a2wsgi import WSGIMiddleware` ✅[^wsgi] |
| Mount | `app.mount("/v1", WSGIMiddleware(flask_app))`: every request under `/v1/` goes to Flask, the rest to FastAPI ✅[^wsgi] |
| Result in the docs' example | `http://localhost:8000/v1/` answers `Hello, World from Flask!`; `http://localhost:8000/v2` answers `{"message": "Hello World"}` from FastAPI ✅[^wsgi] |
| Deprecated | `WSGIMiddleware` from `fastapi.middleware.wsgi`; the usage with `a2wsgi` is the same ✅[^wsgi] |

### GraphQL libraries
| Library | ASGI integration the docs name |
|---|---|
| Any ASGI-compatible library | Its GraphQL endpoint and normal FastAPI path operations can live in the same app ✅[^graphql] |
| Strawberry | Has docs for FastAPI; the recommended library, because its design is based on type annotations, closest to FastAPI's ✅[^graphql] |
| Ariadne | Has docs for FastAPI ✅[^graphql] |
| Tartiflette | Through Tartiflette ASGI ✅[^graphql] |
| Graphene | Through starlette-graphene3 ✅[^graphql] |
| Starlette's old `GraphQLApp` | Deprecated in Starlette; starlette-graphene3 covers the same use case with an almost identical interface ✅[^graphql] |

### OpenTelemetry
| Setting (`FastAPI(telemetry={...})`) | Default | Effect |
|---|---|---|
| `tracing` | `True` ✅[^app-src] | Record HTTP request and WebSocket connection spans ✅[^otel] |
| `metrics` | `True` ✅[^app-src] | Record HTTP request metrics ✅[^otel] |
| `logs` | `True` ✅[^app-src] | Record validation failures and unhandled exceptions ✅[^otel] |
| `operation_spans` | `True` ✅[^app-src] | Add spans for resolving dependencies, running the path operation function, serializing the response and each background task; `False` records only the HTTP request span ✅[^otel] |
| `exclude` | `None` ✅[^app-src] | A function that receives the ASGI scope; requests for which it returns `True` are skipped ✅[^otel] |
| `auto_configure` | `True` only when `FASTAPI_OTEL_AUTO_CONFIGURE` is `"true"` in any letter case ✅[^app-src] | Add exporters for endpoints set in environment variables; an explicit value overrides the variable ✅[^otel] |
| `tracer_provider`, `meter_provider`, `logger_provider` | `None`: global providers are used ✅[^app-src] | A provider passed here is used instead; whoever creates a provider manages its shutdown ✅[^otel] |
| (a key you leave out) | Keeps its default: your dictionary is merged over these defaults ✅[^app-src] | — |

| Environment variable | Effect |
|---|---|
| `FASTAPI_OTEL_AUTO_CONFIGURE=true` | Turns on FastAPI's automatic exporter setup ✅[^otel] |
| `OTEL_SERVICE_NAME` | Names the app in the monitoring service ✅[^otel] |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Base URL (web address); traces go to `/v1/traces`, metrics to `/v1/metrics`, logs to `/v1/logs` under it ✅[^otel] |
| `OTEL_EXPORTER_OTLP_HEADERS` | Authentication headers the service asks for, for example `api-key=YOUR_API_KEY` ✅[^otel] |

## Lookup notes
**What OpenTelemetry records without settings.** FastAPI records HTTP request traces, metrics and logs by default, and traces and logs for WebSocket connections; you only configure where to send them ✅[^otel]. Install with `uv add "fastapi[standard]"`; the standard extras include the packages that send telemetry ✅[^otel].

**Which tool fits** (cells with a source marker are what the official pages state; cells without one are this doc's reading):

| Situation | Simpler choice | When the alternative fits |
|---|---|---|
| Accept gzip-compressed request bodies | The provided `GzipMiddleware`; the `GzipRequest` route class is a toy example ✅[^custom-route] | A route class when you must change the body itself, for example msgpack to JSON ✅[^custom-route] |
| Read the request body when validation fails | A custom `RequestValidationError` handler, probably a lot easier ✅[^custom-route] | The `try`/`except` route class, which shows how the internals interact ✅[^custom-route] |
| Mount a WSGI app | `WSGIMiddleware` from `a2wsgi` ✅[^wsgi] | Not the deprecated `fastapi.middleware.wsgi` import ✅[^wsgi] |
| Add GraphQL | Strawberry ✅[^graphql] | Another listed library if your use case prefers it ✅[^graphql]; starlette-graphene3 for old `GraphQLApp` code ✅[^graphql] |
| Telemetry for mounted sub-applications | One configuration on the main app | Independent configuration per sub-application is not guaranteed, because providers are global by default ✅[^otel] |
| Another library already exports to the same destination | Leave `FASTAPI_OTEL_AUTO_CONFIGURE` unset or `false`, to avoid duplicate telemetry ✅[^otel] | `auto_configure` on when FastAPI should add the exporter ✅[^otel] |

**The timing-header example, as the page gives it (not run here).** `TimedRoute` wraps the handler, measures the time and sets `response.headers["X-Response-Time"]`; installed with `APIRouter(route_class=TimedRoute)`, the router's `GET /timed` responses carry `X-Response-Time` with the duration, while the app's own `GET /` (`not_timed`, returning `{"message": "Not timed"}`) is outside the router ✅[^custom-route].

**Logs can leak data.** Exception logs include the exception's type, message and stack trace, which can contain sensitive information; filter them with the provider's log processors or set `logs` to `False` ✅[^otel]. Validation-failure logs carry the route and the error count, not the invalid input ✅[^otel].

**Background tasks and response time.** Background task spans stay in the request's trace but run after the HTTP response span ends, so they do not add to the measured response time ✅[^otel].

## Takeaways
- Use the provided `GzipMiddleware` or a `RequestValidationError` handler where they fit; write a custom `APIRoute` when you must read or change the request body before your path operation gets it.
- Import `WSGIMiddleware` from `a2wsgi`, never from `fastapi.middleware.wsgi`. [rule-candidate]
- Pick Strawberry for new GraphQL work.
- Configure telemetry once, on the main app, and turn `FASTAPI_OTEL_AUTO_CONFIGURE` off when another library already exports to the same place.
- Treat exception logs sent to a monitoring service as possibly sensitive.

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- [Custom Request and APIRoute class](https://fastapi.tiangolo.com/how-to/custom-request-and-route/) — FastAPI, living. Rank 1. Backs: use cases, `GzipRequest`, `GzipRoute`, `scope` and `receive`, `route_class`, the error-handler route, `TimedRoute`, `GzipMiddleware` and handler tips. [^custom-route]
- [Including WSGI - Flask, Django, others](https://fastapi.tiangolo.com/advanced/wsgi/) — FastAPI, living. Rank 1. Backs: `a2wsgi`, the mount and its results, the deprecated import. [^wsgi]
- [GraphQL (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/graphql.md) — FastAPI, 2026. Rank 1. Backs: ASGI, the libraries and their integrations, Strawberry, `GraphQLApp`. [^graphql]
- [OpenTelemetry](https://fastapi.tiangolo.com/advanced/opentelemetry/) — FastAPI, living. Rank 1. Backs: what is recorded by default, the settings' effects, environment variables, providers, sub-applications, duplicate export, logs, background task spans. [^otel]
- [fastapi/applications.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/applications.py) — FastAPI source, 2026. Rank 1. Backs: the `telemetry` defaults and merge, global providers. [^app-src]
- `fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/openapi-and-integrations/customizing-openapi-and-docs.md` — the schema and the docs pages.
- `fastapi/openapi-and-integrations/callbacks-webhooks-and-clients.md` — operation IDs, callbacks and webhooks.
- `fastapi/applications/applications-deep-dive.md` — `APIRouter`, `include_router` and mounted sub-applications.

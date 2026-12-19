---
schema: topic-index/v1
kind: topic
topic: fastapi
last-updated: 2026-12-16
---

# FastAPI

FastAPI 0.168.1, the Python web framework for building APIs, on Starlette 1.10.0, Pydantic 2.14.4 and Uvicorn 0.57.0 (Python 3.15): how a request flows, the dependency-injection system, async handlers and the thread pool, lifecycle, middleware, security utilities, project structure, data access, testing and deployment. Not covered: the Python language and `asyncio` themselves (see `python/`), and cross-language concurrency (see `concurrency/`). Start with `learning-path.md`; for review comments, `best-practices.md`.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | A reading order in seven stages and a map of all 154 pages of the official docs at 0.168.1 to the docs here | verified |
| [best-practices.md](best-practices.md) | reference | Forty numbered practices (`FB-1` to `FB-40`), each with its situation and its evidence: a lab run or an official source | verified |
| [lab-setup.md](lab-setup.md) | how-to | The Docker lab on `python:3.15.3-slim` with pinned versions: build, run the probes, pick the test client per probe, clean up | verified |

## Subtopics
| Subtopic | Summary |
|---|---|
| [request-flow/](request-flow/index.md) | ASGI and Starlette underneath, routing and path operations, parameters, validation and serialization, OpenAPI, the error path |
| [dependencies/](dependencies/index.md) | `Depends`, sub-dependencies, caching, `yield` dependencies and scopes, `Security` |
| [async-and-lifecycle/](async-and-lifecycle/index.md) | `async def` vs `def`, the thread pool, background tasks, lifespan, middleware, WebSockets, streaming |
| [security/](security/index.md) | OAuth2 flows, JWT bearer, scopes, API keys, CORS |
| [applications/](applications/index.md) | `APIRouter` and project layout, settings, SQLAlchemy and SQLModel sessions, testing |
| [deployment-and-upgrades/](deployment-and-upgrades/index.md) | `fastapi run`, Uvicorn workers, containers, proxies, performance, upgrades |
| [responses-and-forms/](responses-and-forms/index.md) | Status codes, headers and cookies, forms and files, additional and custom responses, static files, templates |
| [openapi-and-integrations/](openapi-and-integrations/index.md) | OpenAPI and docs-UI customization, callbacks, webhooks, generated clients, WSGI, GraphQL, OpenTelemetry |

## References
- [FastAPI documentation](https://fastapi.tiangolo.com/) — FastAPI, living. Backs: topic scope.
- [fastapi on PyPI](https://pypi.org/project/fastapi/0.168.1/) — Python Software Foundation, 2026. Backs: the current release, 0.168.1 (2026-12-14).

## Related
- `python/` — the language and `asyncio`.
- `concurrency/blocking-in-async-runtimes.md` — blocking calls inside an event loop, across languages.
- `web-apis/http-error-mapping.md` — mapping errors to status codes and problem details.
- `security/jwt-storage-and-revocation-deep-dive.md` — storing and revoking JWTs.

---
schema: topic-index/v1
kind: subtopic
topic: fastapi/dependencies
last-updated: 2026-12-16
---

# FastAPI dependencies

The dependency-injection system of FastAPI 0.168.1: how `Depends` builds and solves a graph per request, the per-request cache and its key, `def` versus `async def` dependencies, classes and callable instances, decorator, router and app dependencies and their order, `Security` and `SecurityScopes`, `dependency_overrides`, `yield` dependencies with their `scope` values, the exception path, `max_concurrency`, and the version history from 0.28.0 to 0.168.0. Not covered here: OAuth2 flows and tokens (`fastapi/security/`), `TestClient` and test layout (`fastapi/applications/`), background tasks and lifespan events themselves (`fastapi/async-and-lifecycle/`), dependencies in WebSocket handlers, overriding lifespan dependencies in tests, and how dependencies appear in OpenAPI.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [dependency-injection.md](dependency-injection.md) | concept | The graph built from signatures and solved per request, the cache key, thread pool versus event loop, run order, `SecurityScopes`, overrides | verified |
| [yield-dependencies-and-scopes.md](yield-dependencies-and-scopes.md) | concept | When exit code runs per `scope`, nesting rules, the exception path, background tasks and streaming, the 0.106.0 to 0.121.0 history, `max_concurrency` | verified |
| [dependency-options.md](dependency-options.md) | reference | `Depends` and `Security` parameters, `scope` values, override rules, errors, versions | verified |
| [dependencies-deep-dive.md](dependencies-deep-dive.md) | deep-dive | The full investigation: source walk-through, worked examples, six misconceptions | verified |

## References
- [FastAPI tutorial: dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

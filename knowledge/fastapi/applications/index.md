---
schema: topic-index/v1
kind: subtopic
topic: fastapi/applications
last-updated: 2026-12-16
---

# FastAPI applications

Building a larger FastAPI 0.168.1 app: `APIRouter` and `include_router` versus mounted sub-applications and the official project layout; pydantic-settings `BaseSettings`, `.env` loading, source priority and an `@lru_cache` settings dependency; one database session per request with SQLModel's `Session` and SQLAlchemy 2.1's `AsyncSession` (`expire_on_commit`, no lazy loading, one session per task); and testing with `TestClient`, async clients, `LifespanManager`, WebSocket tests, `dependency_overrides` and the httpx to httpx2 move in Starlette. Not covered here: Alembic migrations, SQLModel with async sessions, testing against a real PostgreSQL server, secrets managers and nested settings, `Depends` mechanics (`fastapi/dependencies/`), lifespan and WebSockets themselves (`fastapi/async-and-lifecycle/`), and `root_path` behind proxies (`fastapi/deployment-and-upgrades/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [project-structure.md](project-structure.md) | concept | `APIRouter` options, live `include_router`, dependency order, the tutorial layout, `app.mount` sub-applications | verified |
| [settings.md](settings.md) | how-to | `BaseSettings`, `.env`, source priority, case rules and Windows, `@lru_cache` `get_settings`, test overrides | verified |
| [database-sessions.md](database-sessions.md) | concept | One engine, one session per request, `AsyncSession` rules, `expire_on_commit`, `MissingGreenlet`, commit and rollback | verified |
| [testing.md](testing.md) | how-to | `TestClient` and lifespan, httpx2, async tests with `LifespanManager`, overrides, WebSockets, troubleshooting | verified |
| [applications-deep-dive.md](applications-deep-dive.md) | deep-dive | The full investigation: routers, settings, sessions and tests, with the misconceptions and source conflicts | verified |

## References
- [FastAPI tutorial: bigger applications](https://fastapi.tiangolo.com/tutorial/bigger-applications/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

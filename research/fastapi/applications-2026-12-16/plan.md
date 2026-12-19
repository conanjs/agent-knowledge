# Plan: FastAPI applications (structure, settings, database sessions, testing)

Run: `research/fastapi/applications-2026-12-16` · requested 2026-12-16 · `topic: fastapi/applications` · `MODE: full-verified` · `CAP: 4`

## Question

How is a larger FastAPI 0.168.1 application built as the official docs and the libraries' own docs teach it: split into `APIRouter`s (and sub-applications), configured with pydantic-settings, given one database session per request with SQLAlchemy 2.1 async or SQLModel, and tested with `TestClient`, HTTPX `AsyncClient` and `app.dependency_overrides`? What rules must a user follow, and what goes wrong when they don't?

The deep dive feeds four typed docs: `project-structure` (concept), `settings` (how-to), `database-sessions` (concept), `testing` (how-to).

## Sub-questions per profile

- **taxonomy** (seed: `https://fastapi.tiangolo.com/tutorial/bigger-applications/`). Name the parts and the official terms: `APIRouter`, `include_router` and its parameters (`prefix`, `tags`, `dependencies`, `responses`), router-level dependencies, the package layout of the tutorial (`app/main.py`, `routers/`, `internal/`, `dependencies.py`, relative imports), sub-applications and `app.mount` (vs `include_router`); `BaseSettings`, `SettingsConfigDict`, `env_file`; `AsyncEngine`, `AsyncSession`, `async_sessionmaker`, `expire_on_commit`; SQLModel's `Session`, `SessionDep`; `TestClient`, `AsyncClient`, `ASGITransport`, `dependency_overrides`. Expected sources: the seed, FastAPI's sub-applications page, the pydantic-settings docs page, SQLModel's FastAPI tutorial.
- **ground-truth** (seeds: `https://fastapi.tiangolo.com/advanced/settings/`, `https://fastapi.tiangolo.com/tutorial/sql-databases/`, `https://fastapi.tiangolo.com/tutorial/testing/`). The exact mechanism and rules: how `include_router` copies routes and merges prefix/tags/dependencies; `BaseSettings` reading env vars and `.env` (precedence, case, the `python-dotenv` requirement), `@lru_cache` on `get_settings` and overriding it in tests; the session-per-request `yield` dependency of the SQL tutorial; `TestClient` behaviour (sync calls, `with` block runs lifespan, WebSocket testing). Fourth slot: the official Starlette page or release note behind `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.` (Starlette 1.10.0 at the latest).
- **practitioner** (seeds: `https://fastapi.tiangolo.com/advanced/async-tests/`, `https://fastapi.tiangolo.com/advanced/testing-dependencies/`, `https://docs.sqlalchemy.org/en/21/orm/extensions/asyncio.html`). How to apply it: async tests with `AsyncClient(transport=ASGITransport(app=app), base_url=...)` and `anyio`/`pytest` markers; overriding dependencies and clearing `dependency_overrides`; SQLAlchemy 2.1 async: `create_async_engine`, `async_sessionmaker(expire_on_commit=False)`, `session.begin()`, commit/rollback, eager loading (`selectinload`), `AsyncAttrs.awaitable_attrs`, one `AsyncSession` per task. Fourth slot: FastAPI's "testing events" (lifespan) or "testing WebSockets" page, whichever the seeds leave open.
- **pitfall** (no seeds). Misconceptions and failure modes, each with the harm: lazy loading in async code (`MissingGreenlet`, implicit IO), sharing one `AsyncSession` across concurrent tasks, `expire_on_commit=True` leaving expired attributes after commit, `TestClient` used without `with` so lifespan does not run, `dependency_overrides` left set between tests, `Settings()` built at import time or not cached, mixing `mount` (sub-app, own OpenAPI, own middleware) with `include_router`, and the deprecated httpx path in `starlette.testclient` (if ground-truth does not find it). Sources: SQLAlchemy 2.1 docs (asyncio, session basics/state), Starlette docs or release notes, FastAPI docs pages, Rank 3+ practitioner write-ups only where the official pages are silent.

## Out of scope (other runs or existing docs)

- Other FastAPI runs: request flow and routing internals (run 1); `Depends` mechanics, `yield` dependency scopes, `dependency_overrides` as a mechanism (run 2: here only their use for sessions and tests); lifespan, middleware, WebSockets themselves (run 3: here only how to test them); security (run 4); deployment, workers, `root_path`, upgrades (run 6).
- Already in `knowledge/`, linked under Related and not repeated:
  - `knowledge/operations/config-at-startup.md` (config read once at startup, Pydantic Settings, `frozen=True`);
  - `knowledge/postgresql/transactions-and-isolation-deep-dive.md`, `knowledge/postgresql/transactions-and-locks.md`, `knowledge/postgresql/pagination.md` (isolation, locks, paging);
  - `knowledge/python/tooling/testing-debugging-and-profiling.md` and `knowledge/python/concurrency/` (pytest, `asyncio`);
  - `knowledge/testing/index.md`;
  - `knowledge/software-design/architecture-styles/modular-monolith.md` and `knowledge/software-design/architecture-styles/vertical-slice-architecture.md` (layout styles beyond the official tutorial);
  - `knowledge/error-handling/index.md`.
- Alembic migrations, other ORMs, sync SQLAlchemy beyond what SQLModel's tutorial uses.

## Doc

- `topic: fastapi/applications`; `applies-to`: FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, pydantic-settings 2.16.4, SQLAlchemy 2.1.10, SQLModel 0.0.50, HTTPX 0.29.0, Python 3.15 (trimmed to what the sources back).
- No code probes (caller's instruction: no FastAPI in the harness image); open behaviour questions go to a "For the lab:" list in the report.

## Budget

| Agent | Estimate |
|---|---|
| 4 workers × ~135k (cap 4) | ~540k |
| Judge, ~80 claims × 2.6k, 1 round (up to 3 with 2 patch rounds) | ~210k (up to ~630k) |
| Orchestrator (reading passages, writing, checks) | ~200k |
| **Total** | **~950k (up to ~1.4M)** |

Risk: cap 4 with seven seeds leaves few free slots; the testing-events, testing-WebSockets and sub-applications pages compete with the Starlette deprecation note. If coverage is thin after step 3, the gap is reported, not filled from memory.

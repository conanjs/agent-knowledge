---
schema: deep-dive/v1
topic: fastapi/applications
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "pydantic-settings 2.16.4", "SQLAlchemy 2.1", "SQLModel 0.0.50", "httpx2 / HTTPX 0.29.0"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: fastapi/applications/project-structure.md, on: 2026-12-16 }
  - { path: fastapi/applications/settings.md, on: 2026-12-16 }
  - { path: fastapi/applications/database-sessions.md, on: 2026-12-16 }
  - { path: fastapi/applications/testing.md, on: 2026-12-16 }
tags: [fastapi, apirouter, sub-applications, pydantic-settings, sqlalchemy, asyncsession, sqlmodel, testing, testclient, dependency-overrides]
ranked-sources: true
---

# Building a larger FastAPI application: routers, settings, database sessions and tests

## Summary
**TL;DR:** A larger FastAPI app is split into `APIRouter` modules that `include_router` merges into one app and one OpenAPI schema, while `mount` attaches a fully independent sub-application. Settings come from a pydantic-settings `BaseSettings` class served by an `@lru_cache` dependency, the database through one engine for the whole app and one session per request from a `yield` dependency, and tests swap any of these through `app.dependency_overrides`. With SQLAlchemy's `AsyncSession`, implicit IO is forbidden: no lazy loading, no expired attributes, one session per task.
**Use this when:** laying out a FastAPI project beyond one file, wiring settings or a database session into path operations, choosing `TestClient` or an async client for tests, or debugging `MissingGreenlet`, `IllegalStateChangeError`, a lifespan that does not run in tests, or the Starlette httpx deprecation warning.
**Depth:** the official "Bigger Applications" layout and router mechanics, sub-applications, pydantic-settings resolution and caching, FastAPI's SQLModel session-per-request tutorial, SQLAlchemy 2.1 asyncio sessions (transactions, `expire_on_commit`, loading), `TestClient`, async tests, overrides, lifespan and WebSocket tests, the httpx to httpx2 move in Starlette 1.2+, and the misconceptions the sources record. The pages were read on 2026-12-16, when FastAPI 0.168.1 and Starlette 1.10.0 were current; the FastAPI and pydantic-settings pages are the live "latest" docs and state no version themselves.

## 1. Mental model

**The problem.** One `main.py` grows until every route, dependency and setting lives in one file. FastAPI offers a "convenience tool to structure your application", which its docs call the equivalent of Flask's Blueprints ✅[^bigger].

**The thesis.** A larger app is a set of long-lived objects created once and per-request objects derived from them, all handed to path operations as dependencies: one engine for the whole app and a new session for each request (§3.4), one cached settings object (§3.3), and, in tests, any of them replaced through `app.dependency_overrides` (§3.6).

**Analogy.** Routers are the chapters of one handbook: written separately, bound into one book with one table of contents (the OpenAPI schema). A mounted sub-application is a separate book on the same shelf, with its own table of contents. The engine is the building's water main, laid once; each request opens its own tap (a session) and closes it when done.

**Scope.** This doc covers project structure, settings, database sessions and testing. `Depends` mechanics, `yield`-dependency scopes, lifespan and WebSockets themselves, security and deployment belong to the other FastAPI subtopics (see Related).

## 2. Concept architecture

### Project layout
The tutorial's layout is a package `app` (it has `__init__.py`) holding `main.py` and `dependencies.py`, a subpackage `routers` with the submodules `items.py` and `users.py`, and a subpackage `internal` with `admin.py` ✅[^bigger].

```text
app/
├── __init__.py
├── main.py           # creates FastAPI(), includes the routers
├── dependencies.py   # shared dependencies (get_token_header, get_query_token)
├── routers/
│   ├── __init__.py
│   ├── items.py      # router = APIRouter(prefix="/items", ...)
│   └── users.py
└── internal/
    ├── __init__.py
    └── admin.py      # a router shared with other projects
```

### Routers versus sub-applications
- **`APIRouter`** is a "mini FastAPI" class: it supports the same options, parameters, responses, dependencies and tags ✅[^bigger].
- **`include_router`** adds an `APIRouter`'s routes to the main app. Included routers are not "mounted" and not isolated from the rest of the application, so that their path operations appear in the OpenAPI schema and the docs UIs ✅[^bigger].
- **A sub-application** is another standard `FastAPI` instance, "mounted" at a path with `app.mount(...)`. It is used when you need two independent applications, each with its own OpenAPI and its own docs UI, and it handles everything under its path ✅[^subapps].

### Settings
A class inheriting from `BaseSettings` reads every field not passed as a keyword argument from the environment, still uses the default when the matching variable is not set, and is configured through `model_config = SettingsConfigDict(...)`, imported from `pydantic_settings` ✅[^ps].

### Data access
- For asyncio, `create_async_engine()` creates an `AsyncEngine`, which delivers an `AsyncConnection` through `connect()` and `begin()` ✅[^sa-asyncio].
- `AsyncSession` is the asyncio version of `Session`, a proxy for a traditional `Session` instance; it is a mutable, stateful object that represents a single database transaction in progress, and `async_sessionmaker` is the configurable factory that creates new ones, like `sessionmaker` ✅[^sa-asyncio].

### Test tools
- `TestClient` comes from Starlette: `fastapi.testclient` is the same `starlette.testclient`, re-exported for convenience ✅[^fa-testing].
- `app.dependency_overrides` is a plain dict: the key is the original dependency, the value is the override, and FastAPI then calls the override instead ✅[^fa-overrides].

## 3. How it works

### 3.1 Composing routers
1. An `APIRouter` created with `prefix`, `tags`, `responses` and `dependencies` applies them to all the path operations it holds; its dependencies are executed for each request, and, as with decorator dependencies, no value is passed to the path operation function ✅[^bigger].
2. Router dependencies run first, then the dependencies in the decorator, then the normal parameter dependencies; dependencies declared on the app, `FastAPI(dependencies=[...])`, are combined with each router's dependencies ✅[^bigger].
3. The same parameters can be passed to `app.include_router()` instead, leaving the original router unmodified; they affect that router only in this app, so other projects can reuse it with, for example, a different authentication method ✅[^bigger].
4. Inclusion is live: FastAPI keeps the original routers and path operations active and combines their prefixes, dependencies, tags and responses when handling requests and generating OpenAPI; a router can include another (`router.include_router(other_router)`) before or after being included in the app, and path operations added later are visible through the earlier inclusion ✅[^bigger].
5. One router can be included several times with different prefixes, for example `/api/v1` and `/api/latest` ✅[^bigger].
6. Inside `app/routers/items.py`, `from ..dependencies import get_token_header` goes from the package `app/routers/` to its parent `app/` and finds `app/dependencies.py` ✅[^bigger].

### 3.2 Mounting a sub-application
`app.mount("/subapi", subapi)` attaches the sub-application; FastAPI passes the mount path to it through the ASGI `root_path` mechanism and handles nested mounts automatically, and the sub-application's docs at `/subapi/docs` show only its own path operations, under the `/subapi` prefix ✅[^subapps].

### 3.3 Resolving settings
1. By default an environment variable's name is the field's name, `env_prefix` (default: empty) adds a prefix, and names are case-insensitive unless `case_sensitive=True` is set ✅[^ps].
2. The values are then converted and validated to the declared types, so `items_per_user: int` yields an `int` ✅[^fa-settings].
3. When one field gets a value from several places, the priority, highest first, is: CLI arguments (if `cli_parse_args` is on), initialiser arguments, environment variables, the dotenv file, the secrets directory, field defaults ✅[^ps].
4. A `.env` file is loaded through `env_file` in `model_config` or the `_env_file` argument at instantiation; `_env_file` overrides `env_file`, several files load in order, each overriding the previous, and a relative `env_file` is looked up only in the current working directory unless `env_file_depth` is set ✅[^ps].
5. Each `Settings()` call builds a new object and reads the `.env` file again, so a dependency without caching would do it on every request; `@lru_cache` creates the object only once, the first time the function is called, because it runs the function once per distinct combination of arguments ✅[^fa-settings].

### 3.4 One session per request (FastAPI's SQLModel tutorial)
1. The app has one single engine object, created with `connect_args={"check_same_thread": False}` so FastAPI can use the same SQLite database from different threads, which is needed because one request could use more than one thread, for example in dependencies ✅[^fa-sql].
2. A `yield` dependency provides a new `Session` for each request: `get_session()` opens `with Session(engine) as session:` and yields it, and `SessionDep = Annotated[Session, Depends(get_session)]` is the alias path operations declare ✅[^fa-sql].
3. Tables are created at startup by registering `create_db_and_tables` as a lifespan dependency, `FastAPI(dependencies=[Depends(create_db_and_tables, scope="lifespan")])`, which FastAPI calls once before serving requests; for production the page suggests a migration script run before the app starts, with Alembic used directly for now ✅[^fa-sql].
4. A create endpoint adds the object to the session, commits, refreshes it and returns it ✅[^fa-sql].

### 3.5 Async sessions (SQLAlchemy 2.1)
1. A session used in `async with async_session() as session:` is closed at the end of the block, which is equivalent to `AsyncSession.close()` ✅[^sa-asyncio].
2. A `begin()` block frames the transaction: if all operations succeed it commits, and if an exception is raised it rolls back immediately before propagating the exception ✅[^sa-session]. Database IO normally does not happen at `begin()`, because transactions begin on demand ✅[^sa-asyncio].
3. Implicit IO is not allowed under asyncio: reading a relationship on a freshly loaded object without eager loading normally lazy loads, which usually emits IO to the database and fails. The page's ways around it are `selectinload()`, which it calls the most useful eager loading strategy for asyncio; the `AsyncAttrs` mixin, whose `awaitable_attrs` delivers any attribute as an awaitable (`await a1.awaitable_attrs.bs`); and relationships declared `lazy="raise"` so they never emit SQL by default ✅[^sa-asyncio].
4. `AsyncSession.run_sync()` runs a plain function inside a greenlet so that synchronous code becomes awaits at the driver; the callable runs inline in the event loop and blocks on traditional IO calls ✅[^sa-asyncio].
5. A commit normally expires all attributes; with `expire_on_commit=False` an attribute stays readable after `await session.commit()` ✅[^sa-asyncio].
6. An engine created in a scope that goes away should be disposed with `await engine.dispose()`: SQLAlchemy cannot close the pooled connections in `__del__` because there is no chance to `await` there ✅[^sa-asyncio].

### 3.6 Test clients
1. `TestClient` request calls are standard function calls, not awaitables, so the tests are plain `def` functions run by pytest ✅[^fa-testing].
2. `TestClient` runs the lifespan handler only when used as a context manager, not when it is instantiated ✅[^st-testclient].
3. In an async test function `TestClient` no longer works, so the test uses HTTPX's `AsyncClient` with `ASGITransport(app=app)` directly, marked `@pytest.mark.anyio` ✅[^fa-async-tests].
4. When the app needs startup and shutdown to run, FastAPI's page wraps the client in `async with LifespanManager(app) as manager` and passes `ASGITransport(app=manager.app)` ✅[^fa-async-tests]. The library's README explains that `manager.app` is the app that knows the lifespan state ✅[^asgi-lifespan].
5. An override works wherever the dependency is used: a path operation function, a path operation decorator, an `include_router()` call ✅[^fa-overrides].
6. Starlette's `TestClient` is built on httpx2; plain httpx is still supported but deprecated ✅[^st-testclient]. httpx2 is a fork of httpx 0.28.1 with the same public API ✅[^httpx2].

## 4. Worked examples

### 4.1 A router with shared options, and a reused router included with its own
`app/routers/items.py` declares `router = APIRouter(prefix="/items", tags=["items"], dependencies=[Depends(get_token_header)], responses={404: {"description": "Not found"}})`, so its paths become `/items/` and `/items/{item_id}`; `app/main.py` then includes the shared admin router with its own options:

```python
app = FastAPI(dependencies=[Depends(get_query_token)])
app.include_router(users.router)
app.include_router(items.router)
app.include_router(
    admin.router,
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(get_token_header)],
    responses={418: {"description": "I'm a teapot"}},
)
```

Each admin path operation then has the prefix `/admin`, the tag `admin`, the dependency `get_token_header` and the response 418 ✅[^bigger].

### 4.2 Overriding settings in a test
```python
@lru_cache
def get_settings():
    return Settings()

# test_main.py
def get_settings_override():
    return Settings(admin_email="testing_admin@example.com")

app.dependency_overrides[get_settings] = get_settings_override
```

A test calling `GET /info` then receives `"admin_email": "testing_admin@example.com"` ✅[^fa-settings].

### 4.3 A test database with pytest fixtures (SQLModel)
```python
@pytest.fixture(name="session")
def session_fixture():
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        yield session

@pytest.fixture(name="client")
def client_fixture(session: Session):
    def get_session_override():
        return session
    app.dependency_overrides[get_session] = get_session_override
    client = TestClient(app)
    yield client
    app.dependency_overrides.clear()
```

`POST /heroes/` with `{"name": "Deadpond", "secret_name": "Dive Wilson"}` then returns status 200 with an `id` that is not `None`; the in-memory URL `sqlite://` is used from several threads, which is why the engine gets `poolclass=StaticPool` ✅[^sqlm-tests].

### 4.4 An async test
```python
@pytest.mark.anyio
async def test_root():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as ac:
        response = await ac.get("/")
    assert response.status_code == 200
```

The imports are `pytest` and `from httpx import ASGITransport, AsyncClient` ✅[^fa-async-tests].

### 4.5 Lifespan and WebSocket tests
- A WebSocket is tested with the same `TestClient`: `with client.websocket_connect("/ws") as websocket:` then `websocket.receive_json()`, which in the page's test returns `{"msg": "Hello WebSocket"}` ✅[^fa-ws].
- A route that uses a lifespan dependency is called inside `with TestClient(app) as client:`; entering the block runs startup and leaving it runs cleanup. The test sets `app.dependency_overrides[github_client]` on the line before `try:`, enters `with TestClient(app) as client:` inside `try`, asserts that `GET /version` returns `{"version": "1.2.3"}` and `GET /release-notes` returns `Added CSV export.`, and removes the override with `del` in `finally` ✅[^fa-lifespan-tests].

## 5. Reference & invariants

### Rules
| Rule | Modal | Source |
|---|---|---|
| A router `prefix` must not include a final `/` (`/items`, not `/items/`) | MUST NOT | ✅[^bigger] |
| Avoid mutating `router.routes` directly after including a router; add routes with path operation decorators and `.include_router()` | SHOULD NOT | ✅[^bigger] |
| To use SQLAlchemy 2.1's asyncio extension, the `sqlalchemy[asyncio]` extra must be installed: greenlet is no longer installed by default | MUST | ✅[^sa-asyncio] |
| A single `AsyncSession` must not be used in several asyncio tasks at once: one `AsyncSession` per task | MUST NOT | ✅[^sa-session] |
| With `AsyncSession` in its default mode, special care must be taken to avoid lazy loading and other expired-attribute access | MUST | ✅[^sa-asyncio] |
| `expire_on_commit` should normally be `False` with asyncio; `expire()` should be avoided in favour of `refresh()` | SHOULD | ✅[^sa-asyncio] |
| `Session.rollback()` expires everything in the session and should be avoided outside error cases | SHOULD | ✅[^sa-errors] |
| ORM sessions should be closed explicitly (`.close()` or a context manager) when their work is done; garbage collection cannot be relied on to release connections in time | SHOULD | ✅[^sa-errors] |
| `websocket_connect()` must be used as a context manager; it does not support `params`, so query arguments go in the URL | MUST | ✅[^st-testclient] |
| Overrides of lifespan dependencies are set before entering `with TestClient(app)`, because FastAPI looks lifespan dependencies up at startup | (procedure) | ✅[^fa-lifespan-tests] |
| For a per-test override, set it at the start of the test and reset it at the end; `app.dependency_overrides = {}` removes all overrides | may | ✅[^fa-overrides] |
| Reading a `.env` file needs `python-dotenv` added to the project | (procedure) | ✅[^fa-settings] |

### Values and defaults
| Item | Value | Source |
|---|---|---|
| `async_sessionmaker.__init__` defaults | `autoflush=True`, `expire_on_commit=True` | ✅[^sa-asyncio] |
| `Settings(_env_file=None)` | loads no dotenv file, even one set in `model_config` | ✅[^ps] |
| Unknown key in `.env` with `extra=forbid` (the default) | `ValidationError` at settings construction | ✅[^ps] |
| Starlette httpx2 timeline | 1.2.0 (2026-05-28): "Support httpx2 in the test client #3291"; 1.3.0 (2026-06-11): httpx2 added to the `full` extra, testclient typing and warnings adjusted | ✅[^st-notes] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: lazy loading works with `AsyncSession` as it does with `Session`
**False.** `MissingGreenlet` usually means IO was attempted in an unexpected place, with a calling pattern that does not allow `await`; with the ORM it is "nearly always due to the use of lazy loading" ✅[^sa-errors]. **Harm:** the attribute access raises instead of loading. **Instead:** load relationships with `selectinload()`, read them with `awaitable_attrs`, or declare them `lazy="raise"` (§3.5).

### Misconception: one `AsyncSession` can serve several concurrent tasks
**False.** Sharing one `Session` across threads, or one `AsyncSession` across concurrent tasks such as `asyncio.gather()`, is not an appropriate use; since SQLAlchemy 2.0 the session detects it and raises `IllegalStateChangeError` or a related concurrency error. **Harm:** without that detection the objects would reach an invalid state and produce hard-to-debug errors, including driver-level errors on the connections themselves ✅[^sa-errors]. **Instead:** one `AsyncSession` per task (§5).

### Misconception: the session factory's defaults suit async code
**False.** `async_sessionmaker` defaults to `expire_on_commit=True` (§5), while a commit normally expires all attributes, and with `AsyncSession` expired-attribute access must be avoided ✅[^sa-asyncio]. For objects used after their session, the most common reason they must reload is the expiry from the last `commit()`, and the error page says `expire_on_commit` should be `False` for them. **Harm:** a detached object asked to lazy load raises the "Parent instance is not bound to a Session" error, most often because the session was closed ✅[^sa-errors]. **Instead:** `async_sessionmaker(engine, expire_on_commit=False)`.

### Misconception: SQLAlchemy can be left to clean up an async engine
**False.** Failing to dispose an `AsyncEngine` when it falls out of scope may print warnings such as `RuntimeError: Event loop is closed` during garbage collection ✅[^sa-asyncio]. **Instead:** `await engine.dispose()`.

### Pitfall: connection pool exhaustion
An app running in a thread pool of 30 concurrent threads, one connection per thread, gets the pool timeout error under enough concurrent requests unless the pool allows at least 30 checked-out connections; the fix is to raise the pool limits or lower the thread count ✅[^sa-errors]. Sessions that are never closed exhaust it too (§5).

### Misconception: `TestClient(app)` runs the app's startup
**False.** The lifespan handler is not triggered when the `TestClient` is instantiated, only when it is used as a context manager (§3.6); defining a pytest `event_loop` fixture does not make `TestClient` use that loop either, so synchronous tests should create and close resources in lifespan and use `TestClient` as a context manager ✅[^st-testclient]. **Harm:** the lifespan handler, and the startup work in it, does not run in the test. **Instead:** `with TestClient(app) as client:`.

### Misconception: building `Settings()` per request is harmless
**False.** Each call creates a new object and reads the `.env` file again, once per request without caching (§3.3). **Instead:** `@lru_cache` on `get_settings()`, which avoids rereading the dotenv file per request while still allowing an override in tests ✅[^fa-settings].

### Misconception: `include_router` mounts the router like a sub-application
**False.** Routers are not mounted or isolated: their path operations join the app's OpenAPI schema (§2). Only `app.mount` gives an independent app with its own OpenAPI and docs UI (§2).

### The httpx dependency of `TestClient` (resolved conflict)
FastAPI's testing page still says "To use TestClient, first install httpx" ✅[^fa-testing] (Rank 1). Starlette's own page, the owner of the code `fastapi.testclient` re-exports, says plain httpx is deprecated and httpx2 (included in `starlette[full]`) should be installed instead (§3.6), so Starlette governs. The FastAPI instruction still works: per the pull request that added the fallback, httpx-only setups keep working but emit a `StarletteDeprecationWarning`, and a `RuntimeError` pointing at httpx2 is raised when neither package is installed; that warning subclasses `UserWarning`, so it is visible by default ✅[^st-pr3291] (Rank 6). **Harm:** a downstream project reported that, with warnings treated as errors, its tests failed on a Starlette version bump without httpx2; its commit names #3291 (1.2.0) as the source of the warning and #3119 (1.3.1) as making it more visible ✅[^st-pr3291] (Rank 6, one report).

### Overrides do not reach mounted sub-applications (Rank 6)
An answer marked as accepted in a FastAPI discussion says sub-apps attached with `app.mount()` do not inherit the parent's `dependency_overrides`, which must be registered on them again. In the same thread, the asker reported that an override was ignored until the test imported the dependency by its absolute module path instead of a relative one ✅[^fa-disc6245]. Neither is stated in the official docs.

### Two ways to reset overrides, two async test plugins
- FastAPI's testing-dependencies page resets all overrides with `app.dependency_overrides = {}` (§5), while its lifespan-testing page removes one override with `del app.dependency_overrides[github_client]` in `finally` (§4.5).
- FastAPI's docs mark async tests with `@pytest.mark.anyio` (AnyIO's plugin, §4.4), while the asgi-lifespan README uses `@pytest.mark.asyncio` with pytest-asyncio fixtures ✅[^asgi-lifespan]. They are different plugins; use the marker of the one installed.

### Case-insensitive environment variables, and Windows
FastAPI's settings page says variables are read case-insensitively, so `APP_NAME` fills `app_name` ✅[^fa-settings]. pydantic-settings adds what that leaves out: `case_sensitive=True` has no effect for environment variables on Windows, where they are always matched ignoring case, but it is still respected for values from `.env` files ✅[^ps].

### `with` or `async with` for `AsyncSession`
SQLAlchemy's asyncio page opens sessions with `async with` everywhere in its narrative (§3.5), but its `run_sync` API-reference example opens one with a plain `with AsyncSession(async_engine) as async_session:` ✅[^sa-asyncio]. This doc follows `async with`, the form the page explains as closing the session.

## References
- [Bigger Applications - Multiple Files](https://fastapi.tiangolo.com/tutorial/bigger-applications/) — FastAPI, living. Rank 1. Backs: layout, `APIRouter`, `include_router`, router dependencies, live inclusion, prefix rule. [^bigger]
- [Sub Applications - Mounts](https://fastapi.tiangolo.com/advanced/sub-applications/) — FastAPI, living. Rank 1. Backs: `app.mount`, independent OpenAPI, `root_path`. [^subapps]
- [Settings and Environment Variables](https://fastapi.tiangolo.com/advanced/settings/) — FastAPI, living. Rank 1. Backs: `get_settings` with `@lru_cache`, overriding settings in tests, `python-dotenv`. [^fa-settings]
- [Settings Management](https://docs.pydantic.dev/latest/concepts/pydantic_settings/) — Pydantic, living. Rank 1. Backs: `BaseSettings`, env names and case, dotenv loading, field priority. [^ps]
- [SQL (Relational) Databases](https://fastapi.tiangolo.com/tutorial/sql-databases/) — FastAPI, living. Rank 1. Backs: one engine, `check_same_thread`, `SessionDep`, lifespan-scoped table creation. [^fa-sql]
- [Testing](https://fastapi.tiangolo.com/tutorial/testing/) — FastAPI, living. Rank 1. Backs: `TestClient` origin, sync tests, "install httpx". [^fa-testing]
- [Async Tests](https://fastapi.tiangolo.com/advanced/async-tests/) — FastAPI, living. Rank 1. Backs: `AsyncClient` with `ASGITransport`, `pytest.mark.anyio`, `LifespanManager`. [^fa-async-tests]
- [Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/) — FastAPI, living. Rank 1. Backs: `app.dependency_overrides`, resetting overrides. [^fa-overrides]
- [Testing WebSockets](https://fastapi.tiangolo.com/advanced/testing-websockets/) — FastAPI, living. Rank 1. Backs: WebSocket test pattern. [^fa-ws]
- [Testing Lifespan Dependencies](https://fastapi.tiangolo.com/advanced/testing-lifespan/) — FastAPI, living. Rank 1. Backs: lifespan test pattern, override before startup. [^fa-lifespan-tests]
- [Test Applications with FastAPI and SQLModel](https://sqlmodel.tiangolo.com/tutorial/fastapi/tests/) — SQLModel, living. Rank 1. Backs: test fixtures, `StaticPool`, clearing overrides. [^sqlm-tests]
- [Asynchronous I/O (asyncio)](https://docs.sqlalchemy.org/en/21/orm/extensions/asyncio.html) — SQLAlchemy, living (2.1 docs). Rank 1. Backs: `AsyncEngine`, `AsyncSession`, implicit IO, `expire_on_commit`, `dispose()`, greenlet extra. [^sa-asyncio]
- [Session Basics](https://docs.sqlalchemy.org/en/21/orm/session_basics.html) — SQLAlchemy, living (2.1 docs). Rank 1. Backs: `begin()` framing, one `AsyncSession` per task. [^sa-session]
- [Error Messages](https://docs.sqlalchemy.org/en/21/errors.html) — SQLAlchemy, living (2.1 docs). Rank 1. Backs: `MissingGreenlet`, `IllegalStateChangeError`, detached instances, pool exhaustion, rollback expiry. [^sa-errors]
- [Test Client](https://starlette.dev/testclient/) — Starlette, living. Rank 1. Backs: httpx2, lifespan only as a context manager, own event loop, WebSocket rules. [^st-testclient]
- [Release Notes](https://starlette.dev/release-notes/) — Starlette, 2026. Rank 1. Backs: httpx2 timeline 1.2.0 and 1.3.0. [^st-notes]
- [Migrating from HTTPX](https://pydantic.dev/docs/httpx2/get-started/migration/) — Pydantic, living. Rank 1. Backs: httpx2 is a fork of httpx 0.28.1 with the same API. [^httpx2]
- [asgi-lifespan](https://github.com/florimondmanca/asgi-lifespan) — Florimond Manca, living. Rank 1. Backs: `LifespanManager`, `manager.app`, timeouts, pytest-asyncio example. [^asgi-lifespan]
- [Support httpx2 in the test client (#3291)](https://github.com/Kludex/starlette/pull/3291) — Kludex/starlette, 2026. Rank 6. Backs: fallback warning class, `RuntimeError`, one downstream report. [^st-pr3291]
- [Dependency override not working (#6245)](https://github.com/fastapi/fastapi/discussions/6245) — fastapi/fastapi discussion, 2022–2024. Rank 6. Backs: overrides and mounted sub-apps, import-path report. [^fa-disc6245]

## Related
- `knowledge/fastapi/index.md` — the FastAPI topic; the dependencies, async-and-lifecycle, security and deployment-and-upgrades subtopics cover `Depends` and `yield` scopes, lifespan and WebSockets themselves, and `root_path` behind proxies.
- `knowledge/operations/config-at-startup.md` — reading configuration once at startup, Pydantic Settings and `frozen=True`.
- `knowledge/postgresql/transactions-and-isolation-deep-dive.md` — isolation levels behind a session's transaction.
- `knowledge/postgresql/transactions-and-locks.md` — locks and transaction rules.
- `knowledge/postgresql/pagination.md` — paging queries.
- `knowledge/python/tooling/testing-debugging-and-profiling.md` — pytest and Python test tooling.
- `knowledge/python/concurrency/` — `asyncio` and threads.
- `knowledge/testing/index.md` — tests around untested code.
- `knowledge/software-design/architecture-styles/modular-monolith.md` — layouts beyond the official tutorial.
- `knowledge/software-design/architecture-styles/vertical-slice-architecture.md` — organizing code by feature.
- `knowledge/error-handling/index.md` — cross-language error design.

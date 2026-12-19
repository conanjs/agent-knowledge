---
schema: knowledge-doc/v1
type: how-to
topic: fastapi/applications
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "httpx2 / HTTPX 0.29.0", "SQLModel 0.0.50 (tutorial)", "asgi-lifespan (README read 2026-12-16)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, testing, testclient, httpx2, asyncclient, asgitransport, dependency-overrides, lifespan, websockets, pytest]
derived-from: [fastapi/applications/applications-deep-dive.md]
ranked-sources: true
---

# Testing a FastAPI app: TestClient, async clients and dependency overrides

## Summary
**TL;DR:** Synchronous tests call the app through `TestClient`, which runs the lifespan only when used as `with TestClient(app) as client:` ✅[^st-testclient]; async tests use `AsyncClient` with `ASGITransport` and need `LifespanManager` for startup and shutdown ✅[^fa-async-tests]. Any dependency is swapped through the plain dict `app.dependency_overrides` ✅[^fa-overrides]. Since Starlette 1.2.0 the test client is built on httpx2, and using plain httpx is deprecated ✅[^st-notes][^st-testclient].
**Use this when:** you write the first tests for a FastAPI app, replace a database or settings dependency in tests, test WebSockets or lifespan resources, or see a `StarletteDeprecationWarning`, a missing `request.state` value, or an override that is ignored.
**Not this doc:** how overrides are resolved inside the dependency graph → `fastapi/dependencies/dependency-injection.md`; lifespan dependencies themselves → `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md`; general pytest tooling → `python/tooling/testing-debugging-and-profiling.md`.

## Goal & prerequisites
**End state:** pytest tests that call the app in process, with real lifespan startup where the app needs it, chosen dependencies replaced, and the overrides removed after each test.

**Prerequisites:**
- **pytest**, which runs plain `def` tests that use `TestClient` without extra setup ✅[^fa-testing].
- **httpx2.** Starlette's `TestClient` is built on httpx2; plain httpx is still supported but deprecated, so install httpx2 (included in `starlette[full]`) instead ✅[^st-testclient]. FastAPI's testing page still says to install httpx first ✅[^fa-testing]; that works, with a warning (Troubleshooting). httpx2 is a fork of httpx 0.28.1 with the same public API ✅[^httpx2].
- **For async tests:** AnyIO's pytest plugin, which provides `@pytest.mark.anyio` ✅[^fa-async-tests], and asgi-lifespan when the app needs startup and shutdown ✅[^fa-async-tests][^asgi-lifespan].

## Steps
1. **Write a synchronous test.** `fastapi.testclient` is Starlette's `TestClient`, re-exported ✅[^fa-testing]. Test functions are plain `def` and client calls are plain calls, not awaits ✅[^fa-testing].
2. **Run the lifespan when the app needs it.** Use the client as a context manager: the lifespan handler runs only then, not when the client is created ✅[^st-testclient].
   ```python
   def test_pool_ready():
       with TestClient(app) as client:          # startup runs here
           assert client.get("/health").status_code == 200
       # shutdown has run here
   ```
3. **Override a dependency.** Assign `app.dependency_overrides[original] = replacement`; FastAPI then calls the replacement wherever the original is used: a path operation function, a decorator, an `include_router()` call ✅[^fa-overrides]. For one test only, set it at the start of the test and reset it at the end; `app.dependency_overrides = {}` removes all overrides ✅[^fa-overrides].
4. **Use fixtures for a test database.** The SQLModel tutorial builds an in-memory engine (`"sqlite://"`, `poolclass=StaticPool`, because the in-memory database is used from several threads), yields a `Session` from a `session` fixture, and in a `client` fixture points the `get_session` override at it, yields a `TestClient`, then calls `app.dependency_overrides.clear()` ✅[^sqlm-tests]:
   ```python
   @pytest.fixture(name="client")
   def client_fixture(session: Session):
       app.dependency_overrides[get_session] = lambda: session
       yield TestClient(app)
       app.dependency_overrides.clear()     # no leak into the next test
   ```
5. **Override a lifespan dependency before startup.** FastAPI looks up lifespan dependencies at startup, so set the override before entering `with TestClient(app)`; the docs' test then removes it with `del app.dependency_overrides[github_client]` in a `finally` block ✅[^fa-lifespan-tests].
6. **Test a WebSocket** with the same client: `with client.websocket_connect("/ws") as websocket:` then `websocket.receive_json()` ✅[^fa-ws]. `websocket_connect()` must be used as a context manager, and it takes no `params`, so query arguments go in the URL ✅[^st-testclient].
7. **Write an async test** when the test itself must await things. Inside an async test function `TestClient` no longer works, so mark the test `@pytest.mark.anyio` and use `AsyncClient(transport=ASGITransport(app=app), base_url="http://test")` in `async with` ✅[^fa-async-tests]. If the app needs startup and shutdown, wrap it: `async with LifespanManager(app) as manager:` and pass `ASGITransport(app=manager.app)` ✅[^fa-async-tests]; `manager.app` is the app that knows the lifespan state ✅[^asgi-lifespan].

## Verify
- **The suite passes.** `uv run pytest` runs the tests as usual ✅[^fa-async-tests]; each test reports passed.
- **No deprecated client.** `python -W error -c "import fastapi.testclient"` should exit 0 once httpx2 is installed: with httpx2 present, Starlette's test client uses it silently ✅[^httpx2]. With only httpx installed it failed in the lab with exit 1 and ``StarletteDeprecationWarning: Using `httpx` with `starlette.testclient` is deprecated; install `httpx2` instead.`` ✅[^lab]
- **Lifespan state arrives.** In the lab, a request inside `with TestClient(app)` saw the state yielded by the lifespan in `request.state`, and the shutdown event ran on exit ✅[^lab].
- **Overrides are gone after each test.** Assert `app.dependency_overrides == {}` at the end of a fixture or test; the dict is a plain `dict` ✅[^fa-overrides].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `StarletteDeprecationWarning` on `import fastapi.testclient`, or tests fail after a Starlette upgrade when warnings are errors | httpx-only setups keep working but warn; the warning subclasses `UserWarning`, so it shows by default ✅[^st-pr3291]. One downstream project reported its tests failing on the version bump for this reason ✅[^st-pr3291]. Starlette 1.2.0 added httpx2 support to the test client and 1.3.0 added httpx2 to the `full` extra ✅[^st-notes] | Install httpx2 ✅[^st-testclient] |
| `RuntimeError` pointing at httpx2 when creating the client | Neither httpx2 nor httpx is installed ✅[^st-pr3291] | Install httpx2 |
| A value set at startup is missing (`request.state.pool` absent) | `TestClient(app)` without `with`: in the lab the lifespan did not run ✅[^lab] | `with TestClient(app) as client:` ✅[^st-testclient] |
| Same, in an async test | In the lab, `AsyncClient` with `ASGITransport` and no manager ran no lifespan ✅[^lab] | `LifespanManager(app)` and `ASGITransport(app=manager.app)` ✅[^fa-async-tests] |
| A pytest `event_loop` fixture has no effect on `TestClient` | `TestClient` creates its own event loop, and async resources such as a database connection often cannot be shared across loops ✅[^st-testclient] | Create and close resources in the lifespan with `TestClient` as a context manager, or make the test async ✅[^st-testclient] |
| `RuntimeError: Task attached to a different loop` in an async test | An object that needs an event loop was created outside an async function ✅[^fa-async-tests] | Create it inside an async function; a resource shared across requests belongs in an async lifespan dependency ✅[^fa-async-tests] |
| An override of a lifespan dependency is ignored | It was set after startup ✅[^fa-lifespan-tests] | Set it before `with TestClient(app)` ✅[^fa-lifespan-tests] |
| An override is ignored on routes of a mounted sub-app | In the lab, the parent's override did not reach a route of an app attached with `app.mount()` ✅[^lab]; an accepted discussion answer says the overrides must be registered on the sub-app again ✅[^fa-disc6245] | Set the override on the sub-app as well |
| An override is ignored although the key looks right | One asker reported it worked only after importing the dependency by its absolute module path instead of a relative import ✅[^fa-disc6245]. In the lab the relative import was not the cause: with both the project root and the package folder on `sys.path`, one file imported as `deps` and as `app.deps` gave two different functions, and an override keyed on the one the route did not use was ignored, while the other applied (`p24`) ✅[^lab] | Import the dependency through the same module name the app uses, and put only the project root on `sys.path`; key on that object |
| An override leaks into later tests | Overrides live on the app object until removed ✅[^fa-overrides] | Reset in a fixture's teardown: `.clear()` ✅[^sqlm-tests], `= {}` ✅[^fa-overrides] or `del` of one key ✅[^fa-lifespan-tests] |
| `@pytest.mark.asyncio` versus `@pytest.mark.anyio` | FastAPI's docs use AnyIO's marker ✅[^fa-async-tests]; the asgi-lifespan README uses pytest-asyncio's ✅[^asgi-lifespan] | Use the marker of the plugin you installed |
| Examples import `AsyncClient` from `httpx` on one page and from `httpx2` on another | The async-tests page imports from `httpx` ✅[^fa-async-tests], the lifespan-testing page from `httpx2` ✅[^fa-lifespan-tests] | Either works for these names: httpx2 keeps httpx's public API ✅[^httpx2] |

## Takeaways
- Use `with TestClient(app) as client:` in every test that touches lifespan resources. [rule-candidate]
- Install httpx2 rather than httpx for Starlette's test client. [rule-candidate]
- Remove every `dependency_overrides` entry in fixture teardown, and set lifespan overrides before the client starts. [rule-candidate]
- In async tests, wrap the app in `LifespanManager` and pass `manager.app` to `ASGITransport`.
- Register overrides on each mounted sub-application separately.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Testing](https://fastapi.tiangolo.com/tutorial/testing/) — FastAPI, living. Rank 1. Backs: `TestClient` from Starlette, plain `def` tests, "install httpx". [^fa-testing]
- [Async Tests](https://fastapi.tiangolo.com/advanced/async-tests/) — FastAPI, living. Rank 1. Backs: `@pytest.mark.anyio`, `AsyncClient` with `ASGITransport`, `LifespanManager`, `uv run pytest`, the different-loop error. [^fa-async-tests]
- [Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/) — FastAPI, living. Rank 1. Backs: `app.dependency_overrides`, where overrides apply, per-test reset. [^fa-overrides]
- [Testing WebSockets](https://fastapi.tiangolo.com/advanced/testing-websockets/) — FastAPI, living. Rank 1. Backs: the WebSocket test pattern. [^fa-ws]
- [Testing Lifespan Dependencies](https://fastapi.tiangolo.com/advanced/testing-lifespan/) — FastAPI, living. Rank 1. Backs: override before startup, `del` in `finally`, the `httpx2` import. [^fa-lifespan-tests]
- [Test Applications with FastAPI and SQLModel](https://sqlmodel.tiangolo.com/tutorial/fastapi/tests/) — SQLModel, living. Rank 1. Backs: session and client fixtures, `StaticPool`, `.clear()`. [^sqlm-tests]
- [Test Client](https://starlette.dev/testclient/) — Starlette, living. Rank 1. Backs: httpx2 and the deprecated httpx, lifespan only as a context manager, own event loop, `websocket_connect` rules. [^st-testclient]
- [Release Notes](https://starlette.dev/release-notes/) — Starlette, 2026. Rank 1. Backs: httpx2 support in 1.2.0, httpx2 in the `full` extra in 1.3.0. [^st-notes]
- [Migrating from HTTPX](https://pydantic.dev/docs/httpx2/get-started/migration/) — Pydantic, living. Rank 1. Backs: httpx2 is a fork of httpx 0.28.1 with the same API; with httpx2 installed Starlette uses it silently. [^httpx2]
- [asgi-lifespan](https://github.com/florimondmanca/asgi-lifespan) — Florimond Manca, living. Rank 1. Backs: `manager.app`, the pytest-asyncio example. [^asgi-lifespan]
- [Support httpx2 in the test client (#3291)](https://github.com/Kludex/starlette/pull/3291) — Kludex/starlette, 2026. Rank 6. Backs: the fallback warning and its `UserWarning` base, the `RuntimeError`, one downstream report. [^st-pr3291]
- [Dependency override not working (#6245)](https://github.com/fastapi/fastapi/discussions/6245) — fastapi/fastapi discussion, 2022–2024. Rank 6. Backs: overrides and mounted sub-apps, the import-path report. [^fa-disc6245]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, HTTPX 0.29.0, in Docker on Windows 11); probes `p09`, `p17`. [^lab]
- `fastapi/applications/applications-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/applications/applications-deep-dive.md` — the full investigation.
- `fastapi/applications/settings.md` — overriding `get_settings` in tests.
- `fastapi/applications/database-sessions.md` — the `get_session` dependency the fixtures replace.
- `fastapi/dependencies/dependency-injection.md` — how an override replaces a dependency and its sub-dependencies.
- `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md` — lifespan dependencies and handlers.
- `python/tooling/testing-debugging-and-profiling.md` — pytest and Python test tooling.
- `testing/index.md` — testing beyond FastAPI.

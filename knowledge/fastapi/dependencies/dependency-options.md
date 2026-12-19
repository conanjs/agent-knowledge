---
schema: knowledge-doc/v1
type: reference
topic: fastapi/dependencies
status: verified
applies-to: ["FastAPI 0.168.1 (release notes 0.28.0 to 0.168.0)", "Starlette 1.10.0", "Pydantic 2.14.4", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, depends, security, use-cache, dependency-scope, max-concurrency, dependency-overrides, dependency-scope-error, versions]
derived-from: [fastapi/dependencies/dependencies-deep-dive.md]
ranked-sources: true
---

# FastAPI `Depends`, `Security` and override options

## Summary
**TL;DR:** `Depends(dependency=None, *, use_cache=True, scope=None, max_concurrency=None)` and `Security(dependency=None, *, scopes=None, use_cache=True)` are the two declaration functions; `Security` differs only in declaring OAuth2 (Open Authorization 2.0) scopes ✅[^ref]. Invalid combinations fail early: `ValueError` when the `Depends` object is created, `DependencyScopeError` when the graph is built or when a lifespan value is missing ✅[^params][^utils]. Scopes arrived in 0.121.0, `max_concurrency` in 0.163.0 and lifespan dependencies in 0.166.0 ✅[^relnotes].
**Use this when:** you need a parameter's default or allowed values, the exact error a declaration raises, the rules of `app.dependency_overrides`, or the FastAPI version that introduced or changed a dependency feature.
**Not this doc:** why the graph and cache behave as they do → `fastapi/dependencies/dependency-injection.md`; when exit code runs and what each scope means in practice → `fastapi/dependencies/yield-dependencies-and-scopes.md`.

## Scope
The parameters of `Depends()` and `Security()`, the `scope` values, `SecurityScopes`, `app.dependency_overrides`, the errors the dependency system raises, and the release-note history of the mechanism, for FastAPI 0.168.1. The lab ran the same version.

## Catalog
### `Depends()`

| Parameter | Default | Allowed values | Effect |
|---|---|---|---|
| `dependency` | `None` ✅[^ref] | A callable, passed without calling it ✅[^ref] | When `None`, the parameter's type annotation becomes the dependency (`Annotated[Cls, Depends()]`) ✅[^utils] |
| `use_cache` | `True` ✅[^ref] | `bool` | `True`: a value from the first call in a request is reused for the rest of that request; `False`: called again where declared more than once ✅[^ref] |
| `scope` | `None` ✅[^ref] | `"function"`, `"request"`, `"lifespan"`, `None` ✅[^ref] | When the code before and after `yield` runs (next table); `None` on a `yield` dependency means `"request"` ✅[^yield] |
| `max_concurrency` | `None`, no limit ✅[^ref] | A positive integer or `None` ✅[^ref] | Maximum calls of this dependency running at the same time; extra calls wait without a worker thread ✅[^ref] |

### `scope` values

| Value | Starts | Exit code runs | May depend on |
|---|---|---|---|
| `"function"` | Before the path operation function ✅[^ref] | After the function ends, before the response is sent ✅[^ref] | `"function"`, `"request"`, `"lifespan"` ✅[^yield] |
| `"request"` | Before the path operation function ✅[^ref] | After the response is sent ✅[^ref] | `"request"`, `"lifespan"` (for a `yield` dependency) ✅[^yield] |
| `"lifespan"` | Once, at startup; all requests share the value ✅[^ref] | At shutdown, in reverse order among lifespan dependencies ✅[^ref][^yield] | `"lifespan"` only ✅[^yield] |

### `max_concurrency` accounting

| Situation | Counts as |
|---|---|
| One `Depends()` object reused, for example through an `Annotated` alias, across routes or applications in one event loop | One shared limit ✅[^ref][^adv] |
| A new `Depends()` object with the same function | Its own limit ✅[^ref] |
| Another event loop or worker process | Its own limit ✅[^ref] |
| A cached value reused in the same request | Not another call ✅[^ref] |
| A `yield` dependency | Holds its slot until its code after `yield` finishes ✅[^ref] |
| A dependency without `yield` | Holds its slot until the function finishes ✅[^adv] |
| Sub-dependencies of the limited dependency | Solved before the limit applies ✅[^adv] |

### `Security()` and `SecurityScopes`

| Name | Default | Effect |
|---|---|---|
| `Security(dependency)` | `None` ✅[^ref] | As in `Depends` ✅[^ref] |
| `Security(scopes)` | `None` ✅[^ref] | OAuth2 scopes required by the path operation that uses this dependency, integrated with OpenAPI and the automatic docs ✅[^ref] |
| `Security(use_cache)` | `True` ✅[^ref] | As in `Depends` ✅[^ref] |
| `SecurityScopes.scopes` | — | All scopes required by the dependency and by every dependency that uses it as a sub-dependency ✅[^scopes] |
| `SecurityScopes.scope_str` | — | The same scopes as one space-separated string ✅[^scopes] |

### `app.dependency_overrides`

| Rule | Detail |
|---|---|
| Type | A plain `dict`: key = the original dependency callable, value = the callable to call instead; meant for testing ✅[^testing][^app] |
| Lookup | By the original callable as declared in `Depends(...)` ✅[^utils] |
| Where it applies | A path operation function, a path operation decorator, an `include_router()` call ✅[^testing] |
| What runs | The override only; neither the original nor its sub-dependencies ✅[^testing] |
| What the override keeps | The original's parameter name, scope and concurrency; its own signature is read for parameters ✅[^utils] |
| Reset | `app.dependency_overrides = {}`; for one test, set at the start and reset at the end of the test function ✅[^testing] |

### Errors

| Error | Message (start) | Raised when |
|---|---|---|
| `ValueError` | `Depends(scope="lifespan") requires use_cache=True` ✅[^params] | `Depends(scope="lifespan", use_cache=False)` is created ✅[^params] |
| `ValueError` | `max_concurrency must be a positive integer or None` ✅[^params] | `max_concurrency` is not an `int` or is below 1 ✅[^params] |
| `DependencyScopeError` | `Lifespan dependency "…" requires "…" to be a dependency with scope="lifespan".` ✅[^utils] | Building the graph: a lifespan dependency has a parameter that is not a `scope="lifespan"` dependency ✅[^utils] |
| `DependencyScopeError` | `The dependency "…" has a scope of "request", it cannot depend on dependencies with scope "function".` ✅[^utils] | Building the graph: a request-scoped `yield` dependency declares a `scope="function"` sub-dependency ✅[^utils] |
| `DependencyScopeError` | `Lifespan dependency … was not initialized.` ✅[^utils] | Solving a request: the lifespan value does not exist; the message says to use `TestClient` as a context manager in tests ✅[^utils] |
| `FastAPIError` | `Response not awaited. There's a high chance …` ✅[^lab] | In the lab: a `yield` dependency caught the handler's exception without raising again ✅[^lab] |

### Versions

| Version (date) | Change | Action when crossing it |
|---|---|---|
| 0.28.0 (2019-06-05) | Dependency cache per request; turned off per declaration with `use_cache=False` ✅[^relnotes] | — |
| 0.74.0 (2022-02-17) | `yield` dependencies receive `HTTPException` and custom exceptions, raised again after the dependency handles them ✅[^relnotes] | Exit code that breaks on an exception goes in `try`/`finally` ✅[^relnotes] |
| 0.80.0 (2022-08-23) | Cache fixed for one dependency used in `Security()` and `Depends()` with different scopes ✅[^relnotes] | — |
| 0.82.0 (2022-09-04) | Exit code of `yield` dependencies no longer under the capacity limiter, so it always runs ✅[^relnotes] | — |
| 0.95.0 (2023-03-18) | `Annotated` dependencies and parameters ✅[^relnotes] | Upgrade to at least 0.95.1 before using `Annotated` ✅[^tut] |
| 0.106.0 (2023-12-25) | `yield` resources no longer supported in background tasks; `HTTPException` can be raised after `yield` ✅[^relnotes] | Create a new session inside the background task and pass the object's id ✅[^relnotes] |
| 0.110.0 (2024-02-24) | A `yield` dependency that catches an exception must raise again; fixes growing memory on internal server errors ✅[^relnotes] | `raise` again after `except` ✅[^relnotes] |
| 0.118.0 (2025-09-29) | Exit code after `yield` runs after the response is sent again ✅[^relnotes] | — |
| 0.121.0 (2025-11-03) | Dependency scopes ✅[^relnotes] | `scope="function"` for a dependency not needed after the function returns ✅[^yield] |
| 0.121.1 (2025-11-08) | `Depends(func, scope="function")` fixed for parameterless top-level dependencies ✅[^relnotes] | — |
| 0.162.7 (2026-11-13) | Cleanup of async `yield` dependencies fixed on cancellation ✅[^relnotes] | — |
| 0.163.0 (2026-11-14) | `Depends(max_concurrency=...)` ✅[^relnotes] | — |
| 0.166.0 (2026-12-09) | Lifespan dependencies ✅[^relnotes] | — |
| 0.167.0 (2026-12-10) | `Annotated` dependencies in `dependencies=` lists ✅[^relnotes] | — |
| 0.168.0 (2026-12-11) | `@contextmanager` and `@asynccontextmanager` dependencies ✅[^relnotes] | — |

## Lookup notes
- **`Security()` has no `scope` or `max_concurrency`.** The reference signature lists only `dependency`, `scopes` and `use_cache` ✅[^ref], and so did `inspect.signature(Security)` in the lab ✅[^lab]. In the source, the `params.Security` class subclasses the `Depends` dataclass and adds one field, `scopes` ✅[^params].
- **`Security` or `Depends`.** A dependency with no scope requirement can use plain `Depends`, and `Security` with scopes also works in a decorator's `dependencies` list ✅[^scopes].
- **The 0.121.0 note says `scope="request"`** for dependencies that exit before the response ✅[^relnotes]; the Advanced Dependencies page names `scope="function"` for that, matching the reference ✅[^adv][^ref]. Details in `fastapi/dependencies/yield-dependencies-and-scopes.md`.
- **A shared limit needs one object.** In the lab, `max_concurrency=3` on one `Annotated` alias used by two routes peaked at 3 calls under 20 concurrent requests; two separate `Depends(..., max_concurrency=3)` objects peaked at 6 ✅[^lab].
- **The `security_scopes.scopes` order** in the lab differed from the OAuth2 scopes page; see the Edge cases of `fastapi/dependencies/dependency-injection.md`.

## Takeaways
- Define each limited or shared dependency once, as an `Annotated` alias, and reuse that alias everywhere. [rule-candidate]
- Use `Depends` unless you need OAuth2 scopes; reach for `Security` only for scopes.
- Read the Versions table before upgrading across 0.106.0, 0.110.0 or 0.118.0: each changed `yield` behaviour without a code change on your side.

## Verification status
- Verified: 83 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Dependencies - Depends() and Security()](https://fastapi.tiangolo.com/reference/dependencies/) — FastAPI, 2026. Rank 1. Backs: both signatures and defaults, `use_cache`, `scope`, `max_concurrency` accounting, `Security` scopes. [^ref]
- [Dependencies with yield](https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/) — FastAPI, 2026. Rank 1. Backs: the default scope of a `yield` dependency, the nesting rules, reverse cleanup order. [^yield]
- [Dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/) — FastAPI, 2026. Rank 1. Backs: `Annotated` needs at least 0.95.1. [^tut]
- [Advanced Dependencies](https://fastapi.tiangolo.com/advanced/advanced-dependencies/) — FastAPI, 2026. Rank 1. Backs: limits shared across applications, slots of non-`yield` dependencies, sub-dependencies before the limit, `scope="function"` in 0.121.0. [^adv]
- [Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/) — FastAPI, 2026. Rank 1. Backs: the override dict, where it applies, what runs, reset. [^testing]
- [OAuth2 scopes](https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/) — FastAPI, 2026. Rank 1. Backs: `SecurityScopes.scopes` and `scope_str`, `Depends` versus `Security`, `Security` in decorators. [^scopes]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: the Versions table and its dates. [^relnotes]
- [fastapi/params.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/params.py) — FastAPI, 2026. Rank 1. Backs: the two `ValueError` checks, `Security` subclassing `Depends`. [^params]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: `dependency_overrides` keyed by the original callable, for testing. [^app]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: the `Depends()` annotation shortcut, override lookup and rebuild, the three `DependencyScopeError` messages. [^utils]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p06`, `p11`, `p12`, `p14`. [^lab]
- `fastapi/dependencies/dependencies-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/dependencies/dependencies-deep-dive.md` — the full investigation behind these tables.
- `fastapi/dependencies/dependency-injection.md` — the graph, the cache key and overrides as a mechanism.
- `fastapi/dependencies/yield-dependencies-and-scopes.md` — what each scope and the version changes mean at run time.
- `fastapi/deployment-and-upgrades/` — upgrading FastAPI.
- `fastapi/security/` — OAuth2 flows built on `Security`.

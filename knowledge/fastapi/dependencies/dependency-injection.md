---
schema: knowledge-doc/v1
type: concept
topic: fastapi/dependencies
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4", "AnyIO 4.16.0 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, dependency-injection, depends, dependency-cache, use-cache, security-scopes, dependency-overrides, thread-pool]
derived-from: [fastapi/dependencies/dependencies-deep-dive.md]
ranked-sources: true
---

# FastAPI dependency injection: the per-request graph

## Summary
**TL;DR:** A FastAPI dependency (a "dependable") is a callable you hand to `Depends()` without calling it; FastAPI reads its parameters the way it reads a path operation function's, sub-dependencies included, so a tree of dependencies is built and solved for each request ✅[^ref][^classes][^tut]. Within one request a dependency is called once and its value is passed to every dependant, unless a declaration sets `use_cache=False` ✅[^subdeps]; the cache key is the callable, its sorted OAuth (Open Authorization) scopes and its computed scope, so "the same dependency" means more than "the same function" ✅[^models].
**Use this when:** you write or review dependencies; a dependency ran once when you expected twice; you wonder whether a `def` dependency blocks the event loop, in what order app, router, decorator and parameter dependencies run, or why a test override did not apply.
**Not this doc:** when the code after `yield` runs, the `scope` values and `max_concurrency` → `fastapi/dependencies/yield-dependencies-and-scopes.md`; every parameter, default, error and version → `fastapi/dependencies/dependency-options.md`; OAuth2 flows and tokens → `fastapi/security/`.

## Problem
Many path operations need the same things: the same query parameters, a database session, the current user. Dependency injection (DI) lets the path operation function declare what it needs while FastAPI does whatever is needed to provide it ✅[^tut]. The mechanism makes several decisions silently, and each one can surprise: a dependency declared twice in one request runs once, a dependency in a decorator's `dependencies` list gives its value to nobody, a plain `def` dependency runs on a worker thread while an `async def` one runs on the event loop, and a test override keyed on the wrong object is simply not used.

## Mental model
**Analogy:** a restaurant kitchen working from one order ticket. The dish (the path operation) lists its ingredients (its parameters). The kitchen (FastAPI) prepares every ingredient before the dish, and an ingredient that two components need is prepared once per ticket and shared. A new ticket (the next request) starts from nothing. Ingredients ordered "for the table" (decorator, router and app dependencies) are prepared but never put on the plate.

**Artifact:** one tree, solved per request.
```python
async def common_parameters(q: str | None = None, skip: int = 0, limit: int = 100):
    return {"q": q, "skip": skip, "limit": limit}

CommonsDep = Annotated[dict, Depends(common_parameters)]   # one declaration, reused

def verify_token(x_token: Annotated[str, Header()]): ...

@app.get("/items/", dependencies=[Depends(verify_token)])  # runs, value discarded
async def read_items(commons: CommonsDep):                 # value injected
    return commons
```

## How it works
1. **Building the graph (once, from signatures).** `get_dependant` reads the callable's typed signature and analyses each parameter in order ✅[^utils]. A parameter carrying `Depends` becomes a sub-dependant, built by a recursive `get_dependant` call that receives the parameter's name, and is appended to `dependant.dependencies` ✅[^utils]. A `Depends()` with no `dependency` argument takes the parameter's type annotation as the dependency, which is how `Annotated[CommonQueryParams, Depends()]` works ✅[^utils][^classes].
2. **Any callable.** FastAPI checks that a dependency is a "callable" (a function, a class or anything else) and processes its parameters like a path operation function's ✅[^classes]. For a class, FastAPI calls the class and injects the instance ✅[^classes]. For a callable instance, such as `checker = FixedContentQueryChecker("bar")` in `Depends(checker)`, FastAPI reads `__call__` for parameters and sub-dependencies, calls the instance on each request, and never touches `__init__` ✅[^adv].
3. **Decorator, router and app dependencies.** A `dependencies=[...]` list can sit on a path operation decorator, on `APIRouter`, on `include_router()`, or on `FastAPI()`, where the dependencies apply to each path operation, including in sub-routers ✅[^app][^bigger]. These are built by a `get_dependant` call that passes no name, and a solved value goes into the call arguments only when the sub-dependant has a name, so their values never reach the function ✅[^utils][^bigger].
4. **Solving the graph (on every request).** `solve_dependencies` walks `dependant.dependencies` in list order and computes each one's cache key first ✅[^utils]. It solves the sub-dependant's own sub-dependencies recursively before calling it ✅[^utils]. When `use_cache` is true and the key is already in the request's `dependency_cache`, the stored value is reused; otherwise the dependency is called, and its value is stored only if the key is not there yet ✅[^utils].
5. **Thread pool or event loop.** A coroutine function is awaited directly, and anything else that is not a generator runs through `run_in_threadpool` ✅[^utils]. A class is never treated as a coroutine callable; for other callables FastAPI inspects `__call__`, so an instance whose `__call__` is `async def` is awaited ✅[^models]. The docs state the same rules apply to dependencies as to path operation functions ✅[^tut].
6. **The cache key.** It is a tuple of the callable, the sorted OAuth scopes (only when the dependant uses scopes, otherwise empty) and the computed scope ✅[^models]. The computed scope is the explicit `scope` when set, `"request"` for a generator or async-generator callable, otherwise `None` ✅[^models].
7. **Run order.** Router dependencies run first, then the decorator's dependencies, then the normal parameter dependencies; global dependencies on `FastAPI()` are combined with each `APIRouter`'s ✅[^bigger].
8. **`Security` and `SecurityScopes`.** For `Security(scopes=[...])`, the sub-dependant gets its own OAuth scopes and receives the parent's accumulated scopes as `parent_oauth_scopes` ✅[^utils]. A parameter typed `SecurityScopes` receives the merged list, built from the parent's scopes first, then each own scope not already present ✅[^utils][^models]. `SecurityScopes.scopes` holds the scopes required by the dependency and by every dependency that uses it as a sub-dependency, and `scope_str` joins them with spaces ✅[^scopes].
9. **Overrides.** With overrides set, FastAPI looks up the original callable as a key in `dependency_overrides` and, when it finds one, builds a new dependant from the override's own signature, keeping the original's name, scope and concurrency ✅[^utils]. The override is used wherever the original is declared: a path operation function, a decorator, an `include_router()` call ✅[^testing]. Neither the original dependency nor its sub-dependencies run ✅[^testing].

## Worked example
One path operation, two sub-dependencies that each declare `Depends(cached)` and `Depends(uncached, use_cache=False)`, and a third `Depends(cached)` on the handler itself; each dependency increments its own counter and returns it. Two requests in a row ✅[^lab]:

| Request | `sub1` gets (`cached`, `uncached`) | `sub2` gets | Handler's own `cached` | Calls so far (`cached`, `uncached`) |
|---|---|---|---|---|
| 1 | (1, 1) | (1, 2) | 1 | 1, 2 |
| 2 | (2, 3) | (2, 4) | 2 | 2, 4 |

`cached` ran once per request although three parameters declared it; `uncached` ran at each of its two declarations; the second request called `cached` again, so nothing survives between requests ✅[^lab]. In the same lab, a `def` dependency reported the thread name `AnyIO worker thread`, and an `async def` dependency reported the same thread as its `async def` handler, the event-loop thread ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A side-effecting dependency (rate-limit check, counter, token) declared twice | One call; one author's second rate-limit check silently disappeared in production, and tests that reach the dependency once cannot see it ✅[^devto-cache] | The per-request cache ✅[^subdeps]; `use_cache=False` makes it run at every declaration ✅[^subdeps] |
| One dependency through `Depends(dep)` and `Security(dep, scopes=["x"])` in one request | In the lab: called twice, receiving `[]` and `["x"]` ✅[^lab] | Sorted scopes are part of the cache key when the dependant uses scopes ✅[^models]; 0.80.0 fixed the cache for exactly this mix ✅[^relnotes] |
| `use_cache=False` call after a cached one | The fresh value is passed on, but the stored value stays the first one ✅[^utils] | A value is stored only when its key is absent ✅[^utils] |
| Order of `security_scopes.scopes` in the docs' example (`/users/me/items/` with `scopes=["items"]` over `get_current_active_user` with `scopes=["me"]`) | The OAuth2 scopes page says `["me", "items"]` ✅[^scopes]; the lab printed `["items", "me"]` ✅[^lab] | The 0.168.1 merge puts the parent's scopes first ✅[^models], and the path operation is the parent. Treat the list as a set: check membership, not position |
| Run order across all five places | In the lab: app, then `include_router(dependencies=…)`, then `APIRouter(dependencies=…)`, then the decorator, then the parameter, then the handler ✅[^lab] | The docs give only router → decorator → parameter and say global dependencies are combined with the router's ✅[^bigger] |
| Override of a dependency that has sub-dependencies | In the lab, the original's sub-dependency did not run ✅[^lab] | The override's own signature is used to build the new dependant ✅[^utils] |
| Override of a callable instance (`Depends(NameDependency("foo"))`) keyed on the class or on a new instance | In a 2021 discussion the original still ran; the accepted answer made the class a `@dataclass(frozen=True, eq=True)` so an equal instance works as the key ✅[^gh6834] | The lookup key is the original callable ✅[^utils]; keyed on the very instance passed to `Depends`, the override applied in the lab ✅[^lab] |
| `async def` dependency that calls a blocking library | It holds the event-loop thread; in one reported outage p99 latency (the slowest 1% of requests) rose on every endpoint, `/health` included, after `def` became `async def` ✅[^devto-blocking] | Coroutine dependencies are awaited on the loop, `def` ones go to the thread pool ✅[^utils]. More in `concurrency/blocking-in-async-runtimes.md` |
| A `scope="lifespan"` dependency used in a request before startup ran | `DependencyScopeError`; the message says to use `TestClient` as a context manager in tests ✅[^utils] | FastAPI calls a lifespan dependency once, at startup ✅[^ref] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Parameter dependency (`x: Annotated[T, Depends(dep)]`) | The value reaches the function ✅[^tut] | Repeated on each path operation unless an `Annotated` alias is shared |
| Decorator `dependencies=[...]` | Fits a dependency whose return value you do not use ✅[^testing] | No value is passed to the function ✅[^bigger] |
| `APIRouter` or `include_router()` `dependencies` | Requires, for example, authentication for a whole group of path operations ✅[^bigger]; `include_router()` adds it without modifying the shared router ✅[^bigger] | No value is passed to the function ✅[^bigger] |
| `FastAPI(dependencies=...)` | One declaration for the whole application ✅[^app] | Runs for each path operation, sub-routers included ✅[^app] |

## Takeaways
- Give a dependency with side effects or one that must return a fresh value `use_cache=False`; the default shares one value per request. [rule-candidate]
- Write a dependency as `async def` only when everything inside it awaits; otherwise use plain `def` so it runs in the thread pool. [rule-candidate]
- Use decorator, router or app `dependencies` only for checks whose value the function does not need.
- Key `app.dependency_overrides` on the exact object inside `Depends(...)`: the function, or the same instance for a callable instance. [rule-candidate]
- Check `security_scopes.scopes` by membership, never by position.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/) — FastAPI, 2026. Rank 1. Backs: what DI means in FastAPI, the same rules for `def` and `async def` as for path operations, the parameter dependency. [^tut]
- [Dependencies - Depends() and Security()](https://fastapi.tiangolo.com/reference/dependencies/) — FastAPI, 2026. Rank 1. Backs: a dependable is passed uncalled and FastAPI calls it. [^ref]
- [Sub-dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/sub-dependencies/) — FastAPI, 2026. Rank 1. Backs: one call per request, the cache, `use_cache=False`. [^subdeps]
- [Advanced Dependencies](https://fastapi.tiangolo.com/advanced/advanced-dependencies/) — FastAPI, 2026. Rank 1. Backs: callable instances, `__call__` versus `__init__`. [^adv]
- [Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/) — FastAPI, 2026. Rank 1. Backs: where an override applies; the original and its sub-dependencies do not run. [^testing]
- [OAuth2 scopes](https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/) — FastAPI, 2026. Rank 1. Backs: `SecurityScopes.scopes`, `scope_str`, the documented `["me", "items"]`. [^scopes]
- [Bigger Applications - Multiple Files](https://fastapi.tiangolo.com/tutorial/bigger-applications/) — FastAPI, 2026. Rank 1. Backs: router and global dependencies, their order, no value passed, `include_router()` dependencies. [^bigger]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: the 0.80.0 cache fix for `Security()` and `Depends()` with different scopes. [^relnotes]
- [Classes as Dependencies (docs source at 0.168.1)](https://github.com/fastapi/fastapi/blob/0.168.1/docs/en/docs/tutorial/dependencies/classes-as-dependencies.md) — FastAPI, 2026. Rank 1. Backs: any callable as a dependency, classes, the `Depends()` shortcut. [^classes]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: global, router and decorator `dependencies` parameters. [^app]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: graph building and solving, unnamed sub-dependants, cache hits and stores, thread pool, overrides, scope merging, the lifespan error. [^utils]
- [fastapi/dependencies/models.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/models.py) — FastAPI, 2026. Rank 1. Backs: the cache key, the computed scope, the scope merge order, coroutine detection. [^models]
- [Using app.dependency_overrides with parametrized dependencies](https://github.com/fastapi/fastapi/discussions/6834) — GitHub discussion, 2021. Rank 6. Backs: an override of a callable instance that did not apply, and the dataclass fix. [^gh6834]
- [One blocking call freezes every request: FastAPI's def vs async def](https://dev.to/r9v/one-blocking-call-freezes-every-request-fastapis-def-vs-async-def-52lh) — DEV Community, 2026. Rank 6. Backs: the latency harm of a blocking call in `async def`. [^devto-blocking]
- [My FastAPI Dependency Ran Once When I Needed It Twice](https://dev.to/anas_issath/my-fastapi-dependency-ran-once-when-i-needed-it-twice-1dgd) — DEV Community, 2026. Rank 6. Backs: the harm of the per-request cache for a side-effecting dependency. [^devto-cache]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p03`, `p04`, `p12`. [^lab]
- `fastapi/dependencies/dependencies-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/dependencies/dependencies-deep-dive.md` — the full investigation, with the source walk-through.
- `fastapi/dependencies/yield-dependencies-and-scopes.md` — cleanup timing, scopes, the exception path, `max_concurrency`.
- `fastapi/dependencies/dependency-options.md` — parameters, defaults, errors and versions.
- `fastapi/security/` — OAuth2 flows that use `Security` dependencies.
- `software-design/oop/dependency-injection.md` — dependency injection as a design idea.
- `python/typing/type-hints-and-generics.md` — `Annotated` and type aliases.
- `python/concurrency/asyncio-coroutines-and-tasks.md` and `python/concurrency/threads-processes-and-the-gil.md` — the event loop and the thread pool underneath.
- `concurrency/blocking-in-async-runtimes.md` — blocking calls inside an event loop.

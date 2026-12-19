---
schema: deep-dive/v1
topic: fastapi/dependencies
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Python >= 3.11"]
last-verified: 2026-12-16
last-updated: 2026-12-16
synthesized-into:
  - { path: fastapi/dependencies/dependency-injection.md, on: 2026-12-16 }
  - { path: fastapi/dependencies/yield-dependencies-and-scopes.md, on: 2026-12-16 }
  - { path: fastapi/dependencies/dependency-options.md, on: 2026-12-16 }
tags: [fastapi, dependency-injection, depends, yield-dependencies, dependency-scope, security-scopes, dependency-overrides]
ranked-sources: true
---

# FastAPI dependency injection: the per-request graph, `yield` scopes, `Security` and overrides

## Summary
**TL;DR:** In FastAPI, a dependency ("dependable") is a callable that FastAPI calls for you, with parameters read the same way as a path operation function's; FastAPI builds a tree of them, solves sub-dependencies first, and by default calls a dependency only once per request, passing the cached value to every dependant ✅[^tut][^subdeps]. A dependency with `yield` ends after the response is sent (`scope="request"`), before it (`scope="function"`), or at shutdown (`scope="lifespan"`) ✅[^ref].
**Use this when:** writing or reviewing FastAPI dependencies; choosing between parameter, decorator, router and app-level dependencies; deciding where a database session's cleanup should run; debugging a dependency that ran once instead of twice, a swallowed exception, a closed session in a streaming response, or an override that does not apply.
**Depth:** how the dependency graph is built and solved in the 0.168.1 source (cache key, thread pool versus event loop, overrides, `SecurityScopes`), the three `scope` values and their nesting rules, `max_concurrency`, the exception path through `yield` dependencies, the exit-timing history from 0.106.0 to 0.121.0, and six misconceptions that cause real failures. Not covered: OAuth2 flows and JWT handling (the security subtopic), `TestClient` and test layout (the applications subtopic), background tasks and lifespan events themselves (the async-and-lifecycle subtopic).

## 1. Mental model

### The problem
Many path operations need the same thing: the same query parameters, a database session, the current user. FastAPI's docs define "Dependency Injection" as a way for your code to declare the things it requires ("dependencies") while FastAPI does whatever is needed to provide them ("inject" them); you just pass the function to `Depends`, with no class to create or registration step ✅[^tut].

Dependency injection (DI: giving code its collaborators from outside instead of letting it build them) as a design idea is covered in `software-design/oop/dependency-injection.md`; this doc covers only FastAPI's mechanism, in version 0.168.1.

### The thesis
FastAPI checks that a dependency is a "callable" (a function, a class or anything else) and processes its parameters the same way as a path operation function's, sub-dependencies included; so a hierarchical tree of dependencies is built and solved on each request ✅[^classes][^tut].

### Analogy
Think of a kitchen ticket. The dish (the path operation) lists its ingredients (its parameters). The kitchen (FastAPI) prepares each ingredient before the dish, prepares an ingredient used by two components only once per ticket, and does the washing-up for an ingredient after the plate has left the pass. The washing-up is the code after `yield`; "once per ticket" is the per-request cache; "after the plate has left" is the default `"request"` scope.

## 2. Concept architecture

| Part | What it is |
|---|---|
| Dependency, or "dependable" | A function that can take all the same parameters that a path operation function can take ✅[^tut] |
| Dependant | The function that declares a dependency, with `Depends` on one of its parameters, the same way `Body` or `Query` are used ✅[^tut] |
| Sub-dependency | A dependency declared by another dependency; FastAPI solves it first and passes its result to the dependant that declared it ✅[^subdeps] |
| `Annotated` type alias | `CommonsDep = Annotated[dict, Depends(common_parameters)]`, stored once and used in many path operations; the docs note it is standard Python, called a "type alias" ✅[^tut] |
| Dependency with `yield` | A dependency that does extra steps after finishing: `yield` replaces `return` and the extra steps go after it ✅[^yield] |
| Decorator, router and app dependencies | A `dependencies` list on a path operation decorator, on `include_router()`, or on `FastAPI()` as global dependencies that apply to each path operation, including in sub-routers ✅[^app] |
| `Depends(...)`, `Security(...)`, `SecurityScopes`, `app.dependency_overrides` | The declaration objects and the test hook; their parameters are in §5 |

How the parts relate: a path operation is the root dependant; its parameters declared with `Depends` or `Security`, plus the decorator, router and app `dependencies` lists, are its children; each child can have children of its own. `use_cache`, `scope` and `max_concurrency` belong to one declaration (one `Depends(...)` object), not to the function it wraps.

## 3. How it works

### 3.1 Building the graph (from signatures)
1. `get_dependant` reads the callable's typed signature and analyses each parameter in order ✅[^utils].
2. A parameter that carries `Depends` becomes a sub-dependant, built by a recursive `get_dependant` call that is given the parameter's name, its `use_cache` and its `scope`, and is appended to `dependant.dependencies` ✅[^utils]. When a `Depends()` has no `dependency` argument, the parameter's type annotation becomes the dependency ✅[^utils], which is the class shortcut `Annotated[CommonQueryParams, Depends()]`.
3. Dependencies from a `dependencies=[...]` list are built by a `get_dependant` call that passes no `name`, and when the graph is solved, a value goes into the dependant's call arguments only when the sub-dependant has a name ✅[^utils].
4. For `Security(scopes=...)`, the sub-dependant receives its own OAuth scopes, and the parent's accumulated scopes are passed down as `parent_oauth_scopes` ✅[^utils].
5. Scope mismatches fail here with `DependencyScopeError`: a lifespan dependency whose parameter is not a `scope="lifespan"` dependency, or a `"request"`-scoped dependency with `yield` that depends on a `"function"` one ✅[^utils].

### 3.2 Solving the graph (on every request)
1. `solve_dependencies` walks `dependant.dependencies` in list order and computes each sub-dependant's cache key first ✅[^utils].
2. With overrides set, FastAPI looks up the original callable as the key in `dependency_overrides` and, when an override is present, builds a new dependant from the override callable's own signature, keeping the original's name, scope and concurrency ✅[^utils].
3. The sub-dependant's own sub-dependencies are solved recursively before it is called ✅[^utils].
4. When `use_cache` is true and the cache key is already in the per-request `dependency_cache`, the stored value is reused instead of calling again ✅[^utils].
5. Otherwise a generator or async generator (a `yield` dependency) is entered on the request's exit stack, or on the function's exit stack when its scope is `"function"`; a coroutine function is awaited directly; anything else runs through `run_in_threadpool`; with `max_concurrency` set, the call runs inside the dependency's semaphore ✅[^utils].
6. A value goes into the cache only when its key is not there yet ✅[^utils].

A class is never classified as a coroutine callable; for other callables FastAPI inspects `__call__`, so an instance whose `__call__` is `async def` is awaited ✅[^models].

### 3.3 The cache key
The per-request cache key is a tuple of the callable, the sorted OAuth scopes (only when the dependant uses scopes, otherwise empty) and the computed scope ✅[^models]. The computed scope is the explicit `scope` when one is set; otherwise `"request"` for a generator or async-generator callable; otherwise `None` ✅[^models]. So "the same dependency" means the same callable with the same scopes and scope, not only the same function.

### 3.4 Order of execution
Router dependencies run first, then the dependencies in the decorator, then the normal parameter dependencies; global dependencies declared on `FastAPI()` are combined with the dependencies of each `APIRouter` ✅[^bigger]. `APIRouter`s are not "mounted": FastAPI combines the router prefixes, dependencies and other metadata when handling requests ✅[^bigger].

### 3.5 When the code after `yield` runs
The reference defines the three scopes ✅[^ref]:

| `scope` | Starts | Ends (exit code runs) |
|---|---|---|
| `"function"` | before the path operation function | after the path operation function ends, before the response is sent back to the client |
| `"request"` | before the path operation function | after the response is sent back to the client |
| `"lifespan"` | FastAPI calls it once at startup | if it uses `yield`, its cleanup runs at shutdown |

A `yield` dependency with no scope given has the scope `"request"` ✅[^yield]. In a tree of `yield` dependencies FastAPI runs each exit code in the correct order: `dependency_c`'s exit code needs `dependency_b`'s value to still be available, and `dependency_b`'s needs `dependency_a`'s ✅[^yield]. The docs' execution diagram (fetched 2026-12-16) draws the response returned to the client, then the background tasks, then the dependency returning its connection to the pool ✅[^yield].

### 3.6 The exception path
If a path operation function raises an exception, `HTTPException` included, FastAPI passes it back to the `yield` dependencies it entered for that request, which can catch it with `except` and raise a different one, such as `HTTPException` ✅[^yield]. If the dependency catches the exception and neither re-raises it nor raises a new one, FastAPI cannot notice there was an exception, the same as in regular Python ✅[^yield].

### 3.7 `Security` and `SecurityScopes`
A parameter of type `SecurityScopes` receives a `SecurityScopes` built from the dependant's merged OAuth scopes, and the merge takes the parent's scopes first, then each of the dependant's own scopes not already present ✅[^utils][^models]. `SecurityScopes.scopes` lists the scopes required by the dependency itself and by all the dependencies that use it as a sub-dependency, and `scope_str` holds them as one space-separated string ✅[^scopes].

## 4. Worked examples

### 4.1 One dependency, two endpoints, one alias
```python
async def common_parameters(q: str | None = None, skip: int = 0, limit: int = 100):
    return {"q": q, "skip": skip, "limit": limit}

CommonsDep = Annotated[dict, Depends(common_parameters)]

@app.get("/items/")
async def read_items(commons: CommonsDep):
    return commons
```
The tutorial uses `CommonsDep` in both `/items/` and `/users/`, and the type information is kept, so editors and tools such as mypy keep working ✅[^tut].

### 4.2 Overriding it in a test: inputs and outputs
The testing page registers `override_dependency(q: str | None = None)`, which returns `{"q": q, "skip": 5, "limit": 10}`, as `app.dependency_overrides[common_parameters]`, and asserts these responses ✅[^testing]:

| Request | Asserted response |
|---|---|
| `GET /items/` | status 200, `"params": {"q": None, "skip": 5, "limit": 10}` |
| `GET /items/?q=foo` | status 200, `"params": {"q": "foo", "skip": 5, "limit": 10}` |
| `GET /items/?q=foo&skip=100&limit=200` | status 200, `"params": {"q": "foo", "skip": 5, "limit": 10}` |

The override returns fixed `skip` and `limit` values, so the URL's `skip=100&limit=200` never reaches the response, while `q` does.

### 4.3 A parameterized dependency (callable instance)
`FixedContentQueryChecker("bar")` stores `fixed_content` in `__init__`; its `__call__(self, q: str = "")` returns whether `fixed_content` is in `q`; the instance `checker` goes into `Depends(checker)` and the endpoint returns `{"fixed_content_in_query": ...}` ✅[^adv]. FastAPI calls the instance as `checker(q="somequery")`, reads `__call__` for parameters and sub-dependencies, and never touches `__init__` ✅[^adv].

### 4.4 Scopes along a `Security` chain
`get_current_active_user` depends on `Security(get_current_user, scopes=["me"])`, `/users/me/items/` depends on `Security(get_current_active_user, scopes=["items"])`, and `get_current_user` raises 401 "Not enough permissions" when a scope in `security_scopes.scopes` is missing from the token ✅[^scopes]. The page gives these values ✅[^scopes]:

| Path operation | `security_scopes.scopes` |
|---|---|
| `read_own_items` | `["me", "items"]` |
| `read_users_me` | `["me"]` |
| `read_system_status` | `[]` |

### 4.5 Closing a dependency before the response
With `Depends(get_username, scope="function")`, the `finally` block of the `yield` dependency `get_username` (it prints "Cleanup up before response is sent") runs after the path operation function returns and before the response is sent ✅[^yield].

### 4.6 A self-deadlock with `max_concurrency`
A shared `Depends(get_session, max_concurrency=1, use_cache=False)` used twice in the same request gets stuck: the first call creates a session, the second waits for it to close, but the first session cannot close until the request finishes ✅[^adv].

## 5. Reference & invariants

### 5.1 `Depends` and `Security`
The reference signature is `Depends(dependency=None, *, use_cache=True, scope=None, max_concurrency=None)` ✅[^ref]:

| Parameter | Default | Meaning |
|---|---|---|
| `dependency` | `None` | The dependable callable; do not call it yourself, FastAPI calls it |
| `use_cache` | `True` | After the first call in a request, the value is reused for the rest of that request; `False` makes FastAPI call it again where it is declared more than once |
| `scope` | `None` | `'function'`, `'request'`, `'lifespan'` or `None`; meanings in §3.5 |
| `max_concurrency` | `None` (no limit) | The maximum number of calls to this dependency that can run at the same time |

`Security(dependency=None, *, scopes=None, use_cache=True)` differs from a regular dependency only in that it can declare OAuth2 scopes, integrated with OpenAPI and the automatic UI docs ✅[^ref]. Where no scopes are needed, plain `Depends` is enough, and `Security` with scopes can also go in a decorator's `dependencies` list ✅[^scopes].

### 5.2 Rules a user must follow
- `Depends(scope="lifespan")` requires `use_cache=True`, and `max_concurrency` must be a positive integer or `None`; otherwise `Depends` raises `ValueError` ✅[^params].
- A `"lifespan"` dependency can only use other `"lifespan"` dependencies (cleaned up in reverse order at shutdown); a `"request"` dependency with `yield` can use `"request"` or `"lifespan"` ones; a `"function"` dependency can use all three ✅[^yield].
- A lifespan dependency used in a request but not initialized at startup raises `DependencyScopeError`, whose message says to use `TestClient` as a context manager in tests ✅[^utils].
- Use `yield` one single time per dependency; if you catch an exception in a `yield` dependency, you should re-raise the original exception unless you are raising another `HTTPException` or similar ✅[^yield].
- `Annotated` was added in FastAPI 0.95.0, and the docs say to upgrade to at least 0.95.1 before using it ✅[^tut].

### 5.3 `max_concurrency` accounting
- With `max_concurrency=5`, a sixth call waits until one of the first five finishes, without using a worker thread; a `yield` dependency counts toward the limit until its code after `yield` finishes ✅[^ref].
- The limit belongs to the `Depends()` object: reuse one object (for example in an `Annotated` alias) to share it; each new `Depends()` object, each event loop and each worker process has its own limit; reusing a cached value in the same request is not another call ✅[^ref].
- FastAPI runs a dependency's sub-dependencies before applying its limit, so put `max_concurrency` on the dependency that creates the session, not on a `scope="lifespan"` pool ✅[^adv].

### 5.4 `dependency_overrides`
- A plain dict: the key is the original dependency, the value is the override, and FastAPI calls the override instead, wherever the original is used (a path operation function, a decorator, an `include_router()` call) ✅[^testing].
- Reset with `app.dependency_overrides = {}`; to override only in some tests, set it at the start of the test function and reset it at the end ✅[^testing].

### 5.5 Version history of the mechanism
From the release notes ✅[^relnotes]:

| Version | Change |
|---|---|
| 0.28.0 | Per-request dependency cache; `use_cache=False` turns it off per declaration |
| 0.106.0 | Resources from `yield` dependencies no longer usable in background tasks; `HTTPException` can be raised after `yield` |
| 0.110.0 | A `yield` dependency that catches an exception must raise again |
| 0.118.0 | The exit code after `yield` runs after the response is sent again |
| 0.121.0 | Dependency scopes |
| 0.163.0 | `Depends(max_concurrency=...)` |
| 0.166.0 | Lifespan dependencies |
| 0.167.0 | `Annotated` dependencies in `dependencies=` lists |
| 0.168.0 | `@contextmanager` and `@asynccontextmanager` dependencies |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "a dependency declared twice runs twice"
**False belief:** two parameters with the same `Depends(dep)` get two independent calls. **What holds:** a dependency declared several times for one path operation, including a common sub-dependency, is called only once per request, and `use_cache=False` makes it run at every declaration ✅[^subdeps]. **Harm:** one author's two rate-limit checks became one, users who should have been blocked by the IP limit got through in production, and the bug stays invisible to tests that reach the dependency only once ✅[^devto-cache]. **Do instead:** use `use_cache=False` for a dependency with side effects or one that must give a fresh value (a counter, a token, a re-read of mutable state) ✅[^devto-cache]. The cache lasts one request; only `scope="lifespan"` shares a value across requests (§5.1).

### 6.2 Misconception: "a `yield` session can be handed to a background task"
**False belief:** the object a `yield` dependency gives a request can be used in a background task. **What holds:** 0.106.0 stopped supporting it; before 0.106.0 the exit code ran after the response, by design so background tasks could reuse the yielded objects, and 0.106.0 changed this so a resource such as a database connection is not held while the response travels through the network ✅[^relnotes]. 0.118.0 moved the exit code after the response again (§5.5), and the docs' diagram draws background tasks before the connection is returned (§3.5), yet the docs still describe a background task as normally an independent set of logic that should be handled separately, with its own resources ✅[^adv]. **Do instead:** create a new database session inside the background task and pass the object's ID, not the database object ✅[^relnotes].

**Harm between 0.106.0 and 0.117:** a `StreamingResponse` could not use a session from a `yield` dependency because the exit code had already closed it ✅[^relnotes]. Users reported more than the notes named: a psycopg stream failed with "the connection is closed", and an HTTP middleware that committed a session found it closed first; a user on 0.115.4 found this contradicted the middleware docs, which said `yield` exit code runs after the middleware; and one team stayed on 0.105 for 18 months ✅[^gh11143]. These are Rank 6 reports; the Rank 1 notes state only that 0.118.0 reverted the timing.

### 6.3 Misconception: "catching the exception in a `yield` dependency is enough"
**False belief:** an `except` without `raise` still lets FastAPI report the error. **What holds:** before 0.110.0 a caught exception was forwarded to the exception handlers automatically; 0.110.0 changed this, to fix unhandled memory consumption and to match regular Python ✅[^adv]. **Harm:** the client still gets HTTP 500 Internal Server Error, but the server has no logs or other indication of the error ✅[^yield]. **Do instead:** `raise` again in the `except` block, or raise a new `HTTPException` (§5.2); when the exit code itself breaks on receiving an exception, the 0.74.0 notes advise a `try`/`finally` block ✅[^relnotes].

### 6.4 Misconception: "decorator and router dependencies return a value to the endpoint"
**False belief:** `dependencies=[Depends(verify_token)]` makes `verify_token`'s return value available. **What holds:** router dependencies, like dependencies in path operation decorators, pass no value to the path operation function, and the docs give requiring authentication for a whole group of path operations as their use ✅[^bigger]. **Do instead:** declare a parameter with `Depends` when the function needs the value (§3.1, step 3).

### 6.5 Misconception: "overriding the class, or a new instance, replaces a callable-instance dependency"
**False belief:** `app.dependency_overrides[NameDependency]` or `[NameDependency('foo')]` replaces `Depends(NameDependency('foo'))`. **What holds:** FastAPI looks up the original callable, here the instance inside `Depends(...)`, as the dict key (§3.2). **Harm:** in a 2021 discussion the test ran the original dependency and failed with `hello foo == hello bar`, while plain functions worked ✅[^gh6834]. **Do instead:** the accepted answer there, which blames the class for not being hashable, makes it a `@dataclass(frozen=True, eq=True)` and uses an equal instance `NameDependency("foo")` as the key ✅[^gh6834]. That explanation is Rank 6; the Rank 1 fact is only that the lookup key is the original callable.

### 6.6 Misconception: "`async def` is always the better choice for a dependency"
**False belief:** marking a dependency `async def` makes it non-blocking. **What holds:** a coroutine dependency is awaited on the event loop and a plain `def` one runs in the thread pool (§3.2), and the docs say the same rules apply to dependencies as to path operation functions ✅[^tut]. **Harm:** a blocking call inside a coroutine holds the only loop thread, so no other request advances; in the outage pattern the article describes, p99 latency spiked on every endpoint, `/health` included, after `def` endpoints became `async def` ✅[^devto-blocking]. That article is about endpoints; §3.2 shows the same split for dependencies. **Do instead:** `async def` only when everything inside is async, plain `def` when unsure ✅[^devto-blocking]. More in `concurrency/blocking-in-async-runtimes.md`.

### 6.7 Trade-offs and edge cases
- **`scope="function"` versus `"request"`:** with the default, a session used only to verify a user is held until a slow `StreamingResponse` finishes sending ✅[^adv]; `"function"` releases it before the response, but then the response cannot use it.
- **Deadlocks across requests:** two requests can get stuck when each holds what the other waits for; acquire several resources in the same order, since FastAPI applies each limit separately ✅[^adv].
- **Cache identity with scopes:** 0.80.0 fixed the cache when one dependency is used in `Security()` and in `Depends()` with different OAuth2 scopes ✅[^relnotes]; in 0.168.1 the scopes are part of the cache key (§3.3).
- **Release-note wording for 0.121.0:** the entry reads "support scope="request" for dependencies with yield that exit before the response is sent" ✅[^relnotes], while the Advanced Dependencies page says 0.121.0 added `Depends(scope="function")` for that early exit ✅[^adv]. The reference (§3.5) settles it: exit before the response is `"function"`.

## References
- [Dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/) — FastAPI, 2026. Rank 1. Backs: definitions of dependency, dependable and dependant, the `Annotated` alias, async or def. [^tut]
- [Dependencies - Depends() and Security()](https://fastapi.tiangolo.com/reference/dependencies/) — FastAPI, 2026. Rank 1. Backs: signatures and defaults, `use_cache`, `scope`, `max_concurrency`, `Security`. [^ref]
- [Dependencies with yield](https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/) — FastAPI, 2026. Rank 1. Backs: exit-code timing, scopes and their nesting, the exception path, the execution diagram. [^yield]
- [Sub-dependencies](https://fastapi.tiangolo.com/tutorial/dependencies/sub-dependencies/) — FastAPI, 2026. Rank 1. Backs: solve order, the per-request cache, `use_cache=False`. [^subdeps]
- [Advanced Dependencies](https://fastapi.tiangolo.com/advanced/advanced-dependencies/) — FastAPI, 2026. Rank 1. Backs: callable instances, `max_concurrency` patterns and deadlocks, the exit-timing history. [^adv]
- [Testing Dependencies with Overrides](https://fastapi.tiangolo.com/advanced/testing-dependencies/) — FastAPI, 2026. Rank 1. Backs: `dependency_overrides` use, outputs, reset. [^testing]
- [OAuth2 scopes](https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/) — FastAPI, 2026. Rank 1. Backs: `Security` chains, `SecurityScopes.scopes` and `scope_str`. [^scopes]
- [Bigger Applications - Multiple Files](https://fastapi.tiangolo.com/tutorial/bigger-applications/) — FastAPI, 2026. Rank 1. Backs: router and global dependencies, their order. [^bigger]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: the version history of caching, `yield` exit timing, scopes, `max_concurrency`. [^relnotes]
- [Classes as Dependencies (docs source at 0.168.1)](https://github.com/fastapi/fastapi/blob/0.168.1/docs/en/docs/tutorial/dependencies/classes-as-dependencies.md) — FastAPI, 2026. Rank 1. Backs: any callable as a dependency. [^classes]
- [fastapi/params.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/params.py) — FastAPI, 2026. Rank 1. Backs: the validation in `Depends`. [^params]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: global, router and decorator `dependencies` parameters. [^app]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: graph building and solving, overrides, cache hits, thread pool, scope errors. [^utils]
- [fastapi/dependencies/models.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/models.py) — FastAPI, 2026. Rank 1. Backs: the cache key, computed scope, scope merge, coroutine detection. [^models]
- [Context managers in `Depends` are broken after 0.106](https://github.com/fastapi/fastapi/issues/11143) — GitHub issue, 2024. Rank 6. Backs: what broke for users between 0.106.0 and 0.118.0. [^gh11143]
- [Using app.dependency_overrides with parametrized dependencies](https://github.com/fastapi/fastapi/discussions/6834) — GitHub discussion, 2021. Rank 6. Backs: an override of a callable instance that did not apply, and the fix shown. [^gh6834]
- [One blocking call freezes every request: FastAPI's def vs async def](https://dev.to/r9v/one-blocking-call-freezes-every-request-fastapis-def-vs-async-def-52lh) — DEV Community, 2026. Rank 6. Backs: the harm of blocking calls in `async def`. [^devto-blocking]
- [My FastAPI Dependency Ran Once When I Needed It Twice](https://dev.to/anas_issath/my-fastapi-dependency-ran-once-when-i-needed-it-twice-1dgd) — DEV Community, 2026. Rank 6. Backs: the harm of the per-request cache for side-effecting dependencies. [^devto-cache]

## Related
- `software-design/oop/dependency-injection.md` — dependency injection as a design idea.
- `python/errors-and-resources/context-managers-and-file-io.md` — context managers, which `yield` dependencies are built on.
- `python/iteration-and-functional/iterators-generators-and-itertools.md` — generators and `yield`.
- `python/typing/type-hints-and-generics.md` — `Annotated` and type aliases.
- `python/concurrency/asyncio-coroutines-and-tasks.md` and `python/concurrency/threads-processes-and-the-gil.md` — the event loop and the thread pool underneath.
- `concurrency/blocking-in-async-runtimes.md` — blocking calls inside an event loop.
- `web-apis/http-error-mapping.md` and `error-handling/` — mapping exceptions to responses.
- `security/jwt-storage-and-revocation-deep-dive.md` — tokens behind `Security` dependencies.

---
schema: knowledge-doc/v1
type: concept
topic: fastapi/dependencies
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4", "AnyIO 4.16.0 (lab)", "Uvicorn 0.57.0 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, yield-dependencies, dependency-scope, exit-code, background-tasks, streaming-response, max-concurrency, exceptions]
derived-from: [fastapi/dependencies/dependencies-deep-dive.md]
ranked-sources: true
---

# FastAPI `yield` dependencies and their scopes

## Summary
**TL;DR:** In a dependency with `yield`, the code after `yield` (the "exit code") runs after the response is sent with `scope="request"`, which is the default for a `yield` dependency; before the response with `scope="function"`; and at shutdown with `scope="lifespan"` ✅[^ref][^yield]. An exception from the path operation is passed back into the `yield` dependencies, and one that catches it should raise it again; otherwise FastAPI cannot notice it and the client sees a 500 ✅[^yield]. The behaviour changed in 0.106.0, 0.110.0, 0.118.0 and 0.121.0, so advice written for one version can be wrong for another ✅[^adv][^relnotes].
**Use this when:** you decide where a database session's cleanup runs; a session is closed inside a `StreamingResponse`, a background task or an HTTP (Hypertext Transfer Protocol) middleware; a `yield` dependency swallows an error; or you add `max_concurrency` to a session dependency.
**Not this doc:** how the dependency graph is built and cached → `fastapi/dependencies/dependency-injection.md`; the parameter tables and version list → `fastapi/dependencies/dependency-options.md`; background tasks and lifespan themselves → `fastapi/async-and-lifecycle/`.

## Problem
A dependency that opens something (a database session, a client, a lock) must close it, and the moment it closes decides what still works: a streaming response that reads the session after the handler returned, a background task that reuses it, a middleware that commits it. That moment depends on the `scope` and on the FastAPI version. A second trap is the exception path: a `try`/`except` around `yield` that forgets to raise again leaves the client with an error and, per the docs, the server with no trace of it; in the lab, FastAPI 0.168.1 under Uvicorn did log a `FastAPIError` (Edge cases).

## Mental model
**Analogy:** the kitchen's washing-up. The code before `yield` fetches a clean pan; the code after `yield` washes it. With `scope="function"` the pan is washed as soon as the cook finishes, before the waiter carries the plate out. With `scope="request"` it is washed after the plate has reached the table and after any errand the waiter was given on the way (a background task). With `scope="lifespan"` the pan is fetched when the restaurant opens and washed when it closes.

**Artifact:** the order of events in one request, per scope, as observed in the lab (FastAPI 0.168.1) ✅[^lab]:

| `scope` | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| not given (`None`) | before `yield` | handler returns | response body sent | background task | after `yield` |
| `"request"` | before `yield` | handler returns | response body sent | background task | after `yield` |
| `"function"` | before `yield` | handler returns | after `yield` | response body sent | background task |

## How it works
1. **What a `yield` dependency is.** It uses `yield` instead of `return` and puts extra steps after it; `yield` should appear once per dependency ✅[^yield]. Any function valid for `@contextlib.contextmanager` or `@contextlib.asynccontextmanager` is a valid dependency, and FastAPI uses those two decorators internally ✅[^yield]. It can be `async def` or plain `def` ✅[^yield]; a plain generator is entered through `contextmanager_in_threadpool` ✅[^utils].
2. **Which exit stack.** A generator dependency is entered on the request's exit stack, or on the function's exit stack when its scope is `"function"` ✅[^utils]. A `yield` dependency with no scope given has the scope `"request"` ✅[^yield][^models].
3. **The three scopes.** `"function"` starts before the path operation function and ends after it, before the response is sent; `"request"` starts at the same point but ends after the response is sent; `"lifespan"` is called once at startup, its value is shared by all requests, and with `yield` its cleanup runs at shutdown ✅[^ref].
4. **Nesting rules.** A `yield` dependency needs its sub-dependencies to stay available until its own cleanup finishes ✅[^yield]. So a `"lifespan"` dependency can use only `"lifespan"` dependencies (cleaned up in reverse order at shutdown), a `"request"` dependency with `yield` can use `"request"` or `"lifespan"` ones, and a `"function"` dependency can use all three ✅[^yield]. Breaking the first two rules raises `DependencyScopeError` while the graph is built ✅[^utils]. Within a tree, FastAPI runs each exit code in the correct order, so a dependant's exit code still sees its sub-dependency's value ✅[^yield].
5. **The exception path.** If the path operation function raises, `HTTPException` included, FastAPI passes the exception back into the `yield` dependencies it entered for that request ✅[^yield]. A dependency can catch it and raise a different one, such as `HTTPException` ✅[^yield]. If it catches it and raises nothing, FastAPI cannot notice there was an exception, the same as in regular Python ✅[^yield]. The rule: re-raise the original unless you raise another `HTTPException` or similar ✅[^yield].
6. **After the response.** The docs' execution diagram draws the response returned to the client, then the background tasks, then the dependency returning its connection to the pool ✅[^yield].
7. **How the timing got here.**
   - Before 0.106.0 the exit code ran after the response, mainly so background tasks could use the yielded objects ✅[^adv].
   - 0.106.0 moved it so a resource is not held while the response travels through the network; using `yield` resources in background tasks stopped being supported, and raising `HTTPException` after `yield` became possible ✅[^adv][^relnotes].
   - From then until 0.118.0 the exit code ran after the function returned but before the response was sent, so a `StreamingResponse` could not use a session from a `yield` dependency ✅[^adv].
   - 0.110.0 stopped forwarding a caught exception to the exception handlers automatically, to fix unhandled memory consumption and to match regular Python ✅[^adv].
   - 0.118.0 reverted the timing: the exit code runs after the response is sent ✅[^adv][^relnotes].
   - 0.121.0 added `Depends(scope="function")` for the early exit ✅[^adv].
8. **`max_concurrency`.** It caps how many calls of the dependency run at once; a call over the limit waits without using a worker thread, and a `yield` dependency counts toward the limit until its code after `yield` finishes ✅[^ref]. The limit belongs to the `Depends()` object: one object reused (for example in an `Annotated` alias) shares it, and each new `Depends()` object, event loop and worker process has its own ✅[^ref]. FastAPI runs a dependency's sub-dependencies before applying its limit, so the limit goes on the dependency that creates the session, not on a `scope="lifespan"` pool ✅[^adv].

## Worked example
Three routes share one `async def` generator dependency that logs before and after `yield`; each handler adds a background task and returns `{}`; an outer ASGI (Asynchronous Server Gateway Interface) wrapper logs when the last body chunk is sent. One request per route, FastAPI 0.168.1 ✅[^lab]:

```text
/default  -> dep(scope=None): before yield | handler returns | response body sent | background task | dep(scope=None): after yield
/function -> dep(scope=function): before yield | handler returns | dep(scope=function): after yield | response body sent | background task
/request  -> dep(scope=request): before yield | handler returns | response body sent | background task | dep(scope=request): after yield
```

A second probe yielded an object with a `closed` flag set in the exit code ✅[^lab]:

| `scope` | Inside a `BackgroundTasks` function | Inside a `StreamingResponse` generator |
|---|---|---|
| `None` | open | open |
| `"request"` | open | open |
| `"function"` | closed | closed |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A `yield` resource used in a background task | In the lab it was still open with the default or `"request"` scope and closed with `"function"` ✅[^lab] | The docs' diagram also runs background tasks before the cleanup ✅[^yield]. Yet the docs still advise giving a background task its own resources: create a new session inside it and pass the object's id, not the object ✅[^adv][^relnotes]. Follow the docs: the lab shows today's timing, not a promise |
| A `StreamingResponse` that reads a session from a `yield` dependency | Works with the default scope in 0.118.0 and later ✅[^adv][^lab]; with `scope="function"` the session is closed before the first chunk ✅[^lab] | Between 0.106.0 and 0.118.0 the exit code ran before the response ✅[^adv]; a user then reported psycopg's "the connection is closed" ✅[^gh11143] |
| An `@app.middleware("http")` that commits the session after `call_next` | In the lab, a default-scope exit code ran after `call_next` returned; a `scope="function"` one ran before ✅[^lab] | On 0.115.4 a user found the session closed before the middleware could commit it, contradicting the middleware docs they quoted ✅[^gh11143] |
| `except ValueError:` with no `raise` | The client gets 500 and the docs say the server has no logs ✅[^yield]. Under Uvicorn the lab saw `ERROR: Exception in ASGI application` with `FastAPIError: Response not awaited. …`; `TestClient` re-raised the same `FastAPIError` ✅[^lab] | FastAPI cannot see the swallowed exception ✅[^yield]; in 0.168.1 the missing response surfaces as its own error ✅[^lab]. Do not rely on that log: raise again |
| `except HTTPException: …; raise` | In the lab the dependency saw the handler's `HTTPException(404)` and the client got 404 `{"detail":"nope"}` ✅[^lab] | Exceptions, `HTTPException` included, reach the `yield` dependencies ✅[^yield] |
| Exit code that itself fails when it receives an exception | Use `try`/`finally` so the cleanup runs either way, as the 0.74.0 notes advise ✅[^relnotes] | Since 0.74.0 `yield` dependencies receive the exception ✅[^relnotes] |
| A `"request"` `yield` dependency that depends on a `"function"` one | `DependencyScopeError` when the graph is built ✅[^utils] | A `yield` dependency needs its sub-dependencies to stay available until its cleanup finishes ✅[^yield] |
| `Depends(get_session, max_concurrency=1, use_cache=False)` used twice in one request | The request gets stuck: the second call waits for the first session, which closes only when the request ends ✅[^adv] | A `yield` dependency holds its slot until its exit code finishes ✅[^ref] |
| Two requests that each hold one resource and wait for the other | Both get stuck; acquire resources in the same order ✅[^adv] | FastAPI applies each limit separately and reserves nothing in advance ✅[^adv] |
| `max_concurrency=3` on one `Annotated` alias versus two separate `Depends()` objects | In the lab, 20 concurrent requests peaked at 3 calls with the shared alias and at 6 with two objects ✅[^lab] | The limit belongs to the `Depends()` object ✅[^ref] |
| The 0.121.0 release note | It reads "support scope="request" for dependencies with yield that exit before the response is sent" ✅[^relnotes] | The Advanced Dependencies page names `scope="function"` for that ✅[^adv], and the reference defines `"function"` as the scope that ends before the response ✅[^ref]; read the note as `"function"` |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `scope="request"` (default for `yield`) | The value stays usable while a `StreamingResponse` streams ✅[^adv] | A session used only to verify a user is held until a slow response finishes ✅[^adv] |
| `scope="function"` | Releases the resource before the response is sent ✅[^ref] | The response and background tasks cannot use it (closed in the lab ✅[^lab]) |
| Explicit `session.close()` inside a request-scoped dependency | Releases the connection early for that one case, as the docs show ✅[^adv] | Hand-written cleanup to keep correct |
| `scope="lifespan"` | One value shared by all requests, created at startup ✅[^ref] | Can use only other lifespan dependencies ✅[^yield]; needs the lifespan to run (in tests, `TestClient` as a context manager) ✅[^utils] |

## Takeaways
- In a `yield` dependency, every `except` either raises again or raises an `HTTPException`. [rule-candidate]
- Put cleanup after `yield` inside `finally`, so it runs on the error path too. [rule-candidate]
- Use `scope="function"` for a resource the response does not need; keep the default when a streaming response reads it.
- Give background tasks their own session and pass ids, even though the 0.168.1 timing would let the request's session survive. [rule-candidate]
- Put `max_concurrency` on the dependency that creates the session, share it through one `Annotated` alias, and never declare it twice in one request with `use_cache=False`. [rule-candidate]
- Before upgrading across 0.106.0, 0.110.0, 0.118.0 or 0.121.0, re-test streaming responses, background tasks and `except` blocks in `yield` dependencies.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Dependencies - Depends() and Security()](https://fastapi.tiangolo.com/reference/dependencies/) — FastAPI, 2026. Rank 1. Backs: the three scopes, lifespan sharing, `max_concurrency` waiting, counting and ownership. [^ref]
- [Dependencies with yield](https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/) — FastAPI, 2026. Rank 1. Backs: `yield` dependencies, the default scope, nesting rules, exit order, the exception path and the no-logs statement, the execution diagram. [^yield]
- [Advanced Dependencies](https://fastapi.tiangolo.com/advanced/advanced-dependencies/) — FastAPI, 2026. Rank 1. Backs: the timing history, background-task advice, the early-exit use case, `max_concurrency` placement and deadlocks. [^adv]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: 0.74.0, 0.106.0, 0.118.0 and 0.121.0 entries. [^relnotes]
- [fastapi/dependencies/utils.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: the exit stacks, `contextmanager_in_threadpool`, `DependencyScopeError`, the lifespan initialization error. [^utils]
- [fastapi/dependencies/models.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/dependencies/models.py) — FastAPI, 2026. Rank 1. Backs: `"request"` as the computed scope of a generator. [^models]
- [Context managers in `Depends` are broken after 0.106](https://github.com/fastapi/fastapi/issues/11143) — GitHub issue, 2024. Rank 6. Backs: what users saw between 0.106.0 and 0.118.0 with streaming and HTTP middleware. [^gh11143]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p05`, `p06`, `p11`, `p12`, `p13`, `p14`. [^lab]
- `fastapi/dependencies/dependencies-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/dependencies/dependencies-deep-dive.md` — the full investigation, with misconceptions and user reports.
- `fastapi/dependencies/dependency-injection.md` — how the graph is built, solved and cached.
- `fastapi/dependencies/dependency-options.md` — `Depends` and `Security` parameters, errors and versions.
- `fastapi/async-and-lifecycle/` — background tasks, lifespan, middleware and streaming.
- `python/errors-and-resources/context-managers-and-file-io.md` — context managers, which `yield` dependencies are built on.
- `python/iteration-and-functional/iterators-generators-and-itertools.md` — generators and `yield`.
- `web-apis/http-error-mapping.md` — mapping exceptions to responses.

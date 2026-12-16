# Research plan: FastAPI dependency injection (run 2 of 6, "dependencies")

## Question
How does FastAPI 0.168.1's dependency-injection system work, from what a dependency ("dependable") is to how `Depends` builds and resolves the dependency graph for each request, and which rules and pitfalls does a user need to know? Covered: sub-dependencies, the per-request cache and `use_cache=False`, `Annotated` aliases, classes (and callable instances) as dependencies, dependencies on path operation decorators, on `APIRouter` and on the app, dependencies with `yield` (when the exit code runs relative to sending the response and to background tasks, how exceptions pass through them, and the dependency `scope` options), `Security` and `SecurityScopes` as a mechanism, and `app.dependency_overrides` as a mechanism.

## Sub-questions per profile
- **taxonomy:** the vocabulary the official docs use and its definitions: dependency / dependable, "dependant", sub-dependency, path operation decorator dependencies, global dependencies, router dependencies, dependencies with `yield`, dependency `scope` (its allowed values), `use_cache`, `Security`, `SecurityScopes`, `dependency_overrides`, and how `Depends` relates to `Annotated`. Must find: the official term for each and the page that defines it. Seed: https://fastapi.tiangolo.com/tutorial/dependencies/
- **ground-truth:** the exact mechanism and its rules, from the official docs and the source at tag 0.168.1 (`fastapi/params.py`, `fastapi/param_functions.py`, `fastapi/dependencies/utils.py`, `fastapi/dependencies/models.py`, `fastapi/routing.py`): how the graph is built from signatures, resolution order, the cache key and what `use_cache=False` changes, how `def` vs `async def` dependables are called, how decorator/router/app dependencies combine and in what order, where the exit code of a `yield` dependency runs for each `scope` value, the exception path through `yield` dependencies (re-raise rules, `HTTPException` after `yield`), how `SecurityScopes` collects scopes along the graph, and how `dependency_overrides` replaces a dependable. Must find: Rank 1 statements with versions and default values. Seeds: https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/ , https://fastapi.tiangolo.com/tutorial/dependencies/sub-dependencies/
- **practitioner:** how experienced users apply the system: parametrized dependencies (callable instances), `Annotated` aliases reused across endpoints, classes as dependencies, choosing decorator vs router vs app dependencies, structuring a session or resource dependency with `yield`, and overrides in tests. Must find: worked examples with real inputs and outputs. Seed: https://fastapi.tiangolo.com/advanced/advanced-dependencies/
- **pitfall:** what goes wrong and the misconceptions: the yield-dependency exit-timing changes across releases (which versions changed it, and what broke for users), catching an exception in a `yield` dependency without re-raising, using a resource after the response is sent or in a background task, expecting `use_cache` to hold across requests, sharing mutable state in a dependency, blocking calls in `def` vs `async def` dependables, overrides that do not apply (wrong key). Must find: the release-note entries with version numbers, and issue or discussion threads that show the failure. Seed: https://fastapi.tiangolo.com/release-notes/

## Out of scope (other runs or existing docs)
- Run 1 request-flow (parameters, validation, OpenAPI, error path), run 3 async-and-lifecycle (thread pool, background tasks themselves, lifespan, middleware), run 4 security (OAuth2 flows, JWT, scopes in practice), run 5 applications (`APIRouter` project layout, SQLAlchemy sessions, testing with `TestClient`), run 6 deployment-and-upgrades. This doc covers only the dependency mechanism each of those touches.
- Already in `knowledge/`, linked under Related, not repeated:
  - `knowledge/software-design/oop/dependency-injection.md` (the design idea)
  - `knowledge/python/errors-and-resources/context-managers-and-file-io.md` (context managers, which `yield` dependencies wrap)
  - `knowledge/python/iteration-and-functional/iterators-generators-and-itertools.md` (generators)
  - `knowledge/python/typing/type-hints-and-generics.md` (`Annotated`)
  - `knowledge/python/concurrency/asyncio-coroutines-and-tasks.md`, `knowledge/python/concurrency/threads-processes-and-the-gil.md`
  - `knowledge/concurrency/blocking-in-async-runtimes.md`
  - `knowledge/web-apis/http-error-mapping.md`, `knowledge/error-handling/`
  - `knowledge/security/jwt-storage-and-revocation-deep-dive.md`

## Settings
- `topic:` fastapi/dependencies (existing folder, empty subtopic index)
- MODE: full-verified; CAP: 4 sources per profile
- Seeds: taxonomy: tutorial/dependencies/; ground-truth: tutorial/dependencies/dependencies-with-yield/, tutorial/dependencies/sub-dependencies/; practitioner: advanced/advanced-dependencies/; pitfall: release-notes/. Fallback when the docs site refuses: the Markdown source in fastapi/fastapi at tag 0.168.1 (`docs/en/docs/...`).
- `applies-to` (expected): FastAPI 0.168.1, Starlette 1.10.0, Python >= 3.11 (lab: 3.15.3).
- No code probes (caller's instruction); behaviour claims the pages leave open go to a "For the lab:" list in the report.
- Feeds the typed docs: dependency-injection (concept), yield-dependencies-and-scopes (concept), dependency-options (reference).

## Token estimate
- 4 workers x about 135k = about 540k
- Judge: up to 80 claims x about 2.6k = about 210k per round; 1 round expected, up to 3 rounds (about 630k) if 2 patch rounds are needed
- Orchestrator (reading passages, writing, checks): about 200k
- Total: about 950k expected, about 1.4M at most

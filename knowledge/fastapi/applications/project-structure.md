---
schema: knowledge-doc/v1
type: concept
topic: fastapi/applications
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, apirouter, include-router, project-layout, sub-applications, mount, router-dependencies]
derived-from: [fastapi/applications/applications-deep-dive.md]
ranked-sources: true
---

# FastAPI project structure: routers and sub-applications

## Summary
**TL;DR:** A FastAPI app grows by splitting its path operations into `APIRouter` modules, which `app.include_router()` combines into the one app and its one OpenAPI schema; included routers are not mounted and not isolated ✅[^bigger]. `app.mount()` is the other tool: it attaches a fully independent FastAPI application, with its own OpenAPI and docs UI, that handles everything under its path ✅[^subapps].
**Use this when:** you split a one-file app into modules, decide where `prefix`, `tags`, `responses` and `dependencies` go, reuse a router in several projects, or choose between `include_router` and `mount`.
**Not this doc:** how `Depends` itself resolves → `fastapi/dependencies/dependency-injection.md`; settings → `fastapi/applications/settings.md`; overriding dependencies in tests → `fastapi/applications/testing.md`.

## Problem
A single `main.py` ends up holding every route, every shared dependency and every setting. FastAPI ships a tool to spread an application over several files while keeping its flexibility, and its docs compare it to Flask's Blueprints ✅[^bigger]. Two different mechanisms then look alike: including a router and mounting a sub-application. Picking the wrong one splits the OpenAPI schema when you wanted one, or shares dependencies and overrides where you expected isolation.

## Mental model
**Analogy:** routers are the chapters of one handbook. Each is written on its own, then bound into one book with one table of contents (the OpenAPI schema). A mounted sub-application is a second book on the same shelf: it has its own table of contents, and nothing in the first book's index points into it.

**Artifact:** both tools in one `main.py`.
```python
from fastapi import FastAPI
from .routers import items          # items.router = APIRouter(prefix="/items", tags=["items"])

app = FastAPI()
app.include_router(items.router)    # chapter: /items/... joins app's /docs and /openapi.json

reports = FastAPI()                 # a second, independent application
app.mount("/reports", reports)      # separate book: its own /reports/docs
```

## How it works
1. **`APIRouter` is a "mini FastAPI".** It accepts the same options: parameters, responses, dependencies, tags and so on ✅[^bigger].
2. **Router-wide options.** A router created with `prefix`, `tags`, `responses` and `dependencies` applies them to every path operation it holds ✅[^bigger]. The `prefix` must not end with `/` (`/items`, not `/items/`) ✅[^bigger]. Router dependencies run for each request to those path operations, and, as with dependencies in a path operation decorator, their value is not passed to the function ✅[^bigger].
3. **Dependency order.** Router dependencies run first, then the decorator's, then the normal parameter dependencies; dependencies declared on `FastAPI(dependencies=[...])` are combined with each router's ✅[^bigger].
4. **Including combines, it does not mount.** `app.include_router(router)` makes all of the router's routes part of the app ✅[^bigger]. The routers are not "mounted" and not isolated from the rest of the application, so that their path operations appear in the OpenAPI schema and the docs UIs ✅[^bigger].
5. **Inclusion is live.** FastAPI keeps the original routers and path operations active and combines their prefixes, dependencies, tags, responses and other metadata when it handles requests and generates OpenAPI ✅[^bigger]. A router can include another with `router.include_router(other_router)`, before or after it is itself included in the app, and path operations added later are visible through the earlier inclusion ✅[^bigger]. Because of this, the docs advise against mutating `router.routes` directly after including a router ✅[^bigger].
6. **Options at inclusion time.** The same `prefix`, `tags`, `dependencies` and `responses` can be passed to `app.include_router()` instead, leaving the original `APIRouter` unmodified; they affect that router only in this app, so other projects can use the same router with, for example, a different authentication method ✅[^bigger].
7. **One router, several prefixes.** `.include_router()` can be called several times on the same router with different prefixes, for example to expose one API under `/api/v1` and `/api/latest` ✅[^bigger].
8. **The tutorial's layout.** A package `app` (it has `__init__.py`) holds `main.py` and `dependencies.py`, a subpackage `app/routers/` holds the submodules `items.py` and `users.py`, and a subpackage `app/internal/` holds `admin.py` ✅[^bigger]. Inside `app/routers/items.py`, `from ..dependencies import get_token_header` starts in the package `app/routers/`, goes to its parent `app/` and finds `app/dependencies.py` ✅[^bigger].
9. **Mounting a sub-application.** A sub-application is just another standard `FastAPI` instance ✅[^subapps]. Mounting it adds a completely independent application at a path, which then handles everything under that path with its own path operations ✅[^subapps]. FastAPI passes the mount path to it through the ASGI (Asynchronous Server Gateway Interface) mechanism called `root_path`, so the sub-application knows to use that prefix for its docs UI ✅[^subapps].

## Worked example
The tutorial's shared admin router lives in `app/internal/admin.py` and must stay unmodified so other projects can reuse it ✅[^bigger]. The app adds the options at inclusion:

```python
app = FastAPI(dependencies=[Depends(get_query_token)])   # applies to every path operation
app.include_router(
    admin.router,                                          # declared with no options
    prefix="/admin", tags=["admin"],
    dependencies=[Depends(get_token_header)],
    responses={418: {"description": "I'm a teapot"}},
)
```

Each path operation of the admin module then has the prefix `/admin`, the tag `admin`, the dependency `get_token_header` and the response 418, in this app only ✅[^bigger]. The `items` router, declared with `prefix="/items"`, ends up serving `/items/` and `/items/{item_id}` ✅[^bigger]. By contrast, a sub-application mounted with `app.mount("/subapi", subapi)` shows its own docs at `/subapi/docs`, listing only its own path operations, all under `/subapi` ✅[^subapps].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Dependencies in all five places on one route | In the lab, one request ran them in this order: app `dependencies`, `include_router(dependencies=…)`, `APIRouter(dependencies=…)`, the decorator's `dependencies`, the parameter's dependency, then the handler ✅[^lab] | The docs state only router → decorator → parameter, and that app dependencies are combined with the router's ✅[^bigger] |
| Parent `app.dependency_overrides` and a route of a mounted sub-app | In the lab, the override applied to the parent's route, while the sub-app's route got the real dependency ✅[^lab]; an answer marked accepted in a FastAPI discussion says mounted sub-apps do not inherit `dependency_overrides`, which must be registered on them again ✅[^fa-disc6245] | A mounted app is an independent application ✅[^subapps]; no official page states the override behaviour |
| `prefix="/items/"` | Not allowed: the prefix must not include a final `/` ✅[^bigger] | A rule the tutorial states for every router prefix |
| Editing `router.routes` after `include_router` | Avoid it ✅[^bigger] | Inclusion is live: the original router and its routes stay part of routing and OpenAPI ✅[^bigger] |
| Routes added to a router after it was included | Visible through the earlier inclusion ✅[^bigger] | Same live inclusion |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `include_router` | One app, one OpenAPI schema and docs UI; prefixes, tags, responses and dependencies combined with the app's ✅[^bigger] | No isolation from the rest of the application ✅[^bigger] |
| `app.mount` a sub-application | An independent app with its own OpenAPI and docs UI ✅[^subapps] | Its routes are absent from the parent's docs; in the lab the parent's dependency overrides did not reach it ✅[^lab] |
| Options on `APIRouter(...)` | Declared once next to the routes ✅[^bigger] | Every app that includes the router gets them |
| Options on `include_router(...)` | The shared router stays unmodified; per-app authentication ✅[^bigger] | The options live away from the routes they affect |

## Takeaways
- Use `include_router` for parts of one API; use `mount` only for a truly separate application with its own docs. [rule-candidate]
- Never end a router `prefix` with `/`. [rule-candidate]
- Put options a shared router needs in only one project on `include_router()`, not on the router.
- Register test overrides on each mounted sub-application too; the parent's do not reach it.
- Do not edit `router.routes` after inclusion; add routes with decorators and `include_router()`.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Bigger Applications - Multiple Files](https://fastapi.tiangolo.com/tutorial/bigger-applications/) — FastAPI, living. Rank 1. Backs: `APIRouter`, router options, prefix rule, dependency order, live inclusion, options on `include_router()`, multiple prefixes, the layout and relative imports, the admin example. [^bigger]
- [Sub Applications - Mounts](https://fastapi.tiangolo.com/advanced/sub-applications/) — FastAPI, living. Rank 1. Backs: independent sub-applications, `app.mount`, `root_path`, the sub-app's own docs. [^subapps]
- [Dependency override not working (#6245)](https://github.com/fastapi/fastapi/discussions/6245) — fastapi/fastapi discussion, 2022–2024. Rank 6. Backs: mounted sub-apps do not inherit `dependency_overrides`. [^fa-disc6245]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p12`, `p17`. [^lab]
- `fastapi/applications/applications-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/applications/applications-deep-dive.md` — the full investigation: routers, settings, sessions and tests together.
- `fastapi/applications/testing.md` — `dependency_overrides` and test clients.
- `fastapi/dependencies/dependency-injection.md` — how router, decorator and app dependencies are solved.
- `fastapi/deployment-and-upgrades/` — `root_path` behind proxies.
- `software-design/architecture-styles/modular-monolith.md` — layouts beyond the official tutorial.
- `software-design/architecture-styles/vertical-slice-architecture.md` — organizing code by feature.

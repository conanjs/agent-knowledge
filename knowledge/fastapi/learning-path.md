---
schema: knowledge-doc/v1
type: reference
topic: fastapi
status: verified
applies-to: ["FastAPI 0.168.1", "fastapi.tiangolo.com navigation as defined in docs/en/mkdocs.yml at tag 0.168.1: 154 nav entries"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, learning-path, map, documentation, coverage]
ranked-sources: true
---

# FastAPI learning path and map of the official documentation

## Summary
**TL;DR:** A reading order for FastAPI 0.168.1 in seven stages, and a map of all 154 navigation entries of the official documentation at tag 0.168.1 to the docs in this knowledge base that explain or test the same ground ✅[^nav]. Where no doc exists here yet, the map says "not yet"; read the official page.
**Use this when:** you start learning FastAPI, look for the doc that covers a topic, or check what this knowledge base has not covered yet.
**Not this doc:** the practices that follow from these docs → `fastapi/best-practices.md`; running the examples → `fastapi/lab-setup.md`.

## Scope
At tag 0.168.1, the `nav:` key of `docs/en/mkdocs.yml` lists 154 Markdown pages ✅[^nav]. In that file, the `tutorial/`, `advanced/`, `deployment/` and `how-to/` groups and the `fastapi-cli`, `editor-support` and `ai-development` pages are nested inside one group that starts with `learn/index` (the site's Learn section), and the `reference/`, `resources/` and `about/` pages form separate groups ✅[^nav]; the map below splits the entries by their folder (`tutorial/`, `advanced/`, …) so each row stays readable. A page counts as covered when one of the docs named in the row explains or tests its subject; "partly" means only the parts named.

## Catalog
### Reading order

| Stage | Goal | Read here | Then the official pages | Self-check |
|---|---|---|---|---|
| 1. A request's path | ASGI server, app, middleware, router, route, function; parameters, bodies, response models, errors | `fastapi/request-flow/request-lifecycle.md`, then the other three `fastapi/request-flow/` docs | First Steps, Path and Query Parameters, Request Body, Response Model, Extra Models, Handling Errors | Explain why `GET /users/me` gave a 422 when `/users/{user_id}` was declared first |
| 2. Dependency injection | The graph FastAPI solves per request, caching, `yield` dependencies and their scopes, overrides | `fastapi/dependencies/dependency-injection.md`, `fastapi/dependencies/yield-dependencies-and-scopes.md`, `fastapi/dependencies/dependency-options.md` | the six Dependencies pages, Advanced Dependencies | Say when a default-scope `yield` dependency's cleanup runs relative to the response body and a background task |
| 3. Async and the app's life | `async def` versus `def`, the 40-token thread pool, lifespan, background tasks, middleware, WebSockets, streaming | `fastapi/async-and-lifecycle/async-def-vs-def.md`, then the other three `fastapi/async-and-lifecycle/` docs | Concurrency and async / await, Lifespan Dependencies, Background Tasks, Middleware, WebSockets, Server-Sent Events, Stream Data | Predict what happens to a `/ping` request while an `async def` handler calls `time.sleep()` |
| 4. Security | The security classes, OAuth2 password flow with JWT, scopes, HTTP Basic, API keys, CORS | `fastapi/security/security-utilities.md`, `fastapi/security/jwt-bearer-auth.md`, `fastapi/security/cors.md` | the five Security tutorial pages, OAuth2 scopes, HTTP Basic Auth, CORS | Say why a route that depends only on `OAuth2PasswordBearer` accepts any token |
| 5. Building an application | Routers and layout, settings, database sessions, tests | `fastapi/applications/project-structure.md`, `fastapi/applications/settings.md`, `fastapi/applications/database-sessions.md`, `fastapi/applications/testing.md` | Bigger Applications, Settings and Environment Variables, SQL (Relational) Databases, Testing, Testing Dependencies with Overrides, Async Tests | Say why an override set on the parent app does not reach a mounted sub-application |
| 6. Running and upgrading | `fastapi run` and Uvicorn workers, containers, proxies, versions | `fastapi/deployment-and-upgrades/running-in-production.md`, `fastapi/deployment-and-upgrades/behind-a-proxy.md`, `fastapi/deployment-and-upgrades/versions-and-upgrades.md`, `fastapi/lab-setup.md` | the nine Deployment pages, Behind a Proxy, Release Notes | Say what `docker stop` does to a container whose `CMD` uses the shell form |
| 7. Breadth | Status codes, headers, cookies, forms and files, custom responses, templates; OpenAPI and docs-UI customization, generated clients, WSGI, GraphQL, OpenTelemetry; then the areas your service uses | the three `fastapi/responses-and-forms/` docs, the three `fastapi/openapi-and-integrations/` docs, the map below, then `fastapi/best-practices.md` | Response Status Code, Header Parameters, Request Files, Custom Response, Templates, Metadata and Docs URLs, Extending OpenAPI, Generating SDKs, WSGI, OpenTelemetry | Say why an `/openapi.json` built by the docs' `custom_openapi` recipe misses a route added later |

### Map of the official documentation

| Group (entries) | Pages | Covered here by |
|---|---|---|
| Home (2) | `index`, `features` | — |
| Learn (3) | `learn/index`, `python-types`, `async` | `async`: `async-and-lifecycle/async-def-vs-def.md`; `python-types`: the `python/` topic; `learn/index`: — |
| Tutorial: parameters and bodies (17) | `tutorial/index`, `first-steps`, `path-params`, `query-params`, `body`, `query-params-str-validations`, `path-params-numeric-validations`, `query-param-models`, `body-multiple-params`, `body-fields`, `body-nested-models`, `schema-extra-example`, `extra-data-types`, `cookie-params`, `header-params`, `cookie-param-models`, `header-param-models` | Where each parameter is read from, markers, required versus optional: `request-flow/parameters-and-openapi.md`; body parsing and the 422: `request-flow/validation-and-serialization.md`; `first-steps`: `request-flow/request-lifecycle.md`; `header-params`, `header-param-models`, `cookie-param-models`: `responses-and-forms/status-codes-headers-and-cookies.md`; `schema-extra-example`, `extra-data-types`, `query-param-models`: not yet |
| Tutorial: responses and errors (7) | `response-model`, `extra-models`, `response-status-code`, `handling-errors`, `path-operation-configuration`, `encoder`, `body-updates` | `response-model`, `extra-models`, `body-updates`: `request-flow/validation-and-serialization.md`; `handling-errors`: `request-flow/error-handling.md`; `response-status-code`, `path-operation-configuration`: `responses-and-forms/status-codes-headers-and-cookies.md`; `encoder`: `responses-and-forms/custom-responses-and-static-content.md` |
| Tutorial: forms and files (4) | `request-forms`, `request-form-models`, `request-files`, `request-forms-and-files` | Partly: the `python-multipart` requirement, `request-flow/parameters-and-openapi.md`; `UploadFile` in the thread pool, `async-and-lifecycle/async-def-vs-def.md`; `request-form-models`, `request-files`: `responses-and-forms/forms-and-files.md`; `request-forms`, `request-forms-and-files`: not yet |
| Tutorial: dependencies (6) | `dependencies/index`, `classes-as-dependencies`, `sub-dependencies`, `dependencies-in-path-operation-decorators`, `global-dependencies`, `dependencies-with-yield` | All six: `dependencies/dependency-injection.md`, `dependencies/yield-dependencies-and-scopes.md`, `dependencies/dependency-options.md` |
| Tutorial: security (5) | `security/index`, `first-steps`, `get-current-user`, `simple-oauth2`, `oauth2-jwt` | All five: `security/security-utilities.md`, `security/jwt-bearer-auth.md` |
| Tutorial: the rest (12) | `middleware`, `cors`, `sql-databases`, `bigger-applications`, `stream-json-lines`, `server-sent-events`, `background-tasks`, `metadata`, `frontend`, `static-files`, `testing`, `debugging` | `middleware`: `async-and-lifecycle/middleware.md`; `cors`: `security/cors.md`; `sql-databases`: `applications/database-sessions.md`; `bigger-applications`: `applications/project-structure.md`; `server-sent-events`: `async-and-lifecycle/websockets-and-streaming.md`; `background-tasks`: `async-and-lifecycle/lifespan-and-background-tasks.md`; `testing`: `applications/testing.md`; `metadata`: `openapi-and-integrations/customizing-openapi-and-docs.md` (`openapi_url`, `docs_url` and `title` also in `request-flow/parameters-and-openapi.md`); `stream-json-lines`, `static-files`: `responses-and-forms/custom-responses-and-static-content.md`; `frontend`, `debugging`: not yet |
| Advanced: responses (10) | `advanced/index`, `stream-data`, `path-operation-advanced-configuration`, `additional-status-codes`, `response-directly`, `custom-response`, `additional-responses`, `response-cookies`, `response-headers`, `response-change-status-code` | `stream-data`, `custom-response` (partly: `StreamingResponse`, `FileResponse`): `async-and-lifecycle/websockets-and-streaming.md`; `response-directly`: `request-flow/validation-and-serialization.md`; `additional-status-codes`, `additional-responses`, the rest of `custom-response`: `responses-and-forms/custom-responses-and-static-content.md`; `response-cookies`, `response-headers`: `responses-and-forms/status-codes-headers-and-cookies.md`; `advanced/index`, `path-operation-advanced-configuration`, `response-change-status-code`: not yet |
| Advanced: dependencies and security (4) | `advanced-dependencies`, `security/index`, `security/oauth2-scopes`, `security/http-basic-auth` | `advanced-dependencies`: `dependencies/yield-dependencies-and-scopes.md`, `dependencies/dependency-options.md`; the three security pages: `security/security-utilities.md`, `security/jwt-bearer-auth.md` |
| Advanced: the app and its runtime (11) | `using-request-directly`, `dataclasses`, `middleware`, `sub-applications`, `behind-a-proxy`, `templates`, `websockets`, `lifespan`, `opentelemetry`, `settings`, `wsgi` | `middleware`: `async-and-lifecycle/middleware.md`; `sub-applications`: `applications/project-structure.md`; `behind-a-proxy`: `deployment-and-upgrades/behind-a-proxy.md`; `websockets`: `async-and-lifecycle/websockets-and-streaming.md`; `lifespan`: `async-and-lifecycle/lifespan-and-background-tasks.md`; `settings`: `applications/settings.md`; `templates`: `responses-and-forms/custom-responses-and-static-content.md`; `opentelemetry`, `wsgi`: `openapi-and-integrations/integrations.md`; `using-request-directly`, `dataclasses`: not yet |
| Advanced: testing (4) | `testing-websockets`, `testing-lifespan`, `testing-dependencies`, `async-tests` | All four: `applications/testing.md` |
| Advanced: OpenAPI, types and limits (7) | `openapi-callbacks`, `openapi-webhooks`, `generate-clients`, `advanced-python-types`, `json-base64-bytes`, `strict-content-type`, `request-body-limits` | `strict-content-type`: `request-flow/validation-and-serialization.md`; `request-body-limits` (partly: `max_body_size` and `AppBodyLimitMiddleware`): `request-flow/request-lifecycle.md`; `openapi-callbacks`, `generate-clients`, `openapi-webhooks` (partly, from the `webhooks` docstring in the source): `openapi-and-integrations/callbacks-webhooks-and-clients.md`; `advanced-python-types`, `json-base64-bytes`: not yet |
| Tools (3) | `fastapi-cli`, `editor-support`, `ai-development` | `fastapi-cli` (`fastapi run`, `fastapi[standard]`): `deployment-and-upgrades/running-in-production.md`; the other two: — |
| Deployment (9) | `deployment/index`, `versions`, `fastapicloud`, `https`, `manually`, `concepts`, `cloud`, `server-workers`, `docker` | `index`, `versions`, `https`, `manually`, `concepts`, `server-workers`, `docker`: `deployment-and-upgrades/running-in-production.md`, `deployment-and-upgrades/behind-a-proxy.md`, `deployment-and-upgrades/versions-and-upgrades.md`; `fastapicloud`, `cloud`: not covered by design (hosting offers) |
| How To (12) | `how-to/index`, `general`, `migrate-from-pydantic-v1-to-pydantic-v2`, `graphql`, `custom-request-and-route`, `conditional-openapi`, `extending-openapi`, `separate-openapi-schemas`, `custom-docs-ui-assets`, `configure-swagger-ui`, `testing-database`, `authentication-error-status-code` | `authentication-error-status-code`: `security/security-utilities.md`; `conditional-openapi` (`openapi_url=None`): `request-flow/parameters-and-openapi.md` and `openapi-and-integrations/customizing-openapi-and-docs.md`; `extending-openapi`, `separate-openapi-schemas`, `custom-docs-ui-assets`, `configure-swagger-ui`: `openapi-and-integrations/customizing-openapi-and-docs.md`; `graphql`, `custom-request-and-route`: `openapi-and-integrations/integrations.md`; `testing-database`: `applications/testing.md`, `applications/database-sessions.md`; `migrate-from-pydantic-v1-to-pydantic-v2` (partly: when v1 support was deprecated and dropped): `deployment-and-upgrades/versions-and-upgrades.md`; `how-to/index`, `general`: not yet |
| Reference (24) | `reference/index`, `fastapi`, `parameters`, `status`, `uploadfile`, `exceptions`, `dependencies`, `apirouter`, `background`, `request`, `websockets`, `httpconnection`, `response`, `responses`, `sse`, `middleware`, `openapi/index`, `openapi/docs`, `openapi/models`, `security/index`, `encoders`, `staticfiles`, `templating`, `testclient` | `dependencies`: `dependencies/dependency-options.md`; `parameters`: `request-flow/parameters-and-openapi.md`; `security/index`: `security/security-utilities.md`; `middleware` (CORS): `security/cors.md`; `exceptions`: `request-flow/error-handling.md`; `apirouter`: `applications/project-structure.md`; `testclient`: `applications/testing.md`; the rest: read the API reference |
| Resources (8) | `resources/index`, `fastapi-people`, `help-fastapi`, `contributing`, `translations`, `project-generation`, `external-links`, `newsletter` | — |
| About (5) | `about/index`, `alternatives`, `history-design-future`, `benchmarks`, `management` | `alternatives` (what FastAPI adds on top of Starlette): `request-flow/request-lifecycle.md`; `benchmarks` (the docs' notes on reading benchmarks): `deployment-and-upgrades/versions-and-upgrades.md`; the rest: — |
| Release Notes (1) | `release-notes` | `deployment-and-upgrades/versions-and-upgrades.md`; the per-feature version history in `dependencies/dependency-options.md` and `dependencies/yield-dependencies-and-scopes.md` |

All paths in the last column are relative to `knowledge/fastapi/`.

## Lookup notes
- The group sizes add up to 154: 2 + 3 + 17 + 7 + 4 + 6 + 5 + 12 + 10 + 4 + 11 + 4 + 7 + 3 + 9 + 12 + 24 + 8 + 5 + 1 ✅[^nav]. By folder: 51 `tutorial/` pages, 36 `advanced/`, 9 `deployment/`, 12 `how-to/`, 24 `reference/` ✅[^nav].
- The nav groups have empty titles in `mkdocs.yml` (`- "":`) ✅[^nav], so this map names them by folder; search the site by page name.
- Server-Sent Events (`tutorial/server-sent-events`) and the `reference/sse` page describe `fastapi.sse.EventSourceResponse`, which `async-and-lifecycle/websockets-and-streaming.md` covers with its lab run; JSON Lines streaming (`tutorial/stream-json-lines`) is not covered in `async-and-lifecycle/`; it is in `responses-and-forms/custom-responses-and-static-content.md`.

## Takeaways
- Learn stages 1 to 3 before writing a service: most FastAPI bugs in this knowledge base come from route order, `yield` cleanup timing or a blocking call inside `async def`.
- When a page shows "not yet", read the official page; do not infer behaviour from a neighbouring topic.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [docs/en/mkdocs.yml at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/docs/en/mkdocs.yml) — FastAPI, 2026. Rank 1. Backs: the 154 nav entries, their nesting, the empty group titles, the count per folder. [^nav]

## Related
- `fastapi/index.md` — the topic index.
- `fastapi/best-practices.md` — the practices that follow from the covered docs.
- `fastapi/lab-setup.md` — running the examples.

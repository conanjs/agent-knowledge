# Plan: FastAPI OpenAPI customization and integrations (run 8 of 8, T-pkpnc2)

Date: 2026-12-16. Run folder: `research/fastapi/openapi-and-integrations-2026-12-16/`. A lean run: V asked for "just enough to collect and conclude", so `CAP: 3` and at most about 60 claims.

## Question
What do the official FastAPI 0.168.1 pages not yet covered by this knowledge base say about customizing the OpenAPI schema and the docs UIs, and about integrating FastAPI with other systems, and what does the source at tag 0.168.1 confirm: app metadata and tags, `openapi_url`/`docs_url`, extending OpenAPI with `get_openapi`, separate input and output schemas, Swagger UI parameters and self-hosted docs assets, OpenAPI callbacks and webhooks, generating clients and `operation_id`, custom `Request` and `APIRoute` classes, mounting WSGI apps, GraphQL, OpenTelemetry, serving a frontend, and debugging?

## Sub-questions per profile
- **taxonomy** — Name and define: OpenAPI metadata (`title`, `summary`, `version`, `openapi_tags`, `license_info`, `contact`), `get_openapi`, `app.openapi_schema`, `separate_input_output_schemas`, `swagger_ui_parameters`, `get_swagger_ui_html`, `callbacks=`, `app.webhooks`, `generate_unique_id_function`, `route_class` / custom `APIRoute`, `WSGIMiddleware`, the GraphQL libraries the docs list, the OpenTelemetry instrumentation the docs describe. Must find: the official how-to and advanced pages for each.
- **ground-truth** — Exact behaviour at 0.168.1: when the schema is generated and cached, what overriding `app.openapi` must do, what `separate_input_output_schemas=False` changes, which Swagger UI parameters are set by default, how self-hosted assets are wired, what callbacks and webhooks add to the schema, how the default operation id and the generated-client method names are built, how `WSGIMiddleware` is imported now (`a2wsgi` or Starlette), what the OpenTelemetry page installs and instruments. Must find: the FastAPI source at tag 0.168.1 and the official pages.
- **practitioner** — How the official pages recommend using them: tag metadata and docstrings, `generate_unique_id_function` for clean client names, the client generators the docs name, running under a debugger with `uvicorn.run`, serving a frontend (static files vs a separate server). Must find: the official pages.
- **pitfall** — What goes wrong: the OpenAPI schema cached before a change, a custom `openapi()` that forgets the cache, docs UIs that need a CDN (offline or CSP), duplicate operation ids, WSGI apps blocking the thread pool, GraphQL libraries no longer maintained, conditional OpenAPI as security by obscurity. Must find: the official pages' warnings, release notes, maintainer answers.

## Out of scope (and where it lives)
- Parameters, the default 422 entries, `openapi_url=None`: `knowledge/fastapi/request-flow/parameters-and-openapi.md` (link).
- `root_path` and proxies: `knowledge/fastapi/deployment-and-upgrades/behind-a-proxy.md`. Static files and templates: run 7.
- Pydantic v1 migration: `knowledge/fastapi/deployment-and-upgrades/versions-and-upgrades.md`.

## Settings
- `topic: fastapi/openapi-and-integrations` (the folder exists with an empty subtopic index).
- `MODE: full-verified`; `CAP: 3` sources per profile.
- Seeds: taxonomy `https://fastapi.tiangolo.com/tutorial/metadata/`; ground-truth `https://fastapi.tiangolo.com/how-to/extending-openapi/`, `https://fastapi.tiangolo.com/how-to/separate-openapi-schemas/`; practitioner `https://fastapi.tiangolo.com/advanced/generate-clients/`; pitfall `https://fastapi.tiangolo.com/advanced/wsgi/`. Fallback: `docs/en/docs/...` in fastapi/fastapi at tag 0.168.1.
- Versions to pin in `applies-to`: FastAPI 0.168.1, Starlette 1.10.0.
- Keep the doc to about 60 claims; open behaviour claims go to the report's "For the lab:" line.
- Feeds typed docs: customizing-openapi-and-docs (how-to), callbacks-webhooks-and-clients (concept), integrations (reference).

## Token estimate
- 4 workers at about 100k each (CAP 3): about 400k.
- Judge: about 60 claims at 2,600 tokens, about 160k per round; 1 to 2 rounds.
- Orchestrator: about 150k. Total about 0.7M to 0.9M.

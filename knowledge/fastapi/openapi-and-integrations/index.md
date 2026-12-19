---
schema: topic-index/v1
kind: subtopic
topic: fastapi/openapi-and-integrations
last-updated: 2026-12-17
---

# FastAPI OpenAPI customization and integrations

FastAPI 0.168.1's OpenAPI and docs-page customization (metadata and tags, docs URLs, Swagger UI settings, extending the schema with `get_openapi()` and its cache, separate input and output schemas, self-hosted docs files, conditional OpenAPI), operation IDs (identifiers) and generated clients, callbacks and webhooks, custom request and route classes, and the integration pages for WSGI (Web Server Gateway Interface) apps, GraphQL and OpenTelemetry. Left out for want of a saved source: debugging under `uvicorn.run` and serving a frontend (for `StaticFiles` and `app.frontend()` see `responses-and-forms/custom-responses-and-static-content.md`). Not covered here: parameters and the 422 entries in the schema (`request-flow/parameters-and-openapi.md`), proxies and `root_path` (`deployment-and-upgrades/behind-a-proxy.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [customizing-openapi-and-docs.md](customizing-openapi-and-docs.md) | how-to | Metadata and tags, docs URLs, `swagger_ui_parameters`, a replacement `app.openapi` with `get_openapi()` and clearing its cache, separate schemas, self-hosted docs files, turning docs off per environment | verified |
| [callbacks-webhooks-and-clients.md](callbacks-webhooks-and-clients.md) | concept | How operation IDs become client method names, `generate_unique_id_function`, callbacks and webhooks as documentation-only path operations, separate schemas and SDKs | verified |
| [integrations.md](integrations.md) | reference | Custom `Request` and `APIRoute` classes, WSGI apps with `a2wsgi`, GraphQL libraries, OpenTelemetry settings and environment variables | verified |
| [openapi-and-integrations-deep-dive.md](openapi-and-integrations-deep-dive.md) | deep-dive | The full investigation: generation and cache, every customization entry point, worked examples, pitfalls and misconceptions | verified |

## References
- [FastAPI how-to: extending OpenAPI](https://fastapi.tiangolo.com/how-to/extending-openapi/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

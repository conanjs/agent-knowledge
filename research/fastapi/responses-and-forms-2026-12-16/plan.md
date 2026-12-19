# Plan: FastAPI responses, forms and files (run 7 of 8, T-pkpnc2)

Date: 2026-12-16. Run folder: `research/fastapi/responses-and-forms-2026-12-16/`. A lean run: V asked for "just enough to collect and conclude", so `CAP: 3` and at most about 60 claims.

## Question
What do the official FastAPI 0.168.1 pages not yet covered by this knowledge base say about the response surface and the remaining request inputs, and what does the source at tag 0.168.1 confirm: status codes, headers and cookies (in and out), path operation configuration, `jsonable_encoder`, extra data types and examples, forms and file uploads, additional status codes and additional responses, custom responses beyond streaming, static files, templates and JSON Lines streaming?

## Sub-questions per profile
- **taxonomy** — Name and define: `status_code=`, `fastapi.status`, `Header`, `Cookie`, header and cookie parameter models, `Form`, form models, `File`, `UploadFile`, `bytes` uploads, `jsonable_encoder`, `Response` parameter (temporal response), `responses=` (additional responses), `JSONResponse`/`HTMLResponse`/`PlainTextResponse`/`RedirectResponse`/`FileResponse`, `StaticFiles`, `Jinja2Templates`, JSON Lines (`application/jsonl`), `openapi_examples`. Must find: the official tutorial and advanced pages for each.
- **ground-truth** — Exact behaviour at 0.168.1: how `Header` converts underscores and handles duplicates, `convert_underscores`; cookie and header parameter models with `extra="forbid"`; `UploadFile` attributes and methods, spooled file size, `bytes` vs `UploadFile`; forms and JSON bodies in one operation; setting headers, cookies and status through a `Response` parameter vs returning a `Response`; `additional-status-codes` returning `JSONResponse` and what OpenAPI then shows; `response_class` defaults; how `StaticFiles` is mounted and what `name=` does; `Jinja2Templates.TemplateResponse` arguments and `url_for`; JSON Lines streaming. Must find: the FastAPI and Starlette source at the pinned tags and the matching official pages.
- **practitioner** — How the official pages recommend using them: which status code constants, `path-operation-configuration` (`tags`, `summary`, `description`, docstrings, `response_description`, `deprecated`), `path-operation-advanced-configuration` (`operation_id`, `include_in_schema`, `openapi_extra`), `dataclasses` in place of models, using the `Request` object directly. Must find: the official pages.
- **pitfall** — What goes wrong: `python-multipart` missing, forms and JSON body in one request, reading an `UploadFile` twice or leaving it unclosed, headers with underscores dropped by proxies, a returned `Response` skipping the response model and validation, additional status codes missing from OpenAPI, `StaticFiles` mounted on `/` shadowing routes, `jsonable_encoder` returning JSON-compatible data rather than a string. Must find: the official pages' warnings, release notes, maintainer answers.

## Out of scope (and where it lives)
- Response models, `extra-models`, `body-updates`, 422 shapes: `knowledge/fastapi/request-flow/`.
- `StreamingResponse`, `FileResponse` for streaming, server-sent events: `knowledge/fastapi/async-and-lifecycle/websockets-and-streaming.md`.
- `python-multipart` as an install requirement: `knowledge/fastapi/request-flow/parameters-and-openapi.md` (link).
- OpenAPI customization and integrations: run 8.

## Settings
- `topic: fastapi/responses-and-forms` (the folder exists with an empty subtopic index).
- `MODE: full-verified`; `CAP: 3` sources per profile.
- Seeds: taxonomy `https://fastapi.tiangolo.com/tutorial/response-status-code/`; ground-truth `https://fastapi.tiangolo.com/tutorial/request-files/`, `https://fastapi.tiangolo.com/advanced/response-cookies/`; practitioner `https://fastapi.tiangolo.com/tutorial/path-operation-configuration/`; pitfall `https://fastapi.tiangolo.com/advanced/additional-status-codes/`. Fallback: `docs/en/docs/...` in fastapi/fastapi at tag 0.168.1.
- Versions to pin in `applies-to`: FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, python-multipart 0.0.34.
- Keep the doc to about 60 claims; open behaviour claims go to the report's "For the lab:" line.
- Feeds typed docs: status-codes-headers-and-cookies (reference), forms-and-files (how-to), custom-responses-and-static-content (concept).

## Token estimate
- 4 workers at about 100k each (CAP 3): about 400k.
- Judge: about 60 claims at 2,600 tokens, about 160k per round; 1 to 2 rounds.
- Orchestrator: about 150k. Total about 0.7M to 0.9M.

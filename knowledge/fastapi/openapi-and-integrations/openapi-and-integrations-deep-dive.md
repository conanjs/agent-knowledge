---
schema: deep-dive/v1
topic: fastapi/openapi-and-integrations
status: verified
applies-to: ["FastAPI 0.168.1", "OpenAPI 3.1.0", "swagger-ui-dist 5 (jsDelivr)", "redoc 2 (jsDelivr)", "a2wsgi"]
last-updated: 2026-12-17
last-verified: 2026-12-17
synthesized-into:
  - { path: fastapi/openapi-and-integrations/customizing-openapi-and-docs.md, on: 2026-12-17 }
  - { path: fastapi/openapi-and-integrations/callbacks-webhooks-and-clients.md, on: 2026-12-17 }
  - { path: fastapi/openapi-and-integrations/integrations.md, on: 2026-12-17 }
tags: [fastapi, openapi, swagger-ui, redoc, get-openapi, openapi-schema, separate-input-output-schemas, callbacks, webhooks, operation-id, generate-unique-id-function, sdk-generation, apiroute, route-class, wsgi, a2wsgi, graphql, strawberry, opentelemetry]
ranked-sources: true
---

# Customizing FastAPI's OpenAPI schema and docs UIs, and integrating other systems

## Summary
**TL;DR:** FastAPI builds one OpenAPI document from the app's routes in `app.openapi()`, stores it in `app.openapi_schema`, serves it at `/openapi.json` and points Swagger UI (`/docs`) and ReDoc (`/redoc`) at it. You customize the result at three levels: constructor arguments (metadata, tags, URLs, `swagger_ui_parameters`, `separate_input_output_schemas`, `generate_unique_id_function`), a replacement `app.openapi` built on `get_openapi()`, or your own docs routes that call `get_swagger_ui_html()` with self-hosted assets. Callbacks and webhooks are documentation-only path operations. WSGI apps mount through `a2wsgi`, GraphQL comes from an ASGI library (Strawberry is recommended), and OpenTelemetry is configured through the `telemetry` dict.
**Use this when:** you change what `/openapi.json`, `/docs` or `/redoc` show; generate a client SDK and want clean method names; document an outgoing callback or webhook; serve the docs offline; wrap request handling in a custom `Request` or `APIRoute` class; mount Flask or Django; add GraphQL; or send traces, metrics and logs to a monitoring service.
**Depth:** the schema's generation and cache, every customization entry point and its default at 0.168.1, one worked example each for callbacks, client names, custom routes and WSGI, and the misconceptions the official pages and maintainers correct. Not covered: debugging under `uvicorn.run` and serving a frontend (no saved source in this run), parameters and the 422 entries in the schema, and `root_path` behind a proxy (see Related).

## 1. Mental model

**The problem.** The API docs are generated, not written: a FastAPI application has an `.openapi()` method that is expected to return the OpenAPI schema, and a path operation for `/openapi.json` (or whatever `openapi_url` is set to) returns the JSON of that method's result ✅[^extending]. Anything you want the docs, or a client generator, to see differently has to change that generated document.

**The thesis.** Every customization here is one of three kinds: settings that the default generator reads, a replacement for the generator itself (`app.openapi`), or a replacement for the HTML page that displays the result (`get_swagger_ui_html`). The integrations (WSGI, GraphQL, OpenTelemetry) sit beside the schema, not in it.

**Analogy.** Think of a restaurant menu printed from the kitchen's recipe cards. The recipe cards are the routes, `app.openapi()` is the printer, `app.openapi_schema` is the printed copy kept at the door, and Swagger UI and ReDoc are two display stands. You can change the menu's heading (metadata), reprint with your own layout (`get_openapi`), or bring your own display stand (self-hosted docs). A callback is a page describing a dish the *customer* must cook for you: it is on the menu, but the kitchen never cooks it.

**Scope.** FastAPI generates OpenAPI 3.1 specifications, so any client generator used on them must support that version ✅[^clients].

## 2. Concept architecture

- **App metadata.** `title`, `summary` (a short summary, available since OpenAPI 3.1.0 and FastAPI 0.99.0) and `version` (the version of your own application, not of OpenAPI, for example `2.5.0`) are fields used in the OpenAPI specification and the automatic API docs UIs ✅[^metadata].
- **Tag metadata.** `openapi_tags` takes a list with one dictionary per tag; each dictionary's required `name` is the same tag name you use in the `tags` parameter of path operations and `APIRouter`s ✅[^metadata].
- **URLs.** The schema is served at `/openapi.json`, Swagger UI at `/docs` and ReDoc at `/redoc`; `openapi_url`, `docs_url` and `redoc_url` change them, and `None` disables each ✅[^metadata].
- **The generator.** `fastapi.openapi.utils.get_openapi()` builds the schema from `routes`, taken from `app.routes`, which FastAPI uses to collect the registered path operations, including those from included routers ✅[^extending].
- **Input and output schemas.** With Pydantic v2 the generated OpenAPI can hold two JSON Schemas for the same model, one for input and one for output, depending on whether it has default values ✅[^separate].
- **Operation IDs.** A path operation's `operation_id` is generated automatically by default, and the generation is customized with `generate_unique_id_function` on `FastAPI` ✅[^app-src]. That function takes an `APIRoute`, outputs a string, and is used for the operation ID and for the names of any needed custom models ✅[^clients].
- **Callbacks and webhooks.** Callbacks are path operations used only for OpenAPI documentation; they are not used directly ✅[^app-src]. Webhooks are similar to callbacks but do not depend on specific path operations, and `app.webhooks` is an `APIRouter` whose path operations are used just for documenting them ✅[^app-src].
- **Request and route classes.** A subclass of `fastapi.routing.APIRoute` overrides `get_route_handler()`, which returns the function that receives a request and returns a response ✅[^custom-route].
- **Integrations.** `WSGIMiddleware` from `a2wsgi` wraps a WSGI application ✅[^wsgi]; because FastAPI is based on ASGI, any GraphQL library also compatible with ASGI can be integrated ✅[^graphql]; and OpenTelemetry is configured with the `telemetry` dictionary on `FastAPI()`, which uses global providers by default; omitted options keep their defaults ✅[^app-src].

## 3. How it works

### 3.1 From routes to `/openapi.json` and `/docs`

1. A request to the `openapi_url` returns the JSON of `.openapi()` (§1). The docs say the default `.openapi()` checks `.openapi_schema` and returns it when it has contents, and otherwise generates the schema with `get_openapi()` ✅[^extending]; the 0.168.1 code adds a routes-version check (§6.1). The built-in method passes the app's webhooks router routes, `openapi_tags`, `servers`, `separate_input_output_schemas` and `openapi_external_docs` to `get_openapi()` ✅[^app-src].
2. The Swagger UI route is added only when both `openapi_url` and `docs_url` are set; it calls `get_swagger_ui_html()` with the app's `swagger_ui_parameters` and the title `<title> - Swagger UI` ✅[^app-src].
3. `get_swagger_ui_html()` copies the default parameters and updates the copy with the given `swagger_ui_parameters`, so a key you pass replaces that default and the other defaults stay ✅[^docs-src].

### 3.2 Replacing the generator

The documented override is a function that returns `app.openapi_schema` if it is set, and otherwise calls `get_openapi(... routes=app.routes)`, edits the result (the example adds `info["x-logo"]`), stores it in `app.openapi_schema` and returns it; the function is then assigned to `app.openapi` ✅[^extending].

### 3.3 Separate input and output schemas

A field with a default is always present in a response, so its JSON Schema marks it required for output and not required for input, and OpenAPI lists two schemas, `Item-Input` and `Item-Output` ✅[^separate]. With `separate_input_output_schemas=False` (added in FastAPI 0.102.0) there is one single schema, `Item`, with that field not required ✅[^separate].

### 3.4 Custom `Request` and `APIRoute`

In the gzip example, `GzipRequest` overrides `body()` and decompresses the body only when the `Content-Encoding` header contains `gzip`, caching the result in `_body`; `GzipRoute` overrides `get_route_handler()` to wrap the incoming request in a `GzipRequest`, and `app.router.route_class = GzipRoute` installs it ✅[^custom-route].

### 3.5 Mounting a WSGI app

You add `a2wsgi` to the project, import `WSGIMiddleware` from `a2wsgi`, wrap the WSGI app with it, and mount it under a path ✅[^wsgi].

## 4. Worked examples

### 4.1 Callback: documenting the request your API will send

The callback is declared as a path operation on a separate `APIRouter` with the path `"{$callback_url}/invoices/{$request.body.id}"` and `response_model=InvoiceEventReceived`; its function body is only `pass` ✅[^callbacks]. The real operation passes that router's routes: `@app.post("/invoices/", callbacks=invoices_callback_router.routes)` ✅[^callbacks].

- **Input:** a request to `https://yourapi.com/invoices/?callback_url=https://www.external.org/events` with a JSON body whose `id` is `"2expen51ve"`.
- **Output:** later, your API sends a callback request to `https://www.external.org/events/invoices/2expen51ve` ✅[^callbacks].
- **In the docs:** `/docs` shows a "Callbacks" section for the path operation ✅[^callbacks].

### 4.2 Client method names

With default operation IDs, a generated TypeScript client exposes methods such as `ItemsService.createItemItemsPost({name: "Plumbus", price: 5})`, because the generator uses the operation ID, which FastAPI builds from the function name, the path and the HTTP method so that it is unique ✅[^clients]. The page's fix uses the first tag and the function name ✅[^clients]:

```python
def custom_generate_unique_id(route: APIRoute):
    return f"{route.tags[0]}-{route.name}"

app = FastAPI(generate_unique_id_function=custom_generate_unique_id)
```

The client is generated with `npx @hey-api/openapi-ts -i http://localhost:8000/openapi.json -o src/client`, which writes a TypeScript SDK to `./src/client` ✅[^clients].

### 4.3 A timing header on one router

A `TimedRoute` sets `response.headers["X-Response-Time"]`; installed with the `route_class` parameter of an `APIRouter`, only the path operations under that router get the extra header ✅[^custom-route].

### 4.4 Flask under `/v1`

```python
from a2wsgi import WSGIMiddleware
...
app.mount("/v1", WSGIMiddleware(flask_app))
```

In the page's example the FastAPI app serves `/v2` itself, and the Flask app answers under `/v1` ✅[^wsgi].

### 4.5 Docs served without Internet access

Self-hosting could be useful, for example, when the app must keep working offline, without open Internet access, or in a local network ✅[^assets]. The steps: download `swagger-ui-bundle.js`, `swagger-ui.css` and `redoc.standalone.js` into `static/`, mount a `StaticFiles()` instance, disable the automatic docs by setting their URLs to `None`, and add your own docs path operations that pass `swagger_js_url` and `swagger_css_url` pointing at the files your app now serves ✅[^assets].

## 5. Reference & invariants

### 5.1 Defaults at 0.168.1

| Setting | Default |
|---|---|
| `openapi_url` | `/openapi.json`; `None` serves no schema and also disables `/docs` and `/redoc` ✅[^app-src] |
| `swagger_ui_default_parameters` | `dom_id: "#swagger-ui"`, `layout: "BaseLayout"`, `deepLinking: True`, `showExtensions: True`, `showCommonExtensions: True` ✅[^docs-src] |
| Swagger UI and ReDoc assets | jsDelivr: `swagger-ui-dist@5/swagger-ui-bundle.js`, `swagger-ui-dist@5/swagger-ui.css`, `redoc@2/bundles/redoc.standalone.js` ✅[^docs-src] |
| `separate_input_output_schemas` | `True` ✅[^app-src] |
| `telemetry` | providers `None`; `tracing`, `metrics`, `logs`, `operation_spans` `True`; `auto_configure` true only when `FASTAPI_OTEL_AUTO_CONFIGURE` is `"true"` in any case; `exclude` `None`; your dict is merged over these ✅[^app-src] |

### 5.2 Rules

- `license_info`'s `name` is REQUIRED if a `license_info` is set ✅[^metadata].
- The order of the tag metadata dictionaries defines the order shown in the docs UI ✅[^metadata].
- A custom `operation_id` must be unique for the whole API ✅[^app-src]. If you change how operation IDs are generated, you have to ensure each one is unique in some other way, for example by giving every path operation a tag ✅[^clients].
- Pass the callback router's `.routes` to `callbacks=`, not the router itself ✅[^callbacks]. A callback path operation needs no code, because your app never calls it, and its path can contain an OpenAPI 3 expression using parts of the original request ✅[^callbacks].
- Import `WSGIMiddleware` from `a2wsgi`, not from the deprecated `fastapi.middleware.wsgi` (§6.5).
- `swagger_ui_parameters` is a dictionary passed to Swagger UI directly, given to `FastAPI()` or to `get_swagger_ui_html()` ✅[^swagger]. Syntax highlighting is on by default and is turned off with `syntaxHighlight` set to `False`; its theme uses the dotted key `"syntaxHighlight.theme"` ✅[^swagger].
- JavaScript-only settings such as presets are JavaScript objects, not strings, so they cannot be passed from Python code directly; to use them, override the whole Swagger UI path operation and write the JavaScript by hand ✅[^swagger].
- OpenTelemetry: the standard extras (`fastapi[standard]`) include the packages for sending telemetry ✅[^otel]. `FASTAPI_OTEL_AUTO_CONFIGURE=true` enables FastAPI's automatic exporter setup, `OTEL_SERVICE_NAME` identifies the app, and traces, metrics and logs go to `/v1/traces`, `/v1/metrics` and `/v1/logs` under `OTEL_EXPORTER_OTLP_ENDPOINT` ✅[^otel]. `operation_spans` set to `False` records only the HTTP request span ✅[^otel].
- GraphQL: the docs list Strawberry, Ariadne, Tartiflette (with Tartiflette ASGI) and Graphene (with starlette-graphene3), and recommend Strawberry because its design, based on type annotations, is closest to FastAPI's ✅[^graphql].
- Client generators the docs name: OpenAPI Generator for many languages, Hey API for TypeScript, and OpenAPI.Tools for more ✅[^clients].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 ⚖️ open conflict: is the schema generated only once?

- **Side A (docs and docstring, Rank 1):** the extending-OpenAPI page says the schema "will be generated only once, and then the same cached schema will be used for the next requests" ✅[^extending]; the `openapi()` docstring says the first call stores the result in `app.openapi_schema` and later calls return that same result ✅[^app-src].
- **Side B (code at the tag, Rank 1):** the method body regenerates the schema when `openapi_schema` is empty *or* when the router's routes version differs from the one recorded at the last generation, then records the new version ✅[^app-src].
- Neither governs here. The documented custom override (§3.2) has only the `app.openapi_schema` check. A lab run on 0.168.1 should settle it.

### 6.2 Misconception: "set `app.openapi_schema = None` and the docs update at runtime"

**False belief:** regenerating the schema at runtime updates `/docs`. **What is wrong:** the accepted answer to a question asked on FastAPI 0.115.12 says there is no official and supported way to do it, and that FastAPI caches the routes with their dependencies as well as `app.openapi_schema`, so regenerating the schema alone still uses the cached routes ✅[^disc13582]. **Harm:** the asker's regenerated schema had the changes, but `/docs` kept showing the old one ✅[^disc13582]. **Instead:** restart the app; the answer's workaround (add the endpoint again, set `app.openapi_schema = None`, regenerate, remove the old endpoint) is unofficial, may break in future versions, and changes made to an `APIRouter` after it is included have no effect ✅[^disc13582].

### 6.3 Misconception: "hiding the docs in production secures the API"

**False belief:** disabling the docs UIs in production protects the API. **What is wrong:** it adds no extra security: the path operations are still available where they are, and a security flaw in the code still exists; the page says it could be considered a form of security through obscurity ✅[^conditional]. **Harm:** it makes the API more difficult to understand and could make it more difficult to debug in production ✅[^conditional]. **Instead:** the page lists well-defined Pydantic models, permissions and roles through dependencies, storing only password hashes, well-known cryptographic tools, and OAuth2 scopes; if one environment really needs the docs off, read `openapi_url` from settings, and with `OPENAPI_URL` set to the empty string `/openapi.json`, `/docs` and `/redoc` return `404 Not Found` ✅[^conditional].

### 6.4 Misconception: "one function with several methods gets one operation ID per method"

**False belief:** `add_api_route(..., methods=["POST", "DELETE"])` gives each method its own operation ID. **What is wrong:** the reporter (FastAPI 0.75.0) found that `generate_unique_id()` uses `list(route.methods)[0].lower()` as the suffix, so both methods get the `_post` suffix and FastAPI issues a "UserWarning: Duplicate Operation ID" ✅[^issue13175]. **Harm:** the operation IDs are no longer unique, while OpenAPI requires each one to be unique across all path operations ✅[^clients]. **Instead:** a member quotes Sebastian's comment closing PR #4851: several methods for one function is not actually supported, and that the official way is the dedicated methods such as `app.post()` ✅[^issue13175].

### 6.5 Misconception: "`fastapi.middleware.wsgi` is the way to mount Flask or Django"

**False belief:** the `WSGIMiddleware` that FastAPI ships is still the recommended import. **What is wrong:** importing it from `fastapi.middleware.wsgi` was recommended previously but is now deprecated, and the page advises the `a2wsgi` package instead ✅[^wsgi]. **Harm:** the page states none beyond the deprecation. **Instead:** add `a2wsgi` and import `WSGIMiddleware` from it, with the same usage (§3.5).

### 6.6 Misconception: "Starlette's `GraphQLApp` is the GraphQL integration"

**False belief:** `GraphQLApp` is how FastAPI serves GraphQL. **What is wrong:** previous versions of Starlette included `GraphQLApp` for Graphene, and it was deprecated ✅[^graphql]. **Harm:** the page states none beyond the deprecation. **Instead:** code that used it can migrate to starlette-graphene3, which covers the same use case with an almost identical interface ✅[^graphql].

### 6.7 Trade-offs and edge cases

- **CDN by default.** The docs UIs load their JavaScript and CSS from a CDN by default ✅[^assets]; without Internet access they need the self-hosting recipe (§4.5).
- **Separate schemas vs existing SDKs.** Probably the main reason to turn separation off is existing autogenerated client code or SDKs that you do not want to update yet ✅[^separate].
- **Custom route class vs simpler tools.** The gzip `Request` is a toy example, and for real gzip support the page points to the provided `GzipMiddleware`; to read the body when validation fails, a custom `RequestValidationError` handler is probably a lot easier ✅[^custom-route].
- **Callbacks are not sent for you.** The callbacks page implements only the documentation; the actual callback is an HTTP request you make yourself, for example with HTTPX or Requests ✅[^callbacks].
- **OpenTelemetry and sub-applications.** OpenTelemetry uses global providers by default, so independent telemetry configuration for mounted sub-applications is not guaranteed ✅[^otel].

## References
- [Metadata and Docs URLs](https://fastapi.tiangolo.com/tutorial/metadata/) — FastAPI, living. Rank 1. Backs: metadata fields, tag metadata and order, `openapi_url`, `docs_url`, `redoc_url`. [^metadata]
- [Extending OpenAPI](https://fastapi.tiangolo.com/how-to/extending-openapi/) — FastAPI, living. Rank 1. Backs: `.openapi()`, `get_openapi`, the documented override and cache. [^extending]
- [Separate OpenAPI Schemas for Input and Output or Not](https://fastapi.tiangolo.com/how-to/separate-openapi-schemas/) — FastAPI, living. Rank 1. Backs: `Item-Input` / `Item-Output`, `separate_input_output_schemas=False`. [^separate]
- [fastapi/applications.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/applications.py) — FastAPI source, 2026. Rank 1. Backs: constructor defaults, `openapi()` body, docs routes, callbacks, webhooks, operation IDs, `telemetry`. [^app-src]
- [fastapi/openapi/docs.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/openapi/docs.py) — FastAPI source, 2026. Rank 1. Backs: Swagger UI defaults and merge, CDN asset URLs. [^docs-src]
- [Including WSGI - Flask, Django, others](https://fastapi.tiangolo.com/advanced/wsgi/) — FastAPI, living. Rank 1. Backs: `a2wsgi`, mounting Flask, the deprecated import. [^wsgi]
- [Generating SDKs](https://fastapi.tiangolo.com/advanced/generate-clients/) — FastAPI, living. Rank 1. Backs: generators, OpenAPI 3.1, operation IDs and client names, `generate_unique_id_function`. [^clients]
- [OpenAPI Callbacks](https://fastapi.tiangolo.com/advanced/openapi-callbacks/) — FastAPI, living. Rank 1. Backs: callback router, path expression, worked example. [^callbacks]
- [Custom Request and APIRoute class](https://fastapi.tiangolo.com/how-to/custom-request-and-route/) — FastAPI, living. Rank 1. Backs: `GzipRequest`, `GzipRoute`, `TimedRoute`, `route_class`. [^custom-route]
- [Configure Swagger UI (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/configure-swagger-ui.md) — FastAPI, 2026. Rank 1. Backs: `swagger_ui_parameters`, syntax highlighting, JavaScript-only settings. [^swagger]
- [Conditional OpenAPI (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/conditional-openapi.md) — FastAPI, 2026. Rank 1. Backs: hiding docs is not security, `OPENAPI_URL=` and 404. [^conditional]
- [Custom Docs UI Static Assets (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/custom-docs-ui-assets.md) — FastAPI, 2026. Rank 1. Backs: CDN default, self-hosting steps. [^assets]
- [GraphQL (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/graphql.md) — FastAPI, 2026. Rank 1. Backs: ASGI libraries, Strawberry, `GraphQLApp` deprecation. [^graphql]
- [OpenTelemetry](https://fastapi.tiangolo.com/advanced/opentelemetry/) — FastAPI, living. Rank 1. Backs: standard extras, OTLP variables, `operation_spans`, global providers. [^otel]
- [Regeneration OpenAPI schema without restarting FastAPI (#13582)](https://github.com/fastapi/fastapi/discussions/13582) — fastapi/fastapi discussion, 2025. Rank 6. Backs: no supported runtime regeneration, cached routes, unofficial workaround. [^disc13582]
- [Duplicated OperationID when adding route with multiple methods (#13175)](https://github.com/fastapi/fastapi/issues/13175) — fastapi/fastapi issue, 2025–2026. Rank 6. Backs: duplicate operation IDs for multi-method routes, maintainer position. [^issue13175]

## Related
- `knowledge/fastapi/request-flow/parameters-and-openapi.md` — parameters, the default 422 entries in the schema, `openapi_url=None`.
- `knowledge/fastapi/deployment-and-upgrades/behind-a-proxy.md` — `root_path`, `root_path_in_servers` and proxies.
- `knowledge/fastapi/deployment-and-upgrades/versions-and-upgrades.md` — Pydantic v1 migration and version pins.
- `knowledge/fastapi/applications/applications-deep-dive.md` — `APIRouter`, `include_router` and mounted sub-applications.
- `knowledge/fastapi/index.md` — the FastAPI topic.

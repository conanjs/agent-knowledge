---
schema: knowledge-doc/v1
type: how-to
topic: fastapi/openapi-and-integrations
status: verified
applies-to: ["FastAPI 0.168.1 (docs pages fetched 2026-12-16; source and docs source at tag 0.168.1)", "lab: Starlette 1.10.0, Python 3.12.7 and 3.15.3"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [fastapi, openapi, swagger-ui, redoc, metadata, openapi-tags, openapi-url, docs-url, swagger-ui-parameters, get-openapi, openapi-schema, cache, separate-input-output-schemas, self-hosting, static-files, conditional-openapi, how-to]
derived-from: [fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md]
ranked-sources: true
---

# Customize FastAPI's OpenAPI schema and docs pages

## Summary
**TL;DR:** FastAPI builds one OpenAPI schema from the app's routes with `app.openapi()`, serves it at `/openapi.json`, and the Swagger UI page at `/docs` and the ReDoc page at `/redoc` display it ✅[^extending][^metadata]. The docs offer three levels of change: constructor arguments (metadata, tags, URLs (web addresses), `swagger_ui_parameters`), a replacement `app.openapi` built on `get_openapi()` that edits the result, and your own docs routes that load the pages' files from wherever you choose ✅[^extending][^swagger][^assets]. This doc's advice is to reach for them in that order. A replacement `openapi()` that caches its result, as the docs' recipe does, keeps serving the old schema when a route is added later; see Troubleshooting.
**Use this when:** you set the API (application programming interface) title, version, description, license or tag descriptions; move or turn off `/openapi.json`, `/docs` or `/redoc`; change Swagger UI settings; add a vendor extension such as ReDoc's `x-logo`; keep one schema per model; or make the docs work without Internet access.
**Not this doc:** operation IDs (identifiers), callbacks, webhooks and generated clients → `fastapi/openapi-and-integrations/callbacks-webhooks-and-clients.md`; custom route classes, WSGI (Web Server Gateway Interface) apps, GraphQL and OpenTelemetry → `fastapi/openapi-and-integrations/integrations.md`; parameters and the 422 entries in the schema → `fastapi/request-flow/parameters-and-openapi.md`; `root_path` behind a proxy → `fastapi/deployment-and-upgrades/behind-a-proxy.md`.

## Goal & prerequisites
**End state:** `/openapi.json`, `/docs` and `/redoc` show your API's metadata, tag descriptions in the order you chose and your Swagger UI settings; optionally an edited schema, and docs pages that load without Internet access ✅[^metadata][^swagger][^assets].

**You need:**
- FastAPI 0.168.1. The `summary` field and the license `identifier` need OpenAPI 3.1.0 and FastAPI 0.99.0 or later ✅[^metadata]; `separate_input_output_schemas` needs FastAPI 0.102.0 or later ✅[^separate].
- For self-hosted docs: the three files `swagger-ui-bundle.js`, `swagger-ui.css` and `redoc.standalone.js` ✅[^assets].

**What the OpenAPI schema is.** OpenAPI is a standard, machine-readable description of an HTTP (Hypertext Transfer Protocol) API: its paths, parameters and bodies. A FastAPI app has an `.openapi()` method expected to return that schema, and the path operation at `/openapi.json` returns its result as JSON (JavaScript Object Notation) ✅[^extending]. Analogy: a restaurant menu printed from the kitchen's recipe cards. The routes are the recipe cards, `app.openapi()` is the printer, `app.openapi_schema` is the printed copy kept at the door, and Swagger UI and ReDoc are two display stands. Example: `get_openapi()` receives `routes` taken from `app.routes`, from which FastAPI collects the path operations, including those of included routers ✅[^extending].

**What a CDN is.** A CDN (content delivery network) is a set of servers that hand out static files such as JavaScript and CSS (Cascading Style Sheets) from a server near the client ✅[^assets]. Analogy: a chain of newsstands that all sell the same paper. Example: by default Swagger UI loads `https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js` ✅[^docs-src].

## Steps
1. **Set the app metadata** on the constructor. `title`, `summary`, `description` (Markdown allowed), `version` (your application's version, not OpenAPI's), `terms_of_service`, `contact` and `license_info` are used in the OpenAPI schema and the docs pages ✅[^metadata]:
   ```python
   from fastapi import FastAPI

   app = FastAPI(
       title="ChimichangApp",
       summary="Deadpool's favorite app. Nuff said.",
       description="ChimichangApp API helps you do awesome stuff.",
       version="0.0.1",
       license_info={"name": "Apache 2.0", "identifier": "Apache-2.0"},
   )
   ```
   `license_info` needs `name`; `identifier` (a license expression such as `Apache-2.0`) and `url` exclude each other ✅[^metadata].
2. **Describe the tags.** Pass `openapi_tags`, a list with one dictionary per tag; `name` is required and must equal the tag used in `tags=` on path operations and `APIRouter`s, and `description` and `externalDocs` are optional ✅[^metadata]:
   ```python
   tags_metadata = [
       {"name": "users", "description": "Operations with users. The **login** logic is also here."},
       {"name": "items", "description": "Manage items.",
        "externalDocs": {"description": "Items external docs", "url": "https://fastapi.tiangolo.com/"}},
   ]
   app = FastAPI(openapi_tags=tags_metadata)

   @app.get("/users/", tags=["users"])
   async def get_users():
       return [{"name": "Harry"}, {"name": "Ron"}]
   ```
   The list order is the order shown in the docs pages, so `users` comes before `items` here although it is later alphabetically; tags without metadata are allowed ✅[^metadata].
3. **Move or turn off the URLs.** `openapi_url` (default `/openapi.json`), `docs_url` (default `/docs`) and `redoc_url` (default `/redoc`) set the paths, and `None` turns each off ✅[^metadata][^app-src]. `openapi_url=None` also turns off both docs pages, because they need the schema ✅[^metadata][^app-src]:
   ```python
   app = FastAPI(docs_url="/documentation", redoc_url=None)
   ```
4. **Configure Swagger UI.** Pass `swagger_ui_parameters` to `FastAPI()` or to `get_swagger_ui_html()`; FastAPI converts the dictionary to JSON and passes it to Swagger UI directly ✅[^swagger]. Your keys replace the matching defaults and the other defaults stay ✅[^docs-src]:
   ```python
   app = FastAPI(swagger_ui_parameters={"syntaxHighlight": False, "deepLinking": False})
   ```
   `syntaxHighlight: False` turns syntax highlighting off, `"syntaxHighlight.theme"` (a key with a dot in it) picks its color theme, and `deepLinking: False` overrides one of FastAPI's defaults ✅[^swagger]. The defaults are `dom_id: "#swagger-ui"`, `layout: "BaseLayout"`, `deepLinking: True`, `showExtensions: True` and `showCommonExtensions: True` ✅[^docs-src].
5. **Edit the generated schema** by replacing `app.openapi` with a function built on `get_openapi()`, the recipe from the extending-OpenAPI page ✅[^extending]:
   ```python
   from fastapi import FastAPI
   from fastapi.openapi.utils import get_openapi

   app = FastAPI()

   @app.get("/items/")
   async def read_items():
       return [{"name": "Foo"}]

   def custom_openapi():
       if app.openapi_schema:                  # the cache: return the stored schema
           return app.openapi_schema
       openapi_schema = get_openapi(
           title="Custom title",
           version="2.5.0",
           summary="This is a very custom OpenAPI schema",
           description="Here's a longer description of the custom **OpenAPI** schema",
           routes=app.routes,
       )
       openapi_schema["info"]["x-logo"] = {
           "url": "https://fastapi.tiangolo.com/img/logo-margin/logo-teal.png"
       }
       app.openapi_schema = openapi_schema
       return app.openapi_schema

   app.openapi = custom_openapi
   ```
   `get_openapi()` takes `title`, `version`, `openapi_version` (default `3.1.0`), `summary`, `description` and `routes` ✅[^extending]. The built-in method also passes the webhooks router's routes, `openapi_tags`, `servers`, `separate_input_output_schemas` and `openapi_external_docs` ✅[^app-src]; the recipe passes none of them ✅[^extending], so add the ones your app sets.
6. **Optional: keep one schema per model.** With Pydantic v2, a model with a default value gets two schemas, `Item-Input` and `Item-Output`, because the field is optional on input but always present on output ✅[^separate]. `FastAPI(separate_input_output_schemas=False)` gives one schema, `Item`, with the field not required ✅[^separate]. When to choose it: `fastapi/openapi-and-integrations/callbacks-webhooks-and-clients.md` (Trade-offs).
7. **Self-host the docs files: download them.** Save `swagger-ui-bundle.js`, `swagger-ui.css` and `redoc.standalone.js` into a `static/` folder next to the `app` package ✅[^assets]. Their default addresses are `swagger-ui-dist@5` and `redoc@2` on jsDelivr ✅[^docs-src].
8. **Serve the folder** by mounting a `StaticFiles()` instance ✅[^assets]:
   ```python
   from fastapi.staticfiles import StaticFiles

   app = FastAPI(docs_url=None, redoc_url=None)      # step 9
   app.mount("/static", StaticFiles(directory="static"), name="static")
   ```
9. **Turn off the automatic docs pages** with `docs_url=None` and `redoc_url=None`, because they load their files from the CDN ✅[^assets].
10. **Add your own docs routes** that pass your files' URLs. `get_swagger_ui_html()` takes `openapi_url` (use `app.openapi_url`), `title`, `oauth2_redirect_url` (use `app.swagger_ui_oauth2_redirect_url`), `swagger_js_url` and `swagger_css_url` ✅[^assets]; `get_redoc_html()` takes `openapi_url`, `title` and `redoc_js_url` ✅[^docs-src]. The OAuth2 (Open Authorization 2.0) redirect route helps Swagger UI come back after signing in with an OAuth2 provider ✅[^assets]; the built-in one returns `get_swagger_ui_oauth2_redirect_html()` and its default path is `/docs/oauth2-redirect` ✅[^app-src]. The code below assembles those arguments:
    ```python
    from fastapi.openapi.docs import (
        get_redoc_html, get_swagger_ui_html, get_swagger_ui_oauth2_redirect_html,
    )

    @app.get("/docs", include_in_schema=False)
    async def custom_swagger_ui_html():
        return get_swagger_ui_html(
            openapi_url=app.openapi_url,
            title=app.title + " - Swagger UI",
            oauth2_redirect_url=app.swagger_ui_oauth2_redirect_url,
            swagger_js_url="/static/swagger-ui-bundle.js",
            swagger_css_url="/static/swagger-ui.css",
        )

    @app.get(app.swagger_ui_oauth2_redirect_url, include_in_schema=False)
    async def swagger_ui_redirect():
        return get_swagger_ui_oauth2_redirect_html()

    @app.get("/redoc", include_in_schema=False)
    async def redoc_html():
        return get_redoc_html(
            openapi_url=app.openapi_url,
            title=app.title + " - ReDoc",
            redoc_js_url="/static/redoc.standalone.js",
        )
    ```
11. **Optional: turn the docs off in one environment.** Read `openapi_url` from Pydantic settings with the default `"/openapi.json"` and pass it to `FastAPI()`; starting the app with `OPENAPI_URL=` (an empty string) turns off the schema and both docs pages ✅[^conditional]:
    ```sh
    OPENAPI_URL= uvicorn main:app
    ```
    Read Troubleshooting first: this does not secure the API.

## Verify
- **Metadata and tags:** open `/docs`; it shows the title, description, license and tag descriptions, with the tags in the list's order ✅[^metadata].
- **Edited schema:** open `/redoc`; with step 5 it shows the custom logo from `x-logo` ✅[^extending].
- **Static files:** `curl http://127.0.0.1:8000/static/redoc.standalone.js` returns a very long JavaScript file that can start with `/*! For license information please see redoc.standalone.js.LICENSE.txt */` ✅[^assets].
- **Offline docs:** disconnect the network and reload `/docs`; the docs still load and you can still use them ✅[^assets].
- **Docs turned off (step 11):** `curl http://127.0.0.1:8000/docs` returns `404 Not Found` with `{"detail": "Not Found"}`, and so do `/openapi.json` and `/redoc` ✅[^conditional].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A route added after the first request answers 200 but is missing from `/openapi.json` | A replacement `openapi()` built like step 5 returns `app.openapi_schema` whenever it is set ✅[^extending]. In the lab, with that recipe, `/b` added after `/openapi.json` had been served answered 200, while the next `/openapi.json` still listed only `/a` ✅[^lab] | Add routes before the first request, or clear the cache with `app.openapi_schema = None`. Read from the recipe's code on the page: its only check is `if app.openapi_schema:`, so after the reset the next call runs `get_openapi(routes=app.routes)` again ✅[^extending]. The accepted answer in discussion #13582 uses the same reset ✅[^disc13582]. The lab did not run the reset |
| `/docs` still shows the old schema after you regenerated it at runtime | Reported on FastAPI 0.115.12: the answer says there is no official, supported way to regenerate at runtime, and that FastAPI also caches routes with their dependencies ✅[^disc13582]. The asker's own `custom_openapi` also returned `app.openapi_schema` once it was set ✅[^disc13582] | Restart the app: the answer keeps runtime patching for when restarting is truly not an option; its workaround is unofficial and may break, and changes made to an `APIRouter` after it was included have no effect ✅[^disc13582]. On 0.168.1 the built-in `openapi()` did list a route added at runtime (lab `p20`, `p28`) ✅[^lab]; changing an existing route or an included router was not tested |
| The docs pages are blank without Internet access, or a country or network blocks the CDN | Swagger UI and ReDoc load their JavaScript and CSS from a CDN by default ✅[^assets] | Self-host the files (steps 7–10), or point `swagger_js_url` and `swagger_css_url` at another CDN, which can help where some URLs are restricted ✅[^assets] |
| A self-hosted docs page still requests something from the Internet | `get_redoc_html()` loads Google Fonts by default (`with_google_fonts=True`), and both pages default their favicon to `https://fastapi.tiangolo.com/img/favicon.png` ✅[^docs-src] | Pass `with_google_fonts=False` and a local `redoc_favicon_url` or `swagger_favicon_url` |
| A Swagger UI setting such as `presets` or a JavaScript function has no effect from Python | It is a JavaScript-only object, not a string, so it cannot be passed from Python code ✅[^swagger] | Override the whole Swagger UI path operation and write the JavaScript yourself ✅[^swagger] |
| Tag descriptions, servers or webhooks vanish after replacing `app.openapi` | The recipe calls `get_openapi()` with only title, version, summary, description and routes ✅[^extending] | Pass `tags=app.openapi_tags`, `webhooks=app.webhooks.routes`, `servers=app.servers` and the other arguments the built-in method passes ✅[^app-src] |
| `/docs` and `/redoc` return 404 after `openapi_url=None` | Turning off the schema turns off the pages that use it ✅[^metadata] | Keep `openapi_url` and set only `docs_url` or `redoc_url` to `None` ✅[^metadata] |
| The docs were turned off in production to protect the API | Hiding the docs adds no security: the path operations stay reachable and any flaw stays; the page says it could be considered security through obscurity, and it makes the API harder to use and to debug in production ✅[^conditional] | Secure the API itself: well-defined Pydantic models, permissions and roles through dependencies, only password hashes, well-known cryptographic tools, OAuth2 scopes ✅[^conditional] |

**Docs versus code: is the schema generated only once?** The documented sides disagree, and the lab settles it for 0.168.1.
- **The docs.** The extending-OpenAPI page says the default `.openapi()` returns `.openapi_schema` when it has contents ✅[^extending], and its "Cache the OpenAPI schema" section, written for the custom recipe, says the schema is generated only once and then reused ✅[^extending]. The `openapi()` docstring says the first call stores the result in `app.openapi_schema` and later calls return it ✅[^app-src].
- **The code.** The body of the built-in `openapi()` at 0.168.1 regenerates when `openapi_schema` is empty or when the router's routes version differs from the one recorded at the last generation ✅[^app-src].
- **The lab.** With the built-in method, a route added after `/openapi.json` had been served appeared in the next `/openapi.json`: `['/a']` before, `['/a', '/b']` after (`p28`, Windows, Python 3.12.7); in the lab image a route `/late` added the same way was listed too (`p20`, Python 3.15.3) ✅[^lab]. With the docs' recipe the next `/openapi.json` still listed `['/a']`, while `GET /b` answered 200 (`p28`) ✅[^lab].
- **The rule.** For the built-in method the code governs: it rebuilds when the routes version has changed since the last build, and adding a route did that in the lab. The "generated only once" sentence holds for the docs' recipe. Read against the body at 0.168.1, the docstring does not mention the routes-version check, so it describes the method only while no route is added. A replacement `openapi()` that caches must be cleared with `app.openapi_schema = None` (first Troubleshooting row) if routes are added after the first request; that reset comes from reading the recipe's code and discussion #13582, and the lab did not run it.

## Rollback
1. Delete the `app.openapi = custom_openapi` line; the built-in method generates the schema again.
2. Remove `docs_url=None` and `redoc_url=None` and your own docs routes; the CDN-backed pages come back.
3. Remove the `/static` mount if nothing else uses it.

## Takeaways
- Prefer constructor arguments (`openapi_tags`, `swagger_ui_parameters`, `separate_input_output_schemas`) to a replacement `app.openapi`; replace it only to edit the generated result.
- A replacement `openapi()` that caches must be cleared (`app.openapi_schema = None`) whenever routes are added after the first request. [rule-candidate]
- In a replacement `openapi()`, pass the same arguments the built-in method passes (`tags`, `webhooks`, `servers` …), or the schema loses them.
- Self-host the three docs files when the app must work offline; also turn off Google Fonts for ReDoc.
- Never treat hiding `/docs` as a security control. [rule-candidate]

## Verification status
- Verified: 65 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16; probe `p20` in the lab image (Python 3.15.3) and `p28` on the Windows host (Python 3.12.7), both FastAPI 0.168.1 and Starlette 1.10.0, outputs under `out/`. [^lab]
- [Metadata and Docs URLs](https://fastapi.tiangolo.com/tutorial/metadata/) — FastAPI, living. Rank 1. Backs: metadata fields, `license_info`, tag metadata and order, `openapi_url`, `docs_url`, `redoc_url`. [^metadata]
- [Extending OpenAPI](https://fastapi.tiangolo.com/how-to/extending-openapi/) — FastAPI, living. Rank 1. Backs: `.openapi()` and `/openapi.json`, `get_openapi()` parameters, the recipe and its cache, the `x-logo` check. [^extending]
- [Separate OpenAPI Schemas for Input and Output or Not](https://fastapi.tiangolo.com/how-to/separate-openapi-schemas/) — FastAPI, living. Rank 1. Backs: `Item-Input` and `Item-Output`, `separate_input_output_schemas=False`, FastAPI 0.102.0. [^separate]
- [fastapi/applications.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/applications.py) — FastAPI source, 2026. Rank 1. Backs: URL defaults, the `openapi()` docstring and body, the arguments the built-in method passes, the docs routes and the OAuth2 redirect. [^app-src]
- [fastapi/openapi/docs.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/openapi/docs.py) — FastAPI source, 2026. Rank 1. Backs: Swagger UI defaults and merge, CDN URLs, `get_redoc_html()` parameters, Google Fonts and favicon defaults. [^docs-src]
- [Configure Swagger UI (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/configure-swagger-ui.md) — FastAPI, 2026. Rank 1. Backs: `swagger_ui_parameters`, syntax highlighting and theme, `deepLinking`, JavaScript-only settings. [^swagger]
- [Conditional OpenAPI (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/conditional-openapi.md) — FastAPI, 2026. Rank 1. Backs: `openapi_url` from settings, `OPENAPI_URL=` and the 404, hiding docs is not security. [^conditional]
- [Custom Docs UI Static Assets (docs source at 0.168.1)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/how-to/custom-docs-ui-assets.md) — FastAPI, 2026. Rank 1. Backs: CDN default, another CDN, self-hosting steps, the OAuth2 redirect helper, the checks. [^assets]
- [Regeneration OpenAPI schema without restarting FastAPI (#13582)](https://github.com/fastapi/fastapi/discussions/13582) — fastapi/fastapi discussion, 2025. Rank 6. Backs: no supported runtime regeneration on 0.115.12, cached routes, the asker's caching function, the unofficial workaround. [^disc13582]
- `fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/openapi-and-integrations/openapi-and-integrations-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/openapi-and-integrations/callbacks-webhooks-and-clients.md` — operation IDs, callbacks, webhooks, separate schemas and generated clients.
- `fastapi/openapi-and-integrations/integrations.md` — custom route classes, WSGI, GraphQL and OpenTelemetry.
- `fastapi/request-flow/parameters-and-openapi.md` — parameters and the default 422 entries in the schema.
- `fastapi/deployment-and-upgrades/behind-a-proxy.md` — `root_path` and the schema's `servers` behind a proxy.
- `fastapi/responses-and-forms/custom-responses-and-static-content.md` — `StaticFiles` in general.

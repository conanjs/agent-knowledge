---
schema: knowledge-doc/v1
type: reference
topic: fastapi/request-flow
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, parameters, path, query, header, cookie, body, form, file, python-multipart, annotated, openapi, json-schema, swagger-ui, redoc]
derived-from: [fastapi/request-flow/request-flow-deep-dive.md]
ranked-sources: true
---

# FastAPI parameters and OpenAPI: lookup tables

## Summary
**TL;DR:** FastAPI decides each parameter's source once, from the signature: a name in the path is a path parameter, an `UploadFile` is a file, a non-scalar type such as a Pydantic model is the body, and any other scalar is a query parameter, unless a marker (`Path`, `Query`, `Header`, `Cookie`, `Body`, `Form`, `File`) says otherwise ✅[^fa-deps]. A default value, not `X | None`, makes a parameter optional ✅[^fa-body][^fa-query]; a path parameter is the exception and stays required (Required or optional, below). The same declarations feed the OpenAPI schema at `/openapi.json`, which drives Swagger UI at `/docs` and ReDoc at `/redoc` ✅[^fa-first][^fa-app].
**Use this when:** you need the rule that decides where a parameter is read from, whether it is required, what a marker's media type is, what `python-multipart` is needed for, or what FastAPI puts into the generated OpenAPI schema by default.
**Not this doc:** how values are validated and how errors look → `fastapi/request-flow/validation-and-serialization.md`; `Depends` parameters → `fastapi/dependencies/dependency-injection.md`.

## Scope
FastAPI 0.168.1's parameter analysis (`fastapi/dependencies/utils.py`), its parameter markers (`fastapi/params.py`), the FastAPI tutorial pages on query parameters, request bodies and path operation configuration, and the app settings that serve the OpenAPI schema and the docs pages. Behaviour marked as lab was observed with Pydantic 2.14.4 on Python 3.15.3. "OpenAPI" is the standard FastAPI uses to describe the whole API; "JSON Schema" is the standard it uses inside OpenAPI to describe the data sent and received ✅[^fa-first].

## Catalog
### Where a parameter is read from
Decided at declaration, for a parameter with no marker and no `Depends` ✅[^fa-deps]:

| The parameter is… | Source | Example |
|---|---|---|
| Named in the path | path ✅[^fa-deps] | `item_id` in `@app.get("/items/{item_id}")` |
| Annotated `UploadFile` or a sequence of `UploadFile` | file ✅[^fa-deps] | `file: UploadFile` |
| Annotated with a non-scalar type | body ✅[^fa-deps] | `item: Item` (a Pydantic model) |
| Anything else | query ✅[^fa-deps] | `q: str \| None = None` |
| Annotated `Request`, `WebSocket`, `HTTPConnection`, `Response`, `BackgroundTasks` or `SecurityScopes` | injected by FastAPI, not read from the request ✅[^fa-deps] | `request: Request` |
| A `list` query parameter | needs an explicit `Query`, or it is read as the body ✅[^fa-query] | `q: Annotated[list[str] \| None, Query()] = None` |

### Parameter markers (`fastapi/params.py`)
| Marker | Subclass of | Location or default media type |
|---|---|---|
| `Path` | `Param` (a Pydantic `FieldInfo`) | `path` ✅[^fa-params] |
| `Query` | `Param` | `query` ✅[^fa-params] |
| `Header` | `Param` | `header` ✅[^fa-params]; with `convert_underscores` and no alias, `_` becomes `-` in the header name ✅[^fa-deps] |
| `Cookie` | `Param` | `cookie` ✅[^fa-params] |
| `Body` | `FieldInfo` | `application/json`, with an `embed` option ✅[^fa-params] |
| `Form` | `Body` | `application/x-www-form-urlencoded` ✅[^fa-params] |
| `File` | `Form` | `multipart/form-data` ✅[^fa-params] |

### Required or optional
| Declaration | Result |
|---|---|
| A parameter or model field with no default | Required ✅[^fa-body] |
| `q: str \| None` with no default | Still required ✅[^fa-query] |
| `q: str \| None = None` | Optional; FastAPI reads that from the default, not from the annotation ✅[^fa-body] |
| `q: Annotated[str \| None, Query(max_length=50)] = None` | Optional, with extra validation ✅[^fa-query] |
| `q: Annotated[str, Query(default="rick")] = "morty"` | Not allowed: the default goes on the parameter ✅[^fa-query]; the code asserts it ✅[^fa-deps] |
| A path parameter with its marker in `Annotated` and a default | Assertion `Path parameters cannot have default values` ✅[^fa-deps] |
| A path parameter with no marker and a default (`pid: int = 5`) | In the lab: `required: true` in OpenAPI, and `GET /p/` returned 404 ✅[^lab] |
| A path parameter's type | Must be one of the supported scalar types ✅[^fa-deps] |

### Forms, files and `python-multipart`
| Item | Fact |
|---|---|
| Declaring a `Form` (or `File`) parameter | Runs a check that the multipart parser is installed ✅[^fa-deps]; `File` is a subclass of `Form` ✅[^fa-params] |
| Missing `python-multipart` | In the lab: FastAPI logged `Form data requires "python-multipart" to be installed.` with `pip install python-multipart`, then raised `RuntimeError` when the route was defined ✅[^lab] |
| Reading a form body | The route calls `request.form()` instead of parsing JSON ✅[^fa-routing] |

### OpenAPI and docs settings on `FastAPI()`
| Setting | Default | Effect |
|---|---|---|
| `openapi_url` | `"/openapi.json"` ✅[^fa-app] | `None` serves no schema and also turns off `/docs` and `/redoc` ✅[^fa-app] |
| `docs_url` | `/docs` (Swagger UI) ✅[^fa-app] | `None` turns it off; the route is added only when `openapi_url` and `docs_url` are both set ✅[^fa-app] |
| `redoc_url` | `/redoc` (ReDoc) ✅[^fa-app] | `None` turns it off ✅[^fa-app] |
| `openapi_version` | `"3.1.0"` ✅[^fa-app] | The OpenAPI version written into the schema ✅[^fa-app] |
| `title`, `version` | — | Must be non-empty when `openapi_url` is set (assertions) ✅[^fa-app] |

### What ends up in the schema
| Item | Fact |
|---|---|
| Data models | FastAPI takes Pydantic's JSON Schema for each model and puts it in OpenAPI ✅[^fa-alt] |
| `response_model` or return type | Adds a JSON Schema for the response to the path operation ✅[^fa-resp] |
| `status_code` on the decorator | Used in the response and added to the schema ✅[^fa-opcfg] |
| Success response description | OpenAPI requires one per path operation; FastAPI generates it when `response_description` is not given ✅[^fa-opcfg] (wording: see Lookup notes) |
| Validation error response | In the lab, each operation with parameters or a body got a `422` entry described `Validation Error`, referencing the `HTTPValidationError` schema ✅[^lab] |
| A query parameter with `include_in_schema=False` | Left out of the schema and the docs pages ✅[^fa-query] |
| When the schema is built | `app.openapi()` builds it when none is stored or when the routes changed since, and keeps it in `app.openapi_schema` ✅[^fa-app] |

## Lookup notes
- **The tutorial's short form of the source rule.** Declared in the path → path parameter; a singular type (`int`, `float`, `str`, `bool`…) → query parameter; a Pydantic model → request body ✅[^fa-body]. Its example `update_item(item_id: int, item: Item, q: str | None = None)` on `PUT /items/{item_id}` reads one parameter from each source, and a body of `{"name": "Foo", "price": 45.2}` is valid because `Item`'s `description` and `tax` default to `None` ✅[^fa-body].
- **Marker arguments and embedding.** `Path()`, `Body()`, `Header()` and `Cookie()` accept the same arguments as `Query()` ✅[^fa-query]. Body parameters are embedded under their names (one key each in the JSON object) when there is more than one body parameter, when a field sets `embed`, or when a single `Form` field is not a Pydantic model ✅[^fa-deps].
- **"Successful response" or "Successful Response".** The Path Operation Configuration page at 0.168.1 says FastAPI generates "Successful response" ✅[^fa-opcfg] (Rank 1). In the lab the generated description was `Successful Response`, with a capital R ✅[^lab]. Match on the lab value only for 0.168.1, or compare case-insensitively.
- **A default does not make a path parameter optional.** The analysis code skips the default check for a path parameter without a marker ✅[^fa-deps], yet in the lab such a parameter stayed required and the path without it returned 404 ✅[^lab].
- **The schema is not frozen after the first request.** The `openapi()` docstring says the first call stores the result and later calls return it ✅[^fa-app]; the code also rebuilds it when the routes changed ✅[^fa-app]. In the lab, a route added after `/openapi.json` had been served appeared in the next `/openapi.json` and answered 200 ✅[^lab].
- **`None` in a query string is a string.** `?q=None` and `?q=null` send `"None"` and `"null"`, and `?q=` sends an empty string ✅[^fa-query].
- **`Annotated` needs FastAPI 0.95.0 or later**; the docs say to upgrade to at least 0.95.1 before using it, and recommend it for new code whenever possible ✅[^fa-query].
- **A body on `GET`** is supported but discouraged: Swagger UI does not document it, and proxies might not support it ✅[^fa-body].

## Takeaways
- Declare every parameter with `Annotated[..., Marker(...)]` and put the default on the parameter itself. [rule-candidate]
- Give a query, header, cookie or body parameter `= None` (or another default) to make it optional; `X | None` alone keeps it required, and a path parameter stays required whatever its default. [rule-candidate]
- Add `python-multipart` to the dependencies of any app with a `Form` or `File` parameter; without it the route fails at definition.
- Set `openapi_url=None` to hide the schema and both docs pages in one setting.

## Verification status
- Verified: 62 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [First Steps](https://fastapi.tiangolo.com/tutorial/first-steps/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: OpenAPI and JSON Schema, the docs pages. [^fa-first]
- [Alternatives, Inspiration and Comparisons](https://fastapi.tiangolo.com/alternatives/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: Pydantic's JSON Schema in OpenAPI. [^fa-alt]
- [Request Body](https://fastapi.tiangolo.com/tutorial/body/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: the source rule, required and optional by default, a body on `GET`. [^fa-body]
- [Response Model - Return Type](https://fastapi.tiangolo.com/tutorial/response-model/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: the response schema in OpenAPI. [^fa-resp]
- [Query Parameters and String Validations (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/query-params-str-validations.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: `Annotated`, required versus `None`, `list` query parameters, shared marker arguments, `include_in_schema`. [^fa-query]
- [Path Operation Configuration (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/path-operation-configuration.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: `status_code` in the schema, the generated response description. [^fa-opcfg]
- [fastapi/params.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/params.py) — FastAPI, 2026. Rank 1. Backs: the marker classes and their defaults. [^fa-params]
- [fastapi/dependencies/utils.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: the source decision, special annotations, header aliases, embedding, the default assertions, the multipart check. [^fa-deps]
- [fastapi/routing.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: reading a form body. [^fa-routing]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: the OpenAPI and docs settings, building and rebuilding the schema. [^fa-app]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probe `p20`. [^lab]
- `fastapi/request-flow/request-flow-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/request-flow/request-flow-deep-dive.md` — the full investigation, with the docs' mixed path, body and query example.
- `fastapi/request-flow/validation-and-serialization.md` — what happens to each value once its source is known.
- `fastapi/request-flow/request-lifecycle.md` — when the signature is read and when values are validated.
- `fastapi/dependencies/dependency-injection.md` — parameters declared with `Depends`.
- `python/typing/type-hints-and-generics.md` — `Annotated`, unions and the other hints FastAPI reads.
- `operations/config-at-startup.md` — configuration such as `openapi_url` per environment.

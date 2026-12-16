---
schema: deep-dive/v1
topic: fastapi/responses-and-forms
status: verified
applies-to: ["FastAPI 0.168.1"]
last-verified: 2026-12-17
last-updated: 2026-12-17
synthesized-into:
  - { path: fastapi/responses-and-forms/status-codes-headers-and-cookies.md, on: 2026-12-17 }
  - { path: fastapi/responses-and-forms/forms-and-files.md, on: 2026-12-17 }
  - { path: fastapi/responses-and-forms/custom-responses-and-static-content.md, on: 2026-12-17 }
tags: [fastapi, starlette, status-code, headers, cookies, forms, file-upload, uploadfile, python-multipart, jsonable-encoder, custom-response, additional-responses, static-files, templates, jinja2, json-lines]
ranked-sources: true
---

# FastAPI responses, forms and files

## Summary
**TL;DR:** By default FastAPI puts what a path operation returns inside a `JSONResponse`, with the default status code or the one set on the path operation ✅[^fa-addstatus]. A `Response` you return yourself is passed on as is, with no data conversion through Pydantic models ✅[^fa-direct], and extra status codes returned that way are left out of the OpenAPI schema unless you document them with Additional Responses ✅[^fa-addstatus]. Forms and file uploads need `python-multipart`, and `UploadFile` keeps a file in memory only up to a size limit, then on disk ✅[^fa-forms][^fa-files].
**Use this when:** you set a status code, a header or a cookie on a response; read headers, cookies, forms or uploaded files; return a `Response` subclass yourself; document extra responses; serve static files or Jinja2 templates; or stream JSON Lines.
**Depth:** the official FastAPI pages and the `fastapi/datastructures.py` source at tag 0.168.1 for: status codes, response classes, the `Response` parameter, headers and cookies in and out, header, cookie and form models, `File` and `UploadFile`, `jsonable_encoder`, `responses=`, `StaticFiles`, `Jinja2Templates`, path operation configuration and JSON Lines. Response models, validation and 422 bodies live in `fastapi/request-flow/`; streaming and server-sent events in `fastapi/async-and-lifecycle/websockets-and-streaming.md`.

## 1. Mental model

**The problem.** A web handler has two jobs that pull apart: produce the data, and decide how the reply looks on the wire (status code, headers, cookies, media type) and how it is documented. FastAPI splits them: the decorator declares the reply, the function returns the data.

**Analogy.** The decorator is the shipping label, the return value is what goes in the box, and FastAPI packs it. A `Response` you build yourself is a box you sealed: FastAPI ships it without opening it, so nothing inside is checked or listed on the label.

**The thesis, in the sources' words.**
- `status_code`, like the other path operation configuration parameters, is passed to the decorator, not to the path operation function ✅[^fa-status][^fa-poc].
- On the way in, a header must be declared with `Header`, or it is read as a query parameter ✅[^fa-header]; a file body must be declared with `File`, or it is read as a query or JSON body parameter ✅[^fa-files].

**Scope.** FastAPI 0.168.1 only. "OpenAPI" below means the machine-readable API description FastAPI generates, which the `/docs` page displays.

## 2. Concept architecture

### Response side
| Part | What it is |
|---|---|
| `status_code=` and `fastapi.status` | `status_code` takes a number or an `IntEnum` such as Python's `http.HTTPStatus`; `fastapi.status` holds named constants such as `status.HTTP_201_CREATED` and is `starlette.status`, provided as a convenience ✅[^fa-status] |
| `Response` | The main class all other responses inherit from; takes `content` (`str` or `bytes`), `status_code` (`int`), `headers` (a `dict` of strings) and `media_type` (a `str`). `fastapi.responses` is `starlette.responses` ✅[^fa-custom] |
| `JSONResponse`, `HTMLResponse`, `PlainTextResponse` | `JSONResponse` returns `application/json` and is the default response used in FastAPI; the other two take text or bytes and return an HTML or plain-text response ✅[^fa-custom] |
| `RedirectResponse`, `FileResponse` | An HTTP redirect with status 307 (Temporary Redirect) by default; a file streamed asynchronously, which takes `path` instead of `content` ✅[^fa-custom] |
| `Response` parameter | A "temporary response" object declared as a function parameter, on which you set cookies and headers ✅[^fa-cookies][^fa-rheaders] |
| `responses=` | A `dict` whose keys are status codes and whose values are `dict`s describing each response, each of which may hold a `model` ✅[^fa-addresp] |
| JSON Lines | One JSON object per line, sent with content type `application/jsonl` ✅[^fa-jsonl] |

### Request side
| Part | What it is |
|---|---|
| Header and cookie parameter models | A Pydantic model whose fields are headers or cookies, supported since FastAPI 0.115.0 ✅[^fa-hmodels][^fa-cmodels] |
| Form models | A Pydantic model whose fields are form fields, supported since FastAPI 0.113.0 ✅[^fa-forms] |
| `UploadFile` | Has `filename`, `content_type` and `file` (a `SpooledTemporaryFile`) ✅[^fa-files]; at tag 0.168.1 it subclasses Starlette's `UploadFile` ✅[^fa-ds] |

### Serving content
| Part | What it is |
|---|---|
| `StaticFiles` | Serves files when "mounted" at a path; a mount is a completely independent application, unlike an `APIRouter`, and the main app's OpenAPI and docs include nothing from it ✅[^fa-static] |

## 3. How it works

### The return value, step by step
1. **With a response model or return type,** FastAPI uses neither `jsonable_encoder` nor the `JSONResponse` class ✅[^fa-direct].
2. **Without a response model,** FastAPI converts the data with `jsonable_encoder` and puts it in a `JSONResponse` ✅[^fa-custom].
3. **With a `Response` parameter,** FastAPI takes the cookies, headers and status code from that temporary response and puts them in the final response, which holds the value you returned, filtered by any `response_model`; the parameter may also be declared in dependencies ✅[^fa-cookies].
4. **With a returned `Response`,** the data is not converted, even if you declare a `response_model`, and the media type is not documented in OpenAPI ✅[^fa-custom].

### Reading headers
- `Header` converts underscores in parameter names to hyphens "to extract and document the headers"; headers are case-insensitive, so snake_case names work; `Header(convert_underscores=False)` turns the conversion off ✅[^fa-header].
- A header parameter typed as a list receives every value of a header sent more than once, as a Python list ✅[^fa-header].

### Reading forms and files
- Form data without files is encoded as `application/x-www-form-urlencoded`; with files it is `multipart/form-data` ✅[^fa-files].
- `UploadFile`'s async methods `write`, `read`, `seek` and `close` call the matching methods of the internal `SpooledTemporaryFile`, and FastAPI runs them in a threadpool and awaits them ✅[^fa-files].

### Streaming JSON Lines
- A path operation streams JSON Lines by using `yield` instead of `return`; with a declared return type such as `AsyncIterable[Item]`, FastAPI uses it to validate, document, filter and serialize the data, and with none it converts each item with `jsonable_encoder` ✅[^fa-jsonl].

### Rendering a template
- Import `Jinja2Templates`, create a reusable `templates` object, declare a `Request` parameter, and return `templates.TemplateResponse` with the template name, the request and a context `dict` ✅[^fa-tpl].

## 4. Worked examples

### 4.1 An upsert that answers 200 or 201
The official example returns the stored item when `item_id` exists, and otherwise creates it and returns `JSONResponse(status_code=status.HTTP_201_CREATED, content=item)` ✅[^fa-addstatus]:

```python
@app.put("/items/{item_id}")
async def upsert_item(
    item_id: str,
    name: Annotated[str | None, Body()] = None,
    size: Annotated[int | None, Body()] = None,
):
    if item_id in items:
        item = items[item_id]
        item["name"] = name
        item["size"] = size
        return item
    else:
        item = {"name": name, "size": size}
        items[item_id] = item
        return JSONResponse(status_code=status.HTTP_201_CREATED, content=item)
```

### 4.2 Headers and cookies, two ways
- Temporary response: `def get_headers(response: Response):` sets `response.headers["X-Cat-Dog"] = "alone in the world"` and returns `{"message": "Hello World"}`; a returned response instead takes `JSONResponse(content=content, headers=headers)` ✅[^fa-rheaders].
- A cookie is set with `response.set_cookie(key="fakesession", value="fake-cookie-session-value")` on a `JSONResponse` before returning it ✅[^fa-cookies].

### 4.3 A header sent twice
With `x_token: Annotated[list[str] | None, Header()] = None`, a request carrying `X-Token: foo` and then `X-Token: bar` gets, on the official page, `{"X-Token values": ["bar", "foo"]}` ✅[^fa-header].

### 4.4 Extra fields rejected by `extra="forbid"`
- A header `tool: plumbus` sent to a header model gets `"type": "extra_forbidden"`, `"loc": ["header", "tool"]`, `"msg": "Extra inputs are not permitted"`; an extra cookie `santa_tracker` gets `"loc": ["cookie", "santa_tracker"]` with the same type and message ✅[^fa-hmodels][^fa-cmodels].
- An undeclared form field `extra` sent to a form model gets `"loc": ["body", "extra"]` ✅[^fa-forms].

### 4.5 A template with a stylesheet
```python
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

@app.get("/items/{id}", response_class=HTMLResponse)
async def read_item(request: Request, id: str):
    return templates.TemplateResponse(
        request=request, name="item.html", context={"id": id}
    )
```
The template links `{{ url_for('static', path='/styles.css') }}` and `{{ url_for('read_item', id=id) }}`, and the CSS file is then served at `/static/styles.css` ✅[^fa-tpl-live][^fa-tpl].

## 5. Reference & invariants

### Rules
- Install `python-multipart` to receive uploaded files and to use forms ✅[^fa-files][^fa-forms] (see `fastapi/request-flow/parameters-and-openapi.md`).
- You can declare several `File` and `Form` parameters, but not `Body` fields expected as JSON in the same path operation ✅[^fa-files].
- When you return a response directly, you have to make sure the data is of the correct type (JSON-compatible for a `JSONResponse`) and that you are not sending data a `response_model` should have filtered ✅[^fa-cookies].
- For responses declared in `responses=`, you have to return a `Response` such as `JSONResponse` directly, with your status code and content ✅[^fa-addresp].
- Custom headers a browser client must read need to be added to the CORS (Cross-Origin Resource Sharing) configuration with `expose_headers` ✅[^fa-rheaders] (see `fastapi/security/cors.md`).

### Values and options
| Item | Value |
|---|---|
| `response_description` | OpenAPI requires a response description per path operation; without one FastAPI generates "Successful response" ✅[^fa-poc] |
| `deprecated`, `tags`, docstring | `deprecated=True` marks a path operation deprecated without removing it; `tags` takes a list of `str` (an `Enum` is suggested for big applications); the description may live in the docstring, as Markdown ✅[^fa-poc] |
| `default_response_class` | On `FastAPI` or `APIRouter`, sets the response class used by default ✅[^fa-custom] |
| `FileResponse` | `media_type` inferred from the filename or path when unset; `filename` goes into `Content-Disposition`; adds `Content-Length`, `Last-Modified` and `ETag` headers ✅[^fa-custom] |
| Additional response media type | Same as the main response class (default `application/json`) unless set explicitly in `responses` ✅[^fa-addresp] |
| `extra` setting scope | A model's `extra` setting applies to all header parameters, all cookie parameters and all form fields of the request, including those declared in other models or dependencies ✅[^fa-hmodels][^fa-cmodels][^fa-forms] |
| `StaticFiles` mount | `directory=` is the folder holding the files; `name=` is a name FastAPI uses internally ✅[^fa-static] |
| `TemplateResponse` | Before FastAPI 0.108.0 (Starlette 0.29.0) the template `name` was the first parameter; `response_class=HTMLResponse` lets the docs UI know the response is HTML ✅[^fa-tpl] |
| JSON Lines | Added in FastAPI 0.134.0 ✅[^fa-jsonl] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: "extra status codes I return show up in the API docs"
False. Status codes and responses you return directly are not included in the OpenAPI schema, because FastAPI cannot know beforehand what you will return ✅[^fa-addstatus]. What holds instead: declare them in `responses=`, which puts them in the OpenAPI schema and the API docs ✅[^fa-addresp]. Harm: the API docs omit those responses, and the returned data is not serialized with a model ✅[^fa-addstatus].

### Misconception: "`jsonable_encoder` returns a JSON string"
False. It does not return a `str` holding JSON; it returns a Python standard data structure such as a `dict` whose values are JSON-compatible and which `json.dumps()` can encode; in the page's example it turns a Pydantic model into a `dict` and a `datetime` into a `str` ✅[^fa-enc]. What to do instead: use it to convert data before passing it to a `JSONResponse` ✅[^fa-direct], or call `json.dumps()` on its result when you need text. The page states no further harm.

### Misconception: "`responses=` makes FastAPI send that response"
False. Responses declared there go into the OpenAPI schema; you still have to return a `Response` such as `JSONResponse` directly, and for an `image/png` response a `FileResponse` ✅[^fa-addresp]. Harm: the declaration alone changes only the schema and the docs; the page names no other effect.

### Misconception: "a declared `response_model` still filters a `Response` I return"
False. A returned `Response` is not converted "even if you declare a `response_model`" ✅[^fa-custom]. Harm: you may send data that a `response_model` should have filtered out ✅[^fa-cookies]. What to do instead: set headers, cookies and status on a `Response` parameter, which keeps `response_model` filtering ✅[^fa-cookies].

### Misconception: "a form or upload can carry a JSON body too"
False. A path operation with `File` and `Form` parameters cannot also declare `Body` fields expected as JSON, because the body is `multipart/form-data`, not `application/json` ✅[^fa-files]. Harm, as one user reported on FastAPI 0.78.0: sending a payload together with `UploadFile` parameters gave a 422 error "Expected UploadFile, received: <class 'str'>" ✅[^gh-8435]. The accepted answer, by a community member, says "This is not a limitation of FastAPI, it's part of the HTTP protocol" ✅[^gh-8435].

### Trade-offs and edge cases
- **`bytes` versus `UploadFile`:** a `bytes` parameter holds the whole file in memory, which works well for small files; `UploadFile` keeps it in memory only up to a maximum size limit, then on disk ✅[^fa-files].
- **Speed:** a response model normally performs much better than returning a `JSONResponse` directly, because Pydantic serializes the data in Rust ✅[^fa-direct].
- **`convert_underscores=False`:** some HTTP proxies and servers disallow headers with underscores ✅[^fa-header].
- **Cookies in `/docs`:** the docs UI runs in JavaScript, so the cookies are not sent and you see an error as if you gave no value ✅[^fa-cmodels].
- **Absolute `url_for()` URLs:** `.path` drops the scheme, host, query and fragment for same-site links; behind a proxy, configure forwarded headers and `root_path` ✅[^fa-tpl] (see `fastapi/deployment-and-upgrades/behind-a-proxy.md`).

## References
- [Response Status Code](https://fastapi.tiangolo.com/tutorial/response-status-code/) — FastAPI, living. Rank 1. Backs: §1, §2 status code. [^fa-status]
- [Custom Response - HTML, Stream, File, others](https://fastapi.tiangolo.com/advanced/custom-response/) — FastAPI, living. Rank 1. Backs: §1, §2 response classes, §3, §5 values, §6. [^fa-custom]
- [Request Files](https://fastapi.tiangolo.com/tutorial/request-files/) — FastAPI, living. Rank 1. Backs: Summary, §1, §2, §3 forms and files, §5 rules, §6. [^fa-files]
- [Stream JSON Lines (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/stream-json-lines.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §2, §3, §5 JSON Lines. [^fa-jsonl]
- [Response Cookies](https://fastapi.tiangolo.com/advanced/response-cookies/) — FastAPI, living. Rank 1. Backs: §2, §3 `Response` parameter, §4.2, §5 rules, §6. [^fa-cookies]
- [Header Parameter Models](https://fastapi.tiangolo.com/tutorial/header-param-models/) — FastAPI, living. Rank 1. Backs: §2, §4.4, §5 values. [^fa-hmodels]
- [fastapi/datastructures.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/datastructures.py) — FastAPI, 2026. Rank 1. Backs: §2 `UploadFile`. [^fa-ds]
- [Header Parameters](https://fastapi.tiangolo.com/tutorial/header-params/) — FastAPI, living. Rank 1. Backs: §1, §3 headers, §4.3, §6. [^fa-header]
- [Response Headers](https://fastapi.tiangolo.com/advanced/response-headers/) — FastAPI, living. Rank 1. Backs: §2, §4.2, §5 CORS rule. [^fa-rheaders]
- [Cookie Parameter Models (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/cookie-param-models.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §2, §4.4, §5 values, §6 docs UI. [^fa-cmodels]
- [Path Operation Configuration](https://fastapi.tiangolo.com/tutorial/path-operation-configuration/) — FastAPI, living. Rank 1. Backs: §1, §5 values. [^fa-poc]
- [Form Models](https://fastapi.tiangolo.com/tutorial/request-form-models/) — FastAPI, living. Rank 1. Backs: Summary, §2, §4.4, §5. [^fa-forms]
- [Templates (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/advanced/templates.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §3 templates, §4.5, §5 values, §6. [^fa-tpl]
- [Templates](https://fastapi.tiangolo.com/advanced/templates/) — FastAPI, living. Rank 1. Backs: §4.5 code. [^fa-tpl-live]
- [Static Files (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/static-files.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §2 serving content, §5 values. [^fa-static]
- [Additional Status Codes](https://fastapi.tiangolo.com/advanced/additional-status-codes/) — FastAPI, living. Rank 1. Backs: Summary, §4.1, §6. [^fa-addstatus]
- [Return a Response Directly](https://fastapi.tiangolo.com/advanced/response-directly/) — FastAPI, living. Rank 1. Backs: Summary, §3, §6. [^fa-direct]
- [Additional Responses in OpenAPI (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/advanced/additional-responses.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §2 `responses=`, §5, §6. [^fa-addresp]
- [JSON Compatible Encoder (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/encoder.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §6 misconception. [^fa-enc]
- [Fastapi UploadFile with a payload (Discussion #8435)](https://github.com/fastapi/fastapi/discussions/8435) — fastapi/fastapi discussions, 2022. Rank 6. Backs: §6 form plus JSON. [^gh-8435]

## Related
- `fastapi/responses-and-forms/index.md` — this subtopic.
- `fastapi/request-flow/request-flow-deep-dive.md` — response models, validation and 422 bodies.
- `fastapi/request-flow/parameters-and-openapi.md` — parameter markers, media types and the `python-multipart` requirement.
- `fastapi/async-and-lifecycle/websockets-and-streaming.md` — `StreamingResponse`, file streaming and server-sent events.
- `fastapi/security/cors.md` — `CORSMiddleware` options, including `expose_headers`.
- `fastapi/deployment-and-upgrades/behind-a-proxy.md` — forwarded headers and `root_path`.

---
schema: knowledge-doc/v1
type: concept
topic: fastapi/responses-and-forms
status: verified
applies-to: ["FastAPI 0.168.1 (docs pages fetched 2026-12-16; docs source at tag 0.168.1)"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [fastapi, starlette, response, jsonresponse, htmlresponse, fileresponse, redirectresponse, response-class, default-response-class, additional-responses, jsonable-encoder, static-files, templates, jinja2, json-lines]
derived-from: [fastapi/responses-and-forms/responses-and-forms-deep-dive.md]
ranked-sources: true
---

# How FastAPI turns a return value into a response: response classes, `responses=`, static files and templates

## Summary
**TL;DR:** What a path operation returns is serialized by Pydantic when a response model or return type is declared, and otherwise converted with `jsonable_encoder` and put in a `JSONResponse` ✅[^fa-direct][^fa-custom]. A `Response` you return yourself skips all of that: no conversion, no filtering, and no OpenAPI documentation of its media type unless `response_class` on the decorator documents it ✅[^fa-custom]. `responses=` only documents extra responses; your code still returns them ✅[^fa-addresp]. `StaticFiles` is a separate mounted application and `Jinja2Templates` renders HTML (HyperText Markup Language) pages ✅[^fa-static][^fa-tpl].
**Use this when:** you return HTML, plain text, a file, a redirect or XML (Extensible Markup Language); set `response_class` or `default_response_class`; document a 404 or a second media type with `responses=`; convert data with `jsonable_encoder`; serve a static folder or Jinja2 templates; or stream JSON (JavaScript Object Notation) Lines.
**Not this doc:** setting status codes, headers and cookies → `fastapi/responses-and-forms/status-codes-headers-and-cookies.md`; response models and validation → `fastapi/request-flow/validation-and-serialization.md`; `StreamingResponse` and server-sent events → `fastapi/async-and-lifecycle/websockets-and-streaming.md`.

## Problem
Returning a `Response` object yourself, for example a `JSONResponse` to send a 201, looks harmless, yet FastAPI then passes it on without converting or validating it, even if a `response_model` is declared, and leaves it out of the OpenAPI schema ✅[^fa-direct][^fa-custom][^fa-addstatus]. A Pydantic model cannot go straight into a `JSONResponse`: it must first become a `dict` whose values, such as a `datetime` or a `UUID` (universally unique identifier), are converted to JSON-compatible types ✅[^fa-direct]. And declaring a 404 in `responses=` does not make FastAPI send one ✅[^fa-addresp].

## Mental model
**Analogy:** the decorator is the shipping label, the return value is what goes in the box, and FastAPI packs and checks the box. A `Response` you build yourself is a box you sealed: FastAPI ships it unopened, so nothing in it is checked, and the label says nothing about it unless you also write `response_class` on the label. "OpenAPI" is the machine-readable description of an API (application programming interface) that FastAPI builds from those labels; the `/docs` page shows it.

**Artifact:** the same app, three ways to answer.
```python
from fastapi import FastAPI
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel

app = FastAPI()

class Item(BaseModel):
    name: str

@app.get("/items/{name}")
async def read_item(name: str) -> Item:                # FastAPI packs: validated, filtered, documented
    return Item(name=name)

@app.get("/page", response_class=HTMLResponse)
async def page():                                      # sealed box, but labelled text/html in OpenAPI
    return HTMLResponse("<h1>Look ma! HTML!</h1>")

@app.put("/raw")
async def raw():                                       # sealed box, no label: 201 not in OpenAPI
    return JSONResponse(status_code=201, content={"name": "Portal Gun"})
```

## How it works
1. **Return type or response model.** FastAPI serializes the data to JSON bytes with Pydantic, on the Rust side, and returns a response with the JSON media type directly, using neither `jsonable_encoder` nor `JSONResponse` ✅[^fa-direct].
2. **No response model.** FastAPI converts the data with `jsonable_encoder` and puts it in a `JSONResponse` ✅[^fa-direct].
3. **`response_class` with a JSON media type.** The data is still converted and filtered with the declared `response_model`, but then converted with `jsonable_encoder` and serialized by Python's standard JSON library instead of Pydantic ✅[^fa-custom]. For maximum performance the docs say to use a response model and no `response_class` ✅[^fa-custom].
4. **A returned `Response`.** FastAPI passes it on directly: no data conversion with Pydantic models, even with a declared `response_model`, and its `Content-Type` and status code come from the object you returned ✅[^fa-direct][^fa-custom]. Its media type is not documented in OpenAPI, unless you also declare `response_class` in the decorator: then `response_class` is used only to document the path operation, and your `Response` is sent as is ✅[^fa-custom]. In the docs' example, `response_class=HTMLResponse` plus a returned `HTMLResponse` is documented as `text/html` ✅[^fa-custom].
5. **The response classes.** `fastapi.responses` re-exports `starlette.responses` as a convenience, and most of its classes come directly from Starlette ✅[^fa-custom]:

   | Class | What it does |
   |---|---|
   | `Response` | The base class; takes `content` (`str` or `bytes`), `status_code`, `headers` (a `dict` of strings) and `media_type`; adds `Content-Length`, and `Content-Type` from `media_type` with a charset for text types ✅[^fa-custom] |
   | `HTMLResponse`, `PlainTextResponse` | Take text or bytes and return an HTML or plain-text response ✅[^fa-custom] |
   | `JSONResponse` | Returns `application/json`; the default response class ✅[^fa-custom] |
   | `RedirectResponse` | An HTTP (Hypertext Transfer Protocol) redirect, status 307 by default; as `response_class` you return just the URL (Uniform Resource Locator), and `status_code=302` on the decorator changes the code ✅[^fa-custom] |
   | `FileResponse` | Streams a file asynchronously; takes `path`, `headers`, `media_type` (inferred from the file name or path when unset) and `filename` (put in `Content-Disposition`); adds `Content-Length`, `Last-Modified` and `ETag` ✅[^fa-custom] |
   | Your own subclass | Inherit from `Response` and implement `render(content)` returning `bytes`, for example to indent JSON with orjson ✅[^fa-custom] |

   `default_response_class=` on `FastAPI(...)` or `APIRouter(...)` sets the class for every path operation, which can still override it with `response_class` ✅[^fa-custom].
6. **`responses=`.** A `dict` whose keys are status codes and whose values describe each response; a `model` key holds a Pydantic model ✅[^fa-addresp]. `model` is not part of OpenAPI: FastAPI generates the model's JSON Schema and places it under `content`, then the media type, then `schema`, as a reference to the global schemas ✅[^fa-addresp]. The same parameter can add a second media type, such as `image/png`, to the main response, and its entries are combined with `response_model` and `status_code` ✅[^fa-addresp]. Shared entries can be reused across path operations with `{**predefined, 404: {...}}` dict unpacking ✅[^fa-addresp].
7. **`jsonable_encoder`.** Takes an object such as a Pydantic model and returns a JSON-compatible Python structure, for example a `dict` in which a `datetime` became a `str`; that result can be passed to `json.dumps()` ✅[^fa-enc]. FastAPI uses it internally ✅[^fa-enc], and you call it before putting such data into a `Response` yourself ✅[^fa-direct].
8. **`StaticFiles`.** `app.mount("/static", StaticFiles(directory="static"), name="static")` adds an independent application that handles every path starting with `/static` ✅[^fa-static]. `directory=` is the folder with the files and `name=` a name FastAPI uses internally ✅[^fa-static]. Unlike an `APIRouter`, a mounted application adds nothing to the main application's OpenAPI and docs ✅[^fa-static]. To host a front end, the docs point to `app.frontend()`, which uses `StaticFiles` underneath and adds client-side routing ✅[^fa-static].
9. **Templates.** Install `jinja2`, create one reusable `Jinja2Templates(directory="templates")` object, declare a `Request` parameter, and return `templates.TemplateResponse(request=request, name="item.html", context={...})` ✅[^fa-tpl]. In a template, `url_for()` takes the path operation function's arguments and returns an absolute URL with scheme and host from the current request; `.path` on it keeps only the path ✅[^fa-tpl].
10. **JSON Lines.** Since FastAPI 0.134.0, a path operation that uses `yield` instead of `return` streams one JSON object per line with content type `application/jsonl` ✅[^fa-jsonl]. A declared return type such as `AsyncIterable[Item]` (or `Iterable[Item]` for a plain `def`) is used to validate, document, filter and serialize each item with Pydantic; without one, each item goes through `jsonable_encoder` ✅[^fa-jsonl].

## Worked example
A page for item 42 with a stylesheet, from the official templates page. Files: `templates/item.html` and `static/styles.css`.

```python
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

@app.get("/items/{id}", response_class=HTMLResponse)   # documented as HTML in /docs
async def read_item(request: Request, id: str):
    return templates.TemplateResponse(request=request, name="item.html", context={"id": id})
```

`templates/item.html` holds `<link href="{{ url_for('static', path='/styles.css') }}" rel="stylesheet">` and `<h1><a href="{{ url_for('read_item', id=id) }}">Item ID: {{ id }}</a></h1>` ✅[^fa-tpl-live].

| Step | Value |
|---|---|
| Request | `GET https://example.com/items/42` |
| Context | `{"id": "42"}` fills `{{ id }}`, rendered as `Item ID: 42` ✅[^fa-tpl] |
| Item link | `url_for('read_item', id=id)` renders `<a href="https://example.com/items/42">`; with `.path`, `<a href="/items/42">` ✅[^fa-tpl] |
| Stylesheet | The `static` mount serves `static/styles.css` at `/static/styles.css` ✅[^fa-tpl] |
| `/docs` | Knows the response is HTML because of `response_class=HTMLResponse` ✅[^fa-tpl] |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A returned `JSONResponse` with an extra status code | Missing from the OpenAPI schema and not serialized with a model ✅[^fa-addstatus] | FastAPI cannot know beforehand what you will return ✅[^fa-addstatus]; document it with `responses=` ✅[^fa-addresp] |
| A returned `Response` while a `response_model` is declared | Sent unfiltered ✅[^fa-custom] | You must make sure it holds nothing the model should have filtered ✅[^fa-cookies]; a `Response` parameter keeps the filtering ✅[^fa-cookies] |
| A returned `Response` plus `response_class` in the decorator | The media type is documented from `response_class`; the returned object is sent as is ✅[^fa-custom] | `response_class` is then used only for documentation ✅[^fa-custom] |
| Media type of an additional response | The main response class's media type (default `application/json`), unless `responses=` sets one explicitly ✅[^fa-addresp] | Stated default of `responses=` ✅[^fa-addresp] |
| Main response class whose media type is `None`, additional response with a `model` | Documented as `application/json` ✅[^fa-addresp] | The exception the docs add to the rule above ✅[^fa-addresp] |
| `response_class` with no media type | FastAPI expects no content and does not document a response format ✅[^fa-custom] | Nothing to document |
| A 404 declared in `responses=` | Appears in the docs; FastAPI never sends it for you ✅[^fa-addresp] | You still return a `Response` such as `JSONResponse` with that status, or a `FileResponse` for `image/png` ✅[^fa-addresp] |
| A Pydantic model put in a `JSONResponse` directly | Not accepted until converted to a `dict` with JSON-compatible types ✅[^fa-direct] | `Response` contents are not changed by FastAPI; run `jsonable_encoder` first ✅[^fa-direct] |
| Expecting a JSON string from `jsonable_encoder` | You get a `dict` (or other Python structure), not a `str` ✅[^fa-enc] | Call `json.dumps()` on it when you need text ✅[^fa-enc] |
| A route expected under a `StaticFiles` mount's path | The mount handles every sub-path ✅[^fa-static] | It is an independent application ✅[^fa-static] |
| `TemplateResponse` code written before FastAPI 0.108.0 (Starlette 0.29.0) | `name` was the first parameter, and `request` went inside the context ✅[^fa-tpl] | Pass `request=` and `name=` as keywords |
| `url_for()` behind a proxy | Builds URLs from the current request ✅[^fa-tpl] | Configure forwarded headers and `root_path` ✅[^fa-tpl] (`fastapi/deployment-and-upgrades/behind-a-proxy.md`) |
| A JSON Lines item with a newline in a string | Sent as an escaped `\n`, done automatically ✅[^fa-jsonl] | Each object must fit on one line ✅[^fa-jsonl] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Response model or return type, no `response_class` | Pydantic serializes on the Rust side: the best performance ✅[^fa-direct][^fa-custom]; validation, filtering, documentation | The response is JSON (`application/json`) ✅[^fa-direct]; for status, headers and cookies use a `Response` parameter (`fastapi/responses-and-forms/status-codes-headers-and-cookies.md`) |
| `response_class=` with a JSON class | Still filtered with `response_model` ✅[^fa-custom] | Converted with `jsonable_encoder` and the standard JSON library, which is slower ✅[^fa-custom][^fa-direct] |
| Returned `Response` | Any data type; overrides any declaration or validation ✅[^fa-direct] | Not validated, converted or documented automatically; correctness is yours ✅[^fa-direct] |
| Custom orjson subclass | Control over the output, such as indented JSON ✅[^fa-custom] | For speed alone a response model is better: Pydantic uses the same Rust mechanisms as orjson ✅[^fa-custom] |

## Takeaways
- Prefer a return type or response model over returning `JSONResponse`; return a `Response` only when you need a format or status the model cannot give. [rule-candidate]
- When you return a `Response`, also declare `response_class` so OpenAPI documents its media type, and add `responses=` entries for every extra status code. [rule-candidate]
- Convert data with `jsonable_encoder` before putting it into a `Response` yourself.
- Remember that mounted `StaticFiles` adds nothing to OpenAPI and owns every path under its prefix.
- Pass `request=` and `name=` to `TemplateResponse` as keywords.

## Verification status
- Verified: 76 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- [Return a Response Directly](https://fastapi.tiangolo.com/advanced/response-directly/) — FastAPI, living. Rank 1. Backs: the response-model path, the no-model path through `jsonable_encoder` and `JSONResponse`, no conversion of a returned `Response`, `jsonable_encoder` before a `Response`, performance, flexibility and responsibility. [^fa-direct]
- [Custom Response - HTML, Stream, File, others](https://fastapi.tiangolo.com/advanced/custom-response/) — FastAPI, living. Rank 1. Backs: the default path, `response_class` with JSON, the documentation exception, response classes, custom subclasses, `default_response_class`, classes with no media type, orjson. [^fa-custom]
- [Additional Status Codes](https://fastapi.tiangolo.com/advanced/additional-status-codes/) — FastAPI, living. Rank 1. Backs: returned status codes missing from OpenAPI and not serialized. [^fa-addstatus]
- [Response Cookies](https://fastapi.tiangolo.com/advanced/response-cookies/) — FastAPI, living. Rank 1. Backs: unfiltered data in a returned `Response`, the `Response` parameter keeps filtering. [^fa-cookies]
- [Additional Responses in OpenAPI (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/advanced/additional-responses.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: `responses=`, `model`, placement in OpenAPI, extra media types, combining, reuse, media type defaults and the `None` exception, returning the response yourself. [^fa-addresp]
- [JSON Compatible Encoder (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/encoder.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: `jsonable_encoder` returns a JSON-compatible structure, not a string. [^fa-enc]
- [Static Files (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/static-files.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: mounting, `directory=` and `name=`, independence from OpenAPI, `app.frontend()`. [^fa-static]
- [Templates (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/advanced/templates.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: `Jinja2Templates`, `TemplateResponse`, `url_for` and `.path`, the rendered values, the static stylesheet, the 0.108.0 change, proxies. [^fa-tpl]
- [Templates](https://fastapi.tiangolo.com/advanced/templates/) — FastAPI, living. Rank 1. Backs: the `item.html` template lines. [^fa-tpl-live]
- [Stream JSON Lines (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/stream-json-lines.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: JSON Lines since 0.134.0, `yield`, return types, `jsonable_encoder` fallback, escaped newlines. [^fa-jsonl]
- `fastapi/responses-and-forms/responses-and-forms-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/responses-and-forms/responses-and-forms-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/responses-and-forms/status-codes-headers-and-cookies.md` — status codes, the `Response` parameter, headers and cookies.
- `fastapi/request-flow/validation-and-serialization.md` — response models and serialization.
- `fastapi/async-and-lifecycle/websockets-and-streaming.md` — `StreamingResponse`, file streaming and server-sent events.
- `fastapi/deployment-and-upgrades/behind-a-proxy.md` — forwarded headers and `root_path`.

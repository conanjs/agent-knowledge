---
schema: knowledge-doc/v1
type: concept
topic: fastapi/request-flow
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, pydantic, validation, serialization, response-model, request-body, 422, exclude-unset, input-output-models]
derived-from: [fastapi/request-flow/request-flow-deep-dive.md]
ranked-sources: true
---

# FastAPI validation and serialization: request in, response out

## Summary
**TL;DR:** Before the path operation function runs, FastAPI validates every declared input with Pydantic and answers any failure with a 422 whose body is `{"detail": [<one item per error>]}` ✅[^fa-routing][^fa-exch]. After it returns, the response model (`response_model`, or else the return annotation) validates the value and filters it down to the model's fields; a `Response` returned directly skips both steps ✅[^fa-resp][^fa-routing]. In the lab, a `password_hash` key was dropped by a `UserOut` model and sent when the same dict was returned inside a `JSONResponse` ✅[^lab].
**Use this when:** a request gets an unexpected 422, a response lost or kept a field, you choose between `response_model` and a return annotation, you design input and output models, or a handler returns a 500 for a value it built.
**Not this doc:** which source (path, query, body…) each parameter comes from → `fastapi/request-flow/parameters-and-openapi.md`; replacing the 422 handler → `fastapi/request-flow/error-handling.md`; the layers before and after the route → `fastapi/request-flow/request-lifecycle.md`.

## Problem
The same declarations protect both directions, and both fail in ways that are easy to miss. On the way in, a client that sends JSON without the right `Content-Type` gets a 422, not a parsed body ✅[^fa-routing][^lab]. On the way out, returning a database row through a model that lacks its secret fields hides them, but returning the same row in a `JSONResponse` sends every field ✅[^lab]. And a return value that does not match its model is a server error, not a client one ✅[^fa-resp].

## Mental model
**Analogy:** a customs post that works both ways. Arriving travellers are checked against the declared entry form, and anyone with a problem is turned back with a list of every problem at once (the 422). Departing cargo is checked against the export manifest, and anything not on the manifest stays behind (the filtering). A shipment you send by private courier (a `Response` you build yourself) does not pass customs at all.

**Artifact:** the lab's probe `p07` ✅[^lab]:
```python
class UserOut(BaseModel):
    name: str
    nickname: str | None = None

row = {"name": "an", "password_hash": "x9", "is_admin": True}

@app.get("/annotation")
def b() -> UserOut: return row                    # return annotation as the model

@app.get("/direct-response")
def c() -> UserOut: return JSONResponse(row)      # a Response: no model applied
```

| Route | Body the client got |
|---|---|
| `/annotation` | `{"name":"an","nickname":null}` ✅[^lab] |
| `/direct-response` | `{"name":"an","password_hash":"x9","is_admin":true}` ✅[^lab] |

## How it works
**Inbound: from bytes to arguments**
1. **Reading the body.** For a form body the route calls `request.form()`. Otherwise it reads the bytes and, when they are not empty, parses them as JSON in two cases: the `Content-Type` is `application/json` or `application/<subtype>+json`, or there is no `Content-Type` and strict checking is off ✅[^fa-routing]. `strict_content_type` defaults to `True`, so a body without a `Content-Type` is not parsed as JSON; this blocks cross-site request forgery (CSRF) attempts that send no `Content-Type` to skip the CORS (Cross-Origin Resource Sharing) preflight ✅[^fa-app].
2. **Parse failures.** A JSON decode error becomes a `RequestValidationError` with one item: type `json_invalid`, location `("body", <character position>)`, message `"JSON decode error"` ✅[^fa-routing]. An `HTTPException` raised while reading is re-raised unchanged; any other failure that is not a body-size error becomes a 400 with detail `"There was an error parsing the body"` ✅[^fa-routing].
3. **Validation.** FastAPI validates the path, query, header and cookie values, then the body, and collects every error in one list; a non-body error's location is `(<source>, <name>)`, such as `("query", "q")` ✅[^fa-deps]. A single body parameter that is not embedded is validated against the whole body, with locations starting at `"body"` ✅[^fa-deps]. With just a model type on a parameter, FastAPI reads the body as JSON, converts types, validates, reports where the data is wrong, and passes the parsed object in ✅[^fa-body].
4. **Failure.** With a non-empty error list, the route raises `RequestValidationError` carrying the errors and the received body ✅[^fa-routing]. The default handler answers 422 with `{"detail": jsonable_encoder(exc.errors())}` ✅[^fa-exch]. In the lab each item had the keys `type`, `loc`, `msg` and `input`, for example `{"type":"int_parsing","loc":["query","limit"],"msg":"Input should be a valid integer, unable to parse string as an integer","input":"abc"}` ✅[^lab].

**Outbound: from return value to bytes**

5. **Choosing the model (at declaration).** When a route has both, `response_model` takes priority over the return annotation; `response_model=None` turns the response model off ✅[^fa-resp]. Without `response_model`, FastAPI uses the return annotation, except that an annotation naming a `Response` subclass gives no model, and so does a generator endpoint whose annotation names a stream item type (streaming: `fastapi/async-and-lifecycle/`); the model field is built in Pydantic's serialization mode ✅[^fa-routing].
6. **A `Response` comes back.** It is used as the response directly, without validation or serialization; FastAPI only attaches the route's background tasks when the response has none ✅[^fa-routing].
7. **Anything else comes back.** `serialize_response` validates it against the model, with error locations starting at `"response"`, and raises `ResponseValidationError` on errors ✅[^fa-routing]. It then serializes with the route's `include`, `exclude`, `by_alias`, `exclude_unset`, `exclude_defaults` and `exclude_none` settings; with no model it falls back to `jsonable_encoder` ✅[^fa-routing]. The docs give the purpose: validate the data, add a JSON Schema for the response to OpenAPI, serialize with Pydantic, and limit the output to what the type defines ✅[^fa-resp].
8. **Filtering options.** `response_model_exclude_unset=True` leaves out fields that were never set, so the defaults are not sent ✅[^fa-resp]. `response_model_exclude_defaults=True` and `response_model_exclude_none=True` follow Pydantic's `exclude_defaults` and `exclude_none` ✅[^fa-resp]. `response_model_include` and `response_model_exclude` take a set of attribute names ✅[^fa-resp].

**Input versus output models.** User models usually come in three variants: the input model carries a password, the output model must not, and the database model holds a hashed password ✅[^fa-extra]. The docs' pattern puts the shared fields in `UserBase`; `UserIn` adds `password`, `UserOut` adds nothing, `UserInDB` adds `hashed_password`, and the route is declared `@app.post("/user/", response_model=UserOut)` ✅[^fa-extra]. The docs prefer such separate classes to `response_model_include`/`_exclude`, because with those options the OpenAPI schema still shows the complete model ✅[^fa-resp].

## Worked example
The lab's `p07` run, one request per route, all returning the dict `{"name": "an", "password_hash": "x9", "is_admin": True}` unless noted ✅[^lab]:

| Route declaration | Returned | Status | Body sent |
|---|---|---|---|
| `response_model=UserOut` | the dict | 200 | `{"name":"an","nickname":null}` |
| `-> UserOut` | the dict | 200 | `{"name":"an","nickname":null}` |
| `-> UserOut` | `JSONResponse(row)` | 200 | every key, `password_hash` included |
| `response_model=UserOut, response_model_exclude_unset=True` | `{"name": "an"}` | 200 | `{"name":"an"}` |
| `response_model=UserOut` | `{"nickname": "no name"}` (no `name`) | 500 | `Internal Server Error` |

Rows 1 and 2 are the filtering of step 7; row 3 is step 6; row 4 is step 8; row 5 is the `ResponseValidationError` of step 7, which no default handler covers (`fastapi/request-flow/error-handling.md`).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| JSON body sent with no `Content-Type`, or with `text/plain` | In the lab, 422 `model_attributes_type` at `loc ["body"]`, with the raw text as `input` ✅[^lab] | The body is kept as bytes instead of parsed JSON ✅[^fa-routing] |
| Malformed JSON (`{"name": `) | In the lab, 422 `json_invalid` at `loc ["body", 9]`, `ctx.error` `Expecting value` ✅[^lab]; a blog post shows the same error type for its request ✅[^hb] | Decode errors are turned into a validation error, not a 400 ✅[^fa-routing] |
| `response_model_exclude_unset=True` and a field explicitly set to its default value | The field is still sent ✅[^fa-resp] | It was set, not taken from the default ✅[^fa-resp] |
| Return annotation that is not a valid Pydantic type (a database object, a union with `Response`) | FastAPI fails when it builds the response model, unless the route sets `response_model=None` ✅[^fa-resp] | It tries to make a Pydantic model from the annotation ✅[^fa-resp] |
| Partial update that calls `item.model_dump()` | Unsent fields get the model's defaults: the docs' stored `"tax": 20.2` would be saved as `10.5` ✅[^fa-upd]; a DEV Community post warns that unsent optional fields come back as `None` and overwrite real data ✅[^devto] | Use `model_dump(exclude_unset=True)` and `model_copy(update=...)` on the stored model ✅[^fa-upd] |
| A route with a response model and a status code that allows no body | Assertion error when the route is declared ✅[^fa-routing] | A body-less status cannot carry the model ✅[^fa-routing] |
| `response_model=PlaneItem \| CarItem` | The page contradicts itself: its code example passes `PlaneItem \| CarItem` ✅[^fa-extra] (Rank 1), while the same page's text says that form raises an error and `Union` is needed even on Python 3.10 ✅[^fa-extra] (Rank 1). In the lab, on Python 3.15.3 and FastAPI 0.168.1, `Plane \| Car` and `Union[Plane, Car]` both worked and returned the `Car` shape ✅[^lab] | The page does not reconcile the two; the lab shows one interpreter and version only |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Separate input and output models | Secrets cannot leak through the output; the schema shows the real shape ✅[^fa-extra][^fa-resp] | More classes to keep in step |
| `response_model_include` / `_exclude` | A quick cut of one model ✅[^fa-resp] | The OpenAPI schema still shows the complete model ✅[^fa-resp] |
| Returning a `Response` directly | Full control of the bytes and headers | No validation and no filtering ✅[^fa-routing][^lab] |
| `response_model=None` | Any return annotation is allowed ✅[^fa-resp] | No response validation, documentation or filtering ✅[^fa-resp] |

## Takeaways
- Give every route that returns stored data an output model without secret fields, and never return such data in a `Response` you build yourself. [rule-candidate]
- Use separate input, output and database models rather than `response_model_exclude`. [rule-candidate]
- For partial updates, dump the input with `exclude_unset=True` and merge it into the stored model. [rule-candidate]
- Treat a 500 from a handler that returned a value as a bug in your code: the value did not match its model.
- Make clients send `Content-Type: application/json`; without it the body is not parsed as JSON while `strict_content_type` keeps its default, `True`.

## Verification status
- Verified: 55 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Response Model - Return Type](https://fastapi.tiangolo.com/tutorial/response-model/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: the purpose of the response model, priority, `response_model=None`, invalid annotations, `response_model_exclude_*` and `_include`, server error on invalid data. [^fa-resp]
- [Request Body](https://fastapi.tiangolo.com/tutorial/body/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: what a model-typed parameter does. [^fa-body]
- [Extra Models](https://fastapi.tiangolo.com/tutorial/extra-models/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: input, output and database models; the page's two statements on unions. [^fa-extra]
- [Body - Updates](https://fastapi.tiangolo.com/tutorial/body-updates/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: defaults overwriting stored data, `exclude_unset` with `model_copy`. [^fa-upd]
- [fastapi/routing.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: body reading and parse errors, raising `RequestValidationError`, the response model choice, `serialize_response`, a returned `Response`. [^fa-routing]
- [fastapi/dependencies/utils.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: validation order, error locations, the single-body rule. [^fa-deps]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: `strict_content_type`. [^fa-app]
- [fastapi/exception_handlers.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/exception_handlers.py) — FastAPI, 2026. Rank 1. Backs: the default 422 body. [^fa-exch]
- [FastAPI Error Handling: Types, Methods, and Best Practices](https://www.honeybadger.io/blog/fastapi-error-handling) — Honeybadger Developer Blog, 2026. Rank 4. Backs: Edge cases, a `json_invalid` 422 in practice. [^hb]
- [7 FastAPI Tips That Saved Me Hours of Debugging](https://dev.to/suifeng023/7-fastapi-tips-that-saved-me-hours-of-debugging-43f8) — DEV Community, May 11 (no year shown). Rank 6. Backs: Edge cases, partial updates overwriting with `None`. [^devto]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p07`, `p08`, `p20`. [^lab]
- `fastapi/request-flow/request-flow-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/request-flow/request-flow-deep-dive.md` — the full investigation, including the docs' PATCH example.
- `fastapi/request-flow/parameters-and-openapi.md` — where each input comes from and how models appear in OpenAPI.
- `fastapi/request-flow/error-handling.md` — replacing the 422 handler and the 500 path.
- `fastapi/request-flow/request-lifecycle.md` — where validation and serialization sit in the request.
- `python/typing/type-hints-and-generics.md` — the type hints Pydantic reads.
- `fastapi/security/` — password hashing and tokens, the data an output model keeps out of responses.

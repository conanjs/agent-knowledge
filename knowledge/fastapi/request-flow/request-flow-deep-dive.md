---
schema: deep-dive/v1
topic: fastapi/request-flow
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4", "Uvicorn 0.57.0", "ASGI 3.0"]
last-verified: 2026-12-16
last-updated: 2026-12-16
synthesized-into:
  - { path: fastapi/request-flow/request-lifecycle.md, on: 2026-12-16 }
  - { path: fastapi/request-flow/validation-and-serialization.md, on: 2026-12-16 }
  - { path: fastapi/request-flow/parameters-and-openapi.md, on: 2026-12-16 }
  - { path: fastapi/request-flow/error-handling.md, on: 2026-12-16 }
tags: [fastapi, starlette, pydantic, asgi, routing, validation, serialization, openapi, error-handling]
ranked-sources: true
---

# How a request flows through a FastAPI app

## Summary
**TL;DR:** FastAPI is a class that inherits from Starlette and uses Pydantic for data validation, serialization and JSON Schema ✅[^fa-alt]. It reads the parameters the function signature declares and validates them. When they are invalid, its default `RequestValidationError` handler answers with a 422 and a `{"detail": [...]}` body ✅[^fa-app][^fa-exch]. It then validates the return value against the response model and filters it down to the fields that model defines ✅[^fa-resp].
**Use this when:** you need to know where a value in a FastAPI handler comes from (path, query, header, cookie, body, form, file), why a request got a 422 or a 400, why a response lost or kept a field, how `/openapi.json` and `/docs` are produced, or where to hook a custom error body.
**Depth:** the ASGI server and the app's middleware stack, Starlette routing order, how FastAPI decides each parameter's source, request body parsing and validation, the response-model path (`response_model`, return annotations, `response_model_exclude_*`), OpenAPI generation and caching, the default exception handlers, and FastAPI's versus Starlette's `HTTPException`. Read from FastAPI's docs and its source at tag 0.168.1. Dependencies, `async def` versus `def`, middleware, security, routers, testing and deployment live in the sibling subtopics of `fastapi/`.

## 1. Mental model

**The problem.** An HTTP API handler has to pull values out of the URL, headers and body, convert them from strings or JSON, and reject bad ones with a useful message. It also has to shape the output and document all of it. Written by hand, these steps repeat in every handler.

**The thesis.** In FastAPI you write the types once, in the function signature and in Pydantic models, and the framework does those steps. Starlette provides the basic web microframework functionality but no automatic data validation, serialization or documentation. FastAPI adds those on top, based on Python type hints through Pydantic, and puts Pydantic's JSON Schema into OpenAPI ✅[^fa-alt].

**Analogy.** Think of a restaurant:
- The ASGI server (Uvicorn) is the door staff. It takes orders from the street and passes them in on standard order slips.
- Starlette is the floor plan: it decides which table (route) gets which slip.
- FastAPI is the checker at the kitchen pass. It reads each slip against the menu (your type hints). It sends back a slip that does not match, with a note listing every problem (the 422 body). It also checks each plate against the menu before the plate leaves (the response model).

**Scope.** This doc follows one HTTP request from the ASGI server (Uvicorn) to the response bytes.

## 2. Concept architecture

### ASGI: server and application
- ASGI has two parts. A *protocol server* terminates sockets and turns them into connections and per-connection event messages. An *application* lives inside the server, is called once per connection and handles those events ✅[^asgi].
- Under HTTP the connection scope lasts one request and holds most of the request data. The body is the exception: it is streamed in through events ✅[^asgi].

### The app and its routes
- In FastAPI 0.168.1 the app class is declared `class FastAPI(Starlette)` ✅[^fa-app].
- The route and router classes subclass Starlette's: `class APIRoute(routing.Route)` and `class APIRouter(routing.Router)` ✅[^fa-routing].
- **Path and operation.** The path is the last part of the URL, starting from the first `/` (in `https://example.com/items/foo` it is `/items/foo`), and it is also commonly called an endpoint or a route. An operation is one of the HTTP methods, the name OpenAPI uses for them ✅[^fa-first].
- **Path operation decorator and function.** A decorator such as `@app.get("/")` tells FastAPI that the function below it handles path `/` with operation `get`. That function is the path operation function, which FastAPI calls whenever it receives a GET request to `/` ✅[^fa-first].

### Parameter markers
The markers live in `fastapi/params.py`.
- `Path`, `Query`, `Header` and `Cookie` subclass `Param`. `Param` subclasses Pydantic's `FieldInfo` and carries an `in_` value from the `ParamTypes` enum: `query`, `header`, `path` or `cookie` ✅[^fa-params].
- `Body` subclasses `FieldInfo`, with `media_type="application/json"` by default; `Form` subclasses `Body`, with `"application/x-www-form-urlencoded"`; and `File` subclasses `Form`, with `"multipart/form-data"` ✅[^fa-params].

### Schema, docs and errors
- FastAPI generates a schema of the whole API with the OpenAPI standard. The data the API sends and receives is described with JSON Schema inside it. The schema powers the two built-in interactive docs: Swagger UI at `/docs` and ReDoc at `/redoc` ✅[^fa-first].
- `HTTPException` is a normal Python exception with extra data for APIs: you raise it, you do not return it. When a request contains invalid data, FastAPI raises `RequestValidationError` internally and handles it with a default exception handler ✅[^fa-err].

## 3. How it works

The steps below follow one HTTP request. Steps 4 and 7 run once, when the route is declared. The other steps run for each request.

### Step 1: the server calls the app
For HTTP, the application receives two events in order, `http.request` and `http.disconnect`. It sends the matching response events back ✅[^asgi].

### Step 2: the middleware stack
FastAPI 0.168.1 overrides Starlette's `build_middleware_stack`.
- Its own version builds this list, in order: `ServerErrorMiddleware`, `ExceptionTelemetryMiddleware`, `AppBodyLimitMiddleware`, then the user's middleware, then `ExceptionMiddleware` with the exception handlers, then `AsyncExitStackMiddleware` ✅[^fa-app].
- It starts from `self.router` and wraps it with each entry in reverse order, so the first entry, `ServerErrorMiddleware`, ends up outermost and the router innermost ✅[^fa-app].

A handler registered for `500` or `Exception` goes to `ServerErrorMiddleware`. Every other handler goes to `ExceptionMiddleware` ✅[^fa-app].

### Step 3: routing
Starlette matches the incoming path against each route in order. When more than one route could match, the docs say you should take care to list the more specific routes before the general ones ✅[^st-routing].

### Step 4: deciding each parameter's source (at declaration)
FastAPI reads the function signature once, when the route is declared, in `fastapi/dependencies/utils.py`:
1. For a parameter with no explicit marker (`Path`, `Query`, `Header`, `Cookie`, `Body`, `Form`, `File`) and no `Depends`: a name that appears in the path makes it `Path`. Otherwise, an `UploadFile` annotation (or a sequence of them) becomes `File`, a non-scalar annotation becomes `Body`, and anything else becomes `Query` ✅[^fa-deps].
2. Some annotations are handled specially instead of being read from the request: `Request`, `WebSocket`, `HTTPConnection`, `Response`, `BackgroundTasks` and `SecurityScopes`, when the parameter has no `Depends` ✅[^fa-deps].
3. A header parameter with `convert_underscores` and no explicit alias gets the parameter name with `_` replaced by `-` as its alias ✅[^fa-deps].
4. FastAPI embeds the body fields when there is more than one body parameter, or when a field sets `embed`. A single body parameter that is not embedded is validated against the whole body, and its error locations start with `"body"` ✅[^fa-deps].
5. Declaring a `Form` parameter runs a check that the multipart parser is installed ✅[^fa-deps].

### Step 5: reading the body
- For a form body FastAPI calls `request.form()`. Otherwise it reads the body bytes and, when they are not empty, parses them as JSON in two cases: the `Content-Type`'s main type is `application` with subtype `json` or a subtype ending in `+json`, or there is no `Content-Type` and strict checking is off ✅[^fa-routing].
- `strict_content_type` is `True` by default. A body without a `Content-Type` header is then not parsed as JSON. This prevents cross-site request forgery (CSRF) attacks that skip the CORS preflight ✅[^fa-app].
- While reading the body, a `json.JSONDecodeError` becomes a `RequestValidationError` with one error: type `json_invalid`, location `("body", <position>)`, message `"JSON decode error"` ✅[^fa-routing].
- An `HTTPException` raised while reading the body (for example by a middleware) is re-raised unchanged. Any other parsing exception that is not a body-size-limit error becomes `HTTPException(status_code=400, detail="There was an error parsing the body")` ✅[^fa-routing].

### Step 6: validating the inputs
FastAPI validates the path, query, header and cookie values, then the body, and collects all their errors into one list. A non-body error's location is `(<source>, <alias>)`, for example `("query", "q")` ✅[^fa-deps]. The path operation function runs only when that list is empty. Otherwise FastAPI raises `RequestValidationError` with the errors and the body it received ✅[^fa-routing].

### Step 7: choosing the response model (at declaration)
With no `response_model`, FastAPI takes the function's return annotation. Two cases give no response model: an annotation that is a `Response` subclass, and a generator endpoint whose annotation names a stream item type (streaming is covered in `fastapi/async-and-lifecycle/`). The response field is built in Pydantic's `mode="serialization"`. A route with a response model asserts that its status code allows a response body ✅[^fa-routing].

### Step 8: building the response
- If the function returns a `Response` instance, FastAPI uses that object as the response without validating or serializing it; it only attaches the route's background tasks when the response has none ✅[^fa-routing].
- Otherwise `serialize_response` validates the return value against the response field, with error locations starting at `"response"`, and raises `ResponseValidationError` on errors ✅[^fa-routing].
- It then serializes the value with the route's `include`, `exclude`, `by_alias`, `exclude_unset`, `exclude_defaults` and `exclude_none` settings. With no response field, it falls back to `jsonable_encoder` ✅[^fa-routing].

### Step 9: the error path
- The app registers its default handlers with `setdefault`, so a handler passed in `exception_handlers=` for the same class wins. `HTTPException`, imported from `starlette.exceptions`, maps to `http_exception_handler`. `RequestValidationError` maps to `request_validation_exception_handler` ✅[^fa-app].
- `http_exception_handler` returns `JSONResponse({"detail": exc.detail})` with the exception's status code and headers. When the status code allows no body, it returns a `Response` without one ✅[^fa-exch].
- `request_validation_exception_handler` returns status 422 with `{"detail": jsonable_encoder(exc.errors())}` ✅[^fa-exch].

### Step 10: OpenAPI and the docs
- `app.openapi()` calls `get_openapi(...)` in two cases: no schema is stored yet, or the routes changed since it was stored. It keeps the result in `app.openapi_schema` ✅[^fa-app].
- `setup()` adds the schema route at `openapi_url`, with `include_in_schema=False`. It adds the Swagger UI route only when both `openapi_url` and `docs_url` are set ✅[^fa-app].

## 4. Worked examples

### A path, a body and a query parameter in one handler
```python
@app.put("/items/{item_id}")
async def update_item(item_id: int, item: Item, q: str | None = None):
    result = {"item_id": item_id, **item.model_dump()}
```
The docs' rule gives each parameter its source: `item_id` is declared in the path, so it is a path parameter; `q` is a singular type, so it is a query parameter; and `item` is a Pydantic model, so it is the request body. With the docs' `Item` model, whose `description` and `tax` default to `None`, a body of `{"name": "Foo", "price": 45.2}` is valid ✅[^fa-body].

### Raising `HTTPException`
```python
items = {"foo": "The Foo Wrestlers"}

@app.get("/items/{item_id}")
async def read_item(item_id: str):
    if item_id not in items:
        raise HTTPException(status_code=404, detail="Item not found")
    return {"item": items[item_id]}
```
`GET /items/foo` returns 200 with `{"item": "The Foo Wrestlers"}`. `GET /items/bar` returns 404 with `{"detail": "Item not found"}` ✅[^fa-err].

### Separate input and output models
The docs' user example declares `UserBase` with `username`, `email` and `full_name`, then three subclasses: `UserIn` adds `password`, `UserOut` adds nothing, and `UserInDB` adds `hashed_password`. The handler takes a `UserIn` and is declared `@app.post("/user/", response_model=UserOut)`, so the response model has no password field ✅[^fa-extra].

### `response_model_exclude_unset`
`Item` has the defaults `description=None`, `tax=10.5` and `tags=[]`. The stored item `foo` is `{"name": "Foo", "price": 50.2}`. A route declared with `response_model=Item, response_model_exclude_unset=True` returns `{"name": "Foo", "price": 50.2}`, without the defaults ✅[^fa-resp].

Item `baz` was stored with `description`, `tax` and `tags` equal to their defaults. Those fields stay in the response, because they were set explicitly ✅[^fa-resp].

### Validation error bodies
- A body with a missing field got `{"detail":[{"type":"missing","loc":["body","num2"],"msg":"Field required","input":{"operation":"divide","num1":10}}]}`. The post states no FastAPI version ✅[^hb].
- For a request the post describes as sending an operand that cannot be converted to a float (`{"operation": "divide", "num1":10, "num2": "HoneyBadger"}`), it shows `{"detail":[{"type":"json_invalid","loc":["body",43],"msg":"JSON decode error","input":{},"ctx":{"error":"Expecting value"}}]}`, logged as `422 Unprocessable Entity` ✅[^hb].
- With a custom handler that turns the validation errors into a plain-text 400 response, the docs show the error for `/items/foo` on an `int` path parameter as `Field: ('path', 'item_id'), Error: Input should be a valid integer, unable to parse string as an integer` ✅[^fa-err].

### A partial update with PATCH
```python
@app.patch("/items/{item_id}")
async def update_item(item_id: str, item: Item) -> Item:
    stored_item_data = items[item_id]
    stored_item_model = Item(**stored_item_data)
    update_data = item.model_dump(exclude_unset=True)
    updated_item = stored_item_model.model_copy(update=update_data)
    items[item_id] = jsonable_encoder(updated_item)
    return updated_item
```
The stored item `bar` is `{"name": "Bar", "description": "The bartenders", "price": 62, "tax": 20.2}`. PATCH lets the client send only the data it wants to update, leaving the rest intact: `model_dump(exclude_unset=True)` keeps only the fields the client sent, and `model_copy(update=...)` applies them to a copy of the stored model ✅[^fa-upd].

## 5. Reference & invariants

### Declaring parameters
| Rule | Strength |
|---|---|
| A path parameter whose marker is given in `Annotated` cannot have a default value (for a path parameter with no marker, this code does not check the default). Path parameters must be one of the supported scalar types, and every non-body parameter must be in the path, query, header or cookie ✅[^fa-deps] | assertions at declaration |
| For new code, whenever possible, use `Annotated`: the docs list several advantages and no disadvantages. Support came in 0.95.0, and the docs say to upgrade to at least 0.95.1 before using it ✅[^fa-query] | docs recommendation |
| `str \| None` without a default still makes a query parameter required. Give it `= None` to let clients omit it ✅[^fa-query] | docs rule |
| A `list` query parameter needs an explicit `Query`, otherwise it is read as a request body ✅[^fa-query] | docs rule |

### The response model
| Rule | Strength |
|---|---|
| When a route has both a return annotation and `response_model`, `response_model` takes priority. `response_model=None` turns the response model off, for annotations that are not valid Pydantic fields ✅[^fa-resp] | docs rule; option |
| An annotation that is neither a valid Pydantic type nor a `Response` class or subclass (for example a database object, or a union that includes a type that is not a valid Pydantic type) makes FastAPI fail when it tries to build the response model, unless `response_model=None` is set ✅[^fa-resp] | failure at declaration |
| `response_model_include` and `response_model_exclude` take a set of attribute names. The docs still recommend separate classes, because the OpenAPI schema keeps showing the complete model ✅[^fa-resp] | options; recommendation |

### Errors
| Rule | Strength |
|---|---|
| FastAPI's `HTTPException` accepts any JSON-able `detail` (a dict, a list…). Starlette's, which it inherits from, accepts only strings ✅[^fa-err] | API shape |
| Register exception handlers for Starlette's `HTTPException` ✅[^fa-err] | docs "should" |

### App settings on the request path
| Setting | Default and effect |
|---|---|
| `openapi_url`, `docs_url` | `"/openapi.json"` and `/docs`. `openapi_url=None` serves no schema and also turns off `/docs` and `/redoc`; `docs_url=None` turns off Swagger UI only ✅[^fa-app] |
| `max_body_size` | the total request body size in bytes, files and multipart overhead included. `None` inherits the enclosing default, or means no limit when none is set. `0` allows only an empty body ✅[^fa-app] |

## 6. Trade-offs, pitfalls & misconceptions

### Misconception: route order does not matter
- **False belief:** `/users/me` works wherever it is declared.
- **What holds:** routes are matched in declaration order. Starlette's docs show that `/users/me` declared after `/users/{username}` never matches ✅[^st-routing].
- **Harm:** on FastAPI 0.92.0, a user saw `/users/me` handled by `/users/{userId}`, with `"me"` taken as the user ID ✅[^gh-order].
- **Do instead:** declare the fixed path before the parameterized one.

### Misconception: invalid input should get a 400
- **False belief:** FastAPI answers bad parameters or bodies with a 400.
- **What holds:** the default validation handler answers with a 422 (§3 step 9). In 2019 the maintainer explained why: the request uses HTTP and JSON correctly but sends invalid contents, and a 422 lets a client handle all automatic validation errors as one class while the app's own 400s stay distinct ✅[^gh-422].
- **Harm:** in 2019, a user overrode the handler to change the status code and found that the generated docs still showed the old one ✅[^gh-422].
- **Do instead:** keep the 422 for validation errors. If you must change it, override the `RequestValidationError` handler (§5 Errors) and fix the OpenAPI responses yourself.

**The losing side on malformed JSON.** One blog defines a 422 as a payload whose content type and syntax the server understands but whose meaning fails ✅[^hb]. A 2022 commenter argued that syntactically invalid JSON should get a 400 ✅[^gh-422]. Neither describes FastAPI 0.168.1. Its code turns a JSON decode error into a `json_invalid` `RequestValidationError` (§3 step 5), so malformed JSON gets a 422 too. Only the other body-parsing failures get the 400 `"There was an error parsing the body"`.

### Misconception: a handler for FastAPI's `HTTPException` catches every HTTP error
- **False belief:** `@app.exception_handler(fastapi.HTTPException)` sees all HTTP errors.
- **What holds:** Starlette raises its own `HTTPException`. For example, calling a POST-only endpoint with GET raises Starlette's `HTTPException` with a 405, which FastAPI answers with `{"detail":"Method Not Allowed"}` ✅[^hb].
- **Harm:** the docs tie the rule to exactly these errors. Registered for Starlette's class, your handler can also catch a Starlette `HTTPException` raised by Starlette's internal code, an extension or a plug-in ✅[^fa-err].
- **Do instead:** register for `starlette.exceptions.HTTPException`.

### Misconception: `X | None` makes a parameter optional
- **False belief:** annotating `q: str | None` lets clients omit `q`.
- **What holds:** without a default, the parameter is still required ✅[^fa-query].
- **Harm:** clients cannot omit `q`, and they cannot send `None` either: query values arrive as strings, so `?q=None` and `?q=null` send the strings `"None"` and `"null"`, and `?q=` sends an empty string ✅[^fa-query].
- **Do instead:** give it a default of `None`, for example `q: Annotated[str | None, Query(min_length=3)] = None`.

### Misconception: dumping the input model is enough for a partial update
- **False belief:** `item.model_dump()` gives exactly what the client sent.
- **What holds:** the input model fills the fields the client left out with their defaults. In the docs' example, a stored `"tax": 20.2` would be saved as the default `10.5` ✅[^fa-upd].
- **Harm:** stored data is overwritten with defaults. A DEV Community post says that without `exclude_unset=True` every optional field is included as `None`, which overwrites real data with nulls ✅[^devto].
- **Do instead:** use `model_dump(exclude_unset=True)` plus `model_copy(update=...)` (§4). `response_model_exclude_unset` is a different, response-side option (§5).

### Misconception: echoing the validation error back is harmless
- **False belief:** returning `exc.body` or the raw error details to the client is safe.
- **What holds:** `RequestValidationError` carries the body it received, and the docs suggest that while developing your app you could log it to debug it, or return it to the user ✅[^fa-err]. The default 422 items also carry an `input` key with the data received (§4).
- **Harm:** one blog warns that revealing internal error messages can expose credentials, API keys and personally identifiable information (PII) ✅[^hb].
- **Do instead:** map errors to safe public messages in a custom handler.

### Trade-off: returning a `Response` directly
A returned `Response` instance is sent as it is (§3 step 8), so the response model's validation and filtering do not run on it.

### Pitfall: an invalid return value
- The docs say that when the returned data is invalid, the app returns a server error instead of incorrect data ✅[^fa-resp].
- In the code this is a `ResponseValidationError` (§3 step 8). `applications.py` registers default handlers only for `HTTPException`, `RequestValidationError` and `WebSocketRequestValidationError` ✅[^fa-app].
- No saved page states the exact status code the client then gets.

### Inconsistent example: the docs' 422 JSON sample
The Handling Errors page's JSON sample of the default error shows a different message format from the page's own text output for the same request: `"msg": "value is not a valid integer", "type": "type_error.integer"` ✅[^fa-err]. The text output reads `Input should be a valid integer, unable to parse string as an integer` (§4), and the 0.168.1 handler passes `exc.errors()` through unchanged (§3 step 9), so do not rely on the sample's `msg` and `type`.

### Lookup note: is the OpenAPI schema built only once?
The `openapi()` docstring says only part of the rule: the first call stores the result, and later calls return it. The code also rebuilds the schema when the routes have changed (§3 step 10).

### ⚖️ open conflict: `response_model=PlaneItem | CarItem`
- The Extra Models page's code example declares `@app.get("/items/{item_id}", response_model=PlaneItem | CarItem)` ✅[^fa-extra] (Rank 1).
- The same page's text says that `response_model=PlaneItem | CarItem` would raise an error, and that `Union` is needed even on Python 3.10 ✅[^fa-extra] (Rank 1).

### ⚖️ open conflict: does an unhandled exception crash the server?
- One blog says an unhandled exception gives a 500 for that request while the server keeps running ✅[^hb] (Rank 4).
- The same post later says a global `Exception` handler prevents the server from crashing ✅[^hb] (Rank 4).

## References
- [First Steps](https://fastapi.tiangolo.com/tutorial/first-steps/) — FastAPI, living. Rank 1. Backs: §2 vocabulary, OpenAPI and the docs UIs. [^fa-first]
- [Alternatives, Inspiration and Comparisons](https://fastapi.tiangolo.com/alternatives/) — FastAPI, living. Rank 1. Backs: Summary, §1 (Starlette, Pydantic, Uvicorn). [^fa-alt]
- [Handling Errors](https://fastapi.tiangolo.com/tutorial/handling-errors/) — FastAPI, living. Rank 1. Backs: §2 errors, §4, §5 errors, §6. [^fa-err]
- [Response Model - Return Type](https://fastapi.tiangolo.com/tutorial/response-model/) — FastAPI, living. Rank 1. Backs: Summary, §4, §5 response model, §6. [^fa-resp]
- [Request Body](https://fastapi.tiangolo.com/tutorial/body/) — FastAPI, living. Rank 1. Backs: §4, §5. [^fa-body]
- [Extra Models](https://fastapi.tiangolo.com/tutorial/extra-models/) — FastAPI, living. Rank 1. Backs: §4, §6 open conflict. [^fa-extra]
- [Body - Updates](https://fastapi.tiangolo.com/tutorial/body-updates/) — FastAPI, living. Rank 1. Backs: §4 PATCH, §6. [^fa-upd]
- [Query Parameters and String Validations (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/query-params-str-validations.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: §5 parameters, §6. [^fa-query]
- [fastapi/params.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/params.py) — FastAPI, 2026. Rank 1. Backs: §2 parameter markers. [^fa-params]
- [fastapi/routing.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: §2, §3 steps 5–8, §6. [^fa-routing]
- [fastapi/dependencies/utils.py at 0.168.1](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/fastapi/dependencies/utils.py) — FastAPI, 2026. Rank 1. Backs: §3 steps 4 and 6, §5. [^fa-deps]
- [fastapi/applications.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/applications.py) — FastAPI, 2026. Rank 1. Backs: §2, §3 steps 2, 5, 9 and 10, §5 app settings, §6. [^fa-app]
- [fastapi/exception_handlers.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/exception_handlers.py) — FastAPI, 2026. Rank 1. Backs: Summary, §3 step 9. [^fa-exch]
- [Routing](https://www.starlette.dev/routing/) — Starlette, living. Rank 1. Backs: §3 step 3, §6 route order. [^st-routing]
- [ASGI specification (specs/asgi.rst at asgiref 3.11.0)](https://raw.githubusercontent.com/django/asgiref/3.11.0/specs/asgi.rst) — django/asgiref, ASGI version 3.0 (2019). Rank 1. Backs: §2 ASGI, §3 step 1. [^asgi]
- [FastAPI Error Handling: Types, Methods, and Best Practices](https://www.honeybadger.io/blog/fastapi-error-handling) — Honeybadger Developer Blog, 2026. Rank 4. Backs: §4 422 bodies, §6. [^hb]
- [Why status 422 instead of 400 when invalid (header, query, etc.) parameters in the request? (Discussion #7953)](https://github.com/fastapi/fastapi/discussions/7953) — fastapi/fastapi discussions, 2019–2022. Rank 6. Backs: §6 422 versus 400. [^gh-422]
- [FastAPI is getting confused between /users/{userId} and users/me endpoint (Discussion #9179)](https://github.com/fastapi/fastapi/discussions/9179) — fastapi/fastapi discussions, 2023. Rank 6. Backs: §6 route order. [^gh-order]
- [7 FastAPI Tips That Saved Me Hours of Debugging](https://dev.to/suifeng023/7-fastapi-tips-that-saved-me-hours-of-debugging-43f8) — DEV Community, May 11 (no year shown). Rank 6. Backs: §6 partial updates. [^devto]

## Related
- `fastapi/index.md` — the FastAPI topic and its other subtopics (dependencies, async and lifecycle, security, applications, deployment).
- `python/typing/type-hints-and-generics.md` — the type hints FastAPI reads.
- `python/` — the language and `asyncio`.
- `concurrency/blocking-in-async-runtimes.md` — blocking calls inside an event loop.
- `web-apis/http-error-mapping.md` — mapping errors to status codes and problem details.
- `error-handling/` — handle errors once; library versus application errors.
- `security/jwt-storage-and-revocation-deep-dive.md` — storing and revoking JWTs.
- `operations/config-at-startup.md` — configuration at startup.

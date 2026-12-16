---
schema: knowledge-doc/v1
type: reference
topic: fastapi/responses-and-forms
status: verified
applies-to: ["FastAPI 0.168.1 (docs pages fetched 2026-12-16; docs source at tag 0.168.1)"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [fastapi, starlette, status-code, http-status, path-operation-configuration, headers, cookies, response-parameter, header-model, cookie-model, extra-forbid, convert-underscores]
derived-from: [fastapi/responses-and-forms/responses-and-forms-deep-dive.md]
ranked-sources: true
---

# FastAPI status codes, path operation settings, headers and cookies

## Summary
**TL;DR:** The status code and the other path operation settings go on the decorator, not on the function ✅[^fa-status][^fa-poc]. Headers and cookies are set on the way out either on a `Response` parameter, which keeps `response_model` filtering, or on a `Response` you return yourself, which FastAPI passes on unchecked ✅[^fa-cookies]. On the way in, a header needs `Header()` or it is read as a query parameter ✅[^fa-header], and header and cookie models (FastAPI ≥ 0.115.0) can reject unknown headers or cookies with `extra="forbid"` ✅[^fa-hmodels][^fa-cmodels].
**Use this when:** you pick a status code or a `fastapi.status` constant; set `tags`, `summary`, `description`, `response_description` or `deprecated`; set a response header or cookie; read a header with underscores or a header sent twice; or group headers or cookies in a Pydantic model.
**Not this doc:** what happens to a returned `Response`, `responses=` and response classes → `fastapi/responses-and-forms/custom-responses-and-static-content.md`; form fields and uploads, including the form model's `extra="forbid"` → `fastapi/responses-and-forms/forms-and-files.md`; CORS (Cross-Origin Resource Sharing) and `expose_headers` → `fastapi/security/cors.md`.

## Scope
FastAPI 0.168.1: the decorator parameters that shape a response, the two ways to set response headers and cookies, and how headers and cookies are read from a request, singly or as Pydantic models. An HTTP (Hypertext Transfer Protocol) status code is the 3-digit number at the start of every response; the number matters, the name only helps people recognize it ✅[^fa-status]. "OpenAPI" below means the machine-readable description of the API (application programming interface) that FastAPI generates and the `/docs` page displays.

**Analogy for the `Response` parameter:** a sticky note FastAPI hands your function. You write headers, cookies or a status code on it and return your data as usual; FastAPI copies what is on the note onto the real response ✅[^fa-cookies]. Example: `def f(response: Response): response.headers["X-Cat-Dog"] = "alone in the world"` ✅[^fa-rheaders].

## Catalog
### Status codes
| Item | Value or effect |
|---|---|
| `status_code=` | A parameter of the decorator (`@app.post("/items/", status_code=201)`), not of the function ✅[^fa-status]. Takes a number or an `IntEnum` such as Python's `http.HTTPStatus` ✅[^fa-status]. The code is returned in the response and documented in the OpenAPI schema ✅[^fa-status] |
| `fastapi.status` | Named constants such as `status.HTTP_201_CREATED`, holding the same number ✅[^fa-status]; the same module as `starlette.status`, provided as a convenience ✅[^fa-status] |
| 100–199 "Information" | Rarely used directly; cannot have a body ✅[^fa-status] |
| 200–299 "Successful" | `200` is the default ("OK"); `201` "Created" commonly follows creating a record; `204` "No Content" must not have a body ✅[^fa-status] |
| 300–399 "Redirection" | May or may not have a body, except `304` "Not Modified", which must not ✅[^fa-status] |
| 400–499 "Client error" | For example `404` "Not Found"; `400` for generic client errors ✅[^fa-status] |
| 500–599 Server error | Almost never used directly; returned automatically when something goes wrong in the code or server ✅[^fa-status] |
| Codes without a body | FastAPI produces OpenAPI docs that state there is no response body ✅[^fa-status] |
| A second status code from one path operation | Return a `Response` such as `JSONResponse(status_code=status.HTTP_201_CREATED, content=item)` directly ✅[^fa-addstatus]; it is left out of OpenAPI and not serialized with a model ✅[^fa-addstatus] (see Lookup notes) |

### Path operation configuration (decorator parameters)
| Parameter | Effect |
|---|---|
| `tags` | A list of `str`, commonly one; added to the OpenAPI schema and used by the docs interfaces; in a big application, an `Enum` keeps tags consistent ✅[^fa-poc] |
| `summary`, `description` | Metadata for the path operation ✅[^fa-poc] |
| Docstring | FastAPI can read the description from the function docstring, which suits long descriptions; it may hold Markdown, displayed with docstring indentation taken into account ✅[^fa-poc] |
| `response_description` | Describes the response, while `description` describes the path operation; OpenAPI requires one per path operation, so FastAPI generates "Successful response" when it is missing ✅[^fa-poc] |
| `deprecated=True` | Marks the path operation as deprecated in the interactive docs without removing it ✅[^fa-poc] |

### Setting headers and cookies on the response
| Way | Code | `response_model` filtering |
|---|---|---|
| `Response` parameter in the function | `response.headers["X-Cat-Dog"] = "alone in the world"`, then `return {"message": "Hello World"}` ✅[^fa-rheaders]; `response.set_cookie(key="fakesession", value="fake-cookie-session-value")` ✅[^fa-cookies] | Kept: FastAPI copies the cookies, headers and status code into the final response, which holds your return value filtered by any `response_model` ✅[^fa-cookies] |
| `Response` parameter in a dependency | Same calls, inside the dependency ✅[^fa-cookies][^fa-rheaders] | Kept ✅[^fa-cookies] |
| Returned `Response` | `JSONResponse(content=content, headers=headers)` ✅[^fa-rheaders]; or build `JSONResponse(content=content)`, call `set_cookie(...)` on it, return it ✅[^fa-cookies] | None: FastAPI returns it directly, so you make sure the data has the right type and holds nothing a `response_model` should have filtered ✅[^fa-cookies] |

`Response` is importable as `fastapi.Response` because it is so often used for headers and cookies ✅[^fa-cookies].

### Reading single headers
| Item | Behaviour |
|---|---|
| Declaring | `Header()` is required; without it the parameter is read as a query parameter ✅[^fa-header] |
| Underscores | `Header` converts `_` to `-` in the parameter name to extract and document the header, so `user_agent` reads `User-Agent`; headers are case-insensitive, so snake_case names work ✅[^fa-header] |
| `convert_underscores=False` | Turns the conversion off ✅[^fa-header] |
| Header sent twice | Type the parameter as a list (`Annotated[list[str] \| None, Header()] = None`) to receive every value as a Python list ✅[^fa-header] |
| Example | Sending `X-Token: foo` then `X-Token: bar` gives, on the official page, `{"X-Token values": ["bar", "foo"]}` ✅[^fa-header] |

### Header and cookie parameter models
| Item | Header model | Cookie model |
|---|---|---|
| Supported since | FastAPI 0.115.0 ✅[^fa-hmodels] | FastAPI 0.115.0 ✅[^fa-cmodels] |
| Declaring | A Pydantic model, with the parameter declared as `Header` (`headers: Annotated[CommonHeaders, Header()]`) ✅[^fa-hmodels] | A Pydantic model, with the parameter declared as `Cookie` ✅[^fa-cmodels] |
| Forbid unknown ones | `model_config = {"extra": "forbid"}` ✅[^fa-hmodels] | `model_config = {"extra": "forbid"}` ✅[^fa-cmodels] |
| Reach of the model's `extra` setting | All header parameters, including those declared in other models or dependencies; with `"forbid"` any header outside the model is rejected, with `"allow"` it is kept as a model extra ✅[^fa-hmodels] | All cookie parameters, including those declared in other models or dependencies; with `"forbid"` any cookie outside the model is rejected, with `"allow"` it is kept as a model extra ✅[^fa-cmodels] |
| Error for an unknown one | `tool: plumbus` gives `"type": "extra_forbidden"`, `"loc": ["header", "tool"]`, `"msg": "Extra inputs are not permitted"` ✅[^fa-hmodels] | A `santa_tracker` cookie gives `"type": "extra_forbidden"`, `"loc": ["cookie", "santa_tracker"]`, the same message ✅[^fa-cmodels] |
| Optional model | `ClientHeaders \| None` with default `None`: `None` when neither field is sent; when either is sent, both are required ✅[^fa-hmodels] | The same rule: `None` when neither cookie is sent, both required when either is ✅[^fa-cmodels] |
| Underscore conversion | Each model uses its own `Header(convert_underscores=...)`, for reading and for OpenAPI; explicit field aliases stay literal header names ✅[^fa-hmodels] | — |

A header model's `extra` setting covers headers only, and a cookie model's covers cookies only; the form model's rule is in `fastapi/responses-and-forms/forms-and-files.md`.

## Lookup notes
- **A returned status code is invisible in the docs.** Status codes and responses returned directly are not in the OpenAPI schema, because FastAPI cannot know beforehand what you will return ✅[^fa-addstatus]. Document them with `responses=` (`fastapi/responses-and-forms/custom-responses-and-static-content.md`).
- **Browsers hide custom headers.** A custom header that script in a browser must read has to be listed in the CORS configuration's `expose_headers` ✅[^fa-rheaders] (`fastapi/security/cors.md`). The page also notes that custom proprietary headers can use the `X-` prefix ✅[^fa-rheaders].
- **Underscored header names.** Some HTTP proxies and servers disallow headers with underscores, so think before setting `convert_underscores=False` ✅[^fa-header].
- **Duplicate header order.** The official example returns `["bar", "foo"]` for headers sent as `foo` then `bar` ✅[^fa-header], and the page does not say whether the list keeps the sending order. In the lab, through `TestClient`, `foo` then `bar` gave `["foo", "bar"]` and `bar` then `foo` gave `["bar", "foo"]`: the list kept the sending order (`p28`) ✅[^lab]. Proxies between client and app may still reorder or merge repeated headers, which the lab did not test.
- **Cookies in `/docs`.** The docs page runs in JavaScript, which browsers do not let touch cookies easily, so "Execute" sends no cookies and shows an error as if no value was given ✅[^fa-cmodels]. Test cookie parameters with another client.
- **`Host` and `extra="allow"`.** Headers such as `Host` follow the header model's `extra` setting; with `"allow"` they make an optional model present even when none of its declared fields is sent ✅[^fa-hmodels].

## Takeaways
- Put `status_code`, `tags`, `response_description` and `deprecated` on the decorator; use `fastapi.status` constants instead of bare numbers.
- Set headers and cookies on a `Response` parameter, not on a returned `Response`, so `response_model` still filters the body. [rule-candidate]
- Every extra status code you return yourself needs a `responses=` entry, or the API docs omit it. [rule-candidate]
- Keep `convert_underscores` on; some HTTP proxies and servers disallow header names with underscores.
- `extra="forbid"` on a header or cookie model also rejects headers or cookies declared elsewhere in the same request; put them all in that model.

## Verification status
- Verified: 60 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-17

## References
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16; probe `p28` on the Windows host (Python 3.12.7, FastAPI 0.168.1, Starlette 1.10.0), output in `out/p28_openapi_cache_and_header_order.txt`. [^lab]
- [Response Status Code](https://fastapi.tiangolo.com/tutorial/response-status-code/) — FastAPI, living. Rank 1. Backs: `status_code` on the decorator, `IntEnum`, `fastapi.status`, the status code ranges, codes without a body. [^fa-status]
- [Path Operation Configuration](https://fastapi.tiangolo.com/tutorial/path-operation-configuration/) — FastAPI, living. Rank 1. Backs: decorator parameters, `tags`, docstring, `response_description`, `deprecated`. [^fa-poc]
- [Additional Status Codes](https://fastapi.tiangolo.com/advanced/additional-status-codes/) — FastAPI, living. Rank 1. Backs: returning a second status code, its absence from OpenAPI. [^fa-addstatus]
- [Response Cookies](https://fastapi.tiangolo.com/advanced/response-cookies/) — FastAPI, living. Rank 1. Backs: the `Response` parameter and what FastAPI copies from it, `set_cookie`, returning a response directly, `fastapi.Response`. [^fa-cookies]
- [Response Headers](https://fastapi.tiangolo.com/advanced/response-headers/) — FastAPI, living. Rank 1. Backs: setting headers both ways, `X-` headers, `expose_headers`. [^fa-rheaders]
- [Header Parameters](https://fastapi.tiangolo.com/tutorial/header-params/) — FastAPI, living. Rank 1. Backs: `Header()`, underscore conversion, duplicate headers, proxies and underscores. [^fa-header]
- [Header Parameter Models](https://fastapi.tiangolo.com/tutorial/header-param-models/) — FastAPI, living. Rank 1. Backs: header models, their `extra` setting and reach, the `tool` error, optional models, `convert_underscores` per model, `Host`. [^fa-hmodels]
- [Cookie Parameter Models (docs source)](https://raw.githubusercontent.com/fastapi/fastapi/0.168.1/docs/en/docs/tutorial/cookie-param-models.md) — FastAPI, 2026 (tag 0.168.1). Rank 1. Backs: cookie models, their `extra` setting and reach, the `santa_tracker` error, optional models, cookies in `/docs`. [^fa-cmodels]
- `fastapi/responses-and-forms/responses-and-forms-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/responses-and-forms/responses-and-forms-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/responses-and-forms/custom-responses-and-static-content.md` — returned responses, response classes and `responses=`.
- `fastapi/responses-and-forms/forms-and-files.md` — form fields, form models and uploads.
- `fastapi/request-flow/parameters-and-openapi.md` — parameter markers and how they reach OpenAPI.
- `fastapi/security/cors.md` — `CORSMiddleware` options, including `expose_headers`.

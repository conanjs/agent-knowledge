---
schema: knowledge-doc/v1
type: reference
topic: fastapi/security
status: verified
applies-to: ["Starlette 1.10.0 (CORSMiddleware source and lab)", "FastAPI 0.168.1", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, cors, cors-middleware, preflight, credentials, wildcard, allow-origins, middleware-order, server-error-middleware]
derived-from: [fastapi/security/security-deep-dive.md]
ranked-sources: true
---

# FastAPI `CORSMiddleware` options and behaviour

## Summary
**TL;DR:** `fastapi.middleware.cors.CORSMiddleware` is Starlette's class ✅[^cors-tut]. It answers browser preflight requests itself with 200 or 400, and adds CORS (Cross-Origin Resource Sharing) headers to every other response whose request carried an `Origin` header ✅[^cors-py]. Its defaults are restrictive (no origins, only `GET`) ✅[^cors-py], and when added with `app.add_middleware()` it does not reach a 500 caused by an unhandled exception: in the lab only wrapping the whole app put the CORS header on that 500 ✅[^st-mw][^lab].
**Use this when:** you configure `CORSMiddleware`, a browser reports a missing `Access-Control-Allow-Origin` header or a failed preflight, or you combine credentials with wildcards.
**Not this doc:** cookie attributes and CSRF (cross-site request forgery) defences → `security/jwt-storage-and-revocation-deep-dive.md`; the browser side of `fetch` with credentials → `javascript/browser/network-requests-in-depth.md`; middleware order in general → `fastapi/async-and-lifecycle/middleware.md`.

## Scope
The options, preflight answers and response headers of `CORSMiddleware` in Starlette 1.10.0, the version FastAPI 0.168.1 ran with in the lab, plus where it sits in the middleware stack and what that means for error responses. An origin is the combination of protocol, domain and port, so `http://localhost` and `http://localhost:8080` are different origins ✅[^cors-tut]. Browser script may read a cross-origin response only if it carries the right CORS headers ✅[^mdn]. Behaviours marked as lab observations were seen on Starlette 1.10.0 only.

## Catalog
### Options

| Option | Default | Effect |
|---|---|---|
| `allow_origins` | `()` ✅[^cors-py] | Origins allowed; `"*"` allows any origin ✅[^cors-py] |
| `allow_origin_regex` | `None` ✅[^cors-py] | Must match the whole origin (`fullmatch`) ✅[^cors-py]; Starlette's docs advise against `.*` and `.+`, which also match `/`, `@`, `#` and `?`, and suggest classes such as `[a-zA-Z0-9-]+` ✅[^st-mw] |
| `allow_methods` | `("GET",)` ✅[^cors-py] | `"*"` becomes `DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY` ✅[^cors-py][^lab] |
| `allow_headers` | `()` ✅[^cors-py] | `Accept`, `Accept-Language`, `Content-Language` and `Content-Type` are always added; `"*"` mirrors the requested headers back ✅[^cors-py] |
| `allow_credentials` | `False` ✅[^cors-py] | `True` adds `Access-Control-Allow-Credentials: true` to preflight answers and to responses for requests with an `Origin` ✅[^cors-py] |
| `allow_private_network` | `False` ✅[^cors-py] | `True` answers a preflight that has `Access-Control-Request-Private-Network` with `Access-Control-Allow-Private-Network: true`; `False` answers it with 400 ✅[^cors-py][^st-mw] |
| `expose_headers` | `()` ✅[^cors-py] | Sent as `Access-Control-Expose-Headers` ✅[^cors-py]; a custom response header that browser script must read has to be listed here ✅[^fa-mw] |
| `max_age` | `600` ✅[^cors-py] | Maximum time in seconds browsers may cache CORS responses ✅[^st-mw], sent as `Access-Control-Max-Age` ✅[^cors-py] |

### Preflight answers

| Check | Passes when | Failure word in the 400 body |
|---|---|---|
| Is it a preflight? | Method `OPTIONS` with an `Origin` and an `Access-Control-Request-Method` header; the middleware then answers without calling the app ✅[^cors-py] | — |
| Origin | `"*"` is in `allow_origins`, or `allow_origin_regex` matches, or the origin is listed ✅[^cors-py] | `origin` ✅[^cors-py] |
| Method | The requested method is in `allow_methods` ✅[^cors-py] | `method` ✅[^cors-py] |
| Headers | `"*"` is in `allow_headers`, or every requested header is allowed ✅[^cors-py] | `headers` ✅[^cors-py] |
| Private network | Not requested, or `allow_private_network=True` ✅[^cors-py] | `private-network` ✅[^cors-py] |

| Answer part | Value |
|---|---|
| Status and body | 200 `OK`, or 400 `Disallowed CORS ` followed by the failed checks, comma-separated ✅[^cors-py] |
| `Vary` | `Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network`, on 200 and 400 ✅[^cors-py][^lab] |
| `Access-Control-Allow-Origin` | `*` when `allow_origins` has `"*"` and credentials are off; otherwise the request's origin, when it is allowed ✅[^cors-py] |
| `Access-Control-Allow-Methods`, `Access-Control-Max-Age` | Always ✅[^cors-py] |
| `Access-Control-Allow-Headers` | The sorted allowed list; with `"*"` in `allow_headers`, the requested headers, or no header when none were requested ✅[^cors-py] |
| Lab: `allow_origins=["*"]`, default `allow_methods`, preflight for `POST` | 400 `Disallowed CORS method`, with `access-control-allow-methods: GET` and `access-control-max-age: 600` ✅[^lab] |

### Other requests (any request with an `Origin` header)

| Configuration | `Access-Control-Allow-Origin` on the response | `Vary` |
|---|---|---|
| `"*"` in `allow_origins`, credentials off | `*` ✅[^cors-py][^lab] | `Origin` appended ✅[^cors-py][^lab] |
| `"*"` in `allow_origins`, `allow_credentials=True` | The request's origin ✅[^cors-py][^lab] | `Origin` appended ✅[^cors-py] |
| Listed origins, origin allowed | The request's origin ✅[^cors-py] | `Origin` appended ✅[^cors-py] |
| Listed origins, origin not allowed | None ✅[^cors-py] | `Origin` appended ✅[^cors-py] |
| No `Origin` header | None; no CORS headers are added ✅[^cors-py] | `Origin` appended ✅[^cors-py] |
| `allow_credentials=True` or `expose_headers` set, any origin | `Access-Control-Allow-Credentials` and `Access-Control-Expose-Headers` are added for every request with an `Origin`, allowed or not ✅[^cors-py] | — |

### Placement and error responses

| Setup | 500 from an unhandled exception (lab, `allow_origins=["*"]`) |
|---|---|
| `app.add_middleware(CORSMiddleware, ...)` | No `access-control-*` header ✅[^lab] |
| The same plus `@app.exception_handler(Exception)` | The handler's body is sent, still no `access-control-*` header ✅[^lab] |
| `app = CORSMiddleware(app=app, ...)` wrapping the whole app | `access-control-allow-origin: *` ✅[^lab] |

| Stack fact | Source |
|---|---|
| Each `app.add_middleware()` or `@app.middleware()` call wraps the app; the last added is the outermost ✅[^fa-mw] | FastAPI |
| `ServerErrorMiddleware` is always the outermost layer and returns the 500 for application exceptions; `ExceptionMiddleware` maps handled exceptions such as `HTTPException` to responses; added middleware sits between them ✅[^st-mw][^st-exc] | Starlette |
| A handled exception becomes a response that goes back out through the middleware stack; any other exception should bubble through the whole stack ✅[^st-exc] | Starlette |
| Starlette recommends wrapping the entire application with `CORSMiddleware` so that responses from `ServerErrorMiddleware` still carry `Access-Control-Allow-Origin` ✅[^st-mw] | Starlette |

## Lookup notes
- **Wildcard origins with credentials.** ⚖️ open conflict between two Rank 1 sources:
  - *The docs.* FastAPI's CORS tutorial says none of `allow_origins`, `allow_methods` and `allow_headers` can be `['*']` when `allow_credentials` is `True`, and that a `"*"` origin list excludes everything that involves credentials ✅[^cors-tut]; Starlette's docs say the same ✅[^st-mw]. The tutorial's own example still sets `allow_credentials=True` with `allow_methods=["*"]` and `allow_headers=["*"]` (its origins are an explicit list) ✅[^cors-tut].
  - *The code.* Starlette 1.10.0 accepts the combination and, with `"*"` origins and credentials, answers with the request's origin instead of `*` ✅[^cors-py]. Observed in the lab on 1.10.0: the preflight and the normal response both carried `access-control-allow-origin: https://web.example` and `access-control-allow-credentials: true` ✅[^lab].
  - *Why it matters.* A browser blocks a credentialed response whose `Access-Control-Allow-Origin` is the literal `*` and allows it when the header names the origin ✅[^mdn]. Because 1.10.0 echoes whatever origin asks, `["*"]` plus credentials lets script on any origin read credentialed responses ✅[^cors-py][^mdn]. Follow the docs: list your origins explicitly.
- **No literal `*` in credentialed answers.** For credentialed requests, MDN says the server must not send `*` in `Access-Control-Allow-Methods` or `Access-Control-Allow-Headers` ✅[^mdn]; Starlette expands `"*"` methods to a list and mirrors requested headers instead of sending `*` ✅[^cors-py].
- **CORS is not access control.** The middleware answers a disallowed preflight with 400 only because it is more informative; its source notes that the browser enforces the policy ✅[^cors-py]. Some requests skip the preflight, so servers must already protect against CSRF, because an HTML form can send such requests to any origin ✅[^mdn]. FastAPI 0.65.2 fixed CVE-2021-32677: before it, cookie-authenticated path operations taking JSON also accepted `text/plain` bodies, which browsers send without a preflight ✅[^release].
- **Errors and the community report.** A user on FastAPI 0.115.8 reported that a route raising `Exception` returned no `access-control-allow-origin` header, while `HTTPException(500)` did, and proposed an `Exception` handler that sets the header itself; the maintainer's answer was "No plans" ✅[^d13398]. In the lab an `Exception` handler that set no header of its own still sent its 500 without a CORS header ✅[^lab]; the reporter's handler differs in setting `access-control-allow-origin` on its response by hand ✅[^d13398].
- **Wrapping versus `add_middleware`.** For middleware in general Starlette prefers the `middleware=` list, which keeps one outermost `ServerErrorMiddleware` and preserves the top-level app instance ✅[^st-mw], and FastAPI says `add_middleware()` makes sure the internal middlewares handle server errors and custom exception handlers work ✅[^fa-adv-mw]. Wrapping is the exception Starlette recommends for CORS ✅[^st-mw]; keep a reference to the FastAPI instance for routes and tests.
- **Docs that lag the code.** The FastAPI CORS tutorial lists no `allow_private_network` and gives `'https://.*\.example\.org'` as its regex example ✅[^cors-tut], the `.*` form Starlette's docs advise against ✅[^st-mw]. The FastAPI docs note on wildcards and credentials dates from 0.61.2 and was reworded in 0.115.13 as "wildcards and credentials are mutually exclusive" ✅[^release].

## Takeaways
- List allowed origins explicitly; never combine `allow_origins=["*"]` with `allow_credentials=True`. [rule-candidate]
- Set `allow_methods` for every method your front end sends; the default is `GET` only.
- If browser code must read 500 responses cross-origin, wrap the whole app in `CORSMiddleware` instead of adding it with `add_middleware`. [rule-candidate]
- Treat CORS as a browser read permission, not as access control; protect cookie-authenticated endpoints against CSRF separately. [rule-candidate]
- Anchor `allow_origin_regex` with explicit character classes, not `.*`.

## Verification status
- Verified: 79 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [CORS (Cross-Origin Resource Sharing) - FastAPI](https://fastapi.tiangolo.com/tutorial/cors/) — FastAPI, living. Rank 1. Backs: the re-export, origins, the wildcard note and the example, the argument list. [^cors-tut]
- [starlette/middleware/cors.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/middleware/cors.py) — Starlette, 2026. Rank 1. Backs: options and defaults, preflight checks and answers, simple-response headers, the 400 comment. [^cors-py]
- [Middleware - Starlette](https://starlette.dev/middleware/) — Starlette, living. Rank 1. Backs: `ServerErrorMiddleware` and `ExceptionMiddleware`, wrapping for CORS on errors, the `middleware=` list, `allow_origin_regex` advice, private network, `max_age` unit, the wildcard note. [^st-mw]
- [Exceptions - Starlette](https://starlette.dev/exceptions/) — Starlette, living. Rank 1. Backs: handled exceptions versus errors, the stack layout. [^st-exc]
- [Middleware - FastAPI](https://fastapi.tiangolo.com/tutorial/middleware/) — FastAPI, living. Rank 1. Backs: `add_middleware` order, `expose_headers` for custom headers. [^fa-mw]
- [Advanced Middleware - FastAPI](https://fastapi.tiangolo.com/advanced/middleware/) — FastAPI, living. Rank 1. Backs: `add_middleware` and internal error handling. [^fa-adv-mw]
- [Release Notes - FastAPI](https://fastapi.tiangolo.com/release-notes/) — FastAPI, living. Rank 1. Backs: CVE-2021-32677 in 0.65.2, the CORS doc notes of 0.61.2 and 0.115.13. [^release]
- [Cross-Origin Resource Sharing (CORS) - MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) — Mozilla, living. Rank 3. Backs: the same-origin rule, credentialed requests and `*`, CSRF and requests without preflight. [^mdn]
- [Is there any plan to document that CORS headers are not applied in ServerErrorMiddleware? (Discussion #13398)](https://github.com/fastapi/fastapi/discussions/13398) — fastapi/fastapi discussions, 2025. Rank 6. Backs: the 0.115.8 report, its workaround and the reply. [^d13398]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probe `p19` (CORS on a 500 with `add_middleware`, with an `Exception` handler and wrapped; the `POST` preflight with default methods; `["*"]` with credentials). [^lab]
- `fastapi/security/security-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/security/security-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/async-and-lifecycle/middleware.md` — middleware order, `BaseHTTPMiddleware` and pure ASGI middleware.
- `fastapi/security/security-utilities.md` — authentication classes whose credentials CORS lets the browser send.
- `security/jwt-storage-and-revocation-deep-dive.md` — cookie attributes, CSRF and token storage.
- `javascript/browser/network-requests-in-depth.md` — the browser side: `fetch` credentials and `Access-Control-Allow-Credentials`.

---
schema: knowledge-doc/v1
type: concept
topic: fastapi/security
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Pydantic 2.14.4 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, security, oauth2, bearer, http-basic, api-key, openid-connect, auto-error, www-authenticate, security-scopes, compare-digest, status-401]
derived-from: [fastapi/security/security-deep-dive.md]
ranked-sources: true
---

# FastAPI security utilities: what each class extracts, declares and raises

## Summary
**TL;DR:** Every class in `fastapi.security` does two things: it declares a security scheme in the generated OpenAPI schema, and it pulls a credential out of the request. It never checks that credential: `OAuth2PasswordBearer` returns whatever follows `Bearer`, and an API key class returns any non-empty value ✅[^oauth2-py][^apikey-py]. When the credential is missing, the default `auto_error=True` ends the request with 401 `Not authenticated` and a `WWW-Authenticate` header that depends on the class; `auto_error=False` returns `None` instead ✅[^sec-ref][^http-py]. Since FastAPI 0.122.0 that status is 401, not 403 ✅[^howto-403].
**Use this when:** you pick a class for bearer tokens, HTTP Basic or API keys; you need the exact status, `detail` and `WWW-Authenticate` header a class sends; you make authentication optional; or code written before 0.122.0 expects 403.
**Not this doc:** the full login flow with JSON Web Tokens → `fastapi/security/jwt-bearer-auth.md`; CORS (Cross-Origin Resource Sharing) → `fastapi/security/cors.md`; how `Security` and `SecurityScopes` are resolved and cached → `fastapi/dependencies/dependency-injection.md`.

## Problem
A route that depends only on `OAuth2PasswordBearer` or `APIKeyHeader` looks protected: the scheme appears in the generated docs, and a request without a credential is refused. Yet at 0.168.1 the bearer class only checks that the header exists and that its scheme is `bearer`, and the API key classes only check that the value is not empty ✅[^oauth2-py][^apikey-py], so any string passes. Two more surprises follow from the same classes: clients written for FastAPI before 0.122.0 expect 403 and now get 401 ✅[^howto-403], and `HTTPBasic(auto_error=False)` can still answer 401 instead of returning `None` ✅[^http-py].

## Mental model
**Analogy:** a security class is a receptionist at the front desk. It asks for your badge, reads the name on it and passes it on to the manager without checking any list. The manager, your own dependency function, decides whether the badge is genuine and which rooms it opens. A visitor with no badge is sent away at the desk, unless the receptionist was told to wave badge-less visitors through (`auto_error=False`).

**Artifact:** the class extracts, your function checks.
```python
import secrets
from typing import Annotated
from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import APIKeyHeader

app = FastAPI()
api_key = APIKeyHeader(name="x-api-key")      # declares apiKey in OpenAPI, reads the header
EXPECTED = b"k-123"                           # load from settings in real code

def require_key(key: Annotated[str, Depends(api_key)]) -> str:
    if not secrets.compare_digest(key.encode("utf8"), EXPECTED):   # your check
        raise HTTPException(401, "Invalid API key", headers={"WWW-Authenticate": "APIKey"})
    return key

@app.get("/reports")
def reports(key: Annotated[str, Depends(require_key)]):
    return {"ok": True}
```

## How it works
1. **Declaring.** OpenAPI defines the schemes `apiKey` (a key in a query parameter, a header or a cookie), `http` (bearer, Basic, Digest), `oauth2` (flows such as `password` and `authorizationCode`) and `openIdConnect`; `fastapi.security` has a tool for each ✅[^sec-tut]. Each class is used as a dependency, so the scheme shows up in `/docs` and the credential reaches your function ✅[^sec-ref].
2. **Extracting.** What each class reads, returns and sends when the credential is missing:

| Class | Reads | Returns | OpenAPI scheme | `WWW-Authenticate` on 401 |
|---|---|---|---|---|
| `OAuth2PasswordBearer(tokenUrl=…)` | `Authorization`, scheme `bearer` in any case | the rest of the header, unchecked ✅[^oauth2-py] | `oauth2`, `password` flow with `tokenUrl`, `refreshUrl`, `scopes` ✅[^oauth2-py] | `Bearer` ✅[^oauth2-py] |
| `OAuth2AuthorizationCodeBearer(authorizationUrl=…, tokenUrl=…)` | as above | as above ✅[^oauth2-py] | `oauth2`, `authorizationCode` flow with `authorizationUrl`, `tokenUrl`, `refreshUrl`, `scopes` ✅[^oauth2-py] | `Bearer` ✅[^oauth2-py] |
| `OAuth2(flows=…)`, the base class | `Authorization`, any value | the raw header value ✅[^oauth2-py] | the flows you pass ✅[^oauth2-py] | `Bearer` ✅[^oauth2-py] |
| `OpenIdConnect(openIdConnectUrl=…)` | `Authorization`, any value | the raw header value ✅[^oidc-py] | `openIdConnect` with the URL ✅[^sec-ref] | `Bearer` ✅[^oidc-py] |
| `HTTPBearer(bearerFormat=…)` | `Authorization` with a scheme and credentials, scheme `bearer` in any case | `HTTPAuthorizationCredentials(scheme, credentials)`, split at the first space ✅[^http-py][^sec-ref] | `http` through `HTTPBearerModel` ✅[^http-py] | `Bearer`, observed in the lab ✅[^lab] |
| `HTTPDigest()` | as `HTTPBearer`, scheme `digest` | `HTTPAuthorizationCredentials` ✅[^http-py] | `http`, scheme `digest` ✅[^http-py] | `Digest` ✅[^http-py] |
| `HTTPBasic(realm=…)` | `Authorization`, scheme `basic`, base64 of `user:password` decoded as ASCII | `HTTPBasicCredentials(username, password)`, split at the first colon ✅[^http-py] | `http`, scheme `basic` ✅[^http-py] | `Basic realm="<realm>"` when `realm` is set, else `Basic` ✅[^http-py] |
| `APIKeyHeader`, `APIKeyQuery`, `APIKeyCookie` (`name=…`) | the named header, query parameter or cookie | the value, if not empty ✅[^apikey-py] | `apiKey` with `in` and `name` ✅[^apikey-py] | `APIKey` ✅[^apikey-py] |

   Every one of these errors has status 401 and `detail` `"Not authenticated"` ✅[^oauth2-py][^http-py][^apikey-py][^oidc-py]. OAuth2 defines no challenge, so FastAPI sends `Bearer` as "probably the most common one" ✅[^oauth2-py]; no challenge is standardized for API keys either, but HTTP requires `WWW-Authenticate` on a 401, hence the custom `APIKey` ✅[^apikey-py].
3. **`auto_error`.** Every class takes it, `True` by default. With `True` a missing credential cancels the request with the error above; with `False` the dependency result is `None`. The reference names two uses: optional authentication, and authentication that may arrive in one of several ways, for example an HTTP Bearer token or a cookie ✅[^sec-ref].
4. **The error method.** Each class builds its error in `make_not_authenticated_error()` and raises what it returns ✅[^http-py][^oauth2-py][^apikey-py]. An override returns the exception instance and does not raise it; FastAPI's internal code does the raising ✅[^howto-403].
5. **The login form.** `OAuth2PasswordRequestForm` collects `username` and `password` as form data, not JSON, because the OAuth2 password flow requires it ✅[^sec-ref]. `grant_type` is optional but must match `^password$` when sent, `OAuth2PasswordRequestFormStrict` makes it required, and the `scope` string is split on whitespace into `form_data.scopes` ✅[^oauth2-py][^sec-ref].
6. **`Security` and scopes.** OAuth2 defines scopes as a list of strings separated by spaces, each of any format but one that should not contain spaces, and they normally declare permissions ✅[^scopes]. `Security(dependency, scopes=[...])` declares a dependency like `Depends` and adds the scopes it requires; a parameter typed `SecurityScopes` receives the scopes required by that dependency and by every dependency that uses it ✅[^scopes][^sec-ref]. So one central function can verify the token while each path operation declares its own scopes ✅[^scopes]. `Security()` takes only `dependency`, `scopes` and `use_cache` ✅[^lab]; every parameter is listed in `fastapi/dependencies/dependency-options.md`.
7. **HTTP Basic, checked in constant time.** `secrets.compare_digest()` accepts bytes or an ASCII-only `str`, so the docs encode the received username and password as UTF-8 bytes before comparing each with the expected bytes ✅[^basic]. A mismatch raises 401 `"Incorrect username or password"` with `WWW-Authenticate: Basic`, the same status as for missing credentials, and the header makes the browser prompt again ✅[^basic]. Why `==` leaks timing, and the standard-library details: `python/best-practices/security.md`.
8. **The 401/403 history.** Before 0.122.0 these classes answered a failed authentication with 403 Forbidden; from 0.122.0 they send 401 Unauthorized with a `WWW-Authenticate` header, following RFC 7235 and RFC 9110 ✅[^howto-403]. The release notes list the change (PR #13786, 2025-11-24) under Fixes and call the old 403 "less correct" ✅[^release].

## Worked example
One app on FastAPI 0.168.1 with four dependencies, called in the lab with `TestClient`, except row 2, which is the reference's own example:

| Request | Dependency | Result |
|---|---|---|
| `GET /bearer`, no `Authorization` header | `HTTPBearer()` | 401 `{"detail": "Not authenticated"}`, `WWW-Authenticate: Bearer` ✅[^lab] |
| `Authorization: Bearer deadbeef12346` | `HTTPBearer()` | `scheme` `"Bearer"`, `credentials` `"deadbeef12346"` ✅[^sec-ref] |
| `GET /bearer403`, no header | `HTTPBearer403`, a subclass whose `make_not_authenticated_error` returns `HTTPException(403, "Not authenticated")` | 403 `{"detail": "Not authenticated"}` ✅[^lab] |
| `Authorization: Basic !!!` | `HTTPBasic(auto_error=False)` | 401 `Not authenticated`, `WWW-Authenticate: Basic`; the handler never saw `None` ✅[^lab] |

The subclass in row 3 is the one the how-to page gives for clients that still need 403 ✅[^howto-403].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A route depends only on the scheme object | Any string after `Bearer`, or any non-empty API key, is accepted ✅[^oauth2-py][^apikey-py] | The classes extract; checking is your dependency's job |
| `HTTPBasic(auto_error=False)` with bad base64, non-ASCII text or no colon | Still 401, never `None` ✅[^http-py][^lab] | The reference promises `None` only "when the HTTP Basic authentication is not available" ✅[^sec-ref]; decoding errors raise unconditionally ✅[^http-py] |
| An empty API key (`x-api-key:` with no value) | Treated as missing: the error, or `None` ✅[^apikey-py] | `check_api_key` tests `if not api_key` ✅[^apikey-py] |
| A client written for FastAPI < 0.122.0 | Gets 401 where it expected 403 ✅[^howto-403] | Override `make_not_authenticated_error`, as in the Worked example, or update the client ✅[^howto-403] |
| `OpenIdConnect`, `HTTPDigest` | Declare the scheme but implement nothing more; `OpenIdConnect` does not use its URL ✅[^sec-ref] | Both are stubs that need a subclass ✅[^sec-ref] |
| `APIKeyCookie` | Reads the cookie but does not set it ✅[^sec-ref] | Issuing the cookie is your code |
| Order of scopes in the challenge | The scopes page lists `["me", "items"]` for its `/users/me/items/` example ✅[^scopes]; the lab got `security_scopes.scopes` `["items", "me"]` and `WWW-Authenticate: Bearer scope="items me"` ✅[^lab] | The path operation's scopes come first in 0.168.1 (`fastapi/dependencies/dependency-injection.md`); check membership, not position |
| Credentials compared with `==` | Leaks timing: an attacker can learn one more correct character per round and guess the credentials "in some minutes or hours" ✅[^basic] | `==` stops at the first differing character; `compare_digest()` does not ✅[^basic] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `OAuth2PasswordBearer` | Declares the password flow with `tokenUrl` and `scopes` ✅[^oauth2-py]; `/docs` lets the user pick scopes when authorizing ✅[^scopes] | Returns only a string; decoding and checks are yours ✅[^oauth2-py] |
| `HTTPBearer` | Returns scheme and credentials as an object ✅[^http-py] | Its OpenAPI model carries `bearerFormat` and a description, no token URL or scopes ✅[^http-py] |
| `HTTPBasic` | The browser shows its own login prompt on `WWW-Authenticate: Basic` ✅[^basic] | The browser sends the username and password in the header ✅[^basic]; malformed headers raise even with `auto_error=False` ✅[^http-py] |
| `APIKeyHeader` / `APIKeyQuery` / `APIKeyCookie` | A key in a header, a query parameter or a cookie ✅[^sec-tut] | No standard challenge ✅[^apikey-py]; storing and comparing keys is yours |

## Takeaways
- Never protect a route with the scheme object alone; depend on a function that verifies the token or key. [rule-candidate]
- Compare secrets with `secrets.compare_digest()` on bytes, never with `==`. [rule-candidate]
- With `auto_error=False`, still expect a 401 from `HTTPBasic` for a malformed `Basic` header.
- Expect 401 plus `WWW-Authenticate` for missing credentials on FastAPI ≥ 0.122.0; override `make_not_authenticated_error` (return, do not raise) only for clients that need 403. [rule-candidate]
- Check required scopes by membership, never by their order.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Security - FastAPI (tutorial intro)](https://fastapi.tiangolo.com/tutorial/security/) — FastAPI, living. Rank 1. Backs: the OpenAPI security schemes and flows, one tool per scheme. [^sec-tut]
- [Security Tools - FastAPI reference](https://fastapi.tiangolo.com/reference/security/) — FastAPI, living. Rank 1. Backs: `auto_error` and its uses, the `deadbeef12346` example, the login form, `SecurityScopes`, the `OpenIdConnect` and `HTTPDigest` stubs, `APIKeyCookie`. [^sec-ref]
- [fastapi/security/oauth2.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/oauth2.py) — FastAPI, 2026. Rank 1. Backs: bearer extraction, the flows in OpenAPI, the `Bearer` challenge, the password form fields. [^oauth2-py]
- [fastapi/security/http.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/http.py) — FastAPI, 2026. Rank 1. Backs: `HTTPBearer`, `HTTPDigest`, `HTTPBasic` parsing, results, challenges and the unconditional decoding error. [^http-py]
- [fastapi/security/api_key.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/api_key.py) — FastAPI, 2026. Rank 1. Backs: API key extraction, `check_api_key`, the `APIKey` challenge. [^apikey-py]
- [fastapi/security/open_id_connect_url.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/open_id_connect_url.py) — FastAPI, 2026. Rank 1. Backs: `OpenIdConnect` result and error. [^oidc-py]
- [OAuth2 scopes - FastAPI](https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/) — FastAPI, living. Rank 1. Backs: `Security`, `SecurityScopes`, the documented scope order, scope selection in `/docs`. [^scopes]
- [HTTP Basic Auth - FastAPI](https://fastapi.tiangolo.com/advanced/security/http-basic-auth/) — FastAPI, living. Rank 1. Backs: `compare_digest` with UTF-8 bytes, the Basic 401 and prompt, timing attacks. [^basic]
- [Use Old 403 Authentication Error Status Codes - FastAPI](https://fastapi.tiangolo.com/how-to/authentication-error-status-code/) — FastAPI, living. Rank 1. Backs: 403 before 0.122.0, 401 after, the `HTTPBearer403` override, returning instead of raising. [^howto-403]
- [Release Notes - FastAPI](https://fastapi.tiangolo.com/release-notes/) — FastAPI, living. Rank 1. Backs: PR #13786 in 0.122.0, "less correct". [^release]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p12` (the `Security()` signature, the scope order) and `p19` (`HTTPBearer` without a header, `HTTPBearer403`, `HTTPBasic(auto_error=False)` with `Basic !!!`, the scope challenge). [^lab]
- `fastapi/security/security-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/security/security-deep-dive.md` — the full investigation, with sources and pitfalls.
- `fastapi/security/jwt-bearer-auth.md` — the official password flow with JWT, built on these classes.
- `fastapi/security/cors.md` — `CORSMiddleware` options and behaviour.
- `fastapi/dependencies/dependency-injection.md` — `Security` and `SecurityScopes` as a mechanism, the cache key with scopes.
- `fastapi/dependencies/dependency-options.md` — every parameter of `Depends` and `Security`.
- `python/best-practices/security.md` — `compare_digest` and password hashing in Python.
- `web-apis/http-error-mapping.md` — choosing 401 versus 403.

---
schema: deep-dive/v1
topic: fastapi/security
status: verified
applies-to: ["FastAPI 0.168.1 (source at tag 0.168.1; docs pages fetched 2026-12-16)", "Starlette 1.10.0 (cors.py at tag 1.10.0; starlette.dev pages fetched 2026-12-16)", "PyJWT and pwdlib[argon2] as the FastAPI JWT tutorial uses them (the docs state no version)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: fastapi/security/security-utilities.md, on: 2026-12-16 }
  - { path: fastapi/security/jwt-bearer-auth.md, on: 2026-12-16 }
  - { path: fastapi/security/cors.md, on: 2026-12-16 }
tags: [fastapi, starlette, security, oauth2, jwt, pyjwt, pwdlib, argon2, bearer, http-basic, api-key, scopes, security-scopes, auto-error, www-authenticate, cors, preflight, middleware]
ranked-sources: true
---

# FastAPI security utilities, JWT bearer auth, scopes, HTTP Basic, API keys and CORS

## Summary
**TL;DR:** The classes in `fastapi.security` do two jobs: they declare a security scheme in the OpenAPI schema (so `/docs` shows an Authorize button), and they pull a credential out of the request. They do not check it. `OAuth2PasswordBearer` returns whatever string follows `Bearer` in the `Authorization` header, and the API key classes return any non-empty key value ✅[^oauth2-py][^apikey-py]. Your own dependency does the checking. In the official tutorial it decodes a JSON Web Token (JWT) with PyJWT and verifies passwords with pwdlib and Argon2 ✅[^jwt-tut]. Starlette's `CORSMiddleware` (CORS: Cross-Origin Resource Sharing) answers browser preflight requests itself and adds CORS headers to responses for requests that carry an `Origin` header ✅[^cors-tut].
**Use this when:** you add login, bearer tokens, OAuth2 scopes, HTTP Basic or API keys to a FastAPI app; you need the status code, `detail` and `WWW-Authenticate` header that each class sends; you set up `CORSMiddleware` or debug a missing `Access-Control-Allow-Origin` header; or you upgrade code written for FastAPI before 0.122.0 or from a tutorial that uses python-jose or passlib.
**Depth:** every class in `fastapi.security` at 0.168.1: what it reads, what it returns, what it declares in OpenAPI, and what it raises with `auto_error` on and off. Also: the official password flow with JWT, step by step; scopes with `Security` and `SecurityScopes`; HTTP Basic with `secrets.compare_digest`; Starlette 1.10.0's `CORSMiddleware` read from its source code (options, defaults, preflight, simple responses) and its place in the middleware stack; upgrade history and pitfalls. Out of scope: where a browser keeps tokens, token revocation and refresh rotation (see Related).

## 1. Mental model

### The problem
An API has to answer two questions for each request: who is calling (authentication), and what they may do (authorization). FastAPI's docs start from OAuth2, "a specification that defines several ways to handle authentication and authorization". OAuth2 does not specify how to encrypt the communication: it expects the application to be served over HTTPS ✅[^sec-tut].

A separate problem appears when a browser front end on one origin (scheme, host and port) calls an API on another origin. Under the same-origin policy, browser script can read a cross-origin response only if that response carries the right CORS headers ✅[^mdn].

### The thesis
FastAPI splits security in two:

- **Declaring and extracting (the framework).** `fastapi.security` has tools for each security scheme that OpenAPI defines ✅[^sec-tut]. Each tool shows up in the generated docs and reads the credential from the request.
- **Checking (your code).** Whether a token's signature is valid, whether a password is right, which scopes a caller holds: all of this is code you write in a dependency. The tutorials show how.

`CORSMiddleware` follows the same split. It adds headers, and the browser enforces them; it is not an access check on the server. Starlette's source says it answers a disallowed preflight with 400 only because that is more informative, since "its up to the browser to enforce the CORS policy" ✅[^cors-py].

### Analogy
A security class is a receptionist who takes your badge, reads the name printed on it and hands it to the manager without checking it against any list. The manager (your dependency) decides whether the badge is real and which doors it opens. If you show no badge at all, the receptionist turns you away at the desk, unless told to let badge-less visitors through (`auto_error=False`).

### Scope
This doc covers FastAPI 0.168.1, which the release notes list as the newest release, dated 2026-12-14 ✅[^release]. CORS is covered as implemented in Starlette 1.10.0. `Depends`, `Security` and `SecurityScopes` are used here for authorization; how the dependency system resolves and caches them belongs to the dependencies subtopic. Token storage in browsers, revocation and refresh tokens are covered in `security/jwt-storage-and-revocation-deep-dive.md`, which this doc does not repeat.

## 2. Concept architecture

### Security schemes in OpenAPI
OpenAPI defines these security schemes: `apiKey` (a key from a query parameter, a header or a cookie); `http` (bearer tokens, HTTP Basic, HTTP Digest); `oauth2`, whose ways of getting a token are called flows (`implicit`, `clientCredentials`, `authorizationCode`, and `password`, the one suited to handling authentication directly in the same application); and `openIdConnect`, which defines how to discover OAuth2 authentication data automatically ✅[^sec-tut].

### The classes and what they return
Each class is used as a dependency (`Depends(instance)`).

| Class | OpenAPI scheme it declares | Dependency result |
|---|---|---|
| `OAuth2PasswordBearer(tokenUrl=…)`, `OAuth2AuthorizationCodeBearer(authorizationUrl=…, tokenUrl=…)` | `oauth2` with a `password` flow (`tokenUrl`, `refreshUrl`, `scopes`), or an `authorizationCode` flow (`authorizationUrl`, `tokenUrl`, `refreshUrl`, `scopes`) | the token string after `Bearer` ✅[^oauth2-py] |
| `OAuth2`, `OpenIdConnect(openIdConnectUrl=…)` | `OAuth2` is the base class; you normally use one of its subclasses instead of inheriting from it. `OpenIdConnect` declares `openIdConnect` with `openIdConnectUrl`, but is only a stub that does not use that URL | the raw `Authorization` header value ✅[^sec-ref][^oauth2-py][^oidc-py] |
| `HTTPBearer`, `HTTPDigest`, `HTTPBasic` | `http`: an `HTTPBearerModel` with an optional `bearerFormat`, or the scheme `digest` or `basic`; `HTTPDigest` is a stub that does not implement the Digest scheme | `HTTPAuthorizationCredentials(scheme, credentials)` for the first two, where `scheme` and `credentials` are the `Authorization` header split at the first space; `HTTPBasicCredentials(username, password)` for `HTTPBasic` ✅[^http-py] |
| `APIKeyHeader(name=…)`, `APIKeyQuery(name=…)`, `APIKeyCookie(name=…)` | `apiKey` with `in` (header, query or cookie) and `name` | the key as a string ✅[^sec-ref] |


### The login form
`OAuth2PasswordRequestForm` collects `username` and `password` as form data, not JSON, because the OAuth2 password flow says so. Its `grant_type` field is optional but, when sent, must match `^password$` (`OAuth2PasswordRequestFormStrict` makes it required), and its `scope` string is split on whitespace into the list `form_data.scopes` ✅[^sec-ref][^oauth2-py].

### Scopes, `Security` and `SecurityScopes`
OAuth2 defines scopes as a list of strings separated by spaces; each string may have any format but should not contain spaces, and the scopes represent permissions. `Security(dependency, scopes=[...])` declares a dependency the way `Depends` does and also lists the scopes it requires; a parameter typed `SecurityScopes` receives the scopes required by all the dependencies in the same chain ✅[^scopes][^sec-ref].

### `auto_error`
Every class takes `auto_error`, `True` by default. With `True`, a request without the credential is cancelled with an error. With `False`, the dependency returns `None` instead. The reference names two uses: optional authentication, and authentication that may arrive in one of several ways, for example a cookie or an HTTP Bearer token ✅[^sec-ref].

## 3. How it works

### 3.1 Extracting the credential
- **OAuth2 bearer classes.** `OAuth2PasswordBearer` and `OAuth2AuthorizationCodeBearer` read the `Authorization` header and split off its scheme. If the header is missing or the scheme is not `bearer` (case-insensitive), they raise the class's error when `auto_error` is on and return `None` when it is off. Otherwise they return the rest of the header, unchecked ✅[^oauth2-py].
- **`HTTPBearer` and `HTTPDigest`.** They need a header with both a scheme and credentials, and the scheme must be `bearer` (or `digest`), ignoring case. Anything else gives the error or `None` ✅[^http-py].
- **`HTTPBasic`.** A missing header or a scheme other than `basic` gives the error or `None`. After that, the class base64-decodes the value as ASCII and splits it at the first colon. If decoding fails or there is no colon, it raises the error whatever `auto_error` says ✅[^http-py].
- **API key classes and `OpenIdConnect`.** An API key class reads its named header, query parameter or cookie; if the value is missing or empty, `check_api_key` raises the error when `auto_error` is on and returns `None` when it is off, and otherwise returns the value. `OpenIdConnect` gives the error or `None` for a missing `Authorization` header and returns any other value exactly as sent ✅[^apikey-py][^oidc-py].

Each class builds its error in a method, `make_not_authenticated_error`, that returns an `HTTPException`. Section 5 lists what each one returns.

### 3.2 The OAuth2 password flow with JWT (official tutorial)
A JWT encodes a JSON object as a long string. It is signed, not encrypted: anyone can read its contents, but the issuer can verify that it issued the token ✅[^jwt-tut].

1. **Login.** `POST /token` takes `OAuth2PasswordRequestForm`. If the username does not exist, `authenticate_user` still runs `verify_password` against a `DUMMY_HASH` computed at startup before it returns `False`. The tutorial says this keeps the response time roughly the same for valid and invalid usernames, so timing cannot be used to enumerate existing usernames. A failed login raises 401 with `detail` "Incorrect username or password" and `WWW-Authenticate: Bearer` ✅[^jwt-tut].
2. **Issuing the token.** `create_access_token` copies the data, sets `exp` to the current UTC time plus `expires_delta` (15 minutes when no delta is given) and signs it with `jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)`. The endpoint passes `{"sub": user.username}` and `ACCESS_TOKEN_EXPIRE_MINUTES`, then returns `Token(access_token=access_token, token_type="bearer")` ✅[^jwt-tut].
3. **Each later request.** `get_current_user` gets the token from `OAuth2PasswordBearer(tokenUrl="token")` and decodes it with `jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])`. A missing `sub`, an `InvalidTokenError`, or a `sub` that matches no user all raise 401 "Could not validate credentials" with `WWW-Authenticate: Bearer`. `get_current_active_user` then raises 400 "Inactive user" for a disabled account ✅[^jwt-tut].

### 3.3 Scopes in practice
1. **Declare them and put them in the token.** `OAuth2PasswordBearer(tokenUrl="token", scopes={"me": "Read information about the current user.", "items": "Read items."})` takes a dict from scope name to description, and the `/docs` authorize dialog lets the user pick which scopes to grant. The token endpoint writes `" ".join(form_data.scopes)` into a `scope` claim, next to `sub` ✅[^scopes].
2. **Require them.** `get_current_active_user` depends on `Security(get_current_user, scopes=["me"])`, and `/users/me/items/` depends on `Security(get_current_active_user, scopes=["items"])` ✅[^scopes].
3. **Collect and check them.** In `get_current_user`, `security_scopes.scopes` lists the scopes required by that function and by every dependency that uses it as a sub-dependency (its dependants); `scope_str` is the same list joined by spaces. The function sets `WWW-Authenticate` to `Bearer scope="<scope_str>"` when scopes are required and to `Bearer` otherwise, splits the token's `scope` claim on spaces, and raises 401 "Not enough permissions" for any required scope the token lacks ✅[^scopes].

Because `SecurityScopes` holds what each path operation's own dependency tree declares, one central function can verify the token while each path operation declares different scopes, checked independently for each path operation ✅[^scopes].

### 3.4 HTTP Basic with a constant-time comparison
`secrets.compare_digest()` accepts bytes, or a `str` that contains only ASCII characters, so the docs encode the received username and password to UTF-8 bytes before comparing each one with the expected bytes. If either comparison fails, the dependency raises 401 "Incorrect username or password" with `WWW-Authenticate: Basic`: the same status as for missing credentials, with the header that makes the browser show its login prompt again ✅[^basic].

### 3.5 What `CORSMiddleware` does with a request
1. **Preflight or not.** A request with an `Origin` header, method `OPTIONS` and an `Access-Control-Request-Method` header is a preflight, and the middleware answers it itself without calling the app. An origin passes when `allow_origins` contains `"*"`, when `allow_origin_regex` matches the whole origin, or when the origin is in `allow_origins`; the method must be in `allow_methods`; each requested header must be allowed unless `allow_headers` contains `"*"`, in which case the requested headers are mirrored back ✅[^cors-py].
2. **Preflight answer.** If any check fails, the answer is 400 with the text `Disallowed CORS ` followed by what failed (`origin`, `method`, `headers`, `private-network`); otherwise it is 200 `OK`. Both carry `Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network`, `Access-Control-Allow-Methods` and `Access-Control-Max-Age` ✅[^cors-py].
3. **Any other request.** The request goes on to the app. If it carried an `Origin` header, the middleware adds the CORS headers to the response. With a list of specific origins, an allowed origin is echoed back in `Access-Control-Allow-Origin`, and `Origin` is added to `Vary` ✅[^cors-py].

### 3.6 Where middleware and errors sit
Every Starlette application has two built-in middleware layers: `ServerErrorMiddleware`, always the outermost, which lets application exceptions return a custom 500 page (or a traceback in debug mode), and `ExceptionMiddleware`, which maps expected exceptions such as `HTTPException` to handlers; the middleware you add sits between them. A handled exception (`HTTPException`) becomes a response that goes back out through the normal middleware stack, while any other exception is an error that should bubble through the whole stack as an exception (error-logging middleware is expected to re-raise it) ✅[^st-mw][^st-exc]. In FastAPI, each `app.add_middleware()` or `@app.middleware()` call wraps the app, so the last one added is the outermost ✅[^fa-mw].

## 4. Worked examples

### 4.1 Reading a bearer header
For `Authorization: Bearer deadbeef12346`, `HTTPBearer` returns `HTTPAuthorizationCredentials` with `scheme` "Bearer" and `credentials` "deadbeef12346" ✅[^sec-ref].

### 4.2 The JWT tutorial end to end
The tutorial's user `johndoe` has the password `secret`, stored only as the Argon2 hash `"$argon2id$v=19$m=65536,t=3,p=4$wagCPXjifgvUFBzq4hqe3w$CYaIb8sB+wtD+Vu/P4uod1+Qof8h+1g7bbDlBID48Rc"`. After authorizing in `/docs` with those credentials, `GET /users/me/` returns `{"username": "johndoe", "email": "johndoe@example.com", "full_name": "John Doe", "disabled": false}`, and the later requests send only the token, in an `Authorization` header whose value starts with `Bearer` ✅[^jwt-tut].

### 4.3 Which scopes each path operation requires
In the scopes example, `security_scopes.scopes` is `["me", "items"]` for `read_own_items` (`/users/me/items/`), `["me"]` for `read_users_me` and `[]` for `read_system_status` (`/status/`). With no scope selected, a user can still reach `/status/` but gets a not-enough-permissions error on `/users/me/` and `/users/me/items/`; with `me` but not `items`, `/users/me/` works and `/users/me/items/` does not ✅[^scopes].

### 4.4 A preflight that fails on the method
Take `CORSMiddleware` with `allow_origins=["https://app.example.com"]` and the default `allow_methods`, `("GET",)`. A preflight from `https://app.example.com` that asks for `POST` passes the origin check but fails the method check, so the middleware answers 400 with the body `Disallowed CORS method` ✅[^cors-py].

### 4.5 Getting the old 403 back
A client that still expects 403 can get it from a subclass such as `HTTPBearer403(HTTPBearer)`, whose `make_not_authenticated_error` returns `HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authenticated")` ✅[^howto-403].

## 5. Reference & invariants

### Errors the classes send (FastAPI 0.168.1)
All of them use status 401 with `detail` "Not authenticated"; only the `WWW-Authenticate` header differs.

| Class | `WWW-Authenticate` |
|---|---|
| `OAuth2`, `OAuth2PasswordBearer`, `OAuth2AuthorizationCodeBearer`, `OpenIdConnect` | `Bearer`. OAuth2 defines no challenge; FastAPI uses `Bearer` as "probably the most common one" and suggests overriding the method for OAuth2 schemes not based on bearer tokens ✅[^oauth2-py][^oidc-py] |
| `HTTPBearer`, `HTTPDigest`, `HTTPBasic` | the model's scheme name in title case (`Digest` for `HTTPDigest`; the saved pages do not show the scheme value inside `HTTPBearerModel`); for `HTTPBasic`, `Basic realm="<realm>"` when `realm` is set, otherwise `Basic` ✅[^http-py] |
| `APIKeyHeader`, `APIKeyQuery`, `APIKeyCookie` | the custom challenge `APIKey`: no challenge is standardized for API keys, but HTTP requires a `WWW-Authenticate` header on a 401 ✅[^sec-ref] |

To change the error, override `make_not_authenticated_error`. It must return the exception instance, not raise it: FastAPI's internal code does the raising ✅[^howto-403].

### `CORSMiddleware` options (Starlette 1.10.0 source)
The defaults and the behaviour in the Notes column are those of `CORSMiddleware` at 1.10.0 ✅[^cors-py], except the advice on `allow_origin_regex`, which is from Starlette's docs.

| Option | Default | Notes |
|---|---|---|
| `allow_origins` | `()` | `"*"` allows every origin |
| `allow_methods` | `("GET",)` | `"*"` becomes `DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT, QUERY` |
| `allow_headers` | `()` | `Accept`, `Accept-Language`, `Content-Language` and `Content-Type` are always added to the allowed headers |
| `allow_credentials` | `False` | when `True`, preflight responses, and responses to requests with an `Origin`, carry `Access-Control-Allow-Credentials: true` |
| `allow_origin_regex` | `None` | must match the whole origin; Starlette's docs say to avoid `.*` and `.+`, which also match `/`, `@`, `#` and `?`, and to use classes like `[a-zA-Z0-9-]+` ✅[^st-mw] |
| `allow_private_network` | `False` | when `True`, a preflight with `Access-Control-Request-Private-Network` gets `Access-Control-Allow-Private-Network: true`; when `False`, it gets a 400 |
| `expose_headers` | `()` | sent as `Access-Control-Expose-Headers` |
| `max_age` | `600` | a maximum time in seconds for browsers to cache CORS responses ✅[^st-mw], sent as `Access-Control-Max-Age` |

`fastapi.middleware.cors.CORSMiddleware` is Starlette's class, provided by FastAPI for convenience, and a custom response header that browser script must read has to be listed in `expose_headers` ✅[^cors-tut][^fa-mw].

### Rules from the JWT, scopes and Basic tutorials
- Generate `SECRET_KEY` with `openssl rand -hex 32`, and do not use the value printed in the example. The example signs with `ALGORITHM = "HS256"` and sets `ACCESS_TOKEN_EXPIRE_MINUTES = 30` ✅[^jwt-tut].
- Install PyJWT with `uv add pyjwt`; for RSA or ECDSA signatures, install the extra `pyjwt[crypto]` ✅[^jwt-tut].
- Hash passwords with pwdlib, installed as `uv add "pwdlib[argon2]"`; Argon2 is the recommended algorithm. pwdlib also supports bcrypt but has no legacy algorithms; for outdated hashes the page recommends the passlib library ✅[^jwt-tut].
- `sub` should hold an identifier that is unique across the whole application, and it should be a string. When users, cars and blog posts could share an ID, you can prefix it to avoid collisions, for example `username:johndoe` ✅[^jwt-tut].
- Only put into a token the scopes the user is actually able to have, or scopes you have predefined; the example copies the requested scopes only for simplicity ✅[^scopes].
- Compare credentials with `secrets.compare_digest()`, not with `==` ✅[^basic].

## 6. Trade-offs, pitfalls & misconceptions

### "`OAuth2PasswordBearer` (or `HTTPBearer`) checks the token"
**Wrong.** At 0.168.1, `OAuth2PasswordBearer.__call__` checks only that the header exists and that its scheme is `bearer`, then returns the rest of the header, and `check_api_key` likewise returns any non-empty key ✅[^oauth2-py][^apikey-py]. **Harm:** a route that depends only on the scheme object accepts any string after `Bearer`, or any API key value. **Instead:** depend on a function such as `get_current_user` (§3.2) that decodes and verifies the token, or that compares the key with the keys you issued.

### "Missing credentials give 403"
**True only before FastAPI 0.122.0.** Before 0.122.0 the security utilities answered a failed authentication with 403 Forbidden; from 0.122.0 they answer 401 Unauthorized with a `WWW-Authenticate` header, citing RFC 7235 and RFC 9110 ✅[^howto-403]. The release notes list the change (PR #13786, 0.122.0, 2025-11-24) under Fixes, call the old 403 "less correct", and point code that depended on it to the override page ✅[^release]. **Harm:** code or clients that depended on 403 now get 401. **Instead:** update the clients, or override `make_not_authenticated_error` as in §4.5.

### "`CORSMiddleware` adds CORS headers to every response, including 500 errors"
**Wrong for unhandled exceptions.** Starlette's docs call it important to ensure that CORS headers are applied "even to error responses generated by unhandled exceptions", and recommend wrapping the whole application with `CORSMiddleware` so that a response from `ServerErrorMiddleware` still carries `Access-Control-Allow-Origin` ✅[^st-mw]. The reason is the stack in §3.6: an error that is not an `HTTPException` is meant to bubble out past the middleware you added ✅[^st-exc]. A FastAPI user reported it on 0.115.8: a route raising `Exception` returned no `access-control-allow-origin` header, while one raising `HTTPException` with status 500 did. The reporter's workaround is an `Exception` handler whose 500 response sets `access-control-allow-origin` itself, and Kludex's reply, marked as the answer, was "No plans", with a pull request documenting it in Starlette welcome ✅[^d13398]. **Harm:** without the header, the browser does not let the front-end script read the cross-origin error response ✅[^mdn].

**Trade-off.** Wrapping (`app = CORSMiddleware(app=app, ...)`) puts the headers on 500s. For middleware in general, though, the same page prefers the `middleware=` list, which keeps everything inside a single outermost `ServerErrorMiddleware` and preserves the top-level app instance ✅[^st-mw]. FastAPI's docs say `app.add_middleware()` makes sure the internal middlewares handle server errors and that custom exception handlers work properly ✅[^fa-adv-mw]. The handler workaround above comes from a single report.

### Wildcard origins together with credentials
⚖️ open conflict. Both sides are Rank 1:
- **The docs.** FastAPI's CORS tutorial says a `"*"` origin list will only allow certain types of communication, "excluding everything that involves credentials", and that none of `allow_origins`, `allow_methods` and `allow_headers` can be set to `['*']` if `allow_credentials` is `True`; yet the tutorial's own example sets `allow_credentials=True` together with `allow_methods=["*"]` and `allow_headers=["*"]` ✅[^cors-tut]. Starlette's docs say the same as the tutorial's text ✅[^st-mw].
- **Starlette 1.10.0's source code.** The middleware does not reject the combination. With `"*"` in `allow_origins` and `allow_credentials=True`, it echoes the request's origin instead of `*` (its comment: "If credentials are allowed, then we must respond with the specific origin instead of '*'"), and with `"*"` in `allow_headers` it mirrors the requested headers ✅[^cors-py].

Context, Rank 3: a browser blocks a credentialed response whose `Access-Control-Allow-Origin` is the literal `*`, and allows it when the header names the origin ✅[^mdn]. The FastAPI docs note on this combination was added in 0.61.2 and clarified in 0.115.13 as "wildcards and credentials are mutually exclusive" ✅[^release].

### "CORS keeps cross-site requests out of my API"
**Wrong.** CORS governs what the browser lets script read, and some requests do not trigger a preflight at all: anyone writing a server must already protect against CSRF (cross-site request forgery), because an HTML form can send such requests to any origin ✅[^mdn]. FastAPI 0.65.2 (CVE-2021-32677) fixed a CSRF hole for cookie-authenticated path operations that take JSON payloads: before it, FastAPI read a body as JSON even when `Content-Type` was not JSON, and `text/plain` requests are exempt from CORS preflights, so the browser sent them at once, with cookies ✅[^release]. **Harm:** below 0.65.2, such path operations accepted cross-site JSON sent as `text/plain`. **Instead:** stay on a fixed version, and do not treat `CORSMiddleware` as access control; for CSRF defences with cookies, see `security/jwt-storage-and-revocation-deep-dive.md`.

### "The JWT tutorial uses python-jose and passlib"
**Outdated.** The JWT docs moved from PyJWT to python-jose in 0.59.0 (2020-07-10), back to PyJWT in 0.111.1 (2024-07-14), and from passlib to pwdlib with Argon2 in 0.118.0 (2025-09-29) ✅[^release]. The answer marked accepted in the discussion (2024-04-23) gave python-jose's last release in 2021 and its security issues as the reasons to move, and a user reported a security alert for `ecdsa`, a python-jose dependency, whose vulnerability `ecdsa` will not fix ✅[^d9587]. **Harm:** code copied from a tutorial of that period pulls in an unmaintained library and that dependency. **Instead:** use PyJWT and `pwdlib[argon2]` as in §5. The saved pages do not say why passlib was dropped.

### Comparing secrets with `==`
**Harm:** `==` stops at the first character that differs, so a guess with a correct prefix takes some microseconds longer to answer; a program can measure that to learn one more correct letter at a time and, the docs say, guess the username and password "in some minutes or hours". **Instead:** use `secrets.compare_digest()`, which takes the same time whatever prefix matches ✅[^basic].

### `HTTPBasic(auto_error=False)` can still answer 401
The reference says that with `auto_error=False` the result is `None` "when the HTTP Basic authentication is not available" ✅[^sec-ref]. That covers a missing or non-Basic header only: a `Basic` header with bad base64, non-ASCII text or no colon still raises the 401 at 0.168.1 ✅[^http-py]. Optional-auth code must allow for it.

### `OpenIdConnect` and `HTTPDigest` are stubs
The OpenAPI `openIdConnect` scheme describes automatic discovery ✅[^sec-tut], but FastAPI's `OpenIdConnect` class does not use the OpenID Connect URL; both it and `HTTPDigest` need a subclass that implements the scheme ✅[^sec-ref].

### Docs that drift from the code
The FastAPI CORS tutorial's argument list has no `allow_private_network`, and its `allow_origin_regex` example is `'https://.*\.example\.org'` ✅[^cors-tut], the `.*` form Starlette's docs advise against (§5). Starlette 1.10.0 has `allow_private_network`, defaulting to `False` ✅[^cors-py].

## References
- [Security - FastAPI (tutorial intro)](https://fastapi.tiangolo.com/tutorial/security/) — FastAPI, living. Rank 1. Backs: OAuth2, HTTPS, OpenAPI security schemes and flows. [^sec-tut]
- [Security Tools - FastAPI reference](https://fastapi.tiangolo.com/reference/security/) — FastAPI, living. Rank 1. Backs: class descriptions, `auto_error`, API key challenge, OpenIdConnect and HTTPDigest stubs, `SecurityScopes`, the login form, credentials example. [^sec-ref]
- [fastapi/security/oauth2.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/oauth2.py) — FastAPI, 2026. Rank 1. Backs: OAuth2 flows in OpenAPI, token extraction, the `Bearer` challenge, the password form. [^oauth2-py]
- [fastapi/security/http.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/http.py) — FastAPI, 2026. Rank 1. Backs: `HTTPBearer`, `HTTPBasic`, `HTTPDigest` parsing, results and challenges. [^http-py]
- [fastapi/security/api_key.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/api_key.py) — FastAPI, 2026. Rank 1. Backs: API key extraction and `check_api_key`. [^apikey-py]
- [fastapi/security/open_id_connect_url.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/security/open_id_connect_url.py) — FastAPI, 2026. Rank 1. Backs: `OpenIdConnect` result and error. [^oidc-py]
- [OAuth2 with Password (and hashing), Bearer with JWT tokens - FastAPI](https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/) — FastAPI, living. Rank 1. Backs: the JWT flow, PyJWT, pwdlib, `SECRET_KEY`, `exp`, `sub`, the dummy hash, the worked example. [^jwt-tut]
- [OAuth2 scopes - FastAPI](https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/) — FastAPI, living. Rank 1. Backs: scopes, `Security`, `SecurityScopes`, the scope check and its example. [^scopes]
- [HTTP Basic Auth - FastAPI](https://fastapi.tiangolo.com/advanced/security/http-basic-auth/) — FastAPI, living. Rank 1. Backs: `compare_digest`, timing attacks, the Basic 401. [^basic]
- [CORS (Cross-Origin Resource Sharing) - FastAPI](https://fastapi.tiangolo.com/tutorial/cors/) — FastAPI, living. Rank 1. Backs: the re-export, the wildcard note and example, the argument list. [^cors-tut]
- [starlette/middleware/cors.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/middleware/cors.py) — Starlette, 2026. Rank 1. Backs: options and defaults, preflight and simple-response behaviour, the 400 comment. [^cors-py]
- [Middleware - Starlette](https://starlette.dev/middleware/) — Starlette, living. Rank 1. Backs: the middleware stack, CORS on error responses, wrapping versus the middleware list, `allow_origin_regex` advice, the wildcard note. [^st-mw]
- [Exceptions - Starlette](https://starlette.dev/exceptions/) — Starlette, living. Rank 1. Backs: handled exceptions versus errors. [^st-exc]
- [Middleware - FastAPI](https://fastapi.tiangolo.com/tutorial/middleware/) — FastAPI, living. Rank 1. Backs: `add_middleware` order, `expose_headers` for custom headers. [^fa-mw]
- [Advanced Middleware - FastAPI](https://fastapi.tiangolo.com/advanced/middleware/) — FastAPI, living. Rank 1. Backs: `add_middleware` and internal error handling. [^fa-adv-mw]
- [Release Notes - FastAPI](https://fastapi.tiangolo.com/release-notes/) — FastAPI, living. Rank 1. Backs: 0.168.1 as newest release, the 0.122.0 change, JWT library history, CVE-2021-32677, CORS doc notes. [^release]
- [Use Old 403 Authentication Error Status Codes - FastAPI](https://fastapi.tiangolo.com/how-to/authentication-error-status-code/) — FastAPI, living. Rank 1. Backs: the 403 to 401 change, the `make_not_authenticated_error` override. [^howto-403]
- [Cross-Origin Resource Sharing (CORS) - MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) — Mozilla, living. Rank 3. Backs: the same-origin policy, simple requests and CSRF, credentialed requests and `*`. [^mdn]
- [Is there any plan to document that CORS headers are not applied in ServerErrorMiddleware? (Discussion #13398)](https://github.com/fastapi/fastapi/discussions/13398) — fastapi/fastapi discussions, 2025. Rank 6. Backs: the 500 report, its workaround and the reply. [^d13398]
- [Why `python-jose` is still recommended in the documentation when it is nearly abandoned (Discussion #9587)](https://github.com/fastapi/fastapi/discussions/9587) — fastapi/fastapi discussions, 2023. Rank 6. Backs: why python-jose was dropped, the `ecdsa` alert. [^d9587]

## Related
- `security/jwt-storage-and-revocation-deep-dive.md` — where a browser keeps tokens, revocation, refresh token rotation, cookie attributes and CSRF.
- `web-apis/http-error-mapping.md` — choosing 401 versus 403, and problem-details bodies.
- `error-handling/index.md` — error design across languages.
- `python/best-practices/security.md` — `hmac.compare_digest`, password hashing with the standard library, tokens from `secrets`.
- `operations/config-at-startup.md` — loading secrets such as `SECRET_KEY` at startup.
- `javascript/browser/network-requests-in-depth.md` — the browser side of CORS: `fetch` credentials and `Access-Control-Allow-Credentials`.
- `fastapi/dependencies/index.md` — `Depends`, `Security` and `SecurityScopes` as a dependency-injection mechanism.
- `fastapi/async-and-lifecycle/index.md` — middleware in general.

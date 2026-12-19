# Plan: FastAPI security utilities and CORS (run 4 of 6)

Date: 2026-12-16. Run folder: `research/fastapi/security-2026-12-16/`.

## Question
What do FastAPI 0.168.1's security utilities (`fastapi.security`) and Starlette 1.10.0's `CORSMiddleware` actually do, what do they leave to the application, and how does the current official documentation tell you to build JWT bearer auth, scopes, HTTP Basic and API-key auth on them?

## Sub-questions per profile
- **taxonomy** — Name and define the parts: every class in `fastapi.security` (`OAuth2`, `OAuth2PasswordBearer`, `OAuth2PasswordRequestForm` / `OAuth2PasswordRequestFormStrict`, `OAuth2AuthorizationCodeBearer`, `OpenIdConnect`, `HTTPBearer`, `HTTPBasic`, `HTTPDigest`, `HTTPAuthorizationCredentials`, `HTTPBasicCredentials`, `APIKeyHeader` / `APIKeyQuery` / `APIKeyCookie`, `SecurityScopes`), the `Security` function, the `auto_error` parameter, and the OAuth2/OpenAPI terms the docs use (security scheme, flow, `tokenUrl`, bearer token, scope, `sub`). Must find: the official FastAPI security tutorial and API reference pages, and the class definitions in `fastapi/security/*.py` at tag 0.168.1.
- **ground-truth** — Exact behaviour of each class at 0.168.1: what it reads from the request, what it returns, what it puts in the OpenAPI schema, and the error it raises (status code, `detail`, `WWW-Authenticate` header) with `auto_error=True` and with `auto_error=False`; the official OAuth2 password flow with JWT tutorial (which JWT and password-hashing libraries it now uses, `SECRET_KEY`/algorithm, `exp` and `sub`, token creation and validation, the response shape `access_token`/`token_type`); Starlette 1.10.0 `CORSMiddleware` options and their defaults, how it answers a preflight, what `allow_credentials=True` does with `allow_origins=["*"]`, and the `Vary`/`Access-Control-*` headers it sets. Must find: the FastAPI and Starlette source at the pinned tags and the matching official doc pages.
- **practitioner** — How the official docs and maintainers use these in practice: OAuth2 scopes with `Security(..., scopes=[...])` and `SecurityScopes` (how required scopes are collected, how a `403`/`401` is raised with `WWW-Authenticate: Bearer scope="..."`), HTTP Basic with `secrets.compare_digest` and why, API keys from header/query/cookie, `CORSMiddleware` placement in the middleware stack, and combining several schemes with `auto_error=False`. Must find: the official advanced security pages, Starlette's middleware docs, and maintainer answers (GitHub discussions/issues on fastapi/fastapi or Kludex/starlette).
- **pitfall** — What goes wrong and the false beliefs: that `OAuth2PasswordBearer` validates the token (it only extracts it), that `HTTPBearer`/`APIKey*` return `401` vs `403` in a given version (upgrade history with versions), CORS headers missing on `500` responses or on errors raised outside the middleware, `allow_origins=["*"]` with credentials, CORS as a server-side protection, `==` comparison of secrets, scopes treated as authorization of a resource, the deprecated `python-jose`/`passlib` advice in older tutorials, and long-lived or non-expiring tokens. Must find: release notes, GitHub issues with a maintainer reply, and security-advisory or Rank 1-3 write-ups; each misconception with its harm.

## Out of scope (and where it lives)
- Where a browser stores tokens, revocation, refresh-token rotation, cookie attributes, BFF: `knowledge/security/jwt-storage-and-revocation-deep-dive.md` (link only).
- Status-code choice and problem details in general: `knowledge/web-apis/http-error-mapping.md`; error design: `knowledge/error-handling/`.
- `hmac.compare_digest`, password hashing in the standard library: `knowledge/python/best-practices/security.md` (link, do not repeat).
- Loading `SECRET_KEY` and settings at startup: `knowledge/operations/config-at-startup.md`; pydantic-settings itself belongs to run 5.
- `Depends`/`Security`/`SecurityScopes` as a DI mechanism (caching, resolution order): run 2 (dependencies). Middleware in general and its ordering mechanics: run 3. Testing auth with dependency overrides: run 5. Proxies, HTTPS termination: run 6.
- Full OAuth2/OIDC provider setup (authorization server, Keycloak, Auth0), session/cookie auth libraries, rate limiting, CSRF middleware.

## Settings
- `topic: fastapi/security` (the folder exists with an empty subtopic index).
- `MODE: full-verified`; `CAP: 4` sources per profile.
- Seeds: taxonomy `https://fastapi.tiangolo.com/tutorial/security/`; ground-truth `https://fastapi.tiangolo.com/tutorial/security/oauth2-jwt/`, `https://fastapi.tiangolo.com/tutorial/cors/`; practitioner `https://fastapi.tiangolo.com/advanced/security/oauth2-scopes/`, `https://fastapi.tiangolo.com/advanced/security/http-basic-auth/`; pitfall none. Fallback when the docs site refuses: `docs/en/docs/...` in fastapi/fastapi at tag 0.168.1.
- Versions to pin in `applies-to`: FastAPI 0.168.1, Starlette 1.10.0, and the JWT/hashing libraries the docs recommend (lab image: PyJWT 2.15.1, pwdlib 0.4.2).
- No code probes (the harness has no FastAPI image); open behaviour claims go to the report's "For the lab:" line.
- Feeds typed docs: security-utilities (concept), jwt-bearer-auth (how-to), cors (reference).

## Token estimate
- 4 workers at about 135k each: about 540k.
- Judge: up to 80 claims at about 2,600 tokens each, about 210k per round; 1 to 3 rounds: 210k to 630k.
- Orchestrator reading passages and writing: about 150k to 250k.
- Total: about 0.9M (one judge round) to 1.4M (two patch rounds).

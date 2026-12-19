---
schema: topic-index/v1
kind: subtopic
topic: fastapi/security
last-updated: 2026-12-16
---

# FastAPI security

FastAPI 0.168.1's security utilities and Starlette 1.10.0's `CORSMiddleware`: what each `fastapi.security` class reads, returns, declares in OpenAPI and raises with `auto_error` on and off, the 403 to 401 change of 0.122.0, `Security` and `SecurityScopes` in practice, HTTP Basic with constant-time comparison, API keys, the official OAuth2 password flow with PyJWT and pwdlib, and CORS options, preflight answers, credentials with wildcards and CORS headers on error responses. Not covered here: where a browser keeps tokens, revocation and refresh rotation (`security/jwt-storage-and-revocation-deep-dive.md`), third-party login with `OAuth2AuthorizationCodeBearer`, CSRF middleware, rate limiting and testing authentication.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [security-utilities.md](security-utilities.md) | concept | What each class extracts, declares and raises; `auto_error`; `Security` and scopes; HTTP Basic; API keys; 401 versus 403 | verified |
| [jwt-bearer-auth.md](jwt-bearer-auth.md) | how-to | The password flow with JWT: install, token endpoint, `sub` and `exp`, validation, scopes, requests to verify, troubleshooting | verified |
| [cors.md](cors.md) | reference | `CORSMiddleware` options and defaults, preflight answers, response headers, placement and 500s, wildcards with credentials | verified |
| [security-deep-dive.md](security-deep-dive.md) | deep-dive | The full investigation: source walk-through, worked examples, pitfalls and the open conflict on wildcards with credentials | verified |

## References
- [FastAPI tutorial: security](https://fastapi.tiangolo.com/tutorial/security/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

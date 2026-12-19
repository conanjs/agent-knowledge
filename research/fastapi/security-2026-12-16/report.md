# Run report: FastAPI security deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 FAIL, 4.0 (citations 5, ranks 5, grounding 2, structure 4): 71 of 77 supported, 3 unsupported, 3 overstated. Fixes: removed the `bearer` scheme value and the `Bearer` challenge stated for `HTTPBearer` (`fastapi/openapi/models.py` not saved); cited the unit of `max_age` (seconds); kept the sources' "should bubble" and "you can prefix `sub`". Round 2 PASS, 4.5 (5/5/4/4): 69 of 70 supported, 100% checkable; the judge checked all 53 core claims and a sample of 17 of the 25 pitfall claims. The doc has 78 ✅ claims.
2. **Tokens of the agents it started:** taxonomy 75,987; ground-truth 100,340; practitioner 91,023; pitfall 84,080; judge round 1 194,055; judge round 2 182,139; 727,624 in all, not counting the orchestrator's own work.
3. **Tier B ranks the judge gave:** 17 sources, all Rank 1 (FastAPI docs, FastAPI source at 0.168.1, Starlette `cors.py` at 1.10.0, starlette.dev); FastAPI pages counted Rank 3 where they back general OAuth2, OpenAPI or JWT claims.
4. **Proposed `source-ranks.json` rules (none added):** `fastapi.tiangolo.com/`, `starlette.dev/`, `github.com/fastapi/fastapi/`, `github.com/Kludex/starlette/` (repository rules, so issues and discussions stay Rank 6).
5. **Warnings left after the PASS:** §5 says an override "must return the exception instance, not raise it", where the source only shows its example returning it; §4.4 is traced from source code, not a run; §4.5 shows no request and response.
6. **Terms:** none dropped or renamed; `CORSMiddleware` and `preflight` added for later workers.
7. **Open conflict (§6, ⚖️):** wildcard origins with credentials: the FastAPI and Starlette docs say `["*"]` cannot be used with credentials; Starlette 1.10.0's code accepts it and echoes the request's origin.
8. **Quote check:** all judge quotes found (8 in round 1, 1 in round 2).
9. **Left out for want of a source:** the `scheme` value inside `HTTPBearerModel`; why the docs dropped passlib (PR #13917 not fetched); RFC 9700 on the implicit flow (not saved); an official example that checks an API key against stored keys or combines two schemes with `auto_error=False`; the signature of `Security()` and its `use_cache`.
10. **Not covered:** external identity providers with `OAuth2AuthorizationCodeBearer`, refresh tokens (linked to `security/jwt-storage-and-revocation-deep-dive.md`), CSRF middleware, rate limiting, testing auth.
11. **For the lab:** `HTTPBearer()`'s `WWW-Authenticate` with no header; CORS headers on a 500 with `add_middleware`, with an `Exception` handler, and with the app wrapped in `CORSMiddleware(app=app)`; `["*"]` with `allow_credentials=True`; `HTTPBasic(auto_error=False)` with `Basic !!!`; a `POST` preflight with the default `allow_methods`; `OAuth2PasswordRequestForm` with `grant_type=foo`; the `HTTPBearer403` override; an expired token with PyJWT 2.15.1; a token without the `items` scope.

## Caller's checks (2026-12-16)

- `evaluate-research.mjs verdict verdicts/round-2.json`: final PASS, 70 of 70 claims checked (100%, threshold 70%).
- Doc: `status: verified`, `last-verified: 2026-12-16`, 223 lines, 63 lines carrying ✅ markers.
- The go-ahead for step 2 came from the caller under V's request of 2026-12-16 (master plan §Status), not from V in chat.
- Wall clock: about 50 minutes for steps 2–10.
- All nine lab items ran as `p19` in `research/fastapi/lab-2026-12-16/`. The open conflict of item 7 is observed in the lab for Starlette 1.10.0: `["*"]` with credentials echoed the request's origin with `access-control-allow-credentials: true`. The `Security()` signature (`dependency`, `scopes`, `use_cache`) was printed by `p12`.

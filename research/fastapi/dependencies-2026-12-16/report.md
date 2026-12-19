# Run report: FastAPI dependencies deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 FAIL, 4.25 (citation integrity 5, rank compliance 5, factual grounding 3, Diátaxis rigor 4): 79 of 79 claims checkable, 75 supported, 4 overstated; the failing point was a "0.168.1" label on the docs diagram that the cited page does not show. Patched. Round 2 PASS, 4.75 (5/5/5/4), 79 of 79 supported. Validator and ledger checks passed in both rounds. No code probes (caller's instruction).
2. **Tokens of the agents it started:** taxonomy 65,553; ground-truth 90,805; practitioner 76,722; pitfall 87,223; judge round 1 179,534; judge round 2 173,602; 673,439 in all, not counting the orchestrator's own work.
3. **Tier B ranks the judge gave:** all 14 tier B sources Rank 1 (fastapi.tiangolo.com pages; files in github.com/fastapi/fastapi at tag 0.168.1).
4. **Proposed `source-ranks.json` rules (none added):** `fastapi.tiangolo.com/` 1; `github.com/fastapi/fastapi/` 1 (issues and discussions stay 6 under the existing rule).
5. **Terms:** dropped "Testing Dependencies with Overrides" (a page title for `dependency_overrides`); renamed "type alias (Annotated dependency)" to "`Annotated` type alias"; added `SecurityScopes` (backed in the doc by the OAuth2 scopes page).
6. **Conflicts:** none open. Settled by Rank 1: the default `scope`, the cache key, when the exit code runs, and the 0.121.0 release note saying `"request"` where the reference shows `"function"`. Rank 6 reports of what broke between 0.106 and 0.117 (middleware, streaming responses) kept in §6.
7. **Quote check:** one judge quote not found in round 1 (C16): real code at `utils.py` lines 386–387, joined onto one line by the judge. None in round 2.
8. **Left out for want of a source:** where app-level and `include_router` dependencies fall in the run order; whether a request-scoped `yield` resource is still usable in a background task on 0.168.1; whether `Security()` accepts `scope` or `max_concurrency`; shared mutable state in a class-instance dependency.
9. **Warnings left:** §4.3, §4.5, §4.6 describe their examples in prose, with no real request and output; §6.7 has no decision table.
10. **Not covered:** dependencies in WebSocket handlers, overriding lifespan dependencies in tests, how dependencies appear in OpenAPI.
11. **For the lab:** (1) order of `security_scopes.scopes` for `read_own_items` (docs `["me", "items"]`, `models.py` merges the parent's first); (2) is a request-scoped `yield` session still open inside a `BackgroundTasks` function; (3) does a `yield` dependency's exit code run before or after an `@app.middleware("http")` finishes; (4) run order of app, `include_router`, `APIRouter`, decorator and parameter dependencies; (5) do the original's sub-dependencies run when a dependency is overridden; (6) does a callable-instance override work with the same instance as the key; (7) is `Security(..., scope=..., max_concurrency=...)` accepted; (8) is one dependency used through both `Depends` and `Security(scopes=[...])` called once or twice; (9) does `scope="function"` close the resource before a `StreamingResponse` streams; (10) does a swallowed exception in a `yield` dependency give a 500 with no server log on 0.168.1.

## Caller's checks (2026-12-16)

- `node frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs verdict verdicts/round-2.json`: final PASS, 79 of 79 claims checkable (100%, threshold 70%).
- Doc: `status: verified`, `last-verified: 2026-12-16`, 234 lines, 57 lines carrying ✅ markers.
- The go-ahead for step 2 came from the caller under V's request of 2026-12-16 (master plan §Status), not from V in chat.
- Wall clock: about 52 minutes for steps 2–10.
- Lab items are run in `research/fastapi/lab-2026-12-16/` (probes `p12` onward).

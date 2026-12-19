# Run report: FastAPI request-flow deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** 80 of 80 claims checkable in every round. Round 1 FAIL (citations 5, ranks 5, grounding 2, structure 4): a "should" written as "must", an example wrongly called invalid JSON, a message labelled "Pydantic 2" that the page does not name, six missing conditions. Round 2 FAIL (5/5/3/4): the Summary's 422 sentence cited only the handler file, not the file that installs it as the default. Round 3 PASS (5/5/4/4); one minor finding left: §6 says a 2019 user changed the handler and saw the docs keep the old status code, while the 2019 comment only says the docs do not reflect the updated status code and the user who returned 400 posted in 2020.
2. **Tokens of the agents it started:** taxonomy 80,376; ground-truth 93,426; practitioner 76,382; pitfall 90,585; judges 190,132, 196,012 and 188,070; about 915k in all, not counting the orchestrator's own work.
3. **Tier B ranks the judge gave:** FastAPI docs pages, FastAPI source at 0.168.1, starlette.dev/routing and the asgiref spec Rank 1; the Honeybadger blog Rank 4; two claims about Starlette that cite FastAPI pages count as Rank 3 by class.
4. **Proposed `source-ranks.json` rules (none added):** Rank 1 for `fastapi.tiangolo.com/`, `github.com/fastapi/fastapi/`, `raw.githubusercontent.com/fastapi/fastapi/`, `www.starlette.dev/`, `raw.githubusercontent.com/django/asgiref/`; Rank 4 for `www.honeybadger.io/blog/`.
5. **Terms:** none dropped; "endpoint" and "route" kept as synonyms of path, as FastAPI's docs use them; added `Route`/`Router` (Starlette), `APIRoute`/`APIRouter`, `response_model`, return type annotation, request body.
6. **Open conflicts (§6):** the Extra Models page's code uses `response_model=PlaneItem | CarItem` while its text says that form raises an error and `Union` is needed; the Honeybadger post contradicts itself on whether the server keeps running after an unhandled exception.
7. **Quote check:** one quote the round-2 judge attributed to the Handling Errors page (`status_code=422, content={"detail": ...}`) is in `exception_handlers.py`, not on that page.
8. **Left out for want of a source:** the default response description's capitalisation; the status of a `ResponseValidationError`; query/header/cookie parameter models, `operation_id`, `responses`; mixing `Form` and a JSON body; the error when `python-multipart` is missing; the keys of a Pydantic 2.14.4 error item; how Starlette's `ExceptionMiddleware` picks a handler for parent classes; the default 422 response in OpenAPI; a Uvicorn 0.57.0 source.
9. **Not covered:** WebSockets, custom response classes, the details of `jsonable_encoder`.
10. **For the lab:** a handler for `fastapi.HTTPException` and the router's 404; `ResponseValidationError`'s status and body; `response_model=PlaneItem | CarItem` on Python 3.15; a JSON body with no `Content-Type` under `strict_content_type=True`; malformed JSON and its `loc`; a `Form` parameter without `python-multipart`; the 422 item keys on Pydantic 2.14.4; `/openapi.json` after a route is added at runtime; "Successful Response" or "Successful response"; a path parameter with a default.

## Caller's checks (2026-12-16)

- `evaluate-research.mjs verdict verdicts/round-3.json`: final PASS, 80 of 80 claims checkable (100%, threshold 70%).
- Doc: `status: verified`, `last-verified: 2026-12-16`, 273 lines, 76 lines carrying ✅ markers.
- The go-ahead for step 2 came from the caller under V's request of 2026-12-16 (master plan §Status), not from V in chat.
- Wall clock: about 75 minutes for steps 2–10.
- Lab items run as `p07`, `p08` (before this report) and `p20` in `research/fastapi/lab-2026-12-16/`.

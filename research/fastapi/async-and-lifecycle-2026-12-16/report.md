# Run report: FastAPI async and lifecycle deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4): one critical finding (§3.5 put `_DefaultLifespan` on `FastAPI()` where the source shows it in `APIRouter`) and 4 overstated claims, all patched. Round 2 PASS, 4.5 (5/5/4/4): 78 supported, 2 overstated. 80 of 80 claims checkable in both rounds. 18 sources.
2. **Tokens of the agents it started:** taxonomy 59,053; ground-truth 95,502; practitioner 83,316; pitfall 98,025; judge round 1 181,638; judge round 2 193,410; 710,944 in all, not counting the orchestrator's own work.
3. **Tier B ranks the judge gave:** fastapi.tiangolo.com (7 pages) 1; fastapi/fastapi source at 0.168.1 (2 files) 1; starlette.dev (2 pages) 1; Kludex/starlette source at 1.10.0 (2 files) 1; AnyIO docs at 4.16.0 1; goshippo.com blog 4.
4. **Proposed `source-ranks.json` rules (none added):** `fastapi.tiangolo.com/` 1, `starlette.dev/` 1, `github.com/fastapi/fastapi/` 1, `github.com/Kludex/starlette/` 1, `github.com/agronholm/anyio/` 1, `goshippo.com/blog/` 4.
5. **Terms:** "external threadpool" renamed "external thread pool" (the knowledge base's spelling); "capacity limiter" replaced by AnyIO's own name, "default worker thread limiter". None dropped.
6. **Open conflicts:** §6.7, a WebSocket broadcast across several workers without an external service (both sides Rank 6, one discussion); §6.11, when `yield` cleanup and background tasks run relative to middleware (the FastAPI middleware page and the 0.168.1 source disagree, both Rank 1). Two practitioner-ledger conflicts judged a condition one page leaves out (the shared 40-token pool), written up in §6.3.
7. **Quote check:** one judge quote not found in round 1 (C24, a line with a code comment); none in round 2.
8. **Warnings left:** §6.1 "only sync handlers" and §6.8 "`proxy_buffering off` alone fixes buffering" are minor overstatements; §4.5, §4.7, §4.8 show no input and output.
9. **Left out for want of a source:** background tasks lost on a crash or restart; an exception in one background task stopping later ones (only on starlette.dev/background/, saved but in no ledger); where FastAPI places `ExceptionMiddleware` relative to user middleware; how lifespan state reaches `request.state`; WebSocket close codes other than 1008; a worked `run_in_threadpool` / `anyio.to_thread` example; ARQ; CORS middleware order.
10. **Not covered:** Uvicorn behaviour; `UploadFile`; context copying and cancellation shielding in worker threads, `asyncio`'s own executor, JSON Lines streaming and `FileResponse` headers (sourced, cut for the 80-claim cap).
11. **For the lab:** a 41st concurrent `def` call when 40 tokens are busy; a plain `def` WebSocket endpoint; the order of function-scope and request-scope `yield` cleanup, background tasks and the middleware's response path (§6.11); whether a sync `yield` dependency's setup and cleanup run in the thread pool, and whether a sync `on_event` startup handler blocks the loop; an exception in one background task and the later ones; `BaseHTTPMiddleware` reading the body in `dispatch` on Starlette 1.10.0; a client disconnect mid-`StreamingResponse` under Uvicorn 0.57.0; Nginx buffering of a plain `StreamingResponse`; a sync class dependency; how lifespan state reaches `request.state`.

## Caller's checks (2026-12-16)

- `evaluate-research.mjs verdict verdicts/round-2.json`: final PASS, 80 of 80 claims checkable (100%, threshold 70%).
- Doc: `status: verified`, `last-verified: 2026-12-16`, 249 lines, 68 lines carrying ✅ markers.
- The go-ahead for step 2 came from the caller under V's request of 2026-12-16 (master plan §Status), not from V in chat.
- Wall clock: about 59 minutes for steps 2–10.
- Lab items are run in `research/fastapi/lab-2026-12-16/` (probes `p15` onward); the 41st-call wait and lifespan state on `request.state` were already shown by `p01` and `p09`. Nginx buffering was not run (no proxy in the lab).

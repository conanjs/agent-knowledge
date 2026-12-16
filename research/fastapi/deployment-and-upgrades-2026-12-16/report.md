# Run report: FastAPI deployment and upgrades deep dive

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files). The caller's checks follow.

## Orchestrator's report (2026-12-16)

1. **Verdict:** 79 of 79 claims checkable every round. Round 1 FAIL, 4.25 (citations 5, ranks 5, grounding 3, structure 4): one critical error (an unbacked one-line definition of spawn versus pre-fork), hedges dropped ("examples", "in most cases", Gunicorn's "you probably want to"), one wrong cite on the `ORJSONResponse` deprecation. Round 2 FAIL, 3.75 (5/4/2/4): four critical errors with one cause, a §5.2 heading naming "Uvicorn 0.57.0" where uvicorn.dev names no version. Round 3 PASS, 4.5 (5/5/4/4).
2. **Warnings left after the PASS:** the Summary and §6.1 drop "by default" (reload off, `0.0.0.0` and `127.0.0.1`) and §6.1 adds "only"; app discovery in §3.1 ignores a configured entrypoint, which `cli.py` checks first; table 5.6 generalises the 0.125.0 note ("dropping a Python version is breaking only for visibility") to the 0.162.6 drop of Python 3.10.
3. **Tokens of the agents it started:** taxonomy 82,181; ground-truth 117,625; practitioner 69,789; pitfall 122,060; judges 198,289, 201,715, 205,417; 997,076 in all, not counting the orchestrator's own work.
4. **Tier B ranks the judge gave:** 17 Rank 1 (fastapi.tiangolo.com, uvicorn.dev, docs.pydantic.dev, and code at tags in github.com/fastapi/fastapi, fastapi/fastapi-cli, Kludex/uvicorn); render.com/articles Rank 4.
5. **Proposed `source-ranks.json` rules (none added):** `fastapi.tiangolo.com/`, `uvicorn.dev/`, `docs.pydantic.dev/`, `github.com/fastapi/fastapi/`, `github.com/fastapi/fastapi-cli/`, `github.com/Kludex/uvicorn/` Rank 1; `render.com/articles/` Rank 4.
6. **Terms:** none dropped or renamed. The Uvicorn docs moved from www.uvicorn.org (DNS lookup now fails) to uvicorn.dev; uvicorn.dev was seeded instead.
7. **Open conflict (§6.9):** whether Gunicorn with Uvicorn workers is still recommended: Uvicorn's docs say yes; FastAPI's Docker guide says `--workers` removes the reason. Six others settled by Rank 1: `--proxy-headers` versus `--forwarded-allow-ips`, which `X-Forwarded-*` headers are read, the client port, where to set `root_path`, `root_path` in both app and server, the outdated "Pydantic above 1.0.0" line on the versions page.
8. **Quote check:** every judge quote found in all three rounds.
9. **Left out for want of a source:** the default of `--timeout-graceful-shutdown`; which release set the `starlette>=1.6.0` floor; whether `@app.on_event` warns in 0.168.1; `ORJSONResponse` at runtime in 0.168.1; any official worker-count formula. Starlette 1.0's removals rest only on a Rank 6 page (§6.13), which dates 1.0.0 to 2026-03-22 while FastAPI 0.133.0 (2026-02-24) already "adds support for Starlette 1.0.0+"; unresolved.
10. **Not covered:** other ASGI servers, HTTP/2 and HTTP/3, cloud-vendor guides.
11. **For the lab:** forwarded headers from a non-trusted address and `FORWARDED_ALLOW_IPS`; `X-Forwarded-Host`/`-Port` and `request.url`; the client port from `X-Forwarded-For: 1.2.3.4:5678`; shell-form versus exec-form `CMD`; an in-flight request on `SIGTERM` with no `--timeout-graceful-shutdown`; `@app.on_event` on 0.168.1; `FastAPI(root_path=...)` deprecation and doubling; `ORJSONResponse`/`UJSONResponse` imports; JSON speed of a response model versus `JSONResponse`; `uvicorn --workers` after `kill -9`, signals and memory per worker.

## Caller's checks (2026-12-16)

- `evaluate-research.mjs verdict verdicts/round-3.json`: final PASS, 79 of 79 claims checkable (100%, threshold 70%).
- The go-ahead for step 2 came from the caller under V's request of 2026-12-16 (master plan §Status), not from V in chat.
- Wall clock: about 70 minutes for steps 2–10.
- Lab items run as `p21` and `p22-cmd-form/` in `research/fastapi/lab-2026-12-16/`. Not run: the JSON-speed comparison (a benchmark needs repeated runs; the lab keeps to one run per claim), `SIGTTIN`/`SIGTTOU`/`SIGHUP` and memory per worker. A trusted address other than loopback was simulated by setting `--forwarded-allow-ips` to an address the client does not have.

## Synthesis (2026-12-16)

- Typed docs in `knowledge/fastapi/deployment-and-upgrades/`: `running-in-production.md` (how-to), `behind-a-proxy.md` (concept), `versions-and-upgrades.md` (reference); the deep dive copied unchanged except `synthesized-into`.
- Lab probes `p21` and `p22-cmd-form` (`research/fastapi/lab-2026-12-16/`) back the forwarded-header, `--root-path`, `SIGTERM`, worker-restart, `on_event` and `CMD`-form claims.
- Version facts not in this run's `cache/` were read on 2026-12-16 from the PyPI JSON API (fastapi 0.168.1, starlette, pydantic, uvicorn, fastapi-cli) and python.org (Python 3.15.3); they are cited as Rank 1 URLs in `versions-and-upgrades.md`, and no copy is kept in this run.
- Left out for want of a source: the default of `--timeout-graceful-shutdown`; which FastAPI release raised the Starlette floor to `>=1.6.0`; how `ORJSONResponse` behaves at run time on 0.168.1; an official worker-count formula; whether `UVICORN_*` variables apply under `fastapi run`.

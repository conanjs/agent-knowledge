# Research plan: FastAPI in the knowledge base

Status: **done** (2026-12-16) · Written 2026-12-16 · V asked on 2026-12-16 for FastAPI to be researched end to end, collected, compiled and synthesized into a topic with best practices; this plan takes that request as approval of each run's `plan.md` when it stays inside sections 3 to 5.

## 1. Goal

Explain how a FastAPI application works and how to build, test and run one well, from the official documentation and the source of FastAPI, Starlette, Pydantic and Uvicorn at the versions current on 2026-12-16, with behaviours the documentation does not settle run once in a small lab.

The result is a new topic `knowledge/fastapi/`: one research run per subtopic (a verified deep dive), each deep dive synthesized into small typed docs, then a topic index, a learning path and `best-practices.md` (numbered practices, each with its evidence).

| In scope | Out of scope |
|---|---|
| FastAPI, and the parts of Starlette, Pydantic and Uvicorn a FastAPI user meets | The Python language and `asyncio` themselves → `knowledge/python/` |
| How a request flows, dependency injection, async and threads, lifecycle, middleware, WebSockets, streaming | Cross-language concurrency theory → `knowledge/concurrency/` |
| Security utilities (OAuth2, JWT bearer, API keys), CORS, errors, settings, structure, data access, testing, deployment, performance, upgrades | Token storage and revocation design → `knowledge/security/`; HTTP error-to-status design → `knowledge/web-apis/`; error design in general → `knowledge/error-handling/`; PostgreSQL itself → `knowledge/postgresql/`; config and logging in general → `knowledge/operations/` |
| | Other Python web frameworks (Django, Flask, Litestar) except as a one-line contrast |

## 2. Versions (official release pages, read 2026-12-16)

| Package | Current release | Released | Requires | Source |
|---|---|---|---|---|
| FastAPI | 0.168.1 | 2026-12-14 | Python ≥ 3.11; `starlette>=1.6.0`, `pydantic>=2.9.0`, `anyio>=4.1.0`, `opentelemetry-api>=1.44.0` | PyPI JSON API `pypi.org/pypi/fastapi/json`; GitHub releases `fastapi/fastapi` (0.168.0 on 2026-12-11, 0.167.0 on 2026-12-10) |
| Starlette | 1.10.0 | 2026-10-24 | Python ≥ 3.11; `anyio>=4.0.0,<5` | PyPI |
| Pydantic | 2.14.4 (pydantic-core 2.50.5) | 2026-11-19 | Python ≥ 3.10 | PyPI |
| Uvicorn | 0.57.0 | 2026-12-14 | Python ≥ 3.11 | PyPI |
| Python | 3.15.3 (also 3.14.11, 3.13.18 maintained) | 2026-12-08 | — | python.org downloads API |
| pydantic-settings | 2.16.4 | 2026-12-03 | — | PyPI |
| SQLAlchemy | 2.1.10 | 2026-12-04 | — | PyPI |
| SQLModel | 0.0.50 | 2026-11-13 | `SQLAlchemy>=2.0.14,<2.2.0`, `pydantic>=2.11.0` | PyPI |
| HTTPX | 0.29.0 | 2026-11-26 | — | PyPI |
| fastapi-cli | 0.0.34 | 2026-11-13 | `uvicorn[standard]` | PyPI |
| python-multipart | 0.0.34 | 2026-11-16 | — | PyPI |

Every doc's `applies-to` names these versions. The research workers read the documentation as served on the run date; a claim about a version older than these is kept only as upgrade history.

## 3. Target layout

```
knowledge/fastapi/
├── index.md                      topic index
├── learning-path.md              reference: reading order, and a map of the official docs (Learn, Advanced, Deployment, How-to) to these docs
├── best-practices.md             reference: FB-1 … FB-n, each with its evidence
├── lab-setup.md                  how-to: the container lab behind the lab claims
├── request-flow/                 run 1
├── dependencies/                 run 2
├── async-and-lifecycle/          run 3
├── security/                     run 4
├── applications/                 run 5
└── deployment-and-upgrades/      run 6
```

Each subtopic holds `index.md`, the run's deep dive (`<subtopic>-deep-dive.md`, `deep-dive/v1`, `ranked-sources: true`) and the typed docs synthesized from it.

## 4. Runs

Each run is one `research-orchestrator` run (`frameworks/knowledge/agents/research-orchestrator/body.md`), `RUN = research/fastapi/<slug>-2026-12-16`, `MODE: full-verified`, `CAP: 4`. No code probes inside the runs: the harness's `python3` image has no FastAPI, so behaviour the documentation does not settle goes to the lab (section 6).

| # | Run slug | Subtopic | Question | Typed docs planned (synthesis) |
|---|---|---|---|---|
| 1 | `request-flow` | `request-flow/` | How does a request travel through a FastAPI app: ASGI and the server, Starlette's routing underneath, path operations and parameter sources, request validation and response serialization with Pydantic (`response_model`, return types, filtering), OpenAPI generation, and the error path (`HTTPException`, `RequestValidationError`, exception handlers)? | `request-lifecycle.md` (concept), `validation-and-serialization.md` (concept), `parameters-and-openapi.md` (reference), `error-handling.md` (concept) |
| 2 | `dependencies` | `dependencies/` | How does the dependency-injection system resolve `Depends`: the graph, sub-dependencies, caching per request, `Annotated` aliases, class dependencies, dependencies on decorators, routers and the app, `yield` dependencies with their exit timing and scopes, and `Security` with scopes? | `dependency-injection.md` (concept), `yield-dependencies-and-scopes.md` (concept), `dependency-options.md` (reference) |
| 3 | `async-and-lifecycle` | `async-and-lifecycle/` | When does FastAPI run a handler or dependency in the event loop and when in the thread pool, what does blocking do, and how do background tasks, lifespan, middleware (pure ASGI and `BaseHTTPMiddleware`), WebSockets and streaming responses (including server-sent events) behave? | `async-def-vs-def.md` (concept), `lifespan-and-background-tasks.md` (concept), `middleware.md` (concept), `websockets-and-streaming.md` (concept) |
| 4 | `security` | `security/` | What do FastAPI's security utilities do and not do: OAuth2 password and bearer flows, JWT validation, OAuth2 scopes, HTTP Basic, API keys in header, query or cookie, and how CORS middleware is configured and fails? | `security-utilities.md` (concept), `jwt-bearer-auth.md` (how-to), `cors.md` (reference) |
| 5 | `applications` | `applications/` | How is a larger FastAPI app built: `APIRouter` and bigger-application layout, dependencies per router, settings with pydantic-settings, database access with SQLAlchemy 2 async sessions and SQLModel (session per request, transactions), and testing (`TestClient`, async tests with HTTPX, dependency overrides, lifespan in tests)? | `project-structure.md` (concept), `settings.md` (how-to), `database-sessions.md` (concept), `testing.md` (how-to) |
| 6 | `deployment-and-upgrades` | `deployment-and-upgrades/` | How is a FastAPI app run in production: `fastapi run` and Uvicorn workers, process managers, containers, HTTPS and proxies (`root_path`, forwarded headers), and what changed in recent releases (Pydantic v1 support, Python floors, Starlette 1.x, deprecations), with what affects performance? | `running-in-production.md` (how-to), `behind-a-proxy.md` (concept), `versions-and-upgrades.md` (reference) |

Profile sub-questions follow one template, so the deep dives line up:

| Profile | Must find |
|---|---|
| `taxonomy` | FastAPI's own names for the parts (path operation, path operation function, dependency, sub-dependency, dependable, lifespan, …) and which part belongs to Starlette, Pydantic or Uvicorn |
| `ground-truth` | The official docs page and the source at tag 0.168.1 (Starlette 1.10.0, Pydantic 2.14.4, Uvicorn 0.57.0) for each mechanism, with exact defaults and the docs' own MUST/SHOULD |
| `practitioner` | The official tutorials' worked examples, the maintainers' release notes and talks, vendor engineering posts with real inputs and outputs |
| `pitfall` | Misconceptions and failure modes with their harm: GitHub discussions and issues, Stack Overflow, release-note fixes with the version that fixed them |

Seeds per run (to be confirmed by the workers): the FastAPI docs pages for that area (`fastapi.tiangolo.com/tutorial/…`, `/advanced/…`, `/deployment/…`), `fastapi.tiangolo.com/release-notes/`, the Starlette docs page for the matching feature (`starlette.dev` or `www.starlette.io`), the Pydantic docs page for serialization, the Uvicorn deployment and settings pages.

**Waves.** Eight other sessions fetch sources at the same time, so the runs go in two waves of three: wave 1 runs 1, 2, 3; wave 2 runs 4, 5, 6. Each orchestrator writes its `plan.md` first; the caller checks it against this section before sending `APPROVED: yes`.

## 5. Synthesis

After each run's PASS: the typed docs in section 4, each with `derived-from:` the deep dive and its facts cited to the original sources; the deep dive's `synthesized-into` filled in. Then, at the topic root:

- `learning-path.md`: a reading order in stages, and a map of every section of the official documentation to these docs, saying what is not covered.
- `best-practices.md`: numbered practices `FB-1` …, each with its situation, practice, when it applies and its evidence (an official source, through the doc that explains it, or a lab run).
- `lab-setup.md`: how the lab was run, and the list of probes behind lab claims.

## 6. Lab

A container lab (`python:3.15.3-slim`, the versions in section 2 pinned with `pip install`) runs once each behaviour claim the documentation leaves open, for example: how many sync handlers run at once (the thread-pool limit), a blocking call inside `async def` stalling other requests, the exit timing of a `yield` dependency relative to the response and to background tasks, `BaseHTTPMiddleware` and streaming, dependency caching within a request. Files go in `research/fastapi/lab-2026-12-16/`; images, volumes and caches are removed afterwards.

## 7. Cost estimate

From the measured software-roles runs (a run with its agents: about 0.64M tokens with no patch round) and the orchestrator's figures (a worker about 135k at CAP 4, a judge about 2,600 tokens per claim):

| Part | Arithmetic | Tokens |
|---|---|---|
| One run, no patch round | measured | ~0.65M |
| One run, worst case (two patch rounds) | 0.65M + 2 × 0.21M | ~1.1M |
| Six runs | 6 × 0.65M to 6 × 1.1M | ~3.9M to 6.6M |
| Synthesis, root docs, lab, review | assumed | ~1.0M |
| **Total** | | **~5M to 7.6M** |

## 8. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| FastAPI ships often (five releases between 2026-12-05 and 2026-12-14) | Docs go stale fast | `applies-to` names 0.168.1; `versions-and-upgrades.md` lists what changed |
| The docs site moves or rate-limits under nine parallel sessions | Workers fail to save pages | Two waves; the fetch tool backs off on 429/503; fall back to the docs' Markdown in the `fastapi/fastapi` repository at tag 0.168.1 |
| Community advice (blogs, Stack Overflow) dominates search results | Rank 6 may back only pitfalls | Ground-truth from docs and source; pitfalls keep Rank 6 with its rank |
| The harness has no FastAPI image | No code probes in runs | Lab in section 6, by the caller |

## 9. Done means

- Each subtopic has a deep dive with judge verdict PASS (`status: verified`), or `draft` with a **Known issues:** line.
- Every typed doc in section 4 exists, `derived-from` its deep dive, and is listed in its subtopic index.
- `learning-path.md` and `best-practices.md` exist; every practice has evidence.
- `pnpm run verify-before-commit` passes; the `review-knowledge-doc` skill ran; the work is committed locally on the session branch (not pushed).

## 10. Outcome

All six runs ended in a judge PASS (`status: verified`), run as planned in two waves of three. Each run's `report.md` holds the orchestrator's report and the caller's checks.

| Run | Rounds to PASS | Claims checkable | Tokens of the agents it started |
|---|---|---|---|
| `request-flow` | 3 | 80 of 80 | 914,983 |
| `dependencies` | 2 | 79 of 79 | 673,439 |
| `async-and-lifecycle` | 2 | 80 of 80 | 710,944 |
| `security` | 2 | 70 of 70 | 727,624 |
| `applications` | 2 | 79 of 79 | 650,741 |
| `deployment-and-upgrades` | 3 | 79 of 79 | 997,076 |

The six runs' agents used 4,674,807 tokens, not counting the orchestrators, the synthesis agents or this session; the estimate in section 7 was 5M to 7.6M in all.

**Synthesis.** Each deep dive was copied unchanged (except `synthesized-into`) into its subtopic as `<subtopic>-deep-dive.md`, then split into the typed docs of section 4: 21 typed docs across the six subtopics, all `verified`. At the topic root: `learning-path.md` (seven reading stages and a map of the 154 nav entries of the docs at 0.168.1), `best-practices.md` (`FB-1` to `FB-40`) and `lab-setup.md`.

**Lab.** `research/fastapi/lab-2026-12-16/`: 22 probes in `python:3.15.3-slim` with every package pinned, each run once; results in its `README.md` and `out/`. The lab settled the runs' "For the lab" items on thread-pool limits, `yield` cleanup order, `SecurityScopes` order, overrides, `TestClient` and lifespan, CORS defaults, proxy headers, signals and the `CMD` form. The items left out the first time were run the same day for T-zfz6w6 as `p23` to `p27` (JSON speed, a dependency override under two module names, `case_sensitive` on Linux and on the Windows host, per-worker memory with `SIGTTIN`/`SIGTTOU`, nginx 1.29.8 buffering), each once, and added to the subtopic docs and to `best-practices.md` as `FB-41` to `FB-44`. The lab images were removed after the runs; the files are kept.

**Left for V.**
- The source-rank rules the runs proposed (Rank 1 for `fastapi.tiangolo.com/`, `github.com/fastapi/fastapi/`, `starlette.dev/`, `github.com/Kludex/starlette/`, `uvicorn.dev/`, `docs.sqlalchemy.org/`, `sqlmodel.tiangolo.com/`, `docs.pydantic.dev/`, `github.com/agronholm/anyio/` and others; Rank 4 for `goshippo.com/blog/`, `www.honeybadger.io/blog/`, `render.com/articles/`) were added to `frameworks/knowledge/tools/classify-source/source-ranks.json` on V's yes (T-cxafnd, 18 rules; the `github.com/fastapi/` rule covers the whole organization, and issues, pull requests and discussions stay Rank 6). `pypi.org` and `python.org`, cited for version facts, were not proposed and stay tier B.
- Open conflicts kept in the docs: Gunicorn in front of Uvicorn (deployment), multi-worker WebSocket broadcast (async-and-lifecycle), wildcard origins with credentials (security). Two pages that contradict themselves are kept as plain notes in request-flow (the Extra Models union, which the lab shows working on Python 3.15; a Honeybadger post on unhandled exceptions).
- Official pages not covered yet are listed as "not yet" in `knowledge/fastapi/learning-path.md`.

**Follow-up runs for T-pkpnc2 (2026-12-16 to 2026-12-17).** On V's yes, two lean runs (`CAP: 3`, about 60 claims each) covered most of the pages marked "not yet". Each run folder has its own `plan.md` and verdicts.

| Run | Rounds to PASS | Claims checkable | Tokens of the agents it started | Typed docs |
|---|---|---|---|---|
| `responses-and-forms` | 1 | 67 of 67 | 348,579 | status-codes-headers-and-cookies, forms-and-files, custom-responses-and-static-content |
| `openapi-and-integrations` | 2 | 74 of 74 | about 560,000 | customizing-openapi-and-docs, callbacks-webhooks-and-clients, integrations |

The lab's `p28` (on the Windows host) settled the second run's open conflict on when the OpenAPI schema is regenerated, and the first run's question on the order of a repeated header. Still "not yet" in the learning path: `schema-extra-example`, `extra-data-types`, `query-param-models`, `request-forms`, `request-forms-and-files`, `frontend`, `debugging`, `advanced/index`, `path-operation-advanced-configuration`, `response-change-status-code`, `using-request-directly`, `dataclasses`, `advanced-python-types`, `json-base64-bytes`, `how-to/index` and `general`; debugging and serving a frontend were left out for want of a saved source.

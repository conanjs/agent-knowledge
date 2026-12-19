# Plan: FastAPI deployment and upgrades (deep dive)

Run: `research/fastapi/deployment-and-upgrades-2026-12-16`, requested 2026-12-16.

## Question

How do you run FastAPI 0.168.1 in production (server, workers, containers, HTTPS, proxies), what do its performance claims really say, and what in its release history must you know to upgrade an app safely to 0.168.1?

The doc feeds three typed docs: `running-in-production` (how-to), `behind-a-proxy` (concept), `versions-and-upgrades` (reference).

## Sub-questions per profile

- **taxonomy**: the deployment vocabulary as FastAPI and Uvicorn define it, so later workers search with the right names: "deployment concepts" (security/HTTPS, running on startup, restarts, replication, memory, previous steps before starting), ASGI server, process manager, worker process, replication, TLS termination proxy, `fastapi run` vs `fastapi dev` (fastapi-cli), `root_path`, proxy headers, `forwarded_allow_ips`, the 0.x versioning policy ("minor" = breaking). Must find the official definitions and how the pieces relate. Seed: https://fastapi.tiangolo.com/deployment/concepts/
- **ground-truth**: the exact mechanics and values from the FastAPI and Uvicorn docs and source (Uvicorn 0.57.0, FastAPI 0.168.1, fastapi-cli 0.0.34): `fastapi run` defaults (host, port, reload, workers, proxy headers), `uvicorn --workers` and how it supervises workers, `uvicorn[standard]` extras (uvloop, httptools, websockets, watchfiles…), timeouts and limits (`--timeout-keep-alive`, `--timeout-graceful-shutdown`, `--limit-concurrency`, `--limit-max-requests`, `--backlog`), graceful shutdown on SIGTERM, `--proxy-headers` / `--forwarded-allow-ips` defaults and what they rewrite, `root_path` / `--root-path` semantics (what is stripped, what goes into OpenAPI `servers`), the Docker guide (base image, exec-form `CMD`, layer order for the dependency cache, one process per container vs `--workers`, behind a TLS termination proxy). Seeds: https://fastapi.tiangolo.com/deployment/server-workers/ , https://fastapi.tiangolo.com/advanced/behind-a-proxy/ , https://fastapi.tiangolo.com/deployment/docker/ , https://www.uvicorn.org/deployment/
- **practitioner**: what the docs recommend and how people actually run it: whether Gunicorn with Uvicorn workers is still recommended (FastAPI docs, Uvicorn docs, `uvicorn-worker` package), worker count and memory per worker, replication at the cluster level vs workers in the container, pinning FastAPI under the 0.x policy, what the official benchmarks page claims and does not claim, the cost of response serialization (return type / `response_model` vs returning a `Response`), the JSON response classes (`JSONResponse`, `ORJSONResponse`, `UJSONResponse`) and their current status, Pydantic v2's Rust core (pydantic-core). Seeds: https://fastapi.tiangolo.com/deployment/versions/ , https://fastapi.tiangolo.com/benchmarks/
- **pitfall**: what breaks when upgrading or deploying, with the version that changed it: dropping Pydantic v1 support, minimum Python raised (to 3.11 by 0.168.1), the move to Starlette 1.x and what Starlette 1.0 removed (e.g. `on_event`, `on_startup`/`on_shutdown`), deprecated APIs (`@app.on_event`, `ORJSONResponse`/`UJSONResponse` if deprecated), notable breaking changes across 0.100–0.168.1; deployment misconceptions (`fastapi dev` or `--reload` in production, shell-form `CMD` swallowing SIGTERM, Gunicorn+workers inside every container under Kubernetes, `--proxy-headers` trusting every client, `root_path` set twice, benchmark numbers read as app throughput). Seed: https://fastapi.tiangolo.com/release-notes/

## Out of scope (other runs or docs)

- Runs 1–5 of the FastAPI topic: request flow and serialization internals (run 1), dependencies (2), `async def` vs `def`, lifespan and middleware mechanics (3; this doc only names `on_event` → lifespan as an upgrade item), security and CORS (4), settings and testing (5).
- Already in `knowledge/`, linked under Related and not repeated:
  - `knowledge/kubernetes/workloads/pod-lifecycle-and-probes.md`, `knowledge/kubernetes/workloads/deployments-and-rollouts.md`, `knowledge/kubernetes/container-cpu-memory-limits-deep-dive.md`, `knowledge/kubernetes/networking/ingress-gateway-and-network-policy.md` (probes, rollouts, container limits, ingress)
  - `knowledge/linux/processes/signals.md`, `knowledge/linux/containers/cgroups-v2.md`, `knowledge/linux/containers/overlayfs-and-image-layers.md` (signals and PID 1, cgroups, image layers)
  - `knowledge/operations/config-at-startup.md`, `knowledge/operations/structured-logging.md`
  - `knowledge/performance/` (percentiles, queueing, `measurement/` benchmarking), `knowledge/performance/code-review/problem-classes-containers-and-runtime-config.md` (host-sized worker counts, Gunicorn worker defaults)
  - `knowledge/python/python-versions-and-support.md`, `knowledge/python/tooling/logging-configuration.md` (logging with worker processes)
  - `knowledge/versioning/semantic-versioning.md` (0.x rules, pinning)
- Not covered: cloud-vendor deployment guides (FastAPI Cloud, specific PaaS), ASGI servers other than Uvicorn beyond a mention (Hypercorn, Granian), HTTP/2 and HTTP/3.

## Settings

- `topic:` `fastapi/deployment-and-upgrades` (exists, empty index)
- `MODE:` full-verified; `CAP:` 4 sources per profile
- `applies-to`: FastAPI 0.168.1, fastapi-cli 0.0.34, Uvicorn 0.57.0, Starlette 1.10.0, Pydantic 2.14.4 / pydantic-core 2.50.5, Python 3.11–3.15 (narrowed to what the sources describe)
- Seeds: as listed per profile above. If fastapi.tiangolo.com refuses, workers use `docs/en/docs/...` in fastapi/fastapi at tag 0.168.1.
- No code probes (caller's instruction); behaviour the pages leave open goes to the report's "For the lab:" line.
- Token estimate: 4 workers x ~135k = ~540k; judge ~75 claims x 2,600 = ~195k per round, up to 3 rounds = ~200k–585k; orchestrator ~200k. Total ~0.95M–1.35M.

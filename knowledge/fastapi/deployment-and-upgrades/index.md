---
schema: topic-index/v1
kind: subtopic
topic: fastapi/deployment-and-upgrades
last-updated: 2026-12-16
---

# FastAPI deployment and upgrades

How to run FastAPI 0.168.1 in production and keep it current: `fastapi run` versus `fastapi dev` and the `fastapi[standard]` install, Uvicorn 0.57.0 underneath, `--workers` versus one process per container on a cluster, the official Dockerfile with its layer order and exec-form `CMD`, migrations run once, HTTPS at a TLS termination proxy, graceful shutdown on `SIGTERM`; behind a proxy, which `X-Forwarded-*` headers Uvicorn reads, whom it trusts (`--forwarded-allow-ips`, `FORWARDED_ALLOW_IPS`) and `--root-path` with the OpenAPI `servers` list; the 0.x version policy, the latest releases on 2026-12-16, the breaking changes from 0.100.0 to 0.168.1, and the docs' performance notes on benchmarks and JSON serialization. Not covered here: Kubernetes probes, rollouts and limits (`kubernetes/`), Linux signals and image layers (`linux/`), configuration and logging (`operations/`), performance measurement (`performance/`), ASGI servers other than Uvicorn, HTTP/2 and HTTP/3, cloud-vendor guides, and a measured worker-count formula or JSON speed comparison.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [running-in-production.md](running-in-production.md) | how-to | `fastapi run` and `fastapi[standard]`, the Dockerfile and exec-form `CMD`, workers versus replicated containers, migrations once, HTTPS in front, graceful shutdown, Uvicorn limits and timeouts, checks and troubleshooting, the open Gunicorn conflict | verified |
| [behind-a-proxy.md](behind-a-proxy.md) | concept | `--proxy-headers` and `--forwarded-allow-ips`, the two headers Uvicorn rewrites, the client port, `*` and spoofing, `--root-path`, OpenAPI `servers`, the deprecated `FastAPI(root_path=...)` | verified |
| [versions-and-upgrades.md](versions-and-upgrades.md) | reference | The 0.x policy and pinning, latest releases and FastAPI 0.168.1's requirements, breaking changes by version from 0.100.0, performance notes | verified |
| [deployment-and-upgrades-deep-dive.md](deployment-and-upgrades-deep-dive.md) | deep-dive | The full investigation: CLI and Uvicorn source, Docker, proxies, serialization, release history, misconceptions and one open conflict | verified |

## References
- [FastAPI deployment](https://fastapi.tiangolo.com/deployment/) — FastAPI, living. Backs: subtopic scope.

## Related
- `fastapi/index.md` — the FastAPI topic.

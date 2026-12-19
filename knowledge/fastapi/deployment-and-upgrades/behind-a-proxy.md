---
schema: knowledge-doc/v1
type: concept
topic: fastapi/deployment-and-upgrades
status: verified
applies-to: ["FastAPI 0.168.1", "fastapi-cli 0.0.34", "Uvicorn 0.57.0", "Starlette 1.10.0", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, uvicorn, proxy, reverse-proxy, tls-termination, proxy-headers, forwarded-allow-ips, x-forwarded-for, x-forwarded-proto, root-path, openapi]
derived-from: [fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md]
ranked-sources: true
---

# FastAPI behind a proxy: forwarded headers and `root_path`

## Summary
**TL;DR:** Uvicorn rewrites the request's scheme and client address from `X-Forwarded-Proto` and `X-Forwarded-For`, but only when the connection comes from an address in `--forwarded-allow-ips`, which defaults to `127.0.0.1` and `::1` ✅[^uv-settings][^uv-proxy-src]. `--proxy-headers` is already on by default, so it does not make a proxy at another address trusted ✅[^cli-src][^uv-settings]. When the proxy serves the app under a path prefix it strips, `--root-path` on the server tells the app that prefix, and FastAPI puts it in the OpenAPI `servers` list ✅[^fa-proxy]; the `FastAPI(root_path=...)` parameter is deprecated since 0.146.0 ✅[^fa-release].
**Use this when:** redirects point to `http://` behind an HTTPS proxy, `request.client` shows the proxy's address, the docs UI cannot load `openapi.json` under a prefix, or you are about to set `--forwarded-allow-ips="*"`.
**Not this doc:** starting, containerizing and scaling the server → `fastapi/deployment-and-upgrades/running-in-production.md`; Ingress and Gateway API in front of a Kubernetes service → `kubernetes/networking/ingress-gateway-and-network-policy.md`.

## Problem
A proxy that terminates HTTPS calls the server over plain HTTP from its own address. Unless the server trusts the proxy, the app sees the scheme `http` and the proxy's IP, so a redirect from `/items` to `/items/` can point to `http://localhost:8000/items/` instead of `https://mysuperapp.com/items/` ✅[^fa-proxy]. The server does not interpret the forwarded headers of a proxy it has not been told to trust, because it does not know it is behind a trusted proxy ✅[^fa-proxy]; Uvicorn's default trust list holds only `127.0.0.1` and `::1` (step 3 below). A second problem appears when the proxy publishes the app under a prefix such as `/api/v1` and strips it: the routes still work, but the docs UI in the browser looks for `/openapi.json` instead of `/api/v1/openapi.json` ✅[^fa-proxy].

## Mental model
**Analogy:** an office building. The front desk (the proxy) checks visitors in at the secure entrance and phones the office upstairs (the server): "a visitor from 1.2.3.4, arrived through the secure door". The office believes such calls only when they come from its own front desk's extension (`--forwarded-allow-ips`); anyone else could claim anything. If the front desk sends visitors through a wing called `/api/v1` and drops the wing's name before they reach the office, the office must be told that name (`root_path`) to print directions that lead back through the wing.

**Artifact:** what reaches the app, as observed in the lab with Uvicorn 0.57.0, for a request sent from `127.0.0.1` with four forwarded headers ✅[^lab]:

| Input | Uvicorn sets | Seen by the app in the lab |
|---|---|---|
| `X-Forwarded-Proto: https` | `scope["scheme"]` ✅[^uv-proxy-src] | `https`; `url_for` built `https://…` URLs |
| `X-Forwarded-For: 1.2.3.4:5678` | `scope["client"]` ✅[^uv-proxy-src] | `["1.2.3.4", 5678]` |
| `X-Forwarded-Host: api.example`, `X-Forwarded-Port: 8443` | nothing ✅[^uv-proxy-src] | host and port stayed `127.0.0.1:8020` |
| Server option `--root-path /api` | `scope["root_path"]` ✅[^uv-settings] | `/api`; `url_for` gave `https://127.0.0.1:8020/api/info` |

## How it works
1. **The proxy adds headers.** A proxy in front of the app normally sets headers that tell the server the request was forwarded, and give the original public URL, the domain and the use of HTTPS ✅[^fa-proxy].
2. **Uvicorn's middleware checks trust first.** `--proxy-headers` is enabled by default in Uvicorn ✅[^uv-settings] and defaults to `True` in `fastapi run` ✅[^cli-src]; `--no-proxy-headers` turns it off ✅[^uv-settings]. The `ProxyHeadersMiddleware` acts only when the connecting client's host is one of its trusted hosts ✅[^uv-proxy-src].
3. **The trusted list.** `--forwarded-allow-ips` takes IP addresses, IP networks or literals such as a UNIX socket path; it defaults to `$FORWARDED_ALLOW_IPS` if set, otherwise to `127.0.0.1` and `::1`, and the literal `*` trusts everything ✅[^uv-settings]. `fastapi run` passes its own `--forwarded-allow-ips` (default `None`) to `uvicorn.run()` ✅[^cli-src]; in the lab, `fastapi run` with no option applied headers sent from `127.0.0.1`, as plain `uvicorn` did ✅[^lab].
4. **Scheme.** From a trusted client, an `x-forwarded-proto` value of `http`, `https`, `ws` or `wss` replaces `scope["scheme"]`; for a WebSocket, `http` becomes `ws` ✅[^uv-proxy-src]. When a proxy chain repeats the header, the last field is used ✅[^uv-deploy].
5. **Client address.** Repeated `X-Forwarded-For` fields are combined in order ✅[^uv-deploy]. The middleware walks the list from right to left and takes the first host that is not trusted; with `*` it takes the first entry, and when every entry is trusted it also takes the first ✅[^uv-proxy-src]. An entry written `host:port` keeps its port, otherwise the port is 0; an empty header leaves the client unchanged ✅[^uv-proxy-src].
6. **Only two headers.** The middleware reads `x-forwarded-proto` and `x-forwarded-for` and nothing else ✅[^uv-proxy-src], and Uvicorn's docs list those two as the supported headers ✅[^uv-deploy].
7. **FastAPI uses the result.** Once the headers are trusted, FastAPI uses them, for example to build the correct URLs in redirects ✅[^fa-proxy].
8. **`root_path` for a stripped prefix.** `root_path` is a mechanism of the ASGI (Asynchronous Server Gateway Interface) specification, and `fastapi run --root-path` provides it ✅[^fa-proxy]; Uvicorn's `--root-path` defaults to `""` ✅[^uv-settings]. The value is part of the `scope` of every request ✅[^fa-proxy]. FastAPI creates the default OpenAPI server from it; with a custom `servers` list it inserts the `root_path` server at the start, and `root_path_in_servers=False` stops that ✅[^fa-proxy]. Mounted sub-applications keep working with a `root_path` ✅[^fa-proxy].
9. **Proxies that do not strip.** A stripping proxy is only one way to set things up; the docs expect that in many cases the proxy does not strip, and then it calls the server at the same path, for example `http://127.0.0.1:8000/api/v1/app` ✅[^fa-proxy].
10. **Not in `FastAPI()`.** Up to 0.145.0, `root_path` could also be set in `FastAPI()`; the parameter is deprecated because its behaviour was not consistent with the server configuration ✅[^fa-proxy], since 0.146.0 ✅[^fa-release].

## Worked example
The lab started a small app on port 8020 in a container, sent `GET /info` from `127.0.0.1` with `X-Forwarded-Proto: https`, `X-Forwarded-For: 1.2.3.4:5678`, `X-Forwarded-Host: api.example` and `X-Forwarded-Port: 8443`, and printed what the app saw ✅[^lab]:

| Server command | `scheme` | `client` | `url_for("info")` |
|---|---|---|---|
| `uvicorn srv:app --port 8020` (defaults) | `https` | `["1.2.3.4", 5678]` | `https://127.0.0.1:8020/info` |
| `fastapi run srv.py --port 8020` (defaults) | `https` | `["1.2.3.4", 5678]` | `https://127.0.0.1:8020/info` |
| `uvicorn … --forwarded-allow-ips 10.9.9.9` | `http` | `["127.0.0.1", 44076]` | `http://127.0.0.1:8020/info` |
| `FORWARDED_ALLOW_IPS=10.9.9.9 uvicorn …` | `http` | `["127.0.0.1", 48702]` | `http://127.0.0.1:8020/info` |
| `uvicorn … --no-proxy-headers` | `http` | `["127.0.0.1", 48812]` | `http://127.0.0.1:8020/info` |
| `uvicorn … --root-path /api` | `https` | `["1.2.3.4", 5678]` | `https://127.0.0.1:8020/api/info` |

Reading the rows: with the default trust list, the request from `127.0.0.1` was trusted, so the scheme and client came from the headers. Trusting only `10.9.9.9`, by option or by environment variable, made the same request untrusted, so the app saw the real connection (the proxy, in a real deployment). In every row the host and port stayed `127.0.0.1:8020` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `X-Forwarded-Host` or `X-Forwarded-Port` sent | Ignored: the host and port stayed the server's own in the lab ✅[^lab] | The 0.57.0 middleware reads only `x-forwarded-proto` and `x-forwarded-for` ✅[^uv-proxy-src]. Two official texts name more: FastAPI's proxy page lists `X-Forwarded-Host` among the proxy headers ✅[^fa-proxy], and fastapi-cli's help for `--proxy-headers` names `X-Forwarded-Port` ✅[^cli-src]; the source and the lab settle what Uvicorn does |
| `X-Forwarded-For: 1.2.3.4:5678` | The client port 5678 was kept in the lab ✅[^lab] | The 0.57.0 source keeps the port of a `host:port` entry ✅[^uv-proxy-src]. Uvicorn's deployment page still says that a trusted client value sets the client's port to 0, because port information is lost ✅[^uv-deploy] |
| Proxy at an address not in the trusted list | Headers ignored: scheme `http`, the proxy's own address as client ✅[^lab] | The middleware acts only for trusted connecting clients ✅[^uv-proxy-src] |
| `--proxy-headers` added to "trust the load balancer" | No change: it is already the default ✅[^cli-src][^uv-settings] | FastAPI's Docker guide says adding `--proxy-headers` tells Uvicorn to trust the proxy's headers ✅[^fa-docker], but Uvicorn trusts only the connecting IPs in `forwarded-allow-ips` ✅[^uv-settings] |
| `--forwarded-allow-ips="*"` | Every client is trusted and the first `X-Forwarded-For` entry becomes the client ✅[^uv-proxy-src] | Anyone can set these headers ✅[^uv-deploy]. Uvicorn says to use `*` only when every forwarded value can be trusted, for example because the proxies remove existing headers before setting their own ✅[^uv-deploy]. A hosting provider's guide calls it a critical vulnerability that lets clients spoof their IP, and says to list the load balancers' private IPs or CIDR blocks instead ✅[^render] |
| More than one proxy, or other header combinations | Uvicorn's behaviour "may not be sufficient" ✅[^uv-deploy] | It handles only the two headers above |
| Behind a UNIX domain socket | NGINX behind a socket adds the literal `unix:` as the client in `X-Forwarded-For`; Uvicorn behind a socket sees the initial client as `None` ✅[^uv-deploy] | The trusted list accepts literals such as a UNIX socket path ✅[^uv-settings] |
| `FastAPI(root_path="/api")` on 0.168.1 | Warning: "The `root_path` parameter is deprecated. Configure the server's root path instead, for example with `fastapi run --root-path /api/v1`." ✅[^lab] | Deprecated since 0.146.0 ✅[^fa-release] |
| `FastAPI(root_path="/api")` and `--root-path /api` together | In the lab the root path stayed `/api`, not doubled, and `url_for` gave `http://127.0.0.1:8020/api/info` ✅[^lab] | — |
| Older reports of a doubled path | In FastAPI discussion #9018, a user who set `FastAPI(root_path="/api/v1")` saw the docs request `/api/v1/api/v1/openapi.json` and get 404, and one comment claims that both FastAPI and Uvicorn must be set ✅[^disc-9018] | Community reports; on 0.168.1 the parameter is deprecated and the server option is the one to set ✅[^fa-release] |
| `root_path` without a leading slash | In the same thread, `root_path = "development"` made the docs look for `development/development/openapi.json`; `"/development"` fixed it ✅[^disc-9018] | — |
| Advice to set `root_path` in `FastAPI()` | A hosting provider's guide calls it more robust than the CLI flag ✅[^render] | Outranked by the release notes, which deprecate the parameter ✅[^fa-release] |
| Docs UI opened on the server's own port with `--root-path /api/v1` | Fails at `http://127.0.0.1:8000/docs`, works through the proxy at `http://127.0.0.1:9999/api/v1/docs` ✅[^fa-proxy] | The OpenAPI server entry points through the proxy's prefix ✅[^fa-proxy] |

## Trade-offs
| Trusted list | Gains | Costs |
|---|---|---|
| Default (`127.0.0.1`, `::1`) | Safe; works for a proxy on the same host ✅[^uv-settings] | A proxy at another address is not trusted ✅[^lab] |
| The proxies' IPs or networks | Only the real proxies can set the client and scheme ✅[^uv-deploy] | The list must follow the proxies' addresses |
| `*` | Works wherever the proxy runs ✅[^fa-proxy] | Spoofable unless the proxies remove client-supplied headers ✅[^uv-deploy] |

## Takeaways
- Set `--forwarded-allow-ips` (or `FORWARDED_ALLOW_IPS`) to the proxies' addresses; `--proxy-headers` alone changes nothing. [rule-candidate]
- Use `*` only when the proxies strip client-supplied `X-Forwarded-*` headers. [rule-candidate]
- Do not rely on `X-Forwarded-Host` or `X-Forwarded-Port` under Uvicorn; only the scheme and client are rewritten.
- Give a stripped prefix to the server with `--root-path` (leading `/`), not to `FastAPI()`. [rule-candidate]

## Verification status
- Verified: 72 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Behind a Proxy](https://fastapi.tiangolo.com/advanced/behind-a-proxy/) — FastAPI, 2026. Rank 1. Backs: the problem, forwarded headers, redirects, `root_path` and OpenAPI servers, stripping and non-stripping proxies, the `FastAPI(root_path=...)` deprecation. [^fa-proxy]
- [fastapi_cli/cli.py at 0.0.34](https://github.com/fastapi/fastapi-cli/blob/0.0.34/src/fastapi_cli/cli.py) — FastAPI, 2026. Rank 1. Backs: `--proxy-headers` and `--forwarded-allow-ips` defaults and help text, the hand-off to `uvicorn.run()`. [^cli-src]
- [FastAPI in Containers - Docker](https://fastapi.tiangolo.com/deployment/docker/) — FastAPI, 2026. Rank 1. Backs: the `--proxy-headers` advice. [^fa-docker]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: `root_path` in `FastAPI()` deprecated in 0.146.0. [^fa-release]
- [Settings](https://uvicorn.dev/settings/) — Uvicorn, 2026. Rank 1. Backs: `--proxy-headers`, `--forwarded-allow-ips` and its default, `--root-path`. [^uv-settings]
- [Deployment](https://uvicorn.dev/deployment/) — Uvicorn, 2026. Rank 1. Backs: supported headers, repeated fields, the client-port note, trusting `*`, complex proxy chains, UNIX domain sockets. [^uv-deploy]
- [uvicorn/middleware/proxy_headers.py at 0.57.0](https://github.com/Kludex/uvicorn/blob/0.57.0/uvicorn/middleware/proxy_headers.py) — Uvicorn, 2026. Rank 1. Backs: the trust check, scheme and client rewriting, the port. [^uv-proxy-src]
- [FastAPI Production Best Practices & Deployment Guide](https://render.com/articles/fastapi-production-best-practices) — Render, 2026. Rank 4. Backs: Edge cases, `*` as a vulnerability, `root_path` in code. [^render]
- [Root path is applied 2 times when using root_path (discussion #9018)](https://github.com/fastapi/fastapi/discussions/9018) — fastapi/fastapi discussions on GitHub, 2023–2026. Rank 6. Backs: Edge cases, doubled path and missing slash reports. [^disc-9018]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probe `p21`. [^lab]
- `fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md` — the full investigation, with the settled conflicts on headers and `root_path`.
- `fastapi/deployment-and-upgrades/running-in-production.md` — the server, the container and the TLS termination proxy as a whole.
- `fastapi/deployment-and-upgrades/versions-and-upgrades.md` — the release that deprecated `FastAPI(root_path=...)`.
- `fastapi/request-flow/request-lifecycle.md` — the ASGI scope and how a request reaches a route.
- `fastapi/applications/project-structure.md` — mounted sub-applications and `root_path`.
- `fastapi/security/` — authentication and CORS behind the proxy.
- `kubernetes/networking/ingress-gateway-and-network-policy.md` — Ingress and Gateway API in front of a service.

---
schema: deep-dive/v1
topic: fastapi/deployment-and-upgrades
status: verified
applies-to: ["FastAPI 0.168.1 (release notes from 0.100.0 to 0.168.1)", "fastapi-cli 0.0.34", "Uvicorn 0.57.0", "Starlette 1.x", "Pydantic 2.x (pydantic-core)", "Python >= 3.11", "sources read 2026-12-16"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: fastapi/deployment-and-upgrades/running-in-production.md, on: 2026-12-16 }
  - { path: fastapi/deployment-and-upgrades/behind-a-proxy.md, on: 2026-12-16 }
  - { path: fastapi/deployment-and-upgrades/versions-and-upgrades.md, on: 2026-12-16 }
tags: [fastapi, uvicorn, fastapi-cli, deployment, workers, docker, tls-termination, proxy-headers, root-path, performance, release-notes, upgrades]
ranked-sources: true
---

# Running and upgrading FastAPI in production: `fastapi run`, Uvicorn workers, containers, proxies and the release history

## Summary
**TL;DR:** In production you start FastAPI with `fastapi run`, which turns auto-reload off and listens on `0.0.0.0` ✅[^fa-cli-doc]. Under the hood it is Uvicorn: the CLI hands its options to `uvicorn.run()`. On a cluster such as Kubernetes, FastAPI's docs advise one Uvicorn process per container and leave replication to the cluster; `--workers` (Uvicorn's own process manager) is for a single server. Behind a proxy, two settings matter. `--forwarded-allow-ips` decides whose `X-Forwarded-*` headers are believed, and `--root-path` tells the app about a path prefix the proxy adds. FastAPI is still at 0.x, and its breaking changes land in MINOR releases (the middle number), so pin it and read the release notes before each upgrade.
**Use this when:** choosing how to start, containerize and scale a FastAPI app; putting it behind Nginx, Traefik or a cloud load balancer (HTTPS, redirects, client IPs, a path prefix); judging performance claims; or upgrading an app to FastAPI 0.168.1 from an older 0.x release.
**Depth:** the FastAPI CLI and the options it passes to Uvicorn; Uvicorn's worker manager, signals and graceful shutdown (read in the 0.57.0 source); the official Dockerfile; how forwarded headers and `root_path` change the request and the OpenAPI schema; how responses are serialized and what that costs; the breaking changes from 0.100.0 to 0.168.1 with their versions; and the misconceptions that break deployments. Not covered: request handling, dependencies, lifespan and middleware mechanics, security and settings (the other FastAPI subtopics), cloud-vendor guides, ASGI servers other than Uvicorn, HTTP/2 and HTTP/3.

## 1. Mental model

**The problem.** A FastAPI app is an object in a Python file. To serve real users it needs a set of things around it. FastAPI's deployment docs list them as the deployment concepts: security (HTTPS), running on startup, restarts, replication (the number of processes running), memory, and previous steps before starting ✅[^fa-concepts]. Most of them are handled outside the app's code: by the server, a process manager, a container platform or a proxy.

**The thesis.** There are three layers, each with one job:
- **FastAPI** is the application (an ASGI app: it receives a request description and returns a response).
- **Uvicorn** is the server that speaks HTTP and calls the app. `fastapi run` is a thin front for it. It passes host, port, reload, workers, `root_path`, `proxy_headers` and `forwarded_allow_ips` straight to `uvicorn.run()` ✅[^cli-src].
- **Everything around the server**: a TLS termination proxy for HTTPS, plus something that starts, restarts and replicates processes. On one machine that is a process manager such as Uvicorn's `--workers` (Uvicorn's own docs still suggest Gunicorn; see 6.9); on many machines it is the cluster (Kubernetes, Docker Swarm Mode, Nomad).

**Analogy.** Think of a restaurant:
- FastAPI is the kitchen's recipes.
- Uvicorn is a waiter carrying orders between the door and the kitchen.
- The process manager is the shift manager, who hires more waiters and replaces one who collapses.
- The TLS termination proxy is the doorman. He takes the guests' coats (decrypts HTTPS) and passes the waiter a note: "this guest came in through the main entrance (HTTPS) and is called X" (the `X-Forwarded-*` headers). The waiter should only believe notes from the real doorman (`--forwarded-allow-ips`).
- If the doorman sends guests in through a side corridor named "/api/v1", the kitchen must be told that name (`root_path`), so the menus it prints point back through that corridor.

**Scope.** This doc covers FastAPI 0.168.1 with fastapi-cli 0.0.34 and Uvicorn 0.57.0, read on 2026-12-16. Kubernetes probes, rollouts and container limits, Linux signals and PID 1, and the 0.x versioning rules in general are in the docs listed under Related.

## 2. Concept architecture

| Part | What it is | Relates to |
|---|---|---|
| TLS termination proxy | The component that normally provides HTTPS, outside the application server ✅[^fa-concepts] | Sends plain HTTP to Uvicorn and adds `X-Forwarded-*` headers |
| Worker | One of several processes running the same API program | Each one has its own memory |
| Process manager | Sets up the socket, starts several server processes, monitors that they are alive, and listens for signals to restart them, shut them down or change how many run ✅[^uv-deploy] | Uvicorn's `--workers` mode is one |
| FastAPI CLI | `fastapi dev` for development and `fastapi run` for production | Calls `uvicorn.run()` |
| `root_path` | A mechanism of the ASGI specification for an app served under a path prefix that a proxy adds | Set with `fastapi run --root-path` |
| pydantic-core | The separate package that holds Pydantic's core validation logic, with validation for most types written in Rust ✅[^pydantic-why] | FastAPI uses Pydantic to validate requests and serialize responses |

How the parts fit:
- **Many workers share one port.** Only one process can listen on a given port and IP. So with several processes, "there has to be a single process listening on a port that then transmits the communication to each worker process in some way". With `uvicorn --workers`, one Uvicorn process manager listens on the IP and port and starts several Uvicorn worker processes ✅[^fa-concepts].
- **Memory is per process.** Processes normally do not share memory, so each process holds its own copy of what the code loads ✅[^fa-concepts]. Four workers that each load a large model hold four copies of it.
- **Replication happens in the container or in the cluster.** On a cluster (Kubernetes, Docker Swarm Mode, Nomad), FastAPI's docs say you will probably want to handle replication at the cluster level instead of running a process manager in each container ✅[^fa-docker].

## 3. How it works

### 3.1 From `fastapi run` to a listening socket

1. **Find the app.** Without a path argument, `fastapi run` tries `main.py`, `app.py`, `api.py`, `app/main.py`, `app/app.py` and `app/api.py`, in that order ✅[^cli-src].
2. **Set the environment.** Before importing the app, `fastapi dev` sets `FASTAPI_ENV=development` unless the variable is already set. `fastapi run` leaves `FASTAPI_ENV` unchanged, so set it yourself if your app needs to detect production ✅[^fa-cli-doc].
3. **Start Uvicorn.** The CLI calls `uvicorn.run()` with the app's import string and its own option values (section 5.1). The CLI's defaults are not Uvicorn's: for example, `fastapi run` binds `0.0.0.0`, while plain `uvicorn` binds `127.0.0.1` (section 5.2).

### 3.2 Workers: one manager, several processes

1. With `--workers N`, the parent process is the process manager, and each worker is a separate process with its own PID (example 4.2).
2. Uvicorn uses spawn, not Gunicorn's pre-fork, so its multiprocess manager also works on Windows. The default process manager restarts child processes that die unexpectedly. It also monitors each child through a pipe, and kills one that gets stuck ✅[^uv-deploy].
3. On Unix, signals sent to the main process change the workers. `SIGHUP` restarts them one at a time "with no dropped requests". `SIGTTIN` adds one worker and `SIGTTOU` removes one ✅[^uv-deploy].
4. Workers do not solve everything. They "mainly help with the replication part, and a little bit with the restarts"; the other deployment concepts still need their own answer ✅[^fa-workers].

### 3.3 Graceful shutdown (Uvicorn 0.57.0 source)

1. **Signals.** Uvicorn treats `SIGINT` and `SIGTERM` as exit signals, plus `SIGBREAK` on Windows. A handled signal sets `should_exit`. A second `SIGINT` that arrives while the server is already exiting sets `force_exit` instead ✅[^uv-server-src].
2. **Stop listening, then wait.** If `timeout_lame_duck` is above 0, the server first keeps serving for that many seconds while it retires the existing connections. It then stops accepting new connections and asks each existing connection to shut down. Next it waits for the remaining work, bounded by `timeout_graceful_shutdown`; on timeout it cancels the tasks still running ✅[^uv-server-src].
3. **Lifespan shutdown.** Last, it sends the lifespan shutdown event to the app, unless a forced exit was requested ✅[^uv-server-src]. This is where the app's cleanup code runs. A process that never receives `SIGTERM` skips all of these steps (section 6.2).

### 3.4 Forwarded headers: what Uvicorn actually rewrites

The proxy terminates HTTPS and calls the server over plain HTTP. Uvicorn 0.57.0's `ProxyHeadersMiddleware` puts the original details back ✅[^uv-proxy-src]. It works in four steps:
1. It acts only when the connecting client (the proxy) is one of its trusted hosts. Then it reads two headers, `x-forwarded-proto` and `x-forwarded-for`.
2. **Scheme.** An `x-forwarded-proto` value of `http`, `https`, `ws` or `wss` replaces `scope["scheme"]`. For a WebSocket, `http` becomes `ws`.
3. **Client address.** `x-forwarded-for` replaces `scope["client"]`. The middleware walks the list from right to left and takes the first host that is not trusted. When trust is `*`, it takes the first entry.
4. **Port.** An entry written as `host:port` keeps its port; otherwise the port is 0.

Once the headers are trusted, FastAPI uses them, for example for redirect URLs (example 4.4).

### 3.5 `root_path`: a prefix the app does not see in its routes

1. **The setup.** A proxy "with a stripped path prefix" serves the app under, say, `/api/v1`, and removes the prefix before forwarding. The app keeps seeing `/app`, so its code never mentions `/api/v1`. The problem is the docs UI: it runs in the browser, so it must fetch the schema at `/api/v1/openapi.json`, and the schema must declare a server at `/api/v1` ✅[^fa-proxy].
2. **The fix.** `fastapi run --root-path /api/v1` supplies that `root_path`, and the value is part of the ASGI `scope` dictionary of every request. FastAPI builds the default OpenAPI server entry from `root_path`. With a custom `servers` list, it inserts the `root_path` server at the start of the list; `root_path_in_servers=False` turns that off ✅[^fa-proxy].
3. **Proxies that do not strip.** Stripping is only one way to set up a proxy; FastAPI's guide says that "probably in many cases" the default is a proxy that does not strip the prefix. Without stripping, the proxy calls the server at the same path, for example `http://127.0.0.1:8000/api/v1/app` ✅[^fa-proxy].

### 3.6 Response serialization: where the time goes

FastAPI picks one of three paths for a returned value ✅[^fa-response]:
1. **A response model is declared.** FastAPI serializes the data to JSON with Pydantic.
2. **No response model.** FastAPI runs `jsonable_encoder` and puts the result in a `JSONResponse`.
3. **A JSON `response_class` (such as `JSONResponse`) is declared.** The data is still filtered through the `response_model`, but Pydantic does not serialize it. It goes through `jsonable_encoder`, and then the class serializes it with Python's standard `json` library.

Since 0.130.0 (2026-02-22), path 1 serializes JSON with Pydantic in Rust when there is a Pydantic return type or response model. The release notes say this "results in 2x (or more) performance increase for JSON responses" ✅[^fa-release].

Returning a `Response` (or a subclass such as `JSONResponse`) directly skips conversion entirely, even when a `response_model` is declared. Such a response is also not documented in OpenAPI ✅[^fa-response].

## 4. Worked examples

### 4.1 The official Dockerfile and its layer order

```dockerfile
FROM python:3.14
WORKDIR /code
COPY ./requirements.txt /code/requirements.txt
RUN pip install --no-cache-dir --upgrade -r /code/requirements.txt
COPY ./app /code/app
CMD ["fastapi", "run", "app/main.py", "--port", "80"]
```
This is the Dockerfile from FastAPI's Docker guide, and its order is chosen for Docker's build cache ✅[^fa-docker]:
- `requirements.txt` is copied alone first. Because it rarely changes, Docker reuses the cached layer for that step, and for the `pip install` step after it.
- The application code changes most often, so it is copied near the end.

### 4.2 Four workers on one server

```text
$ uv run uvicorn main:app --host 0.0.0.0 --port 8080 --workers 4
```
FastAPI's server-workers page runs this command. Its log shows PID 27365 for the parent process (the process manager) and 27368, 27369, 27370 and 27367 for the four workers ✅[^fa-workers].

### 4.3 Behind Traefik with a stripped `/api/v1` prefix

FastAPI's proxy guide configures Traefik to listen on port 9999, strip `/api/v1` and forward to `http://127.0.0.1:8000`. It then starts the app with:
```text
$ uv run fastapi run main.py --forwarded-allow-ips="*" --root-path /api/v1
```
The guide reports these results ✅[^fa-proxy]:
- `http://127.0.0.1:8000/app` (the server directly) and `http://127.0.0.1:9999/api/v1/app` (through the proxy) both answer `{"message": "Hello World", "root_path": "/api/v1"}`.
- The docs UI fails at `http://127.0.0.1:8000/docs` but works at `http://127.0.0.1:9999/api/v1/docs`.

Outside such a test setup, list the proxy's addresses instead of `"*"` (rule 5.4).

### 4.4 A redirect behind an HTTPS proxy

Take a path operation at `/items/`: a request to `/items` is redirected to `/items/`. Before `--forwarded-allow-ips` is set, the redirect can point to `http://localhost:8000/items/`, while the right target is `https://mysuperapp.com/items/` ✅[^fa-proxy]. Once the proxy is trusted, the scheme comes from `X-Forwarded-Proto` (section 3.4).

### 4.5 Pinning and upgrading

The versions page gives a pin that accepts the patch releases of one minor version: `fastapi[standard]>=0.112.0,<0.113.0`, which accepts 0.112.2, for example. Its upgrade procedure has three steps. Have tests, upgrade FastAPI and run the tests, then pin the new version only once they pass ✅[^fa-versions]. An app moving from 0.112.x to 0.168.1 crosses every breaking change listed after 0.112.0 in table 5.6.

## 5. Reference & invariants

### 5.1 `fastapi run` options (fastapi-cli 0.0.34)

The defaults in the CLI source: `--host` `0.0.0.0`; `--port` `8000`, also read from the `PORT` environment variable; `--reload` `False`; `--workers` `None`, "Mutually exclusive with the --reload flag"; `--root-path` `""`; `--proxy-headers` `True`; `--forwarded-allow-ips` `None` ✅[^cli-src]. Trust in forwarded headers still depends on Uvicorn's `forwarded-allow-ips` rule (5.2).

`fastapi dev` differs: it enables auto-reload by default and listens on `127.0.0.1` (section 6.1).

### 5.2 Uvicorn settings that matter in production (uvicorn.dev docs, read 2026-12-16)

These pages are Uvicorn's current docs and name no version; on 2026-12-16 the current release was 0.57.0.


- **Where settings come from.** Settings can be given as CLI options, as `uvicorn.run()` keyword arguments, or as `UVICORN_`-prefixed environment variables; CLI options and `run()` arguments take precedence over the variables. Defaults: `--host` `127.0.0.1`, `--port` `8000`, and `--workers` `$WEB_CONCURRENCY` if set, else 1, not valid with `--reload` ✅[^uv-settings].
- **Proxy trust.** `--proxy-headers` is enabled by default. It uses `X-Forwarded-Proto` and `X-Forwarded-For`, and it trusts only the connecting IPs in the `forwarded-allow-ips` configuration. `--forwarded-allow-ips` takes IP addresses, IP networks or literals such as a UNIX socket path. It defaults to `$FORWARDED_ALLOW_IPS` if set, otherwise to `127.0.0.1` and `::1`, and the literal `*` trusts everything ✅[^uv-settings].
- **Timeouts and queue.** The timeouts and the accept queue ✅[^uv-settings]:
  - `--timeout-keep-alive` closes idle keep-alive connections after 5 seconds by default.
  - `--timeout-graceful-shutdown` is the maximum number of seconds to wait for graceful shutdown; after it, the server "will start terminating requests". The settings page lists no default for it.
  - `--timeout-lame-duck` (default 0) keeps accepting connections for that many seconds before the graceful shutdown starts.
  - `--backlog` (default 2048) is the TCP accept queue passed to `listen()`, independent of `--limit-concurrency`.
  - `--limit-max-requests-jitter` (default 0) adds a random 0 to jitter to each worker's limit, so restarts are staggered.
  - `--timeout-worker-healthcheck` (default 5) is how long a worker has to answer a health check.
- **Limits.** `--limit-concurrency` defaults to `None`; once the limit is reached, a new request gets a "503 Service Unavailable" at once. Refused requests are not queued and not held in the backlog. `--limit-max-requests` defaults to `None`; after that many requests the process terminates, which is meant to be used with a process manager to keep memory leaks from affecting long-running processes ✅[^uv-behavior].

### 5.3 What `uvicorn[standard]` adds

`pip install uvicorn` brings only `h11` and `click`. The `standard` extra adds six packages ✅[^uv-install]. They are:
- `uvloop`, used by default as the event loop once installed;
- `httptools`, used by default for HTTP/1.1 parsing;
- `websockets`, used by default for WebSockets (`wsproto` is an alternative, chosen with `--ws`);
- `watchfiles`, used by default for `--reload`;
- `python-dotenv`, for the `--env-file` option;
- `PyYAML`, for `.yaml` files given to `--log-config`.

uvloop is not compatible with Windows or PyPy, and httptools is not compatible with PyPy ✅[^uv-settings].

### 5.4 Rules

- **Use the exec form of `CMD`.** "Make sure to always use the exec form of the CMD instruction": write `CMD ["fastapi", "run", ...]`, not `CMD fastapi run ...`. The exec form lets FastAPI "shut down gracefully and run the cleanup code in your lifespan dependencies" ✅[^fa-docker].
- **Run one process per container on a cluster.** When the cluster handles replication, you "would want to have just a single Uvicorn process per container (but probably multiple containers)". A process manager inside the container "would only add unnecessary complexity". The docs give examples where several workers in one container could make sense: a simple app on a single server, and Docker Compose on a single server. They add that "none of these are rules written in stone that you have to blindly follow" ✅[^fa-docker].
- **Fit the processes in memory.** If you run several processes per container, make sure that together they do not use more memory than is available. For memory-heavy apps (for example machine-learning models), check how much memory you use and adjust the number of containers per machine ✅[^fa-docker].
- **Run previous steps once.** "In most cases", you will want to run steps such as database migrations only once, in a single process, even when the app later runs several workers. Run by several processes in parallel, delicate steps such as a migration "could cause conflicts with each other". Steps that cause no problem when run several times are easier to handle ✅[^fa-concepts]. With replicated containers, run them first in a separate single-process container; on Kubernetes, "this would probably be an Init Container" ✅[^fa-docker].
- **Trust forwarded headers only from known clients.** "As anyone can set these headers you must configure which 'clients' you will trust". Use `*` only when you can trust every value in the forwarded headers, for example because your proxies remove the existing headers before setting their own ✅[^uv-deploy].
- **Pin FastAPI, not Starlette.** First "pin" FastAPI to the latest version you know works for your app. "You shouldn't pin the version of starlette", because each FastAPI version uses the specific newer Starlette it needs ✅[^fa-versions].
- **Give `root_path` to the server.** `FastAPI(root_path=...)` is deprecated since 0.146.0 (2026-10-18): "Configure the server with fastapi run --root-path /api/v1 instead" ✅[^fa-release].
- **Take the fastest JSON path.** "If you want the maximum performance, use a Response Model and don't declare a response_class in the path operation decorator" ✅[^fa-response].

### 5.5 Version semantics (0.x)

FastAPI is still at 0.x.x because "each version could potentially have breaking changes". A PATCH change (the last number, 3 in 0.2.3) is for bug fixes and non-breaking changes. Breaking changes and new features land in MINOR versions (the middle number, 2 in 0.2.3) ✅[^fa-versions].

### 5.6 Release history that matters for upgrading

All rows come from FastAPI's release notes, grouped by theme; each version is listed with its date.

| Theme | Changes, with the version that made them |
|---|---|
| Python | Dropped Python 3.8 in 0.125.0 (2025-12-17), 3.9 in 0.129.0 (2026-02-12) and 3.10 in 0.162.6 (2026-11-13). Support for Python 3.15 was added in 0.162.3 (2026-11-10). A PATCH release such as 0.162.6 can carry such a drop: the 0.125.0 note says dropping a Python version is marked as a breaking change only to make it visible, because an installer on the old Python simply gets the last compatible release (0.124.4 for Python 3.8) ✅[^fa-release] |
| Pydantic | 0.100.0 (2023-07-07) supports Pydantic v2 and still supports v1. 0.119.0 (2025-10-11) deprecates Pydantic v1 support. 0.126.0 (2025-12-20) drops Pydantic v1, keeps `pydantic.v1` briefly, and sets the minimum to `pydantic >=2.7.0`. 0.127.0 (2025-12-21) warns when `pydantic.v1` is used, and 0.128.0 (2025-12-27) drops it. 0.135.2 (2026-03-01) raises the lower bound to `pydantic >=2.9.0` ✅[^fa-release] |
| Starlette | 0.128.3 (2026-02-06) re-implements `on_event` in FastAPI "for compatibility with the next Starlette, while keeping backwards compatibility", with `starlette>=0.40.0,<1.0.0`. 0.133.0 (2026-02-24) adds support for Starlette 1.0.0+. 0.134.0 (2026-02-27) raises the floor from `>=0.40.0` to `>=0.46.0` ✅[^fa-release] |
| Packaging | From 0.112.0 (2024-08-02), plain `fastapi` no longer includes the standard dependencies, such as Uvicorn and the fastapi-cli: install `fastapi[standard]`. 0.129.2 (2026-02-21) ends `fastapi-slim` releases ✅[^fa-release] |
| Response classes | 0.131.0 (2026-02-22) deprecates `ORJSONResponse` and `UJSONResponse`, listed under Breaking Changes ✅[^fa-release] |
| `yield` dependencies | From 0.106.0 (2023-12-25), using resources from dependencies with `yield` in background tasks is no longer supported. 0.110.0 (2024-02-24) requires dependencies with `yield` that catch an exception with `except` to raise it again; this fixed memory that kept growing on internal server errors ✅[^fa-release] |
| Request validation | Since 0.132.0 (2026-02-23), JSON requests need a valid JSON `Content-Type` by default (`strict_content_type=False` turns this off). Since 0.148.0 (2026-10-19), defaults of omitted parameters are not validated unless `validate_default=True`. Since 0.151.0 (2026-10-20), JSON `null` is told apart from an omitted value. 0.155.0 (2026-10-20) removes `**extra` from `Path`, `Query`, `Header`, `Cookie`, `Body`, `Form` and `File`, so unknown keyword arguments raise `TypeError`. 0.162.0 (2026-10-23) makes omitted `bool` form fields use their declared defaults or raise missing-field errors instead of becoming `False` ✅[^fa-release] |
| App object | Since 0.137.0 (2026-06-14), `router.routes` is a tree, not a plain list of `APIRoute` objects. 0.145.0 (2026-10-18) removes the deprecated `openapi_prefix` and the unused `**extra` from `FastAPI()`. 0.146.0 (2026-10-18) deprecates `root_path` in `FastAPI()` ✅[^fa-release] |
| Runtime | 0.142.0 (2026-09-29) adds native OpenTelemetry support. Since 0.143.0 (2026-10-08), automatic exporter setup is opt-in, through `FASTAPI_OTEL_AUTO_CONFIGURE=true` or `FastAPI(telemetry={"auto_configure": True})`. 0.162.4 (2026-11-10) requires AnyIO 4.1.0 or newer at runtime ✅[^fa-release] |
| Latest | 0.164.0 and 0.165.0 (2026-11-18) add configurable request body size limits and form parsing limits. 0.166.0 (2026-12-09) adds lifespan dependencies, and 0.168.0 (2026-12-11) supports `@contextmanager` and `@asynccontextmanager` dependencies. 0.168.1 (2026-12-14) lists only a docs change ✅[^fa-release] |

## 6. Trade-offs, pitfalls & misconceptions

**Decision table.** Each row points to the section that backs it.

| Situation | Choice | Backed by |
|---|---|---|
| Cluster (Kubernetes, Swarm, Nomad) replicates containers | One Uvicorn process per container, no `--workers` | rule 5.4, 6.7 |
| Single server or Docker Compose | `--workers N`, with N sized so all workers fit in memory | rule 5.4, 6.7 |
| Gunicorn or Uvicorn's `--workers` | Open conflict between the two projects' docs | 6.9 |
| Proxy on another address terminates TLS | `--forwarded-allow-ips=<the proxy's IPs>`; `*` only if every forwarded value can be trusted, for example because the proxy removes client-supplied `X-Forwarded-*` headers before setting its own | 5.2, rule 5.4, 6.3, 6.4 |
| Proxy strips a path prefix | `--root-path <prefix>` on the server, not in `FastAPI()` | rule 5.4, 6.5 |
| Container start command | Exec-form `CMD` | rule 5.4, 6.2 |

### 6.1 Misconception: "`fastapi dev` (or `--reload`) is fine on the server"
- **Wrong:** `fastapi dev` is development mode. Its auto-reload "is resource-intensive and could be less stable than when it's disabled. You should only use it for development". It also listens only on `127.0.0.1` ✅[^fa-cli-doc].
- **Harm:** Render's production guide says that pushing the hot-reloading `fastapi dev` setup to a remote server "often leads to dropped client requests, connection pool exhaustion, memory pressure, and broken OpenAPI schemas" ✅[^render].
- **Do instead:** use `fastapi run` (reload off, listening on `0.0.0.0`).

### 6.2 Misconception: "shell-form `CMD` or `sh -c` starts the server just as well"
- **Wrong:** FastAPI's Docker guide marks the shell form "Don't do this", and requires the exec form for a graceful shutdown with lifespan cleanup (rule 5.4).
- **Mechanism and harm, from a reported incident:**
  - A container started Uvicorn through `sh -c "cd backend && ... uvicorn ..."`. That left `sh` as PID 1 with no `SIGTERM` handler, so the stop signal was dropped.
  - Uvicorn never logged "Shutting down" and kept serving for the whole grace period. Docker then sent `SIGKILL`, the container exited with 137, and none of the lifespan teardown ran ✅[^deerflow].
- **Do instead:** with `exec`, the same report shows Uvicorn receiving `SIGTERM`, running the lifespan teardown and exiting with 143. Adding an init (`init: true`) without `exec` did not fix it ✅[^deerflow].

### 6.3 Misconception: "`--proxy-headers` makes Uvicorn trust my load balancer"
- **The losing side (Rank 1):** FastAPI's Docker guide says to add `--proxy-headers` behind a TLS termination proxy, because "this will tell Uvicorn (through the FastAPI CLI) to trust the headers sent by that proxy" ✅[^fa-docker]. The proxy guide's redirect example also credits `--proxy-headers`.
- **Why it is wrong (settled by Rank 1 source code and settings):**
  - In fastapi-cli 0.0.34, `--proxy-headers` already defaults to `True` (section 5.1).
  - Uvicorn trusts the headers only from connecting IPs in `forwarded-allow-ips`, which defaults to `127.0.0.1` and `::1` (section 5.2).
  - The proxy guide itself says that by default the server "won't interpret those headers", because it does not know it is behind a trusted proxy ✅[^fa-proxy].
- **Harm:** a proxy on another address (another container, a cloud load balancer) is not trusted. The app then sees the proxy's IP instead of the client's, and redirects can point to `http://` (example 4.4).
- **Do instead:** set `--forwarded-allow-ips` (or `FORWARDED_ALLOW_IPS`) to the proxy's addresses.

### 6.4 Misconception: "`--forwarded-allow-ips="*"` is the easy, safe fix"
- **Wrong:** Uvicorn says to trust everything only when all forwarded values can be trusted (rule 5.4). With `*`, Uvicorn takes the first `X-Forwarded-For` entry as the client (section 3.4).
- **Harm and fix:** Render calls `"*"` "a critical vulnerability, allowing bad actors to spoof their IP address", and says to limit it to the private IPs or CIDR blocks of your managed load balancers ✅[^render].

### 6.5 Misconception: "`root_path` must be set in both FastAPI and Uvicorn"
- **The belief (Rank 6):** a comment in FastAPI discussion #9018 says FastAPI and Uvicorn "both need to be set for nginx proxy to work properly" ✅[^disc-9018].
- **Harm:** in the same thread, a user who set `FastAPI(root_path="/api/v1")` saw the docs fetch `/api/v1/api/v1/openapi.json`, which returned 404. Another user, on AWS Lambda with API Gateway, set a `root_path` without a leading slash; the docs looked for `development/development/openapi.json` until it was changed to `/development` ✅[^disc-9018].
- **Why it is wrong:** since 0.146.0 the `FastAPI()` parameter is deprecated, and the server option is the one place to set it (rule 5.4).
- **Do instead:** set `--root-path` (with a leading `/`) on the server only, and only when the proxy strips a prefix.

### 6.6 Conflict settled: where to set `root_path`
Render's guide calls configuring `root_path` in `FastAPI()` "a more robust, environment-agnostic approach" than the CLI flag ✅[^render] (Rank 4). The Rank 1 release notes govern: the parameter is deprecated since 0.146.0 (section 6.5).

### 6.7 Misconception: "more workers per container is better", or "workers = CPU cores"
- **Wrong on a cluster:** FastAPI's docs advise one Uvicorn process per container when the cluster replicates (rule 5.4). With one process, each container uses a "more or less well-defined, stable, and limited amount of memory". You can then set that memory as the container's limits and requests (for example in Kubernetes), so the cluster can place the containers on machines ✅[^fa-docker].
- **Wrong as a default:** Render says matching workers to CPU cores "fails as a default for async FastAPI". One Uvicorn worker already handles many concurrent connections on a single event loop, memory grows roughly linearly per worker, and "Blindly matching workers to cores is what triggers OOM kills" ✅[^render].
- **Do instead:** none of the saved official pages gives a formula for the worker count. Measure memory per worker, and size the count to fit the container's memory (rule 5.4).

### 6.8 Misconception: "run migrations in the app's startup"
- **Harm:** when several workers start in parallel, they run the same migration at the same time. "This causes locked tables and duplicated data" ✅[^render].
- **Do instead:** run migrations in one process before the workers start (rule 5.4).

### 6.9 ⚖️ open conflict: is Gunicorn with Uvicorn workers still the recommended production setup?
- **Side A (Rank 1):** Uvicorn's deployment page lists, under "As a general rule, you probably want to", the item "Run gunicorn -k uvicorn.workers.UvicornWorker for production". It also calls Gunicorn "probably the simplest way to run and manage Uvicorn in a production setting" ✅[^uv-deploy].
- **Side B (Rank 1):** FastAPI's Docker guide says the old `tiangolo/uvicorn-gunicorn-fastapi` image is deprecated. It explains that the image was created when Uvicorn could not manage and restart dead workers, so Gunicorn was needed just for that: "now that Uvicorn (and the fastapi command) support using --workers, there's no reason to use a base Docker image" ✅[^fa-docker].
- **What both sides leave standing:** the same Uvicorn page says the `uvicorn.workers` module "is deprecated and will be removed in a future release", and points to the `uvicorn-worker` package instead. Under Gunicorn, some Uvicorn options such as `--limit-concurrency` "are not yet supported" ✅[^uv-deploy].

### 6.10 Conflict settled: which forwarded headers are read
- **The losing side:** two official texts name more headers than Uvicorn reads:
  - FastAPI's proxy guide lists `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` as the proxy headers ✅[^fa-proxy].
  - fastapi-cli's help text for `--proxy-headers` names `X-Forwarded-Proto`, `X-Forwarded-For` and `X-Forwarded-Port` ✅[^cli-src].
- **What governs:** Uvicorn's 0.57.0 middleware reads only `x-forwarded-proto` and `x-forwarded-for` (section 3.4).
- **Consequence:** do not expect `X-Forwarded-Host` or `X-Forwarded-Port` to change the host or port that the app sees through Uvicorn.

### 6.11 Conflict settled: the client port after `X-Forwarded-For`
Uvicorn's deployment page says that when a trusted client value is found, "the client's port will be set to 0" ✅[^uv-deploy]. The 0.57.0 source is more precise: an entry written as `host:port` keeps its port, and the port is 0 otherwise (section 3.4).

### 6.12 Outdated: "new versions of Pydantic (above 1.0.0) are always compatible"
FastAPI's versions page still says you can pin Pydantic "to any version above 1.0.0 that works for you" ✅[^fa-versions]. The release notes govern: support for `pydantic.v1` was dropped in 0.128.0, and the lower bound has been `pydantic >=2.9.0` since 0.135.2 (table 5.6).

### 6.13 Upgrade pitfall: Starlette 1.0 removed the old event hooks
A Rank 6 write-up reports what Starlette 1.0.0 removed when it shipped on 2026-03-22:
- the `on_startup` and `on_shutdown` parameters;
- the `@app.route()` and `@app.websocket_route()` decorators;
- `add_event_handler()`.

That leaves `lifespan` as "the only way" ✅[^abit]. On FastAPI's side, 0.128.3 re-implemented `on_event` inside FastAPI to keep it working with the next Starlette (table 5.6). The saved pages do not say whether `@app.on_event` emits a warning in 0.168.1.

### 6.14 Reading the benchmarks page right
FastAPI's benchmarks page claims that independent TechEmpower benchmarks show FastAPI under Uvicorn as one of the fastest Python frameworks, "only below Starlette and Uvicorn themselves". The same page limits that claim ✅[^fa-bench]. Its limits:
- most benchmarks do not test the additional features a tool provides;
- FastAPI "cannot be faster than" Starlette;
- the case for FastAPI is relative: an app built on Starlette directly would carry the same validation and serialization overhead;
- FastAPI should be compared with frameworks that also provide validation, serialization and documentation.

### 6.15 Trade-off: custom JSON classes vs the response model
`ORJSONResponse`, deprecated since 0.131.0 (table 5.6), is not the speed path. FastAPI's docs say you are "probably better off using a Response Model than an orjson response". With a response model, Pydantic serializes without going through `jsonable_encoder`, and it "uses the same underlying Rust mechanisms as orjson". For orjson options such as `OPT_INDENT_2`, the docs show writing your own `Response` subclass with a `render()` method ✅[^fa-response].

## References

- [FastAPI CLI (docs source at tag 0.168.1)](https://github.com/fastapi/fastapi/blob/0.168.1/docs/en/docs/fastapi-cli.md) — FastAPI, 2026. Rank 1. Backs: Summary, §3.1, §5.1, §6.1 (`fastapi dev` vs `fastapi run`, `FASTAPI_ENV`). [^fa-cli-doc]
- [fastapi_cli/cli.py at 0.0.34](https://github.com/fastapi/fastapi-cli/blob/0.0.34/src/fastapi_cli/cli.py) — FastAPI, 2026. Rank 1. Backs: §1, §3.1, §5.1, §6.10 (option defaults, hand-off to `uvicorn.run()`). [^cli-src]
- [Deployments Concepts](https://fastapi.tiangolo.com/deployment/concepts/) — FastAPI, 2026. Rank 1. Backs: §1, §2, §5.4 (deployment concepts, workers, memory, previous steps). [^fa-concepts]
- [About FastAPI versions](https://fastapi.tiangolo.com/deployment/versions/) — FastAPI, 2026. Rank 1. Backs: §4.5, §5.4, §5.5, §6.12. [^fa-versions]
- [Behind a Proxy](https://fastapi.tiangolo.com/advanced/behind-a-proxy/) — FastAPI, 2026. Rank 1. Backs: §3.4, §3.5, §4.3, §4.4, §6.3, §6.5, §6.10. [^fa-proxy]
- [Server Workers - Uvicorn with Workers](https://fastapi.tiangolo.com/deployment/server-workers/) — FastAPI, 2026. Rank 1. Backs: §3.2, §4.2. [^fa-workers]
- [FastAPI in Containers - Docker](https://fastapi.tiangolo.com/deployment/docker/) — FastAPI, 2026. Rank 1. Backs: §2, §4.1, §5.4, §6.3, §6.7, §6.9. [^fa-docker]
- [Custom Response - HTML, Stream, File, others](https://fastapi.tiangolo.com/advanced/custom-response/) — FastAPI, 2026. Rank 1. Backs: §3.6, §5.4, §6.15. [^fa-response]
- [Benchmarks](https://fastapi.tiangolo.com/benchmarks/) — FastAPI, 2026. Rank 1. Backs: §6.14. [^fa-bench]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: §3.6, §5.4, §5.6. [^fa-release]
- [Deployment](https://uvicorn.dev/deployment/) — Uvicorn, 2026. Rank 1. Backs: §2, §3.2, §5.4, §6.9, §6.11. [^uv-deploy]
- [Settings](https://uvicorn.dev/settings/) — Uvicorn, 2026. Rank 1. Backs: §5.2, §5.3. [^uv-settings]
- [Server Behavior](https://uvicorn.dev/server-behavior/) — Uvicorn, 2026. Rank 1. Backs: §5.2 (`--limit-concurrency`, `--limit-max-requests`). [^uv-behavior]
- [Installation](https://uvicorn.dev/installation/) — Uvicorn, 2026. Rank 1. Backs: §5.3. [^uv-install]
- [uvicorn/server.py at 0.57.0](https://github.com/Kludex/uvicorn/blob/0.57.0/uvicorn/server.py) — Uvicorn, 2026. Rank 1. Backs: §3.3. [^uv-server-src]
- [uvicorn/middleware/proxy_headers.py at 0.57.0](https://github.com/Kludex/uvicorn/blob/0.57.0/uvicorn/middleware/proxy_headers.py) — Uvicorn, 2026. Rank 1. Backs: §3.4. [^uv-proxy-src]
- [Why use Pydantic Validation?](https://docs.pydantic.dev/latest/why/) — Pydantic, 2026. Rank 1. Backs: §2 (pydantic-core in Rust). [^pydantic-why]
- [FastAPI Production Best Practices & Deployment Guide](https://render.com/articles/fastapi-production-best-practices) — Render, 2026. Rank 4. Backs: §6.1, §6.4, §6.6, §6.7, §6.8. [^render]
- [[bug] Gateway container's `sh -c` PID 1 drops SIGTERM: lifespan shutdown never runs, every stop ends in SIGKILL (issue #6835)](https://github.com/bytedance/deer-flow/issues/6835) — bytedance/deer-flow on GitHub, 2026. Rank 6. Backs: §6.2. [^deerflow]
- [Root path is applied 2 times when using root_path (discussion #9018)](https://github.com/fastapi/fastapi/discussions/9018) — fastapi/fastapi discussions on GitHub, 2023–2026. Rank 6. Backs: §6.5. [^disc-9018]
- [Starlette 1.0.0: Eight Years on Zero-Ver and Finally a Stable Release](https://abit.ee/en/soft/starlette-python-framework-100-fastapi-asgi-async-web-development-release-mcp-sdk-en) — abit.ee, 2026. Rank 6. Backs: §6.13. [^abit]

## Related

- `knowledge/kubernetes/workloads/pod-lifecycle-and-probes.md` — readiness and liveness probes, graceful termination and the grace period.
- `knowledge/kubernetes/workloads/deployments-and-rollouts.md` — rolling updates of replicated containers.
- `knowledge/kubernetes/container-cpu-memory-limits-deep-dive.md` — what memory and CPU limits do to a container.
- `knowledge/kubernetes/networking/ingress-gateway-and-network-policy.md` — Ingress and Gateway API in front of a service.
- `knowledge/linux/processes/signals.md` — signals, handlers and PID 1.
- `knowledge/linux/containers/cgroups-v2.md` and `knowledge/linux/containers/overlayfs-and-image-layers.md` — cgroups and image layers.
- `knowledge/operations/config-at-startup.md` and `knowledge/operations/structured-logging.md` — configuration and logging.
- `knowledge/performance/` — percentiles, queueing and benchmarking methodology; `knowledge/performance/code-review/problem-classes-containers-and-runtime-config.md` — worker counts sized from the host.
- `knowledge/python/python-versions-and-support.md` — Python release support windows.
- `knowledge/python/tooling/logging-configuration.md` — logging with worker processes.
- `knowledge/versioning/semantic-versioning.md` — 0.x rules and pinning.
- `knowledge/fastapi/index.md` — the FastAPI topic and its other subtopics.

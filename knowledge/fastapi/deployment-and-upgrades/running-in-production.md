---
schema: knowledge-doc/v1
type: how-to
topic: fastapi/deployment-and-upgrades
status: verified
applies-to: ["FastAPI 0.168.1", "fastapi-cli 0.0.34", "Uvicorn 0.57.0", "Starlette 1.10.0", "Pydantic 2.14.4", "Python 3.15.3 (lab)", "Docker 29.9.2 on Windows 11 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, fastapi-cli, uvicorn, deployment, docker, dockerfile, workers, replication, graceful-shutdown, tls-termination, migrations]
derived-from: [fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md]
ranked-sources: true
---

# Running FastAPI in production

## Summary
**TL;DR:** Start the app with `fastapi run`, which by default keeps auto-reload off and listens on `0.0.0.0` ✅[^fa-cli-doc], and which hands its options to `uvicorn.run()` ✅[^cli-src]. The `fastapi` command needs the `fastapi[standard]` install ✅[^fa-release][^lab]. In a container, write `CMD` in exec form so the server can shut down gracefully and run the lifespan cleanup ✅[^fa-docker][^lab]. On a cluster, run one Uvicorn process per container and let the cluster replicate; `--workers` fits a single server ✅[^fa-docker]. HTTPS belongs to a TLS termination proxy in front of the server ✅[^fa-concepts].
**Use this when:** you containerize a FastAPI app, choose between `--workers` and more containers, plan migrations and shutdown, or a container does not stop cleanly.
**Not this doc:** trusting a proxy's `X-Forwarded-*` headers and `--root-path` → `fastapi/deployment-and-upgrades/behind-a-proxy.md`; pinning, versions and the release history → `fastapi/deployment-and-upgrades/versions-and-upgrades.md`; probes, rollouts and grace periods on Kubernetes → `kubernetes/workloads/pod-lifecycle-and-probes.md`.

## Goal & prerequisites
**End state:** an image whose main process is the FastAPI server, started by `fastapi run` with an exec-form `CMD`; one process per container on a cluster, or `--workers N` sized to memory on a single server; migrations run once before the app starts; a TLS termination proxy in front; and `docker stop` that ends with the lifespan shutdown.

**Needs:**
- FastAPI with the `standard` extra. Since 0.112.0, plain `fastapi` no longer includes the standard dependencies, such as Uvicorn and fastapi-cli, unless you install `fastapi[standard]` ✅[^fa-release]. In the lab, running `fastapi --version` in an image with only plain `fastapi` 0.168.1 failed with `RuntimeError: To use the fastapi command, please install "fastapi[standard]"` ✅[^lab].
- Python 3.11 or later: the package metadata of FastAPI 0.168.1 requires it ✅[^pypi-fastapi]. Its `standard` extra also brings `uvicorn[standard]` ✅[^pypi-fastapi]. Plain `uvicorn` installs only `h11` and `click`; the `standard` extra adds `uvloop` and `httptools` (used by default once installed, for the event loop and HTTP/1.1 parsing), `websockets`, `watchfiles` (for `--reload`), `python-dotenv` (for `--env-file`) and `PyYAML` (for YAML `--log-config` files) ✅[^uv-install]. uvloop is not compatible with Windows or PyPy, and httptools not with PyPy ✅[^uv-settings].
- Docker; the lab used Docker 29.9.2 with Linux containers ✅[^lab].

**Terms used below:**
- **ASGI** (Asynchronous Server Gateway Interface): the calling convention between a Python web server and an async app. Analogy: a standard wall socket; Uvicorn is the socket, FastAPI the appliance. Example: `fastapi run app/main.py` makes Uvicorn import the `app` object from that file and call it for each request.
- **TLS termination proxy** (TLS = Transport Layer Security, the "S" in HTTPS): the component outside the application server that normally provides HTTPS ✅[^fa-concepts]. Analogy: a mailroom that opens sealed envelopes and hands plain letters to the office. Example: Nginx or Traefik in front of a container that serves plain HTTP on port 80 ✅[^fa-docker].
- **Process manager and workers**: a process manager sets up the socket, starts several server processes, monitors that they are alive, and listens for signals to restart them, shut them down or change their number ✅[^uv-deploy]; the processes running the same API program are called workers ✅[^fa-concepts]. Only one process can listen on a port, so with `uvicorn --workers` one Uvicorn process manager listens on the IP and port and starts several worker processes ✅[^fa-concepts]. Analogy: a shift manager and the waiters on the floor. Example: `fastapi run --workers 4` gives one manager process and four worker processes.
- **Exec form and shell form of `CMD`**: `CMD ["fastapi", "run", "app/main.py", "--port", "80"]` (a JSON list) versus `CMD fastapi run app/main.py --port 80` (one string); FastAPI's Docker guide marks the second "Don't do this" ✅[^fa-docker].

## Steps
1. **Declare the dependencies.** The Docker guide adds them with uv and exports a `requirements.txt` for the pip-based Dockerfile ✅[^fa-docker]:
   ```sh
   uv add "fastapi[standard]" pydantic
   uv export --format requirements-txt --no-dev --no-emit-project --output-file requirements.txt
   ```
   Pin FastAPI to a range you have tested; the rule and an example are in `fastapi/deployment-and-upgrades/versions-and-upgrades.md`.

2. **Tell the CLI where the app is.** fastapi-cli 0.0.34 takes, in order, a path or `--app` given on the command line, then an `entrypoint` from the configuration, then auto-discovery ✅[^cli-src]. Auto-discovery tries `main.py`, `app.py`, `api.py`, `app/main.py`, `app/app.py` and `app/api.py` ✅[^cli-src]. The CLI docs recommend the `pyproject.toml` entrypoint, because other tools can then find the app too ✅[^fa-cli-doc]:
   ```toml
   [tool.fastapi]
   entrypoint = "app.main:app"
   ```

3. **Use `fastapi run`, not `fastapi dev`.**

   | | `fastapi dev` | `fastapi run` |
   |---|---|---|
   | Auto-reload | On by default; resource-intensive, could be less stable, for development only ✅[^fa-cli-doc] | Off by default ✅[^fa-cli-doc] |
   | Listens on | `127.0.0.1` ✅[^fa-cli-doc] | `0.0.0.0`, all available addresses ✅[^fa-cli-doc] |
   | `FASTAPI_ENV` | Set to `development` unless already set ✅[^fa-cli-doc] | Left unchanged: set it yourself if the app must detect production ✅[^fa-cli-doc] |

   The other defaults of `fastapi run`: port `8000` (also read from the `PORT` environment variable), `--workers` `None`, `--root-path` `""`, `--proxy-headers` `True`, `--forwarded-allow-ips` `None` ✅[^cli-src]. The command passes host, port, reload, workers, `root_path`, `proxy_headers` and `forwarded_allow_ips` to `uvicorn.run()`, and nothing for Uvicorn's timeouts or limits ✅[^cli-src]; those are options of the `uvicorn` command ✅[^uv-settings].

4. **Write the Dockerfile with the dependency layer first.** This is the Docker guide's file, with comments added ✅[^fa-docker]:
   ```dockerfile
   FROM python:3.14
   WORKDIR /code
   # rarely changes: copied alone, so Docker reuses this layer and the install below
   COPY ./requirements.txt /code/requirements.txt
   RUN pip install --no-cache-dir --upgrade -r /code/requirements.txt
   # changes most often: copied near the end
   COPY ./app /code/app
   # exec form: the server itself is the container's main process
   CMD ["fastapi", "run", "app/main.py", "--port", "80"]
   ```
   Because `requirements.txt` rarely changes, Docker uses its cache for that step and for the `pip install` after it; the application code changes most often, so the guide copies it near the end to keep build times short ✅[^fa-docker]. Downloading and installing dependencies could take minutes, the cached step seconds at most ✅[^fa-docker]. How layers and the build cache work in general → `linux/containers/overlayfs-and-image-layers.md`.

5. **Keep `CMD` in exec form.** The guide says to always use the exec form, so FastAPI can shut down gracefully and run the cleanup code in the lifespan dependencies ✅[^fa-docker]. In the lab, a Uvicorn image with an exec-form `CMD` stopped with `docker stop` exited with code 0 and printed its lifespan shutdown line. The same image with a shell-form `CMD` exited with code 137 and printed no lifespan shutdown line ✅[^lab]. Signals and PID 1 in general → `linux/processes/signals.md`.

6. **Choose where replication happens.**
   - **On a cluster** (Kubernetes, Docker Swarm Mode, Nomad): handle replication at the cluster level, with a single Uvicorn process per container and probably several containers; a process manager inside the container "would only add unnecessary complexity" ✅[^fa-docker]. With one process, each container uses a more or less well-defined, stable and limited amount of memory, which you can set as the container's limits and requests ✅[^fa-docker].
   - **On a single server** (a simple app, or Docker Compose on one host): use `--workers` ✅[^fa-docker]:
     ```dockerfile
     CMD ["fastapi", "run", "app/main.py", "--port", "80", "--workers", "4"]
     ```
     The guide adds that none of this is a rule "written in stone" ✅[^fa-docker]. `--workers` cannot be combined with `--reload` ✅[^cli-src].
   - **Size the count by memory.** Processes normally do not share memory, so each worker holds its own copy of what the code loads ✅[^fa-concepts]. With memory-heavy apps (machine-learning models, for example), check how much memory you use and adjust the number of containers per machine ✅[^fa-docker]. None of the official pages read gives a formula for the worker count; a hosting provider's production guide says that matching workers to CPU cores fails as a default for async FastAPI, because one worker already serves many connections on its event loop while memory grows roughly linearly per worker ✅[^render]. In the lab, with `--workers 2`, a minimal app's workers held about 51 MB resident each and the supervisor 29 MB; the same app with a 200 MiB buffer created at import held about 256 MB per worker, so every worker paid for it ✅[^lab].
   - **Restarts.** Uvicorn starts workers with spawn rather than Gunicorn's pre-fork, so its manager also works on Windows ✅[^uv-deploy]. It restarts child processes that die unexpectedly and kills a child that gets stuck, which it detects through a pipe ✅[^uv-deploy]. On Unix, `SIGHUP` restarts the workers one at a time, `SIGTTIN` adds one and `SIGTTOU` removes one ✅[^uv-deploy]. In the lab, with `--workers 2`, one worker killed with `SIGKILL` was logged as `Child process [62] died`, and a new worker (PID 68) answered the next requests ✅[^lab]. `SIGTTIN` to the supervisor took the workers from 2 to 3 and `SIGTTOU` back to 2, each logged ("Received SIGTTIN, increasing the number of processes.") ✅[^lab]. Workers mainly help with replication and a little with restarts; HTTPS, running on startup and the other deployment concepts still need their own answer ✅[^fa-workers]. CPU and memory limits of containers → `kubernetes/container-cpu-memory-limits-deep-dive.md`.

7. **Run the previous steps once.** In most cases, steps such as database migrations should run once, in a single process, even when the app later runs several workers; run in parallel, delicate steps such as a migration could conflict with each other ✅[^fa-concepts]. With replicated containers, run them first in a separate single-process container; on Kubernetes that would probably be an Init Container ✅[^fa-docker].

8. **Put HTTPS in front of the server.** HTTPS is normally provided by a TLS termination proxy outside the application server, and something must renew the certificates ✅[^fa-concepts]. The CLI docs say that in most cases you would, and should, have such a proxy on top of `fastapi run` ✅[^fa-cli-doc]. Uvicorn then trusts the proxy's forwarded headers only from the addresses in `--forwarded-allow-ips` (default `127.0.0.1` and `::1`) ✅[^uv-settings]: set it to the proxy's addresses, and set `--root-path` when the proxy strips a path prefix (`fastapi/deployment-and-upgrades/behind-a-proxy.md`).

9. **Plan the shutdown.** Uvicorn treats `SIGINT` and `SIGTERM` as exit signals ✅[^uv-server-src]. On exit it optionally keeps serving for `--timeout-lame-duck` seconds (default 0), then stops accepting connections, asks the open connections to shut down, and waits for the remaining work for at most `timeout_graceful_shutdown`, cancelling what is still running after that ✅[^uv-server-src][^uv-settings]. Last, it sends the lifespan shutdown event, unless a forced exit was requested ✅[^uv-server-src]. The settings page lists no default for `--timeout-graceful-shutdown` ✅[^uv-settings]. In the lab, with none set, a 3-second request in flight when `SIGTERM` arrived still got its 200 after 3.0 s; Uvicorn logged `Waiting for connections to close`, then ran the lifespan shutdown ✅[^lab]. To bound the wait, start `uvicorn` with `--timeout-graceful-shutdown` ✅[^uv-settings], since `fastapi run` does not pass it ✅[^cli-src]. The platform's own grace period → `kubernetes/workloads/pod-lifecycle-and-probes.md`.

10. **Tune limits and timeouts on the `uvicorn` command, if needed.** Settings can also come from `UVICORN_`-prefixed environment variables; CLI options and `uvicorn.run()` arguments take precedence over them ✅[^uv-settings].

    | Option | Default | Effect |
    |---|---|---|
    | `--timeout-keep-alive` | 5 s | Closes a keep-alive connection that sends nothing new for that long ✅[^uv-settings] |
    | `--limit-concurrency` | `None` | Above the limit, a new request gets "503 Service Unavailable" at once; refused requests are not queued and not held in the backlog ✅[^uv-settings][^uv-behavior] |
    | `--backlog` | 2048 | The TCP accept queue passed to `listen()`, independent of `--limit-concurrency` ✅[^uv-settings] |
    | `--limit-max-requests` | `None` | The process terminates after that many requests; meant for use with a process manager, against memory leaks ✅[^uv-behavior] |
    | `--limit-max-requests-jitter` | 0 | Each worker adds a random 0 to jitter to its limit, so restarts are staggered ✅[^uv-settings] |
    | `--timeout-worker-healthcheck` | 5 s | How long a worker has to answer a health check ✅[^uv-settings] |

## Verify
1. **The image answers.** With the guide's `app/main.py` (a `GET /items/{item_id}` route returning `item_id` and `q`) ✅[^fa-docker]:
   ```sh
   docker build -t myimage .
   docker run -d --name mycontainer -p 80:80 myimage
   curl "http://127.0.0.1/items/5?q=somequery"
   ```
   Expected: `{"item_id": 5, "q": "somequery"}` ✅[^fa-docker].
2. **The stop signal reaches the server.** The lab's check, on a container whose lifespan prints `lifespan shutdown ran` at shutdown (grep for your own app's line) ✅[^lab]:
   ```sh
   docker stop mycontainer
   docker inspect -f '{{.State.ExitCode}}' mycontainer
   docker logs mycontainer 2>&1 | grep -c "lifespan shutdown ran"
   ```
   Expected: exit code `0` and a count of `1`. A shell-form `CMD` gave `137` and `0` in the lab ✅[^lab]. Uvicorn's own log ends with `Waiting for application shutdown.` and `Application shutdown complete.` when the lifespan shutdown runs ✅[^lab].
3. **In-flight requests finish.** Send a request that takes a few seconds, stop the server during it, and check the response: in the lab the client still got 200 ✅[^lab].
4. **Workers are supervised.** Start with `--workers 2`; the startup log shows one PID for the process manager and one per worker, as in the server-workers page's example ✅[^fa-workers]. Kill one worker with `kill -9 <pid>`. Expected: `Child process [<pid>] died` in the log, and requests still answered by a new worker ✅[^lab].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `RuntimeError: To use the fastapi command, please install "fastapi[standard]"` | Plain `fastapi` has not included fastapi-cli and Uvicorn since 0.112.0 ✅[^fa-release]; seen in the lab on 0.168.1 ✅[^lab] | Install `fastapi[standard]` ✅[^fa-release] |
| `docker stop` ends in a kill: the container exits with 137, and no lifespan shutdown runs | A shell-form `CMD`: in the lab it gave exit code 137 and no lifespan shutdown line ✅[^lab]. A reported incident traces the same symptom to `sh` as PID 1 with no `SIGTERM` handler: the stop signal was dropped, Uvicorn kept serving, and Docker ended it with `SIGKILL` ✅[^deerflow] | Exec-form `CMD` ✅[^fa-docker]. In the same report, `exec` in the shell command let Uvicorn receive `SIGTERM` and run the lifespan teardown, while `init: true` alone did not fix it ✅[^deerflow] |
| The server cannot be reached from outside the container | It listens on `127.0.0.1`: the default of `fastapi dev` ✅[^fa-cli-doc] and of plain `uvicorn` ✅[^uv-settings] | `fastapi run` (`0.0.0.0` by default) ✅[^fa-cli-doc], or `uvicorn --host 0.0.0.0` ✅[^uv-settings] |
| Dropped requests, exhausted connection pools or memory pressure after deploying | The hot-reloading `fastapi dev` setup was pushed to a server; a hosting provider's guide reports these effects ✅[^render] | `fastapi run`; auto-reload is for development only ✅[^fa-cli-doc] |
| Redirects point to `http://…` or the logs show the proxy's IP as the client | The server does not trust the proxy's forwarded headers ✅[^fa-proxy] | `--forwarded-allow-ips` with the proxy's addresses → `fastapi/deployment-and-upgrades/behind-a-proxy.md` |
| Out-of-memory kills after raising `--workers` | Each worker holds its own memory ✅[^fa-concepts]; blindly matching workers to cores is what triggers out-of-memory kills, per the same hosting guide ✅[^render] | Measure memory per worker and fit the count to the memory available ✅[^fa-docker] |
| Locked tables or duplicated data at startup | Each worker ran the same migration at the same time ✅[^render] | Run migrations once, before the app processes start ✅[^fa-concepts][^fa-docker] |
| `--workers` and `--reload` are set together | The two options are mutually exclusive ✅[^cli-src][^uv-settings] | Drop `--reload` outside development |
| `Cancel N running task(s), timeout graceful shutdown exceeded` in the log | `timeout_graceful_shutdown` was reached, so Uvicorn cancelled the running tasks ✅[^uv-server-src] | Raise `--timeout-graceful-shutdown` or shorten the requests, within the platform's grace period |
| ⚖️ open conflict: should production run Gunicorn with Uvicorn workers? | Side A (Rank 1): Uvicorn's deployment page says that, as a general rule, you probably want to run `gunicorn -k uvicorn.workers.UvicornWorker` for production, and calls Gunicorn probably the simplest way to run and manage Uvicorn in production ✅[^uv-deploy]. Side B (Rank 1): FastAPI's Docker guide says the Gunicorn-based `tiangolo/uvicorn-gunicorn-fastapi` image is deprecated; it existed because Uvicorn could not manage and restart dead workers, and now that Uvicorn and the `fastapi` command support `--workers`, there is no reason to use such a base image ✅[^fa-docker] | Both pages leave this standing: the `uvicorn.workers` module is deprecated in favour of the `uvicorn-worker` package, and some Uvicorn options such as `--limit-concurrency` are not yet supported under Gunicorn ✅[^uv-deploy] |

## Takeaways
- Start production containers with `fastapi run` (or `uvicorn`) in an exec-form `CMD`, never through a shell. [rule-candidate]
- On a cluster, run one server process per container and let the cluster replicate; use `--workers` only on a single server, sized by measured memory per worker. [rule-candidate]
- Run migrations and other one-time steps once, in their own process, before the app processes start. [rule-candidate]
- Make sure in-flight requests can finish inside the platform's grace period; `fastapi run` cannot set Uvicorn's shutdown timeout.

## Verification status
- Verified: 103 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [FastAPI CLI (docs source at tag 0.168.1)](https://github.com/fastapi/fastapi/blob/0.168.1/docs/en/docs/fastapi-cli.md) — FastAPI, 2026. Rank 1. Backs: `fastapi dev` versus `fastapi run`, `FASTAPI_ENV`, the `pyproject.toml` entrypoint, the termination proxy. [^fa-cli-doc]
- [fastapi_cli/cli.py at 0.0.34](https://github.com/fastapi/fastapi-cli/blob/0.0.34/src/fastapi_cli/cli.py) — FastAPI, 2026. Rank 1. Backs: app resolution order and auto-discovery, option defaults, the options passed to `uvicorn.run()`, `--workers` versus `--reload`. [^cli-src]
- [fastapi 0.168.1 metadata (PyPI JSON API)](https://pypi.org/pypi/fastapi/0.168.1/json) — FastAPI (package metadata on PyPI), 2026. Rank 1. Backs: `requires_python` `>=3.11`. [^pypi-fastapi]
- [Deployments Concepts](https://fastapi.tiangolo.com/deployment/concepts/) — FastAPI, 2026. Rank 1. Backs: TLS termination proxy, workers, memory per process, previous steps run once. [^fa-concepts]
- [FastAPI in Containers - Docker](https://fastapi.tiangolo.com/deployment/docker/) — FastAPI, 2026. Rank 1. Backs: dependency export, the Dockerfile and its layer order, exec form, one process per container, `--workers` on a single server, memory, Init Containers, the deprecated Gunicorn image, the verify commands. [^fa-docker]
- [Server Workers - Uvicorn with Workers](https://fastapi.tiangolo.com/deployment/server-workers/) — FastAPI, 2026. Rank 1. Backs: PIDs of the manager and workers in the log, what workers solve. [^fa-workers]
- [Behind a Proxy](https://fastapi.tiangolo.com/advanced/behind-a-proxy/) — FastAPI, 2026. Rank 1. Backs: an untrusted proxy's headers are not interpreted. [^fa-proxy]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: 0.112.0 and `fastapi[standard]`. [^fa-release]
- [Deployment](https://uvicorn.dev/deployment/) — Uvicorn, 2026. Rank 1. Backs: process manager, spawn, restarts and signals, Gunicorn and `uvicorn-worker`. [^uv-deploy]
- [Settings](https://uvicorn.dev/settings/) — Uvicorn, 2026. Rank 1. Backs: `--host` default, `--forwarded-allow-ips` default, timeouts, limits and backlog, environment variables, uvloop and httptools compatibility, `--workers` versus `--reload`. [^uv-settings]
- [Server Behavior](https://uvicorn.dev/server-behavior/) — Uvicorn, 2026. Rank 1. Backs: `--limit-concurrency` and `--limit-max-requests`. [^uv-behavior]
- [Installation](https://uvicorn.dev/installation/) — Uvicorn, 2026. Rank 1. Backs: what plain `uvicorn` and `uvicorn[standard]` install. [^uv-install]
- [uvicorn/server.py at 0.57.0](https://github.com/Kludex/uvicorn/blob/0.57.0/uvicorn/server.py) — Uvicorn, 2026. Rank 1. Backs: handled signals, the shutdown sequence, cancelling on timeout, lifespan shutdown. [^uv-server-src]
- [FastAPI Production Best Practices & Deployment Guide](https://render.com/articles/fastapi-production-best-practices) — Render, 2026. Rank 4. Backs: harm of `fastapi dev` on a server, workers versus cores, parallel migrations. [^render]
- [[bug] Gateway container's `sh -c` PID 1 drops SIGTERM: lifespan shutdown never runs, every stop ends in SIGKILL (issue #6835)](https://github.com/bytedance/deer-flow/issues/6835) — bytedance/deer-flow on GitHub, 2026. Rank 6. Backs: Troubleshooting, the shell-as-PID-1 incident. [^deerflow]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probe `probes/p21_server_and_upgrade_behaviour.py` and the `p22-cmd-form/` folder. [^lab]
- `fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md` — the full investigation, with the misconceptions section.
- `fastapi/deployment-and-upgrades/behind-a-proxy.md` — forwarded headers and `root_path` behind the TLS termination proxy.
- `fastapi/deployment-and-upgrades/versions-and-upgrades.md` — pinning, current versions and breaking changes.
- `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md` — the lifespan cleanup that a graceful shutdown runs.
- `fastapi/lab-setup.md` — how the lab behind the marked results is built and run.
- `kubernetes/workloads/pod-lifecycle-and-probes.md` — probes, termination and the grace period.
- `kubernetes/workloads/deployments-and-rollouts.md` — rolling updates of replicated containers.
- `kubernetes/container-cpu-memory-limits-deep-dive.md` — what memory and CPU limits do to a container.
- `linux/processes/signals.md` — signals, handlers and PID 1.
- `linux/containers/overlayfs-and-image-layers.md` — image layers and the build cache.
- `performance/code-review/problem-classes-containers-and-runtime-config.md` — worker counts sized from the host.
- `operations/config-at-startup.md` and `operations/structured-logging.md` — configuration and logging at startup.

---
schema: knowledge-doc/v1
type: how-to
topic: fastapi
status: verified
applies-to: ["Python 3.15.3 (python:3.15.3-slim image)", "FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4 / pydantic-core 2.50.5, AnyIO 4.16.0, Uvicorn 0.57.0, HTTPX 0.29.0", "orjson 3.13.0, nginx 1.29.8", "pydantic-settings 2.16.4, SQLAlchemy 2.1.10, SQLModel 0.0.50, aiosqlite 0.22.1, PyJWT 2.15.1, pwdlib 0.4.2", "Docker 29.9.2 on Windows 11 (Linux containers)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, lab, docker, probes, testclient, httpx, uvicorn]
ranked-sources: true
---

# Run FastAPI probes in a container lab

## Summary
**TL;DR:** The `fastapi/` docs back the behaviours the official pages leave open with small Python programs ("probes"), each run once in a container image with the FastAPI stack pinned ✅[^lab]. A probe builds a FastAPI app, sends requests to it in the same process (through `TestClient` or HTTPX's `ASGITransport`), or starts a real Uvicorn server in a subprocess when the server itself matters, and prints what it saw ✅[^lab].
**Use this when:** you want to re-run a result quoted in a `fastapi/` doc, check a behaviour after an upgrade, or add a probe of your own.
**Not this doc:** which versions are current and what changed between releases → `fastapi/deployment-and-upgrades/`; the reading order → `fastapi/learning-path.md`.

## Goal & prerequisites
**End state:** `sh run-lab.sh` prints one block per probe, and `out/p01_threadpool_limit.txt` begins with `default total_tokens: 40` ✅[^lab].

**Needs:**
- Docker with Linux containers (the lab ran on Docker 29.9.2 under Windows 11) and network access for `docker build` and for probes `p18`, `p21` and `p23`, which install `greenlet`, `fastapi[standard]` and `orjson` at run time ✅[^lab]. `p27` also pulls `nginx:1.29-alpine` ✅[^lab].
- The lab folder `research/fastapi/lab-2026-12-16/` of this repository: `Dockerfile`, `run-lab.sh`, `probes/`.
- FastAPI 0.168.1 itself requires Python 3.11 or later ✅[^pypi-fastapi]; the lab uses Python 3.15.3, the current release on the lab date ✅[^python].

Terms used below:
- **ASGI** (Asynchronous Server Gateway Interface): the calling convention between a Python web server and an async app. Analogy: a standard socket that any server plugs into; FastAPI is the appliance.
- **In-process request**: the test client calls the ASGI app as a function, with no network. Example: `httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t")`.
- **Probe**: one `.py` file that exercises one behaviour and prints the result, like a lab-notebook entry that can be re-run.

## Steps
1. **Build the image with the FastAPI stack pinned.** The `Dockerfile` starts from `python:3.15.3-slim` and installs `fastapi==0.168.1 starlette==1.10.0 pydantic==2.14.4 pydantic-core==2.50.5 uvicorn==0.57.0 httpx==0.29.0 pydantic-settings==2.16.4 sqlalchemy==2.1.10 sqlmodel==0.0.50 python-multipart==0.0.34` plus `aiosqlite`, `pytest`, `anyio`, `pyjwt` and `pwdlib[argon2]` unpinned; the lab README records the versions those resolved to ✅[^lab].
   ```sh
   cd research/fastapi/lab-2026-12-16
   docker build -t kb-fastapi-lab:0.168.1 .
   ```
2. **Run every probe.** `run-lab.sh` mounts `probes/` read-only at `/lab`, runs each `p*.py` in a fresh container, and writes its output to `out/<probe>.txt` ✅[^lab]. On Git Bash for Windows, turn off path conversion so `/lab` reaches Docker unchanged:
   ```sh
   MSYS_NO_PATHCONV=1 sh run-lab.sh
   ```
   The two multi-container probes have their own script: `p22-cmd-form/run.sh` and `p27-nginx-buffering/run.sh`, which starts nginx and the app on a private Docker network and removes both afterwards ✅[^lab]. `p25` also ran on the Windows host, in a venv with only pydantic-settings and Pydantic, because its claim is about Windows ✅[^lab].
3. **Run one probe** while working on it, with warnings hidden:
   ```sh
   MSYS_NO_PATHCONV=1 docker run --rm -v "$(pwd)/probes:/lab:ro" kb-fastapi-lab:0.168.1 python -W ignore /lab/p05_yield_scope_timing.py
   ```
4. **Pick the client by what the probe measures.** For orderings and status codes, `TestClient` is enough; use it as a context manager (`with TestClient(app) as c:`) when the probe needs the lifespan, because without `with` the lifespan did not run ✅[^lab]. For concurrency (how many handlers run at once), send concurrent requests with `asyncio.gather` over `httpx.AsyncClient(transport=httpx.ASGITransport(app=app))`, which also skips the lifespan ✅[^lab]. For server behaviour (logs, client disconnects), start `python -m uvicorn` in a subprocess and poll until it answers: the Uvicorn probes (`p14`, `p16`, `p21`) retry the first request every 0.2 s, for up to 20 or 30 s, while it fails to connect ✅[^lab].
5. **Clean up** when done: remove the images and the output you do not keep.
   ```sh
   docker image rm kb-fastapi-lab:0.168.1 python:3.15.3-slim
   ```

## Verify
- `docker run --rm kb-fastapi-lab:0.168.1 python -V` prints `Python 3.15.3`, and `pip list` in the image shows `fastapi 0.168.1`, `starlette 1.10.0`, `pydantic 2.14.4`, `anyio 4.16.0`, `uvicorn 0.57.0` ✅[^lab].
- `out/p01_threadpool_limit.txt` shows `default total_tokens: 40` and a peak of 40 concurrent `def` handlers for 100 requests ✅[^lab].
- `out/p05_yield_scope_timing.txt` shows, for `scope="function"`, the dependency's cleanup before `response body sent` ✅[^lab].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `StarletteDeprecationWarning: Using httpx with starlette.testclient is deprecated; install httpx2 instead.` on every `TestClient` import | Starlette 1.10.0 warns when its test client runs on HTTPX ✅[^lab] | Harmless for the lab: run with `python -W ignore`; under `-W error` the import fails with exit code 1 ✅[^lab] |
| `ImportError: The SQLAlchemy asyncio module requires that the Python 'greenlet' library is installed` | `pip install sqlalchemy` did not bring `greenlet` in the lab ✅[^lab] | Install `sqlalchemy[asyncio]`, or `greenlet` itself (probe `p18` installs it at run time) ✅[^lab] |
| `httpx.ConnectError: [Errno 111] Connection refused` from a Uvicorn probe | The request was sent before the server listened ✅[^lab] | Poll in a loop until the first request succeeds |
| `docker run` cannot find `/lab/p01….py` on Windows | Git Bash rewrote `/lab/...` into a Windows path | Set `MSYS_NO_PATHCONV=1` |
| A probe hangs for minutes | Docker Desktop is busy with other containers (the lab shared the machine with other jobs) | Wait, or run fewer containers at once; check with `docker ps` |

## Rollback
Remove the image (`docker image rm kb-fastapi-lab:0.168.1 python:3.15.3-slim`) and the `out/` files you do not keep. The probes write nothing outside their container except `out/`.

## Takeaways
- Pin every package in the image; a probe result holds for the versions it ran on, not for "FastAPI" in general. [rule-candidate]
- Use `with TestClient(app)` whenever the behaviour involves the lifespan or lifespan dependencies. [rule-candidate]
- Measure concurrency with concurrent `ASGITransport` requests, and server behaviour with a real Uvicorn process.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [fastapi 0.168.1 on PyPI](https://pypi.org/project/fastapi/0.168.1/) — FastAPI (package metadata on PyPI), 2026. Rank 1. Backs: requires Python 3.11 or later. [^pypi-fastapi]
- [Python 3.15.3](https://www.python.org/downloads/release/python-3153/) — Python Software Foundation, 2026. Rank 1. Backs: the Python release used by the lab. [^python]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16: `Dockerfile`, `run-lab.sh`, probes `p01` to `p21` and `p23` to `p26` in `probes/`, `p22` in `p22-cmd-form/` and `p27` in `p27-nginx-buffering/`, with their outputs in `out/`, and the table of observed results (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, Docker 29.9.2 on Windows 11). [^lab]

## Related
- `fastapi/index.md` — the topic and its subtopics.
- `fastapi/best-practices.md` — the practices whose evidence comes from these probes.
- `python/python-lab-setup.md` — the Python topic's own lab.

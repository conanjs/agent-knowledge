---
schema: knowledge-doc/v1
type: reference
topic: fastapi/deployment-and-upgrades
status: verified
applies-to: ["FastAPI 0.100.0 to 0.168.1 (latest on 2026-12-16)", "fastapi-cli 0.0.34", "Starlette 1.10.0", "Pydantic 2.14.4", "Uvicorn 0.57.0", "Python 3.15.3 (lab)", "PyPI metadata read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, versions, upgrades, release-notes, pinning, breaking-changes, pydantic-v1, starlette-1, on_event, orjson, performance, benchmarks]
derived-from: [fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md]
ranked-sources: true
---

# FastAPI versions, upgrades and performance notes

## Summary
**TL;DR:** FastAPI is still at 0.x: PATCH releases are for bug fixes and non-breaking changes, while breaking changes and new features land in MINOR releases, so pin FastAPI to a tested range and leave Starlette unpinned ✅[^fa-versions]. On 2026-12-16 the latest release was FastAPI 0.168.1 (2026-12-14), requiring Python 3.11 or later and `starlette>=1.6.0` ✅[^pypi-fastapi]. Between 0.100.0 and 0.168.1, FastAPI dropped Pydantic v1 and Python 3.8 to 3.10, moved to Starlette 1.x, and deprecated `ORJSONResponse`, `UJSONResponse` and `FastAPI(root_path=...)` ✅[^fa-release].
**Use this when:** you upgrade an app from an older 0.x release, pin FastAPI and its companions, check which release changed a behaviour, or weigh a performance claim.
**Not this doc:** how to run and ship the app → `fastapi/deployment-and-upgrades/running-in-production.md`; semantic versioning and pinning in general → `versioning/semantic-versioning.md`; Python release support windows → `python/python-versions-and-support.md`.

## Scope
The FastAPI version policy; the latest releases of FastAPI, Starlette, Pydantic, Uvicorn, fastapi-cli and Python on 2026-12-16, and FastAPI 0.168.1's declared requirements; the release-note entries from 0.100.0 to 0.168.1 that change what an upgrading app must do; and the performance notes of the official docs. The lab column records what the lab of 2026-12-16 observed on 0.168.1. PATCH = the last number of a version (3 in 0.2.3); MINOR = the middle number (2 in 0.2.3) ✅[^fa-versions].

## Catalog
### Version policy

| Rule | What it says |
|---|---|
| Why 0.x | Each version could potentially have breaking changes ✅[^fa-versions] |
| PATCH releases | Bug fixes and non-breaking changes ✅[^fa-versions] |
| MINOR releases | Breaking changes and new features ✅[^fa-versions] |
| Pin FastAPI | To the latest version known to work, for example `fastapi[standard]>=0.112.0,<0.113.0`, which accepts 0.112.2 ✅[^fa-versions] |
| Upgrade | Have tests, upgrade, run the tests, and pin the new version once they pass ✅[^fa-versions] |
| Starlette | Do not pin it: each FastAPI version uses the specific newer Starlette it needs ✅[^fa-versions] |
| Dropping a Python version | Marked a breaking change only to make it visible: an installer on the old Python installs the last compatible release (0.124.4 for Python 3.8) ✅[^fa-release]. The drop of Python 3.10 came in 0.162.6, a PATCH release, under Breaking Changes ✅[^fa-release] |

### Latest releases on 2026-12-16

| Package | Latest | Released | Requires Python | In the lab |
|---|---|---|---|---|
| FastAPI | 0.168.1 ✅[^pypi-fastapi] | 2026-12-14 ✅[^pypi-fastapi][^fa-release] | ≥ 3.11 ✅[^pypi-fastapi] | 0.168.1 ✅[^lab] |
| Starlette | 1.10.0 ✅[^pypi-starlette] | 2026-10-24 ✅[^pypi-starlette] | ≥ 3.11 ✅[^pypi-starlette] | 1.10.0 ✅[^lab] |
| Pydantic | 2.14.4 ✅[^pypi-pydantic] | 2026-11-19 ✅[^pypi-pydantic] | ≥ 3.10 ✅[^pypi-pydantic] | 2.14.4, pydantic-core 2.50.5 ✅[^lab] |
| Uvicorn | 0.57.0 ✅[^pypi-uvicorn] | 2026-12-14 ✅[^pypi-uvicorn] | ≥ 3.11 ✅[^pypi-uvicorn] | 0.57.0 ✅[^lab] |
| fastapi-cli | 0.0.34 ✅[^pypi-cli] | 2026-11-13 ✅[^pypi-cli] | ≥ 3.11 ✅[^pypi-cli] | 0.0.34, installed by `fastapi[standard]==0.168.1` ✅[^lab] |
| Python | 3.15.3 ✅[^python-dl] | 2026-12-08 ✅[^python] | — | 3.15.3 ✅[^lab] |

### What FastAPI 0.168.1 declares

| Part | Requirements |
|---|---|
| Python | `>=3.11` ✅[^pypi-fastapi] |
| Always installed | `starlette>=1.6.0`, `pydantic>=2.9.0`, `anyio>=4.1.0`, `typing-extensions>=4.13.0`, `typing-inspection>=0.4.2`, `annotated-doc>=0.0.2`, `opentelemetry-api>=1.44.0` ✅[^pypi-fastapi] |
| `standard` extra | `fastapi-cli[standard]>=0.0.32`, `uvicorn[standard]>=0.12.0`, `httpx>=0.23.0,<1.0.0`, `httpx2>=2.0.0`, `jinja2>=3.1.5`, `python-multipart>=0.0.18`, `email-validator>=2.0.0`, `pydantic-settings>=2.0.0`, `pydantic-extra-types>=2.0.0`, `opentelemetry-sdk>=1.44.0`, `opentelemetry-exporter-otlp-proto-http>=1.44.0`, `fastar>=0.9.0` ✅[^pypi-fastapi] |

### Release history that matters for upgrading

Each row is a release-notes entry ✅[^fa-release]; the last column adds what the lab saw on 0.168.1.

| Version (date) | Area | Change | Lab on 0.168.1 |
|---|---|---|---|
| 0.100.0 (2023-07-07) | Pydantic | Supports Pydantic v2 and still supports v1 ✅[^fa-release] | |
| 0.104.0 (2023-10-18) | Python | Drops Python 3.7; requires 3.8 or above ✅[^fa-release] | |
| 0.106.0 (2023-12-25) | `yield` dependencies | Using resources from dependencies with `yield` in background tasks is no longer supported ✅[^fa-release] | |
| 0.110.0 (2024-02-24) | `yield` dependencies | A `yield` dependency that catches an exception with `except` must raise it again; fixes memory that grew on internal server errors ✅[^fa-release] | |
| 0.112.0 (2024-08-02) | Packaging | Plain `fastapi` no longer includes the standard dependencies (Uvicorn, fastapi-cli, …): install `fastapi[standard]`; adds `python -m fastapi` ✅[^fa-release] | The `fastapi` command in a plain install raised `RuntimeError: To use the fastapi command, please install "fastapi[standard]"` ✅[^lab] |
| 0.119.0 (2025-10-11) | Pydantic | Deprecates Pydantic v1 support; allows `pydantic.v1` and v2 models in one app, to ease migration ✅[^fa-release] | |
| 0.125.0 (2025-12-17) | Python | Drops Python 3.8 ✅[^fa-release] | |
| 0.126.0 (2025-12-20) | Pydantic | Drops Pydantic v1, keeps `pydantic.v1` briefly; minimum `pydantic>=2.7.0` ✅[^fa-release] | |
| 0.127.0 (2025-12-21) | Pydantic | Warns when `pydantic.v1` is used ✅[^fa-release] | |
| 0.128.0 (2025-12-27) | Pydantic | Drops `pydantic.v1` ✅[^fa-release] | |
| 0.128.3 (2026-02-06) | Starlette | Re-implements `on_event` in FastAPI for the next Starlette, keeping backwards compatibility; `starlette>=0.40.0,<1.0.0` ✅[^fa-release] | `@app.on_event("startup")` still ran, with a `DeprecationWarning`: "on_event is deprecated, use lifespan dependencies instead" ✅[^lab] |
| 0.129.0 (2026-02-12) | Python | Drops Python 3.9 ✅[^fa-release] | |
| 0.129.2 (2026-02-21) | Packaging | No more `fastapi-slim` releases; use `fastapi[standard]` or `fastapi` ✅[^fa-release] | |
| 0.130.0 (2026-02-22) | Responses | JSON responses serialized by Pydantic in Rust when there is a Pydantic return type or response model: "2x (or more)" faster ✅[^fa-release] | |
| 0.131.0 (2026-02-22) | Responses | Deprecates `ORJSONResponse` and `UJSONResponse`, listed under Breaking Changes ✅[^fa-release] | Importing both from `fastapi.responses` gave no warning (import only, not used) ✅[^lab] |
| 0.132.0 (2026-02-23) | Request validation | JSON requests need a valid JSON `Content-Type` by default; `strict_content_type=False` turns it off ✅[^fa-release] | |
| 0.133.0 (2026-02-24) | Starlette | Adds support for Starlette 1.0.0+ ✅[^fa-release] | |
| 0.134.0 (2026-02-27) | Starlette | Raises the floor from `starlette>=0.40.0` to `>=0.46.0` ✅[^fa-release] | |
| 0.135.2 (2026-03-01) | Pydantic | Raises the floor to `pydantic>=2.9.0` ✅[^fa-release] | |
| 0.137.0 (2026-06-14) | Routing | `router.routes` is a tree, not a plain list of `APIRoute` objects; treat it as internal ✅[^fa-release] | |
| 0.142.0 (2026-09-29) | Telemetry | Native OpenTelemetry support ✅[^fa-release] | |
| 0.143.0 (2026-10-08) | Telemetry | Automatic exporter setup is opt-in: `FASTAPI_OTEL_AUTO_CONFIGURE=true` or `FastAPI(telemetry={"auto_configure": True})` ✅[^fa-release] | |
| 0.145.0 (2026-10-18) | App object | Removes the deprecated `openapi_prefix` and the unused `**extra` from `FastAPI()` ✅[^fa-release] | |
| 0.146.0 (2026-10-18) | App object | Deprecates `root_path` in `FastAPI()`: configure the server with `fastapi run --root-path` ✅[^fa-release] | `FastAPI(root_path="/api")` warned "The `root_path` parameter is deprecated. Configure the server's root path instead…" ✅[^lab] |
| 0.148.0 (2026-10-19) | Request validation | Defaults of omitted parameters and fields are not validated unless `validate_default=True` ✅[^fa-release] | |
| 0.151.0 (2026-10-20) | Request validation | JSON bodies tell an explicit `null` apart from an omitted value ✅[^fa-release] | |
| 0.155.0 (2026-10-20) | Parameters | `**extra` removed from `Path`, `Query`, `Header`, `Cookie`, `Body`, `Form`, `File`; unknown keyword arguments raise `TypeError` ✅[^fa-release] | |
| 0.162.0 (2026-10-23) | Forms | Omitted `bool` form fields use their declared defaults or give missing-field errors, no longer `False` ✅[^fa-release] | |
| 0.162.3 (2026-11-10) | Python | Adds support for Python 3.15 ✅[^fa-release] | |
| 0.162.4 (2026-11-10) | Runtime | Requires AnyIO 4.1.0 or newer at runtime ✅[^fa-release] | |
| 0.162.6 (2026-11-13) | Python | Drops Python 3.10 ✅[^fa-release] | |
| 0.164.0, 0.165.0 (2026-11-18) | Limits | Configurable request body size limits; configurable form parsing limits ✅[^fa-release] | |
| 0.166.0 (2026-12-09) | Lifespan | Adds lifespan dependencies ✅[^fa-release] | |
| 0.168.0 (2026-12-11) | Dependencies | Supports `@contextmanager` and `@asynccontextmanager` dependencies ✅[^fa-release] | |
| 0.168.1 (2026-12-14) | Docs | Only a docs entry: an upgrade guide added to the FastAPI skill ✅[^fa-release] | |

### Performance notes

| Topic | What the official docs say |
|---|---|
| Benchmarks | TechEmpower results show FastAPI under Uvicorn as one of the fastest Python frameworks, below only Starlette and Uvicorn ✅[^fa-bench] |
| Reading benchmarks | Most do not test a tool's additional features; FastAPI cannot be faster than the Starlette it runs on; compare it with frameworks that also validate, serialize and document ✅[^fa-bench] |
| Automatic docs | Generated at startup, so they add no overhead to a running app ✅[^fa-bench] |
| Response model or return type | Pydantic serializes the data to JSON directly, without the `JSONResponse` class ✅[^fa-response]; in Rust since 0.130.0 ✅[^fa-release] |
| No response model | `jsonable_encoder`, then `JSONResponse` ✅[^fa-response] |
| A JSON `response_class` declared | Data filtered through `response_model`, then `jsonable_encoder` and Python's standard `json` library ✅[^fa-response] |
| A `Response` returned directly | No conversion, even with a `response_model`, and not documented in OpenAPI ✅[^fa-response] |
| Fastest path | A response model and no `response_class` in the decorator ✅[^fa-response] |
| orjson | A response model is probably better: Pydantic uses the same underlying Rust mechanisms as orjson; for orjson options, write a `Response` subclass with a `render()` method ✅[^fa-response] |
| pydantic-core | Pydantic's core validation is a separate package with validation for most types written in Rust ✅[^pydantic-why] |

## Lookup notes
- **The versions page is out of date on Pydantic.** It still says new Pydantic versions above 1.0.0 are always compatible and that Pydantic can be pinned to any version above 1.0.0 ✅[^fa-versions]. The release notes govern: `pydantic.v1` support was dropped in 0.128.0 and the floor has been `pydantic>=2.9.0` since 0.135.2 ✅[^fa-release], as FastAPI 0.168.1's metadata declares ✅[^pypi-fastapi].
- **The Starlette floor.** FastAPI 0.168.1 declares `starlette>=1.6.0` ✅[^pypi-fastapi]; the release that raised the floor from `>=0.46.0` to `>=1.6.0` was not identified.
- **Starlette 1.0 removals.** A third-party write-up (Rank 6) reports that Starlette 1.0.0 removed the `on_startup` and `on_shutdown` parameters, the `@app.route()` and `@app.websocket_route()` decorators and `add_event_handler()`, leaving `lifespan` as the only way, and dates 1.0.0 to 2026-03-22 ✅[^abit]. That date is later than FastAPI 0.133.0 (2026-02-24), which already added support for Starlette 1.0.0+ ✅[^fa-release]. PyPI resolves it: Starlette 1.0.0rc1 was uploaded on 2026-02-23 and 1.0.0 on 2026-03-22 ✅[^pypi-starlette], so FastAPI's support came the day after the release candidate. FastAPI's own `@app.on_event` kept working on Starlette 1.10.0 in the lab, with a deprecation warning ✅[^lab]; moving to lifespan → `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md`.
- **`ORJSONResponse` and `UJSONResponse`.** Deprecated since 0.131.0 ✅[^fa-release]; importing them gave no warning on 0.168.1, but returning data through `ORJSONResponse` raised `FastAPIDeprecationWarning: ORJSONResponse is deprecated, FastAPI now serializes data directly to JSON bytes via Pydantic when a return type or response model is set` (`p23`) ✅[^lab].
- **JSON speed, measured once (`p23`).** 2,000 small objects, mean of 50 in-process requests: a `-> list[Item]` return type 6.49 ms; plain dicts with no model 32.40 ms; `response_class=ORJSONResponse` 32.00 ms, because the data still went through `jsonable_encoder`; `ORJSONResponse` returned directly 2.04 ms and `JSONResponse` returned directly 3.90 ms, both without validation or filtering ✅[^lab]. One run on a busy machine: rely on the order, not the milliseconds.
- **Python drops can arrive in a PATCH release.** 0.162.6 dropped Python 3.10 ✅[^fa-release]. Per the 0.125.0 note, an installer on a dropped Python version refuses the new release and installs the last compatible one (0.124.4 for Python 3.8) ✅[^fa-release]; check the Python floor before moving to a new PATCH as well.
- **fastapi-cli comes through the extra.** `fastapi[standard]` 0.168.1 asks for `fastapi-cli[standard]>=0.0.32` ✅[^pypi-fastapi]; the lab got 0.0.34 ✅[^lab]. The CLI's options are those of the installed fastapi-cli version.
- **Measuring your own app.** These notes say where serialization time goes, not how fast an app is; percentiles, queueing and benchmark method → `performance/`.

## Takeaways
- Pin FastAPI to a tested MINOR range, never Starlette, and read every release note between the old and new MINOR before upgrading. [rule-candidate]
- Check the Python floor of the target release: Python 3.11 or later for FastAPI 0.168.1. [rule-candidate]
- Upgrading past 0.126.0 means Pydantic v2 only; past 0.146.0, move `root_path` to the server; past 0.131.0, replace `ORJSONResponse` with a response model. [rule-candidate]
- For JSON speed, declare a response model or return type and no `response_class`.

## Verification status
- Verified: 104 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [About FastAPI versions](https://fastapi.tiangolo.com/deployment/versions/) — FastAPI, 2026. Rank 1. Backs: 0.x policy, PATCH and MINOR, pinning, upgrading, Starlette, the outdated Pydantic line. [^fa-versions]
- [Release Notes](https://fastapi.tiangolo.com/release-notes/) — FastAPI, 2026. Rank 1. Backs: every row of the release history, Python drops, 0.130.0 serialization. [^fa-release]
- [fastapi 0.168.1 metadata (PyPI JSON API)](https://pypi.org/pypi/fastapi/0.168.1/json) — FastAPI (package metadata on PyPI), 2026. Rank 1. Backs: version, upload date, `requires_python`, `requires_dist` and the `standard` extra. [^pypi-fastapi]
- [starlette metadata (PyPI JSON API)](https://pypi.org/pypi/starlette/json) — Starlette (package metadata on PyPI), 2026. Rank 1. Backs: latest version 1.10.0, its upload date and Python requirement; the 1.0.0rc1 and 1.0.0 upload dates. [^pypi-starlette]
- [pydantic metadata (PyPI JSON API)](https://pypi.org/pypi/pydantic/json) — Pydantic (package metadata on PyPI), 2026. Rank 1. Backs: latest version 2.14.4, its upload date and Python requirement. [^pypi-pydantic]
- [uvicorn metadata (PyPI JSON API)](https://pypi.org/pypi/uvicorn/json) — Uvicorn (package metadata on PyPI), 2026. Rank 1. Backs: latest version 0.57.0, its upload date and Python requirement. [^pypi-uvicorn]
- [fastapi-cli metadata (PyPI JSON API)](https://pypi.org/pypi/fastapi-cli/json) — FastAPI (package metadata on PyPI), 2026. Rank 1. Backs: latest version 0.0.34, its upload date and Python requirement. [^pypi-cli]
- [Python 3.15.3](https://www.python.org/downloads/release/python-3153/) — Python Software Foundation, 2026. Rank 1. Backs: release date 2026-12-08. [^python]
- [Download Python](https://www.python.org/downloads/) — Python Software Foundation, living (read 2026-12-16). Rank 1. Backs: 3.15.3 offered as the current download. [^python-dl]
- [Benchmarks](https://fastapi.tiangolo.com/benchmarks/) — FastAPI, 2026. Rank 1. Backs: the TechEmpower claim and how to read benchmarks. [^fa-bench]
- [Custom Response - HTML, Stream, File, others](https://fastapi.tiangolo.com/advanced/custom-response/) — FastAPI, 2026. Rank 1. Backs: the three JSON paths, returning a `Response`, the fastest path, orjson. [^fa-response]
- [Why use Pydantic Validation?](https://docs.pydantic.dev/latest/why/) — Pydantic, 2026. Rank 1. Backs: pydantic-core in Rust. [^pydantic-why]
- [Starlette 1.0.0: Eight Years on Zero-Ver and Finally a Stable Release](https://abit.ee/en/soft/starlette-python-framework-100-fastapi-asgi-async-web-development-release-mcp-sdk-en) — abit.ee, 2026. Rank 6. Backs: Lookup notes, Starlette 1.0.0 removals and date. [^abit]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probe `p21` and the lab's version table. [^lab]
- `fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/deployment-and-upgrades/deployment-and-upgrades-deep-dive.md` — the full investigation.
- `fastapi/deployment-and-upgrades/running-in-production.md` — `fastapi[standard]` and the `fastapi run` command in use.
- `fastapi/deployment-and-upgrades/behind-a-proxy.md` — `--root-path` instead of `FastAPI(root_path=...)`.
- `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md` — lifespan dependencies, the replacement for `on_event`.
- `fastapi/request-flow/validation-and-serialization.md` — how response models validate and serialize.
- `fastapi/lab-setup.md` — the pinned lab image behind the lab column.
- `versioning/semantic-versioning.md` — 0.x rules and pinning in general.
- `python/python-versions-and-support.md` — Python release support windows.
- `performance/` — percentiles, queueing and benchmarking method.

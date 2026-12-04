# T-200 re-run, lab L6 case N2: `process.dlopen` under the permission model on Node.js 24.22.1 (2026-12-04)

## What and why

T-200 item 11 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §2 row 11 and §3 row "L6 Node 24.22.1", case N2). The docs predicted, from `src/env.cc` only, that on 24.22.1 a native addon load in `--permission-audit` mode fails with `ERR_DLOPEN_DISABLED` instead of publishing an audit message:

- `knowledge/js-runtime/node-permission-model-deep-dive.md` §1 table ("Native addons are the exception the source suggests"), §3 Audit mode steps 1 and 5;
- `knowledge/js-runtime/node-permission-model.md` How it works step 5 ("probably fails… (analysis, ours, from the source; not run)").

This re-run calls `process.dlopen()` under four flag sets and records which error comes back and whether `node:permission-model:addon` publishes anything.

**Limit.** The library loaded is the image's glibc (`/usr/lib/x86_64-linux-gnu/libc.so.6`), not a Node.js addon; no compiler is in the image and no download was allowed. The result shows which gate fires before or at `dlopen()`; it does not show that a real addon loads or runs. When the gate lets the call through, glibc is opened and Node.js then reports that the module did not register itself.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop, Docker Engine 29.9.2 (WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2) |
| Image | `node:24.22.1-bookworm-slim`, `node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`, linux/amd64 (the original lab's digest), `--network none`, as root (`out/host-docker.txt`) |
| Node.js | v24.22.1, V8 13.6.233.17-node.58, libuv 1.52.1 (`out/smoke.txt`) |
| Library | `/usr/lib/x86_64-linux-gnu/libc.so.6`, 1,926,232 bytes, glibc 2.36 (`out/smoke.txt`) |
| Downloads | None |

## Run-time estimate (written before the main run)

About 1 minute: the smoke stage and the four N2 cases each take a few seconds in the container. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh smoke   # out/host-docker.txt, out/smoke.txt, out/docker-run-smoke.txt
bash run.sh n2      # out/n2-results.txt, out/docker-run-n2.txt
```

`run.sh` runs `docker run --rm --name t200-l6-<stage> --network none -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim node run-n2.mjs <stage>` (with `MSYS_NO_PATHCONV=1`). `run-n2.mjs` runs each case as one `node` command without a shell and writes the command, exit code, stdout and stderr.

## Cases

| Case | Flags | `cases/dlopen.js` does |
|---|---|---|
| smoke | `node -v`; libc path and glibc version; `--permission-audit --allow-addons` accepted | — |
| n2a | none | Subscribes to `node:permission-model:{fs,child,worker,inspector,wasi,addon}` (all cases), calls `process.dlopen({exports:{}}, libc)`, prints the error `code`, `name`, `message` and the number of channel messages; then, when `process.permission` exists, calls `has('addon')` and counts the messages that call publishes |
| n2b | `--permission` | same |
| n2c | `--permission-audit` | same |
| n2d | `--permission-audit --allow-addons` | same |

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper: records Docker and the image digest, runs one stage in the container |
| `run-n2.mjs` | Driver inside the container |
| `cases/dlopen.js` | The N2 case script |
| `out/host-docker.txt` | Docker server version, image tag, digest, ID, platform |
| `out/smoke.txt` | Smoke stage output |
| `out/docker-run-smoke.txt` | Container stdout/stderr and `docker run` exit code, smoke stage |

# Node.js permission-model lab (2026-12-04)

Scripts and raw outputs behind `knowledge/js-runtime/node-permission-model-deep-dive.md` and `knowledge/js-runtime/node-permission-model.md` (`[^lab]`). Behaviour checks only: nothing is timed.

## Versions and environments

| Label | Where | Node.js |
|---|---|---|
| `linux-24.22.1` | `node:24.22.1-bookworm-slim` (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`, linux/amd64) on Docker Desktop 29.9.2 (WSL2 kernel 6.18.58.1), `--network none`, running as root | v24.22.1 (V8 13.6.233.17-node.58, libuv 1.52.1), npm 11.19.1 from the image |
| `win-24.22.1` | Windows 11 Pro 10.0.26300 x64, native, normal user (no Developer Mode, so file symlinks fail with `EPERM`) | v24.22.1 (same V8 and libuv), its bundled npm |

Not run: Node.js 22, 25 and 26. Claims about them in the docs come from the Node.js docs and source at the tags named there.

## How to run

From this folder (each run takes a few seconds):

```bash
docker run --rm --network none -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim node run-lab.mjs linux-24.22.1 --work /tmp/work   # Git Bash on Windows; use $(pwd) elsewhere
node run-lab.mjs win-24.22.1
```

- `run-lab.mjs` builds a work folder (`--work`, default `<os tmp>/perm-lab-<label>`) with `app/` (a copy of `cases/`), `granted/inside.txt`, `secret/secret.txt`, `secret/app.env`, `secret/data.db` (SQLite), three links inside `granted/` that point into `secret/`, and a local package `hello-bin` installed with `npm install --offline ../hello-src` (no registry access).
- Each case is one `node` command run from the work folder without a shell; `out/<label>/results.txt` shows the command, exit code, stdout and stderr. The work folder becomes `<WORK>`, the binary `<node>`, process IDs `<pid>`.

## Cases

| Case | Checks |
|---|---|
| c00–c02 | A read outside the grant gives `ERR_ACCESS_DENIED` with `permission` and `resource`; a granted read works |
| c03 | `process.permission.has()` per scope; the entry file is granted, a sibling file is not |
| c04–c06c | `--permission-audit` with and without a `diagnostics_channel` subscriber; `--permission` together with `--permission-audit` in both orders; `has()` in audit mode publishes a message |
| c07 | Absolute, relative and directory links inside a granted folder that point outside it |
| c08–c11 | A `Worker` with default `execArgv`, `execArgv: []`, explicit `--permission` flags, and without `--allow-worker` |
| c12–c13 | `process.permission.drop()` on the exact grant and on a file inside it; an fd opened before the drop |
| c14 | `fsync`, `fdatasync`, `fchmod`, `futimes` on an fd |
| c15 | `--env-file` pointing outside the grant |
| c16 | `spawnSync` and `fork` of a child Node.js process under `--allow-child-process` |
| c17 | A loopback TCP server and client (Node.js 24 has no network scope) |
| c18 | `node:sqlite` opening a database outside the grant |
| c19 | `inspector.open()` inside the process, and `process._debugProcess(pid)` on another, unrestricted process of the same user |
| c20–c22 | `npx --node-options=--permission` on a local bin, without and with `--allow-fs-read` |

## Source code read for one result

Case c06 contradicts the docs, so the source was read: `src/env.cc` at [v24.22.1 lines 1060–1064](https://github.com/nodejs/node/blob/v24.22.1/src/env.cc#L1060-L1064) and [v26.14.0 lines 1110–1115](https://github.com/nodejs/node/blob/v26.14.0/src/env.cc#L1110-L1115) call `EnableWarningOnly()` whenever `--permission-audit` is set, whether or not `--permission` is.

## Times

The `run at` line in each output is UTC (`new Date().toISOString()`): 2026-12-03 18:01 UTC is 2026-12-04 01:01 on the lab machine (SE Asia Standard Time, UTC+7).

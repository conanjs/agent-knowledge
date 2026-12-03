# Lab folder `round-1203\w3-t170`: the Node.js 26.14.0 download checksums (T-192, 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w3-t170\`, the lab folder of tracker item T-192 (node:test on Node 26.14: forbid-only, `mock.module`, subtest wait), which ran as T-170 before renumbering, so the folder name keeps the old number. Copied byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full.

Backs: the `win-26.14.0` row of `../README.md` and the 26.14.0 column of `knowledge/js-runtime/node-test-runner.md`. The folder held only the download, fetched 2026-12-03 02:03 UTC (09:03 UTC+7); the runs themselves wrote into `../out/win-26.14.0/` and `../out/alpine-26.14.0/`, already in the repository.

| Path | What it is |
|---|---|
| `dl/SHASUMS256.txt` | The official checksum list of Node.js 26.14.0; its `node-v26.14.0-win-x64.zip` line (`3a86e25c…920c`) is the SHA-256 that `../README.md` quotes |

How to re-run: `../README.md`, section How to run (the `win-26.14.0` and `alpine-26.14.0` lines).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `dl/node-v26.14.0-win-x64.zip` (41.1 MB) | Downloaded runtime (a third-party binary) | `curl -fsSLO https://nodejs.org/dist/v26.14.0/node-v26.14.0-win-x64.zip`, then check it against `dl/SHASUMS256.txt` |

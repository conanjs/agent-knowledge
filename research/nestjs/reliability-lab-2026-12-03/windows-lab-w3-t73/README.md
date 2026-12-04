# Lab folder `round-1203\w3-t73`: the console logs and lock files not already in `..` (T-73)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w3-t73\`, the lab folder of tracker item T-73 (run `@nestjs/locks`, `@nestjs/idempotency` and `@nestjs/outbox` in the lab), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `[^reliability-lab]` in `knowledge/nestjs/concurrency/choosing-a-concurrency-guard.md` and `replicas-and-scheduled-jobs.md` (versions in `../README.md`). Runs: 2026-12-03, 02:27 and 02:32 UTC (file times), linux/amd64 containers on the Windows 11 x64 laptop.

| Path in `out.tar.gz` (5 files, 102 KB unpacked) | What it is |
|---|---|
| `lab/run-locks.log`, `lab/run-idem-outbox.log` | The console logs of `../run-lab.sh` for the locks scenario and for the idempotency and outbox scenarios; `../out/linux-amd64/` has the per-scenario outputs |
| `lab/package-lock.json` | The lock file of the lab (the exact package versions and `sha512` integrity values `../README.md` cites) |
| `inspect/package.json`, `inspect/package-lock.json` | A scratch project that installed the three packages to read their published files |

Already in the repository, byte for byte: the lab sources (`lab/src/`, `schema.sql`, `run-lab.sh`, `package.json`, `tsconfig.json`) and `lab/out/` in `..`.

How to re-run: `../README.md`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `lab/node_modules/` and `inspect/node_modules/` (12,732 files, 76 MB) | Package caches | `npm ci` in each folder |
| `lab/dist/` and the other build files (10 files, 58 KB) | Build output | `npx tsc -p tsconfig.json` |
| `docs/` (`idempotency.md`, `locks.md`, `outbox.md`, 263 KB) | Saved third-party pages: the docs.nestjs.com `reliability/` pages of the three packages, from the docs repository | `../README.md` names the docs commit; the doc's References give each URL |

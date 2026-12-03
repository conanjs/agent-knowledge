# Lab folder `nest-timing`: the lock files of the NestJS timing copy (2026-12-02)

Copied on 2026-12-03 from `D:\Company\labs-windows\nest-timing\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

`nest-timing` was a copy of `..` (this review lab), built with `npm install` and `npx tsc` on 2026-12-02 at 17:16 to 17:19 UTC, from which the quiet-machine timing run of 17:35 UTC ran natively (Windows 11 x64, Node.js 24.22.1). Its output is `../timing-windows-native-2026-12-03.txt`, recorded in `../README.md` (section Timing probes) in commit 58a3e2c.

| File | What it is |
|---|---|
| `concurrency/package-lock.json`, `fundamentals/package-lock.json` | The lock files `npm install` wrote for the two groups the timing run used; `..` has no lock files |

Every other source file of the copy is already in `..`, byte for byte, except its `README.md`, which is the version before the timing results were added (the repository history holds it).

How to re-run: `../README.md`, section Timing probes (`npm ci` with these lock files, `npx tsc -p tsconfig.json`, then `node dist/probe-blocking.js`, `node dist/probe-scope-cost.js` and `node dist/scopes/probe-cost.js`, alone on the machine).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `node_modules/` of `concurrency/` and `fundamentals/` (21,559 files, 151 MB) | Package caches | `npm ci` |
| `dist/` and the other build files (35 files, 137 KB) | Build output | `npx tsc -p tsconfig.json` |

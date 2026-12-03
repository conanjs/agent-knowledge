# Lab folder `round-1203\r1-t125`: the work files of the native runs (T-125, 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\r1-t125\`, the lab folder of tracker item T-125 (node:test runner, mocking, snapshots and coverage reference), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `[^lab]` in `knowledge/js-runtime/node-test-runner.md` (the Windows columns 22.23.4, 24.22.1 and 25.7.0). Runs: 2026-12-03, 01:26 to 01:59 UTC (08:26 to 08:59 UTC+7, file times), natively on Windows 11 x64; how they ran is in `../README.md`.

| Path | What it is |
|---|---|
| `out.tar.gz` (50 files, 17 KB unpacked) | `lab/work/win-<version>/<case>/`: the files the test runs themselves wrote into each case's work folder, which `../README.md` calls `work/` and git ignores. Per version: `hooks.log`, `iso.log`, `mock.log`, `module.log` (the order logs the fixtures append to), `coverage/lcov.info`, `reporters/junit.xml`, the snapshot files (`snap-file.json`, `*.snapshot`), the `concurrency` and `flags` marker and state files (`flags/` only for 24.22.1 and 25.7.0), the `watch` case's edited files, and `discovery/node_modules/pkg/k.test.mjs`, which `run-lab.mjs` creates at run time |
| `tools/doc-matrix.mjs` | The lab's version of `../tools/doc-matrix.mjs`: it reads the saved pages from `../docs/` where the repository's version reads `../cache/` |

Already in the repository, byte for byte: the driver `lab/run-lab.mjs`, the fixtures and reporters (`lab/fixtures/`, `lab/reporters/`), the outputs `lab/out/win-*` and `lab/out/alpine-24.22.1` (as `../out/`), and the copies of the fixtures in `lab/work/`. `lab-doc-matrix-cli.txt` and `lab-doc-matrix-test.txt` are the first versions of `../out/doc-matrix-cli.txt` and `../out/doc-matrix-test.txt` (commit af3fd0f); T-192 (ran as T-170 before renumbering) added the 26.14.0 column, so only the repository history holds these versions.

How to re-run: `../README.md`, section How to run. The work files are rewritten on every run.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `docs/` (18 files, 7.8 MB): the `test` and `cli` docs pages of each version as `.md` and `.html`, `test-latest.html`, the `CHANGELOG_V22/24/25.md` files, `npm-config.html`, `ecma262-lexical.html` | Saved third-party pages (the repository keeps these under the ignored `cache/`) | `../README.md`, section on `doc-matrix`, gives the `curl` lines for the docs pages; the doc's References give each URL |
| `src/` (13 files, 351 KB): `lib/internal/test_runner/` files (`runner.js`, `test.js`, `utils.js`, `snapshot.js`, and `glob.js` for 24.22.1) of each version, saved as `v<version>-<file>.js` | Saved third-party sources | `curl -fsSL https://raw.githubusercontent.com/nodejs/node/v<version>/lib/internal/test_runner/<file>.js` |

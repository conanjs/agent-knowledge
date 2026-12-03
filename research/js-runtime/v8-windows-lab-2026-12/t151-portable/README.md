# Lab folder `round-1203\w3-js-portable`: the printed scripts made portable to Windows (T-151; 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w3-js-portable\`, the lab folder of tracker item T-151 (make the deep dives' lab scripts portable to Windows), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Runs: 2026-12-03, 01:42 to 01:51 UTC (08:42 to 08:51 UTC+7, file times), Node.js 24.22.1 natively on Windows 11 x64 (the `.sh` scripts in Git Bash 2.56.0) and in `node:24.22.1-alpine` (Docker Desktop, linux/amd64). No timing: `run-t151.mjs` stops each timing script at its first timing line and masks its numbers.

Backs: `[^lab-t151]` in `knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md`, `v8-object-and-value-representation-deep-dive.md`, `v8-memory-and-startup-deep-dive.md`, `knowledge/performance/code-review/problem-classes-javascript-engine.md`, and the `knowledge/javascript/best-practices/` notes `functions-and-optimization.md` and `measuring-performance.md`.

| Path | What it is |
|---|---|
| `scripts/<doc>/` (29 files) | The scripts T-151 changed (19 compiler, 6 memory, `object/flags.mjs`, and `engine/big.sh`, `constlet.sh`, `mega.sh`): `fileURLToPath(import.meta.url)`, `os.tmpdir()`, `split(/\r?\n/)`, addresses with or without `0x` |
| `tools/apply-t151.mjs` | Makes those edits in the scripts as the docs print them |
| `tools/run-t151.mjs` | Runs each changed script once as `win24` (native Windows), `alp24` (alpine, the doc's own command form) and `alp24 before` (alpine, the script as printed before T-151, from `scripts-before/`) |
| `tools/ab.mjs` | Compares, per script, alpine after against alpine before, and Windows against the 2026-12-02 run in `../matrix-w/` |

| Path in `out.tar.gz` (93 files, 1.0 MB unpacked; unpack in this folder) | What it is |
|---|---|
| `out/<doc>/<id>__<build>[__before]__r1.txt` (87 files) | One output per script and build, in the format of `../tools/compare.mjs` |
| `run-all.log` | The console log of `run-t151.mjs` (29 jobs × 3 builds, exit code and CR-line count of each) |
| `ab.txt` | The output of `ab.mjs` |
| `tmp/ic.log` | A V8 log file (V8 13.6.233.17-node.58 on Windows, with inline-cache builtins) written at 01:41 UTC, a minute before the runs, into the lab's `tmp/` folder. `ic.mjs` itself writes `ic-lab.log` into `os.tmpdir()`; what wrote this file is not recorded (probably a manual check before the runs). Not cited by the docs |
| `scripts/manifest.json`, `scripts-before/manifest.json` | The script manifests after and before the change |
| `verify-before-commit.log` | The console log of the repository checks (install, then the test suites: 128 scenarios passed) run before the doc changes were committed |

Already in the repository, byte for byte, so not copied again: the 94 scripts of `scripts/` that T-151 did not change and the 123 scripts of `scripts-before/` (each identical to the file of the same path in `../scripts/`; only the manifests differ), `runs.json` (`../runs.json`), and `tools/compare.mjs`, `extract.mjs`, `gen-runs.mjs` (in `../tools/`). To rebuild the lab folder: copy `../scripts/` to `scripts-before/` and `scripts/`, then lay this folder's files over it.

How to re-run: `node tools/run-t151.mjs <lab root>`, then `node tools/ab.mjs` (usage in each script's header).

Left out: nothing beyond the duplicates above.

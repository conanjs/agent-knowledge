# T-203 re-run: the dual CommonJS/ESM package on Node.js 18 and 20.18 (2026-12-04)

## What and why

T-203 settles claims that T-202 marked "⚠️ unverified" (class R; `research/_audit/t202-markers-2026-12-04/README.md`, "R list: what a run would need"). One of them comes from this lab: `knowledge/js-runtime/require-esm-and-cjs-interop.md`, Trade-offs, row "Ship CJS and ESM through `"require"` / `"import"`": it "works on old Node.js versions" (analysis, ours). The row above it says why that matters: an ESM-only package cannot be `require()`d before Node.js 20.19 / 22.12, and on 20.17–20.18 and 22.0–22.11 only with `--experimental-require-module`.

So the run needs one line from each side of that boundary, older than 20.19:
- **18.20.8**, the last 18.x release: no require(esm) at all (the docs list it from v22.0.0 and v20.17.0);
- **20.18.3**, the last 20.18.x release: require(esm) exists only behind `--experimental-require-module`;
- **24.22.1**, the original lab's version, as the control.

Not run: 22.0–22.11 (the same flag-gated state as 20.17–20.18, per the docs; one flag-gated line was judged enough), and Node.js before 18.

The run loads the original lab's dual fixture (`../fixtures/dual/packages/`: `dual-two` with `"import": "./esm.mjs"` and `"require": "./cjs.cjs"`, and `esm-only` with `"type": "module"`) through `require()` and `import()` from a CommonJS file, and through static `import` from an ES module.

## Run-time estimate (written before the main run)

About 5 minutes: two image pulls of about 68 MB and 71 MB compressed, then three containers with three cases each, a few seconds per container. Durations are not findings here.

## Environment and downloads

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop, Docker Engine 29.9.2 (WSL 2) |
| Network | `--network none` for every case container; the pulls used Docker Hub |
| `linux-18.20.8` | `node:18.20.8-bookworm-slim`, downloaded on 2026-12-04 from Docker Hub (official image). Index digest `sha256:f9ab18e354e6855ae56ef2b290dd225c1e51a564f87584b9bd21dd651838830e`; linux/amd64 manifest `sha256:fc3faf127a182135fd956e68d570b1932a758f8008866d8dd6e131cf89de9605`, 5 layers, 68,188,735 bytes compressed (sum of the manifest's layer sizes, before the pull) |
| `linux-20.18.3` | `node:20.18.3-bookworm-slim`, downloaded on 2026-12-04 from Docker Hub (official image). Index digest `sha256:ffc11dbf16dd0abcbb7b837410601b4d5592db2d03741e13a4a5336ab74d7ccb`; linux/amd64 manifest `sha256:01693d1c09e64d6117b33b9c88ee1b48249d256eb857112f836fa124272fbbdb`, 5 layers, 70,783,616 bytes compressed |
| `linux-24.22.1` | `node:24.22.1-bookworm-slim`, `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (local, the original lab's digest; not downloaded) |

The size on disk after the pull is in `out/host-docker.txt`. The containers run the images by `tag@digest` of the linux/amd64 manifest.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh pull    # out/host-docker.txt
bash run.sh smoke   # out/smoke.txt
bash run.sh main    # out/<label>/results.txt and out/<label>/docker-run.txt for each image
```

`run.sh main` mounts the lab folder (the parent of this one) at `/lab` and runs `node run-t203.mjs <label> --work /tmp/work` in a container named `t203j-esm-<label>` (`--rm`, `--network none`, `MSYS_NO_PATHCONV=1`). `run-t203.mjs` copies `../fixtures/dual/packages/` to `<work>/node_modules/` and `consumers/` to `<work>/`, runs each case with the image's `node`, and writes the command, exit code, stdout and stderr. The work folder is shown as `<WORK>`.

## Cases

| Case | Command (cwd `<WORK>`) | Checks |
|---|---|---|
| t01 | `node both.cjs` | A CommonJS consumer: `require()` and `import()` of each package; when both load, whether they gave one module instance (the original r08 checks) |
| t02 | `node esm-static.mjs` | An ES module consumer: static `import` of both packages |
| t03 | `node --experimental-require-module both.cjs` | t01 with the flag that gates require(esm) on 20.17–20.18 |

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper: pull, smoke, main |
| `run-t203.mjs` | Driver inside each container |
| `consumers/both.cjs`, `consumers/esm-static.mjs` | The two consumers |
| `out/host-docker.txt` | Docker version, pull output, image tags, digests, IDs, sizes |
| `out/smoke.txt` | `node -p process.version` in each image |
| `out/<label>/results.txt` | Cases t01–t03 for `linux-18.20.8`, `linux-20.18.3`, `linux-24.22.1` |
| `out/<label>/docker-run.txt` | Container output and `docker run` exit code |

## Results (one run per case, 2026-12-04, every `docker run` exit 0)

Pulls (`out/host-docker.txt`): both `docker pull` exited 0 and reported the index digests above; size on disk 279,214,936 bytes (18.20.8) and 289,371,033 bytes (20.18.3), as `docker image inspect` reports it. The smoke stage named each older image by its linux/amd64 manifest digest; Docker did not find that name locally and resolved it from Docker Hub again ("Unable to find image … locally", then "Downloaded newer image" with no layer lines, `out/smoke.txt`), so it fetched the manifest only. Smoke: `v18.20.8`, `v20.18.3`, `v24.22.1`, all linux x64.

| Line, case | 18.20.8 | 20.18.3 | 24.22.1 (control) |
|---|---|---|---|
| `process.features.require_module` (t01, line 10) | `undefined` | `undefined` | `true` |
| t01 `dual-two` (line 11) | `require` → CJS file, `import` → ESM file; not the same `Thing`, `instanceof` `false`, mark not seen | same | same |
| t01 `esm-only` (line 12) | `require` threw `ERR_REQUIRE_ESM` (`require() of ES Module … not supported.`); `import` → ESM file | same | `require` and `import` → one module (`instanceof` `true`, mark seen) |
| t02 static `import` (line 20) | `dual-two` → ESM file, `esm-only` → ESM file | same | same |
| t03 `--experimental-require-module` | exit 9, `bad option: --experimental-require-module` (lines 26, 30) | exit 0; `esm-only` loaded through `require` as one module (line 30), `ExperimentalWarning: Support for loading ES Module in require() is an experimental feature …` (line 32) | exit 0, no warning, same as t01 (lines 26–30) |

**Reading.**
- The claim holds on both older lines: the dual package served `require()` callers its CJS file and `import` callers its ESM file, with no flag (t01, t02). It also kept the dual package hazard there (two copies, line 11), as on 24.22.1.
- The require(esm) behaviour the doc's Trade-offs row depends on: without a flag, an ESM-only package cannot be `require()`d on 18.20.8 or 20.18.3 (`ERR_REQUIRE_ESM`); 20.18.3 can with `--experimental-require-module`, with a warning; 18.20.8 does not know the flag. `process.features.require_module` does not exist on either (the docs list it from v20.19.0 and v22.10.0).
- Not shown: Node.js before 18, 22.0–22.11, Windows.

# T-200 re-run, lab L5 case D4: offline `deno ci` with a lockfile that lacks the `jsr:` entry (Deno 2.9.8, 2026-12-04)

## What and why

T-200 item 10 (plan `research/_audit/t200-plan-2026-12-04/README.md` §2 row 10, §3 row "L5 Deno 2.9.8, local", case D4). The original lab's case t4 (`../output-2026-12-04.txt:50–63`) showed that, with no network, `deno ci` and `deno install --frozen` both printed `Download https://jsr.io/@std/assert/meta.json` and exited 0, although `deno.lock` held no entry for the `jsr:@std/assert@1.0.13` import and `deno.json` sets `"lock": { "frozen": true }`. The docs explained it with our own guess, marked ⚠️:

- `knowledge/deno/modules/supply-chain-trust-policy-deep-dive.md` §6 table (line 172 at main 3db1bd7): "A frozen check needs a resolved entry, and resolution failed quietly offline ⚠️ unverified (analysis, ours)".

D4 re-runs the case with `-L debug` and diffs the lockfile, to see where resolution stops and whether the log says why the exit code is 0.

**Which project.** The plan names "a copy of `t3`"; `t3` is the `npm:chalk` project with no lockfile (it fails offline, exit 1, `../output-2026-12-04.txt:41–48`). The project the claim is about is `t4` (`jsr:` import, `deno.lock` = `{"version": "5"}`), so `d4/` is a copy of `../t4`.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 |
| Image | `denoland/deno:alpine-2.9.8`, `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01`, linux/amd64 (`out/smoke.txt:2`), the original lab's image |
| Deno | 2.9.8 (stable, release, x86_64-unknown-linux-gnu), V8 15.0.245.2-rusty, TypeScript 6.0.3 (`out/smoke.txt:6–8`, `out/d4.txt:1–3`) |
| Network | `--network none`, as root, `DENO_DIR=/deno-dir/` (empty at the start, `out/d4.txt:5–7`) |
| Downloads | None |

## Run-time estimate (written before the main run)

About 5 minutes for all of L5 (D1–D5); D4 itself is one container running six short Deno commands. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh smoke > out/smoke.txt 2>&1`, then `sh run.sh d4 > out/d4.txt 2>&1`. `run.sh` mounts this folder at `/w` in a `t200-l5-d4` container (`--rm`) and runs `d4-steps.sh`. Before each case, `d4-steps.sh` copies `d4/` to `/tmp/d4` and empties `DENO_DIR`; after it, it diffs `deno.lock` against `d4/deno.lock` and lists the project folder and the files in `DENO_DIR`. The debug logs go to `out/*-debug.txt`.

| Case | Command |
|---|---|
| D4a | `deno ci` (as the original t4) |
| D4b | `deno ci -L debug` |
| D4c | `deno install --frozen -L debug` |
| D4d | `deno ci`, then `deno run main.ts` |
| D4e | `deno install --frozen=false` (contrast: the lockfile may be written) |

## Results

| Case | Exit | Output | Lockfile diff | Raw output |
|---|---|---|---|---|
| D4a | 0 | `Download https://jsr.io/@std/assert/meta.json` | none | `out/d4.txt:22–27` |
| D4b | 0 | debug log, 23 lines | none | `out/d4.txt:43–48`; log `out/d4b-deno-ci-debug.txt` |
| D4c | 0 | debug log, 18 lines | none | `out/d4.txt:64–69`; log `out/d4c-install-frozen-debug.txt` |
| D4d | `deno ci` 0, then `deno run main.ts` 1: `error: JSR package manifest for '@std/assert' failed to load. Import 'https://jsr.io/@std/assert/meta.json' failed.` | | | `out/d4.txt:85–93` |
| D4e | 0 | `Download https://jsr.io/@std/assert/meta.json` | none | `out/d4.txt:96–101` |

In every case the project folder kept only `deno.json`, `deno.lock`, `main.ts`, and `DENO_DIR` held only the `dep_analysis_cache_v2` and `node_analysis_cache_v2` database files: no `jsr` module was cached (for example `out/d4.txt:29–40`).

**What the debug log shows** (`out/d4b-deno-ci-debug.txt`; `out/d4c-install-frozen-debug.txt` has the same lines without the first config pass):
1. Config found, no `.npmrc`, the import map `"@std/assert": "jsr:@std/assert@1.0.13"` (lines 1–16).
2. The file fetcher asks for `https://jsr.io/@std/assert/meta.json` (lines 18–21).
3. `DEBUG RS - deno::file_fetcher:146 - Import 'https://jsr.io/@std/assert/meta.json' failed: error sending request for url (...): client error (Connect): dns error: failed to lookup address information: Temporary failure in name resolution. Retrying...` (line 22).
4. `DEBUG RS - deno::jsr:74 - no package info found for jsr:@std/assert` (line 23), the last line. No error, no lockfile check and no retry result are logged after it.

**Reading.**
- Where it fails: resolution of `jsr:@std/assert` stops when `meta.json` cannot be fetched, and Deno records that only at debug level, as "no package info found". This part of the docs' guess ("resolution failed quietly offline") is now shown by the log.
- No lockfile entry was added (D4a–D4c, and D4e without `--frozen`), and nothing was installed: the program fails right after `deno ci` exit 0 (D4d).
- **Why** the exit code is 0 (why "no package info found" is not turned into an error, and why the frozen check does not report the missing entry) is **not** shown by the debug log. That "a frozen check needs a resolved entry" stays unverified; the Deno source was not read for this re-run.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, stages `smoke`, `d4` |
| `d4-steps.sh` | D4 commands, run inside the container |
| `d4/` | Copy of `../t4`: `deno.json`, `deno.lock` (`{"version": "5"}`), `main.ts` |
| `out/smoke.txt` | Image ID, digest, platform; `deno --version` |
| `out/d4.txt` | D4a–D4e commands, exit codes, lockfile diffs, folder and `DENO_DIR` listings |
| `out/d4b-deno-ci-debug.txt` | Full `deno ci -L debug` output |
| `out/d4c-install-frozen-debug.txt` | Full `deno install --frozen -L debug` output |

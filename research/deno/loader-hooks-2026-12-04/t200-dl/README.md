# T-200 re-run, lab L5-dl case D9: the `imports`-map fix for `npm:` in hook-generated source, after `deno install` (Deno 2.9.8, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3 row "L5-dl Deno downloads", case D9. In the original lab, case c4b (`../output-2026-12-04.txt:78–84`) mapped `"lodash-es": "npm:lodash-es@4"` in `deno.json` and let a load hook generate `import _ from "lodash-es"`; offline it still failed with `Could not find constraint 'lodash-es@4'`. The docs left the online fix unrun:

- `knowledge/deno/advanced/loader-hooks.md` Troubleshooting row "Same error naming the mapped version, offline" (line 69 at main 3db1bd7): "Fetch it with network access, then run ⚠️ unverified (not run)"; step 4 (line 50) says the same.

## Environment and download

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 |
| Image | `denoland/deno:alpine-2.9.8`, `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01`, linux/amd64, the original lab's (`out/smoke.txt:2`) |
| Deno | 2.9.8 (stable, release, x86_64-unknown-linux-gnu), V8 15.0.245.2-rusty, TypeScript 6.0.3 (`out/smoke.txt:6–8`) |
| `DENO_DIR` | Docker volume `t200-deno-d9-denodir` mounted at `/deno-dir`, empty at the start (`out/smoke.txt:16`); kept after the run |
| Network | Only stage `d9net` (`deno install`) had network, on Docker's default bridge; every other container ran with `--network none` |

**Download, approved by V for this run:** `lodash-es` from the npm registry, and what `deno install` fetched for it, which was exactly two requests: the packument `https://registry.npmjs.org/lodash-es` and the tarball `https://registry.npmjs.org/lodash-es/-/lodash-es-4.18.1.tgz` (`out/d9net.txt:11–12`). `npm:lodash-es@4` resolved to **4.18.1**, integrity `sha512-J8xewKD/Gk22OZbhpOVSwcs60zhd95ESDwezOFuA3/099925PdHJ7OFHNTGtajL3AlZkykD32HykiMo+BIBI8A==` (`out/d9net.txt:15`, `:23–27`). The unpacked package in `DENO_DIR` is 655,110 bytes by `du -sb` (`out/d9net.txt:45`); the plan README recorded 634,630 bytes unpacked from the registry metadata. The tarball size was not recorded (Deno keeps only the unpacked package).

## Run-time estimate (written before the main run)

About 3 minutes: one `deno install` with network, two offline `deno run` calls and one control. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh smoke > out/smoke.txt 2>&1`, `sh run.sh d9net > out/d9net.txt 2>&1`, `sh run.sh d9 > out/d9.txt 2>&1`. `d9run/` is a copy of `../c4b` (`deno.json`, `loader.mjs`, `main.mjs`), mounted at `/w/d9run`; `deno install` added `d9run/deno.lock`.

| Step | Command (in `d9run/`) | Network |
|---|---|---|
| `d9net` | `deno install -L info` (no arguments: installs the `imports` of `deno.json`), then `cat deno.lock` and a listing of `DENO_DIR` | yes |
| `d9` 1 | The c4b command of `../run.sh`: `GEN_SRC='import _ from "lodash-es"; export default _;' deno run --allow-env --import ./loader.mjs main.mjs` | none |
| `d9` 2 | The same with generated source that calls `chunk([1, 2, 3, 4], 2)` and prints the result | none |
| `d9` control | Step 1 again with an empty `DENO_DIR` (no volume), `deno.lock` kept | none |

## Results

| Step | Result | Raw output |
|---|---|---|
| `d9net` | `+ npm:lodash-es 4.18.1`, exit 0; `deno.lock` gained `"npm:lodash-es@4": "4.18.1"`, the package's integrity, and `workspace.dependencies` `["npm:lodash-es@4"]`; `DENO_DIR` holds `npm/registry.npmjs.org/lodash-es/4.18.1/` and `registry.json` | `out/d9net.txt:14–17`, `:20–35`, `:39–48` |
| `d9` 1 | `loaded: [ "default" ]`, exit 0: the c4b case that failed offline in the original lab now passes offline | `out/d9.txt:3–5` |
| `d9` 2 | `[[1,2],[3,4]]` then `loaded: [ "ok" ]`, exit 0: the package's code ran | `out/d9.txt:8–11` |
| control | Empty `DENO_DIR`: `error: Uncaught (in promise) TypeError: [ERR_MODULE_NOT_FOUND] Cannot find module 'file:///deno-dir/npm/registry.npmjs.org/lodash-es/4.18.1/index.js' imported from 'virtual:uses-npm'`, exit 1 | `out/d9.txt:16–22` |

**Reading.**
- The documented fix works once the package is in the cache: map the name in `deno.json` `imports`, fetch it once with network access (`deno install`), and the hook-generated `import _ from "lodash-es"` then loads offline.
- The control shows what the fetch supplied. With the lockfile but no cache, the error is no longer `Could not find constraint 'lodash-es@4'` (the original c4b, which had no lockfile) but `ERR_MODULE_NOT_FOUND` for the locked version's file in `DENO_DIR`.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, stages `smoke`, `d9net`, `d9` |
| `d9run/` | Copy of `../c4b`, plus the `deno.lock` that `deno install` wrote in `d9net` |
| `out/smoke.txt` | Image ID and digest, `deno --version`, the volume created empty |
| `out/d9net.txt` | `deno install` with network, the lockfile, the `DENO_DIR` listing |
| `out/d9.txt` | The two offline runs and the control |

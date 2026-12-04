# T-200 re-run, lab L5-dl case D9: the `imports`-map fix for `npm:` in hook-generated source, after `deno install` (Deno 2.9.8, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3 row "L5-dl Deno downloads", case D9. In the original lab, case c4b (`../output-2026-12-04.txt:78–84`) mapped `"lodash-es": "npm:lodash-es@4"` in `deno.json` and let a load hook generate `import _ from "lodash-es"`; offline it still failed with `Could not find constraint 'lodash-es@4'`. The docs left the online fix unrun:

- `knowledge/deno/advanced/loader-hooks.md` Troubleshooting row "Same error naming the mapped version, offline" (line 69 at main 3db1bd7): "Fetch it with network access, then run ⚠️ unverified (not run)"; step 4 (line 50) says the same.

## Download (approved by V for this run)

`lodash-es` (the version `npm:lodash-es@4` resolves to) and whatever `deno install` needs for it, from the npm registry, into the Docker volume `t200-deno-d9-denodir`. Version, integrity and size are filled in from `out/d9net.txt`.

## Run-time estimate (written before the main run)

About 3 minutes: one `deno install` with network, two offline `deno run` calls and one control. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh smoke > out/smoke.txt 2>&1`, `sh run.sh d9net > out/d9net.txt 2>&1`, `sh run.sh d9 > out/d9.txt 2>&1`.

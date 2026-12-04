# T-200 re-run, lab L5-dl cases D6 and D8: the Debian and distroless images, and the compiled-binary image (Deno 2.9.8, 2026-12-04)

## What and why

T-200 item 8 (plan `research/_audit/t200-plan-2026-12-04/README.md` §2 row 8, §3 row "L5-dl Deno downloads", cases D6 and D8). D7, the 2.8.x images, is not part of this run.

The original lab (`../output-host-2026-12-04.txt`) ran only `denoland/deno:alpine-2.9.8`. These claims rested on the image Dockerfiles or were "not run":

| Case | Claim (main at 3db1bd7, re-found by text) |
|---|---|
| D6 | `knowledge/deno/advanced/docker-and-ci-deep-dive.md` §3.1 item 2 (line 62): the Debian image adds `deno` as uid 1993, the distroless image creates no `deno` user ("from the Dockerfiles, not run"); §5 row "Default user" (line 133); §6 row "`USER deno` on `denoland/deno:distroless`" (line 158): "Expected to fail … Not run; use a numeric `USER`"; `knowledge/deno/advanced/docker-and-ci.md` step 2 (line 41): "(neither run)" |
| D8 | `docker-and-ci-deep-dive.md` §3.2 item 4 (line 70): the compiled-binary style was written as `Dockerfile.compile` but not built ⚠️; §6 option row "Compiled binary (style c)" (line 164) and the "Not run" list |

## Downloads (approved by V for this run)

| Download | Pinned as | Size |
|---|---|---|
| `denoland/deno:debian-2.9.8` | filled in after the pull, from `out/smoke.txt` | |
| `denoland/deno:distroless-2.9.8` | filled in after the pull | |
| `denort-x86_64-unknown-linux-gnu.zip` v2.9.8 | GitHub release asset, sha256 checked against the release's `.sha256sum` file | 34,819,668 bytes per the release API |

The zip is kept outside the repository (a downloaded binary); `out/d8dl.txt` records its size, its sha256 and the check.

## Run-time estimate (written before the main run)

About 10 minutes in total: the pulls (done first, `out/pull-images.txt`), a few `docker run` calls and two small builds for D6, one download of about 35 MB and one build for D8. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh smoke > out/smoke.txt 2>&1`, then `sh run.sh d6 > out/d6.txt 2>&1`, then `DENORT_DIR=<empty folder outside the repo> sh run.sh d8dl > out/d8dl.txt 2>&1` and `DENORT_DIR=<same> sh run.sh d8 > out/d8.txt 2>&1`. Containers are named `t200-deno-*` and removed by the script.

# T-200 re-run, lab L5 cases D1–D3: the Alpine image, the docs' HEALTHCHECK and `deno fmt` with `cov/` excluded (Deno 2.9.8, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L5 Deno 2.9.8, local", and §7 flag 7. Three ⚠️ claims in `knowledge/deno/advanced/docker-and-ci-deep-dive.md` were not backed by this lab's raw output (`../output-host-2026-12-04.txt`):

| Case | Claim (deep dive, main at 3db1bd7) |
|---|---|
| D1 | §4 intro (line 90): the image is Alpine 3.24.2; §4.2 (line 123): the `deno` binary alone is 96,086,065 bytes |
| D2 | §3.4 (line 78): the docs' `HEALTHCHECK` only fails when the connection fails, so a `500` response still counts as healthy |
| D3 | §4.3 (line 126): excluding `cov/` keeps `deno fmt --check` passing after the coverage step |

The original lab's other ⚠️ and "not run" items (Debian and distroless images, `denort`, the compiled-binary image, the GitHub Actions workflow) need downloads or a push and are out of scope here (plan row "L5-dl").

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 (`out/smoke.txt:2`) |
| Image | `denoland/deno:alpine-2.9.8`, `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01`, linux/amd64, 160,750,655 bytes (`out/smoke.txt:5`), the original lab's digest (`../output-host-2026-12-04.txt:59`) |
| Deno | 2.9.8 (stable, release, x86_64-unknown-linux-gnu), V8 15.0.245.2-rusty, TypeScript 6.0.3 (`out/smoke.txt:9–11`) |
| Network | `--network none` for every container; the D2 build used `--pull=false --network none` |
| Downloads | None |
| Built image | `t200-l5-health:local` (D2), from `app500/` |

## Run-time estimate (written before the main run)

About 5 minutes for all of L5 (D1–D5): each case is a few `docker run` calls on the local image; D2 adds one small `docker build` and up to a minute of health-check polling. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh <stage> > out/<stage>.txt 2>&1` for `smoke`, `d1`, `d2`, `d3`. Containers are named `t200-l5-<stage>` and removed by the script (`--rm` or `docker rm -f`).

- **D1:** `docker run --entrypoint sh` on the image: `cat /etc/alpine-release`, `uname -m`, `stat` of `/bin/deno` (and with `-L`, in case it were a link), `ls -l`, `deno --version`.
- **D2:** `app500/` is the original `app/` with `handler.ts` changed so `/health` answers `500 broken`; `app500/Dockerfile.alpine` is the original, unchanged, so its `HEALTHCHECK` is the docs' snippet. D2a runs it with the image's own health check (interval 5 s, timeout 3 s, Docker's default 3 retries) and polls until the health log holds 5 entries (Docker keeps the last 5). D2b, a contrast, runs the same image with `--health-cmd` that also exits 1 when `!r.ok`.
- **D3:** `d3-steps.sh` runs in the container on a copy of `../app`: `deno test --allow-net --coverage=cov/`, `deno coverage --lcov cov/ > cov.lcov`, then `deno fmt --check` with (D3a) the original `deno.json`, (D3b) `"fmt": { "lineWidth": 100, "exclude": ["cov/"] }`, (D3c) the original `deno.json` and `--ignore=cov/` on the command line.

## Results

| Case | Result | Raw output |
|---|---|---|
| D1 | `/etc/alpine-release` is `3.24.2`; `uname -m` `x86_64`; `/bin/deno` is a regular file of `96086065` bytes (not a link: `readlink -f` prints `/bin/deno`) | `out/d1.txt:3–8` |
| D2a | The `/health` endpoint answered `500 broken`, yet the container was `healthy failingStreak=0`, and all 5 health log entries had `exit=0` | `out/d2.txt:64`, `:68`, `:72–76` |
| D2b | With an `r.ok` check, the same image became `unhealthy failingStreak=3`, 3 log entries with `exit=1` | `out/d2.txt:90`, `:94–96` |
| D3a | Control: `error: Found 4 not formatted files in 8 files`, exit 1 (as in the original lab) | `out/d3.txt:46–47` |
| D3b | `"exclude": ["cov/"]` in `fmt`: `Checked 4 files`, exit 0 | `out/d3.txt:55`, `:85–87` |
| D3c | `--ignore=cov/`: `Checked 4 files`, exit 0 | `out/d3.txt:115–117` |

**Reading.**
- D1 settles both §7-flag-7 values for the x86_64 image: the Alpine 3.24.2 that the 2026-11-24 aarch64 labs recorded also holds here, and the deep dive's binary size is the binary's size.
- D2: the docs' `try { await fetch(...) } catch { Deno.exit(1) }` exited 0 for a `500` response. Only a thrown `fetch` (for example a refused connection) or Docker's timeout would make it fail; neither was run here.
- D3: both the config `exclude` and the CLI `--ignore` kept the generated coverage files out of `deno fmt --check`. `cov.lcov`, written at the project root, was not reported in any of the three runs; D3a's 4 files are the two JSON profiles and two HTML pages under `cov/`, as in the original lab.
- In D2's build, the `WORKDIR`, `COPY deno.json deno.lock* ./` and `RUN deno ci` steps were `CACHED` (`out/d2.txt:24–31`): the manifests equal the original lab's, whose layers were still in the local build cache.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, stages `smoke`, `d1`, `d2`, `d3` |
| `d3-steps.sh` | D3 commands, run inside the container |
| `app500/` | The original `app/` with `/health` answering 500 (`handler.ts`); `Dockerfile.alpine`, `deno.json`, `main.ts`, `handler_test.ts`, `.dockerignore` copied unchanged |
| `out/smoke.txt` | Docker server version, image ID, digest, platform, size; `deno --version` |
| `out/d1.txt` | D1 output |
| `out/d2.txt` | D2 build log, health-check config, D2a and D2b states and health logs, container log |
| `out/d3.txt` | D3a–D3c output |

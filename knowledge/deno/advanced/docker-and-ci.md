---
schema: knowledge-doc/v1
type: how-to
topic: deno/advanced
status: draft
applies-to: ["Deno 2.9.8", "denoland/deno:alpine-2.9.8 image", "denoland/deno:debian-2.9.8 and distroless-2.9.8 images (T-200 re-run)", "Docker Engine 29.9.2"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [deno/advanced/docker-and-ci-deep-dive.md]
tags: [deno, docker, dockerfile, alpine, distroless, non-root, layer-cache, healthcheck, continuous-integration, github-actions, setup-deno, deno-ci]
ranked-sources: true
---

# Building a Deno service image and a CI pipeline for it

## Summary
**TL;DR:** Start from a pinned `denoland/deno` tag, copy `deno.json` and `deno.lock` first and run `deno ci`, then copy the source, `deno cache` the entry point, switch to the image's existing `deno` user and start with an explicit `--allow-*` list. In CI (continuous integration), install Deno with `denoland/setup-deno@v2` (`cache: true`) and run `deno ci`, `deno fmt --check`, `deno lint`, `deno test --coverage=cov/` and `deno coverage --lcov`, in that order. Write `deno ci`, not `ci`, after the image name: the 2.9.8 entrypoint script of the Alpine and Debian images does not forward `ci` (the distroless image has no such script and passes arguments straight to `deno`).
**Use this when:** you containerize a Deno HTTP (Hypertext Transfer Protocol) service or add a CI workflow to a Deno repository.
**Not this doc:** why each step matters, the scratch and compiled-binary styles, sizes and all lab output → `deno/advanced/docker-and-ci-deep-dive.md`; `deno compile` itself → `deno/advanced/compile-and-distribution.md`.

## Goal & prerequisites
- **End state:** an image that serves the app as user `deno` with a passing health check, rebuilt quickly after source edits, and a CI workflow that blocks unformatted, unlinted or failing code.
- **Tools:** Docker with BuildKit; a committed `deno.lock` when the project has dependencies ✅[^ci]; for CI, GitHub Actions or another provider ✅[^ci-guide]. Measured with Deno 2.9.8 in `denoland/deno:alpine-2.9.8` and Docker Engine 29.9.2 ✅[^run].

## Steps
1. Write the Dockerfile, manifests before source ✅[^docker] ✅[^deno-docker]:
   ```dockerfile
   FROM denoland/deno:alpine-2.9.8
   WORKDIR /app
   COPY deno.json deno.lock* ./
   RUN deno ci
   COPY . .
   RUN deno cache main.ts
   USER deno
   EXPOSE 8000
   HEALTHCHECK --interval=5s --timeout=3s \
     CMD deno eval "try { await fetch('http://localhost:8000/health'); } catch { Deno.exit(1); }"
   CMD ["run", "--allow-net=0.0.0.0:8000", "main.ts"]
   ```
   Use `RUN deno ci --prod --skip-types` when `package.json` has `devDependencies` or `@types/*` packages ✅[^docker] ✅[^ci].
2. Do not add the docs' `addgroup`/`adduser` lines on the official image: on `denoland/deno:alpine-2.9.8` the `deno` user exists and the build fails ✅[^run]. `USER deno` is enough there ✅[^deno-docker] ✅[^run]. The Debian image also creates `deno` (uid 1993) ✅[^debian-df] ✅[^dl]; the distroless image creates none, so use a numeric `USER` there ✅[^distroless-df] ✅[^dl]: with `USER deno` the image builds, but `docker run` fails with `unable to find user deno: no matching entries in passwd file`, exit 125, while `USER 1000:1000` served the app ✅[^dl]. (Updated on 2026-12-04 from the T-200 re-run of both 2.9.8 images: this ended "(neither run)".)
3. Add a `.dockerignore` (at least `.git`, `node_modules/`, logs and coverage output). The docs' example lists `.git`, `.gitignore`, `Dockerfile`, `README.md`, `*.log`, `_build/` and `node_modules/` ✅[^docker]; the coverage entries (`cov/`, `cov.lcov`) come from the lab's `.dockerignore` ✅[^run]. (Corrected on 2026-12-04: the whole list was cited to the docs, which do not mention coverage output.)
4. For a multi-stage build, set `ENV DENO_DIR=/deno-dir` in both stages and copy `/deno-dir` into the runtime stage ✅[^docker].
5. Build and run: `docker build -t app .` then `docker run -d --name app -p 8000:8000 app` (the docs' commands are `docker build -t my-deno-app .` and `docker run -it --rm -v ${PWD}:/app -p 8000:8000 my-deno-app` ✅[^docker]; `-d --name app` is ours, so the Verify checks can name the container). The lab built with `--pull=false --network none` against the local base image ✅[^run].
6. Add the workflow `.github/workflows/ci.yml` ✅[^ci-guide] ✅[^ci]:
   ```yaml
   name: ci
   on: [push, pull_request]
   jobs:
     test:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v4
         - uses: denoland/setup-deno@v2
           with:
             deno-version: v2.9.8
             cache: true
         - run: deno ci
         - run: deno fmt --check
         - run: deno lint
         - run: deno test --allow-net --coverage=cov/
         - run: deno coverage --lcov cov/ > cov.lcov
   ```
   For Windows runners, set `git config --system core.autocrlf false` and `core.eol lf` before checkout ✅[^ci-guide].

## Verify
- `docker inspect --format '{{.State.Health.Status}}' app` prints `healthy` ✅[^run].
- `docker exec app id` prints `uid=1000(deno) gid=1000(deno) groups=1000(deno)` ✅[^run].
- After a source-only edit, the build log shows `RUN deno ci` as `CACHED` and only `COPY . .` and later steps rebuilt ✅[^run].
- Locally, `deno fmt --check` prints `Checked <n> files`, `deno lint` prints `Checked <n> files`, and `deno test --coverage=cov/` ends with `ok | 2 passed | 0 failed` for the lab app, all exit 0 ✅[^run].
- The workflow itself was not run in this lab ⚠️ unverified (needs a push to a GitHub repository).

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `docker-entrypoint.sh: exec: line 15: ci: not found`, exit 127 ✅[^run] | The entrypoint forwards only subcommands on its list, and `ci` is missing in 2.9.8 ✅[^entry] ✅[^run] | `docker run <image> deno ci` ✅[^run] |
| `addgroup: group 'deno' in use` during build ✅[^run] | The official image already has the `deno` user ✅[^deno-docker] | Delete the `addgroup`/`adduser` line; keep `USER deno` |
| `unable to find user deno: no matching entries in passwd file` at `docker run`, exit 125, after a build that passed ✅[^dl] | `USER deno` on `denoland/deno:distroless`, which has no `deno` user ✅[^dl] | A numeric `USER`, for example `USER 1000:1000` (step 2) ✅[^dl] |
| Every source edit re-runs the install step | Source copied before `RUN deno ci` ✅[^docker] | Copy only manifests before it |
| Runtime stage downloads dependencies on start | `DENO_DIR` not copied ✅[^docker] | Step 4 |
| `deno fmt --check` fails on `cov/*.json` and `cov/html/*.html` ✅[^run] | Run after `deno test --coverage=cov/`, which writes those files ✅[^run] | Run `fmt --check` before the tests ✅[^ci-guide], or exclude `cov/` with `"fmt": { "exclude": ["cov/"] }` in `deno.json` or `deno fmt --check --ignore=cov/`; both printed `Checked 4 files`, exit 0 ✅[^rerun] |
| Container reports `healthy` although `/health` answers `500` | Step 1's check exits 1 only when `fetch` throws (from its code); a `500` response kept the lab container `healthy` ✅[^rerun] | Test the status too: `const r = await fetch('http://localhost:8000/health'); if (!r.ok) Deno.exit(1);` turned the same container `unhealthy` ✅[^rerun] |
| Permission errors in the container logs ✅[^docker] | `CMD` lacks a permission the code uses ✅[^docker] | Add the narrowest `--allow-*` flag ✅[^docker] |
| `deno fmt` fails only on Windows runners | CRLF line endings after checkout ✅[^ci-guide] | Step 6's `git config` lines |

## Rollback
- Images: `docker image rm app` and rebuild from the previous commit's Dockerfile.
- CI: revert the workflow file commit; nothing outside the repository changes.

## Takeaways
- Copy `deno.json` and `deno.lock` before `RUN deno ci`, and the source after. [rule-candidate]
- End every Deno Dockerfile based on the Alpine or Debian image with `USER deno` (distroless: a numeric `USER`, as it has no `deno` user) and an explicit `--allow-*` list. [rule-candidate]
- Pin the image tag and the `setup-deno` version to the same Deno release.
- Run `deno fmt --check` before tests that write coverage files.

## Verification status
- Verified: 48 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-04

## References
- `research/deno/docker-ci-2026-12-04/` — lab run on 2026-12-04, Windows 11 host, Docker Engine 29.9.2, buildx v0.38.1, `denoland/deno:alpine-2.9.8` (Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3), builds with `--pull=false --network none`: Dockerfiles, `run-host.sh`, `ci-steps.sh`, `output-host-2026-12-04.txt`; the workflow in `ci/` was not run. [^run]
- [Deno and Docker](https://docs.deno.com/runtime/reference/docker/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: Dockerfile layout, `--prod --skip-types`, `.dockerignore`, multi-stage `DENO_DIR`, health check, permissions. [^docker]
- [Continuous integration](https://docs.deno.com/runtime/reference/continuous_integration/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: workflow steps and order, `setup-deno` caching, CRLF note. [^ci-guide]
- [deno ci](https://docs.deno.com/runtime/reference/cli/ci/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: lockfile, `--prod`, `--skip-types`, Actions example. [^ci]
- [denoland/deno_docker README](https://github.com/denoland/deno_docker) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: the `deno` user, `DENO_DIR`, README Dockerfile. [^deno-docker]
- [deno_docker `_entry.sh`](https://github.com/denoland/deno_docker/blob/main/_entry.sh) — Deno project, living, read 2026-12-04 at commit 2c71019 (images at 2.9.8). Rank 1. Backs: the subcommand list without `ci`. [^entry]
- [deno_docker `debian.dockerfile`](https://github.com/denoland/deno_docker/blob/main/debian.dockerfile) — Deno project, living, read 2026-12-04 at commit 2c71019. Rank 1. Backs: Debian `deno` user uid 1993. [^debian-df]
- [deno_docker `distroless.dockerfile`](https://github.com/denoland/deno_docker/blob/main/distroless.dockerfile) — Deno project, living, read 2026-12-04 at commit 2c71019. Rank 1. Backs: no `deno` user, no entrypoint script. [^distroless-df]
- `research/deno/docker-ci-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200 on the same `denoland/deno:alpine-2.9.8` image (`sha256:75749604…`, `--network none`): `out/d2.txt` (the docs' `HEALTHCHECK` against a `/health` answering `500 broken`, line 64: `healthy failingStreak=0` line 68, health log exit 0 lines 72–76; with an `r.ok` check, `unhealthy failingStreak=3` line 90), `out/d3.txt` (`fmt.exclude` `Checked 4 files`, exit 0 lines 85–87; `--ignore=cov/` lines 115–117). [^rerun]
- `research/deno/docker-ci-2026-12-04/t200-dl/` — lab re-run of 2026-12-04 for T-200, case D6, on `denoland/deno:debian-2.9.8` (`sha256:a0d88a7f…`) and `denoland/deno:distroless-2.9.8` (`sha256:88882a0c…`), pulled with V's approval, `--network none`: `out/d6.txt` (Debian `uid=1993(deno)` line 3; distroless `/etc/passwd` without `deno` lines 32–34; `USER deno` build exit 0 line 162, `docker run` `unable to find user deno` exit 125 lines 170–173; `USER 1000:1000` `200 {"hello":"docker"}` line 239). [^dl]
- `deno/advanced/docker-and-ci-deep-dive.md` — the deep dive this how-to was synthesized from.

## Related
- `deno/advanced/docker-and-ci-deep-dive.md` — image internals, styles, sizes, all lab output.
- `deno/advanced/compile-and-distribution.md` — single-binary distribution.
- `deno/modules/supply-chain-trust-policy.md` — `.npmrc` trust policy for the `deno ci` step.

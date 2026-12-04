---
schema: deep-dive/v1
topic: deno/advanced
status: draft
applies-to: ["Deno 2.9.8", "denoland/deno:alpine-2.9.8 image (debian-2.9.8 and distroless-2.9.8 in the T-200 re-run)", "Docker Engine 29.9.2 with buildx v0.38.1"]
last-updated: 2026-12-04
synthesized-into:
  - { path: deno/advanced/docker-and-ci.md, on: 2026-12-04 }
tags: [deno, docker, dockerfile, alpine, distroless, scratch, non-root, deno-dir, layer-cache, healthcheck, continuous-integration, github-actions, setup-deno, deno-ci, deno-fmt, deno-lint, deno-test, deno-coverage]
ranked-sources: true
---

# Deno in Docker images and CI pipelines, end to end

## Summary
**TL;DR:** The official `denoland/deno:alpine-2.9.8` image, the one the lab ran, ships Deno with a `deno` user (uid 1000), `DENO_DIR=/deno-dir/` owned by that user, and an entrypoint script that forwards known subcommands to `deno`; it runs as root unless the Dockerfile says `USER deno`. The other variants differ, as their Dockerfiles say and a T-200 re-run of both 2.9.8 images showed: the Debian image's `deno` user is uid 1993, and the distroless image has no `deno` user and starts `/bin/deno` directly, so a `USER deno` image builds there but its container does not start (§3.1, §3.3). A production Dockerfile copies `deno.json` and `deno.lock` first, runs `deno ci`, then copies the source, so a source-only edit reuses the install layer. In the 2.9.8 lab that layer was `CACHED` after an edit, `USER deno` served HTTP (Hypertext Transfer Protocol) and passed a `deno eval` health check (a T-200 re-run showed that the docs' check also passes when `/health` answers `500`), a scratch image holding the `deno` binary, its glibc files, the app and its `DENO_DIR` (no shell) served the same app at 146,392,776 bytes against 161,028,648, the docs' `addgroup`/`adduser` snippet failed on the official image, and `docker run <image> ci` failed with exit 127 because the entrypoint does not know `ci`. The compiled-binary style, built offline in the re-run with a downloaded `denort`, did not start as written (`libdl.so.2` not found) until `LD_LIBRARY_PATH=/usr/local/lib/glibc` was set (§3.2). The documented CI (continuous integration) sequence `deno ci`, `deno fmt --check`, `deno lint`, `deno test --coverage`, `deno coverage --lcov` ran in the container; `deno fmt --check` run after the coverage step flags the generated `cov/` files.
**Use this when:** you write a Dockerfile for a Deno service, choose between the Alpine, distroless and compiled-binary styles, or set up a CI pipeline for a Deno project.
**Depth:** the image's user, environment and entrypoint; three Dockerfile styles (Alpine with a dependency layer, a scratch runtime stage, a compiled binary); layer caching; non-root; health checks; the documented CI steps and their exit codes in 2.9.8; the GitHub Actions workflow and `setup-deno` caching (checked against the docs, not run); a failure matrix.

## 1. Mental model

**Analogy:** a Docker image is a stack of transparent sheets. Each Dockerfile line paints one sheet; when you rebuild, Docker reuses every sheet up to the first one whose inputs changed. Putting the dependency list on a low sheet and the source on a higher one means editing the source repaints only the top sheets. CI is a checklist the robot walks through on every push; each item either passes (exit 0) or stops the line (non-zero exit).

| Term | Plain-English analogy | Concrete artifact (lab) |
|---|---|---|
| Layer cache | Reusing unchanged sheets | `#8 [4/6] RUN deno ci` → `#8 CACHED` after a source-only edit |
| `DENO_DIR` | Deno's shared pantry of downloaded and compiled modules | `DENO_DIR=/deno-dir/`, owned by `deno` |
| Non-root user | Working with a visitor badge instead of the master key | `uid=1000(deno) gid=1000(deno)` |
| Scratch runtime | An empty room with only the tools you carried in | `docker exec … sh` → `executable file not found in $PATH` |
| Entrypoint script | A receptionist who forwards only names on her list | `exec: line 15: ci: not found`, exit 127 |

## 2. Concept architecture

Five actors take part from a push to a running container:

- **The CI runner** — its job: check out the code, install Deno, run the checks, via `denoland/setup-deno` and `deno` commands.
- **`deno ci`** — its job: install exactly what `deno.lock` pins, via a frozen install.
- **Docker BuildKit** — its job: build the image layer by layer and reuse unchanged layers, via the build cache.
- **The image's entrypoint** — its job: start `deno` with the container's arguments, via `/tini -- docker-entrypoint.sh`.
- **The Deno process** — its job: serve the app under the permissions in `CMD`, as user `deno`.

```
[CI runner]                      [BuildKit]                         [container]
checkout, setup-deno
deno ci → fmt --check → lint
→ test --coverage → coverage
   │ all exit 0
   └─ docker build ────────────▶ FROM denoland/deno:alpine-2.9.8
                                 COPY deno.json deno.lock   (cached unless manifests change)
                                 RUN deno ci                (cached unless manifests change)
                                 COPY . .                   (rebuilt on every source edit)
                                 RUN deno cache main.ts
                                 USER deno ───────────────▶ tini → docker-entrypoint.sh
                                                             "run" is known → exec deno run …
                                                             HEALTHCHECK deno eval fetch /health
```

## 3. How it works

### 3.1 What the official image gives you
1. Images exist for Alpine, Debian (the default), distroless and Ubuntu, plus a `bin` image holding only the binary, on Docker Hub and GHCR (GitHub Container Registry) ✅[^deno-docker]. The Docker page lists `latest`, `alpine`, `distroless`, `ubuntu` and release-line tags ✅[^docker].
2. The images provide a `deno` user, and `DENO_DIR` is `/deno-dir/` ✅[^deno-docker]. The Dockerfiles narrow that (repository at 2.9.8, read 2026-12-04): the Alpine image adds `deno` as uid and gid 1000 ✅[^alpine-df], the Debian image as uid 1993 ✅[^debian-df], and the distroless image sets `DENO_DIR` but creates no `deno` user ✅[^distroless-df]. A T-200 re-run on both images confirmed it: in `denoland/deno:debian-2.9.8`, `id deno` printed `uid=1993(deno) gid=1993(deno) groups=1993(deno)`, containers also run as root (`uid=0(root)`), and `/deno-dir` belongs to `deno:deno`; in `denoland/deno:distroless-2.9.8`, `/etc/passwd` lists only `root`, `nobody` (65534) and `nonroot` (65532), the configured user is `"0"`, and `/deno-dir` belongs to uid 0 ✅[^dl]. (Updated on 2026-12-04: the Debian and distroless values were "from the Dockerfiles, not run".) In `alpine-2.9.8` the configured user is empty, so containers run as root (`Deno.uid()` printed `0`), the `deno` user is uid 1000, `/deno-dir` belongs to `deno`, and the environment also sets `DENO_INSTALL_ROOT=/usr/local` and `DENO_USE_CGROUPS=1` ✅[^run].
3. The entrypoint is `["/tini","--","docker-entrypoint.sh"]` and the default command is `eval console.log('Welcome to Deno!')` ✅[^run]. The script runs `deno` for a first argument that starts with `-` or is in its list of subcommands, and otherwise runs the argument as a program ✅[^entry]. The list has `run`, `test`, `cache`, `install` and others but not `ci` ✅[^entry]: in the 2.9.8 lab, `docker run … ci --help` failed with `exec: line 15: ci: not found` and exit 127, while `deno ci --help` worked ✅[^run]. (Corrected on 2026-12-04: the script's logic and list were cited to the lab output, which shows only the error; they are now cited to `_entry.sh`, whose line 15 is the final `exec "$@"`.) The distroless image does not use this script: its entrypoint is `/tini -- /bin/deno`, so there the arguments go to `deno` as they are ✅[^distroless-df]. In the re-run, `docker run denoland/deno:distroless-2.9.8 ci --help` printed the `deno ci` help, exit 0, while the Debian image's script failed on `ci` as Alpine's does (`docker-entrypoint.sh: 15: exec: ci: not found`, exit 127) ✅[^dl]. (Updated on 2026-12-04: this ended "that image was not run".)
4. The Alpine image's `deno` is a glibc (GNU C library) binary: `/bin/deno` loads `/lib64/ld-linux-x86-64.so.2`, a link into `/usr/local/lib/glibc/` ✅[^alpine-df]. (Corrected on 2026-12-04: this was cited to the lab, but the committed raw output does not show it; the Alpine Dockerfile patches `/bin/deno`'s library path to `/usr/local/lib/glibc` and links `/lib64/ld-linux-*` there. The lab's scratch stage, which copied exactly those folders, ran `deno` ✅[^run].)

### 3.2 Dockerfile styles
1. **Alpine with a dependency layer (style a).** Copy the manifests first, run `deno ci`, then copy the source, so the install layer survives source-only edits ✅[^docker] ✅[^ci]. `deno ci --prod --skip-types` leaves out `devDependencies` and `@types/*` packages ✅[^docker] ✅[^ci]. The README's example also runs `deno cache main.ts` and switches to `USER deno` ✅[^deno-docker]. In the lab, after an edit to `handler.ts`, `WORKDIR`, `COPY deno.json deno.lock* ./` and `RUN deno ci` were `CACHED`, and `COPY . .` and `RUN deno cache main.ts` ran again ✅[^run].
2. **Multi-stage with a copied `DENO_DIR`.** The Docker page's two-stage example sets `DENO_DIR=/deno-dir` in both stages and copies it across; without that, the runtime stage downloads the dependencies again on first run ✅[^docker].
3. **Distroless or scratch runtime (style b).** `denoland/deno:distroless` is the official choice ✅[^docker] ✅[^deno-docker]; it was not on the lab machine, so the lab built the same idea from local layers: `FROM scratch`, then copied `/bin/deno`, `/usr/local/lib/glibc`, `/lib64`, `/deno-dir`, `/app` and an empty world-writable `/tmp` from the Alpine stage, with `USER 1000:1000` ✅[^run]. It served `200 {"hello":"docker"}` and had no shell ✅[^run]. The T-200 re-run later pulled `denoland/deno:distroless-2.9.8` itself: no shell there either, and the user rules of §3.3 item 4 ✅[^dl].
4. **Compiled binary (style c).** `deno compile` output on a scratch base, written in the lab as `Dockerfile.compile`. The original lab did not build it, because the first compile downloads `denort` from `dl.deno.land` (see `deno/advanced/compile-and-distribution.md`). `deno compile` first looks for the archive in `$DENO_DIR/dl/release/v<version>/` and downloads only when it is missing ✅[^src-binary], so the T-200 re-run copied `denort-x86_64-unknown-linux-gnu.zip` v2.9.8 (34,819,668 bytes, sha256 equal to the release's `.sha256sum` file) there and built offline: no `Download` line, an `Embedded Files` tree listing `handler.ts` and `main.ts`, an image of 147,643,193 bytes ✅[^dl]. As written, the image does not start: `/server: error while loading shared libraries: libdl.so.2: cannot open shared object file`, exit 127 ✅[^dl]. The scratch stage holds glibc only in `/usr/local/lib/glibc`, where the Alpine image's own `/bin/deno` finds its libraries (`ld-linux-x86-64.so.2 --list /bin/deno`), but the compiled binary does not look there ✅[^dl]. The same image run with `-e LD_LIBRARY_PATH=/usr/local/lib/glibc` served `200 {"hello":"docker"}` as uid 1000 ✅[^dl]; an `ENV LD_LIBRARY_PATH=/usr/local/lib/glibc` line in the scratch stage was not built. (Updated on 2026-12-04 from the T-200 re-run, case D8: this item read "written in the lab as `Dockerfile.compile` but not built, because the first compile downloads `denort` from `dl.deno.land` (see `deno/advanced/compile-and-distribution.md`) ⚠️ unverified (not run).")

### 3.3 Running as non-root
1. The Docker page advises a non-root user and shows `addgroup --system deno && adduser --system --ingroup deno deno` ✅[^docker]. On `denoland/deno:alpine-2.9.8` that line fails with `addgroup: group 'deno' in use`, exit 1, because the image already has the user ✅[^run]. `USER deno` alone is enough there ✅[^deno-docker] ✅[^run].
2. Under `USER deno`, `/app` stayed root-owned (`drwxr-xr-x root root`), which is enough to read and run the code, and `touch /deno-dir/probe` succeeded ✅[^run].
3. Grant only the permissions the app needs in `CMD`, for example `--allow-net=api.example.com` ✅[^docker]; the lab used `--allow-net=0.0.0.0:8000` ✅[^run].
4. On `denoland/deno:distroless-2.9.8`, which has no `deno` user, `USER deno` does not fail the build: the build exits 0 and records `User` `"deno"` ✅[^dl]. The container does not start: `docker run` prints `unable to find user deno: no matching entries in passwd file`, exit 125, and the container stays `created` ✅[^dl]. With `USER 1000:1000` the same app served `200 {"hello":"docker"}`, both `/tini` and `/bin/deno` running as uid 1000, gid 1000, although `/deno-dir` there belongs to root (the lab app has no dependencies) ✅[^dl]. (Added on 2026-12-04 from the T-200 re-run, case D6.)

### 3.4 Health checks
The Docker page's `HEALTHCHECK … CMD deno eval "try { await fetch('http://localhost:8000/health'); } catch { Deno.exit(1); }"` ✅[^docker] marked the lab container `healthy` ✅[^run]. A `500` response still counts as healthy: in the T-200 re-run, an app whose `/health` answered `500 broken` behind the same, unchanged `HEALTHCHECK` stayed `healthy`, `failingStreak=0`, with all five health-log entries at exit 0 ✅[^rerun]. The snippet exits 1 only when `fetch` throws, for example on a refused connection, or when Docker ends the check after `--timeout=3s` (the first from the snippet's code, the second from the flag; neither path was run). A health command that also exits 1 when `!r.ok` turned the same container `unhealthy` after 3 failures ✅[^rerun]. (Updated on 2026-12-04 from the T-200 re-run, case D2: this read "That check only fails when the connection fails; a `500` response still counts as healthy ⚠️ unverified (analysis, ours, from the snippet's code).")

### 3.5 The CI pipeline
1. A GitHub Actions job checks out the code and installs Deno with `denoland/setup-deno@v2` and `deno-version: v2.x` ✅[^ci-guide]. The docs then add `deno ci` (2.8+), `deno fmt --check`, `deno lint`, `deno test --allow-all --coverage=cov/` and `deno coverage --lcov cov/ > cov.lcov` ✅[^ci-guide]; the `deno ci` page's example runs `deno ci`, `deno test`, `deno lint`, `deno fmt --check` ✅[^ci].
2. `cache: true` on `setup-deno` keeps Deno's cache between runs, keyed by job id, runner OS (operating system) and architecture, and a hash of `deno.lock` files; `cache-hash` replaces the hash ✅[^ci-guide].
3. For several OSes, a matrix of `ubuntu-latest`, `macos-latest`, `windows-latest`; a canary job can run with `continue-on-error` ✅[^ci-guide]. On Windows runners, set `core.autocrlf false` and `core.eol lf` before checkout so `deno fmt` does not fail on CRLF line endings ✅[^ci-guide].
4. In the 2.9.8 container: `deno fmt --check` printed `Checked 4 files` and exit 0; `deno lint` `Checked 3 files`, exit 0; `deno test --allow-net --coverage=cov/` ran 2 tests, printed a coverage table and wrote `cov/lcov.info` and `cov/html/index.html`; `deno coverage --lcov cov/ > cov.lcov` wrote LCOV (the line-coverage text format) records starting `SF:/tmp/app/handler.ts` ✅[^run].
5. Failures stop the pipeline with exit 1: an unformatted `bad.ts` gave `error: Found 1 not formatted file in 5 files`; a `var` gave `error[no-var]` and `Found 1 problem` ✅[^run].
6. `deno ci` in a project with no dependencies and no `deno.lock` exited 0 ✅[^run], although the `deno ci` page says a missing lockfile is an error ✅[^ci]. With a dependency and no lockfile, 2.9.8 fails (`deno/modules/supply-chain-trust-policy-deep-dive.md`, case c1, an `npm:` dependency against a local registry). Not always, though: this lab's last step added a `jsr:@std/assert@1.0.13` import to `deno.json`, still with no `deno.lock`, and `deno ci` (offline, `--network none`) printed `Download https://jsr.io/@std/assert/meta.json` and exited 0 ✅[^run]. (Added on 2026-12-04: the sentence above read as a rule for every dependency; the lab's own output shows a case it does not cover.) Why the offline `jsr:` case passes was not examined in this lab. A T-200 re-run of a close variant (the trust-policy lab's case t4: the same import, plus a `deno.lock` holding no entry and `"lock": { "frozen": true }`), with `-L debug`, shows resolution stopping at the failed `meta.json` fetch, logged only at debug level as `no package info found for jsr:@std/assert`, with nothing cached or installed; why that ends in exit 0 is not in the log ✅[^d4] (details in `deno/modules/supply-chain-trust-policy-deep-dive.md` §6). The 2.9.8 source explains it: `deno ci` runs with `--frozen`, and the frozen check fails only when the lockfile's content changed; the failed lookup returns "no version", so the `jsr:` entry is skipped and nothing is locked, and recording the `deno.json` dependency in an empty lockfile (none on disk here, `{"version": "5"}` in t4) does not count as a change ✅[^src-ci]. (Added on 2026-12-04 from the T-201 source reading.)

## 4. Worked examples

All runs on 2026-12-04, Windows 11 host, Docker Engine 29.9.2, buildx v0.38.1, image `denoland/deno:alpine-2.9.8` (`deno 2.9.8 (stable, release, x86_64-unknown-linux-gnu)`, V8 15.0.245.2-rusty, TypeScript 6.0.3, Alpine 3.24.2 ✅[^rerun]: `cat /etc/alpine-release` printed `3.24.2` in the T-200 re-run on the same image; added on 2026-12-04, it was ⚠️ unverified because the original raw output lacks the Alpine release). Every build used `--pull=false --network none`; nothing was downloaded. Files and raw output: `research/deno/docker-ci-2026-12-04/` ✅[^run].

### 4.1 Style (a): `Dockerfile.alpine`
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
```console
$ docker run -d --name lab-alpine --network none deno-lab/app:alpine
health status: healthy
$ docker exec lab-alpine deno eval 'const r = await fetch("http://localhost:8000/"); console.log(r.status, await r.text())'
200 {"hello":"docker"}
$ docker exec lab-alpine id
uid=1000(deno) gid=1000(deno) groups=1000(deno)
```
✅[^run]

### 4.2 Sizes
| Image | Bytes (`docker image inspect … .Size`) |
|---|---|
| `denoland/deno:alpine-2.9.8` (base) | 160,750,655 ✅[^run] |
| Style (a), app on Alpine | 161,028,648 ✅[^run] |
| Style (b), scratch runtime | 146,392,776 ✅[^run] |

The `deno` binary alone is 96,086,065 bytes ✅[^rerun] (`/bin/deno`, a regular file, measured with `stat` in the T-200 re-run on the same image; corrected on 2026-12-04: was marked verified from the lab, but the original raw output has no binary size, which the re-run now supplies), so most of any Deno image is the runtime itself.

### 4.3 The trap of formatting after coverage
`deno fmt --check` run after `deno test --coverage=cov/` reported `error: Found 4 not formatted files in 8 files`, all under `cov/` (two JSON profiles, two HTML pages), exit 1 ✅[^run]. Run `fmt --check` before the tests, as the docs order it ✅[^ci-guide], or exclude `cov/`: with `"fmt": { "lineWidth": 100, "exclude": ["cov/"] }` in `deno.json`, or with `deno fmt --check --ignore=cov/`, the same sequence printed `Checked 4 files`, exit 0, while the control run without either still failed on the 4 `cov/` files ✅[^rerun]. (Updated on 2026-12-04 from the T-200 re-run, case D3: this read "or exclude `cov/` ⚠️ unverified (the `exclude` route was not run).")

## 5. Reference & invariants

| Item | Value | Source |
|---|---|---|
| Image env | `DENO_DIR=/deno-dir/`, `DENO_INSTALL_ROOT=/usr/local`, `DENO_USE_CGROUPS=1`, `DENO_VERSION=2.9.8` | ✅[^run] |
| Default user | root; `deno` is uid/gid 1000 (Alpine image, lab); Debian image uid 1993, distroless no `deno` user (Dockerfiles; both run in the T-200 re-run, where the distroless image's configured user is `"0"`) | ✅[^run] ✅[^debian-df] ✅[^distroless-df] ✅[^dl] |
| Entrypoint | `/tini -- docker-entrypoint.sh`; `ci` not forwarded in 2.9.8 | ✅[^run] |
| Production install | `deno ci --prod --skip-types` | ✅[^docker] ✅[^ci] |
| Extra env the docs suggest | `DENO_NO_UPDATE_CHECK=1`, `DENO_NO_PROMPT=1` | ✅[^docker] |
| Cloud Run | Set `DENO_DIR` to a different path, e.g. `./.deno_cache`, or the instance downloads on every start | ✅[^deno-docker] |
| CI install | `denoland/setup-deno@v2`, `deno-version`, `cache: true`, `cache-hash` | ✅[^ci-guide] |
| CI checks | `deno ci`, `deno fmt --check`, `deno lint`, `deno test --coverage=cov/`, `deno coverage --lcov` | ✅[^ci-guide] |

**Invariants:**
- Anything copied before `RUN deno ci` invalidates the install layer when it changes; keep that `COPY` to manifests ✅[^docker] ✅[^run].
- A runtime stage needs the populated `DENO_DIR`, or it downloads again ✅[^docker].

## 6. Trade-offs, pitfalls & misconceptions

| Case | What happens | Why |
|---|---|---|
| `docker run denoland/deno:alpine-2.9.8 ci` | `exec: line 15: ci: not found`, exit 127 ✅[^run] | The entrypoint forwards only listed subcommands ✅[^run]; write `deno ci` |
| Docs' `addgroup`/`adduser` on the official image | `addgroup: group 'deno' in use`, build fails ✅[^run] | The image already has `deno` ✅[^deno-docker] |
| No `USER` line | The app runs as root (`Deno.uid()` → `0`) ✅[^run] | The image's configured user is empty ✅[^run] |
| `deno fmt --check` after coverage | Fails on `cov/` files ✅[^run]; passes with `fmt.exclude: ["cov/"]` or `--ignore=cov/` ✅[^rerun] | Generated files are inside the formatter's scope unless excluded |
| Docs' `HEALTHCHECK` with a `/health` that answers `500` | Container stays `healthy` ✅[^rerun] | The snippet exits 1 only when `fetch` throws (from its code); a check that tests `r.ok` turned the same container `unhealthy` ✅[^rerun] |
| Multi-stage build that does not copy `DENO_DIR` | Dependencies downloaded at first run ✅[^docker] | The cache lives outside `/app` |
| Windows runner with CRLF checkout | `deno fmt` can fail ✅[^ci-guide] | Line endings differ |
| `deno ci` with no dependencies and no lockfile | Exit 0 ✅[^run] | Nothing to lock ⚠️ unverified (analysis, ours) |
| `deno ci` with a `jsr:` import, no lockfile, offline | Printed `Download https://jsr.io/@std/assert/meta.json`, exit 0 ✅[^run] | In the close variant with a `deno.lock` that lacks the entry (§3.5.6), resolution stopped quietly at the failed `meta.json` fetch, logged only at debug level, and nothing was installed ✅[^d4]; why the exit code is 0 is not in the debug log (updated on 2026-12-04: this cell read "Not examined"); the 2.9.8 source shows why: nothing was resolved, so the lockfile did not change, and an empty lockfile does not count the new `deno.json` dependency as a change ✅[^src-ci] (added on 2026-12-04); contrast the `npm:` case that fails (§3.5.6) |
| `USER deno` on `denoland/deno:distroless` | The build succeeds; `docker run` fails with `unable to find user deno: no matching entries in passwd file`, exit 125 ✅[^dl] | The image creates no `deno` user ✅[^distroless-df] ✅[^dl], and the build records `User` `"deno"` without checking it ✅[^dl]; use a numeric `USER`, as the lab's scratch stage did: `USER 1000:1000` ran and served ✅[^dl] (updated on 2026-12-04 from the T-200 re-run: the cells read "Expected to fail: that image creates no `deno` user" and "Not run; use a numeric `USER`, as the lab's scratch stage did") |
| `Dockerfile.compile` (style c) as written | Builds offline once the `denort` zip is in `DENO_DIR`; the container exits 127, `libdl.so.2` not found ✅[^dl] | glibc sits only in `/usr/local/lib/glibc`; with `LD_LIBRARY_PATH=/usr/local/lib/glibc` at `docker run` it served ✅[^dl] |

| Option | Gains | Costs |
|---|---|---|
| Alpine (style a) | Shell for debugging, health checks with `deno eval` ✅[^run] | Larger of the two styles built in the lab ✅[^run] (corrected on 2026-12-04: said "largest of the three", but style c was not built); with style c built in the T-200 re-run at 147,643,193 bytes, measured the same way, it is the largest of the three ✅[^dl] |
| Distroless or scratch (style b) | No shell or package manager; 14,635,872 bytes smaller in the lab ✅[^run] | No `sh` for `docker exec` debugging ✅[^run]; a hand-built scratch stage must carry glibc itself ✅[^run] |
| Compiled binary (style c) | One file, no source in the image (the sources are embedded in `/server`: `Embedded Files` lists `handler.ts` and `main.ts`) ✅[^dl] | Needs the `denort` zip, downloaded on the first compile or placed in `DENO_DIR` beforehand ✅[^src-binary] ✅[^dl]; the lab's `Dockerfile.compile` does not start without `LD_LIBRARY_PATH=/usr/local/lib/glibc` ✅[^dl] (updated on 2026-12-04 from the T-200 re-run: this cell read "Not built here; needs `denort` from `dl.deno.land` ⚠️ unverified (not run)") |

**Not run:** the GitHub Actions workflow in `research/deno/docker-ci-2026-12-04/ci/github-actions-ci.yml` (needs a push and V's OK, as in T-29); an install layer with real `npm:`/`jsr:` dependencies (needs registry access); cold-start times (out of scope for this behaviour-only lab). (Updated on 2026-12-04: the list also named "`denoland/deno:distroless` (needs that image)" and "the compiled-binary image (needs `denort-x86_64-unknown-linux-gnu.zip`)"; both ran in the T-200 re-run, §3.2 item 4 and §3.3 item 4.)

## References
- `research/deno/docker-ci-2026-12-04/` — lab run on 2026-12-04: `app/` (the `Deno.serve` app, `Dockerfile.alpine`, `Dockerfile.scratch`, `Dockerfile.docs-adduser`, `Dockerfile.compile` not built in this run), `ci/github-actions-ci.yml` (not run), `run-host.sh`, `ci-steps.sh`, raw output `output-host-2026-12-04.txt`; Docker Engine 29.9.2, buildx v0.38.1, `denoland/deno:alpine-2.9.8` (Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3, x86_64). [^run]
- [Deno and Docker](https://docs.deno.com/runtime/reference/docker/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: Dockerfiles, multi-stage with `DENO_DIR`, tags, env, health check, non-root snippet, permissions. [^docker]
- [Continuous integration](https://docs.deno.com/runtime/reference/continuous_integration/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: workflow steps, `setup-deno` caching and `cache-hash`, matrix, CRLF note, canary. [^ci-guide]
- [deno ci](https://docs.deno.com/runtime/reference/cli/ci/) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: `deno ci` behaviour, `--prod`, `--skip-types`, Dockerfile and Actions examples. [^ci]
- [denoland/deno_docker README](https://github.com/denoland/deno_docker) — Deno project, living, retrieved 2026-12-04. Rank 1. Backs: image variants, registries, `USER deno`, `DENO_DIR`, Cloud Run note. [^deno-docker]
- [deno_docker `_entry.sh`](https://github.com/denoland/deno_docker/blob/main/_entry.sh) — Deno project, living, read 2026-12-04 at commit 2c71019 (images at 2.9.8). Rank 1. Backs: entrypoint logic and subcommand list without `ci`. [^entry]
- [deno_docker `alpine.dockerfile`](https://github.com/denoland/deno_docker/blob/main/alpine.dockerfile) — Deno project, living, read 2026-12-04 at commit 2c71019. Rank 1. Backs: uid 1000, glibc in `/usr/local/lib/glibc`, `/lib64` link. [^alpine-df]
- [deno_docker `debian.dockerfile`](https://github.com/denoland/deno_docker/blob/main/debian.dockerfile) — Deno project, living, read 2026-12-04 at commit 2c71019. Rank 1. Backs: Debian `deno` user uid 1993. [^debian-df]
- [deno_docker `distroless.dockerfile`](https://github.com/denoland/deno_docker/blob/main/distroless.dockerfile) — Deno project, living, read 2026-12-04 at commit 2c71019. Rank 1. Backs: no `deno` user, entrypoint `/tini -- /bin/deno`. [^distroless-df]
- [cli/standalone/binary.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/cli/standalone/binary.rs) — Deno project, 2026, read 2026-12-04. Rank 1. Backs: §3.2 item 4 and §6, `deno compile` reads `$DENO_DIR/dl/release/v<version>/denort-<target>.zip` when present and downloads it from `dl.deno.land` otherwise (lines 478–505, 593–599); excerpt saved in `research/_audit/t201-sources-2026-12-04/deno/t200-8-denort-cache-path.txt`. [^src-binary]
- [cli/tools/pm/cache_deps.rs at v2.9.8](https://github.com/denoland/deno/blob/v2.9.8/cli/tools/pm/cache_deps.rs) with `cli/jsr.rs`, `libs/resolver/lockfile.rs`, `libs/lockfile/lib.rs` and `libs/cli_parser/src/convert.rs` at the same tag — Deno project, 2026, read 2026-12-04. Rank 1. Backs: §3.5.6 and §6, why offline `deno ci` exits 0 with an unresolved `jsr:` import; excerpts and line numbers in `research/_audit/t201-sources-2026-12-04/deno/t200-10-deno-ci-jsr-exit-0.txt`. [^src-ci]
- `research/deno/docker-ci-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, cases D1–D3, on the same `denoland/deno:alpine-2.9.8` image (`sha256:75749604…`, linux/amd64, `--network none`; Deno 2.9.8, V8 15.0.245.2-rusty, TypeScript 6.0.3), one run per case: `run.sh`, `d3-steps.sh`, `app500/` (the lab app with `/health` answering 500, the original `Dockerfile.alpine`), `README.md`; raw output `out/d1.txt` (Alpine release line 3, `/bin/deno` 96086065 bytes line 5), `out/d2.txt` (`500 broken` line 64, `healthy failingStreak=0` line 68, health log exit 0 lines 72–76; `r.ok` variant `unhealthy failingStreak=3` line 90, exit 1 lines 94–96), `out/d3.txt` (control exit 1 lines 46–47; `fmt.exclude` line 55, `Checked 4 files` exit 0 lines 85–87; `--ignore=cov/` lines 115–117). [^rerun]
- `research/deno/trust-policy-2026-12-04/t200-rerun/` — lab re-run of 2026-12-04 for T-200, case D4, same image, `--network none`: `deno ci -L debug` on the lab's `t4` project, raw log `out/d4b-deno-ci-debug.txt` (failed `meta.json` fetch line 22, `no package info found for jsr:@std/assert` line 23, the last line), lockfile diff empty and nothing cached `out/d4.txt` lines 43–61, `deno run main.ts` failing after `deno ci` lines 85–93. [^d4]
- `research/deno/docker-ci-2026-12-04/t200-dl/` — lab re-run of 2026-12-04 for T-200, cases D6 and D8, with downloads approved by V: `denoland/deno:debian-2.9.8` (`sha256:a0d88a7f…`), `denoland/deno:distroless-2.9.8` (`sha256:88882a0c…`), `denort-x86_64-unknown-linux-gnu.zip` v2.9.8 (34,819,668 bytes, sha256 `1577df68…`, checked against the release's `.sha256sum`, `out/d8dl.txt` lines 14–26); `--network none` everywhere, builds `--pull=false`; `run.sh`, `d6/`, `d8/Dockerfile.compile` (the original plus one `COPY` of the zip into `DENO_DIR`), `README.md`. Raw output: `out/smoke.txt` (distroless config `User` `"0"`, entrypoint `/tini -- /bin/deno`, line 17), `out/d6.txt` (Debian `uid=1993(deno)` line 3, root `uid=0` line 7, `/deno-dir` `deno:deno` line 14, `ci` exit 127 lines 23–24; distroless `/etc/passwd` lines 32–34, `/deno-dir` uid 0 line 45, `ci --help` exit 0 lines 55–68; `USER deno` build exit 0 line 162, `User` `"deno"` line 165, run `unable to find user deno` exit 125 lines 170–176; `USER 1000:1000` running line 231, `200 {"hello":"docker"}` line 239), `out/d6-uid.txt` (uid 1000 lines 8–9), `out/d8.txt` (`Embedded Files` lines 74–80, build exit 0 line 110, size 147643193 line 113, exit 127 line 121, `libdl.so.2` line 125), `out/d8b.txt` (glibc only in `/usr/local/lib/glibc` lines 3–11, `/bin/deno` libraries there lines 15–22, with `LD_LIBRARY_PATH` running line 30, `200` line 38, uid 1000 line 43). [^dl]

## Related
- `deno/advanced/docker-and-ci.md` — the how-to synthesized from this dive.
- `deno/advanced/compile-and-distribution.md` — `deno compile` and `denort`.
- `deno/modules/dependency-management.md` — `deno.lock`, `--frozen`, `DENO_DIR`.
- `deno/testing/` — `deno test` and `deno coverage`.
- `deno/deno-lab-setup.md` — the lab container.

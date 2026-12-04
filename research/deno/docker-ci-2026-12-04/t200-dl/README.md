# T-200 re-run, lab L5-dl cases D6 and D8: the Debian and distroless images, and the compiled-binary image (Deno 2.9.8, 2026-12-04)

## What and why

T-200 item 8 (plan `research/_audit/t200-plan-2026-12-04/README.md` §2 row 8, §3 row "L5-dl Deno downloads", cases D6 and D8). D7, the 2.8.x images, is not part of this run.

The original lab (`../output-host-2026-12-04.txt`) ran only `denoland/deno:alpine-2.9.8`. These claims rested on the image Dockerfiles or were "not run":

| Case | Claim (main at 3db1bd7, re-found by text) |
|---|---|
| D6 | `knowledge/deno/advanced/docker-and-ci-deep-dive.md` §3.1 item 2 (line 62): the Debian image adds `deno` as uid 1993, the distroless image creates no `deno` user ("from the Dockerfiles, not run"); §5 row "Default user" (line 133); §6 row "`USER deno` on `denoland/deno:distroless`" (line 158): "Expected to fail … Not run; use a numeric `USER`"; `knowledge/deno/advanced/docker-and-ci.md` step 2 (line 41): "(neither run)" |
| D8 | `docker-and-ci-deep-dive.md` §3.2 item 4 (line 70): the compiled-binary style was written as `Dockerfile.compile` but not built ⚠️; §6 option row "Compiled binary (style c)" (line 164) and the "Not run" list (line 166) |

## Environment and downloads

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2, buildx v0.38.1 (`out/smoke.txt:2–3`) |
| Local image | `denoland/deno:alpine-2.9.8`, `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01`, the original lab's (`out/smoke.txt:6`) |
| Deno | 2.9.8 (stable, release, x86_64-unknown-linux-gnu), V8 15.0.245.2-rusty, TypeScript 6.0.3, in both new images (`out/smoke.txt:20–30`) |
| Network | `--network none` for every container; builds with `--pull=false --network none`. Only the downloads below used the network |

**Downloads, approved by V for this run, and nothing else:**

| Download | Pinned as | Size |
|---|---|---|
| `denoland/deno:debian-2.9.8` | `sha256:a0d88a7fcbd44f062cba2748e19df67d30290ad12aa203c7c1e0b12462c483f0`, linux/amd64 (`out/pull-images.txt:21`, `out/smoke.txt:11`) | 256,811,894 bytes by `docker image inspect .Size` (`out/smoke.txt:11`); 69.6 MiB compressed per the registry manifest (plan README, looked up before the pull) |
| `denoland/deno:distroless-2.9.8` | `sha256:88882a0c54683c0953cdc26684e02111aa93c1f66e8c489900281ae4a3f5c8ad`, linux/amd64 (`out/pull-images.txt:97`, `out/smoke.txt:16`) | 182,124,656 bytes by `.Size` (`out/smoke.txt:16`); 51.3 MiB compressed per the plan README |
| `denort-x86_64-unknown-linux-gnu.zip` v2.9.8 | GitHub release asset `https://github.com/denoland/deno/releases/download/v2.9.8/denort-x86_64-unknown-linux-gnu.zip`, sha256 `1577df68c9fe13ec7b974d10d483e9f8974575a3d17f7c127489cf5032e14bd4`, equal to the release's `.sha256sum` file (`sha256sum -c`: `OK`) (`out/d8dl.txt:18–26`) | 34,819,668 bytes (`out/d8dl.txt:6`, `:14`), as the release API lists it; one file, `denort`, 104,987,712 bytes unpacked (`out/d8dl.txt:33`) |
| `denort-x86_64-unknown-linux-gnu.zip.sha256sum` | same release | 102 bytes (`out/d8dl.txt:10`) |

The zip was saved in a new, empty folder outside the repository (the session scratchpad; path in `out/d8dl.txt:1`) and is not committed. `out/d8dl.txt:6` holds the GitHub redirect URL, with its short-lived signature (it expired at 09:18 UTC the same day), as curl printed it.

## Run-time estimate (written before the main run)

About 10 minutes in total: the pulls (done first, `out/pull-images.txt`), a few `docker run` calls and two small builds for D6, one download of about 35 MB and one build for D8. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```sh
sh run.sh smoke > out/smoke.txt 2>&1
sh run.sh d6    > out/d6.txt 2>&1
sh run.sh d6uid > out/d6-uid.txt 2>&1
DENORT_DIR=<new empty folder outside the repo> sh run.sh d8dl > out/d8dl.txt 2>&1
DENORT_DIR=<same folder> sh run.sh d8 > out/d8.txt 2>&1
sh run.sh d8b > out/d8b.txt 2>&1
```

Containers are named `t200-deno-*` and removed by the script; the images `t200-deno-d6:user-deno`, `t200-deno-d6:numeric` and `t200-deno-d8:compile` are kept.

- **D6** (`out/d6.txt`): on the Debian image, `id deno`, `id`, `/etc/debian_version`, the `deno` lines of `/etc/passwd` and `/etc/group`, the owner of `/deno-dir`, `Deno.uid()`, and `ci --help` through the entrypoint. On the distroless image (no shell), `Deno.uid()`, `/etc/passwd` and `/etc/group` read with `deno eval`, `Deno.statSync("/deno-dir")`, a `sh` entrypoint, `ci --help`, and `docker run --user deno`. Then two builds from `../app` with the Dockerfiles in `d6/`: `USER deno` (D6d) and `USER 1000:1000` (D6e), each run with `--network none`; D6e is probed from a sidecar that shares its network namespace (`--network container:<name>`).
- **D6 supplement** (`out/d6-uid.txt`): `docker top … -o uid,gid,args` in `d6` failed (`Couldn't find PID field in ps output`, `out/d6.txt:235`), so `d6uid` re-ran the D6e container with `-o pid,uid,gid,args`.
- **D8** (`out/d8dl.txt`, `out/d8.txt`): download and check the zip; build `d8/Dockerfile.compile` offline, with the app context `../app` and the zip as the named build context `denort`. `d8/Dockerfile.compile` is the original `../app/Dockerfile.compile` plus one line, `COPY --from=denort … /deno-dir/dl/release/v2.9.8/denort-x86_64-unknown-linux-gnu.zip`, which puts the zip where `deno compile` looks for it before downloading (Deno v2.9.8 `cli/standalone/binary.rs` lines 482–505: `$DENO_DIR/dl/release/v<version>/<archive>`, read if it exists, else downloaded from `dl.deno.land`); the diff is at `out/d8.txt:2–17`. Then run the image and probe it.
- **D8b** (`out/d8b.txt`): where the Alpine image keeps its glibc, how its own `/bin/deno` finds it, and the D8 image run again with `-e LD_LIBRARY_PATH=/usr/local/lib/glibc`.

## Results

| Case | Result | Raw output |
|---|---|---|
| D6a | Debian image: `uid=1993(deno) gid=1993(deno) groups=1993(deno)`; containers run as root (`uid=0(root)`, `Deno.uid()` `0 0`); Debian 13.7; `/deno-dir` owned by `deno:deno`, mode 755 | `out/d6.txt:3`, `:7`, `:18`, `:11–14` |
| D6a | `docker run denoland/deno:debian-2.9.8 ci --help`: `/usr/local/bin/docker-entrypoint.sh: 15: exec: ci: not found`, exit 127 (as on Alpine) | `out/d6.txt:23–24` |
| D6b | Distroless image: no `deno` user; `/etc/passwd` holds only `root`, `nobody` (65534) and `nonroot` (65532); the image config sets `User` `"0"`, entrypoint `["/tini","--","/bin/deno"]`; `/deno-dir` owned by uid 0, mode 755; no `sh` | `out/d6.txt:31–42`, `out/smoke.txt:17`, `out/d6.txt:45`, `:49–52` |
| D6b | `docker run denoland/deno:distroless-2.9.8 ci --help` printed the `deno ci` help, exit 0: arguments go straight to `deno` | `out/d6.txt:55–68` |
| D6c | `docker run --user deno` on the distroless image: `unable to find user deno: no matching entries in passwd file`, exit 125 | `out/d6.txt:72–75` |
| D6d | `FROM denoland/deno:distroless-2.9.8` with `USER deno`: **the build succeeds** (exit 0, config `User` `"deno"`); **the container does not start**: `docker run` printed the same `unable to find user deno` error, exit 125, and the container stayed `created`, exit code 128 | `out/d6.txt:162`, `:165`, `:170–176` |
| D6e | The same with `USER 1000:1000`: running, served `200 {"hello":"docker"}`; both processes (`/tini` and `/bin/deno`) ran as uid 1000, gid 1000 | `out/d6.txt:231`, `:239`, `out/d6-uid.txt:7–9` |
| D8 | Offline build of the compiled-binary style succeeded: `deno compile` used the cached zip (no `Download` line), printed `Compile main.ts to ../out/server` and an `Embedded Files` tree; image 147,643,193 bytes, `User` `"1000:1000"`, entrypoint `["/server"]` | `out/d8.txt:74–80`, `:110`, `:113` |
| D8 | **The image as written does not start:** `/server: error while loading shared libraries: libdl.so.2: cannot open shared object file: No such file or directory`, exit 127 | `out/d8.txt:121`, `:125` |
| D8b | The Alpine image keeps `libdl.so.2` and the other glibc libraries only in `/usr/local/lib/glibc` (none in `/lib` or `/usr/lib`); `/lib64/ld-linux-x86-64.so.2` is a link into that folder, and the image's own `/bin/deno` resolves every library there | `out/d8b.txt:3–11`, `:15–22` |
| D8b | The same D8 image with `-e LD_LIBRARY_PATH=/usr/local/lib/glibc`: running, `Listening on http://0.0.0.0:8000/`, served `200 {"hello":"docker"}`, process `/server` as uid 1000 | `out/d8b.txt:30`, `:34`, `:38`, `:43` |

**Reading.**
- D6 settles the Dockerfile-based claims by a run: Debian uid 1993, distroless no `deno` user.
- "`USER deno` on distroless fails" needed a condition: the **build** passes, because `USER` only records metadata. The failure comes when the container is created or started, with `unable to find user deno`. A numeric `USER` works, and the app ran without a writable `DENO_DIR` (`/deno-dir` is root-owned there; the app has no dependencies).
- D8: the denort zip removes the network need of style c, and the build works offline. But `Dockerfile.compile` copies only `/usr/local/lib/glibc` and `/lib64` into `scratch`, and the compiled binary (an unpatched `denort` plus the app) does not look in `/usr/local/lib/glibc`, which the Alpine image's own `/bin/deno` does (D8b). Pointing the loader there with `LD_LIBRARY_PATH` was enough. Why the binaries differ is read from D8b's `ld.so --list` output and the Alpine Dockerfile, as the deep dive cites it; the binaries' ELF (Executable and Linkable Format) headers were not dumped. Adding `ENV LD_LIBRARY_PATH=/usr/local/lib/glibc` to the scratch stage was not built here; D8b set the same variable at `docker run`.
- Sizes measured the same way as the original lab (`docker image inspect .Size`): style c 147,643,193 bytes, against style b 146,392,776 and style a 161,028,648 from the original run (`../output-host-2026-12-04.txt`).

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, stages `smoke`, `d6`, `d6uid`, `d8dl`, `d8`, `d8b` |
| `d6/Dockerfile.distroless-user-deno`, `d6/Dockerfile.distroless-numeric` | D6d and D6e images (context `../app`) |
| `d8/Dockerfile.compile` | Copy of `../app/Dockerfile.compile` plus the one `COPY --from=denort` line |
| `out/pull-images.txt` | The two `docker pull` runs, with digests |
| `out/smoke.txt` | Docker and buildx versions; digest, platform, size and config of the three images; `deno --version` in the new ones |
| `out/d6.txt`, `out/d6-uid.txt` | D6 output |
| `out/d8dl.txt` | D8 download, size, sha256, `.sha256sum` check, zip listing |
| `out/d8.txt`, `out/d8b.txt` | D8 build and run; D8b diagnosis and run with `LD_LIBRARY_PATH` |
| `out/superseded/smoke-template-error/smoke.txt` | First smoke run, superseded: the `docker image inspect` template read `.Config.User`, which fails when an image has no `User` key (`map has no entry for key "User"`, lines 9 and 16). `run.sh` was changed to print `{{json .Config}}` and smoke was run again; nothing else changed |

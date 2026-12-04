# T-203 re-run: audit messages as grants, and `npx` with the project folder granted (Node.js 24.22.1, 2026-12-04)

## What and why

T-203 settles claims that T-202 marked "⚠️ unverified" (class R: a short lab can settle them; `research/_audit/t202-markers-2026-12-04/README.md`, "R list: what a run would need"). Two of them come from this lab, in `knowledge/js-runtime/node-permission-model-deep-dive.md` §4:

1. **Claim 1** (§4, "Finding the permissions an application needs"): turning the audit messages of case c04 into grants gives `--allow-fs-read=secret --allow-child-process --allow-worker`. The original lab ran c04 in audit mode only (`--permission-audit`); the grant set was never run in enforce mode (`--permission`).
2. **Claim 2** (§4, "`npx` with `--node-options=--permission`"): for a local bin, the folder to grant is the project's. The original case c22 granted the whole work folder (`--allow-fs-read=<WORK>`), which holds the project and more, so it did not show that the project folder is enough.

## Run-time estimate (written before the main run)

About 2 minutes: three container runs (smoke, grants, npx) of a few seconds each, plus two offline `npm install` calls and one `npm pack` in the npx stage. Durations are not findings here.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop, Docker Engine 29.9.2 (WSL 2) |
| Image | `node:24.22.1-bookworm-slim`, `node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (local, ID `be8204d4bd32`; the original lab's digest), linux/amd64, `--network none`, as root (`out/host-docker.txt`) |
| Node.js, npm | From the image (`out/smoke.txt`) |
| Downloads | None |

## How to run

From this folder, in Git Bash:

```bash
bash run.sh smoke    # out/host-docker.txt, out/smoke.txt, out/docker-run-smoke.txt
bash run.sh grants   # claim 1: out/grants-results.txt, out/docker-run-grants.txt
bash run.sh npx      # claim 2: out/npx-results.txt, out/docker-run-npx.txt
```

`run.sh` mounts the lab folder (the parent of this one) at `/lab` and runs `node run-t203.mjs <stage> --work /tmp/work` in a container named `t203j-perm-<stage>` (`--rm`, `--network none`, `MSYS_NO_PATHCONV=1`). `run-t203.mjs` builds the work folder the way `../run-lab.mjs` does (`app/` is a copy of `../cases/`, `secret/secret.txt`, the local package `hello-bin` from `../cases/npx-cli.js` and `npx-lib.js`), runs each case as one command without a shell, and writes the command, exit code, stdout and stderr. The work folder is shown as `<WORK>` and the Node.js binary as `<node>`.

## Cases

| Case | Command (from `<WORK>`, or the project folder for `npx`) | Checks |
|---|---|---|
| s01–s03 (smoke) | versions; the claim's flags accepted; `npx --offline hello-bin` | The image, flags and fixture work |
| g01 | `--permission-audit app/audit.js` | The original c04, repeated in this run: which messages appear |
| g02 | `--permission --allow-fs-read=secret --allow-child-process --allow-worker app/audit.js` | Claim 1 exactly: no `ERR_ACCESS_DENIED` expected |
| g03 | g02 plus `--allow-fs-read=app` | Claim 1 with the app folder granted too |
| g04 | `--permission app/audit.js` | Control: no grant |
| g05–g07 | g02 with one of the three grants left out in turn | Control: each grant is needed |
| n01, n03 | `npx --offline hello-bin`, no flags | Baselines for the two projects |
| n02 | `npx --offline "--node-options=--permission --allow-fs-read=<WORK>/npxproj" hello-bin` in `npxproj` | Claim 2 exactly, on the original fixture: `hello-bin` installed with `npm install ../hello-src` |
| n04 | The same, in `npxproj-tgz`, granting `<WORK>/npxproj-tgz` | Claim 2 with `hello-bin` installed from a tarball (`npm pack`), as a registry install would copy it |
| n05 | n02 plus `--allow-fs-read=<WORK>/hello-src` | What the linked install needs besides the project |
| n06 | `npx --offline --node-options=--permission hello-bin` in `npxproj-tgz` | Control: no grant, tarball install |

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper: records Docker and the image digest, runs one stage in the container |
| `run-t203.mjs` | Driver inside the container |
| `out/host-docker.txt` | Docker server version, image tag, digest, ID, platform, size |
| `out/smoke.txt`, `out/docker-run-smoke.txt` | Smoke stage |
| `out/grants-results.txt`, `out/docker-run-grants.txt` | Claim 1 cases g01–g07 |
| `out/npx-results.txt`, `out/docker-run-npx.txt` | Claim 2 cases n01–n06 |

## Results (one run per case, 2026-12-04, every `docker run` exit 0)

Smoke (`out/smoke.txt`): Node.js v24.22.1, npm 11.19.1 (line 19); the claim's three flags were accepted and `has('child')` and `has('worker')` were `true` (line 27); `npx --offline hello-bin` ran (lines 34–37). The image is the original lab's digest (`out/host-docker.txt` line 4).

### Claim 1: c04's audit messages as grants (`out/grants-results.txt`)

| Case | Flags | Exit | Result | Lines |
|---|---|---|---|---|
| g01 | `--permission-audit` | 0 | The same messages as the original c04: `FileSystemRead` on `secret/secret.txt`, `ChildProcess` on `<node>`, `WorkerThreads` with an empty resource, then the `FileSystemRead` that `has()` publishes | 13–20 |
| g02 | `--permission --allow-fs-read=secret --allow-child-process --allow-worker` | 0 | The read, `spawnSync` (status 0) and the worker all ran; no `ERR_ACCESS_DENIED`, no channel message; `has('fs.read', 'secret/secret.txt')` `true` | 25–31 |
| g03 | g02 plus `--allow-fs-read=app` | 0 | Same as g02 | 41–47 |
| g04 | `--permission` only | 1 | `ERR_ACCESS_DENIED`, `FileSystemRead`, `secret/secret.txt`, at the read | 57–79 |
| g05 | without `--allow-fs-read=secret` | 1 | Same as g04 | 84–106 |
| g06 | without `--allow-child-process` | 1 | Read worked; `ERR_ACCESS_DENIED`, `ChildProcess`, `<node>`, at `spawnSync` | 111–135 |
| g07 | without `--allow-worker` | 1 | Read and `spawnSync` worked; `ERR_ACCESS_DENIED`, `WorkerThreads`, empty resource, at `new Worker` | 140–164 |

**Reading.** Claim 1 holds: the three grants are enough for `app/audit.js` under `--permission` (g02), the app folder is not needed (the entry file is granted implicitly), and each grant is needed (g05–g07). The `has()` message at g01 line 19 needs no grant of its own: it repeats the resource of the first message.

**Seen in passing, not part of the claim:** in enforce mode, a denied call also published its message on the `node:permission-model:<scope>` channel before throwing (g04 line 60, g06 line 115, g07 line 145). The docs describe the channels as the audit-mode mechanism; this run shows they also carry enforce-mode denials on 24.22.1.

### Claim 2: `npx` with only the project folder granted (`out/npx-results.txt`)

How `hello-bin` was installed (setup lines 10–13): in `npxproj`, as in the original lab, `npm install ../hello-src` made `node_modules/hello-bin` a symbolic link to `../../hello-src`, outside the project; in `npxproj-tgz`, `npm install ../hello-bin-1.0.0.tgz` made it a real folder.

| Case | Project, grant | Exit | Result | Lines |
|---|---|---|---|---|
| n01 | `npxproj`, no flags | 0 | Ran | 16–19 |
| n02 | `npxproj`, `--permission --allow-fs-read=<WORK>/npxproj` | 1 | `ERR_ACCESS_DENIED`, `FileSystemRead`, resource `<WORK>/hello-src/cli.js` (the link's target, outside the project), from `realpathSync` in `resolveMainPath` | 24–42 |
| n03 | `npxproj-tgz`, no flags | 0 | Ran | 47–50 |
| n04 | `npxproj-tgz`, `--permission --allow-fs-read=<WORK>/npxproj-tgz` | 0 | Ran, `permission object: object` | 55–58 |
| n05 | `npxproj`, the project plus `--allow-fs-read=<WORK>/hello-src` | 0 | Ran, `permission object: object` | 63–66 |
| n06 | `npxproj-tgz`, `--permission` only | 1 | `ERR_ACCESS_DENIED`, `FileSystemRead`, resource `<WORK>/npxproj-tgz/node_modules/hello-bin/cli.js` | 71–89 |

**Reading.** Claim 2 holds only when the package is a real folder inside the project's `node_modules` (n04). On the original fixture, where npm linked the package to a folder outside the project, granting the project failed (n02) and the link's target had to be granted too (n05). The npm cache (`npm_config_cache=<WORK>/npm-cache`, outside every grant) was not needed in n04 or n05. Not run: `npm link`, workspaces, a registry install (no network), Windows.

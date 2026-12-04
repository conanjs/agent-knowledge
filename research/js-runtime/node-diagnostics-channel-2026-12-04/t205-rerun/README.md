# T-205 re-run: heap limits inside a 128 MiB container, and which child_process APIs publish (2026-12-04)

**What.** Two checks with the original lab's image:
1. The `oom.js` case of `../run-oom-container.sh` under `--memory=128m --memory-swap=128m`, with `--max-old-space-size` set to 64, 96, 112 and 120 MiB, then 122, 124, 126, 128, 160, 192 and 256 MiB to find where reports stop. Each run: report written or not, exit code, `OOMKilled`.
2. `cases/cp-channels.js`: subscribe to the `child_process` diagnostics channels, call `spawn`, `exec`, `execFile`, `fork`, `spawnSync`, `execSync` and `execFileSync`, and log what each call published.

**Why.** T-205 (tracker item, follow-up of T-202):
- `knowledge/js-runtime/node-diagnostics-channel-and-reports.md` Step 6 and the second Takeaway read as if any heap limit below the container limit is enough; only 64 MiB in a 128 MiB container had been measured (m04 in `../out/linux-24.22.1-mem128m/results.txt`). The deep dive's "has to sit below the container limit" in §3 says the same.
- `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` §5: "that `exec`, `execFile` and `fork` publish it too is inferred from their being built on `spawn`, not measured" (⚠️ unverified). The original case d04 (`../cases/other-builtins.js`) ran only `spawnSync` and `spawn`.

**How.**
- `run-heap.sh <run> <MiB>...` runs each heap limit as `../t200-rerun/run-oom.sh` ran m03 and m02: the original lab folder mounted at `/lab`, working directory `/lab/cases`, `oom.js` with `--report-on-fatalerror --report-exclude-env --report-exclude-network`, the report directory `/lab/t205-rerun/out/reports-<case>`, a named container `t205-<case>` without `--rm`, `--network none`. After each run it saves the `docker run` output (unfiltered), `docker inspect` (`OOMKilled` and exit code, the State JSON, the memory and network settings), `docker logs`, and the report folder listing with a summary of each report (its `constrained_memory` read as text, so the 64-bit value is exact).
- `run-cp.sh` runs `cases/cp-channels.js` in the image (container `t205-cp`, removed by the script) and with the host's Node.js. The case subscribes to the two channels that `lib/internal/child_process.js` creates at v24.22.1 (`child_process`, and the tracing channel `child_process.spawn` with all five of its events) and, as a negative control, to `tracing:child_process.exec:start`, `tracing:child_process.execFile:start` and `tracing:child_process.fork:start`, which no source creates. Each message is logged with the step that caused it, its fields, `process.spawnfile`, and the JavaScript frames between the subscriber and the script. Each child is awaited before the next call. The source reading behind the channel list is in `research/_audit/t201-sources-2026-12-04/t205/` (`node-internal-child_process.txt`, `node-child_process.txt`, `node-doc-diagnostics_channel-child_process.txt`).
- `rm-containers.sh` removes the kept `t205-h*` containers after the outputs are committed.

**Versions.**
- Image: `node:24.22.1-bookworm-slim`, local, ID `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`), the original lab's digest; Node.js v24.22.1 (`out/smoke.txt:2`, `:6`).
- Docker Desktop: server and client 29.9.2, linux/amd64, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2, cgroup v2 (`out/smoke.txt:3–4`).
- Host: Windows 11 Pro 10.0.26300 x64, Git Bash; host Node.js v24.22.1 (`out/smoke.txt:10`, `out/cp-win.txt:3`).
- Nothing was downloaded.

**Estimate** (written before the main run). The smoke step took seconds. Each heap case should end within a minute, as the T-202 cases did; four heap limits plus the child_process case: under 10 minutes.

**Commands** (2026-12-04, from this folder, Git Bash):

```bash
./smoke.sh > out/smoke.txt 2>&1
./run-heap.sh r1 64 96 112 120      # the four limits of the brief: all four wrote a report
./run-heap.sh r1 128 160 192 256    # above 120, to find where reports stop
./run-heap.sh r1 122 124 126        # between 120 and 128
./run-heap.sh r2 64 96 112 120 122 124 126 128   # a second run of each limit up to 128
./run-cp.sh                         # first version: the Windows half failed (below); out/cp-linux.txt kept
./run-cp.sh win                     # the Windows half again, from a copy of cases/ outside the repo
./rm-containers.sh                  # after the outputs were committed (commit 2eab94b); it removed the 19 t205-h* containers
```

## Results

### Heap limit inside `--memory=128m --memory-swap=128m`

One row per heap limit; every value is from `out/<case>.*` (`<case>` = `h<MiB>-<run>`). "V8 limit" is the report's `javascriptHeap.memoryLimit`.

| `--max-old-space-size` | Runs | `docker run` exit | `OOMKilled ExitCode` | Node.js output | Reports | V8 limit (bytes) |
|---|---|---|---|---|---|---|
| 64 | r1, r2 | 139 (`h064-r1.run.txt:29`, `h064-r2.run.txt:29`) | `false 139` (each `.inspect-oomkilled-exitcode.txt:1`) | `FATAL ERROR: Reached heap limit …` (`.run.txt:8`), `Writing Node.js report …` (`:10`) | 1 each (`.reports.txt:1`) | 70254592 (`.reports.txt:7`) |
| 96 | r1, r2 | 139 (`h096-r1.run.txt:24`, `h096-r2.run.txt:24`) | `false 139` | `FATAL ERROR: Ineffective mark-compacts near heap limit …` (`:8`), `Writing Node.js report …` (`:10`) | 1 each | 103809024 |
| 112 | r1, r2 | 139 (`h112-r1.run.txt:25`, `h112-r2.run.txt:29`) | `false 139` | r1 `FATAL ERROR: Ineffective mark-compacts near heap limit …` (`:9`), r2 `FATAL ERROR: Reached heap limit …` (`:8`); `Writing Node.js report …` (r1 `:11`, r2 `:10`) | 1 each | 120586240 |
| 120 | r1, r2 | 139 (`h120-r1.run.txt:29`, `h120-r2.run.txt:30`) | `false 139` | `FATAL ERROR: Reached heap limit …` (r1 `:8`, r2 `:9`), `Writing Node.js report …` (r1 `:10`, r2 `:11`) | 1 each | 128974848 |
| 122 | r1, r2 | 137 (`h122-r1.run.txt:3`, `h122-r2.run.txt:3`) | `true 137` | none (`.docker-logs.txt:2`, `lines: 0`) | 0 (`.reports.txt:1`) | — |
| 124 | r1, r2 | 137 (`.run.txt:3`) | `true 137` | none | 0 | — |
| 126 | r1, r2 | 137 (`.run.txt:3`) | `true 137` | none | 0 | — |
| 128 | r1, r2 | 137 (`.run.txt:3`) | `true 137` | none | 0 | — |
| 160 | r1 | 137 (`.run.txt:3`) | `true 137` | none | 0 | — |
| 192 | r1 | 137 (`.run.txt:3`) | `true 137` | none | 0 | — |
| 256 | r1 | 137 (`.run.txt:3`) | `true 137` | none | 0 | — |

- Both `FATAL ERROR` forms end in `Allocation failed - JavaScript heap out of memory` (5 runs `Reached heap limit`, 3 runs `Ineffective mark-compacts near heap limit`: both 96 MiB runs and 112 MiB r1). Every report has `event` `Allocation failed - JavaScript heap out of memory`, `trigger` `OOMError` and `constrained_memory` `134217728` (`out/h*-r*.reports.txt:7`).
- Every container had `Memory` and `MemorySwap` 134217728, network `none`, `AutoRemove false` (`out/<case>.inspect-hostconfig.txt:1`).
- So, for this script in this image: a report was written with heap limits up to 120 MiB, and none from 122 MiB up, in every run (2 of 2 at each limit from 64 to 128 MiB, 1 of 1 above). The step between 120 and 122 MiB is the edge measured for `oom.js` only; an application with more memory outside the V8 heap (buffers, native modules, threads) was not measured.
- The exit code after a written report was 139 in every case, as in the original m04 run. The lab did not look into why the process ends with that code after `Node.js report completed`.
- The reports' `resourceUsage.rss` values (108032000 to 167694336 bytes) are in the summaries but not interpreted here: at 96, 112 and 120 MiB they are above the 134217728-byte limit, and this lab did not check how the kernel counts the container's memory.

### child_process channels

Linux (`out/cp-linux.txt`) and Windows (`out/cp-win.txt`) gave the same events:

| Call | Messages | Lines (same in both files) |
|---|---|---|
| `spawn(node, …)` | `child_process` `{process}`, `tracing:child_process.spawn:start` `{process,options}`, `tracing:child_process.spawn:end` `{process}` | 5–7 |
| `exec('"node" -e 0')` | the same three; `spawnfile` `/bin/sh` (Windows: `C:\WINDOWS\system32\cmd.exe`); frames `new ChildProcess < spawn < Object.execFile < Object.exec` | 10–12 |
| `execFile(node, …)` | the same three; frames `… < spawn < Object.execFile` | 15–17 |
| `fork('fork-child.js')` | the same three; frames `… < spawn < Object.fork` | 20–22 |
| `spawnSync`, `execSync`, `execFileSync` | none | 24–29 |

- Summary line: `messages per step: {"spawn":3,"exec":3,"execFile":3,"fork":3}` (`out/cp-linux.txt:30`, `out/cp-win.txt:30`). The negative-control channels and `spawn:error`, `:asyncStart` and `:asyncEnd` received nothing.
- So `exec`, `execFile` and `fork` publish the same `child_process` and `tracing:child_process.spawn:*` messages as `spawn`, from inside `spawn` (the frames); the synchronous variants publish none. No channel of their own exists: the v24.22.1 source creates only these two (`node-internal-child_process.txt`, lines 67–69).

## Files

| File | Content |
|---|---|
| `smoke.sh`, `out/smoke.txt` | Smoke step: image ID and digest, Docker and kernel versions, `v24.22.1` in a named container with the limits, `false 0 \| 134217728 134217728 none false`, host Node.js version |
| `run-heap.sh` | The heap runs and their captures |
| `out/h<MiB>-<run>.run.txt` | The command and its full output, then the `docker run` exit code |
| `out/h<MiB>-<run>.inspect-oomkilled-exitcode.txt` | `docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}'` |
| `out/h<MiB>-<run>.inspect-state.json` | `docker inspect -f '{{json .State}}'` |
| `out/h<MiB>-<run>.inspect-hostconfig.txt` | Memory, memory swap, network mode, AutoRemove |
| `out/h<MiB>-<run>.docker-logs.txt` | `docker logs` of the kept container and its line count |
| `out/h<MiB>-<run>.reports.txt` | Report count, folder listing, one summary line per report |
| `out/reports-h<MiB>-<run>/` | The report files (folders without a report are empty and not kept by git) |
| `cases/cp-channels.js`, `cases/fork-child.js` | The child_process case and the child it forks |
| `run-cp.sh`, `out/cp-linux.txt`, `out/cp-win.txt` | The child_process runs |
| `out/superseded/cp-win-esm/cp-win.txt` | The first Windows run of `cp-channels.js`, from `cases/` inside the repo: the repo's `package.json` has `"type": "module"`, so Node.js loaded the file as an ES module and stopped at `require is not defined in ES module scope` (exit 1). Superseded by `out/cp-win.txt`, run from a copy outside the repo, as `../run-lab.mjs` copies its cases to a work folder |
| `rm-containers.sh` | Removes the `t205-*` containers |

# T-202 re-run: was exit 137 the kernel's out-of-memory killer? (2026-12-04)

**What.** The m03 case of `../run-oom-container.sh` again (and m02, see Why), in named containers without `--rm`, so that `docker inspect` can read `State.OOMKilled` after the process exits.

**Why.** T-202 (tracker item, follow-up of T-200). The original run recorded only `exit: 137`. The text "(137 = SIGKILL from the kernel OOM killer)" on that line of `../out/linux-24.22.1-mem128m/results.txt` is the script's own `echo`, not a measurement. Six places in the docs read exit 137 as a kernel OOM kill:
- `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` :17, :133 (⚠️ before this run) and :161, and :168, which the review found later;
- `knowledge/js-runtime/node-diagnostics-channel-and-reports.md` :17, :49 and :71.

The coordinator named m03 (`--max-old-space-size=512`). m02 (no heap flag, so the default 259 MiB heap limit) was added because :17 and :49 of the how-to and :17 of the deep dive describe that default case. It uses the same local image, so nothing is downloaded.

**How.** `run-oom.sh` runs each case as `run-oom-container.sh` does: `--network none --memory=128m --memory-swap=128m`, the original lab folder mounted at `/lab`, working directory `/lab/cases`, and `oom.js` with `--report-on-fatalerror --report-exclude-env --report-exclude-network`. Only the report directory differs: `/lab/t200-rerun/out/reports-<case>`. Two other changes: the containers are named (`t202-m03`, `t202-m02`) and have no `--rm`. The node output is kept unfiltered (the original dropped the native stack lines with `grep -v`). After each run the script saves `docker inspect` output: `{{.State.OOMKilled}} {{.State.ExitCode}}`, the full `{{json .State}}`, and the memory, swap, network and auto-remove settings. It also lists the report folder. `capture-logs.sh` saves `docker logs` of each kept container. `rm-containers.sh` removes the containers once the outputs are committed.

**Versions.**
- Image: `node:24.22.1-bookworm-slim`, local, ID `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`). This is the original lab's digest. Node.js v24.22.1.
- Docker Desktop: server and client 29.9.2, linux/amd64, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2, cgroup v2.
- Host: Windows 11 Pro 10.0.26300 x64, Git Bash.

**Estimate** (written before the main run). The smoke step took seconds. Each OOM case should end within a minute: the original m02 and m03 ran inside one short script. Total under 5 minutes.

**Commands.**

```bash
./smoke.sh > out/smoke.txt 2>&1   # named container, limits applied, AutoRemove false; removed at the end
./run-oom.sh                      # out/m03.*, out/m02.*; containers kept
./capture-logs.sh                 # out/<case>.docker-logs.txt (run by hand at the time; the script was added afterwards with the same commands)
./rm-containers.sh > out/rm-containers.txt 2>&1   # after the outputs are committed
```

## Results

Run on 2026-12-04, from 09:36:23 to 09:36:26 UTC, one run per case:

| Case | Heap flag | `docker run` exit | `OOMKilled ExitCode` | Node.js output | Reports |
|---|---|---|---|---|---|
| m03 | `--max-old-space-size=512` | 137 (`out/m03.run.txt:3`) | `true 137` (`out/m03.inspect-oomkilled-exitcode.txt:1`) | none: no heap OOM message, no `FATAL ERROR` (`out/m03.run.txt` has only the header, the command and the exit line; `out/m03.docker-logs.txt:2`, `lines: 0`) | 0 (`out/m03.reports.txt:1`) |
| m02 | none (default heap limit, 259 MiB in the original run) | 137 (`out/m02.run.txt:3`) | `true 137` (`out/m02.inspect-oomkilled-exitcode.txt:1`) | none (`out/m02.docker-logs.txt:2`, `lines: 0`) | 0 (`out/m02.reports.txt:1`) |

- The full State JSON (`out/<case>.inspect-state.json:1`) has `"OOMKilled":true`, `"ExitCode":137` and `"Error":""` for both cases.
- Both containers had `Memory` and `MemorySwap` 134217728, network `none` and `AutoRemove false` (`out/<case>.inspect-hostconfig.txt:1`).
- So exit 137 in both cases was the kernel's out-of-memory kill of the container's process, which Docker records as `OOMKilled`. That reading of the flag comes from two sources, not from this run: the Docker docs say that by default an out-of-memory error makes the kernel kill processes in the container, and the daemon sets `State.OOMKilled` when the runtime reports an OOM event (`research/_audit/t201-sources-2026-12-04/t202/docker-docs-resource-constraints.txt`, `moby-daemon-monitor.txt`). V8 never reached its own heap limit, and so it printed nothing.
- The empty `out/reports-m03/` and `out/reports-m02/` folders are not kept by git; `out/<case>.reports.txt` records the listing.

The containers were removed with `rm-containers.sh` after this commit.

## Files

| File | Content |
|---|---|
| `smoke.sh`, `out/smoke.txt` | Smoke step: versions, `v24.22.1`, exit 0, `OOMKilled false`, limits `134217728 134217728 none false` |
| `run-oom.sh` | The m03 and m02 runs and their `docker inspect` captures |
| `out/m03.run.txt`, `out/m02.run.txt` | The command and its full output (none from node), then the `docker run` exit code |
| `out/<case>.inspect-oomkilled-exitcode.txt` | `docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}'` |
| `out/<case>.inspect-state.json` | `docker inspect -f '{{json .State}}'` |
| `out/<case>.inspect-hostconfig.txt` | Memory, memory swap, network mode, AutoRemove |
| `out/<case>.reports.txt` | Report count and folder listing |
| `capture-logs.sh`, `out/<case>.docker-logs.txt` | `docker logs` of the kept container (empty) |
| `rm-containers.sh`, `out/rm-containers.txt` | Removes `t202-m03` and `t202-m02`; the output lists both names (run after commit `c87d453`). The smoke container `t202-smoke` was removed by `smoke.sh` itself |

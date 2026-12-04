# diagnostics_channel, TracingChannel and diagnostic report lab (2026-12-04)

Scripts, raw outputs and report files behind `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` and `knowledge/js-runtime/node-diagnostics-channel-and-reports.md` (`[^lab]`). Behaviour checks only: nothing is timed (the GC lines in the OOM outputs are Node.js's own messages).

## Versions and environments

| Label | Where | Node.js |
|---|---|---|
| `win-24.22.1` | Windows 11 Pro 10.0.26300 x64, native, 34136264704 bytes of memory | v24.22.1 (V8 13.6.233.17-node.58, libuv 1.52.1, undici 7.30.1) |
| `linux-24.22.1` | `node:24.22.1-bookworm-slim` (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`, linux/amd64), Docker Desktop 29.9.2 on WSL2 (16658464768 bytes visible), `--network none`, no memory limit | v24.22.1 from the image |
| `linux-24.22.1-mem128m` | Same image, `--memory=128m --memory-swap=128m` | Same |

Not run: Node.js 26.x (by instruction; its differences come from its docs).

## How to run

```bash
node run-lab.mjs win-24.22.1
docker run --rm --network none -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim node run-lab.mjs linux-24.22.1 --work /tmp/work   # Git Bash; use $(pwd) elsewhere
./run-oom-container.sh   # bash; writes out/linux-24.22.1-mem128m/
```

- `run-lab.mjs` copies `cases/` to a work folder, runs each case with the binary that runs it, writes `out/<label>/results.txt`, and copies each report to `out/<label>/reports/<case>.json` (work folder replaced by `<WORK>`). Its report summaries parse the JSON, so a 64-bit `constrained_memory` shows rounded there; the copied report files keep the exact digits.
- `run-oom-container.sh` runs four cases in a 128 MiB container; its report goes to `out/linux-24.22.1-mem128m/reports/`. The m03 run wrote no report (its empty folder is not kept by git).
- Note added on 2026-12-04 (T-202): the "(137 = SIGKILL from the kernel OOM killer)" text on the m03 exit line of `out/linux-24.22.1-mem128m/results.txt` is the script's own `echo` (`run-oom-container.sh:30`), not a measurement; the run recorded only the exit code. The re-run in `t200-rerun/` measured it, in containers kept for `docker inspect`: m03 and m02 both gave `OOMKilled` `true` and exit code 137 (`t200-rerun/out/m03.inspect-oomkilled-exitcode.txt:1`, `t200-rerun/out/m02.inspect-oomkilled-exitcode.txt:1`). The old outputs are unchanged.
- Report files were written with `--report-exclude-env --report-exclude-network` except d07, which wrote none. `header.host` in the Windows reports is the lab machine's name.

## Cases

| Case | Checks |
|---|---|
| d01 | Built-in `http.*`, `net.*` and `undici:*` channels for one `http.get` and one `fetch` to a local server |
| d02 | `TracingChannel` event order for `tracePromise` (resolve, reject, non-promise), `traceSync`, `traceCallback`; `bindStore` with `AsyncLocalStorage` |
| d03 | Subscribing after a trace starts; only `asyncEnd` subscribed; publishing with no subscriber; a subscriber that throws |
| d04 | `child_process` (`spawnSync` and `spawn`), `worker_threads`, `tracing:module.require:*` and `tracing:module.import:*` |
| d05 | `--report-uncaught-exception` with an open TCP server and a timer |
| d06 | `--report-on-fatalerror` with `--max-old-space-size=32` |
| d07 | An uncaught exception with only `--report-on-fatalerror` |
| d08 | `process.report.getReport()` fields and `process.report` settings |
| d09 | `--report-on-signal` and `kill -USR2` (Linux only) |
| m01–m04 | In a 128 MiB container: the default heap limit, OOM without a heap flag, with `--max-old-space-size=512`, with `--max-old-space-size=64` |

## Times

The `run at` lines are UTC: 2026-12-03 18:13 UTC is 2026-12-04 01:13 on the lab machine (SE Asia Standard Time, UTC+7). Report file names carry local time on Windows and UTC in the containers.

# Why pointer compression slows some cases on x64 (T-152; 2026-12-03)

From `D:\Company\labs-windows\js\out\t152\`, copied byte for byte on 2026-12-03 (see `../README.md`).

Runs: 2026-12-03, 09:20 to 11:55 UTC (16:20 to 18:55 UTC+7; `run-log.csv` gives local times), natively on Linux x64 in WSL 2 (Ubuntu 24.04) on the Windows laptop, driven from Windows by `t152-run.ps1`. Builds: E9c, the official `node-v24.22.3-linux-x64` (pointer compression off), and E9n, the unofficial `node-v24.22.3-linux-x64-pointer-compression` (pointer compression on, 31-bit small integers), both V8 13.6.233.17-node.63. Each job waits until the CPU load is below 20 % (`-MaxCpu`). The scripts are in this folder as plain files; the dates on `scripts/` (2026-12-02) are those of the matrix copies they started from.

Backs: `[^lab-t152]` in `knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md` (§6.5), `v8-object-and-value-representation-deep-dive.md`, `knowledge/performance/code-review/problem-classes-javascript-engine.md`, and the `knowledge/javascript/best-practices/` notes `functions-and-optimization.md`, `objects-and-shapes.md`, `strings-and-collections.md`.

| Path | What it is |
|---|---|
| `t152-run.ps1` | The runner: one job per line of a jobs file (`label|build|arguments`), run in `~/t152` in WSL; writes `runs\<label>.txt` and one line per job in `run-log.csv` |
| `scripts/` | The case scripts (`setproto.mjs`, `protect.mjs`, `access.mjs`, `loops-var.mjs`, `odd.mjs`, the `*-one.mjs` single-case variants, `ctl.mjs` controls, `ticks.mjs`) and `funcs.sh` (static look at the hottest V8 C++ functions with `nm` and `objdump`) |
| `rederive.mjs` | Re-derives every number the docs quote from the raw files; its output is `rederive.txt` |
| `perf/counters.py` | A minimal `perf stat`: hardware and software counters through `perf_event_open` (user space only) |
| `perf/annotate.mjs`, `perf/compare.mjs`, `perf/counters-summary.mjs` | Instruction-level attribution of V8 `--prof` ticks inside the node binary, E9n minus E9c, and per-object counter deltas |

| Path in `out.tar.gz` (381 files, 70.5 MB unpacked; unpack in this folder) | What it is |
|---|---|
| `jobs-smoke.txt`, `jobs-1-repro.txt`, `jobs-2a-prof.txt`, `jobs-2b-variants.txt`, `perf/jobs-a2-smoke.txt`, `perf/jobs-a2.txt` | The jobs files of each phase: smoke, 1 reproduction (3 runs per build), 2a tick profiles, 2b variants and controls, A2 counters and 250-microsecond profiles |
| `runs/` (184 files), `run-log.csv`, `phase1-console.log`, `phase2a-console.log`, `phase2b-console.log` | Phases 1, 2a and 2b: one output per job, the run log and the console logs |
| `prof/` (55 files) | V8 tick profiles (`--prof`, 1 ms sampling; `prof-<case>-<build>.log`) with their processed output (`.prof.txt`, `.prof.err`), tick summaries (`.ticks.txt`) and `categories.txt` |
| `perf/runs/` (56 files), `perf/prof/` (18 files), `perf/ann/` (27 files), `perf/counters-summary.txt`, `perf/a2-console.log` | Phase A2: counter runs, 250-microsecond tick profiles, `annotate.mjs` and `compare.mjs` outputs |
| `dis/` (24 files) | `objdump` disassembly of the 12 hottest V8 C++ functions in each build (`dis-c-*`, `dis-n-*`) |
| `funcs.txt` | `funcs.sh`'s table: size, instruction count and thread-local cage-base reads of each of those functions |
| `build-facts.txt`, `cfg-c.json`, `cfg-n.json` | The `.comment` sections (compiler versions), TLS symbols and `process.config` of the two builds |
| `rederive.txt` | The re-derived numbers |

How to re-run: install the two Linux x64 builds in WSL with `../tools/wsl-get-node.sh`, then from this folder `.\t152-run.ps1 -Jobs jobs-1-repro.txt -Sync` (and the other jobs files; `-OutDir perf\runs` for phase A2, `-Fetch` to copy the profiles back).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `nm-c.txt`, `nm-n.txt`: the `nm` symbol dumps of the two node binaries that `funcs.sh` and `compare.mjs` read | Large regenerable artifacts; they stayed in `~/t152` in WSL and were never in the lab folder | `nm -C -n -S --defined-only <node> > nm-c.txt` (E9c) and `> nm-n.txt` (E9n) |
| The two node builds (`~/node-lab/`, `~/node-pc/` in WSL) | Downloaded runtimes | `../tools/wsl-get-node.sh` |

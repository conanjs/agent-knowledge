# Lab: G1 vs ZGC pauses on Temurin 25 (T-65)

Status: **prepared, smoke only.** The timed runs (`sh run-gc.sh main`) have not run: they wait for a quiet machine. Nothing in `out/smoke*` is a result; the smoke runs shared the machine with other labs and exist only to prove that the scripts run and the logs parse.

Date: 2026-12-04 (local, UTC+7; smoke 2026-12-04 00:56–01:01 UTC). Host: Windows 11 Pro, Docker Desktop (engine 29.9.2, linux/amd64, WSL 2 kernel `6.18.58.1-microsoft-standard-WSL2`).

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2, digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk | Already local. Nothing else downloaded. |

## Design

| Item | Value | Why |
|---|---|---|
| Container | `--cpus=2 --memory=2g --memory-swap=2g`, one container per run, named `j2-gc-<run>`, `--rm` | fixed CPU and memory; inside it `nproc` = 2, `cpu.max` = `200000 100000`, `memory.max` = 2147483648 (`out/smoke/smoke-g1/env.txt` lines 2–4) |
| Heap, both collectors | `-Xms1g -Xmx1g -XX:+AlwaysPreTouch` | the same heap for both; fixed size and pre-touched so heap growth and page faults are not measured (the ZGC guide suggests the same for low latency) |
| Collectors | `-XX:+UseG1GC`, `-XX:+UseZGC`; all other GC options default | G1 got `MaxGCPauseMillis=200`, `ParallelGCThreads=2`, `ConcGCThreads=1` (`flags.txt`) |
| Workload (`GcLoad.java`) | 300 MB live set of 1 KiB arrays; 400 MB/s allocation in 10 ms slices from 2 threads; 1 allocation in 10 replaces a live-set slot (old objects die), 9 are short-lived 64–2048 B arrays | a **fixed rate**, so both collectors get the same work and CPU time is comparable; "late slices" counts when a thread fell behind |
| Hiccup thread | parks 1 ms in a loop and records how late it woke | what an application thread saw, pauses and CPU contention included |
| Logging | `-Xlog:gc*,safepoint:file=<run>/gc.log:uptime,level,tags:filecount=0` | the collector's own pause lines and the safepoint lines for both |
| CPU | process CPU (`OperatingSystemMXBean`), per-thread CPU from `/proc/self/task/*/stat` grouped by thread name (`threads-cpu.txt`), worker threads' own CPU (`ThreadMXBean`), `sun.threads.total_gc_cpu_time` (`jcmd PerfCounter.print`), cgroup `cpu.stat` before and after | `-Xlog:gc+cpu` is printed by G1 only, and the hsperf GC CPU counter read 0 under ZGC in every smoke (see below), so GC CPU comes from thread names |
| Also recorded | transparent huge pages settings (`env.txt`), `java -version`, chosen flags (`flags.txt`) | the ZGC guide says to check huge-page settings when comparing collectors |

## Plan for the timed run (stage 2)

1 heap size × 2 collectors × 3 repeats, alternating G1, ZGC, G1, ZGC, G1, ZGC; 60 s of load each.

**Estimate:** each 20 s smoke container took 22–24 s from start to end (`out/smoke/driver.txt`), so a 60 s run takes about 63–65 s; 6 runs ≈ 6.5 minutes, plus a few seconds of parsing. Total about 7 minutes.

**Before starting:** `docker ps` must be empty (the driver checks and stops otherwise, and records it in `out/main/host.txt`). Report per collector the median across the 3 repeats (`out/main/summary.md`, "Median across runs").

```sh
cd research/java/gc-pauses-2026-12-04
sh run-gc.sh main      # writes out/main/<r1-g1|r1-zgc|…>/ and out/main/summary.md, summary.csv
```

## Files

- `GcLoad.java`: the workload (above).
- `in-container.sh`: one run inside the container: `env.txt`, `flags.txt`, `javac.txt`, `cgroup-cpu-before.txt`, `gc.log`, `stdout.txt`, `threads-cpu.txt`, `perfcounters.txt`, `cgroup-cpu-after.txt`.
- `run-gc.sh`: host driver, `smoke` (G1 then ZGC, 20 s) or `main` (the plan above); writes `out/<mode>/host.txt` and `driver.txt`, then runs the parser.
- `parse_gc.py`: per-run and per-collector-median tables (`summary.md`, `summary.csv`): GC-logged pauses (count, sum, p50, p99, max, max after 10 s), GC safepoints (count, p50, p99, max of "Total"), longest time to reach a safepoint, G1 evacuation failures and Full GCs, ZGC allocation stalls, allocated MB, late slices, hiccup p50/p99/p99.9/max, CPU figures. Percentiles are nearest-rank. Python 3.13 standard library, run on the host.
- `sources.md`: the official pages read for the deep dive.

## Smoke runs (not results)

| Folder | What changed | What it proved |
|---|---|---|
| `out/smoke-1-before-thread-cpu/` | first smoke; GC CPU only from the hsperf counter | logs parse; `sun.threads.total_gc_cpu_time=0` under ZGC (`smoke-zgc/perfcounters.txt` line 148) but non-zero under G1 (`smoke-g1/perfcounters.txt` line 191) |
| `out/smoke-2-before-workload-cpu/` | adds `threads-cpu.txt` | GC thread CPU now non-zero for ZGC; the worker threads had exited before `/proc/self/task` was read, so workload CPU was missing |
| `out/smoke/` | adds the workers' own CPU (`workloadThreadsCpuMs`) | every column of `summary.md` filled for both collectors, exit 0 |

A third attempt between smoke 2 and the final smoke failed to compile (a newline escaped wrongly when `GcLoad.java` was edited) and produced no GC data; its folder was deleted and the run repeated as `out/smoke/`.

Parsing checks that do not depend on timing, from `out/smoke/`:
- ZGC: 20 cycles whose pause lines start with `y:` and 6 with `Y:`/`O:` in `gc.log`; the MXBeans reported `ZGC Minor Pauses count=60` (20 × 3) and `ZGC Major Pauses count=30` (6 × 5) (`smoke-zgc/stdout.txt` lines 10, 12; `summary.md` "Pause types").
- G1 and ZGC: one safepoint line per GC-logged pause in this smoke (27 and 27, 90 and 90 in `summary.md`). Smoke 2 had 34 G1 pause lines and 33 G1 safepoints: its Full GC `GC(30)` ran inside the same safepoint as the evacuation-failure young pause `GC(28)` (`out/smoke-2-before-workload-cpu/smoke-g1/gc.log` lines 478, 491, 517, 519), so the parser counts pauses and safepoints separately.
- G1 printed `gc,cpu` lines (27); ZGC printed none (`grep -c gc,cpu`).
- ZGC used 1 worker for each generation on 2 CPUs (`smoke-zgc/gc.log` lines 20–21); G1 used `2 workers of 2` (`smoke-g1/gc.log` line 28).

The smoke numbers (pause times, hiccups, CPU) are in the summaries for completeness and must not be quoted as results.

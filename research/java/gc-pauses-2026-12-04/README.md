# Lab: G1 vs ZGC pauses on Temurin 25 (T-65)

Status: **timed runs done** (2026-12-04 01:05–01:19 UTC, on a quiet machine: the other labs had finished and `docker ps` was empty before each set; `out/main/host.txt` and `out/main-200/host.txt` lines 2–3). Set 3 (heap 2 GiB) ran later the same day, 03:40:55Z to 03:47:17Z, also with `docker ps` empty before it; V had said no other heavy work would start during it (`out/main-2g/host.txt` lines 2–3, `driver.txt`). The smoke runs (`out/smoke*`) shared the machine with other labs and are not results.

Corrected on 2026-12-04: this README first said "prepared, smoke only" (true at commit `d166f30`); the timed sets below ran afterwards.

Date: 2026-12-04 (local, UTC+7; smoke 2026-12-04 00:56–01:01 UTC). Host: Windows 11 Pro, Docker Desktop (engine 29.9.2, linux/amd64, WSL 2 kernel `6.18.58.1-microsoft-standard-WSL2`).

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2, digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk | Already local. Nothing else downloaded. |

## Design

| Item | Value | Why |
|---|---|---|
| Container | `--cpus=2 --memory=2g --memory-swap=2g`, one container per run, named `j2-gc-<run>`, `--rm` | fixed CPU and memory; inside it `nproc` = 2, `cpu.max` = `200000 100000`, `memory.max` = 2147483648 (`out/smoke/smoke-g1/env.txt` lines 2–4). Set 3: `--memory=3g --memory-swap=3g`, `memory.max` = 3221225472, containers `j3-gc-<run>` (`out/main-2g/r1-g1/env.txt` line 4) |
| Heap, both collectors | `-Xms1g -Xmx1g -XX:+AlwaysPreTouch`; set 3: `-Xms2g -Xmx2g -XX:+AlwaysPreTouch` | the same heap for both; fixed size and pre-touched so heap growth and page faults are not measured (the ZGC guide suggests the same for low latency) |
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

## Timed runs (results)

| Set | Command | Configuration | Folder | Wall time (first start to last end) |
|---|---|---|---|---|
| 1 (planned) | `sh run-gc.sh main` | 400 MB/s, 300 MB live set, 1 GB heap, 2 CPUs | `out/main/` | 01:05:23Z to 01:11:42Z (`driver.txt`) |
| 2 (second configuration) | `sh run-gc.sh main-200` | 200 MB/s, everything else the same | `out/main-200/` | 01:12:19Z to 01:18:36Z |
| 3 (third configuration) | `sh run-gc.sh main-2g` | 400 MB/s, 300 MB live set, **2 GiB heap**, 2 CPUs, `--memory=3g` | `out/main-2g/` | 03:40:55Z to 03:47:17Z |

Why set 2: in set 1 every G1 run still had evacuation failures (26–27) and Full GCs (6–7), as in the smokes (`out/main/summary.md` lines 23–24). The coordinator asked for one extra set at half the allocation rate, live set unchanged. In set 2 G1 still had 11–13 evacuation failures and 1–2 Full GCs per run (`out/main-200/summary.md` lines 23–24), so the halved rate did not reach a regime without them; no further set was run (budget: about 15 minutes of runs). For set 2, `in-container.sh` gained an optional 4th argument (allocation MB/s, default 400) and `run-gc.sh` the mode `main-200`; set 1 ran before that change with the hard-coded 400, which the default reproduces.

### Set 3: heap 2 GiB (a G1 without evacuation failures?)

Why: in sets 1 and 2 every G1 run had evacuation failures and Full GCs, so they compare ZGC only with an overloaded G1. V asked for one more set with a larger heap, one of the remedies the G1 tuning guide names, everything else as in set 1 (400 MB/s, 300 MB live set, 2 CPUs).

Changes to the scripts (the defaults reproduce sets 1 and 2):
- `in-container.sh` takes an optional 5th argument, the heap size (default `1g`, giving `-Xms1g -Xmx1g -XX:+AlwaysPreTouch`), and now also writes `cgroup-memory-after.txt` (`memory.max`, `memory.peak`, `memory.events`) after the run.
- `run-gc.sh` has the modes `smoke-2g` (20 s per collector) and `main-2g` (3 alternating repeats × 60 s), both with heap `2g` at 400 MB/s and the container limit `--memory=3g --memory-swap=3g` (3,221,225,472 bytes). The limit is the heap plus the same 1 GiB of room for everything outside the heap that the 1 GiB-heap sets had under `--memory=2g`. Containers of all modes are now named `j3-gc-<run>`; sets 1 and 2 ran as `j2-gc-<run>`.

Smoke (`out/smoke-2g/`, 2026-12-04 03:38:45Z to 03:39:40Z, `docker ps` empty before it, `host.txt` lines 2–3): both runs exited 0; `memory.max=3221225472` and peak use 2,406,649,856 bytes (G1) and 2,315,902,976 bytes (ZGC), no OOM event (`smoke-*/cgroup-memory-after.txt` lines 1–8). G1 log: 0 lines with `Evacuation Failure`, 0 with `Pause Full` (`grep -c`), so the timed set went ahead. Caveat: the 20 s G1 smoke had only 10 young pauses and no concurrent cycle (no `Remark`, `Cleanup` or `Mixed` line); the old generation had grown to 758M of 2048M by `GC(9)` at 18.8 s (`smoke-g1/gc.log` line 174), so only the 60 s runs show whether marking keeps up.

**Estimate for `main-2g`:** the two smoke containers took 31 s and 24 s for 20 s of load (`out/smoke-2g/driver.txt`), so 6 × 60 s runs take about 6.5–7 minutes.

```sh
sh run-gc.sh smoke-2g   # out/smoke-2g/
sh run-gc.sh main-2g    # out/main-2g/  (stops if docker ps is not empty)
```

Result (`out/main-2g/summary.md`): G1 ran clean. Every G1 run had 0 evacuation failures and 0 Full GCs (lines 23–24; `grep -c` on each `r*-g1/gc.log` gives 0 and 0), and completed one concurrent cycle (`Concurrent Start`, `Remark`, `Cleanup`, 1 `Prepare Mixed`, 5 `Mixed` pauses) with a second `Concurrent Start` at 60.0 s, the end of the run (lines 42, 44, 46; `r1-g1/gc.log` lines 264, 277, 284, 473). All 6 runs exited 0 with no OOM event; peak memory 2,258,944,000 to 2,303,188,992 bytes of 3,221,225,472 (`r*-*/cgroup-memory-after.txt` lines 1–2, `oom 0` and `oom_kill 0` on lines 6–7). Only one complete G1 old-generation cycle fits in 60 s, so longer runs are not covered. Medians are in the "Median across runs" table (line 49 on) and in `knowledge/java/g1-vs-zgc-pauses.md` §6.

Medians across the 3 repeats are in each `summary.md` under "Median across runs, per collector" (from line 49); the per-run table is lines 7–38; `summary.csv` has the same per-run values. Results are written up in `knowledge/java/g1-vs-zgc-pauses.md` §6 and `knowledge/java/g1-vs-zgc.md`.

## Files

- `GcLoad.java`: the workload (above).
- `in-container.sh`: one run inside the container: `env.txt`, `flags.txt`, `javac.txt`, `cgroup-cpu-before.txt`, `gc.log`, `stdout.txt`, `threads-cpu.txt`, `perfcounters.txt`, `cgroup-cpu-after.txt`, and (set 3 on) `cgroup-memory-after.txt`. Arguments: out-dir, collector, seconds, optional allocation MB/s (default 400), optional heap size (default `1g`).
- `run-gc.sh`: host driver, `smoke` (G1 then ZGC, 20 s), `main` (the plan above), `main-200` (the same at 200 MB/s), `smoke-2g` or `main-2g` (heap 2g, `--memory=3g`); writes `out/<mode>/host.txt` and `driver.txt`, then runs the parser.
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

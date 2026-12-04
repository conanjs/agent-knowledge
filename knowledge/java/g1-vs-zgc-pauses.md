---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "G1 and generational ZGC as in JDK 25"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/g1-vs-zgc.md, on: 2026-12-04 }
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [gc, g1, zgc, pauses, latency, unified-logging, containers, jdk-25]
---

# G1 vs ZGC pauses on JDK 25: how to read and compare them, with a measured run

## Summary
**TL;DR:** A garbage-collection pause is time when application threads are stopped so the collector can work. On JDK 25, G1 is the default on machines with at least 2 processors and 1792 MB, and aims at a soft 200 ms pause goal; ZGC, generational-only since JDK 24, does most work concurrently and documents pauses under a millisecond, at some cost in throughput. This dive explains both, shows how to read their `-Xlog:gc*` pause and safepoint lines, and compares them in a fixed-rate container lab (2 CPUs, 1 GB heap, 300 MB live set, 3 repeats of 60 s each at 400 MB/s and at 200 MB/s). ✅[^ergo][^avail][^zgc][^jep490] Medians across repeats: ZGC's longest GC-logged pause was 0.039 ms at 400 MB/s and 0.042 ms at 200 MB/s, against 94.324 ms and 91.537 ms for G1; G1 also had evacuation failures and Full GCs in every run of both configurations, ZGC none; ZGC used 14.5% and 16.8% more process CPU for the same allocated bytes. ✅[^main][^main200]

**Use this when:** choosing between G1 and ZGC for a latency-sensitive service on JDK 25, reading GC logs from either collector, or planning a fair pause comparison.

**Depth:** what a pause is and who waits for it; default selection and pause goals; ZGC's history from JDK 15 to 24; the anatomy of G1 and ZGC pause lines and of safepoint lines; the lab design (one heap size, two collectors, three alternating repeats of 60 s in a 2-CPU, 2 GB container) and what the smoke run proved about the parsing; the results of the two configurations and what they do and do not show.

**Abbreviations.** GC: garbage collection (or collector). G1: the Garbage-First collector. ZGC: the Z Garbage Collector. JDK: Java Development Kit. JVM: Java Virtual Machine. JEP: JDK Enhancement Proposal. CPU: central processing unit. p50, p99: the 50th and 99th percentile, the value that 50% or 99% of samples do not exceed; for example, with pauses of 1, 2, 3, 4 and 100 ms, p50 is 3 ms and p99 is 100 ms. THP: transparent huge pages.

## 1. What a GC pause is

**Analogy:** a shop that must be cleaned. A stop-the-world collector closes the doors, cleans, and reopens: customers (application threads) wait for the whole cleaning. A mostly concurrent collector cleans while the shop is open and closes the doors only for short moments, for example to take a head count; customers wait less, but cleaners now share the aisles (CPU) with them.

**Artifact:** one G1 pause as `-Xlog:gc` prints it (format example from the smoke run; the number is not a result):

```
[0.218s][info][gc          ] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 54M->53M(1024M) 13.923ms
```

`[0.218s]` is the time since the JVM started, `info` the level, `gc` the tag, `GC(0)` the collection number, `Pause Young (Normal)` the kind of pause, `54M->53M(1024M)` the heap used before and after and the heap size, and the last value the pause duration. ✅[^impl][^smokeg1log]

The JDK guide defines the pause time as the time the collector stops the application and recovers space, and treats pauses as the latency side of the throughput, latency and footprint trade-off. ✅[^ergo][^impl] The HotSpot JVM stops threads at a *safepoint*; with `-Xlog:safepoint` it logs, for each one, how long reaching it took and the total time the threads were stopped (§4). ✅[^smokesafepoint]

## 2. The two collectors on JDK 25

| | G1 | ZGC |
|---|---|---|
| Selected | by default on server-class machines: 2 or more processors and 1792 MB or more of memory; otherwise Serial ✅[^ergo]. Default on server configurations since JDK 9 (JEP 248) ✅[^jep248]; JEP 523 makes it the default in all environments, in JDK 27, not 25 ✅[^jep523] | only with `-XX:+UseZGC` ✅[^avail] |
| Design | generational, incremental, parallel, mostly concurrent, stop-the-world and evacuating; the expensive space reclamation happens in stop-the-world pauses ✅[^g1] | does all expensive work concurrently and stops application threads for no more than a millisecond; pauses independent of heap size ✅[^zgc] |
| Pause goal | `-XX:MaxGCPauseMillis`, a soft goal, default 200 ms for G1 ✅[^javaman][^g1]; G1 "is not a real-time collector" and meets the goal with high probability, not always ✅[^g1] | no pause goal; the main tuning knob is the maximum heap size, which must hold the live set plus headroom for allocations during a concurrent cycle ✅[^zgc] |
| Generations | young and old ✅[^g1] | generational since JDK 21 (JEP 439, opt-in), the default mode in JDK 23 (JEP 474), the only mode from JDK 24 (JEP 490: `ZGenerational` obsolete) ✅[^jep439][^jep474][^jep490][^zgc] |
| Cost named by the docs | — | "at the cost of some throughput" ✅[^avail]; needs enough CPU and memory to reclaim faster than the application allocates ✅[^jep439] |

ZGC became a product feature in JDK 15 (JEP 377). ✅[^jep377] On JDK 25 `-XX:+UseZGC` therefore always means generational ZGC.

Values the smoke run printed with `-XX:+PrintFlagsFinal` in a 2-CPU container: `MaxGCPauseMillis = 200` with G1 and `18446744073709551614` (the unset default) with ZGC; G1 chose `ParallelGCThreads = 2` and `ConcGCThreads = 1`. ✅[^smokeflags] ZGC logged `GC Workers for Old Generation: 1 (dynamic)` and `GC Workers for Young Generation: 1 (dynamic)`; G1 logged `Using 2 workers of 2 for evacuation`. ✅[^smokezgclog][^smokeg1log]

## 3. `MaxGCPauseMillis` is a hint

The `java` manual calls it "a soft goal": the JVM makes its best effort, the value does not adapt to the heap size, and the default is 200 ms for G1. ✅[^javaman] The ergonomics chapter describes how G1 uses it: it keeps a weighted average and variance of past pauses and, when they exceed the goal, adjusts the heap and other parameters, which can lower throughput. ✅[^ergo] The guide's tuning strategy states the cost: choosing a maximum pause-time goal may mean the throughput goal is not met. ✅[^ergo] The lab keeps the default goal for G1; a run with a lower goal is not part of its plan.

## 4. Reading pause lines in `-Xlog:gc*` output

`-Xlog:gc*` logs every message whose tags include `gc`, and replaces the old `-XX:+PrintGCDetails`. ✅[^impl][^javaman] The lab adds `safepoint` and writes to a file: `-Xlog:gc*,safepoint:file=gc.log:uptime,level,tags:filecount=0` (`filecount=0` turns off rotation). ✅[^javaman][^smokeenv]

**G1.** One line with the tag `gc` per pause: `Pause Young (Normal)`, `(Concurrent Start)`, `(Prepare Mixed)`, `(Mixed)`, `Pause Remark`, `Pause Cleanup`, or `Pause Full`, ending in the duration; a `gc,cpu` line follows with `User=… Sys=… Real=…`. ✅[^impl][^smokeg1log] An evacuation that ran out of space adds `(Evacuation Failure: Allocation)`; Remark and Cleanup are the two pauses that end concurrent marking. ✅[^g1][^smoke2g1log]

**ZGC.** Pause lines carry the tag `gc,phases` and a generation prefix:

```
[0.676s][info][gc,phases   ] GC(2) y: Pause Mark Start 0.008ms
[0.702s][info][gc,phases   ] GC(2) y: Pause Mark End 0.013ms
[0.716s][info][gc,phases   ] GC(2) y: Pause Relocate Start 0.011ms
```

(format example from the smoke run; the numbers are not results) ✅[^smokezgclog] In the smoke, cycles logged with `y:` had three pauses each and cycles logged with `Y:` and `O:` five (`Y: Pause Mark Start (Major)`, `Y: Pause Mark End`, `Y: Pause Relocate Start`, `O: Pause Mark End`, `O: Pause Relocate Start`); 20 `y:` cycles and 6 `Y:`/`O:` cycles matched the MXBean counts `ZGC Minor Pauses count=60` and `ZGC Major Pauses count=30`. So `y:` marks a minor (young-only) collection and `Y:`/`O:` the young and old halves of a major one. ✅[^smokezgcout][^smokesummary] ZGC printed no `gc,cpu` lines. ✅[^smokesummary]

**Safepoint lines** look the same for both collectors:

```
Safepoint "G1CollectForAllocation", Time since last: 12332893 ns, Reaching safepoint: 3300 ns, At safepoint: 14607201 ns, Leaving safepoint: 38302 ns, Total: 14648803 ns, Threads: 0 runnable, 10 total
```

`Reaching safepoint` is how long it took to stop every thread, `At safepoint` how long they stayed stopped, `Total` the sum including leaving. ✅[^smokesafepoint] The GC-logged pause and the safepoint total are different measurements: the lab reports both. One safepoint can hold more than one GC-logged pause: in smoke 2, G1's `Pause Full` `GC(30)` ran inside the same safepoint as the young pause `GC(28)` before it. ✅[^smoke2g1log]

**Pitfall:** the MXBeans round. ZGC's pause MXBeans reported `count=60 timeMs=0` and `count=30 timeMs=0`, because each pause is far below a millisecond; the logs, not `getCollectionTime()`, give pause durations. ✅[^smokezgcout]

## 5. The lab

Design, plan and commands: [lab README](../../research/java/gc-pauses-2026-12-04/README.md). In short:

| Item | Value |
|---|---|
| Container | `--cpus=2 --memory=2g --memory-swap=2g`; `nproc` 2, `cpu.max` `200000 100000` ✅[^smokeenv] |
| Heap | `-Xms1g -Xmx1g -XX:+AlwaysPreTouch` for both, as the ZGC guide suggests for low latency ✅[^zgc] |
| Workload | 300 MB live set; 400 MB/s from 2 threads in 10 ms slices; 1 in 10 allocations replaces a live object. Second configuration: the same at 200 MB/s (live set unchanged), run because G1 had evacuation failures and Full GCs at 400 MB/s ✅[^main][^main200env] |
| Measured | GC-logged pauses (count, sum, p50, p99, max), GC safepoint totals, a 1 ms hiccup thread (p50, p99, p99.9, max), allocation stalls, evacuation failures, Full GCs, late slices, process CPU, GC-thread CPU from `/proc/self/task`, cgroup CPU |
| Plan, as run | 1 heap size × 2 collectors × 3 alternating repeats (G1, ZGC, G1, ZGC, G1, ZGC) × 60 s per configuration; `docker ps` empty before each set; each set took 6 min 19 s and 6 min 17 s from the first start to the last end; medians across repeats ✅[^mainhost][^main200host] |
| THP in the container | `enabled` `[madvise]`, `shmem_enabled` `[never]` ✅[^smokeenv]; the ZGC guide says to check these settings when comparing collectors ✅[^zgc] |

**GC CPU on JDK 25:** the hsperf counter `sun.threads.total_gc_cpu_time` stayed `0` under ZGC in all three smoke runs and all six timed ZGC runs, while it was non-zero under G1 ✅[^mainperf], so the lab sums the CPU of GC threads by name instead (`GC Thread#…`, `G1 …`, `Z…`). ✅[^smokeperf]

## 6. Results

Run on 2026-12-04 between 01:05 and 01:19 UTC, with no other container running and no other lab using the machine. ✅[^mainhost][^main200host] Each figure is the median across the 3 repeats of one collector, computed per metric (so one column need not come from a single run); per-run values are in the summaries. Every run allocated the same 24,007 MB (400 MB/s) or 12,007 MB (200 MB/s) and exited 0. ✅[^main][^main200]

| Metric (median of 3) | G1, 400 MB/s | ZGC, 400 MB/s | G1, 200 MB/s | ZGC, 200 MB/s |
|---|---|---|---|---|
| GC-logged pauses | 100 | 217 | 54 | 125 |
| Sum of pauses | 2,184.236 ms | 2.537 ms | 1,042.707 ms | 1.411 ms |
| Pause p50 | 20.423 ms | 0.011 ms | 17.573 ms | 0.011 ms |
| Pause p99 | 90.817 ms | 0.024 ms | 91.537 ms | 0.032 ms |
| Pause max | 94.324 ms | 0.039 ms | 91.537 ms | 0.042 ms |
| GC safepoint total p50 | 21.729 ms | 0.454 ms | 18.447 ms | 0.433 ms |
| GC safepoint total p99 | 110.336 ms | 0.834 ms | 105.46 ms | 0.656 ms |
| GC safepoint total max | 110.336 ms | 1.582 ms | 105.46 ms | 0.722 ms |
| Evacuation failures | 27 | 0 | 13 | 0 |
| Full GCs | 6 | 0 | 2 | 0 |
| ZGC allocation stalls | — | 0 | — | 0 |
| Late 10 ms slices (of 12,000) | 255 | 0 | 103 | 0 |
| Hiccup p50 / p99 | 88 / 258 µs | 87 / 256 µs | 88 / 269 µs | 84 / 252 µs |
| Hiccup p99.9 | 20,368 µs | 400 µs | 708 µs | 364 µs |
| Hiccup max | 109,536 µs | 1,208 µs | 105,178 µs | 1,344 µs |
| Process CPU | 9,580 ms | 10,970 ms | 5,410 ms | 6,320 ms |
| GC threads' CPU | 4,290 ms | 5,240 ms | 2,190 ms | 2,700 ms |
| Workload threads' CPU | 3,903 ms | 4,191 ms | 1,884 ms | 2,145 ms |
| Container (cgroup) CPU | 9,902 ms | 11,398 ms | 5,701 ms | 6,636 ms |

✅[^main][^main200]

What the table shows, for this workload on 2 CPUs:

1. **Pause length differs by three orders of magnitude.** ZGC's median longest pause was 0.039 ms and 0.042 ms; G1's was 94.324 ms and 91.537 ms. The worst ZGC safepoint, which includes stopping and restarting threads, was 1.582 ms and 0.722 ms. ✅[^main][^main200] This matches the documentation's "under a millisecond" for ZGC and "milliseconds to seconds" for G1. ✅[^avail][^jep439]
2. **ZGC pauses more often, for far less in total.** 217 against 100 pauses at 400 MB/s, but 2.537 ms against 2,184.236 ms in total, which is 3.64% of the 60 s run for G1. ✅[^main]
3. **G1 was at the edge of its capacity in both configurations.** Every G1 run logged `Evacuation Failure: Allocation` (26 to 27 at 400 MB/s, 11 to 13 at 200 MB/s) and Full GCs (6 to 7, then 1 to 2), for example `GC(21) Pause Young (Mixed) (G1 Evacuation Pause) (Evacuation Failure: Allocation) 931M->487M(1024M)` and `GC(42) Pause Full (G1 Compaction Pause) 1024M->309M(1024M) 103.054ms`. ✅[^maing1log][^main200g1log] The G1 tuning guide says Full GCs are typically preceded by evacuation failures with reason Allocation, and happen when concurrent marking cannot finish in time; its remedies are a lower old-generation allocation rate, a larger heap, more concurrent marking threads (`-XX:ConcGCThreads`) or an earlier marking start. ✅[^g1tuning][^g1] Halving the allocation rate (which halves the old-generation rate too) reduced the failures and Full GCs but did not remove them; the other remedies were not tested. ZGC had no allocation stall in any run. ✅[^main][^main200]
4. **The application felt the pauses only in the tail.** The 1 ms hiccup thread's p50 and p99 were within 17 µs of each other across collectors; p99.9 was 20,368 µs for G1 against 400 µs for ZGC at 400 MB/s. For G1 the hiccup maximum was close to the longest GC safepoint (109,536 µs against 110.336 ms; 105,178 µs against 105.46 ms); for ZGC it stayed under 1.4 ms. G1's workload threads also fell behind in 255 and 103 of 12,000 slices, ZGC's in none. ✅[^main][^main200]
5. **ZGC used more CPU for the same work.** Process CPU was 14.5% higher at 400 MB/s and 16.8% higher at 200 MB/s; GC threads' CPU 22.1% and 23.3% higher; the workload threads' own CPU 7.4% and 13.9% higher. ✅[^main][^main200] Generational ZGC injects load and store barriers into application code ✅[^jep439]; whether they explain the workload-thread difference was not measured. No run was throttled for more than 2 of its CFS periods (`nr_throttled` delta). ✅[^main][^main200]

What it does not show: other heap sizes, other live-set sizes or churn patterns, more than 2 CPUs, G1 with tuning (`MaxGCPauseMillis`, `ConcGCThreads`, IHOP), throughput of real request handling, or start-up. Each configuration had 3 repeats; the per-run spread is in the summaries (for example G1's pause max at 200 MB/s ranged from 79.596 to 140.264 ms). ✅[^main200]

## 7. Trade-offs, pitfalls & misconceptions

- **"ZGC is free."** The guide names a throughput cost, and JEP 439 requires enough CPU and memory to reclaim faster than allocation; on 2 CPUs, concurrent GC threads compete with application threads. ✅[^avail][^jep439]
- **"MaxGCPauseMillis caps pauses."** It is a soft goal. ✅[^javaman]
- **The default may not be G1 in a small container.** Under 2 processors or 1792 MB the JVM picks Serial ✅[^ergo]; JDK 21 and 25 both chose Serial under `--cpus=2 --memory=1g` in the [JDK 21 to 25 upgrade](upgrading-21-to-25.md) lab (§8 there).
- **Huge pages change results.** Compare collectors only with the same THP settings, recorded. ✅[^zgc]
- **Read evacuation failures as a warning.** `Evacuation Failure: Allocation` lines came before the Full GCs in every G1 run here, as the tuning guide describes; count them before blaming pause length on the pause goal. ✅[^g1tuning][^main]
- **p99 of fewer than 100 pauses is the maximum.** With nearest-rank percentiles, G1's 54 pauses per run at 200 MB/s give p99 = max (91.537 ms in both rows). ✅[^main200]
- **The GC-logged pause is not what threads waited.** ZGC's median GC-logged p50 was 0.011 ms, its safepoint total p50 0.454 ms at 400 MB/s; quote the safepoint figure when the question is application latency. ✅[^main]

## References
- [Ergonomics](https://docs.oracle.com/en/java/javase/25/gctuning/ergonomics.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Summary, §1, §2 default selection; §3 pause-time goal. [^ergo]
- [Available Collectors](https://docs.oracle.com/en/java/javase/25/gctuning/available-collectors.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Summary, §2 ZGC under a millisecond at some throughput cost; §7. [^avail]
- [Garbage Collector Implementation](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-collector-implementation.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: §1 reading a pause line, latency; §4 `-Xlog:gc*`, `gc,cpu`. [^impl]
- [Garbage-First (G1) Garbage Collector](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-g1-garbage-collector1.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: §2 design, generations, not real-time, `MaxGCPauseMillis=200`; §4 Remark and Cleanup; §6 evacuation failure and its Full GC fallback. [^g1]
- [Garbage-First Garbage Collector Tuning](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-garbage-collector-tuning.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: §6 and §7, Full GCs preceded by `Evacuation Failure: Allocation`, and the remedies. [^g1tuning]
- [The Z Garbage Collector](https://docs.oracle.com/en/java/javase/25/gctuning/z-garbage-collector1.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Summary, §2 pauses, heap size as the knob, generational as of JDK 24; §5 `-Xms`=`-Xmx` and `AlwaysPreTouch`, huge pages. [^zgc]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: §2, §3 `-XX:MaxGCPauseMillis`; §4 `-Xlog` syntax and `filecount`, `-Xlog:gc*` for `PrintGCDetails`. [^javaman]
- [JEP 248: Make G1 the Default Garbage Collector](https://openjdk.org/jeps/248) — OpenJDK, JDK 9, read 2026-12-04. Backs: §2. [^jep248]
- [JEP 523: Make G1 the Default Garbage Collector in All Environments](https://openjdk.org/jeps/523) — OpenJDK, page status "Closed / Delivered", Release 27, read 2026-12-04. Backs: §2, not in JDK 25. [^jep523]
- [JEP 377: ZGC: A Scalable Low-Latency Garbage Collector (Production)](https://openjdk.org/jeps/377) — OpenJDK, JDK 15, read 2026-12-04. Backs: §2. [^jep377]
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439) — OpenJDK, JDK 21, read 2026-12-04. Backs: §2, §7 resources needed. [^jep439]
- [JEP 474: ZGC: Generational Mode by Default](https://openjdk.org/jeps/474) — OpenJDK, JDK 23, read 2026-12-04. Backs: §2. [^jep474]
- [JEP 490: ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490) — OpenJDK, JDK 24, read 2026-12-04. Backs: Summary, §2. [^jep490]
- [Lab README](../../research/java/gc-pauses-2026-12-04/README.md) — `research/java/gc-pauses-2026-12-04/`: `GcLoad.java`, `in-container.sh`, `run-gc.sh`, `parse_gc.py`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-04. Smoke runs and the two timed sets.
- [out/smoke/smoke-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/gc.log) — smoke: line 39 (the G1 pause line), 40 (`gc,cpu`), 28 (`Using 2 workers of 2`). [^smokeg1log]
- [out/smoke/smoke-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/gc.log) — smoke: line 41, a safepoint line. [^smokesafepoint]
- [out/smoke-2-before-workload-cpu/smoke-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke-2-before-workload-cpu/smoke-g1/gc.log) — smoke 2: lines 478, 491 (`Evacuation Failure: Allocation`), 517 (`Pause Full`), 519. [^smoke2g1log]
- [out/smoke/smoke-zgc/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/gc.log) — smoke: lines 20–21 (workers), 187, 191, 197 (`y:` pauses). [^smokezgclog]
- [out/smoke/smoke-zgc/stdout.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/stdout.txt) — smoke: lines 9–12, the ZGC MXBeans. [^smokezgcout]
- [out/smoke/summary.md](../../research/java/gc-pauses-2026-12-04/out/smoke/summary.md) — smoke: "Pause types per run" (20 `y:` and 6 `Y:`/`O:` cycles). `grep -c gc,cpu` gave 27 for G1 and 0 for ZGC. [^smokesummary]
- [out/smoke/smoke-g1/flags.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/flags.txt), [smoke-zgc/flags.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/flags.txt) — line 5 `MaxGCPauseMillis` in each; G1 lines 3 and 7 for `ConcGCThreads` and `ParallelGCThreads`. [^smokeflags]
- [out/smoke/smoke-g1/env.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/env.txt) — lines 2–6: `nproc`, `cpu.max`, `memory.max`, THP; [in-container.sh](../../research/java/gc-pauses-2026-12-04/in-container.sh) for the `-Xlog` option. [^smokeenv]
- `research/java/gc-pauses-2026-12-04/out/{smoke-1-before-thread-cpu,smoke-2-before-workload-cpu,smoke}/smoke-zgc/perfcounters.txt` line 148 `sun.threads.total_gc_cpu_time=0`; the `smoke-g1` files line 191, non-zero. [^smokeperf]
- [out/main/summary.md](../../research/java/gc-pauses-2026-12-04/out/main/summary.md) — timed set at 400 MB/s: per-run table lines 7–38 (evacuation failures line 23, Full GCs line 24), medians from line 49; raw files in `out/main/r{1,2,3}-{g1,zgc}/`. [^main]
- [out/main-200/summary.md](../../research/java/gc-pauses-2026-12-04/out/main-200/summary.md) — timed set at 200 MB/s: per-run table lines 7–38 (lines 23–24), medians from line 49; raw files in `out/main-200/r{1,2,3}-{g1,zgc}/`. [^main200]
- [out/main-200/r1-g1/env.txt](../../research/java/gc-pauses-2026-12-04/out/main-200/r1-g1/env.txt) — line 1, `allocMBps=200`. [^main200env]
- [out/main/host.txt](../../research/java/gc-pauses-2026-12-04/out/main/host.txt) — lines 2–3: nothing listed after `docker ps before`; [out/main/driver.txt](../../research/java/gc-pauses-2026-12-04/out/main/driver.txt) lines 1 and 12, first start 01:05:23Z, last end 01:11:42Z. [^mainhost]
- [out/main-200/host.txt](../../research/java/gc-pauses-2026-12-04/out/main-200/host.txt) — lines 2–3, the same; [out/main-200/driver.txt](../../research/java/gc-pauses-2026-12-04/out/main-200/driver.txt) lines 1 and 12, 01:12:19Z to 01:18:36Z. [^main200host]
- `research/java/gc-pauses-2026-12-04/out/{main,main-200}/r{1,2,3}-zgc/perfcounters.txt` line 148 `sun.threads.total_gc_cpu_time=0`; the `-g1` files line 191, non-zero. [^mainperf]
- [out/main/r1-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/main/r1-g1/gc.log) — line 376 (first evacuation failure), line 719 (`GC(42) Pause Full … 103.054ms`). [^maing1log]
- [out/main-200/r1-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/main-200/r1-g1/gc.log) — line 376 (first evacuation failure), lines 672 and 816 (two Full GCs). [^main200g1log]

## Related
- [Measuring Java work](measuring-java-work.md): JFR, JMH and the collector chosen under a container limit.
- [Start-up time and heap footprint in containers](startup-and-footprint.md): another container measurement on Temurin 25.
- [G1 or ZGC on JDK 25](g1-vs-zgc.md): the concept doc synthesized from this dive.
- [Java decision map](decision-map.md): where this branch sits.

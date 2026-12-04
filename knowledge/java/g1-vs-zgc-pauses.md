---
schema: deep-dive/v1
topic: java
status: draft
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "G1 and generational ZGC as in JDK 25"]
last-updated: 2026-12-04
synthesized-into: []
tags: [gc, g1, zgc, pauses, latency, unified-logging, containers, jdk-25]
---

# G1 vs ZGC pauses on JDK 25: how to read and compare them

## Summary
**TL;DR:** A garbage-collection pause is time when application threads are stopped so the collector can work. On JDK 25, G1 is the default on machines with at least 2 processors and 1792 MB, and aims at a soft 200 ms pause goal; ZGC, generational-only since JDK 24, does most work concurrently and documents pauses under a millisecond, at some cost in throughput. This dive explains both, shows how to read their `-Xlog:gc*` pause and safepoint lines, and describes a fixed-rate container lab that compares them. **The timed comparison has not run yet**: the results section is empty until a run on a quiet machine. ✅[^ergo][^avail][^zgc][^jep490]

**Use this when:** choosing between G1 and ZGC for a latency-sensitive service on JDK 25, reading GC logs from either collector, or planning a fair pause comparison.

**Depth:** what a pause is and who waits for it; default selection and pause goals; ZGC's history from JDK 15 to 24; the anatomy of G1 and ZGC pause lines and of safepoint lines; the lab design (one heap size, two collectors, three alternating repeats of 60 s in a 2-CPU, 2 GB container) and what the smoke run proved about the parsing. No results yet.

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
| Workload | 300 MB live set; 400 MB/s from 2 threads in 10 ms slices; 1 in 10 allocations replaces a live object |
| Measured | GC-logged pauses (count, sum, p50, p99, max), GC safepoint totals, a 1 ms hiccup thread (p50, p99, p99.9, max), allocation stalls, evacuation failures, Full GCs, late slices, process CPU, GC-thread CPU from `/proc/self/task`, cgroup CPU |
| Plan | 1 heap size × 2 collectors × 3 alternating repeats × 60 s, about 7 minutes in total; medians across repeats |
| THP in the container | `enabled` `[madvise]`, `shmem_enabled` `[never]` ✅[^smokeenv]; the ZGC guide says to check these settings when comparing collectors ✅[^zgc] |

**GC CPU on JDK 25:** the hsperf counter `sun.threads.total_gc_cpu_time` stayed `0` under ZGC in all three smoke runs, while it was non-zero under G1, so the lab sums the CPU of GC threads by name instead (`GC Thread#…`, `G1 …`, `Z…`). ✅[^smokeperf]

## 6. Results

Not run yet. The timed run (`sh run-gc.sh main`) waits for a machine with no other containers running; the smoke runs shared the machine with other labs and only prove that the scripts and the parser work.

## 7. Trade-offs, pitfalls & misconceptions

- **"ZGC is free."** The guide names a throughput cost, and JEP 439 requires enough CPU and memory to reclaim faster than allocation; on 2 CPUs, concurrent GC threads compete with application threads. ✅[^avail][^jep439]
- **"MaxGCPauseMillis caps pauses."** It is a soft goal. ✅[^javaman]
- **The default may not be G1 in a small container.** Under 2 processors or 1792 MB the JVM picks Serial ✅[^ergo]; JDK 21 and 25 both chose Serial under `--cpus=2 --memory=1g` in the [JDK 21 to 25 upgrade](upgrading-21-to-25.md) lab (§8 there).
- **Huge pages change results.** Compare collectors only with the same THP settings, recorded. ✅[^zgc]

## References
- [Ergonomics](https://docs.oracle.com/en/java/javase/25/gctuning/ergonomics.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Summary, §1, §2 default selection; §3 pause-time goal. [^ergo]
- [Available Collectors](https://docs.oracle.com/en/java/javase/25/gctuning/available-collectors.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Summary, §2 ZGC under a millisecond at some throughput cost; §7. [^avail]
- [Garbage Collector Implementation](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-collector-implementation.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: §1 reading a pause line, latency; §4 `-Xlog:gc*`, `gc,cpu`. [^impl]
- [Garbage-First (G1) Garbage Collector](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-g1-garbage-collector1.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: §2 design, generations, not real-time, `MaxGCPauseMillis=200`; §4 Remark and Cleanup. [^g1]
- [The Z Garbage Collector](https://docs.oracle.com/en/java/javase/25/gctuning/z-garbage-collector1.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Summary, §2 pauses, heap size as the knob, generational as of JDK 24; §5 `-Xms`=`-Xmx` and `AlwaysPreTouch`, huge pages. [^zgc]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: §2, §3 `-XX:MaxGCPauseMillis`; §4 `-Xlog` syntax and `filecount`, `-Xlog:gc*` for `PrintGCDetails`. [^javaman]
- [JEP 248: Make G1 the Default Garbage Collector](https://openjdk.org/jeps/248) — OpenJDK, JDK 9, read 2026-12-04. Backs: §2. [^jep248]
- [JEP 523: Make G1 the Default Garbage Collector in All Environments](https://openjdk.org/jeps/523) — OpenJDK, page status "Closed / Delivered", Release 27, read 2026-12-04. Backs: §2, not in JDK 25. [^jep523]
- [JEP 377: ZGC: A Scalable Low-Latency Garbage Collector (Production)](https://openjdk.org/jeps/377) — OpenJDK, JDK 15, read 2026-12-04. Backs: §2. [^jep377]
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439) — OpenJDK, JDK 21, read 2026-12-04. Backs: §2, §7 resources needed. [^jep439]
- [JEP 474: ZGC: Generational Mode by Default](https://openjdk.org/jeps/474) — OpenJDK, JDK 23, read 2026-12-04. Backs: §2. [^jep474]
- [JEP 490: ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490) — OpenJDK, JDK 24, read 2026-12-04. Backs: Summary, §2. [^jep490]
- [Lab README](../../research/java/gc-pauses-2026-12-04/README.md) — `research/java/gc-pauses-2026-12-04/`: `GcLoad.java`, `in-container.sh`, `run-gc.sh`, `parse_gc.py`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-04. Smoke only.
- [out/smoke/smoke-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/gc.log) — smoke: line 39 (the G1 pause line), 40 (`gc,cpu`), 28 (`Using 2 workers of 2`). [^smokeg1log]
- [out/smoke/smoke-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/gc.log) — smoke: line 41, a safepoint line. [^smokesafepoint]
- [out/smoke-2-before-workload-cpu/smoke-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke-2-before-workload-cpu/smoke-g1/gc.log) — smoke 2: lines 478, 491 (`Evacuation Failure: Allocation`), 517 (`Pause Full`), 519. [^smoke2g1log]
- [out/smoke/smoke-zgc/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/gc.log) — smoke: lines 20–21 (workers), 187, 191, 197 (`y:` pauses). [^smokezgclog]
- [out/smoke/smoke-zgc/stdout.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/stdout.txt) — smoke: lines 9–12, the ZGC MXBeans. [^smokezgcout]
- [out/smoke/summary.md](../../research/java/gc-pauses-2026-12-04/out/smoke/summary.md) — smoke: "Pause types per run" (20 `y:` and 6 `Y:`/`O:` cycles). `grep -c gc,cpu` gave 27 for G1 and 0 for ZGC. [^smokesummary]
- [out/smoke/smoke-g1/flags.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/flags.txt), [smoke-zgc/flags.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/flags.txt) — line 5 `MaxGCPauseMillis` in each; G1 lines 3 and 7 for `ConcGCThreads` and `ParallelGCThreads`. [^smokeflags]
- [out/smoke/smoke-g1/env.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-g1/env.txt) — lines 2–6: `nproc`, `cpu.max`, `memory.max`, THP; [in-container.sh](../../research/java/gc-pauses-2026-12-04/in-container.sh) for the `-Xlog` option. [^smokeenv]
- `research/java/gc-pauses-2026-12-04/out/{smoke-1-before-thread-cpu,smoke-2-before-workload-cpu,smoke}/smoke-zgc/perfcounters.txt` line 148 `sun.threads.total_gc_cpu_time=0`; the `smoke-g1` files line 191, non-zero. [^smokeperf]

## Related
- [Measuring Java work](measuring-java-work.md): JFR, JMH and the collector chosen under a container limit.
- [Start-up time and heap footprint in containers](startup-and-footprint.md): another container measurement on Temurin 25.
- [Java decision map](decision-map.md): the GC row stays "documentation only" until the timed run.

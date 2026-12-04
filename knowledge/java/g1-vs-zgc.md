---
schema: knowledge-doc/v1
type: concept
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on linux/amd64, Docker Desktop 29.9.2", "G1 and generational ZGC as in JDK 25; lab: 2 CPUs, 1 GB and 2 GiB heaps, 300 MB live set"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [java/g1-vs-zgc-pauses.md]
tags: [gc, g1, zgc, pauses, latency, cpu, containers, jdk-25]
---

# G1 or ZGC on JDK 25: pause length against CPU

## Summary
**TL;DR:** G1, the default, stops application threads for each collection and aims at a soft 200 ms goal. ZGC does almost all its work while the application runs and stops it for well under a millisecond, but spends more CPU. In a measured run on 2 CPUs with a 1 GB heap, ZGC's longest pause was 0.039 ms against G1's 94.324 ms, and ZGC used 14.5% more process CPU for the same allocated bytes. ✅[^ergo][^avail][^main] With a 2 GiB heap G1 was healthy (no evacuation failure or Full GC): its longest pause was 53.778 ms against 0.025 ms, the 1 ms hiccup p99.9 was about equal (402 against 376 µs), and ZGC used 18.1% more process CPU. ✅[^main2g]

**Use this when:** a service's tail latency comes from GC pauses and you are deciding whether to switch from G1 to ZGC, or you need to read what either collector logs.

**Not this doc:** how to read each log line, the lab design and every number → [G1 vs ZGC pauses on JDK 25](g1-vs-zgc-pauses.md). Memory leaks and `OutOfMemoryError` → [leaks and hangs](troubleshooting-leaks-and-hangs.md).

Abbreviations: GC, garbage collection; G1, Garbage-First; ZGC, Z Garbage Collector; JDK, Java Development Kit; CPU, central processing unit; p99.9, the value that 99.9% of samples do not exceed (in 60,000 samples, the 60th largest is about the p99.9); GiB, gibibyte (1,073,741,824 bytes; the "1 GB heap" is `-Xmx1g`, which is 1 GiB).

## Problem
A service on G1 meets its average latency but shows rare 100 ms spikes. G1's pause goal is soft, and when concurrent marking falls behind, G1 falls back to a Full GC of the whole heap. ✅[^javaman][^g1tuning] JEP 439 says that for many workloads simply using ZGC solves GC latency problems, as long as there is enough CPU and memory for it to reclaim faster than the application allocates. ✅[^jep439] Choosing needs both numbers, pause length and CPU, for the same work.

## Mental model
**Analogy:** two cleaning crews for a shop. G1's crew does some tidying while the shop is open, but closes the doors to move stock (evacuate live objects) and, when it falls behind, closes for a deep clean (a Full GC). ZGC's crew moves stock while customers shop, closing the doors only for a head count; the shop stays open, but the crew takes aisle space (CPU) all day, and every customer passes through a turnstile (barriers in application code).

**Artifact:** a pause as each collector logs it (from the lab; tag padding shortened):

```
G1:  [25.539s][info][gc ] GC(42) Pause Full (G1 Compaction Pause) 1024M->309M(1024M) 103.054ms
ZGC: [0.676s][info][gc,phases] GC(2) y: Pause Mark Start 0.008ms
```

✅[^maing1log][^smokezgclog] (The ZGC line is from a smoke run and shows the format only.)

## How it works
1. **The JVM picks G1** when it sees at least 2 processors and 1792 MB; otherwise Serial. ZGC runs only with `-XX:+UseZGC`. ✅[^ergo][^avail]
2. **G1 collects in stop-the-world pauses.** Young pauses evacuate live objects; concurrent marking runs alongside the application and ends with the Remark and Cleanup pauses; mixed pauses then reclaim old regions. ✅[^g1]
3. **G1 aims at `MaxGCPauseMillis`** (200 ms by default), a soft goal it meets with high probability, not always. ✅[^javaman][^g1]
4. **When G1 cannot find space to copy objects**, the pause logs `Evacuation Failure: Allocation`; if a collection frees nothing, G1 runs a Full GC, an in-place compaction of the whole heap. The tuning guide traces Full GCs to concurrent marking not finishing in time. ✅[^g1][^g1tuning]
5. **ZGC marks and relocates concurrently.** Each cycle has short pauses (`Mark Start`, `Mark End`, `Relocate Start`) per generation. It uses load and store barriers in application code to work while threads run. ✅[^zgc][^jep439][^smokezgclog]
6. **ZGC's tuning knob is the heap size**: enough room for the live set plus what the application allocates during a cycle; otherwise threads stall on allocation. ✅[^zgc][^jep439]
7. **On JDK 25, ZGC is always generational**: JEP 474 made it the default mode in 23, and JEP 490 removed the other mode in 24. ✅[^jep474][^jep490]

## Worked example
Lab: `eclipse-temurin:25-jdk`, container `--cpus=2 --memory=2g`, `-Xms1g -Xmx1g -XX:+AlwaysPreTouch` for both collectors. The workload keeps a 300 MB live set and allocates a fixed 400 MB/s from 2 threads; one allocation in 10 replaces a live object. 3 alternating repeats of 60 s each; medians across repeats. ✅[^main][^lab]

| Median of 3 | G1 | ZGC |
|---|---|---|
| Pauses (GC log) | 100 | 217 |
| Longest pause | 94.324 ms | 0.039 ms |
| Sum of pauses | 2,184.236 ms | 2.537 ms |
| Longest GC safepoint (threads stopped) | 110.336 ms | 1.582 ms |
| Evacuation failures / Full GCs | 27 / 6 | 0 / 0 |
| 1 ms hiccup thread, p99.9 | 20,368 µs | 400 µs |
| Process CPU for 24,007 MB allocated | 9,580 ms | 10,970 ms |

✅[^main]

At half the rate (200 MB/s, live set unchanged), G1 still had 13 evacuation failures and 2 Full GCs, its longest pause was 91.537 ms against ZGC's 0.042 ms, and ZGC used 16.8% more process CPU (6,320 against 5,410 ms). ✅[^main200]

**A healthy G1: the same 400 MB/s with a 2 GiB heap** (`-Xms2g -Xmx2g`, container `--memory=3g`), 3 more alternating repeats of 60 s. ✅[^main2g]

| Median of 3, 2 GiB heap | G1 | ZGC |
|---|---|---|
| Pauses (GC log) | 32 | 86 |
| Longest pause | 53.778 ms | 0.025 ms |
| Sum of pauses | 1,010.797 ms | 0.894 ms |
| Longest GC safepoint (threads stopped) | 54.778 ms | 0.778 ms |
| Evacuation failures / Full GCs | 0 / 0 | 0 / 0 |
| 1 ms hiccup thread, p99.9 | 402 µs | 376 µs |
| 1 ms hiccup thread, max | 53,827 µs | 1,094 µs |
| Process CPU for 24,007 MB allocated | 8,100 ms | 9,570 ms |

✅[^main2g]

What this changes: against a healthy G1, ZGC still pauses three orders of magnitude less, but the hiccup thread sees the same latency up to the p99.9, because G1's 32 stops per minute are rarer than 1 in 1,000 of its samples; the differences are in the maximum (53,827 against 1,094 µs) and in late 10 ms work slices (128 against 0 of 12,000). ZGC's CPU premium is 18.1%, not 14.5%. For this workload on 2 CPUs, the choice is rare stops of tens of milliseconds (G1 with enough heap) against about a fifth more CPU (ZGC), not Full GCs against none. ✅[^main2g][^gcload] Details and the per-run spread: [deep dive §6.1](g1-vs-zgc-pauses.md).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Container under 2 CPUs or 1792 MB | The JVM picks Serial, not G1; JDK 21 and 25 did so under `--cpus=2 --memory=1g` | Server-class rule ✅[^ergo]; see [upgrading from 21 to 25](upgrading-21-to-25.md) §8 |
| G1 near its capacity | `Evacuation Failure: Allocation`, then `Pause Full (G1 Compaction Pause)`: 24 Full GCs over the 6 timed G1 runs with the 1 GB heap, 79.596 to 140.264 ms each | Marking did not finish in time ✅[^g1tuning][^main][^main200] |
| G1 with twice the heap | No evacuation failure or Full GC in 3 runs of 60 s; one concurrent cycle and 5 mixed pauses per run; longest pause 53.778 ms | A larger heap typically gives concurrent marking more time to complete ✅[^g1tuning]; only one old-generation cycle per run was observed ✅[^main2g] |
| Hiccup percentiles with rare stops | G1's 32 stops of up to 54.778 ms left the hiccup p99.9 at 402 µs | A parked thread records at most one long sample per stop; read the maximum too ✅[^main2g][^gcload] |
| ZGC pauses read from the MXBean | `count=60 timeMs=0`: each pause rounds below 1 ms | Read the GC log instead ✅[^smokezgcout] |
| GC CPU from `sun.threads.total_gc_cpu_time` | `0` under ZGC in every run, non-zero under G1 | Sum GC threads' CPU by thread name instead ✅[^mainperf] |
| Fewer than 100 pauses | A nearest-rank p99 equals the maximum | G1 at 200 MB/s had 53 to 56 pauses per run ✅[^main200] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| G1, default settings | no flag; less CPU: 9,580 against 10,970 ms in the run above | pauses of tens of ms; Full GCs of about 100 ms when marking falls behind ✅[^main] |
| G1, tuned (larger heap, more `ConcGCThreads`, earlier marking) | the guide's remedies for Full GCs ✅[^g1tuning] | more `ConcGCThreads` and earlier marking not measured here; the larger heap is the next row |
| G1, 2 GiB heap instead of 1 GB | no evacuation failures or Full GCs; longest pause 53.778 ms; 8,100 ms process CPU ✅[^main2g] | twice the heap memory; pauses still of tens of ms (28 young pauses per minute) ✅[^main2g] |
| ZGC | sub-millisecond pauses; no evacuation failures or Full GCs; no allocation stalls in this run | 14.5% to 16.8% more process CPU; 22.1% to 23.3% more GC-thread CPU ✅[^main][^main200]; 18.1% more process CPU and 13.4% more GC-thread CPU than a healthy G1 with a 2 GiB heap ✅[^main2g] |

## Takeaways
- Before switching collectors, count `Evacuation Failure` and `Pause Full` lines in the G1 log: they show G1 is short of heap or marking time, which tuning may fix. [rule-candidate]
- Choose ZGC when pause length matters more than about 15% CPU; give it the same or a larger heap, with `-Xms` equal to `-Xmx` for steady latency. [rule-candidate] In this lab (2 CPUs, 400 MB/s, 2 GiB heap), against a G1 without evacuation failures, the premium was 18.1% and the gain was in the longest stops rather than the p99.9.
- Compare collectors at a fixed allocation rate, with the same heap, CPU limit and huge-page settings, and report the safepoint totals, not only the GC-logged pauses.

## Verification status
- Verified: 32 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Ergonomics](https://docs.oracle.com/en/java/javase/25/gctuning/ergonomics.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: default selection. [^ergo]
- [Available Collectors](https://docs.oracle.com/en/java/javase/25/gctuning/available-collectors.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: ZGC under a millisecond, at some throughput cost; enabled with `-XX:+UseZGC`. [^avail]
- [Garbage-First (G1) Garbage Collector](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-g1-garbage-collector1.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: G1 phases and pauses, soft goal, evacuation failure and Full GC. [^g1]
- [Garbage-First Garbage Collector Tuning](https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-garbage-collector-tuning.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: Full GC causes and remedies. [^g1tuning]
- [The Z Garbage Collector](https://docs.oracle.com/en/java/javase/25/gctuning/z-garbage-collector1.html) — Oracle, JDK 25 GC Tuning Guide, read 2026-12-04. Backs: concurrent work, heap size as the knob. [^zgc]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: `MaxGCPauseMillis` soft goal, default 200 ms. [^javaman]
- [JEP 439: Generational ZGC](https://openjdk.org/jeps/439) — OpenJDK, JDK 21, read 2026-12-04. Backs: barriers; resources needed to keep up. [^jep439]
- [JEP 474: ZGC: Generational Mode by Default](https://openjdk.org/jeps/474) — OpenJDK, JDK 23, read 2026-12-04. [^jep474]
- [JEP 490: ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490) — OpenJDK, JDK 24, read 2026-12-04. [^jep490]
- [Lab README](../../research/java/gc-pauses-2026-12-04/README.md) — `research/java/gc-pauses-2026-12-04/`: workload, scripts, plan; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec`, 2026-12-04. [^lab]
- [out/main/summary.md](../../research/java/gc-pauses-2026-12-04/out/main/summary.md) — 400 MB/s: per-run table lines 7–38, medians from line 49. [^main]
- [out/main-200/summary.md](../../research/java/gc-pauses-2026-12-04/out/main-200/summary.md) — 200 MB/s: per-run table lines 7–38, medians from line 49. [^main200]
- [out/main-2g/summary.md](../../research/java/gc-pauses-2026-12-04/out/main-2g/summary.md) — 2 GiB heap, 400 MB/s: per-run table lines 7–38 (evacuation failures line 23, Full GCs line 24), pause types lines 42–47, medians from line 49; `r1-g1/stdout.txt` line 5 (`hiccupSamples=52790`); container limit in `r1-g1/env.txt` line 4. [^main2g]
- [GcLoad.java](../../research/java/gc-pauses-2026-12-04/GcLoad.java) — lines 56–59, the hiccup loop: one sample per 1 ms park. [^gcload]
- [out/main/r1-g1/gc.log](../../research/java/gc-pauses-2026-12-04/out/main/r1-g1/gc.log) — line 719, the Full GC. Full GC count and range: `grep 'Pause Full' out/main*/r*-g1/gc.log` on the `[gc]` lines. [^maing1log]
- [out/smoke/smoke-zgc/gc.log](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/gc.log) — line 187, a ZGC pause line (smoke, format only). [^smokezgclog]
- [out/smoke/smoke-zgc/stdout.txt](../../research/java/gc-pauses-2026-12-04/out/smoke/smoke-zgc/stdout.txt) — lines 10 and 12, ZGC pause MXBeans. [^smokezgcout]
- `research/java/gc-pauses-2026-12-04/out/{main,main-200}/r{1,2,3}-zgc/perfcounters.txt` line 148, `sun.threads.total_gc_cpu_time=0`; the `-g1` files line 191, non-zero. [^mainperf]
- [G1 vs ZGC pauses on JDK 25](g1-vs-zgc-pauses.md) — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [G1 vs ZGC pauses on JDK 25](g1-vs-zgc-pauses.md): log anatomy, lab design, every metric.
- [Measuring Java work](measuring-java-work.md)
- [Java decision map](decision-map.md)

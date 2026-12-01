---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["HotSpot JDK 21", "Lab: Eclipse Temurin 21.0.13+9, Linux arm64, JMH 1.37", "PostgreSQL 18.7 plan fixture"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-01 }
tags: [performance, profiling, jfr, jmh, gc, memory, complexity, latency]
---

# Measuring Java work before optimising it

## Summary
**TL;DR:** Before asking "how much faster", check that both versions return **the same result** and count the right unit of work. Removing 12.5 million comparisons inside the JVM proves nothing about an API whose time goes to waiting for a connection. In a short forked JMH run, reusing a `HashMap` had the lowest average and rebuilding it to look up one key had a higher average than scanning the list; JMH's 99.9% error bars clearly separate only "rebuilding is slower" at 32 ids. ✅[^lab][^hash][^bench][^jmherr]

**Use this when:** a large list makes CPU climb, a change is proposed on the strength of a micro-benchmark, or p99 latency (the time 99% of requests finish within) is bad while the average looks fine.

**Depth:** counting work independently of machine speed, recording counters with Java Flight Recorder (JFR), hypothesis-to-measurement table, a JMH run with its counter-case, benchmark design errors, GC and off-heap memory.

## 1. A test that does not depend on machine speed

A list holds **5,000** distinct ids at positions 0..4,999. Task: find the position of **every** id, in reverse order. Version A scans from the start for each id. Version B first builds `id → first position` with `putIfAbsent`, then calls `get` once per id. The map is like a book's index: building it is not worth it if you will look up only one page once. ✅[^list][^hash][^lab]

| Observed | A: linear scan | B: hash index |
|---|---:|---:|
| Building an auxiliary structure | none | 5,000 `putIfAbsent` calls |
| Lookup loop | 5,000 + 4,999 + … + 1 = **12,502,500** comparisons | **5,000** `get` calls |
| Correctness check | each id found at its own position | each position equal to A's, per id (not just the same total) |

These are **two different units**, not "2,500× faster". `HashMap` gives expected constant-time `get`/`put` when hashes spread well; one `get` is not one comparison or one memory access. Count the map's memory, build time and lifetime too. If the output must follow the order of ids the client sent, iterate over the input ids and look each one up; no sort is needed. Decide whether repeated ids are repeated in the output. ✅[^hash][^lab]

## 2. Pick a measurement that can disprove the hypothesis

| Hypothesis | Measure what, where | Result that changes the plan |
|---|---|---|
| The JVM repeats work | Count loops, parses, lookups; record them in a custom **JFR** event and read the fields back. The lab recording holds exactly one `lab.LookupWork` event with the two counters above. ✅[^recording][^jfr][^lab] | CPU is low and time is spent waiting for the pool: optimising the loop will not move p99. Time separately: acquiring a connection, executing, reading rows, serialising, responding. |
| The database reads too many rows | Compare results, then `actual rows × loops` at the **row-producing node** of `EXPLAIN (ANALYZE, BUFFERS)`. `ANALYZE` in that command **executes** the statement; run writes only in a disposable database. ✅[^dbplan] | Both queries return the same 20 ids; on a 110,000-row fixture the node under `Limit` produced 50,020 rows with `OFFSET 50000` vs 20 with a keyset anchor. That is a node row count, not disk I/O or service p99. ✅[^sql] |
| Garbage collection (GC) stalls the app | Compare allocation rate, pause times and live set after GC with request latency **at the same time**. G1 balances pause time and throughput; Serial, Parallel and ZGC aim at different goals. ✅[^gc] | No matching pause and no concurrent GC work on the same CPUs in that window: then GC is an unlikely cause. Check both, because a mostly concurrent collector such as G1 does some of its expensive work while the application runs. ✅[^gc] Fix references held too long before raising the heap; high allocation and long retention are different hypotheses. |
| Heap is fine but the container runs out of memory | Separate object heap, JVM memory outside the heap and other native memory. HotSpot Native Memory Tracking (NMT) must be enabled at startup and does not track native allocations made by third-party native code or by the JDK class libraries. ✅[^nmt] | Measure the container limit and process memory; `-Xmx` is not the process limit. |

## 3. A micro-benchmark with its counter-case

The **Java Microbenchmark Harness (JMH)** measures one narrow operation under stated conditions. To compare lookups, use the same inputs, several sizes and hit rates, and missing ids too. If the application builds the map per request, include the build in the measurement; if a valid cache is reused, measure that separately. Do not compare "build + look up" in one version with "look up only" in the other and call it request cost. ✅[^jmh][^hash]

Run: `bash research/java/service-practices/bench.sh` from the repository root runs **JMH 1.37** on Temurin 21.0.13+9 (Linux arm64), one benchmark thread, container limited to 2 CPUs and 1 GiB. Each benchmark/size runs in 2 separate JVMs with a 256 MiB heap; each JVM warms up for 2 × 300 ms, then measures 3 × 300 ms. One operation is **one** lookup of an id that exists. Ids come from the same `ArrayList<Integer>`, visited with stride 31 so every position is used. No I/O, no concurrency. ✅[^bench][^benchr][^jmhver] With these container limits JDK 21 ergonomics selects the **Serial** collector, not G1, so the allocation-heavy "build" column ran under Serial: the same image with `--cpus=2 --memory=1g` and `java -Xms256m -Xmx256m -XX:+PrintFlagsFinal -version` printed `UseSerialGC = true {ergonomic}`. ✅[^gcrun]

| Ids | `ArrayList.indexOf` scan | `HashMap.get`, map reused | Build a new map, then one `get` |
|---:|---:|---:|---:|
| 32 | 17.3 ± 6.7 ns | 8.7 ± 6.0 ns | 354.5 ± 294.6 ns |
| 4,096 | 2,180 ± 2,553 ns | 11.8 ± 10.8 ns | 65,488 ± 100,755 ns |

Values are JMH `Score ± Error`, average time per operation, 6 samples per cell, 2026-12-01: not p99, not a hard limit. JMH's `Error` is the half-width of a 99.9% confidence interval. An error bar wider than the score does not mean negative latency; it means these short runs are too noisy for exact ratios. In this run the reused map had the lowest average, and **rebuilding the whole index for one lookup** had a higher average than scanning at both sizes, but the intervals support only part of that ranking. At 32 ids, build (59.9 to 649.1 ns) lies above both scan (10.6 to 24.0) and reuse (2.7 to 14.7), while reuse and scan overlap. At 4,096 ids every pair overlaps: scan's interval (−373 to 4,733 ns) contains reuse's (1.0 to 22.6) and overlaps build's (−35,267 to 166,243). A longer run (longer warm-up and measurement, more forks, a miss-rate parameter) is still to be done. For a real decision, measure longer, with the real reuse count, hit/miss mix, key distribution and memory limit. ✅[^bench][^benchr][^jmherr]

| Benchmark design error | Fix |
|---|---|
| The result is unused, so the compiler may delete the work (*dead-code elimination*) | Return the result to JMH or consume it with a `Blackhole`; test correctness separately. ✅[^dead] |
| Two variants share profile data inside one JVM | Fork separate JVMs; separate warm-up from measurement; report JDK, heap, GC, input distribution, iterations, forks and error. Cold start is another workload. ✅[^fork][^jmh] |
| A local average is treated as a service promise | Load-test end to end at the expected rate, including errors, timeouts and queued requests; compare percentiles and throughput, one change at a time. JMH and JFR answer different questions than a load test. ✅[^jmh][^recording] |

**Re-run correctness:** `bash research/java/service-practices/run.sh core` checks results and the JFR counters; it does **not** time anything. Neither script measures maximum service load or compares collectors. The SQL fixture is part of [the PostgreSQL lab guide](../postgresql/reproduce-lab.md), whose runner pins PostgreSQL 18.3 and 19.0; the 18.7 numbers above come from running the fixture's lines directly in `psql` (see the `core.sql` reference). ✅[^lab][^sql]

## References
- [List](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html) — Oracle, Java SE 21. Backs: linear search cost. [^list]
- [HashMap](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) — Oracle, Java SE 21. Backs: expected constant time, capacity. [^hash]
- [Recording](https://docs.oracle.com/en/java/javase/21/docs/api/jdk.jfr/jdk/jfr/Recording.html) — Oracle, JDK 21. Backs: create, enable, dump a recording. [^recording]
- [The jfr Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html) — Oracle, JDK 21. Backs: reading recordings, `summary`. [^jfr]
- [Code Tools: jmh](https://openjdk.org/projects/code-tools/jmh/) — OpenJDK, living. Backs: benchmark scope. [^jmh]
- [JMH 1.37 README](https://raw.githubusercontent.com/openjdk/jmh/1.37/README.md) — OpenJDK, release 1.37. Backs: annotation processing, standalone harness. [^jmhver]
- [JMHSample_08_DeadCode](https://raw.githubusercontent.com/openjdk/jmh/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java) — OpenJDK, living. Backs: dead-code elimination. [^dead]
- [JMHSample_12_Forking](https://raw.githubusercontent.com/openjdk/jmh/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_12_Forking.java) — OpenJDK, living. Backs: profile pollution, forking. [^fork]
- [Available Collectors](https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html) — Oracle, JDK 21. Backs: collector goals; G1 is mostly concurrent, and mostly concurrent collectors perform some expensive work concurrently with the application. [^gc]
- [Native Memory Tracking](https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html) — Oracle, JDK 21. Backs: NMT scope (no tracking of third-party native code or JDK class libraries) and startup flag. [^nmt]
- [Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html) — PostgreSQL Global Development Group, living. Backs: plan nodes, rows, loops, buffers. [^dbplan]
- [PracticesLab.java](../../research/java/service-practices/PracticesLab.java) — work counters and JFR event. [^lab]
- [LookupBench.java](../../research/java/service-practices/LookupBench.java) — benchmark code, setup check, forks, warm-up, measurement. [^bench]
- [bench.sh](../../research/java/service-practices/bench.sh) — JMH runner, container limits, dependency checksums. [^benchr]
- [core.sql](../../research/postgresql/application-lab/core.sql) — pagination fixture; lines 1–11 and 50–72 piped into `psql` in `postgres:18` (18.7, Linux arm64) on 2026-12-01: the node under `Limit` returned 50,020 rows with `OFFSET 50000` and 20 with the keyset anchor, both `Index Only Scan` with 0 heap fetches. The lab guide's runner recorded the same 50,020 / 20 on 18.3 and 19.0. [^sql]
- Review re-run, 2026-12-01 (commands typed by hand, not saved in the repo; `bench.sh` itself does not run them) — the container limits that `bench.sh` sets (`--cpus=2 --memory=1g`) applied to `eclipse-temurin:21-jdk` 21.0.13+9, Linux arm64, without JMH: `java -Xms256m -Xmx256m -XX:+PrintFlagsFinal -version` printed `UseSerialGC = true {ergonomic}` and `UseG1GC = false`; `java -Xms256m -Xmx256m -Xlog:gc -version` printed `Using Serial`. The same image with `--cpus=2` and no memory limit printed `Using G1`. Backs: the collector the benchmark JVMs ran under. [^gcrun]
- [Result.java](https://github.com/openjdk/jmh/blob/1.37/jmh-core/src/main/java/org/openjdk/jmh/results/Result.java) — OpenJDK, JMH 1.37. Backs: `getScoreError()` returns the 99.9% confidence half-width. [^jmherr]

## Related
- [Pagination in Java code](pagination-in-java.md)
- [Performance engineering](../performance/index.md)

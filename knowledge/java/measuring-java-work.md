---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["HotSpot JDK 21", "Lab: Eclipse Temurin 21.0.13+9, Linux arm64, JMH 1.37 (2026-12-01)", "Lab: Eclipse Temurin 21.0.13.1+2, Linux x86-64, JMH 1.37 (2026-12-02)", "Lab: Eclipse Temurin 21.0.13.1+2, Windows 11 x64 native (Smart App Control off), JMH 1.37 (2026-12-02)", "PostgreSQL 18.7 plan fixture"]
last-updated: 2026-12-02
last-verified: 2026-12-02
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-02 }
tags: [performance, profiling, jfr, jmh, gc, memory, complexity, latency]
---

# Measuring Java work before optimising it

## Summary
**TL;DR:** Before asking "how much faster", check that both versions return **the same result** and count the right unit of work. Removing 12.5 million comparisons inside the JVM proves nothing about an API whose time goes to waiting for a connection. In a short forked JMH run, reusing a `HashMap` had the lowest average and rebuilding it to look up one key had a higher average than scanning the list; JMH's 99.9% error bars clearly separate only "rebuilding is slower" at 32 ids. A longer run on Linux x86-64 (3 JVMs, 5 × 1 s warm-up and measurement, with and without missing ids) separated all three at both sizes: reused map, then scan, then rebuild. The same two runs natively on Windows x64, on the same laptop, gave the same order with no overlapping intervals. ✅[^lab][^hash][^bench][^jmherr][^jmhx64][^jmhwin]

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

Run: `bash research/java/service-practices/bench.sh` from the repository root runs **JMH 1.37**, one benchmark thread, in a container limited to 2 CPUs and 1 GiB. Since 2026-12-02 each benchmark, size and miss rate runs in **3** separate JVMs with a 256 MiB heap; each JVM warms up for 5 × 1 s, then measures 5 × 1 s (15 samples per cell). `missPercent` is the share of lookups whose id is not in the list (0 or 50), spread evenly over the positions; the missing ids are boxed once in setup, so the measured code allocates nothing for them. One operation is **one** lookup. Ids come from the same `ArrayList<Integer>`, visited with stride 31 so every position is used. No I/O, no concurrency. Options after `bench.sh` go to JMH, for example `-f 1 -wi 0 -i 1 -r 100ms` to check quickly that every benchmark starts. ✅[^bench][^benchr][^jmhver] With these container limits JDK 21 ergonomics selects the **Serial** collector, not G1, so the allocation-heavy "build" column ran under Serial: the same image with `--cpus=2 --memory=1g` and `java -Xms256m -Xmx256m -XX:+PrintFlagsFinal -version` printed `UseSerialGC = true {ergonomic}` on arm64, and `-Xlog:gc` printed `Using Serial` on x86-64. ✅[^gcrun]

**First settings.** The first run used shorter settings: 2 JVMs per benchmark and size, 2 × 300 ms warm-up, 3 × 300 ms measurement, and only ids that exist, with the earlier `LookupBench.java`. It ran on Temurin 21.0.13+9 (Linux arm64) on 2026-12-01; the same code and settings ran again on Linux x86-64 on 2026-12-02 (Temurin 21.0.13.1+2, machine and load in the run's reference). ✅[^bench0][^jmhx64]

| Machine, date | Ids | `ArrayList.indexOf` scan | `HashMap.get`, map reused | Build a new map, then one `get` |
|---|---:|---:|---:|---:|
| arm64, 2026-12-01 | 32 | 17.3 ± 6.7 ns | 8.7 ± 6.0 ns | 354.5 ± 294.6 ns |
| arm64, 2026-12-01 | 4,096 | 2,180 ± 2,553 ns | 11.8 ± 10.8 ns | 65,488 ± 100,755 ns |
| x86-64, 2026-12-02 | 32 | 13.3 ± 0.5 ns | 4.4 ± 0.4 ns | 252.5 ± 33.8 ns |
| x86-64, 2026-12-02 | 4,096 | 1,392 ± 113 ns | 8.3 ± 1.4 ns | 39,858 ± 6,493 ns |
| Windows x64 native, 2026-12-02 | 32 | 13.2 ± 2.2 ns | 4.3 ± 0.3 ns | 235.3 ± 22.4 ns |
| Windows x64 native, 2026-12-02 | 4,096 | 1,312 ± 63 ns | 7.4 ± 0.5 ns | 35,813 ± 2,143 ns |

Values are JMH `Score ± Error`, average time per operation, 6 samples per cell: not p99, not a hard limit. JMH's `Error` is the half-width of a 99.9% confidence interval. An error bar wider than the score does not mean negative latency; it means these short runs are too noisy for exact ratios. In the arm64 run the reused map had the lowest average, and **rebuilding the whole index for one lookup** had a higher average than scanning at both sizes, but the intervals support only part of that ranking. At 32 ids, build (59.9 to 649.1 ns) lies above both scan (10.6 to 24.0) and reuse (2.7 to 14.7), while reuse and scan overlap. At 4,096 ids every pair overlaps: scan's interval (−373 to 4,733 ns) contains reuse's (1.0 to 22.6) and overlaps build's (−35,267 to 166,243). On x86-64 the same settings gave narrower intervals that keep all three apart at both sizes: at 32 ids reuse (4.0 to 4.8 ns), scan (12.8 to 13.8) and build (218.7 to 286.2); at 4,096 ids reuse (6.9 to 9.6), scan (1,279 to 1,505) and build (33,364 to 46,351). Natively on Windows x64 (same laptop and Temurin build as the x86-64 rows, no container; JVM flags under the longer run below) all three stayed apart too: at 32 ids reuse (3.9 to 4.6 ns), scan (11.0 to 15.3) and build (212.9 to 257.6); at 4,096 ids reuse (7.0 to 7.9), scan (1,250 to 1,375) and build (33,670 to 37,956); every native interval overlaps the x86-64 container interval of the same cell. The arm64 and x86-64 machines differ in CPU, architecture and Temurin build, so those rows do not compare the two CPUs. For a real decision, measure longer, with the real reuse count, hit/miss mix, key distribution and memory limit. ✅[^bench0][^benchr][^jmherr][^jmhx64][^jmhwin]

**Longer run, current settings** (x86-64, 2026-12-02, 15 samples per cell):

| Ids | Missing ids | `ArrayList.indexOf` scan | `HashMap.get`, map reused | Build a new map, then one `get` |
|---:|---:|---:|---:|---:|
| 32 | 0% | 15.3 ± 0.3 ns | 3.58 ± 0.05 ns | 251.1 ± 10.3 ns |
| 32 | 50% | 20.7 ± 0.5 ns | 3.12 ± 0.08 ns | 252.3 ± 7.0 ns |
| 4,096 | 0% | 1,383 ± 25 ns | 6.7 ± 0.3 ns | 41,679 ± 598 ns |
| 4,096 | 50% | 2,074 ± 17 ns | 6.4 ± 0.2 ns | 42,713 ± 1,146 ns |

Every error bar at 0% misses is smaller than in the x86-64 row with the first settings, by a factor of 1.7 (scan, 32 ids) to 10.9 (build, 4,096 ids), so these settings replaced the first ones in `LookupBench.java`; the arm64 rows keep the settings they were measured with. In every row reuse < scan < build, with no overlap between the three intervals. Missing ids make the scan slower: 1.35× at 32 ids and 1.50× at 4,096. Counting comparisons predicts about that: a hit at position *i* compares *i* + 1 ids and a miss compares all *n*, which gives 1.45× at 32 and 1.50× at 4,096 for this layout (the misses sit at the odd positions). With and without missing ids, the build column's intervals overlap at both sizes, and the reused map was slightly faster with misses at 32 ids (3.04 to 3.20 ns against 3.52 to 3.63) while its 4,096-id intervals overlap. This is not the first x86-64 run repeated: the miss-ready code reads each key from an array of prepared keys instead of `ArrayList.get` and maps a missing value to −1, and some cells moved beyond their error bars (scan at 32 ids: 13.3 → 15.3 ns; reuse at 32 ids: 4.4 → 3.6 ns). ✅[^bench][^benchr][^jmherr][^list][^jmhx64]

**Native Windows x64, both settings** (2026-12-02, the same laptop, no container, Smart App Control off). `bench.sh` needs Docker and Bash, so the same JMH 1.37 JARs (pinned SHA-256 checked) and both `LookupBench.java` versions ran on the Temurin 21.0.13.1+2 Windows x64 zip: `java -cp <classes>;<jars> org.openjdk.jmh.Main "lab.LookupBench.*" -t 1 -foe true -jvmArgsAppend "-Xms256m -Xmx256m -XX:+UseSerialGC -XX:ActiveProcessorCount=2"`. The flags copy what the container gave the JVM: a 256 MiB heap, the Serial collector and 2 visible CPUs. Natively, JDK 21 picked G1 for `-Xms256m -Xmx256m`, and still G1 with `-XX:MaxRAM=1g -XX:ActiveProcessorCount=2`, so Serial is forced. There was **no CPU quota**: `ActiveProcessorCount` only overrides the CPU count the JVM sizes its thread pools from (it printed `CICompilerCount = 2`), not which of the 12 hardware threads the process may use. ✅[^jmhwin][^javaman] Current settings (15 samples per cell):

| Ids | Missing ids | `ArrayList.indexOf` scan | `HashMap.get`, map reused | Build a new map, then one `get` |
|---:|---:|---:|---:|---:|
| 32 | 0% | 14.9 ± 0.6 ns | 3.64 ± 0.12 ns | 238.3 ± 6.8 ns |
| 32 | 50% | 20.2 ± 0.7 ns | 3.18 ± 0.14 ns | 237.0 ± 8.0 ns |
| 4,096 | 0% | 1,367 ± 37 ns | 6.8 ± 0.3 ns | 42,215 ± 1,659 ns |
| 4,096 | 50% | 2,058 ± 66 ns | 6.8 ± 0.2 ns | 42,460 ± 1,689 ns |

As in the container: in every row reuse < scan < build with no overlap, and missing ids made the scan 1.35× slower at 32 ids and 1.51× at 4,096. At 0% misses the error bars are 1.3 (build, 4,096 ids) to 3.8 (scan, 32 ids) times smaller than in the native run with the first settings. Against the x86-64 container run with the same settings, 10 of the 12 cells' intervals overlap; the two that do not overlap are apart by less than 1% of the score: build at 32 ids with misses (229.0 to 245.0 ns natively against 245.2 to 259.3) and reuse at 4,096 ids with misses (6.598 to 7.018 ns against 6.129 to 6.597). The native run differs from the container in OS, in the CPU quota, and in how the collector was chosen, so these small gaps are not attributed to any one of them. ✅[^bench][^bench0][^jmherr][^jmhwin]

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
- [LookupBench.java](../../research/java/service-practices/LookupBench.java) — benchmark code, setup check of every hit and miss, miss rate, forks, warm-up, measurement. [^bench]
- [LookupBench.java at commit f55223b](https://github.com/conanjs/agent-knowledge/blob/f55223bca19bd4f7e6e6bf3d3f12d09ddb6b726a/research/java/service-practices/LookupBench.java) — the earlier version behind the first-settings table: 2 forks, 2 × 300 ms warm-up, 3 × 300 ms measurement, hits only. [^bench0]
- [bench.sh](../../research/java/service-practices/bench.sh) — JMH runner, container limits, dependency checksums; options after the script go to JMH. [^benchr]
- [core.sql](../../research/postgresql/application-lab/core.sql) — pagination fixture; lines 1–11 and 50–72 piped into `psql` in `postgres:18` (18.7, Linux arm64) on 2026-12-01: the node under `Limit` returned 50,020 rows with `OFFSET 50000` and 20 with the keyset anchor, both `Index Only Scan` with 0 heap fetches. The lab guide's runner recorded the same 50,020 / 20 on 18.3 and 19.0. [^sql]
- Review re-run, 2026-12-01 (commands typed by hand, not saved in the repo; `bench.sh` itself does not run them) — the container limits that `bench.sh` sets (`--cpus=2 --memory=1g`) applied to `eclipse-temurin:21-jdk` 21.0.13+9, Linux arm64, without JMH: `java -Xms256m -Xmx256m -XX:+PrintFlagsFinal -version` printed `UseSerialGC = true {ergonomic}` and `UseG1GC = false`; `java -Xms256m -Xmx256m -Xlog:gc -version` printed `Using Serial`. The same image with `--cpus=2` and no memory limit printed `Using G1`. Lab check on Linux x86-64, 2026-12-02 (the image's amd64 build, Temurin 21.0.13.1+2, Docker Desktop 29.9.2 on Windows 11 x64): `java -Xms256m -Xmx256m -Xlog:gc -version` printed `Using Serial` with `--cpus=2 --memory=1g` and `Using G1` with `--cpus=2` alone. Backs: the collector the benchmark JVMs ran under. [^gcrun]
- JMH runs on Linux x86-64, 2026-12-02 — ASUS ROG Strix G512LI laptop on AC power, Windows power plan "Performance", Windows 11 Pro 10.0.26300, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB RAM; Docker Desktop 29.9.2 linux/amd64 engine; Temurin 21.0.13.1+2, the amd64 build of the image `bench.sh` pins. `bench.sh` ran in a `docker:29-cli` container with the Docker socket mounted, because Bash does not run on that Windows host ([Running the lab](service-lab.md), Troubleshooting). No other containers ran. Current settings: 10:15:18–10:21:33 UTC, one-minute load average of the WSL 2 virtual machine that runs the containers 0.10 at the start and 1.00 at the end. First settings (the committed `bench.sh` and `LookupBench.java` of commit f55223b): 10:21:49–10:22:14 UTC, load average 0.85 and 1.05. Full JMH output: [current settings](../../research/java/service-practices/out/jmh-amd64-2026-12-02.txt), [first settings](../../research/java/service-practices/out/jmh-amd64-2026-12-02-earlier-settings.txt). Backs: the x86-64 rows and their intervals. [^jmhx64]
- JMH runs on Windows 11 x64 native, 2026-12-02 — the same laptop as [^jmhx64], Smart App Control off, no container; Temurin 21.0.13.1+2 Windows x64 zip (SHA-256 matched Adoptium's published value, GPG signature good); JMH 1.37 and its three dependencies at the SHA-256 values `bench.sh` pins. Benchmark JVMs: `-Xms256m -Xmx256m -XX:+UseSerialGC -XX:ActiveProcessorCount=2` (printed in JMH's `# VM options` line), no CPU quota. The two runs ran alone, one after the other, in a quiet-machine pass: current settings 17:28:16–17:34:32 UTC (JMH total 6 min 13 s; CPU use 12% at the start and 13% at the end, processor queue length 0), first settings (`LookupBench.java` of commit f55223b) 17:34:35–17:34:59 UTC (22 s; CPU 18% and 6%). A tiny-count check (`-f 1 -wi 0 -i 1 -r 100ms`) of both had passed earlier the same day. With `-Xms256m -Xmx256m -Xlog:gc -version` the native JVM printed `Using G1`, also with `-XX:MaxRAM=1g -XX:ActiveProcessorCount=2`, and `Using Serial` with `-XX:+UseSerialGC`; `-XX:ActiveProcessorCount=2 -XX:+UseSerialGC -XX:+PrintFlagsFinal -version` printed `ActiveProcessorCount = 2 {command line}` and `CICompilerCount = 2 {ergonomic}`. Full JMH output: [current settings](../../research/java/service-practices/out/jmh-win64-2026-12-02.txt), [first settings](../../research/java/service-practices/out/jmh-win64-2026-12-02-earlier-settings.txt). Backs: the native Windows rows, their intervals and the JVM flags. [^jmhwin]
- [The java Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html) — Oracle, JDK 21. Backs: `-XX:ActiveProcessorCount` overrides the number of CPUs the VM uses to size its thread pools. [^javaman]
- [Result.java](https://github.com/openjdk/jmh/blob/1.37/jmh-core/src/main/java/org/openjdk/jmh/results/Result.java) — OpenJDK, JMH 1.37. Backs: `getScoreError()` returns the 99.9% confidence half-width. [^jmherr]

## Related
- [Pagination in Java code](pagination-in-java.md)
- [Performance engineering](../performance/index.md)

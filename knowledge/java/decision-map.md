---
schema: knowledge-doc/v1
type: reference
topic: java
status: verified
applies-to: ["Java SE and JDK 21", "pgJDBC 42.7.8 with PostgreSQL 18.7 for the JDBC lab", "Lab image: Temurin 21.0.13+9 on linux/arm64, 21.0.13.1+2 on linux/amd64", "Row 12: Temurin 21.0.13.1+2 and 25.0.5.1+2, Windows x64 zips on Windows 11 x64 native and eclipse-temurin:21 and :25 on linux/amd64", "HTTP client, logging, jlink and reflection branches: Temurin 25.0.5.1+2, eclipse-temurin:25-jdk on linux/amd64", "G1 vs ZGC: Temurin 25.0.5.1+2 in a 2-CPU, 2 GB container, 1 GB heap"]
last-updated: 2026-12-04
last-verified: 2026-12-03
derived-from: [java/values-and-errors.md, java/types-and-pipelines.md, java/synchronization-and-virtual-threads.md, java/async-timeouts-and-cancellation.md, java/pagination-in-java.md, java/measuring-java-work.md, java/jdbc-transactions-and-paging.md, java/upgrading-21-to-25.md, java/httpclient-timeouts.md, java/system-logger-and-jul.md, java/modules-and-jlink.md, java/reflection-and-strong-encapsulation.md, java/g1-vs-zgc-pauses.md]
tags: [learning-path, best-practices, code-review, coverage]
---

# Java decision map for writing and reviewing services

## Summary
**TL;DR:** Start from the decision you face. Each row names a case that would disprove "this code is correct"; try that case before switching syntax or reaching for a faster tool.

**Use this when:** learning Java for service work, reviewing a change that touches paging, concurrency or performance, diagnosing memory growth or a hang, moving a service to JDK 25, or separating what the specification promises from what one run showed.

## Scope
Lab runs use Java 21 without preview features on Temurin 21.0.13+9, the linux/arm64 build of the pinned image; on linux/amd64 the same pin gives Temurin 21.0.13.1+2. That holds for the service-practices lab; later branches ran on other builds, listed in the front matter and the References: row 12 on Temurin 21.0.13.1+2 and 25.0.5.1+2 (Windows x64 and linux/amd64), the troubleshooting labs on Temurin 21.0.13.1+2, and the HTTP client, logging, `jlink`, reflection and GC branches on Temurin 25.0.5.1+2 (`eclipse-temurin:25-jdk`, linux/amd64). (Updated on 2026-12-04: this sentence named only the Java 21 builds.) The JDBC lab adds pgJDBC 42.7.8 and PostgreSQL 18.7 in disposable containers. The JLS (*Java Language Specification*) defines the language and the Java SE API defines library contracts; both differ from numbers measured on one machine. This map covers service development, not every framework or JDK release. ✅[^jls][^api][^harness][^amd64]

## Catalog
| Step / review question | Decision to pin down | Case to try, and where it is explained |
|---|---|---|
| 1. Can the type represent a meaningless state? | Separate "absent", "rejected with a reason" and "could not read"; seal the hierarchy when the set of results is closed. ✅[^switch] | Add a result subtype and recompile the consumer. [Types and pipelines](types-and-pipelines.md) |
| 2. Is this a snapshot or a view? | Who owns the collection and its elements when the value is returned; a `record` is only shallowly immutable. ✅[^record] | Change the source list and a mutable element after construction. [Value contracts](values-and-errors.md) |
| 3. Equal by amount or by representation? | Unit, scale, rounding, and which fields define `equals` for keys. ✅[^decimal] | Pass `2.0`, `2.00`, `2.005`; mutate a field of a set element. [Value contracts](values-and-errors.md) |
| 4. Does the loop modify what it iterates? | Use `removeIf` or `Iterator.remove`; fail-fast is best effort. ✅[^arraylist] | Remove the second-to-last element in a for-each loop. [Types and pipelines](types-and-pipelines.md) |
| 5. Can two callers both check before either writes? | Name the state, the writers, the scope of the lock or constraint, and the atomic operation. ✅[^jmm][^insert] | Force both reads before either write; repeat with two database connections. [Synchronization](synchronization-and-virtual-threads.md) |
| 6. Does a timeout stop the work? | Who stops the worker, and what a timed-out write means for data. ✅[^cf] | `orTimeout` on a task that keeps running; `cancel(true)` on a `CompletableFuture`, a `FutureTask` and a `ForkJoinPool.submit` task. [Async timeouts](async-timeouts-and-cancellation.md) |
| 7. What limits throughput? | Separate I/O wait, CPU, quotas and pool waits; virtual threads add neither connections nor cores. ✅[^vt] | Change the number of tasks while keeping the downstream limit fixed. [Synchronization](synchronization-and-virtual-threads.md) |
| 8. "Faster" in which unit? | Same result first, then work counts, then latency and throughput as separate numbers. ✅[^jmh][^plan] | Include the index build if each request pays for it. [Measuring work](measuring-java-work.md) |
| 9. Next page or next batch of the same query? | Keyset token = boundary in a total order; fetch size = delivery of one result set; isolation = snapshot. ✅[^query][^iso][^navset] | Insert a newer row between two requests; keep fetch size but switch auto-commit on. [Java paging](pagination-in-java.md), [JDBC](jdbc-transactions-and-paging.md) |
| 10. Where is a failure in a chain of writes handled? | Commit and roll back on one connection; retry the whole transaction on serialization failure; reconcile an unknown commit. ✅[^retry] | Insert one row, make the second violate a constraint, confirm the first is gone. [Lab](service-lab.md) |
| 11. Is memory growing, or is a thread stuck? | Which memory or which wait: the `OutOfMemoryError` message names the exhausted area; container `ExitCode` 137 with `OOMKilled` true means the kernel killed the JVM and no heap dump was written; a starved pool reports no deadlock, so compare two thread dumps. ✅[^leaks][^leaklab] | Leak a map with `-Xmx1g` under `--memory=512m`; give a 2-thread pool tasks that wait on subtasks in the same pool. [Leaks and hangs](troubleshooting-leaks-and-hangs.md) |
| 12. Will the service start, and give the same results, on JDK 25? | Remove the launch options that stop JDK 25 (`-Djava.security.manager` in any form but `=disallow`, and `-Xnoagent`), switch the runtime while the class files stay at `--release 21`, then re-test the results that change without an error. ✅[^jep486][^upgradelab] | Run the same `--release 21` classes on JDK 21 and 25: compare which thread runs `CompletableFuture.supplyAsync` under `-XX:ActiveProcessorCount=1`, and what `TimeZone.getTimeZone("EST").toZoneId()` returns. [Upgrade checklist](upgrade-service-jdk-21-to-25.md), [launch options](jdk-25-launch-options.md), [behaviour changes](jdk-21-to-25-behaviour-changes.md) |

| Further branch | Official starting point | Depth in this topic |
|---|---|---|
| Primitive and reference types, boxing, arrays, conversions, operators; classes, interfaces, overloading and overriding, annotations, packages and modules, exceptions | [JLS for Java SE 21](https://docs.oracle.com/javase/specs/jls/se21/html/index.html) | Some type and error contracts have lab runs; look up syntax chapter by chapter in the JLS. |
| Standard library: text and Unicode, time, money, collections and streams, files and NIO; HTTP client, logging, reflection, service loading, JDBC | [Java SE 21 API](https://docs.oracle.com/en/java/javase/21/docs/api/index.html) | Data handling and JDBC have examples. Lab on Temurin 25: `HttpClient` connect and request timeouts in [HttpClient timeouts](httpclient-timeouts.md), and `System.Logger` backends and JUL levels in [System.Logger and JUL](system-logger-and-jul.md). Reflection, lookup only until 2026-12-04, now has a lab on Temurin 25: `setAccessible` into `java.lang.String` failing with `InaccessibleObjectException` and fixed by `--add-opens` but not `--add-exports`, named modules with `exports`, `opens` and `open module`, `privateLookupIn`, and the `sun.misc.Unsafe` warning, in [reflection and strong encapsulation](reflection-and-strong-encapsulation.md); error texts and fixes in [reflection access errors](reflection-access-errors.md). ✅[^reflectlab] |
| Toolchain and runtime: `javac`, JARs, module path, `jlink`, `jcmd`, JFR, GC, bytecode, class loading, JIT | [JDK 21 documentation](https://docs.oracle.com/en/java/javase/21/) | Compiling, JFR, JMH runs (short ones on arm64 and x86-64, a longer one with missing ids on x86-64, and both again natively on Windows x64) and one GC-ergonomics check (Serial chosen under a 1 GiB container limit on both architectures), all in [measuring Java work](measuring-java-work.md), are exercised; NMT, heap histograms and dumps, the OOM flags and thread dumps are exercised in [leaks and hangs](troubleshooting-leaks-and-hangs.md); GC behaviour was from documentation only until 2026-12-04; G1 and ZGC pauses, safepoints and CPU are now measured on Temurin 25 in [G1 vs ZGC pauses](g1-vs-zgc-pauses.md), summarized in [G1 or ZGC](g1-vs-zgc.md). ✅[^gclab] `jlink`, CDS archives and the collector chosen under four container limits were run on JDK 21 and 25, and the AOT cache on 25, in [upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md). Module graphs and a `jdeps` + `jlink` image for one modular app were run on 25 in [modules and jlink](modules-and-jlink.md). No packaging matrix or bytecode study; the collector comparison covers one heap size, two allocation rates and 2 CPUs only. |
| Deployment reality: boundary tests, many writers, missing or duplicate data, timeouts, rollback; database operations | [PostgreSQL map](../postgresql/field-map.md) | Fixtures with exact expected output. Spring, JPA and other ORMs, production load and multi-region networks need their own tests. |

## Lookup notes
"Documentation" means checked against the official specification or API. "Lab" means input, command, environment and output were recorded and asserted. "Choose" or "consider" is conditional design advice. Do not read a lookup row as a lab claim, and do not treat the lab's pinned versions as an upgrade recommendation.

## Takeaways
- In review, ask for one passing example **and one counter-example**. A single passing run does not cover every thread schedule, input size or JDK release.

## Verification status
- Verified: 15 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [The Java Language Specification, Java SE 21 Edition](https://docs.oracle.com/javase/specs/jls/se21/html/index.html) — Oracle, 2023. Backs: language scope. [^jls]
- [Java SE 21 & JDK 21 API Specification](https://docs.oracle.com/en/java/javase/21/docs/api/index.html) — Oracle, Java SE 21. Backs: library scope. [^api]
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) — OpenJDK, 2023. Backs: exhaustive type switches. [^switch]
- [Record](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Record.html) — Oracle, Java SE 21. Backs: shallow immutability. [^record]
- [BigDecimal](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html) — Oracle, Java SE 21. Backs: scale and equality. [^decimal]
- [ArrayList](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html) — Oracle, Java SE 21. Backs: fail-fast iterators are best effort. [^arraylist]
- [JLS Chapter 17: Threads and Locks](https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html) — Oracle, 2023. Backs: monitors and visibility. [^jmm]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — PostgreSQL Global Development Group, living. Backs: uniqueness enforced at the write. [^insert]
- [CompletableFuture](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) — Oracle, Java SE 21. Backs: timeouts and cancellation. [^cf]
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444) — OpenJDK, 2023. Backs: resources and throughput. [^vt]
- [Code Tools: jmh](https://openjdk.org/projects/code-tools/jmh/) — OpenJDK, living. Backs: benchmark scope. [^jmh]
- [Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html) — PostgreSQL Global Development Group, living. Backs: rows per plan node. [^plan]
- [Issuing a Query and Processing the Result](https://jdbc.postgresql.org/documentation/query/) — pgJDBC, living. Backs: cursor fetching. [^query]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — PostgreSQL Global Development Group, living. Backs: snapshots. [^iso]
- [NavigableSet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/NavigableSet.html) — Oracle, Java SE 21. Backs: `tailSet` for in-memory keyset paging. [^navset]
- [Serialization Failure Handling](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html) — PostgreSQL Global Development Group, living. Backs: what to retry. [^retry]
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486) — OpenJDK, JDK 24. Backs: row 12, a launch option that allows or enables the Security Manager stops the JVM. [^jep486]
- [Troubleshoot Memory Leaks](https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html) — Oracle, JDK 25 Troubleshooting Guide (the JDK 21 page has the same text). Backs: the `OutOfMemoryError` detail message names the exhausted area. [^leaks]
- [run.sh](../../research/java/service-practices/run.sh) — images, driver checksum and lab commands. [^harness]
- Lab check, 2026-12-02, Windows 11 x64 host with Docker Desktop's linux/amd64 engine — `docker buildx imagetools inspect` on the JDK digest pinned in `run.sh` listed `org.opencontainers.image.version` `21.0.13.1_2-jdk-resolute` for linux/amd64 and `21.0.13_9-jdk-resolute` for linux/arm64/v8; `java --version` in the amd64 container printed `Temurin-21.0.13.1+2`. Programs and outputs: [`research/windows-lab-2026-12/jvm-go/`](../../research/windows-lab-2026-12/jvm-go/README.md). Backs: the Temurin build per platform. [^amd64]
- Lab runs, 2026-12-03 — [diagnose.sh](../../research/java/troubleshooting/diagnose.sh) on Windows 11 x64 native (Smart App Control off) with Temurin 21.0.13.1+2, 42 PASS, 0 FAIL; [container.sh](../../research/java/troubleshooting/container.sh) on `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` with `--memory=512m --memory-swap=512m`, 28 PASS, 0 FAIL. Backs: `-Xmx1g` leak gave `ExitCode` 137, `OOMKilled` true and no heap dump; the starved pool's dumps reported no deadlock. [^leaklab]
- Lab runs, 2026-12-03 — [run.sh](../../research/java/upgrade-21-to-25/run.sh) and [cross.sh](../../research/java/upgrade-21-to-25/cross.sh) on Windows 11 x64 native (Smart App Control off) with the Temurin 21.0.13.1+2 and 25.0.5.1+2 Windows x64 zips, and [container.sh](../../research/java/upgrade-21-to-25/container.sh) and [container-cross.sh](../../research/java/upgrade-21-to-25/container-cross.sh) on `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` and `eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec`; outputs under `research/java/upgrade-21-to-25/out/`. Backs: row 12, `-Xnoagent` exits 1 on 25, class files from `javac` 21 print the same lines on 25 as those from `javac` 25 with `--release 21`, and the `CompletableFuture` and `EST` results differ. [^upgradelab]
- Lab runs, 2026-12-04 — [run.sh](../../research/java/reflection-limits-2026-12-04/run.sh) on `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), linux/amd64; outputs under `research/java/reflection-limits-2026-12-04/out/`: `r01-string-default.txt` line 7 (the exception), `r03-string-add-opens.txt` line 8 (`value.length=5`), `r04-string-add-exports.txt` line 7 (unchanged), `m1-closed.txt` to `m8-java-lang-to-app.txt` lines 5–9, `r14-lookup-default.txt` line 5, `u02-unsafe-alloc-default.txt` lines 4–7. Backs: the reflection branch. [^reflectlab]
- Lab runs, 2026-12-04 — [run-gc.sh](../../research/java/gc-pauses-2026-12-04/run-gc.sh) on the same Temurin 25 image, `--cpus=2 --memory=2g`, `-Xms1g -Xmx1g`, 3 alternating repeats of 60 s per collector at 400 and at 200 MB/s; medians in `research/java/gc-pauses-2026-12-04/out/main/summary.md` and `out/main-200/summary.md` from line 49 (pause max 94.324 ms for G1 against 0.039 ms for ZGC at 400 MB/s, line 57). Backs: the GC branch. [^gclab]

## Related
- [Java topic index](index.md)
- [Running the lab](service-lab.md)

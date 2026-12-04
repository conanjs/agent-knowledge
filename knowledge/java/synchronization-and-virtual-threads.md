---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Java SE 21 memory model and java.util.concurrent", "Lab: Eclipse Temurin 21.0.13+9", "JDK 24 monitor change noted separately", "Pinning detection (§4.1): Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2, linux/amd64 containers (2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-01
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [memory-model, happens-before, synchronized, volatile, atomics, locks, concurrent-collections, virtual-threads, backpressure]
---

# Java synchronization: seeing the latest value, owning the update, and limiting load

## Summary
**TL;DR:** Seeing another thread's write is not the same as owning the next write. Pick a mechanism that protects **one named rule**, then list every writer that could change the data without going through it. A lock inside one JVM protects nothing in another process; there the database has to hold the rule, with a constraint or a conditional update. ✅[^jls][^atomic][^db][^iso]

**Use this when:** two requests decrement the same stock, a counter loses increments, a cache is refreshed concurrently, or you consider virtual threads for blocking calls.

**Depth:** the three properties (visibility, atomicity, mutual exclusion), happens-before with a worked publish example, a forced interleaving that proves a lost update, a rule-to-tool table, one-JVM vs many-process scope, virtual threads and load limits, the JDK 21 vs 24 pinning change, and how to detect pinning on 21 and what JDK 25 still reports (with a run on both).

## 1. Two clerks selling the last seat

Three properties often get merged into "thread-safe":

| Property | Plain meaning | Example |
|---|---|---|
| Visibility | A later reader sees an earlier write | Clerk B sees that clerk A changed the board |
| Atomicity | An operation is seen as one indivisible step | "add one to the counter" cannot be split by another clerk |
| Mutual exclusion | Only one thread at a time runs a check-then-act section | Only one clerk at a time may check "seat free?" and then write "sold" |

Seeing "one seat left" on the board does not reserve the seat. ✅[^jls][^atomic]

*Happens-before* is a relation defined by the Java Language Specification (JLS) that says which writes a read is allowed to see; it is about ordering, not wall-clock time. An unlock of monitor `m` happens-before every later lock of the **same** `m`; a write to a `volatile` field `v` happens-before every later read of `v` in the synchronization order. Example with **one** writer: it sets `payload = 42`, then `ready = true` (volatile). A reader that reads `ready == true` from that write and then reads `payload` sees `42`, unless something wrote `payload` again. Resetting the flag to reuse it for later data does not give you a multi-writer protocol. ✅[^jls]

## 2. Proving a lost update instead of hoping to see one

| Step | Thread A | Thread B | Shared `value` |
|---|---|---|---|
| 1 | Reads `value` into a local: 0 | | 0 |
| 2 | Waits at the barrier | Reads `value`: 0; both have now read | 0 |
| 3 | Writes `0 + 1` | Writes `0 + 1` | **1**, after two increments |

The lab puts a `CyclicBarrier(2)` **between** the read and the write of a `volatile int`, which forces exactly this schedule. The same two tasks also call `AtomicInteger.incrementAndGet()` on another counter. Final values: **1** for the volatile field, **2** for the atomic. The `volatile` keyword gave visibility but not atomic read-modify-write. A loop test that runs many times without failing does not prove the code is safe; a forced schedule does show the bug exists. ✅[^jls][^atomic][^lab]

## 3. Choose where the rule lives

| Rule to protect | Tool and its condition | Counter-example |
|---|---|---|
| Publish **one** configuration snapshot | Swap a `volatile` reference to a new object that is not changed after publication; read the reference once, then read its fields from that local copy. ✅[^jls] | Mutating list elements in place through a volatile reference does not make that sequence atomic. |
| An exact counter, or a quota on one number | `incrementAndGet` for increments; for a quota, `compareAndSet` in a retry loop, or a lock. ✅[^atomic] | `if (n.get() > 0) n.decrementAndGet()` is **two** operations: two threads can both see the same positive value. `LongAdder.sum()` is not an atomic snapshot under concurrent updates; it suits statistics, not ticket issuing. ✅[^adder] |
| Several fields of one object must agree | `synchronized` around the **whole** check and update; every related read and write uses the same monitor. `ReentrantLock` adds timed and interruptible waits; call `unlock()` in `finally` after a successful `lock()`. ✅[^jls][^lock] | Locking `this` on two different objects does not protect one seat. Avoid holding a lock across slow I/O when the I/O does not need exclusivity. |
| One mapping per key | `ConcurrentHashMap.putIfAbsent` or `compute` on that key; keep the update function short, and never let it modify the same map. ✅[^chm] | `containsKey` then `put` is not one atomic step; two `compute` calls on two keys are not one transaction. |
| Many processes share a record | Put the rule in the database: a unique key ✅[^db][^jdbc], or `UPDATE … WHERE <condition>` and check the update count (in PostgreSQL Read Committed, a concurrent updater waits and re-checks the `WHERE` clause ✅[^iso]), committed with the related data. | A monitor in JVM A means nothing to JVM B. Two `SELECT`s that both see "free" reserve nothing. |

One seat inside **one JVM** (Java Virtual Machine):

```java
synchronized boolean reserve() {   // every caller uses the same instance
    if (!available) return false;
    available = false;
    return true;
}
```

24 tasks on the same instance: exactly **1** succeeds. In the database lab, two separate connections both read "no row", then both insert; exactly **1** row results, and that comes from the primary key, not from any Java monitor. Choose the place where every writer meets. ✅[^lab][^jdbc][^db]

## 4. Virtual threads are not a load limit

On JDK 21, virtual threads are scheduled by the JDK onto platform threads. For tasks that mostly **wait** on I/O, one virtual thread per task represents many waiting tasks without one OS thread each. When every task is computing, more virtual threads do not add CPU cores. They are not meant to be pooled; the thing to bound is usually the resource behind them. ✅[^vt]

**Design example:** an external service allows 8 concurrent calls **per instance**. Wrap the call in `Semaphore(8)`: enter only after `tryAcquire(timeout, unit)` succeeds, `release()` in `finally` only on that branch, and return an explicit overload response on timeout. With 4 independent instances, 4 such semaphores allow up to **32** calls in total, not 8. A thread pool with an unbounded queue can build a backlog even with a fixed number of workers; bound waiting time and accepted work, not only running threads. ✅[^sem][^pool][^vt]

| Situation | Do not conclude |
|---|---|
| JDK 21: a virtual thread blocks inside `synchronized` | It can *pin* its carrier platform thread. ✅[^vt] JDK **24** (JEP 491) reworked monitors so blocking inside `synchronized` no longer pins; the JDK 24 guide lists pinning only while a `native` method or a foreign function runs, and JEP 491 still lists rare cases where blocking pins: loading a class while resolving a symbolic reference, blocking inside a class initializer, and waiting for another thread to initialize a class. Advice written for JDK 21 does not carry over unchanged. ✅[^pin][^vt24] |
| Cancelling or timing out a task | See [async timeouts and cancellation](async-timeouts-and-cancellation.md): waiting less is not stopping the work. |

### 4.1 Finding pinning on JDK 21, and what is left of it on JDK 25

A pinned virtual thread is like a taxi driver who cannot hand the car to another driver while waiting at a red light: the carrier platform thread stays occupied while the virtual thread waits. JDK 21 has two ways to see it; JDK 24 and later keep only one:

| Tool | JDK 21 | JDK 24 and later |
|---|---|---|
| `-Djdk.tracePinnedThreads=full` | Prints a complete stack trace when a thread blocks while pinned, marking native frames and frames that hold monitors. ✅[^vt21][^vt] | Removed by JEP 491: setting it on the command line has no effect. ✅[^pin] |
| `-Djdk.tracePinnedThreads=short` | Prints only the problem frames. ✅[^vt21][^vt] | Removed, as above. ✅[^pin] |
| JFR (JDK Flight Recorder) event `jdk.VirtualThreadPinned` | Recorded when a virtual thread stays pinned longer than a threshold; enabled by default with a threshold of 20 ms, so shorter pins are not recorded. ✅[^vt21] | Kept for the pinning that remains (for example native code calling back into Java that then blocks); JEP 491 adds the reason for the pinning and the carrier thread to the event. The JDK 25 guide still lists the event with the same default. ✅[^pin][^vt25] |

**Lab, JDK 21 vs 25** (Temurin 21.0.13.1+2 and 25.0.5.1+2 in Linux containers; one virtual thread sleeps 200 ms in the place named in the first column, run with each flag value and with a JFR recording using `settings=default`). ✅[^pinlab]

| Where the virtual thread blocks | JDK 21 | JDK 25 |
|---|---|---|
| Inside `synchronized` | `full`: `VirtualThread[#20,vt-monitor]/runnable@ForkJoinPool-1-worker-1 reason:MONITOR`, then the whole stack, with `Pinning.lambda$main$0(Pinning.java:28) <== monitors:1` on the frame that holds the monitor. `short`: the same first line and only that frame. JFR: 1 event | Nothing printed with either value, exit 0. JFR: 0 events |
| Inside a class initializer (`static {}`) | `reason:NATIVE`; `short` shows only `Pinning$SlowInit.<clinit>(Pinning.java:14)`. JFR: 1 event | Nothing printed. JFR: 1 event, `pinnedReason = "VM call to Pinning$SlowInit.<clinit> on stack"`, `blockingOperation = "LockSupport.park"`, `carrierThread = "ForkJoinPool-1-worker-1"` |
| In a Java comparator that C `qsort` calls back through the FFM (Foreign Function & Memory) API, an *upcall* | Not run: the FFM API is a preview API in 21 | Nothing printed. JFR: 1 event, `pinnedReason = "Native or VM frame on stack"` |
| Nowhere special (control) | Nothing printed; 0 events | Nothing printed; 0 events |

The class-initializer row is one of the cases JEP 491 lists as still pinning; the JDK 25 guide's sentence names only native methods and foreign functions, and on 25 this case still produced a pinned event. ✅[^pin][^vt25][^pinlab] In `jfr metadata`, the event has four fields on 21 (`startTime`, `duration`, `eventThread`, `stackTrace`) and seven on 25, which adds `blockingOperation`, `pinnedReason` and `carrierThread`; both JDKs ship `default.jfc` and `profile.jfc` with the event enabled at `20 ms`. ✅[^pinlab] So a service that moves to 25 with `-Djdk.tracePinnedThreads` still set gets no output and no warning. To see what still pins, record with JFR (for example `java -XX:StartFlightRecording:filename=rec.jfr,settings=default …`) and read the event with `jfr print --events jdk.VirtualThreadPinned rec.jfr`; on 25 its `pinnedReason` says why. ✅[^pinlab][^pin]

## References
- [JLS Chapter 17: Threads and Locks](https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html) — Oracle, 2023. Backs: monitors, volatile, happens-before (§17.4.5). [^jls]
- [AtomicInteger](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/AtomicInteger.html) — Oracle, Java SE 21. Backs: atomic increment, compare-and-set. [^atomic]
- [LongAdder](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html) — Oracle, Java SE 21. Backs: statistics vs control. [^adder]
- [ReentrantLock](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantLock.html) — Oracle, Java SE 21. Backs: ownership, `unlock` in `finally`. [^lock]
- [ConcurrentHashMap](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentHashMap.html) — Oracle, Java SE 21. Backs: atomic per-key operations. [^chm]
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444) — OpenJDK, 2023. Backs: I/O-bound tasks, no pooling, pinning on 21; §4.1 the `full` and `short` values of `jdk.tracePinnedThreads` (read 2026-12-04). [^vt]
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491) — OpenJDK, delivered in JDK 24; read 2026-12-04. Backs: monitor change; the remaining pinning cases listed under Future Work; §4.1 `jdk.tracePinnedThreads` removed with no effect when set, `jdk.VirtualThreadPinned` kept and enhanced with the reason and the carrier thread. [^pin]
- [Virtual Threads, JDK 24](https://docs.oracle.com/en/java/javase/24/core/virtual-threads.html) — Oracle, Java SE 24. Backs: pinning only while a `native` method or foreign function runs. [^vt24]
- [Virtual Threads, JDK 21](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html) — Oracle, Java SE 21, read 2026-12-04. Backs: §4.1 `-Djdk.tracePinnedThreads=full` and `short`; `jdk.VirtualThreadPinned` enabled by default with a 20 ms threshold. [^vt21]
- [Virtual Threads, JDK 25](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html) — Oracle, Java SE 25, read 2026-12-04. Backs: §4.1 `jdk.VirtualThreadPinned` still listed, enabled by default with a 20 ms threshold; pinning only while a native method or foreign function runs. [^vt25]
- [Semaphore](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html) — Oracle, Java SE 21. Backs: permits. [^sem]
- [ThreadPoolExecutor](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html) — Oracle, Java SE 21. Backs: queues and saturation. [^pool]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — PostgreSQL Global Development Group, living. Backs: conflict handling where the write happens. [^db]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — PostgreSQL Global Development Group, living. Backs: under Read Committed a concurrent `UPDATE` waits for the first updater and re-evaluates its `WHERE` clause. [^iso]
- [PracticesLab.java](../../research/java/service-practices/PracticesLab.java) — forced interleaving, 24 reservations. [^lab]
- [JdbcBoundaryLab.java](../../research/java/service-practices/JdbcBoundaryLab.java) — two-connection claim; no network failure is simulated. [^jdbc]
- [Pinning detection lab](../../research/java/vthread-pinning-2026-12-04/README.md), 2026-12-04 — Windows 11 x64 host, Docker Desktop 29.9.2 linux/amd64; `eclipse-temurin:21-jdk@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` (Temurin 21.0.13.1+2) and `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2). `run.sh` runs `src/Pinning.java` (`monitor`, `clinit`, `plain`) on both and `src/NativePin.java` (`native`, FFM upcall) on 25, each with `-Djdk.tracePinnedThreads=full`, `=short` and a JFR recording. Raw outputs: `out/jdk21-trace-full-monitor.txt` lines 3 and 10, `out/jdk21-trace-short-monitor.txt` lines 3–4, `out/jdk21-trace-short-clinit.txt` lines 3–4, `out/jdk25-trace-*-*.txt` (no trace lines), `out/jdk21-jfr-monitor.txt` line 10 and `out/jdk25-jfr-monitor.txt` line 10 (event counts 1 and 0), `out/jdk25-jfr-clinit.txt` lines 11 and 16–18, `out/jdk25-jfr-native.txt` lines 11 and 17, `out/jdk21-jfr-metadata.txt` and `out/jdk25-jfr-metadata.txt` (fields, `threshold 20 ms`). [^pinlab]

## Related
- [Async timeouts and cancellation](async-timeouts-and-cancellation.md)
- [JDBC transactions and paging](jdbc-transactions-and-paging.md)

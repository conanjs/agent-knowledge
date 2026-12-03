---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["HotSpot JDK 21: Temurin 21.0.13.1+2 on Windows 11 x64 native (Smart App Control off) and in eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0 (Linux x86-64)", "JDK 25 differences: Temurin 25.0.5.1+2 in eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec", "Containers: Docker Desktop 29.9.2, cgroup v2, kernel 6.18.58.1-microsoft-standard-WSL2"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [troubleshooting, memory-leak, outofmemoryerror, heap-dump, heap-histogram, thread-dump, deadlock, starvation, jcmd, jfr, nmt, containers, oom-kill]
---

# Diagnosing Java memory leaks, hangs and OutOfMemoryError with JDK tools

## Summary
**TL;DR:** Decide what failed before you collect more data. A Java `OutOfMemoryError` names the memory pool that ran out. A kernel OOM kill leaves exit code 137, `OOMKilled` true and no Java message at all. A hang leaves a live process whose threads do not move. For a heap leak, two `jcmd GC.class_histogram` snapshots show which class keeps growing, and a JFR dump with `path-to-gc-roots=true` shows which field holds it. For a hang, take several `jcmd Thread.print -l` dumps: a lock cycle prints `Found N deadlocks.`, but a starved thread pool prints no deadlock, only the same `WAITING` stacks in every dump. ✅[^leaks][^win][^ctr]

**Use this when:** heap use keeps rising, an `OutOfMemoryError` appears in a log, a container restarts with exit code 137, or requests stop completing while the process stays up.

**Not this doc:** measuring CPU work, JMH and collector basics → [Measuring Java work](measuring-java-work.md); locks, atomics and virtual threads as a design topic → [Synchronization and virtual threads](synchronization-and-virtual-threads.md); timeouts that do not stop the work → [Async timeouts](async-timeouts-and-cancellation.md).

## Goal & prerequisites
**End state:** you know which kind of failure you have (heap leak or undersized heap, memory outside the heap, kernel OOM kill, lock deadlock, starved pool), and you hold the evidence for it: histograms, a recording with paths to GC roots, a heap dump, thread dumps, a Native Memory Tracking (NMT) diff, or the container's exit state.

**Plain-English pictures for the terms used below:**

| Term | Picture | What it looks like in the lab |
|---|---|---|
| Heap histogram | A stock count per product in a warehouse; two counts an hour apart show which shelf keeps filling | `4:  20000  480000  LeakLab$Session` (row, instances, bytes, class) |
| Path to a GC root | Following "who is holding this box" until you reach someone the collector never removes, such as a static field | `SESSIONS : java.lang.Class Class Name: LeakLab` at the end of a JFR sample |
| Thread dump | A photo of every worker and what each waits for; two photos a few seconds apart show who has not moved | `java.lang.Thread.State: WAITING (parking)` at `FutureTask.get` in both dumps |
| NMT | An expense ledger of the JVM's memory outside the object heap | `Other (reserved=64MB +64MB, committed=64MB +64MB)` |
| OOM kill | The kernel removes a process without warning when its cgroup reaches the memory cap | `Memory cgroup out of memory: Killed process … (java)` in `dmesg` |

**Tools and access:**
- The JDK tools of the target's own JDK: `jcmd`, `jfr`, and the older `jstack` and `jmap`. `jcmd` must run on the same machine, with the same effective user and group as the target JVM. ✅[^jcmd21] Oracle's guide calls `jstack`, `jinfo` and `jmap` experimental and recommends `jcmd` instead. ✅[^tools]
- The process id (PID): `jcmd` with no arguments, or `jcmd -l`, lists local JVMs, but not JVMs in a separate Docker process. ✅[^jcmd21] For those, run the tool inside the container, for example `docker exec <container> jcmd 1 Thread.print`; in the lab the application was PID 1 there. ✅[^ctr]

**Start flags to set before an incident** (the guide's preparation list: heap dump on `OutOfMemoryError`, a continuous flight recording, `-Xlog:gc*`, and the exact version and flags printed at start ✅[^prep]):

```
-XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps   # a directory gets java_pid<pid>.hprof
-XX:StartFlightRecording                                   # continuous recording, default settings
-Xlog:gc*:file=gc.log
-XX:+ExitOnOutOfMemoryError                                # only if a supervisor restarts the process
```

- `HeapDumpPath` defaults to `java_pid<pid>.hprof` in the working directory. ✅[^java21] In a container, point it at a mounted volume: the lab's dump reached the Windows host through a bind mount. ✅[^ctr]
- `ExitOnOutOfMemoryError` makes the JVM exit on the first out-of-memory error thrown from the JVM, for teams that prefer a restart to handling the error. ✅[^globals][^relnotes]
- NMT is off by default, cannot be started later with `jcmd`, and costs 5–10% performance, so enable it only where that cost is acceptable. ✅[^nmt]

**Lab used for every "lab" statement below** (2026-12-03, correctness only, no timings): `research/java/troubleshooting/diagnose.sh` ran the same checks on Temurin 21.0.13.1+2 natively on Windows 11 x64, and in 512 MiB Linux containers of the pinned JDK 21 and JDK 25 images; `container.sh` ran the container-only cases on the JDK 21 image. ✅[^win][^lnx21][^lnx25][^ctr]

## Steps

### 1. Classify the failure from what you already have
| Evidence | Meaning | Next |
|---|---|---|
| `java.lang.OutOfMemoryError: Java heap space` | An object could not be allocated in the heap: a leak, or a heap too small for the load ✅[^leaks] | Steps 2–4 |
| `java.lang.OutOfMemoryError: GC overhead limit exceeded` | Over about 98% of the time in GC while recovering under 2% of the heap, five collections in a row ✅[^leaks] | Steps 2–4 |
| `java.lang.OutOfMemoryError: Metaspace` or `Compressed class space` | Class metadata ran out; count classes per loader with `jcmd <pid> VM.classloader_stats` ✅[^leaks] | (not in the lab) |
| `java.lang.OutOfMemoryError: Cannot reserve 1048576 bytes of direct buffer memory (allocated: 33554432, limit: 33554432)` | The direct `ByteBuffer` limit was reached ✅[^bits][^win] | Step 5 |
| `Terminating due to java.lang.OutOfMemoryError: Java heap space`, exit code 3 | `-XX:+ExitOnOutOfMemoryError` fired ✅[^debugcpp][^win] | Steps 2–4 |
| Exit code 137, `OOMKilled` true, no `OutOfMemoryError` line, no heap dump | The kernel's OOM killer stopped the process at the container's memory limit ✅[^ctr][^cgroup] | Step 6 |
| Exit code 137, `OOMKilled` false | Some other sender's `SIGKILL`, for example `docker kill` ✅[^ctr] | Not memory |
| Process up, requests not completing | A hang | Step 7 |

137 is 128 + 9: `SIGKILL` is signal 9 on x86 and ARM ✅[^signal], a shell reports 128 + N for a command killed by signal N ✅[^bash], and Docker recorded 137 both for the OOM kill and for `docker kill -s KILL`. ✅[^ctr]

### 2. Confirm that the live set grows: two class histograms
```
jcmd <pid> GC.class_histogram > histo-1.txt
# keep the load steady for a known interval
jcmd <pid> GC.class_histogram > histo-2.txt
```
`GC.class_histogram` counts only reachable objects unless you add `-all`, and its impact is "High", growing with heap size. ✅[^jcmd21] A leak shows as a live set (heap in use after a full collection) that keeps rising under steady load, and a sequence of histograms shows the trend. ✅[^leaks] `jmap -histo:live <pid>` is the older equivalent. ✅[^jmap][^tools]

Lab, native Windows, a static `HashMap` that gains 10,000 sessions per round (`LeakLab`): ✅[^win]

```
histo-1.txt    6:         10000         240000  LeakLab$Session
histo-2.txt    1:         31045       21562696  [B (java.base@21.0.13.1)
               2:         22608         723456  java.util.HashMap$Node (java.base@21.0.13.1)
               3:         20292         487008  java.lang.Long (java.base@21.0.13.1)
               4:         20000         480000  LeakLab$Session
```

How to read it: `[B` (byte arrays) is first by bytes because each session holds a 1 KiB payload, but the byte-array row also contains the JVM's own arrays. The application class is the clue: `LeakLab$Session` grew by exactly 10,000, and so did `HashMap$Node` (12,608 → 22,608) and `Long` (10,292 → 20,292), which points at map entries keyed by a `Long`. `jmap -histo:live` printed the same 20,000. The Linux JDK 21 and JDK 25 runs counted the same 10,000 and 20,000 sessions. ✅[^win][^lnx21][^lnx25]

### 3. Find what holds the objects: JFR with paths to GC roots
```
java -XX:StartFlightRecording=settings=profile ...     # or later: jcmd <pid> JFR.start settings=profile
jcmd <pid> JFR.dump filename=leak.jfr path-to-gc-roots=true
jfr print --events jdk.OldObjectSample leak.jfr
```
JFR must already be recording when the leak happens. Oracle puts JFR's overhead below 1% and calls it safe to keep on in production; `settings=profile` adds the allocation stack trace, usually at below 2%; `path-to-gc-roots=true` costs about as much as a full collection. ✅[^leaks] Write the option with a final **s**: the JDK 21 `jcmd` man page spells it `path-to-gc-root`, but Temurin 21.0.13.1 answered that spelling with `Unknown argument 'path-to-gc-root' in diagnostic command.`, wrote no file, and still exited 0. `jcmd <pid> help JFR.dump` lists `path-to-gc-roots`, and so do the JDK 25 `jcmd` man page and the `java` man page. The JDK 25 image rejected the singular the same way. ✅[^jcmd21][^jcmd25][^java21][^win][^lnx25]

Lab sample (native Windows): ✅[^win]

```
object =  [
  byte[1024]
  payload : LeakLab$Session
  value : java.util.HashMap$Node
  [355] : java.util.HashMap$Node[32768]
  table : java.util.HashMap Size: 20000
  SESSIONS : java.lang.Class Class Name: LeakLab
]
stackTrace = [
  LeakLab.main(String[]) line: 29
]
```

Read it top-down: the sampled object, then each object that refers to it and through which field. The last line is the holder: the static field `SESSIONS` of class `LeakLab`. `Size: 20000` agrees with the histogram, and the stack trace names the line that calls `put`. Oracle's guide also suggests checking that `lastKnownHeapUsage` rises across samples and that the objects were not allocated at startup. ✅[^leaks][^win]

### 4. Keep a heap dump for offline analysis
```
jcmd <pid> GC.heap_dump /dumps/live.hprof    # reachable objects only; add -all for unreachable ones too
```
`GC.heap_dump` writes HPROF format and requests a full collection unless `-all` is given; JDK 21 offers `-gz` and `-overwrite`, and JDK 25 adds `-parallel` and `%p` in the file name. ✅[^jcmd21][^jcmd25]

Lab, `-Xmx64m -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=.`: ✅[^win]

```
java.lang.OutOfMemoryError: Java heap space
Dumping heap to .\java_pid11084.hprof ...
Heap dump file created [72363641 bytes in 0.058 secs]

Exception: java.lang.OutOfMemoryError thrown from the UncaughtExceptionHandler in thread "main"
```

The process exited with code 1. In the Linux containers the same case printed a normal `Exception in thread "main" java.lang.OutOfMemoryError: Java heap space` with the `LeakLab.main` frame instead of the last line. ✅[^lnx21][^lnx25] With `-XX:+ExitOnOutOfMemoryError` added, the dump was still written first, then `Terminating due to java.lang.OutOfMemoryError: Java heap space` and exit code 3, which matches HotSpot's source: dump, then print, then exit 3 without running cleanup hooks. ✅[^win][^debugcpp] Each dump started with the bytes `JAVA PROFILE 1.0.2`; the live dump at 20,000 sessions was about 31 MB. ✅[^win] To read a dump, Oracle's guide points to third-party tools, names Eclipse Memory Analyzer (MAT) and YourKit as examples, and recommends none. ✅[^leaks]

### 5. Memory outside the heap: NMT and the direct-buffer limit
```
java -XX:NativeMemoryTracking=summary ...
jcmd <pid> VM.native_memory baseline
jcmd <pid> VM.native_memory summary.diff scale=MB
```
NMT tracks the JVM's own allocations, not those of third-party native code or the JDK class libraries. ✅[^nmt] Its "Other" category is "memory not covered by another category". ✅[^tools]

Lab, 64 MiB of `ByteBuffer.allocateDirect` after the baseline, native Windows: ✅[^win]

```
Total: reserved=1551MB +64MB, committed=208MB +64MB
-                 Java Heap (reserved=64MB, committed=64MB)
-                     Other (reserved=64MB +64MB, committed=64MB +64MB)
```

Direct buffers showed up as `Other`, and only `Other` grew; the Linux JDK 21 and JDK 25 runs printed the same `Other … +64MB` line. ✅[^win][^lnx21][^lnx25] A native leak in third-party code would not appear here at all. ✅[^nmt]

**The direct-buffer limit.** Without `-XX:MaxDirectMemorySize`, the JDK sets the limit to `Runtime.getRuntime().maxMemory()`. ✅[^vmjava] That value depends on the collector: with `-Xmx64m` it was 67,108,864 bytes natively, where `GC.heap_info` showed `garbage-first heap` (G1), and 64,880,640 in the 512 MiB container, where it showed Serial's `def new generation` (JDK 25 prints `DefNew`), so the same 64 MiB allocation that passed on Windows failed in the container with `Cannot reserve 1048576 bytes of direct buffer memory (allocated: 63963136, limit: 64880640)`. Set the limit explicitly. ✅[^win][^lnx21][^lnx25]

**The direct-buffer error bypasses the OOM flags.** `HeapDumpOnOutOfMemoryError` and `ExitOnOutOfMemoryError` act on out-of-memory errors thrown from the JVM ✅[^globals], while this one is thrown by Java code in `java.nio.Bits.reserveMemory`. ✅[^bits] With both flags set and `-XX:MaxDirectMemorySize=32m`, all three lab runs printed an ordinary stack trace and exited with code 1, with no heap dump and no `Terminating` line. ✅[^win][^lnx21][^lnx25]

### 6. In a container: the limit, the heap size and the OOM kill
Check what the JVM sees under the limit:

```
docker run --rm --memory=512m --memory-swap=512m eclipse-temurin:21 java -XshowSettings:system -version
docker run --rm --memory=512m --memory-swap=512m eclipse-temurin:21 java -XX:+PrintFlagsFinal -version
```

The lab printed `Provider: cgroupv2` and `Memory Limit: 512.00M`. `MaxHeapSize` was 134,217,728 bytes (25%) by default, 402,653,184 with `-XX:MaxRAMPercentage=75` and 536,870,912 with `=100`, and ergonomics chose the Serial collector. ✅[^ctr] Container detection is on by default on Linux, and `MaxRAMPercentage` (default 25) is a share of the smallest of physical memory, the container limit and 128 GB. ✅[^java21] Setting `--memory-swap` equal to `--memory` removes swap; leaving it unset lets the container use as much swap again as `--memory`, if the host has swap. ✅[^docker]

After a container stops:

```
docker inspect --format '{{.State.ExitCode}} {{.State.OOMKilled}}' <container>
```

`OOMKilled` tells whether a process in the container was killed for running out of memory since the container last started. ✅[^api] Lab results, every container limited to 512 MiB without swap: ✅[^ctr]

| Run | Last Java output | ExitCode | OOMKilled | Heap dump |
|---|---|---:|---|---|
| Leak, default heap (128 MiB), dump and exit flags | `Terminating due to java.lang.OutOfMemoryError: Java heap space` | 3 | false | Written to the bind mount |
| Leak, `MaxRAMPercentage=75` | `Terminating due to …` | 3 | false | Not requested |
| Leak, `MaxRAMPercentage=100` | `Terminating due to …` | 3 | false | Not requested |
| Leak, `-Xmx1g`, dump and exit flags | None | 137 | true | None, although requested |
| 64 MiB heap, 768 MiB of direct buffers, `MaxDirectMemorySize=1g` | Progress stopped after `direct MiB=448` | 137 | true | None |
| `docker kill -s KILL` on `sleep 300` | — | 137 | false | — |
| Java under `sh -c` that prints its exit code | Shell: `java exit=137`; `memory.events`: `oom_kill 1` | 0 | true | — |

How to read it: once the kernel kills the process, no Java code runs, so neither the heap dump nor the `Terminating` line appears. The 100% run reached a Java `OutOfMemoryError` before the kernel acted, so a heap as large as the limit was not killed here; that does not make it safe, because both runs that asked for more than 512 MiB (a 1 GiB heap, or 64 MiB of heap plus 768 MiB of direct buffers) were killed. The last row shows why the exit code alone misleads: the shell survived, so the container exited 0, while `OOMKilled` and the cgroup's `memory.events` still recorded the kill. In cgroup v2, when usage reaches `memory.max` and cannot be reduced, the OOM killer runs in that cgroup, and `oom_kill` counts the processes it killed. ✅[^ctr][^cgroup]

**Kernel log.** `dmesg` in an ordinary container failed with `dmesg: read kernel buffer failed: Operation not permitted`; with `--cap-add SYSLOG` it worked. Filter by the container's full ID, because Docker Desktop's kernel log holds every container's kills. The two lines for the `-Xmx1g` container: ✅[^ctr]

```
oom-kill:constraint=CONSTRAINT_MEMCG,…,task_memcg=/…/docker/<container id>,task=java,pid=…,uid=0
Memory cgroup out of memory: Killed process … (java) total-vm:…kB, anon-rss:…kB, file-rss:…kB, …
```

**Inside a running container.** With 256 MiB of direct buffers and a 64 MiB heap, `docker exec <container> jcmd 1 VM.native_memory summary.diff scale=MB` showed `Java Heap (reserved=64MB, committed=8MB)` and `Other (reserved=256MB +256MB, committed=256MB +256MB)`; the cgroup's `memory.current` was 293,867,520 bytes and `docker stats` showed `278.4MiB / 512MiB`. The heap was not what filled the container. ✅[^ctr]

### 7. Hangs: several thread dumps, compared
```
jcmd <pid> Thread.print -l > dump-1.txt
# a few seconds later
jcmd <pid> Thread.print -l > dump-2.txt
```
Take several dumps before restarting. ✅[^prep] `-l` adds `java.util.concurrent` locks ✅[^jcmd21]; `jstack -l <pid>` is the older equivalent. ✅[^jstack][^tools] On a Windows console, Ctrl+Break prints the same kind of dump to standard output. ✅[^tools] States: `BLOCKED` waits for a monitor lock, `WAITING` waits indefinitely for another thread's action, `TIMED_WAITING` waits with a time limit. ✅[^tools]

**Lock cycles.** `HangLab deadlock` takes two monitors in opposite orders on two threads, and two `ReentrantLock`s the same way on two more. Plain `Thread.print` already reported both cycles: ✅[^win]

```
Found one Java-level deadlock:
"pay-orders-then-stock":
  waiting to lock monitor 0x… (object 0x…, a HangLab$StockLock),
  which is held by "pay-stock-then-orders"
…
Found one Java-level deadlock:
"ship-invoices-then-ledger":
  waiting for ownable synchronizer 0x…, (a java.util.concurrent.locks.ReentrantLock$NonfairSync),
  which is held by "ship-ledger-then-invoices"
…
Found 2 deadlocks.
```

Without `-l`, only the deadlock report named who held each `ReentrantLock`; the per-thread sections did not. With `-l`, each thread ended with `Locked ownable synchronizers:` and the address of the lock it held. `jstack -l` printed the same two cycles. The Linux JDK 21 and JDK 25 runs gave the same report, apart from JDK line numbers. ✅[^win][^lnx21][^lnx25]

**A starved pool has no cycle to find.** `HangLab starvation` gives a fixed pool of 2 threads two tasks that each submit a subtask to the same pool and wait for it. The program saw `outerTasks=2 done=0 queued=2`. Neither dump mentioned a deadlock; both pool threads were `WAITING (parking)` at `java.util.concurrent.FutureTask.get`, with identical stacks in dumps taken 2 seconds apart, while the subtasks sat in the queue behind them. ✅[^win][^lnx21][^lnx25]

**Virtual threads are not in `Thread.print`.** With 200 virtual threads parked on a latch, `Thread.print` listed none of them and `jcmd <pid> Thread.dump_to_file -format=json threads.json` listed all 200. ✅[^win] JEP 444 explains why: the traditional dump was not extended to virtual threads, and the new dump leaves out object addresses and locks. ✅[^jep444][^vt] The command's help lists the formats `plain` (the default) and `json`. ✅[^win] On JDK 25 each JSON thread entry also carried `"state"` and, for parked threads, `"parkBlocker"`; the JDK 21 file had neither field. ✅[^lnx25][^lnx21]

## Verify
Run the checks against a JDK and expect zero failures:

```
bash research/java/troubleshooting/diagnose.sh "<jdk>/bin" <new-empty-dir>       # Git Bash on Windows, or Linux
bash research/java/troubleshooting/container.sh <image@digest> <new-empty-dir>   # needs Docker
```

Expected lines include:

```
PASS histogram 2 counts 20000 LeakLab$Session (got 20000)
PASS the singular path-to-gc-root is rejected
PASS VM printed Terminating due to java.lang.OutOfMemoryError: Java heap space
PASS exactly one NMT category grew by +64MB committed: 'Other'
PASS Thread.print reports Found 2 deadlocks.
PASS orders-pool-1 has the same stack in both dumps
PASS Thread.dump_to_file JSON lists all 200
== result: 0 failed check(s)
```

and, from `container.sh`, `PASS ExitCode 137 with OOMKilled false` for `docker kill` and `PASS container ExitCode 0 yet OOMKilled true` for the shell wrapper. On 2026-12-03, `diagnose.sh` passed 42 checks natively on Windows, in the JDK 21 container and in the JDK 25 container, and `container.sh` passed 28 checks on the JDK 21 image. ✅[^win][^lnx21][^lnx25][^ctr]

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `Unknown argument 'path-to-gc-root' in diagnostic command.`, no file, `jcmd` exit code 0 | The JDK 21 man page's spelling; the option is `path-to-gc-roots` ✅[^jcmd21][^win] | Use the plural; check `jcmd <pid> help JFR.dump` |
| The OOM shows only `Exception: java.lang.OutOfMemoryError thrown from the UncaughtExceptionHandler in thread "main"`, no stack trace | The handler that prints the trace failed too, with the heap still full. Seen in both native Windows heap OOMs without `ExitOnOutOfMemoryError`, and in the Linux runs with JFR recording; the Linux runs without JFR printed the trace ✅[^win][^lnx21][^lnx25] | Use the heap dump and histograms; the guide's "a stack trace is printed" did not always hold ✅[^leaks] |
| No usable recording after a heap OOM, even with `dumponexit=true` | Natively on Windows no `.jfr` file appeared; in both Linux containers a 0-byte file did. With `ExitOnOutOfMemoryError` the JVM exits without cleanup hooks ✅[^win][^lnx21][^lnx25][^debugcpp] | Dump while the process lives: `jcmd <pid> JFR.dump`. The guide says the `hs_oom_pid` recording is written "often, but not always" ✅[^leaks] |
| `java.io.IOException: non existent JVM pid` | The target had already exited (seen when a lab program died before `jcmd` ran) ✅[^lnx21] | Check the application log for the exit first |
| `jcmd -l` on the host does not show the container's JVM | `jcmd -l` skips JVMs in a separate Docker process ✅[^jcmd21] | `docker exec <container> jcmd 1 …` |
| `dmesg: read kernel buffer failed: Operation not permitted` | Reading the kernel log needs `CAP_SYSLOG` ✅[^ctr] | `--cap-add SYSLOG` on a throwaway container |
| Direct-buffer OOM below the expected limit | Default limit = `Runtime.maxMemory()`, which differs by collector ✅[^vmjava][^lnx21] | Set `-XX:MaxDirectMemorySize` |
| No `Found … deadlock` in the dump, yet nothing completes | A starved pool, or virtual threads that `Thread.print` omits ✅[^win] | Compare two dumps; add `Thread.dump_to_file -format=json` |
| `HeapDumpOnOutOfMemoryError` set, but no dump after a container restart | A kernel kill (137, `OOMKilled` true) runs no Java code ✅[^ctr] | Leave room below the limit for memory outside the heap; mount `HeapDumpPath` |

## Takeaways
- Classify first: the `OutOfMemoryError` message, the pair `ExitCode` + `OOMKilled`, or thread dumps decide the next step, not the heap graph alone. [rule-candidate]
- Start services with `-XX:+HeapDumpOnOutOfMemoryError` and a `HeapDumpPath` on storage that outlives the container. [rule-candidate]
- Read exit code 137 as "killed by `SIGKILL`", and check `OOMKilled` or `memory.events` before calling it an OOM kill. [rule-candidate]
- Set `-XX:MaxDirectMemorySize` explicitly; the direct-buffer error triggers neither the heap dump nor `ExitOnOutOfMemoryError`. [rule-candidate]
- For a hang, take at least two `jcmd Thread.print -l` dumps a few seconds apart; "no deadlock found" does not mean "not stuck". [rule-candidate]

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [Prepare Java for Troubleshooting](https://docs.oracle.com/en/java/javase/25/troubleshoot/prepare-java-troubleshooting.html) — Oracle, JDK 25 Troubleshooting Guide (the JDK 21 page has the same text). Backs: start flags, data to gather, several thread dumps before a restart. [^prep]
- [Diagnostic Tools](https://docs.oracle.com/en/java/javase/25/troubleshoot/diagnostic-tools.html) — Oracle, JDK 25 Troubleshooting Guide. Backs: `jcmd` preferred over the experimental `jstack`/`jmap`/`jinfo`; NMT categories ("Other"); thread states; Ctrl+Break on Windows. [^tools]
- [Troubleshoot Memory Leaks](https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html) — Oracle, JDK 25 Troubleshooting Guide (the JDK 21 page has the same text). Backs: `OutOfMemoryError` detail messages, live set, histograms, heap dumps, JFR `OldObjectSample` reading and overhead, `hs_oom_pid` "often, but not always", analysis tools. [^leaks]
- [The jcmd Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html) — Oracle, JDK 21. Backs: same user and machine, `-l` and Docker, `GC.class_histogram`, `GC.heap_dump`, `Thread.print -l`, `VM.native_memory`, the singular `path-to-gc-root` spelling. [^jcmd21]
- [The jcmd Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html) — Oracle, JDK 25. Backs: `path-to-gc-roots`, `GC.heap_dump -parallel` and `%p`. [^jcmd25]
- [The java Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html) — Oracle, JDK 21. Backs: `HeapDumpOnOutOfMemoryError`, `HeapDumpPath` default, `MaxRAM`/`MaxRAMPercentage`, `UseContainerSupport`, `StartFlightRecording` `path-to-gc-roots`. [^java21]
- [The jstack Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jstack.html) — Oracle, JDK 21. Backs: `jstack -l`, experimental and unsupported. [^jstack]
- [The jmap Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jmap.html) — Oracle, JDK 21. Backs: `jmap -histo:live`. [^jmap]
- [Native Memory Tracking](https://docs.oracle.com/en/java/javase/21/vm/native-memory-tracking.html) — Oracle, JDK 21 Virtual Machine Guide. Backs: what NMT tracks, off by default, cannot be started by `jcmd`, 5–10% overhead. [^nmt]
- [Virtual Threads](https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html) — Oracle, JDK 21 Core Libraries. Backs: `Thread.dump_to_file` lists virtual threads, without addresses or locks. [^vt]
- [JEP 444: Virtual Threads](https://openjdk.org/jeps/444) — OpenJDK, 2023. Backs: traditional thread dumps not extended to virtual threads. [^jep444]
- [globals.hpp](https://github.com/openjdk/jdk21u/blob/master/src/hotspot/share/runtime/globals.hpp) — OpenJDK jdk21u, master branch read 2026-12-03. Backs: `ExitOnOutOfMemoryError` and `CrashOnOutOfMemoryError` act on the first out-of-memory error "thrown from JVM". [^globals]
- [debug.cpp](https://github.com/openjdk/jdk21u/blob/master/src/hotspot/share/utilities/debug.cpp) — OpenJDK jdk21u, master branch read 2026-12-03. Backs: heap dump before the exit, `Terminating due to …`, `os::_exit(3)` with no cleanup hooks. [^debugcpp]
- [Bits.java](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/nio/Bits.java) — OpenJDK jdk21u, master branch read 2026-12-03. Backs: the direct-buffer `OutOfMemoryError` is thrown from Java code in `reserveMemory`. [^bits]
- [VM.java](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/jdk/internal/misc/VM.java) — OpenJDK jdk21u, master branch read 2026-12-03. Backs: default direct-memory limit = `Runtime.getRuntime().maxMemory()`. [^vmjava]
- [Java SE 8u92 Update Release Notes](https://www.oracle.com/java/technologies/javase/8u92-relnotes.html) — Oracle, 2016. Backs: `ExitOnOutOfMemoryError` added for restarting instead of handling the error. [^relnotes]
- [Resource constraints](https://docs.docker.com/engine/containers/resource_constraints/) — Docker, living. Backs: `--memory` and `--memory-swap` rules. [^docker]
- [Docker Engine API v1.56](https://docs.docker.com/reference/api/engine/version/v1.56.yaml) — Docker, API version of Docker 29.9.2. Backs: `ContainerState.OOMKilled` and `ExitCode`. [^api]
- [Control Group v2](https://docs.kernel.org/admin-guide/cgroup-v2.html) — Linux kernel documentation, living. Backs: `memory.max` invokes the OOM killer; `memory.events` `oom_kill`. [^cgroup]
- [signal(7)](https://man7.org/linux/man-pages/man7/signal.7.html) — Linux man-pages project, living. Backs: `SIGKILL` is 9. [^signal]
- [Exit Status](https://www.gnu.org/software/bash/manual/html_node/Exit-Status.html) — GNU Bash manual, living. Backs: 128 + N for a command killed by signal N. [^bash]
- Lab run, 2026-12-03, Windows 11 x64 native (Smart App Control off): `bash research/java/troubleshooting/diagnose.sh <Temurin 21.0.13.1+2 Windows x64 zip>/bin <dir>` from Git Bash 2.56.0; 42 PASS, 0 FAIL. Programs: [LeakLab.java](../../research/java/troubleshooting/LeakLab.java), [HangLab.java](../../research/java/troubleshooting/HangLab.java), [NativeLab.java](../../research/java/troubleshooting/NativeLab.java), [diagnose.sh](../../research/java/troubleshooting/diagnose.sh); output: [log](../../research/java/troubleshooting/out/diagnose-win64-jdk21.log), [excerpts](../../research/java/troubleshooting/out/diagnose-excerpts.txt). Backs: every "lab" statement marked with it. [^win]
- Lab run, 2026-12-03, Linux x86-64 container `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` (Temurin 21.0.13.1+2), `--memory=512m --memory-swap=512m`, `bash /src/diagnose.sh /opt/java/openjdk/bin /work/run`; 42 PASS, 0 FAIL ([log](../../research/java/troubleshooting/out/diagnose-linux-jdk21.log), excerpts as above, including the first container run whose 64 MiB direct allocation failed at `limit: 64880640` before case 6 set `-XX:MaxDirectMemorySize=128m`, and the `non existent JVM pid` line that run's log printed next; the rest of that first run's log is kept outside the repository). Backs: the Linux JDK 21 statements. [^lnx21]
- Lab run, 2026-12-03, Linux x86-64 container `eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), same command and limits; 42 PASS, 0 FAIL ([log](../../research/java/troubleshooting/out/diagnose-linux-jdk25.log), excerpts as above). Backs: the JDK 25 statements. [^lnx25]
- Lab run, 2026-12-03, `bash research/java/troubleshooting/container.sh eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0 <dir>` from Git Bash on Windows 11 x64, Docker Desktop 29.9.2 (API 1.56), cgroup v2, kernel 6.18.58.1-microsoft-standard-WSL2; 28 PASS, 0 FAIL. [container.sh](../../research/java/troubleshooting/container.sh); output: [log](../../research/java/troubleshooting/out/container-jdk21.log), [excerpts](../../research/java/troubleshooting/out/container-excerpts.txt). Backs: the container statements. [^ctr]

## Related
- [Java topic index](index.md)
- [Java decision map](decision-map.md)
- [Measuring Java work](measuring-java-work.md)
- [Synchronization and virtual threads](synchronization-and-virtual-threads.md)

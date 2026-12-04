# Virtual-thread pinning detection lab, JDK 21 and JDK 25, 2026-12-04 (T-97)

Probe behind the pinning-detection addition approved under T-97: the scope note in
`research/_audit/copilot-docs-review-2026-12-01/fixes/java-a.md` ("I did not add a note on detecting pinning on
JDK 21 (`-Djdk.tracePinnedThreads`, the JFR event `jdk.VirtualThreadPinned`)"). It feeds
`knowledge/java/synchronization-and-virtual-threads.md` §4.

**Plan and estimate (written before the main run):** a smoke run of `probe.sh` on both images (done), then
`bash run.sh`, about 1 minute. Behaviour, printed traces, exit codes and event counts only; the `duration` values
that `jfr print` shows are part of the raw output, not findings.

**Setup:** Windows 11 Pro x64 (10.0.26300), Docker Desktop 29.9.2 with the linux/amd64 engine (WSL 2 kernel
`6.18.58.1-microsoft-standard-WSL2`), Git Bash. Run 2026-12-04 00:53–00:54 UTC (`out/env.txt`).

| Image | Digest | `java -version` | Size (unpacked) |
|---|---|---|---|
| `eclipse-temurin:21-jdk` (downloaded for this lab, approved) | `sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` | Temurin-21.0.13.1+2 | 723,720,493 bytes |
| `eclipse-temurin:25-jdk` (local) | `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | Temurin-25.0.5.1+2 | 587,433,082 bytes |

These are the same digests `research/java/upgrade-21-to-25/` used.

## What runs

One virtual thread blocks for 200 ms (`Thread.sleep`) in one place, then the program joins it:

| Case | Where it blocks | Program |
|---|---|---|
| `monitor` | inside `synchronized (LOCK)` | `src/Pinning.java` |
| `clinit` | inside a class initializer (`static {}` of `SlowInit`) | `src/Pinning.java` |
| `plain` | nowhere special (control) | `src/Pinning.java` |
| `native` (JDK 25 only) | inside a Java comparator that C `qsort` calls back through the FFM API (an upcall, so a native frame is on the stack) | `src/NativePin.java` |

Each case runs three ways: `-Djdk.tracePinnedThreads=full`, `-Djdk.tracePinnedThreads=short`, and
`-XX:StartFlightRecording:filename=…,settings=default`, followed by `jfr summary` and
`jfr print --stack-depth 12 --events jdk.VirtualThreadPinned`. `jfr metadata` and the two `.jfc` files give the
event's fields and default settings.

## Files

| File | What it is |
|---|---|
| `run.sh` | Runs `probe.sh` in a throwaway container of each image, writes `out/` |
| `probe.sh` | Compiles and runs every case inside the container (exact commands are echoed at the top of each output file) |
| `src/Pinning.java`, `src/NativePin.java` | The probes |
| `out/env.txt` | Date, Docker, image digests and sizes, exit codes |
| `out/jdk21-env.txt`, `out/jdk25-env.txt` | `java -version`, kernel |
| `out/jdk{21,25}-trace-{full,short}-{monitor,clinit,plain}.txt`, `out/jdk25-trace-{full,short}-native.txt` | `jdk.tracePinnedThreads` output |
| `out/jdk{21,25}-jfr-{monitor,clinit,plain}.txt`, `out/jdk25-jfr-native.txt` | Program output, `jfr summary` line, `jfr print` of the event |
| `out/*.jfr` | The recordings (about 200 KB each) |
| `out/jdk21-jfr-metadata.txt`, `out/jdk25-jfr-metadata.txt` | The event type from `jfr metadata`; its settings in `default.jfc` and `profile.jfc` |

## Results

| Case | JDK 21.0.13.1 | JDK 25.0.5.1 |
|---|---|---|
| `monitor`, `tracePinnedThreads=full` | `VirtualThread[#20,vt-monitor]/runnable@ForkJoinPool-1-worker-1 reason:MONITOR`, full stack, `Pinning.lambda$main$0(Pinning.java:28) <== monitors:1` | nothing printed, exit 0 |
| `monitor`, `=short` | the `reason:MONITOR` line and only `Pinning.lambda$main$0(Pinning.java:28) <== monitors:1` | nothing printed, exit 0 |
| `monitor`, JFR | 1 `jdk.VirtualThreadPinned` event (fields `startTime`, `duration`, `eventThread`, `stackTrace`) | 0 events |
| `clinit`, `full` / `short` | `reason:NATIVE`; `short` shows only `Pinning$SlowInit.<clinit>(Pinning.java:14)` | nothing printed |
| `clinit`, JFR | 1 event | 1 event, `blockingOperation = "LockSupport.park"`, `pinnedReason = "VM call to Pinning$SlowInit.<clinit> on stack"`, `carrierThread = "ForkJoinPool-1-worker-1"` |
| `native`, `full` / `short` | not run (FFM is a preview API in 21) | nothing printed |
| `native`, JFR | not run | 1 event, `pinnedReason = "Native or VM frame on stack"`, `carrierThread` named |
| `plain` (control) | nothing printed, 0 events | nothing printed, 0 events |
| Event definition (`jfr metadata`) | 4 fields | 7 fields: adds `blockingOperation`, `pinnedReason`, `carrierThread` |
| `default.jfc` and `profile.jfc` | `enabled true`, `stackTrace true`, `threshold 20 ms` | same |

## Run

```bash
bash run.sh     # about 1 minute; writes out/
```

## Not run

- **`native` on JDK 21:** the FFM API is a preview API in 21 (final in 22), so `NativePin.java` was compiled and run
  only on 25. A `native` method with JNI was not written (no C toolchain in the images was used).
- **Blocking while a class is loaded, and waiting for another thread to initialize a class** (the other two cases JEP
  491 lists): not probed.
- **`Object.wait()` inside `synchronized`, contention on a monitor, and starvation with a single carrier thread:** not
  part of this lab. The carrier-starvation run on 21 vs 25 is in `research/java/upgrade-21-to-25/`.
- **JDK 24:** no image approved; JEP 491 is cited for the release in which the change landed.
- **`jcmd Thread.dump_to_file`** and other thread-dump views of pinning: not run.

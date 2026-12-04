---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "JDK 25 (one-step AOT cache creation, compact object headers as a product option)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
derived-from: [java/startup-and-footprint.md]
tags: [startup, footprint, aot-cache, cds, compact-object-headers, containers, jdk-25]
---

# Add an AOT cache and compact object headers to a Java service

## Summary
**TL;DR:** Train an AOT cache once with the service's real command line plus `-XX:AOTCacheOutput=app.aot`, ship the file next to the jar, and start with `-XX:AOTCache=app.aot`; check once with `-Xlog:aot` that it opened. Add `-XX:+UseCompactObjectHeaders` where the heap holds many small objects. In one container lab on Temurin 25, with no other container running, the cache cut the median launch-to-first-response from 432 ms (default CDS) to 389 ms, and compact headers saved 8.05 bytes per two-`int` record; an earlier session gave 478 and 376 ms, so measure on your own hardware. ✅[^qmed][^med]

**Use this when:** a Java 25 service in a container starts often (autoscaling, short jobs, serverless-style tasks) and start-up time or heap size is a cost.

**Not this doc:** what CDS, the AOT cache and compact headers are, the class-load counts and all runs → [the deep dive](startup-and-footprint.md); each option's behaviour on JDK 21 and 25 → [JDK 25 launch options](jdk-25-launch-options.md).

## Goal & prerequisites
**End state:** the image holds an AOT cache trained on the same JDK, jar path and flags as production; the service opens it at start-up; header mode and cache match.

**Needs:** JDK 25 at both training and run time, the same release, OS and CPU architecture ✅[^jep483]; the application on a class path of **jar files** (directories are not supported) ✅[^jep483]; no `--add-opens`, `--add-exports`, `--add-reads`, `--patch-module`, `--limit-modules`, `--upgrade-module-path` or `--illegal-native-access` on the command line, identical `-m`, `--module-path`, `--add-modules` and `--enable-native-access` values in training and production, and no Java agent that rewrites classes, or the JVM warns and ignores the cache ✅[^jep483]; a training command that exercises the start-up path, for example one request to the service.

**Abbreviations.** AOT: ahead-of-time. CDS: class data sharing. JVM: Java Virtual Machine. JDK: Java Development Kit. OS: operating system.

**Analogy:** the AOT cache is a lunch box packed yesterday for today's menu: opening it is faster than cooking, but only if today's menu (class path, JDK, flags) matches.

## Steps
1. **Write a training command** that starts the service and drives its start-up path, then exits. JEP 483 suggests a separate trainer main class or an integration test, with network peers and databases mocked as needed; the main class may differ from production's. ✅[^jep483] The lab used `java -cp app.jar StartupApp serve-once`, which starts an HTTP server, sends it one request and exits. ✅[^train]
2. **Train in one step**, with the production flags (heap, collector, `--enable-native-access`, compact headers if used):
   ```sh
   java -XX:AOTCacheOutput=app.aot -cp app.jar StartupApp serve-once
   ```
   Expect `Launching child process … to assemble AOT cache` and `AOTCache creation is complete: … app.aot 24342528 bytes` (the lab's size). ✅[^train] The child process gets a heap as large as the training run's, so give the build step twice the heap you pass. ✅[^jep514] Options for the child only go in `JDK_AOT_VM_OPTIONS`. ✅[^man]
3. **Ship `app.aot` with the jar** at the same path, and start with:
   ```sh
   java -XX:AOTCache=app.aot -cp app.jar <main class> …
   ```
   Leave `-XX:AOTMode` at its default `auto`: a cache that cannot load is skipped and the service still starts. The `java` manual reserves `AOTMode=on` for fail-fast debugging. ✅[^man]
4. **Optionally add compact object headers**: `-XX:+UseCompactObjectHeaders`. They are a product option in JDK 25, off by default. ✅[^jep519] The cache records the header mode it was trained with (`UseCompactObjectHeaders = 0` in the lab's log), so train with the same setting. ✅[^aotlog]
5. **Rebuild the cache** whenever the JDK release, the jar set or the module options change; the garbage collector may differ between training and production. ✅[^jep483]

## Verify
| Check | Command | Expected |
|---|---|---|
| The cache opens | `java -XX:AOTCache=app.aot -XX:AOTMode=on -Xlog:aot -cp app.jar …` | `Opened AOT cache app.aot.` and `Using AOT-linked classes: true`, exit 0 ✅[^aotlog] |
| Classes come from it | add `-Xlog:class+load:file=cl.txt`, then `grep -c 'source: shared objects file' cl.txt` | almost every class; the lab: 2,680 of 2,697, against 1,316 of 2,631 with the default CDS archive only ✅[^claot][^clcds] |
| Start-up improved | time 3 runs of each configuration, interleaved, and compare medians | the lab, with no other container running: 523 ms with `-Xshare:off`, 432 ms default, 389 ms with the cache; the ranges did not overlap ✅[^qst][^qmed] |
| Heap shrank | `jcmd <pid> GC.heap_info` after the same load, with and without compact headers | the lab: `used 57877K` → `used 42150K` for 2,000,000 records ✅[^fp] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `[warning][aot] Required classpath entry does not exist: app.jar`, `shared class paths mismatch`, `Unable to map shared spaces`, and the JVM starts without the cache (corrected on 2026-12-04: this cell said "and the service runs slow"; the lab ran `java -version` with the mismatched cache, which printed the version and exited normally, and did not time a service) ✅[^claot] | The run's class path differs from training's ✅[^claot] | Use the training class path; extra entries may only be appended ✅[^jep483] |
| The cache is ignored with a warning, and the command line has `--add-opens` or `--add-exports` | These options are not allowed with an AOT cache ✅[^jep483] | Remove them (fix the code or library that needs them), or run without the cache |
| The JVM exits at start-up with an AOT error | `-XX:AOTMode=on` and a cache that cannot load ✅[^man] | Fix the mismatch, or drop `AOTMode=on` in production |
| Training fails or is killed in a small build container | The one-step form needs twice the heap ✅[^jep514] | Raise the build container's memory, or use the two-step `AOTMode=record` / `create` form |
| `[warning][aot] Skipping …: JFR event class` during training | Expected; the cache is still created ✅[^train] | None |
| `-XX:AOTMode=on` in a launch script on JDK 27 or later | JEP 483 notes `on` is now `required` as of JDK 27 ✅[^jep483]; the JDK 27 `java` manual keeps `on` as an alias for `required`, discouraged, whose support "may be deprecated and removed in future releases" ✅[^man27]. Corrected on 2026-12-04: this row said "`-XX:AOTMode=on` stops working on a later JDK" because `on` was "Renamed `required` in JDK 27"; on JDK 27 it still works | Write `required` when the script moves to JDK 27, or leave `AOTMode` at `auto` in production ✅[^man] |

## Rollback
Remove `-XX:AOTCache` (and `-XX:+UseCompactObjectHeaders`) from the command line; the JVM falls back to the default CDS archive, which stays on unless `-Xshare:off` is given. ✅[^cds]

## Takeaways
- Train the AOT cache in the image build with the production command line and flags, and rebuild it with every JDK or jar change. [rule-candidate]
- Leave `-XX:AOTMode` at `auto` in production; use `on` and `-Xlog:aot` only to check. [rule-candidate]
- Measure start-up and heap with at most 3 interleaved runs per configuration and report medians, then decide.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Class Data Sharing](https://docs.oracle.com/en/java/javase/25/vm/class-data-sharing.html) — Oracle, JDK 25 HotSpot Virtual Machine Guide. Backs: Rollback. [^cds]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25. Backs: Steps 2–3, `JDK_AOT_VM_OPTIONS`, `AOTMode` behaviour. [^man]
- [The java Command, JDK 27](https://docs.oracle.com/en/java/javase/27/docs/specs/man/java.html) — Oracle, JDK 27 (retrieved 2026-12-04). Backs: Troubleshooting, `on` is a discouraged alias for `required`. [^man27]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24. Backs: prerequisites, Steps 1 and 5, Troubleshooting. [^jep483]
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514) — OpenJDK, JDK 25. Backs: Step 2 heap. [^jep514]
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519) — OpenJDK, JDK 25. Backs: Step 4. [^jep519]
- [out/02-aot-train.txt](../../research/java/startup-and-footprint-2026-12-04/out/02-aot-train.txt) — Temurin 25.0.5.1+2 in `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec`, 2026-12-04. [^train]
- [out/03-classload-cds.txt](../../research/java/startup-and-footprint-2026-12-04/out/03-classload-cds.txt) — the same image. [^clcds]
- [out/03-classload-aot.txt](../../research/java/startup-and-footprint-2026-12-04/out/03-classload-aot.txt) — the same image. [^claot]
- [out/04-aot-log.txt](../../research/java/startup-and-footprint-2026-12-04/out/04-aot-log.txt) — the same image. [^aotlog]
- [out/06-footprint-raw.txt](../../research/java/startup-and-footprint-2026-12-04/out/06-footprint-raw.txt) — the same image. [^fp]
- [out/07-medians.txt](../../research/java/startup-and-footprint-2026-12-04/out/07-medians.txt) — session A medians, one other agent's idle container running. [^med]
- [out-quiet/05-startup-raw.txt](../../research/java/startup-and-footprint-2026-12-04/out-quiet/05-startup-raw.txt) — session B, no other container running (`out-quiet/host-docker-ps-before.txt`). [^qst]
- [out-quiet/07-medians.txt](../../research/java/startup-and-footprint-2026-12-04/out-quiet/07-medians.txt) — session B medians. [^qmed]
- `knowledge/java/startup-and-footprint.md` — the deep dive this doc was synthesized from.

## Related
- [Start-up time and heap footprint in containers](startup-and-footprint.md): the measurements and the class-load counts.
- [JDK 25 launch options](jdk-25-launch-options.md): CDS, AOT and header options on JDK 21 and 25.

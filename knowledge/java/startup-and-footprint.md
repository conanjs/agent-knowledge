---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64, 12 CPUs, no container limits", "JEPs 483, 514, 515 and 519 (JDK 24 and 25)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/add-aot-cache-to-a-service.md, on: 2026-12-04 }
tags: [startup, footprint, cds, aot-cache, compact-object-headers, containers, jdk-25, jcmd]
---

# Start-up time and heap footprint in containers: CDS, AOT cache and compact object headers

## Summary
**TL;DR:** In a Linux container on Temurin 25, a small HTTP service went from launch to its first served response in a median 523 ms with class data sharing off, 432 ms with the JDK's default CDS archive, and 389 ms with an AOT cache trained on the same command (3 runs each, with no other container running). An earlier session on the same machine gave 666, 478 and 376 ms: the order held, the size of each gain did not. Compact object headers cut the live heap of 2,000,000 two-`int` records from 58,249,664 to 42,145,000 bytes, 8.05 bytes per object, the same in all 3 runs. ✅[^qmed][^qst][^med][^st][^fp]

**Use this when:** a containerized Java service scales out often or runs short jobs, so start-up and warm-up are paid on every launch; when deciding whether to train an AOT cache in the image build; or when estimating what `-XX:+UseCompactObjectHeaders` saves.

**Depth:** what CDS, the AOT cache (JEPs 483, 514, 515) and compact object headers (JEP 519) do; one lab in a container: class-load sources per configuration, the one-step cache training, two sessions of 9 interleaved start-up runs and 6 footprint runs read with `jcmd GC.heap_info`; medians and spread from the raw files; cache pitfalls seen on the way. A Windows-native measurement of the same features, JDK 21 against 25, is in [upgrading from JDK 21 to 25](upgrading-21-to-25.md) §13; this dive does not repeat it.

**Abbreviations.** JVM: Java Virtual Machine. JDK: Java Development Kit. JEP: JDK Enhancement Proposal. CDS: class data sharing. AOT: ahead-of-time. JIT: just-in-time (compiler). OS: operating system. G1: the Garbage-First garbage collector, the default.

## 1. Mental model

**Analogy:** starting a JVM is opening a restaurant each morning. Without CDS, the cooks unpack and sort every ingredient (read, parse and verify each JDK class). The default CDS archive is a pantry of the JDK's common ingredients, already sorted. An AOT cache is a box packed for *your* menu yesterday: your classes, already loaded and linked, plus notes on which dishes sell (method profiles). Compact object headers shrink the label on every plate, which matters when there are millions of plates.

| Feature | What it stores or changes | Since | On by default in 25 |
|---|---|---|---|
| Default CDS archive | Metadata of a default set of JDK classes, memory-mapped at start-up and shared read-only between JVMs | JDK 12 | yes; `-Xshare:off` turns it off ✅[^cds] |
| AOT cache | Classes of a given application, read, parsed, loaded and linked in a training run ✅[^jep483]; in JDK 25 also method profiles from that run ✅[^jep515] | JDK 24 (classes), 25 (profiles, one-step creation) | no; needs `-XX:AOTCache` or `-XX:AOTCacheOutput` ✅[^man] |
| Compact object headers | Object header shrinks so each object takes less heap | JDK 24 experimental, 25 product | no ✅[^jep519][^man] |

## 2. How the AOT cache is made and used

1. **Training run, one step (JEP 514):** `java -XX:AOTCacheOutput=app.aot -cp app.jar StartupApp serve-once` ran the program, recorded `Temporary AOTConfiguration recorded: cache/build/app.aot.config`, then `Launching child process /opt/java/openjdk/bin/java to assemble AOT cache`, and ended with `AOTCache creation is complete: cache/build/app.aot 24342528 bytes` and `Removed temporary AOT configuration file`. ✅[^train] The child process gets a heap as large as the training run's, so the one-step form needs twice the heap given on the command line. ✅[^jep514]
2. **Warnings during training are normal here:** the log has `[warning][aot] Skipping jdk/internal/event/…: JFR event class` lines, and the cache was still created. ✅[^train]
3. **Production run:** `-XX:AOTCache=app.aot`. With `-Xlog:aot` the JVM printed `Opened AOT cache`, `The AOT cache was created with UseCompressedOops = 1, UseCompressedClassPointers = 1, UseCompactObjectHeaders = 0` and `Using AOT-linked classes: true`. ✅[^aotlog]
4. **Consistency rules:** the same JDK release, architecture and OS; a class path of jar files only, identical to training or extended at the end; identical module options (`-m`, `--module-path`, `--add-modules`, `--enable-native-access`), and none of `--add-exports`, `--add-opens`, `--add-reads`, `--illegal-native-access`, `--limit-modules`, `--patch-module`, `--upgrade-module-path`; no class-rewriting agent. Otherwise HotSpot warns and ignores the cache. The garbage collector and even the main class may differ. ✅[^jep483] A service that needs `--add-opens` for a library cannot use the cache until that need is gone.

### 2.1 Where classes came from

`-Xlog:class+load` on one `serve-once` run per configuration, counted by source: ✅[^clno][^clcds][^claot]

| Configuration | Classes loaded | From the shared archive or cache | From the runtime image (`jrt:/`) | From `app.jar` |
|---|---|---|---|---|
| `-Xshare:off` | 2,637 | 0 | 2,390 | 1 |
| default CDS | 2,631 | 1,316 | 1,090 | 1 |
| AOT cache | 2,697 | 2,680 | 5 | 0 |

With the default archive about half the classes this service needs come pre-parsed; the AOT cache covers all but 17, the application class included. The `-version` banner reads `mixed mode, sharing` with CDS and `mixed mode` with `-Xshare:off`. ✅[^clno][^clcds]

## 3. Start-up: launch to first response

**Method.** `serve-once` starts `com.sun.net.httpserver.HttpServer`, sends it one request with `java.net.http.HttpClient`, prints the response and exits. The shell took `date +%s%N` before and after each `java` process, so the time covers JVM start, server start, the first request and response, and JVM exit. The three configurations ran interleaved (`nocds, cds, aot`, three times) in one container with 12 CPUs and no limits. ✅[^st][^env] The same script ran in two sessions:

- **Session B, the reference** (`out-quiet/`, 2026-12-03 21:04:55–21:05:09 UTC): `docker ps` listed no container right before and right after the run. ✅[^qps]
- **Session A** (`out/`, 20:57:02–20:57:21 UTC): one other agent's container (`c4-repl`, `python:3.15`) was up at 0.75% CPU before the run, and none after. ✅[^ps]

| Configuration | Session B runs (ms) | B median | B range | Session A runs (ms) | A median |
|---|---|---|---|---|---|
| `-Xshare:off` | 523, 598, 509 | **523 ms** | 509–598 | 822, 666, 546 | 666 ms |
| default CDS | 431, 465, 432 | **432 ms** | 431–465 | 581, 478, 468 | 478 ms |
| AOT cache | 354, 389, 392 | **389 ms** | 354–392 | 458, 376, 368 | 376 ms |

✅[^qst][^qmed][^st][^med]

- **CDS against none:** session B 523 − 432 = 91 ms, 91 ÷ 523 = 17.4% less (session A: 188 ms, 28.2%).
- **AOT cache against default CDS:** session B 432 − 389 = 43 ms, 43 ÷ 432 = 10.0% less (session A: 102 ms, 21.3%).
- **AOT cache against none:** session B 523 − 389 = 134 ms, 25.6% less (session A: 290 ms, 43.5%).
- **Within session B the ranges do not overlap:** the slowest AOT run (392 ms) beat the fastest CDS run (431 ms), and the slowest CDS run (465 ms) beat the fastest run without CDS (509 ms). ✅[^qst]
- **Between sessions the gains changed by a factor of two**, so three runs fix the order of the configurations on this machine, not the size of the saving. Measure on the target hardware before quoting a percentage.

For scale, JEP 483 reports 42% for a small stream program and for Spring PetClinic 3.2.0 (4.486 s → 2.604 s), JDK 23 without a cache against JDK 24 with one. ✅[^jep483] The lab's 10.0% (session B) compares a cache with the default CDS archive, which JDK 23 also had (default archives ship since JDK 12) ✅[^cds], so the two figures measure different baselines. Three runs give medians, not confidence intervals; treat the percentages as one machine's result.

JEP 515's profiles target warm-up, the period until hot methods are JIT-compiled, not the first response; this lab did not measure warm-up. ✅[^jep515]

## 4. Heap footprint: compact object headers

**Method.** `footprint 2000000` filled an array with 2,000,000 `record Point(int x, int y)` objects, called `System.gc()`, printed `Runtime` used memory and waited; the script then ran `jcmd <pid> GC.heap_info`. Heap fixed at `-Xms512m -Xmx512m`, default G1. Three runs per configuration. ✅[^fp]

| Configuration | `Runtime` used after GC (bytes) | `jcmd GC.heap_info` used | Runs |
|---|---|---|---|
| default headers | 58,249,664 | 57,877K | identical in all 3 of both sessions |
| `-XX:+UseCompactObjectHeaders` | 42,145,000 (42,145,008 once) | 42,150K | `jcmd` figure identical in all 3 of both sessions; `Runtime` bytes 42,145,008 in run 3 of the first session, 42,145,000 in the other five |

✅[^fp][^med][^qmed]

- **Saving:** 58,249,664 − 42,145,000 = 16,104,664 bytes; ÷ 2,000,000 = **8.05 bytes per record**, 27.6% of the used heap. ✅[^fp]
- **Why 8 and not the manual's 4:** the `java` manual gives 4 bytes per object *on average*. ✅[^man] The Windows-native lab on the same JDK measured 8.0 bytes for the same record and explains the rounding to 8-byte alignment that turns a 4-byte header saving into 0 or 8 bytes per object ([upgrading from JDK 21 to 25](upgrading-21-to-25.md) §13.2). This run agrees with it.
- **Compared with the JEP:** JEP 519 cites SPECjbb2015 using 22% less heap. ✅[^jep519] A heap made almost only of 16-byte records, as here, is close to the best case.

## 5. Pitfalls seen in the lab

| Situation | What happened | Source |
|---|---|---|
| `-XX:AOTCache=app.aot -version`, with no `-cp app.jar` | `[warning][aot] Required classpath entry does not exist: app.jar`, `[error][aot] shared class paths mismatch`, `Unable to map shared spaces`, then the JVM ran on | ✅[^claot] |
| The same mismatch with `-XX:AOTMode=on` | The JVM prints an error and exits | ✅[^man] |
| The cache records header and pointer modes | `created with … UseCompactObjectHeaders = 0`: the lab's cache was trained without compact headers | ✅[^aotlog] |
| One-step training with a large heap | Needs twice the heap: the child gets the same size | ✅[^jep514] |

The `java` manual recommends the default `AOTMode=auto` for production, because a cache that fails to load is then skipped, and calls `AOTMode=on` a fail-fast debugging aid. ✅[^man] JEP 483 notes that `on` is renamed `required` in JDK 27. ✅[^jep483] The JDK 27 `java` manual keeps `on` as an alias for `required`: its use is discouraged and its support "may be deprecated and removed in future releases", so the manual still accepts `on` on JDK 27 (not run in the lab). ✅[^man27] The lab did not test whether a cache trained without compact headers loads in a run that enables them; train with the flags production uses.

## 6. What to do with this

- Keep the default CDS archive on: it is on by default and saved 91 ms (session B) here.
- Train an AOT cache with the production command line, the same jar path and the same JVM flags, as part of the image build; check it with `-Xlog:aot` once.
- Turn on compact object headers where heaps hold many small objects, and measure with `jcmd GC.heap_info` before and after.

The steps are in [add an AOT cache and compact headers to a service](add-aot-cache-to-a-service.md).

## References
- [Class Data Sharing](https://docs.oracle.com/en/java/javase/25/vm/class-data-sharing.html) — Oracle, JDK 25 HotSpot Virtual Machine Guide. Backs: §1 default archive, `-Xshare:off`, sharing between JVMs. [^cds]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25. Backs: §1 options off by default; §4 4 bytes per object on average; §5 `AOTMode` values, `auto` for production, `on` exits. [^man]
- [The java Command, JDK 27](https://docs.oracle.com/en/java/javase/27/docs/specs/man/java.html) — Oracle, JDK 27 (retrieved 2026-12-04). Backs: §5 `on` is a discouraged alias for `required`. [^man27]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24. Backs: §1, §2 consistency rules, §3 the 42% figures, §5 the JDK 27 rename. [^jep483]
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514) — OpenJDK, JDK 25. Backs: §2 one-step training and its heap, §5. [^jep514]
- [JEP 515: Ahead-of-Time Method Profiling](https://openjdk.org/jeps/515) — OpenJDK, JDK 25. Backs: §1 profiles in the cache, §3 warm-up not measured. [^jep515]
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519) — OpenJDK, JDK 25. Backs: §1 product feature, not default; §4 SPECjbb2015 22%. [^jep519]
- [Lab README](../../research/java/startup-and-footprint-2026-12-04/README.md) — `research/java/startup-and-footprint-2026-12-04/`: `StartupApp.java`, `run.sh`, `medians.mjs`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-03 20:57 UTC.
- [out/00-env.txt](../../research/java/startup-and-footprint-2026-12-04/out/00-env.txt) — `java -version`, 12 CPUs, no cgroup limits. Backs: §3. [^env]
- [out/host-docker-ps-before.txt](../../research/java/startup-and-footprint-2026-12-04/out/host-docker-ps-before.txt) — other containers before the run (`host-docker-ps-after.txt`: none after). Backs: §3. [^ps]
- [out/02-aot-train.txt](../../research/java/startup-and-footprint-2026-12-04/out/02-aot-train.txt) — one-step training. Backs: §2. [^train]
- [out/03-classload-nocds.txt](../../research/java/startup-and-footprint-2026-12-04/out/03-classload-nocds.txt) — class-load counts, `-Xshare:off`. Backs: §2.1. [^clno]
- [out/03-classload-cds.txt](../../research/java/startup-and-footprint-2026-12-04/out/03-classload-cds.txt) — class-load counts, default CDS. Backs: §2.1. [^clcds]
- [out/03-classload-aot.txt](../../research/java/startup-and-footprint-2026-12-04/out/03-classload-aot.txt) — class-load counts, AOT cache, and the `-version` run without the jar. Backs: §2.1, §5. [^claot]
- [out/04-aot-log.txt](../../research/java/startup-and-footprint-2026-12-04/out/04-aot-log.txt) — `-Xlog:aot` with `AOTMode=on`. Backs: §2, §5. [^aotlog]
- [out/05-startup-raw.txt](../../research/java/startup-and-footprint-2026-12-04/out/05-startup-raw.txt) — session A, the nine start-up runs. Backs: §3. [^st]
- [out/06-footprint-raw.txt](../../research/java/startup-and-footprint-2026-12-04/out/06-footprint-raw.txt) — the six footprint runs with `jcmd GC.heap_info`. Backs: §4. [^fp]
- [out/07-medians.txt](../../research/java/startup-and-footprint-2026-12-04/out/07-medians.txt) — session A medians and ranges computed by `medians.mjs` from the two raw files. Backs: Summary, §3, §4. [^med]
- [out-quiet/host-docker-ps-before.txt](../../research/java/startup-and-footprint-2026-12-04/out-quiet/host-docker-ps-before.txt) — session B, `docker ps` right before the run (empty), and `host-docker-ps-after.txt` right after (empty). Backs: §3. [^qps]
- [out-quiet/05-startup-raw.txt](../../research/java/startup-and-footprint-2026-12-04/out-quiet/05-startup-raw.txt) — session B, the nine start-up runs; the folder also holds that session's class-load, AOT and footprint files. Backs: Summary, §3. [^qst]
- [out-quiet/07-medians.txt](../../research/java/startup-and-footprint-2026-12-04/out-quiet/07-medians.txt) — session B medians (`node medians.mjs out-quiet`); the footprint figures equal session A's. Backs: Summary, §3, §4. [^qmed]

## Related
- [Add an AOT cache and compact headers to a service](add-aot-cache-to-a-service.md): the how-to derived from this dive.
- [Upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md): §13, the Windows-native measurement with JDK 21 as the baseline.
- [JDK 25 launch options](jdk-25-launch-options.md): Catalog 7, the CDS, AOT and header options.
- [Measuring Java work](measuring-java-work.md): JFR and JMH, for warm-up and steady-state measurement.

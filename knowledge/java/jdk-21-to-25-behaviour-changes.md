---
schema: knowledge-doc/v1
type: reference
topic: java
status: verified
applies-to: ["Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2: Windows x64 zips on Windows 11 x64 native (Smart App Control off), and eclipse-temurin:21 and :25 images pinned by digest on Docker Desktop 29.9.2 (linux/amd64, cgroup v2)", "pgJDBC 42.7.8, PostgreSQL 18.7", "JDK 22 to 25 release notes, JEPs and the JDK 25 Migration Guide; JEP 523 (JDK 27) noted", "Start-up and heap figures: one quiet run on Windows 11 x64 native, Intel Core i7-10750H, 2026-12-03"]
last-updated: 2026-12-03
last-verified: 2026-12-03
derived-from: [java/upgrading-21-to-25.md]
tags: [jdk-25, upgrade, migration, security-manager, virtual-threads, completablefuture, sockets, time-zones, cldr, jstat, jfr, annotation-processing, preview, jlink, compact-object-headers, aot-cache, windows]
---

# JDK 21 to 25: what changes for a service's code, build and runtime

## Summary
**TL;DR:** Lookup tables for what a service built on JDK 21 meets on JDK 25 without touching a launch option: calls that now throw, three new warnings, results that change silently, build changes, collector and `jlink` changes, language features that are final in 25, what stayed the same, Windows-only differences, what JDK 21 update releases already changed, and one measured run of start-up time and heap. The lab's 36 plain-Java assertions and 9 JDBC assertions passed on both JDKs, on Windows and in Linux containers; the differences are at the edges. ✅[^win21][^win25][^lin21][^lin25][^jdbc]

**Use this when:** a JDK 25 log shows a warning or a result that JDK 21 did not; choosing which tests to re-run after the switch; checking whether a difference is Windows-only or already in a JDK 21 update.

**Not this doc:**
- `java` options and system properties → [launch options](jdk-25-launch-options.md);
- the order of the upgrade work → [upgrade checklist](upgrade-service-jdk-21-to-25.md);
- the programs and raw outputs → [the deep dive](upgrading-21-to-25.md).

## Scope
- **Builds.** "21" and "25" in the tables mean Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2. They ran natively on Windows 11 x64 (Smart App Control off) from the Windows x64 zips, and in Linux amd64 containers from `eclipse-temurin:21` and `eclipse-temurin:25` pinned by digest, on Docker Desktop 29.9.2 with cgroup v2. The JDBC checks used PostgreSQL 18.7 (in a container, and EDB's Windows x64 zip natively) with pgJDBC 42.7.8 from Maven Central, its checksum checked before use. ✅[^win21][^win25][^lin21][^lin25][^jdbc]
- **Method.** `UpgradeLab.java` has one subcommand per check and was compiled with `javac --release 21`, so the same class files ran on both JDKs. A row names a platform when only that platform was checked or the platforms differ (Catalog 8). ✅[^lab]
- **Releases in between.** Both builds print `LTS` (long-term support) in `java -version`; JDK 22, 23 and 24 sat between them, so their release notes apply to a 21 → 25 move. ✅[^win21][^win25]
- **Terms.**
  - **Pinning (virtual threads):** a taxi driver who cannot hand the car to another driver while waiting at a red light, so the car stands idle. On 21, a virtual thread waiting inside `synchronized` kept its carrier thread, so another virtual thread never ran (Catalog 3). ✅[^win21]
  - **PerfData:** the JVM's shared-memory counters, which `jstat` reads. ✅[^rn25]
  - **CLDR:** the Unicode Common Locale Data Repository, the locale data whose updates changed the formatted dates in Catalog 3; JDK 22 to 25 moved from CLDR 44 to 47. ✅[^rn22][^rn23][^rn24][^rn25]
  - **JEP** (JDK Enhancement Proposal), **JFR** (JDK Flight Recorder), **CDS** (class data sharing) and **AOT** (ahead-of-time): see the [upgrade checklist](upgrade-service-jdk-21-to-25.md) for analogies.
- **Measured figures** (Catalog 10) come from one quiet run on one Windows laptop; other machines, containers, collectors and heap sizes were not measured. ✅[^timing]

## Catalog

### 1. Calls that now throw or are gone

| Call | 21 | 25 | What to use | Documented in |
|---|---|---|---|---|
| `System.setSecurityManager(…)` without options | `UnsupportedOperationException: The Security Manager is deprecated and will be removed in a future release`; with `-Djava.security.manager=allow` it installed one, and reading `user.home` then threw `java.security.AccessControlException` | `UnsupportedOperationException: Setting a Security Manager is not supported` | Nothing in the JDK (see [launch options](jdk-25-launch-options.md), Lookup notes) | JEP 486 (JDK 24) ✅[^win21][^win25][^jep486]; the Migration Guide says the API itself will be removed in a future release ✅[^mig-sig24] |
| `AccessController.doPrivileged(…)`, `System.getSecurityManager()` | Runs the action; `null` | The same results; JEP 486 says `doPrivileged` now runs the action at once | — | ✅[^win21][^win25][^jep486] |
| `Subject.doAs` + `Subject.getSubject(AccessController.getContext())` | `[svc-user]` | `java.lang.UnsupportedOperationException: getSubject is not supported`, always: JDK 23 made it throw unless the Security Manager is allowed (JDK-8296244), and since JDK 24 it cannot be allowed | `Subject.callAs` + `Subject.current()`: `[svc-user]` on both JDKs, so the replacement can ship before the upgrade | ✅[^win21][^win25][^rn23][^jep486] |
| `Thread.suspend()`, `Thread.resume()`, `Thread.countStackFrames()`, `ThreadGroup.stop()`, compiled against 21 | `Thread.suspend()` threw `java.lang.UnsupportedOperationException: null` | All four threw `NoSuchMethodError`, for example `'void java.lang.Thread.suspend()'`. A `catch (UnsupportedOperationException e)` around the call no longer catches anything: `NoSuchMethodError` is an `Error` | Remove the calls; `javac --release 25` reports them (Catalog 4) | Migration Guide: `countStackFrames` removed in Java SE 22; `Thread.resume`, `Thread.suspend`, `ThreadGroup.stop`, `ThreadGroup.resume` and `ThreadGroup.suspend` in Java SE 23 ✅[^win21][^win25][^xwin][^mig-removed] |
| `Thread.stop()` | `java.lang.UnsupportedOperationException: null` | The same | — | ✅[^win21][^win25] |
| A class with a finalizer | The finalizer ran by default and not with `--finalization=disabled` | The same | — | ✅[^win21][^win25] |

### 2. New warnings on JDK 25

JDK 21 printed none of these for the same class files. ✅[^win21][^win25]

| Trigger | First line, on standard error | How often | To silence or enforce | Next step announced |
|---|---|---|---|---|
| A memory-access method of `sun.misc.Unsafe`, such as `allocateMemory` | `WARNING: A terminally deprecated method in sun.misc.Unsafe has been called`. The second of the four lines names the calling class and where it was loaded from, which tells which jar to upgrade or report ✅[^win25][^xwin] | At most once per run, under the default `warn` ✅[^javaman25] | `--sun-misc-unsafe-memory-access` ([launch options](jdk-25-launch-options.md), Catalog 7) | JEP 498: throw on every such call in JDK 26 or later, then remove the methods ✅[^jep498] |
| `System.load` of a native library: `attach.dll` on Windows, `libattach.so` on Linux | `WARNING: A restricted method in java.lang.System has been called`; the last line says restricted methods will be blocked in a future release unless native access is enabled ✅[^win25][^lin25] | At most once per module ✅[^javaman25][^jep472] | `--enable-native-access=ALL-UNNAMED`, which JDK 21 also accepts ✅[^win21] | The `java` manual: the default will change in a future release ✅[^javaman25] |
| `TimeZone.getTimeZone("PST")`, or any ID that is a key of `ZoneId.SHORT_IDS` | `WARNING: Use of the three-letter time zone ID "PST" is deprecated and it will be removed in a future release` ✅[^win25] | **Every call**: two calls gave two warnings, so a service that resolves such an ID per request writes one line per request ✅[^win25][^tz25] | — | Removal, in the warning's own words |

### 3. Results that change without an error

Every 21 and 25 value comes from the lab outputs; the Windows rows were checked natively and the others on both platforms. ✅[^win21][^win25][^lin21][^lin25]

| Area | 21 | 25 | Change | What it means for a service |
|---|---|---|---|---|
| `CompletableFuture.supplyAsync` without an executor, under `-XX:ActiveProcessorCount=1` or `2` (common-pool parallelism 1); in containers also under `--cpus=1` and `--cpus=2` | `ran on thread: Thread-0`: a new thread per task | `ran on thread: ForkJoinPool.commonPool-worker-1` | JDK-8319447 (25) ✅[^rn25] | Async stages without an executor now share the common pool, so blocking calls inside `supplyAsync` can starve each other: pass an explicit executor for blocking work ✅[^rn25][^win25][^lin25]. In containers at `--cpus=4`, both JDKs used the common pool ✅[^lin21][^lin25] |
| `ForkJoinPool instanceof ScheduledExecutorService` | `false` | `true` | JDK-8319447 ✅[^rn25] | — |
| `Socket.connect` to a closed port, then `isClosed()` | `false`; a second `connect` threw `SocketException: Socket closed` | `true`; a second `connect` threw `SocketException: Socket is closed` | JDK-8343791 (24) ✅[^rn24] | Calling `connect` again on the same `Socket` already failed on 21; on 25 `isClosed()` says so. Create a new `Socket` per attempt ✅[^win21][^win25] |
| `Socket.connect` to an unresolved address, then `isClosed()` | `UnknownHostException`, `false` | `UnknownHostException`, `true` | JDK-8343791 ✅[^rn24] | As above |
| `new File("")`: `exists`, `isDirectory`, `canRead`, `lastModified() > 0` | All `false` | All `true`: treated as the current directory | JDK-8024695 (25) ✅[^rn25] | — |
| Windows: `File.delete()` on a read-only file | `true`, file gone | `false`, file still there | JDK-8355954 (25) ✅[^rn25] | A system property restores the 21 result ([launch options](jdk-25-launch-options.md), Catalog 7) |
| Windows: `createNewFile("trailing ")`, `mkdir("trailingdir ")` | `true`, and the names on disk lose the space (`[trailing]`, `[trailingdir]`) | `java.io.IOException: Invalid file path`; `mkdir` returns `false` | JDK-8354450 (25) ✅[^rn25] | — |
| `TimeZone.getTimeZone("EST").toZoneId()`; also `MST`, `HST` | `-05:00` (`-07:00`, `-10:00`) | `America/Panama` (`America/Phoenix`, `Pacific/Honolulu`) | JDK-8340477 (24) ✅[^rn24] | — |
| `DateTimeFormatter.ofLocalizedDateTime(MEDIUM)`, locale `en-IN` | `03-Dec-2026, 2:05:00\u202fpm` | `3 Dec 2026, 2:05:00\u202fpm` | CLDR 44 to 47 in JDK 22 to 25 ✅[^rn22][^rn23][^rn24][^rn25] | The Migration Guide warns that dates and currencies may format differently after an upgrade ✅[^mig-prep] |
| The same, `vi-VN`; and the `en-IN` `FULL` date | `14:05:00, 3 thg 12, 2026`; `Thursday, 3 December, 2026` | `14:05:00 3 thg 12, 2026`; `Thursday, 3 December 2026` | As above | As above |
| `new DecimalFormat("").getMaximumFractionDigits()` | `2147483647` | `340` | JDK-8326908 (23) ✅[^rn23] | — |
| `jstat -gc` with the Serial or Parallel collector: Eden used (`EU`), read from PerfData | Non-zero (4858.3, 5536.0, 5875.0 on Windows) | `0.0` in every sample; with G1 still non-zero | JDK-8241678 (25): Serial and Parallel heap counters now update only after a collection ✅[^rn25] | Dashboards that read Eden usage from PerfData (`jstat`, some agents) show 0; the release note points to JFR and JMX (Java Management Extensions) for accurate values ✅[^rn25] |
| A virtual thread blocked inside `synchronized`, one carrier thread | Carrier pinned: `timed out after 3 s, vt-B never ran`; one `jdk.VirtualThreadPinned` JFR event | `released by vt-B`; zero pinned events | JEP 491 (24) ✅[^jep491] | JEP 491 names cases that still pin: blocking while a class is loaded or initialized, and native frames on the stack ✅[^jep491] |
| The same with a `ReentrantLock` | `released by vt-B` | `released by vt-B` | — | — |
| A JFR recording with `default.jfc` of a program that throws 20 exceptions | `jdk.JavaExceptionThrow`: 0 events | 20 events | JDK-8351594 (25): enabled, 100 per second; `FileRead`, `FileWrite`, `SocketRead` and `SocketWrite` threshold 20 ms → 1 ms, with the same throttle ✅[^rn25] | — |
| `Security.getProperty("jdk.includeInExceptions")` | `null` | `hostInfoExclSocket` | JDK-8348986 (25) ✅[^rn25] | — |
| `System.getProperty("stdin.encoding")` | `null` | `cp437` on Windows, `UTF-8` in the containers | Observed only | — |

### 4. Build changes

| Change | 21 | 25 | What to do | Documented in |
|---|---|---|---|---|
| An annotation processor registered in a jar on the class path, no processor option | Runs, after a long note (`Note: Annotation processing is enabled because one or more processors were found on the class path…`); the lab's processor printed `Note: LabProcessor ran` | Not run, no message, exit 0: any code the processor generates is missing | `-proc:full` (ran it on both) or a processor path; the JDK 23 release note names the Maven Compiler plugin property for it | JDK-8321314 (23) ✅[^win21][^win25][^rn23] |
| `javac --release 21 --enable-preview` | Compiles preview code: `STR."hello \{user}"` gives class file version `65.65535` ✅[^jep12][^xwin] | `error: invalid source release 21 with --enable-preview (preview language features are only supported for release 25)` ✅[^win25] | Rewrite preview code; it cannot be recompiled for 21 on 25 | — |
| JDK 21 preview class files (version `65.65535`) run on 25, with or without `--enable-preview` | — | `UnsupportedClassVersionError: StringTemplate21 (class file version 65.65535) was compiled with preview features that are unsupported. This version of the Java Runtime only recognizes preview features for class file version 69.65535` ✅[^xwin][^xlin] | Rewrite and recompile | JEP 12: a JVM for one Java SE release must not define a class file that depends on the preview features of another release ✅[^jep12] |
| String templates (`STR."…\{x}"`) | Preview | `error: illegal escape character` | Rewrite | Withdrawn from JDK 23, JEP 465 ✅[^win25][^jep465] |
| `ScopedValue.runWhere` | Preview API: without `--enable-preview`, `ScopedValue is a preview API and is disabled by default.` ✅[^win21] | `error: cannot find symbol` ✅[^win25] | `ScopedValue.where(KEY, value).run(…)` | JEP 487 removed `callWhere` and `runWhere` ✅[^jep487] |
| `javac --release 25` on code that calls the removed `Thread` methods and `Unsafe` | — | The lab file stopped with `4 errors` (`cannot find symbol`) and 16 warnings such as `[removal] allocateMemory(long) in Unsafe has been deprecated and marked for removal` ✅[^win25] | Fix the errors | — |
| `jdeprscan --for-removal` | Lists `Thread.suspend`, `resume`, `countStackFrames` and `ThreadGroup.stop` | Lists `Thread::stop`, the Security Manager API, `Subject::getSubject` and `finalize`, but not the four removed methods ✅[^win21][^win25] | Run it from JDK 21, or compile with `--release 25` | — |
| `jdeps --jdk-internals app.jar` | `sun.misc.Unsafe JDK internal API (jdk.unsupported)` | The same line ✅[^win21][^win25] | — | — |
| `javac -nowarn` | `javac` 21 still printed `warning: Unsafe is internal proprietary API and may be removed in a future release` three times ✅[^xwin] | Not run | — | — |

### 5. Collectors, compact headers and `jlink`

Collector and maximum heap chosen in a container (`java -XX:+PrintFlagsFinal`), the same on 21 and 25:

| Container limits | Collector | Maximum heap |
|---|---|---|
| `--cpus=1 --memory=1g` | Serial | 268,435,456 bytes |
| `--cpus=2 --memory=1g` | Serial | 268,435,456 bytes |
| `--cpus=2 --memory=2g` | G1 | 536,870,912 bytes |
| `--cpus=4 --memory=4g` | G1 | 1,073,741,824 bytes |

✅[^lin21][^lin25] `-XshowSettings:system` printed `Provider: cgroupv2`, `Effective CPU Count: 2` and `Memory Limit: 1.00G` on both. ✅[^lin21][^lin25]

| Feature | 21 | 25 | Documented in |
|---|---|---|---|
| Compact object headers | `-XX:+UseCompactObjectHeaders`: `Unrecognized VM option` | Accepted without an unlock option, off by default; 8 bytes less per `record Point(int x, int y)` in one run (Catalog 10) ✅[^win25][^timing] | JEP 519; the `java` manual gives 4 bytes per object on average ✅[^jep519][^javaman25] |
| `jlink` | The JDK has a `jmods` folder | No `jmods` folder (Windows zip and image); `jlink --help` ends with `Capabilities:` / `Linking from run-time image enabled`. A `java.base`-only image builds on both JDKs. On 25 an image that contains `jdk.jlink` fails (`Error: This JDK does not contain packaged modules and cannot be used to create another image with the jdk.jlink module`), and so does any `jlink` run after `conf/security/java.security` was edited (`Error: /opt/java/openjdk/conf/security/java.security has been modified`, exit 1) ✅[^win21][^win25][^lin21][^lin25] | JEP 493 describes both limits and leaves the feature to each vendor's build ✅[^jep493] |
| CDS archives and the AOT cache | — | A JDK 21 CDS archive is rejected; an AOT cache works only with the class path it was trained on: see [launch options](jdk-25-launch-options.md), Catalog 7 | — |

### 6. Language features final in 25

`Features25.java` compiled and ran on 25 with no options; on 21 it failed to compile, with `error: '.' expected` at `import module` and `unnamed variables are a preview feature`. ✅[^win21][^win25]

| Feature | What the run printed on 25 | JEP |
|---|---|---|
| Scoped values | `scoped value inside run(): req-42`; `bound after run() returned: false`; `ScopedValue.orElse(null) threw NullPointerException`; a thread from `Thread.ofVirtual()` started inside `run()` `sees the value bound: false` | 506 ✅[^jep506] |
| Flexible constructor bodies | `Base() called describe(), which saw name=orders`: the subclass validated and assigned its field before `super()` | 513 ✅[^jep513] |
| Module import declarations | `import module java.base;` resolved `List` and `Gatherers`: `[[1, 2], [3, 4], [5]]` | 511 ✅[^jep511] |
| Compact source files and instance main methods | `java Compact.java` with `void main()` printed `IO is java.lang.IO` | 512 ✅[^jep512][^mig-sig25] |
| Unnamed variables, final since 22 | `unnamed variable loop counted 5` | 456 ✅[^jep456] |

### 7. What did not change

| Check | Result on 21 and 25 |
|---|---|
| The `service-practices` fixtures compiled with `--release 21` | **36** `PASS`, 2 `OBSERVED` and one `lab.LookupWork` JFR event on Windows 21, Windows 25, Linux 21 and Linux 25; the four line sets are byte-for-byte identical, and classes compiled by `javac` 21 and run on 25 printed the same lines on both platforms ✅[^win21][^win25][^lin21][^lin25][^xwin][^xlin] |
| `JdbcBoundaryLab` against PostgreSQL 18.7 with pgJDBC 42.7.8 | **9** `PASS` on each JDK, natively and in containers ✅[^jdbc] |
| TLS (Transport Layer Security) defaults on 21.0.13.1 and 25.0.5.1 | `TLS_RSA_*` and `rsa_pkcs1_sha1 usage HandshakeSignature` both in `jdk.tls.disabledAlgorithms`; 31 default client cipher suites, none `TLS_RSA_*`; protocols `[TLSv1.3, TLSv1.2]` ✅[^win21][^win25] |
| `jdeps --jdk-internals`, finalization, `Thread.stop`, `doPrivileged`, `ReentrantLock` hand-off between virtual threads | The same ✅[^win21][^win25] |
| Default time zone in a container | `/etc/localtime` won when it disagreed with `/etc/timezone` (`tz default=Asia/Tokyo`), `TZ` overrode both, and the image as built gave `Etc/UTC` ✅[^lin21][^lin25] |
| Collector and maximum heap under the four limits of Catalog 5 | The same ✅[^lin21][^lin25] |

### 8. Windows vs Linux

| Check | Windows 11 x64 native | Linux container | The same 21-vs-25 difference on both? |
|---|---|---|---|
| `File.delete` on a read-only file | 21 `true`, 25 `false` | `true` on both | No: Windows only ✅[^win21][^win25][^lin21][^lin25] |
| Names ending in a space | 21 strips the space, 25 `Invalid file path` | Kept with the space on both: `[[trailing ], [trailingdir ]]` | No: Windows only ✅[^win21][^win25][^lin21][^lin25] |
| `-XX:+UseContainerSupport` | `Unrecognized VM option` on both | Accepted on both | — ✅[^win21][^win25][^lin21][^lin25] |
| JFR CPU-time sampling (25) | Not supported, 0 events | 61 events | — ✅[^win25][^lin25] |
| `UnknownHostException` message for `no-such-host.invalid` | `No such host is known (no-such-host.invalid)` | `no-such-host.invalid: Temporary failure in name resolution` | The same on 21 and 25 ✅[^win21][^win25][^lin21][^lin25] |
| `stdin.encoding` (25) | `cp437` | `UTF-8` | `null` on 21 ✅[^win21][^win25][^lin25] |
| `jmods` folder | 21 has it, 25 does not | 21 has it, 25 does not | Yes ✅[^win21][^win25][^lin21][^lin25] |
| Every other check in Catalog 1 to 7 and in [launch options](jdk-25-launch-options.md) | The same 21-vs-25 difference | The same 21-vs-25 difference | Yes ✅[^win21][^win25][^lin21][^lin25] |

### 9. Already changed inside JDK 21 update releases

A JDK 21 that is kept up to date already has some of the 24 and 25 changes, so a move from an old 21 build shows more differences than these tables.

| Change | JDK 21 GA (general availability) source | 21.0.13.1+2 | Introduced in |
|---|---|---|---|
| `jdk.tls.disabledAlgorithms` | No `TLS_RSA_*` | Adds `TLS_RSA_*` and the three `… usage HandshakeSignature` SHA-1 entries | JDK 24 (JDK-8245545) and 25 (JDK-8340321); the Migration Guide lists the two mechanisms behind these entries under JDK 24 and JDK 25 ✅[^sec21][^sec21u][^rn24][^rn25][^mig-sec] |
| Default time zone on Linux | Reads `/etc/timezone` first on Debian-style systems | No longer reads `/etc/timezone`; starts from `/etc/localtime`. The container run confirms it: 21.0.13.1 chose `Asia/Tokyo` over `Europe/Paris` | JDK 25 (JDK-8345213) ✅[^tzmd21][^tzmd21u][^rn25][^lin21] |
| `javac -proc:full` | — | Exists; it ran there | The JDK 23 release note says the option was backported to update trains ✅[^win21][^rn23] |

### 10. Measured start-up time and heap (one quiet run)

**Conditions.** One laptop and one session, alone on the machine, 2026-12-03 06:38 UTC: Windows 11 x64 native (Smart App Control off), Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, AC power, Git Bash from Git for Windows 2.56.0, the two Temurin Windows x64 zips. One `app.jar`, compiled by `javac` 21 with `--release 21`, so both JDKs ran the same class files. ✅[^lab][^timing]

**Start-up:** 21 runs per configuration of `java -cp app.jar UpgradeLab noop`, timed with Git Bash's `date +%s%N` before and after, so each time includes starting the process from Git Bash. The AOT cache was made in one step with `-XX:AOTCacheOutput=app.aot` (`AOTCache creation is complete: app.aot 13893632 bytes`) and used with `-XX:AOTCache=app.aot -XX:AOTMode=on`. ✅[^lab][^timing][^jep514]

| Configuration | Median of 21 runs | Range | Difference |
|---|---|---|---|
| JDK 21 | 236 ms | 221–391 ms; the first run took 391 ms, the other 20 at most 274 ms | — |
| JDK 25 | 201 ms | 190–234 ms | 35 ms less than JDK 21: (236 − 201) ÷ 236 = 14.8% |
| JDK 25 with the AOT cache | 161 ms | 154–182 ms | 40 ms less than JDK 25 without it: (201 − 161) ÷ 201 = 19.9%; 75 ms less than JDK 21: (236 − 161) ÷ 236 = 31.8% |

✅[^timing]

**Heap:** `Footprint 2000000` keeps 2,000,000 `record Point(int x, int y)` objects alive in an `Object[]` and prints how much the heap's used bytes, read from the `MemoryMXBean`, grew between a `System.gc()` before and one after; `-Xms512m -Xmx512m -XX:+UseSerialGC`, three runs per configuration, and all three printed the same number. ✅[^lab][^timing]

| Configuration | Heap growth for 2,000,000 records | Per record, array slot included |
|---|---|---|
| JDK 21 | 53,138,560 bytes | 26.6 bytes |
| JDK 25 | 53,138,600 bytes | 26.6 bytes |
| JDK 25 with `-XX:+UseCompactObjectHeaders` | 37,138,472 bytes | 18.6 bytes |

✅[^timing]

## Lookup notes
- **Conflict: are module import declarations final in 25?** The Migration Guide's "Significant Changes in JDK 25" page says the feature "is re-previewed for this release". JEP 511 has status Closed / Delivered in release 25 and is not marked preview, and `javac` 25 compiled `import module java.base;` with no `--enable-preview` and no note. The JEP and the run govern. The guide's JDK 24 page has the same sentence, which was true for JDK 24, so the JDK 25 page most likely repeats it by mistake. ✅[^mig-sig25][^mig-sig24][^jep511][^win25]
- **Scoped values and child threads.** JEP 506 describes bindings inherited by the child threads that `StructuredTaskScope` creates, and that API is still in preview in 25 (JEP 505, fifth preview); a thread started with `Thread.ofVirtual()` inside `run()` did not see the binding. ✅[^jep506][^jep505][^win25]
- **The G1-everywhere default is not in 25.** JEP 523, which makes G1 the default also where the JVM picks Serial today, is in release 27; in the lab both JDKs chose Serial under `--cpus=1 --memory=1g` and `--cpus=2 --memory=1g` (Catalog 5). ✅[^jep523][^lin21][^lin25]
- **The JDK 24 `OperatingSystemMXBean` CPU-load bug on Windows** (methods returning -1, JDK-8350820) did not show on 25.0.5.1: `getCpuLoad()` returned a value ≥ 0 natively on Windows. ✅[^rn24][^win25]
- **`jdeprscan` from the new JDK misses what is already gone** (Catalog 4): run it from the old JDK, or compile with `--release 25`. ✅[^win21][^win25]
- **Start-up, reading Catalog 10.** The median ignores the slow first JDK 21 run; the lab does not show why that run was slow, nor which change between JDK 21 and 25 saves the 35 ms. ✅[^timing] Each time includes the process start from Git Bash, a fixed part that is the same for every configuration and that no JVM option can shorten. ✅[^lab] That fixed part makes any percentage smaller than the share of the JVM's own start-up that the cache removed; the 40 ms difference of the two medians does not contain it.
- **Start-up against JEP 483.** JEP 483 compares JDK 23 without a cache with JDK 24 with one: a small `HelloStream` program went from 0.031 s to 0.018 s and Spring PetClinic 3.2.0 from 4.486 s to 2.604 s, 42% less for both, with caches of 11.4 and 130 megabytes. ✅[^jep483] The lab's 19.9% compares JDK 25 with and without a cache and includes the process start, so it is not the same measurement.
- **Heap: the upgrade alone changes nothing.** JDK 21 and 25 differ by 40 bytes for 2,000,000 objects, because compact headers are off by default in 25. ✅[^timing][^javaman25]
- **Heap: compact headers saved 8 bytes per record:** 53,138,600 − 37,138,472 = 16,000,128 bytes, and 16,000,128 ÷ 2,000,000 = 8.0 bytes, 30.1% of the heap growth. ✅[^timing]
- **Why 8 bytes and not the manual's 4.** JEP 450, which introduced the feature, shrinks the header from 96 to 128 bits (12 to 16 bytes) to 64 bits (8 bytes) on 64-bit platforms; the usual header is a 64-bit mark word (identity hash code, garbage-collection age and lock bits) plus a 32-bit compressed class pointer, which is on by default. ✅[^jep450] Objects are aligned to 8 bytes by default. ✅[^javaman25] From these, a `Point` takes 12 + 8 = 20 bytes, rounded up to 24, with the old header, and 8 + 8 = 16 bytes with the compact one. An object whose size rounds the other way saves nothing, for example one `int` field: 12 + 4 = 16 against 8 + 4 = 12, rounded up to 16. That is how an average of 4 bytes per object, the `java` manual's figure ✅[^javaman25], fits with 8 bytes for this record; the lab measured only `Point`.
- **Heap: use the difference, not the per-record figure.** With compressed references, 4 bytes each by default for heaps under 32 GB ✅[^javaman25], the layout above predicts about 2,000,000 × (24 + 4) = 56,000,000 bytes for JDK 25 and 2,000,000 × (16 + 4) = 40,000,000 bytes with compact headers. The measured growth is about 2.86 MB lower in both (2,861,440 and 2,861,528 bytes); the lab does not explain that gap, and it cancels in the difference between configurations.
- **Heap against JEPs 519 and 450.** JEP 519 reports, in one setting, SPECjbb2015 using 22% less heap space and 8% less CPU time, 15% fewer collections in another, and a highly parallel JSON parser benchmark running in 10% less time; JEP 450 reports that early adopters of Project Lilliput typically saw live data shrink by 10%–20% in real applications, and puts the average object size of many workloads at 32 to 64 bytes. ✅[^jep519][^jep450] The lab's 30.1% comes from a heap that holds almost nothing but 2,000,000 records of 24 bytes and their array, so headers are a larger share of it than in those workloads; it measured no CPU time and no collections.

## Takeaways
- Pass an explicit executor to `supplyAsync` for blocking work: on one or two CPUs, JDK 25 runs stages without one in the common pool. [rule-candidate]
- Create a new `Socket` for each connection attempt. [rule-candidate]
- Move from `Subject.getSubject` to `Subject.callAs` and `Subject.current()` while still on JDK 21; both JDKs run the replacement.
- Re-run on JDK 25 the tests that touch executors, sockets, Windows file handling, time-zone IDs, formatted dates and numbers, PerfData metrics and JFR settings.
- Read Eden usage of the Serial and Parallel collectors from JFR or JMX, not from `jstat`, on JDK 25.
- Judge compact object headers by the heap difference on your own objects; the lab's 8 bytes per record holds for one record shape.

## Verification status
- Verified: 108 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [Significant Changes in JDK 25 Release](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-25.html) — Oracle, JDK 25 Migration Guide. Backs: Lookup notes, module imports described as re-previewed; Catalog 6, compact source files final and `IO` in `java.lang`. [^mig-sig25]
- [Significant Changes in JDK 24 Release](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-24.html) — Oracle, JDK 25 Migration Guide. Backs: Catalog 1, the Security Manager API will be removed; Lookup notes, module import declarations re-previewed in JDK 24. [^mig-sig24]
- [Removed APIs](https://docs.oracle.com/en/java/javase/25/migrate/removed-apis.html) — Oracle, JDK 25 Migration Guide. Backs: Catalog 1, `Thread.countStackFrames` removed in 22; `Thread.suspend`/`resume` and `ThreadGroup.stop`/`resume`/`suspend` removed in 23. [^mig-removed]
- [Preparing for Migration](https://docs.oracle.com/en/java/javase/25/migrate/preparing-migration.html) — Oracle, JDK 25 Migration Guide. Backs: Catalog 3, the warning about changed date and currency formats. [^mig-prep]
- [Security Updates](https://docs.oracle.com/en/java/javase/25/migrate/security-updates.html) — Oracle, JDK 25 Migration Guide. Backs: Catalog 9, JDK 24 adds disabling TLS cipher suites by pattern and JDK 25 disabling signature schemes by TLS scope, the mechanisms behind the `TLS_RSA_*` and `HandshakeSignature` entries. [^mig-sec]
- [JDK 22 Release Notes](https://www.oracle.com/java/technologies/javase/22-relnote-issues.html) — Oracle, 2024. Backs: Scope and Catalog 3, CLDR 44. [^rn22]
- [JDK 23 Release Notes](https://www.oracle.com/java/technologies/javase/23-relnote-issues.html) — Oracle, 2024. Backs: Catalog 4, JDK-8321314 annotation processing and `-proc:full`; Catalog 1, JDK-8296244 `Subject.getSubject`; Catalog 3, JDK-8326908 `DecimalFormat("")`, CLDR 45; Catalog 9, `-proc:full` backported. [^rn23]
- [JDK 24 Release Notes](https://www.oracle.com/java/technologies/javase/24-relnote-issues.html) — Oracle, 2025. Backs: Catalog 3, JDK-8340477 EST/MST/HST, JDK-8343791 `Socket.connect` closes the socket, CLDR 46; Catalog 9, JDK-8245545 `TLS_RSA_*`; Lookup notes, JDK-8350820 CPU load -1 on Windows. [^rn24]
- [JDK 25 Release Notes](https://www.oracle.com/java/technologies/javase/25-relnote-issues.html) — Oracle, 2025. Backs: Catalog 3, JDK-8319447 `ForkJoinPool` and `CompletableFuture`, JDK-8024695, JDK-8355954 and JDK-8354450 `java.io.File`, JDK-8351594 JFR defaults, JDK-8348986 `jdk.includeInExceptions`, JDK-8241678 PerfData, CLDR 47; Catalog 9, JDK-8340321 SHA-1 handshake signatures, JDK-8345213 `/etc/localtime`. [^rn25]
- [The java Command, JDK 25](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle. Backs: Catalog 2, `--sun-misc-unsafe-memory-access` and `--illegal-native-access` default `warn`; Catalog 5, compact object headers off by default, 4 bytes per object; Lookup notes, `-XX:ObjectAlignmentInBytes` 8 by default, compressed references as 32-bit offsets for heaps up to 32 GB. [^javaman25]
- [JEP 12: Preview Features](https://openjdk.org/jeps/12) — OpenJDK. Backs: Catalog 4, a preview class file has minor version 65535 and belongs to one release. [^jep12]
- [JEP 450: Compact Object Headers (Experimental)](https://openjdk.org/jeps/450) — OpenJDK, JDK 24. Backs: Lookup notes, headers from 96–128 bits to 64 bits, the mark word and the 32-bit compressed class pointer, live data 10%–20% smaller for early adopters, average object sizes of 32 to 64 bytes. [^jep450]
- [JEP 456: Unnamed Variables & Patterns](https://openjdk.org/jeps/456) — OpenJDK, JDK 22. Backs: Catalog 6, unnamed variables final since 22. [^jep456]
- [JEP 465: String Templates](https://openjdk.org/jeps/465) — OpenJDK. Backs: Catalog 4, withdrawn and removed from JDK 23. [^jep465]
- [JEP 472: Prepare to Restrict the Use of JNI](https://openjdk.org/jeps/472) — OpenJDK, JDK 24. Backs: Catalog 2, one warning per module. [^jep472]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24. Backs: Lookup notes, the `HelloStream` and Spring PetClinic 3.2.0 start-up figures, JDK 23 against JDK 24 with a cache. [^jep483]
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486) — OpenJDK, JDK 24. Backs: Catalog 1, `doPrivileged` runs the action at once; the Security Manager can no longer be allowed. [^jep486]
- [JEP 487: Scoped Values (Fourth Preview)](https://openjdk.org/jeps/487) — OpenJDK, JDK 24. Backs: Catalog 4, `callWhere` and `runWhere` removed. [^jep487]
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491) — OpenJDK, JDK 24. Backs: Catalog 3, `synchronized` no longer pins; the remaining pinning cases. [^jep491]
- [JEP 493: Linking Run-Time Images without JMODs](https://openjdk.org/jeps/493) — OpenJDK, JDK 24. Backs: Catalog 5, the capability line, no image with `jdk.jlink`, failure after editing configuration files, vendor choice. [^jep493]
- [JEP 498: Warn upon Use of Memory-Access Methods in sun.misc.Unsafe](https://openjdk.org/jeps/498) — OpenJDK, JDK 24. Backs: Catalog 2, phases warn (24), throw (26 or later), remove. [^jep498]
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505) — OpenJDK, JDK 25. Backs: Lookup notes, `StructuredTaskScope` is still a preview API in 25. [^jep505]
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506) — OpenJDK, JDK 25. Backs: Catalog 6, final API, `orElse` rejects `null`; Lookup notes, inheritance through `StructuredTaskScope`. [^jep506]
- [JEP 511: Module Import Declarations](https://openjdk.org/jeps/511) — OpenJDK, JDK 25. Backs: Catalog 6 and Lookup notes, Closed / Delivered in 25. [^jep511]
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512) — OpenJDK, JDK 25. Backs: Catalog 6, final in 25. [^jep512]
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513) — OpenJDK, JDK 25. Backs: Catalog 6, statements, including field assignments, before `super(…)`. [^jep513]
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514) — OpenJDK, JDK 25. Backs: Catalog 10, one-step `-XX:AOTCacheOutput`. [^jep514]
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519) — OpenJDK, JDK 25. Backs: Catalog 5, a product feature; Lookup notes, SPECjbb2015 22% less heap and 8% less CPU time, 15% fewer collections, a JSON parser benchmark 10% faster. [^jep519]
- [JEP 523: Make G1 the Default Garbage Collector in All Environments](https://openjdk.org/jeps/523) — OpenJDK, release 27. Backs: Lookup notes, not in 25. [^jep523]
- [TimeZone.java at jdk-25+36](https://raw.githubusercontent.com/openjdk/jdk/jdk-25%2B36/src/java.base/share/classes/java/util/TimeZone.java) — OpenJDK, JDK 25 GA source. Backs: Catalog 2, `getTimeZone` prints the three-letter warning on every call with a `SHORT_IDS` key. [^tz25]
- [TimeZone_md.c at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/unix/native/libjava/TimeZone_md.c) — OpenJDK, JDK 21 GA source. Backs: Catalog 9, `/etc/timezone` read first. [^tzmd21]
- [TimeZone_md.c at jdk21u jdk-21.0.13.1+2](https://raw.githubusercontent.com/openjdk/jdk21u/jdk-21.0.13.1%2B2/src/java.base/unix/native/libjava/TimeZone_md.c) — OpenJDK, JDK 21 update source. Backs: Catalog 9, no `/etc/timezone` any more. [^tzmd21u]
- [java.security at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/share/conf/security/java.security) — OpenJDK, JDK 21 GA source. Backs: Catalog 9, no `TLS_RSA_*` in `jdk.tls.disabledAlgorithms`. [^sec21]
- [java.security at jdk21u jdk-21.0.13.1+2](https://raw.githubusercontent.com/openjdk/jdk21u/jdk-21.0.13.1%2B2/src/java.base/share/conf/security/java.security) — OpenJDK, JDK 21 update source. Backs: Catalog 9, `TLS_RSA_*` and the `HandshakeSignature` entries. [^sec21u]
- [UpgradeLab.java and the runners](../../research/java/upgrade-21-to-25/run.sh) — `research/java/upgrade-21-to-25/`: `UpgradeLab.java`, `run.sh`, `container.sh`, `cross.sh`, `container-cross.sh`, `fixtures-jdbc.sh`, `fixtures-jdbc-native.ps1`, `timing/timing.sh`, `timing/Footprint.java`; `features/`, `preview21/` and `processor/` hold the language, preview and annotation-processor checks; 2026-12-03. Backs: Scope, the method; Catalog 10, how the timing script measures. [^lab]
- [out/timing-win/timing.console.txt](../../research/java/upgrade-21-to-25/out/timing-win/timing.console.txt) — `bash research/java/upgrade-21-to-25/timing/timing.sh <temurin-21.0.13.1+2>/bin <temurin-25.0.5.1+2>/bin <new-dir> 21` under Git Bash (Git for Windows 2.56.0), Windows 11 x64 native (Smart App Control off), Intel Core i7-10750H, 31.8 GB, AC power, alone on the machine, 2026-12-03 06:38 UTC; the same folder holds each run's number and the cache creation log. Backs: Catalog 10 and its Lookup notes. [^timing]
- [out/win-21/](../../research/java/upgrade-21-to-25/out/win-21/00-env.txt) — Windows 11 x64 native (Smart App Control off), Temurin 21.0.13.1+2 Windows x64 zip, `run.sh` under Git Bash (Git for Windows 2.56.0), 2026-12-03 03:13–03:16 UTC. Backs: every 21 value on Windows. [^win21]
- [out/win-25/](../../research/java/upgrade-21-to-25/out/win-25/00-env.txt) — the same machine and script, Temurin 25.0.5.1+2 Windows x64 zip, 03:16–03:18 UTC. Backs: every 25 value on Windows. [^win25]
- [out/linux-21/](../../research/java/upgrade-21-to-25/out/linux-21/c00-image.txt) — `container.sh` with `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` (Temurin 21.0.13.1+2) on Docker Desktop 29.9.2 linux/amd64: image, ergonomics, `--cpus`, time zone, `jlink`, and the same checks as `win-21`. Backs: every 21 value in the container. [^lin21]
- [out/linux-25/](../../research/java/upgrade-21-to-25/out/linux-25/c00-image.txt) — the same with `eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), ending 03:19 UTC. Backs: every 25 value in the container. [^lin25]
- [out/cross-win/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-win/x01-cross.txt) — `cross.sh` natively on Windows: a `javac` 21 jar and JDK 21 preview class files run on JDK 25; `x02-*` holds the fixtures compiled by 21 and run on 25. Backs: Catalog 1, 2, 4 and 7. [^xwin]
- [out/cross-linux/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-linux/x01-cross.txt) — `container-cross.sh`: the JDK 21 image's JDK copied into a throwaway volume and used inside the JDK 25 image, same checks. Backs: Catalog 4 and 7. [^xlin]
- [out/jdbc/](../../research/java/upgrade-21-to-25/out/jdbc/linux-25.txt) — `fixtures-jdbc.sh` with each image against `postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (PostgreSQL 18.7), and `fixtures-jdbc-native.ps1` with EDB's PostgreSQL 18.7 Windows x64 zip on `127.0.0.1:5432`, both JDKs, pgJDBC 42.7.8 (SHA-256 checked). Backs: Summary, Scope and Catalog 7, the 9 JDBC assertions. [^jdbc]
- `knowledge/java/upgrading-21-to-25.md` — the deep dive this doc was synthesized from: every program, command and raw output, and the lab layout.

## Related
- [JDK 25 launch options](jdk-25-launch-options.md): the `java` options and properties, and what each JDK does with them.
- [Upgrade a Java service from JDK 21 to JDK 25](upgrade-service-jdk-21-to-25.md): the steps, in order.
- [Upgrading a Java service from JDK 21 to JDK 25](upgrading-21-to-25.md): the deep dive behind these tables.
- [Synchronization and virtual threads](synchronization-and-virtual-threads.md): pinning and locks on JDK 21.
- [Async timeouts and cancellation](async-timeouts-and-cancellation.md): `ForkJoinPool` and `CompletableFuture` on JDK 21 and 22.
- [Java service lab](service-lab.md): the fixtures re-run on both JDKs.

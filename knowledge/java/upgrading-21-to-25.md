---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2, Windows x64 zips and Linux amd64 images", "Windows 11 x64 native (Smart App Control off), Git for Windows 2.56.0", "eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0", "eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec", "Docker Desktop 29.9.2 (linux/amd64, cgroup v2)", "pgJDBC 42.7.8, PostgreSQL 18.7", "JDK 22 to 25 release notes and JEPs; JEP 523 (JDK 27) noted"]
last-updated: 2026-12-04
last-verified: 2026-12-03
synthesized-into:
  - { path: java/jdk-25-launch-options.md, on: 2026-12-04 }
  - { path: java/jdk-21-to-25-behaviour-changes.md, on: 2026-12-04 }
  - { path: java/upgrade-service-jdk-21-to-25.md, on: 2026-12-04 }
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [jdk-25, upgrade, migration, lts, security-manager, virtual-threads, jfr, aot-cache, cds, jlink, containers, windows]
---

# Upgrading a Java service from JDK 21 to JDK 25

## Summary
**TL;DR:** A service built for JDK (Java Development Kit) 21 mostly runs unchanged on JDK 25: the lab's 36 plain-Java assertions and 9 JDBC assertions passed on both, on Windows and in Linux containers. What breaks is at the edges. Launch options that enable the Security Manager now stop the JVM (Java Virtual Machine), `Subject.getSubject` and four removed `Thread`/`ThreadGroup` methods fail at run time, and preview class files from 21 no longer load. JDK 25 also prints new warnings for `sun.misc.Unsafe` memory access, JNI (Java Native Interface) library loading and three-letter time-zone IDs, and several results change silently: the default executor of `CompletableFuture` on small machines, `Socket` state after a failed connect, `java.io.File` on Windows, the `EST`/`MST`/`HST` zones, locale formats, `jstat` Eden usage, JFR defaults and annotation processing in `javac`. ✅[^win21][^win25][^lin21][^lin25][^jdbc][^rn23][^rn24][^rn25][^jep486]

**Use this when:** planning or reviewing a move of a service, its build or its container image from JDK 21 to JDK 25, or when a JDK 25 log shows a warning or a result that JDK 21 did not.

**Depth:** each change has a small program and its exact output on Temurin 21.0.13.1+2 and 25.0.5.1+2, both natively on Windows 11 x64 and in Linux amd64 containers; a launch-option table (31 option sets); removed and degraded APIs (application programming interfaces); new warnings; silent behaviour changes; build changes (annotation processing, preview class files); collectors, AOT (ahead-of-time) cache, CDS (class data sharing), `jlink` and JFR (JDK Flight Recorder) changes; features that are final in 25; a Windows-vs-Linux matrix; what JDK 21 update releases already changed; and conflicting sources. Start-up time and the heap taken by small objects were measured once, natively on Windows on a quiet machine, and compared with JEPs 483, 450 and 519 (§13).

## 1. The lab: what ran where

| Term | Plain-English analogy | Concrete example from this lab |
|---|---|---|
| LTS (long-term support) release | A model year that the vendor keeps repairing for years, while the releases in between get repairs only until the next one | `java -version` prints `2026-11-17 LTS` for both Temurin builds used here ✅[^win21][^win25]; JDK 22, 23 and 24 sat between them, so their release notes apply to a 21 → 25 move |
| JEP (JDK Enhancement Proposal) | The design note for one change, with its status and the release it shipped in | JEP 486 "Permanently Disable the Security Manager", release 24 ✅[^jep486] |
| Preview feature | A feature on a test track: it works only when you opt in, and only on the release that compiled it | `STR."hello \{user}"` compiled with `--enable-preview` on 21 gives class file version 65.65535 ✅[^jep12][^xwin] |
| Pinning (virtual threads) | A taxi driver who cannot hand the car to another driver while waiting at a red light, so the car stands idle | A virtual thread waiting inside `synchronized` kept its carrier thread on 21, so another virtual thread never ran (§5) ✅[^win21] |
| CDS archive and AOT cache | A pre-packed lunch box: classes the JVM would load and link at start-up are stored in a file and mapped in, instead of being prepared again | `-XX:AOTCacheOutput=app.aot` wrote a 10,420,224-byte `app.aot` on Windows (§8) ✅[^win25] |

**Machines and builds.**
- Windows 11 x64 native (Smart App Control off): Temurin **21.0.13.1+2** and **25.0.5.1+2** Windows x64 zips, Git Bash from Git for Windows 2.56.0. The JDK 25 zip `OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip` (141,295,462 bytes) came from Adoptium's `temurin25-binaries` GitHub release; its SHA-256 (Secure Hash Algorithm, 256-bit) checksum `849d380ab0a64d9098e7d3a2de28beb73841c3b255c8284f019ccd8748c5eb5b` matched both Adoptium's API and the release's `.sha256.txt`, `java.exe` carries a valid Authenticode signature from the Eclipse Foundation, and `legal/java.base/LICENSE` is the GPLv2 with the Classpath Exception. ✅[^dl]
- Linux containers: `eclipse-temurin:21@sha256:c861c938…656d0` (Temurin 21.0.13.1+2) and `eclipse-temurin:25@sha256:eb239215…aaec` (Temurin 25.0.5.1+2) on Docker Desktop 29.9.2, kernel 6.18.58.1-microsoft-standard-WSL2, cgroup v2, 12 logical CPUs (central processing units); every lab container ran with `--network none`. ✅[^lin21][^lin25][^lab]
- JDBC: PostgreSQL 18.7 (`postgres:18@sha256:64c8b0d3…` in a container, and EDB's Windows x64 zip natively) with pgJDBC 42.7.8 from Maven Central (SHA-256 `2a32a9dc…ab7c7`, checked before use). ✅[^jdbc]

**Programs** (all in [`research/java/upgrade-21-to-25/`](../../research/java/upgrade-21-to-25/run.sh)): `UpgradeLab.java` has one subcommand per check and is compiled with `javac --release 21`, so the same class files run on both JDKs. `run.sh <jdk-bin> <new-dir>` runs every check against one JDK and writes one file per check, each command echoed as `$ …` and followed by its output and `exit=<code>`. `container.sh` runs `run.sh` inside an image and adds the checks that need container limits; `cross.sh` and `container-cross.sh` run JDK 21 build outputs on JDK 25; `fixtures-jdbc.sh` and `fixtures-jdbc-native.ps1` run the existing `JdbcBoundaryLab`. ✅[^lab]

```sh
L=research/java/upgrade-21-to-25
bash $L/run.sh "<temurin-21>/bin" <new-dir>/win-21          # Git Bash on Windows, or any Bash
bash $L/run.sh "<temurin-25>/bin" <new-dir>/win-25
bash $L/cross.sh "<temurin-21>/bin" "<temurin-25>/bin" <new-dir>/cross-win
bash $L/container.sh eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0 <new-dir>/linux-21
bash $L/container.sh eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec <new-dir>/linux-25
bash $L/container-cross.sh <image-21> <image-25> <new-dir>/cross-linux
bash $L/fixtures-jdbc.sh <image-21>; bash $L/fixtures-jdbc.sh <image-25>
```

The outputs this doc quotes are committed under `research/java/upgrade-21-to-25/out/` (`win-21/`, `win-25/`, `linux-21/`, `linux-25/`, `cross-win/`, `cross-linux/`, `jdbc/`, and `timing-win/` for §13), with the work, source and JDK folders replaced by `<work>`, `<src>` and `<jdk>`. They were recorded on 2026-12-03 between 03:13 and 03:21 UTC (Coordinated Universal Time), the native JDBC run at 03:06 UTC, and the timing run of §13 at 06:38 UTC. ✅[^lab][^win21][^win25][^lin21][^lin25]

## 2. Upgrade order that the results suggest

The Migration Guide's order is: run the program on the new JDK first; then, in parallel, update third-party libraries, compile if needed and run `jdeps`; and read the significant changes of every release in between. ✅[^mig-prep] The lab adds what to look for at each step:

1. **Before switching, scan with the JDK 21 tools.** `jdeprscan --for-removal` from JDK 21 listed the calls to `Thread.suspend`, `resume`, `countStackFrames` and `ThreadGroup.stop`; the JDK 25 `jdeprscan` did not list them, because those methods no longer exist there (§4.3). `jdeps --jdk-internals` printed the same `sun.misc.Unsafe JDK internal API (jdk.unsupported)` line on both. ✅[^win21][^win25]
2. **Remove launch options that stop JDK 25 from starting** (§3): `-Djava.security.manager` in any form other than `disallow`, and `-Xnoagent`. ✅[^win25] Options that JDK 25 only warns about can go in the same change.
3. **Switch the runtime first, keep `--release 21` bytecode.** Classes built by `javac` 21 and run on JDK 25 printed the same lines as the same sources built by `javac` 25 with `--release 21`, including the same failures (§4.3) and the same fixture results (§10). ✅[^xwin][^xlin][^win25][^lin25]
4. **Read the new warnings in the logs** (§4) and decide per warning: fix the code, upgrade the library, or add the option that grants the access.
5. **Re-run the tests that touch the silent changes** (§5): executors on machines with one or two CPUs, socket reconnect logic, file handling on Windows, time zones, formatted dates and numbers, metrics read from `jstat` or PerfData, JFR settings.
6. **Rebuild what is tied to the release:** CDS archives and preview class files from JDK 21 did not work on 25, and a JDK 25 AOT cache worked only with the class path it was trained on (§7, §8). ✅[^xwin][^win25] Then switch the build JDK and fix annotation processing (§7).

## 3. Launch options a JDK 21 service may carry

Each line ran `java <options> -cp classes UpgradeLab noop`, which prints the date and the collector names. "OK" means exit 0 with no message. ✅[^win21][^win25][^lin21][^lin25]

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 |
|---|---|---|
| `-Djava.security.manager=allow`, `-Djava.security.manager` | Run; the second prints `WARNING: A command line option has enabled the Security Manager` | **Exit 1:** `java.lang.Error: A command line option has attempted to allow or enable the Security Manager. Enabling a Security Manager is not supported.` |
| `-Djava.security.manager=disallow` | OK | OK |
| `-XX:+UseZGC` (ZGC, the Z Garbage Collector) | Non-generational ZGC: `gc=[ZGC Cycles, ZGC Pauses]` | Generational: `gc=[ZGC Minor Cycles, ZGC Minor Pauses, ZGC Major Cycles, ZGC Major Pauses]` |
| `-XX:+UseZGC -XX:±ZGenerational` | Selects the mode | `warning: Ignoring option ZGenerational; support was removed in 24.0`, generational ZGC |
| `-XX:+UseShenandoahGC -XX:ShenandoahGCMode=generational` | Exit 1: `Unknown -XX:ShenandoahGCMode option` | OK |
| `-XX:+UseCompactObjectHeaders` (with or without `-XX:+UnlockExperimentalVMOptions`) | Exit 1: `Unrecognized VM option` | OK |
| `-XX:AOTCache=missing.aot` | Exit 1: `Unrecognized VM option` | Runs, after `[error][aot] … Loading static archive failed.` |
| `--sun-misc-unsafe-memory-access=allow`, `--illegal-native-access=allow` | Exit 1: `Unrecognized option` | OK |
| `--enable-native-access=ALL-UNNAMED` | OK | OK |
| `-Djava.locale.providers=COMPAT` (or `COMPAT,CLDR`) | `WARNING: COMPAT locale provider will be removed in a future release` | `INFO: Invalid locale provider adapter "COMPAT" ignored.` and `WARNING: COMPAT locale provider has been removed` |
| `-XX:LockingMode=2` | Exit 1: `VM option 'LockingMode' is experimental` | `warning: Option LockingMode was deprecated in version 24.0` |
| `-XX:-UseCompressedClassPointers` | OK | `deprecated in version 25.0`, then `[warning][cds] Unable to use shared archive file.` (CDS turned off) |
| `-XX:PerfDataSamplingInterval=100` | OK | `warning: Ignoring option PerfDataSamplingInterval; support was removed in 25.0` |
| `-Xdebug` | OK | `warning: Option -Xdebug was deprecated in JDK 22` |
| `-Xnoagent` | OK | **Exit 1:** `Unrecognized option: -Xnoagent` |
| `-verbosegc` | OK | `Warning: -verbosegc option is deprecated and may be removed in a future release.` |
| `-XX:+PrintGC`, `-Xverify:none` | Deprecation warnings | The same warnings |
| `-XX:+UseContainerSupport` | Windows: exit 1, `Unrecognized VM option`; Linux: OK | The same |
| `-XX:-UseBiasedLocking`, `-XX:MaxPermSize=256m` | Exit 1, `Unrecognized VM option` | The same |
| `-Djdk.tracePinnedThreads=full`, `--finalization=disabled`, `-XX:+EnableDynamicAgentLoading`, `-XX:+AlwaysActAsServerClassMachine`, `-Xshare:auto` | OK | OK, including `jdk.tracePinnedThreads`, which JDK 25 no longer reads (§5) |

Sources for the 25 column: the Security Manager error text is JEP 486's; ZGC's non-generational mode was removed by JEP 490; compact object headers became a product option, still off by default, in JEP 519 and the `java` manual; the Unsafe and native-access options are JEP 498's and JEP 472's; COMPAT was removed in JDK 23 (JDK-8174269); PerfData sampling was removed in JDK 25 (JDK-8241678); `UseContainerSupport` is marked "Linux only" in the `java` manual. ✅[^jep486][^jep490][^jep519][^javaman25][^jep498][^jep472][^rn23][^rn25]

## 4. Removed or degraded APIs and new warnings

### 4.1 Security Manager (JEP 486, JDK 24)
Without any option, both JDKs ran `AccessController.doPrivileged` and returned `null` from `getSecurityManager()`. `System.setSecurityManager` threw `UnsupportedOperationException` on both, with different messages: `The Security Manager is deprecated and will be removed in a future release` on 21, `Setting a Security Manager is not supported` on 25. On 21, `-Djava.security.manager=allow` still let the program install one (`sm setSecurityManager installed java.lang.SecurityManager`, then `sm reading user.home threw java.security.AccessControlException`). ✅[^win21][^win25] JEP 486 says the `doPrivileged` methods now run the action at once, and the startup error cannot be reduced to a warning. ✅[^jep486] JEP 486 does not replace the sandboxing that a policy file gave: it points to mechanisms outside the JDK, such as containers and operating-system controls. ✅[^jep486] The Migration Guide's JDK 24 page says the API itself will be removed in a future release. ✅[^mig-sig24]

### 4.2 `Subject.getSubject`
`Subject.doAs` + `Subject.getSubject(AccessController.getContext())` returned `[svc-user]` on 21 and threw `java.lang.UnsupportedOperationException: getSubject is not supported` on 25. `Subject.callAs` + `Subject.current()` returned `[svc-user]` on both, so the replacement can ship before the upgrade. ✅[^win21][^win25] JDK 23 made `getSubject` throw unless the Security Manager is allowed (JDK-8296244), and since JDK 24 it can no longer be allowed, so the call always throws. ✅[^rn23][^jep486][^win25]

### 4.3 Removed `Thread` and `ThreadGroup` methods
Calls compiled against 21 behave differently at run time:

```text
JDK 21: removed Thread.suspend() threw java.lang.UnsupportedOperationException: null
JDK 25: removed Thread.suspend() threw java.lang.NoSuchMethodError: 'void java.lang.Thread.suspend()'
JDK 25: removed ThreadGroup.stop() threw java.lang.NoSuchMethodError: 'void java.lang.ThreadGroup.stop()'
both:   removed Thread.stop() threw java.lang.UnsupportedOperationException: null
```

`resume()` and `countStackFrames()` gave `NoSuchMethodError` as well. A `catch (UnsupportedOperationException e)` around such a call no longer catches anything: `NoSuchMethodError` is an `Error`. ✅[^win21][^win25][^xwin] The Migration Guide lists `Thread.countStackFrames` as removed in Java SE 22 and `Thread.resume`, `Thread.suspend`, `ThreadGroup.stop`, `ThreadGroup.resume` and `ThreadGroup.suspend` in Java SE 23. ✅[^mig-removed] Recompiling finds them: `javac --release 25` on `UpgradeLab.java` stopped with `4 errors` (`cannot find symbol`) and 16 warnings such as `[removal] allocateMemory(long) in Unsafe has been deprecated and marked for removal`. ✅[^win25] `jdeprscan --for-removal` from JDK 25 listed `Thread::stop`, the Security Manager API, `Subject::getSubject` and `finalize`, but not the four removed methods; the JDK 21 `jdeprscan` listed all of them. ✅[^win21][^win25]

### 4.4 Finalization
Unchanged: a finalizer ran by default (`finalize finalizer ran=true`) and did not run with `--finalization=disabled` on both JDKs. ✅[^win21][^win25]

### 4.5 New warning: `sun.misc.Unsafe` memory access (JEP 498)
On 25, the first call to `Unsafe.allocateMemory` printed four lines, the program continued, and the same class on 21 printed nothing:

```text
WARNING: A terminally deprecated method in sun.misc.Unsafe has been called
WARNING: sun.misc.Unsafe::allocateMemory has been called by UpgradeLab (file:<work>/classes/)
WARNING: Please consider reporting this to the maintainers of class UpgradeLab
WARNING: sun.misc.Unsafe::allocateMemory will be removed in a future release
```

`--sun-misc-unsafe-memory-access=allow` removed the warning; `=deny` made the call throw `java.lang.UnsupportedOperationException: allocateMemory`. ✅[^win25] The default is `warn`, which issues at most one warning per run. ✅[^javaman25] JEP 498 plans to throw on every such call in JDK 26 or later, and then remove the methods. ✅[^jep498] The second line names the calling class and where it was loaded from, which tells which jar to upgrade or report. ✅[^win25][^xwin]

### 4.6 New warning: JNI library loading (JEP 472)
`System.load` of a JDK native library (`attach.dll` on Windows, `libattach.so` on Linux) printed on 25:

```text
WARNING: A restricted method in java.lang.System has been called
WARNING: java.lang.System::load has been called by UpgradeLab in an unnamed module (file:<work>/classes/)
WARNING: Use --enable-native-access=ALL-UNNAMED to avoid a warning for callers in this module
WARNING: Restricted methods will be blocked in a future release unless native access is enabled
```

`--enable-native-access=ALL-UNNAMED` removed it, and `--illegal-native-access=deny` made the call throw `java.lang.IllegalCallerException: Illegal native access from an unnamed module`. ✅[^win25][^lin25] `--enable-native-access=ALL-UNNAMED` was accepted by JDK 21 too (§3), so it can be added before the upgrade; `--illegal-native-access` cannot. ✅[^win21] The `java` manual describes `warn` as the current default, with at most one warning per module, and says the default will change in a future release. ✅[^javaman25][^jep472]

### 4.7 New warning: three-letter time-zone IDs
JDK 25 printed `WARNING: Use of the three-letter time zone ID "PST" is deprecated and it will be removed in a future release` on standard error for **each** `TimeZone.getTimeZone("PST")` call: two calls gave two warnings. JDK 21 printed none. ✅[^win21][^win25] The JDK 25 source prints the warning inside `getTimeZone` whenever the ID is a key of `ZoneId.SHORT_IDS`, so a service that resolves such an ID per request writes one line per request. ✅[^tz25]

## 5. Silent behaviour changes: same code, different result

| Area | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Source of the change |
|---|---|---|---|
| `CompletableFuture.supplyAsync` without an executor, `-XX:ActiveProcessorCount=1` or `2` (common-pool parallelism 1) | `ran on thread: Thread-0` (a new thread per task) | `ran on thread: ForkJoinPool.commonPool-worker-1` | JDK-8319447 (25) ✅[^rn25] |
| `ForkJoinPool instanceof ScheduledExecutorService` | `false` | `true` | JDK-8319447 ✅[^rn25] |
| `Socket.connect` to a closed port, then `isClosed()` | `false`; a 2nd `connect` threw `SocketException: Socket closed` | `true`; a 2nd `connect` threw `SocketException: Socket is closed` | JDK-8343791 (24) ✅[^rn24] |
| `Socket.connect` to an unresolved address, then `isClosed()` | `UnknownHostException`, `false` | `UnknownHostException`, `true` | JDK-8343791 ✅[^rn24] |
| `new File("")`: `exists`, `isDirectory`, `canRead`, `lastModified() > 0` | all `false` | all `true` (treated as the current directory) | JDK-8024695 (25) ✅[^rn25] |
| Windows: `File.delete()` on a read-only file | `true`, file gone | `false`, file still there; `true` again with `-Djdk.io.File.allowDeleteReadOnlyFiles=true` | JDK-8355954 (25) ✅[^rn25] |
| Windows: `createNewFile("trailing ")`, `mkdir("trailingdir ")` | `true`, and the names on disk lose the space (`[trailing]`, `[trailingdir]`) | `java.io.IOException: Invalid file path`, `mkdir` returns `false` | JDK-8354450 (25) ✅[^rn25] |
| `TimeZone.getTimeZone("EST").toZoneId()` (also `MST`, `HST`) | `-05:00` (`-07:00`, `-10:00`) | `America/Panama` (`America/Phoenix`, `Pacific/Honolulu`) | JDK-8340477 (24) ✅[^rn24] |
| The same with `-Dsun.timezone.ids.oldmapping=true` | `EST` → `America/New_York` with `useDaylightTime=true`, `MST` → `America/Denver`, `HST` → exit 1 (§6) | Property ignored: the same as without it | JDK-8340477 ✅[^rn24][^tz21] |
| `DateTimeFormatter.ofLocalizedDateTime(MEDIUM)`, `en-IN` | `03-Dec-2026, 2:05:00\u202fpm` | `3 Dec 2026, 2:05:00\u202fpm` | CLDR (Unicode Common Locale Data Repository) 44 to 47 in JDK 22 to 25 ✅[^rn22][^rn23][^rn24][^rn25] |
| The same, `vi-VN`; `en-IN` `FULL` date | `14:05:00, 3 thg 12, 2026`; `Thursday, 3 December, 2026` | `14:05:00 3 thg 12, 2026`; `Thursday, 3 December 2026` | As above |
| `new DecimalFormat("").getMaximumFractionDigits()` | `2147483647` | `340` | JDK-8326908 (23) ✅[^rn23] |
| `jstat -gc` on a Serial or Parallel collector: Eden used (`EU`), read from PerfData, the JVM's shared-memory counters | Non-zero (4858.3, 5536.0, 5875.0 on Windows) | `0.0` in every sample; G1 values still non-zero | JDK-8241678 (25): Serial and Parallel heap counters now update only after a collection ✅[^rn25] |
| Virtual thread blocked inside `synchronized`, one carrier thread | Carrier pinned: `timed out after 3 s, vt-B never ran`; one `jdk.VirtualThreadPinned` JFR event; `-Djdk.tracePinnedThreads=short` printed `reason:MONITOR` | `released by vt-B`, zero pinned events; `jdk.tracePinnedThreads` prints nothing | JEP 491 (24) ✅[^jep491] |
| The same with a `ReentrantLock` | `released by vt-B` | `released by vt-B` | — |
| JFR recording with `default.jfc`: a program that throws 20 exceptions | `jdk.JavaExceptionThrow` 0 events | 20 events | JDK-8351594 (25): enabled, 100 per second; `FileRead`, `FileWrite`, `SocketRead`, `SocketWrite` threshold 20 ms → 1 ms with the same throttle ✅[^rn25] |
| `Security.getProperty("jdk.includeInExceptions")` | `null` | `hostInfoExclSocket` | JDK-8348986 (25) ✅[^rn25] |
| `System.getProperty("stdin.encoding")` | `null` | `cp437` on Windows, `UTF-8` in the containers | observed only |

Every row's 21 and 25 values come from the lab outputs; the Windows rows were checked natively and the others on both platforms. ✅[^win21][^win25][^lin21][^lin25] In containers the `CompletableFuture` row also held with `--cpus=1` and `--cpus=2` instead of `ActiveProcessorCount`, and at `--cpus=4` both JDKs used the common pool. ✅[^lin21][^lin25] The Migration Guide warns that dates and currencies may format differently after an upgrade. ✅[^mig-prep]

What the rows mean for a service:
- **Executors:** on a container with one or two CPUs, async stages without an executor now share the common pool instead of getting a fresh thread each, so blocking calls inside `supplyAsync` can starve each other. Pass an explicit executor for blocking work. ✅[^rn25][^win25][^lin25]
- **Reconnect loops:** code that called `connect` again on the same `Socket` after a failure already failed on 21; on 25 `isClosed()` says so. Create a new `Socket` per attempt. ✅[^win21][^win25][^rn24]
- **Pinning:** JEP 491 removes pinning for `synchronized`, but JEP 491 names cases that still pin: blocking while a class is loaded or initialized, and native frames on the stack. ✅[^jep491] To find them on 25, use the JFR event `jdk.VirtualThreadPinned`, not `-Djdk.tracePinnedThreads`: in a 2026-12-04 run on 25 the property printed nothing, while the event was recorded for blocking inside a class initializer and inside an upcall from C through the FFM (Foreign Function & Memory) API, with a `pinnedReason` field that names the cause (details in [synchronization and virtual threads](synchronization-and-virtual-threads.md) §4.1). ✅[^jep491][^pinlab]
- **Metrics:** dashboards that read Eden usage from PerfData (`jstat`, some agents) show 0 on Serial and Parallel; the release note points to JFR and JMX (Java Management Extensions) for accurate values. ✅[^rn25]

## 6. Trade-offs, pitfalls & misconceptions

- **Conflict: are module import declarations final in 25?** The Migration Guide's "Significant Changes in JDK 25" page says the feature "is re-previewed for this release". JEP 511 has status Closed / Delivered in release 25 and is not marked preview, and `javac` 25 compiled `import module java.base;` with no `--enable-preview` and no note. The JEP and the run govern. The guide's JDK 24 page has the same sentence, which was true for JDK 24, so the JDK 25 page most likely repeats it by mistake. ✅[^mig-sig25][^mig-sig24][^jep511][^win25]
- **`-Dsun.timezone.ids.oldmapping=true` crashes on 21.0.13.1.** It mapped `HST` to `America/Honolulu`, and `toZoneId()` then threw `java.time.zone.ZoneRulesException: Unknown time-zone ID: America/Honolulu` (exit 1) on Windows and in the container. The JDK 21 source hard-codes that mapping. Removing the property is safe on both JDKs: 25 ignores it. ✅[^win21][^lin21][^tz21][^rn24]
- **Options that cannot be added ahead of time.** `--sun-misc-unsafe-memory-access` and `--illegal-native-access` make JDK 21 exit with `Unrecognized option`, so a launch script shared by both JDKs cannot carry them; `--enable-native-access=ALL-UNNAMED` works on both. ✅[^win21][^win25]
- **Silent no-ops.** `-Djdk.tracePinnedThreads` is accepted and ignored on 25 (JEP 491 removed the property); `-XX:AOTCache` with a missing or mismatched cache logs `[error][aot]` lines and starts anyway, unless `-XX:AOTMode=on` is set. ✅[^win25][^jep491]
- **`-XX:AOTMode=on` is renamed `-XX:AOTMode=required` in JDK 27**, per a note in JEP 483. ✅[^jep483] The JDK 27 `java` manual keeps `on` as an alias for `required`: its use is discouraged and its support "may be deprecated and removed in future releases". ✅[^javaman27] So a JDK 25 launch script that uses `on` still works on JDK 27 but should move to `required` there (corrected on 2026-12-04: this said the script "must change again later"; not run on JDK 27).
- **`jdeprscan` from the new JDK misses what is already gone** (§4.3): run it from the old JDK, or compile with `--release 25`. ✅[^win21][^win25]
- **`javac -nowarn` does not hide the proprietary-API warnings:** `javac` 21 with `-nowarn` still printed `warning: Unsafe is internal proprietary API and may be removed in a future release` three times. ✅[^xwin]
- **The G1-everywhere default is not in 25.** JEP 523, which makes G1 the default also where the JVM picks Serial today, is in release 27; in this lab both JDKs chose Serial with `--cpus=1 --memory=1g` and `--cpus=2 --memory=1g` (§8). ✅[^jep523][^lin21][^lin25]
- **The JDK 24 `OperatingSystemMXBean` CPU-load bug on Windows** (methods returning -1, JDK-8350820) did not show on 25.0.5.1: `getCpuLoad()` returned a value ≥ 0 natively on Windows. ✅[^rn24][^win25]

## 7. Build-time changes

**Annotation processors found on the class path stop running (JDK 23).** With `LabProcessor` registered in a jar on the class path and no processor option, `javac` 21 ran it after a long note (`Note: Annotation processing is enabled because one or more processors were found on the class path…`) and printed `Note: LabProcessor ran`; `javac` 25 printed nothing and did not run it, with exit 0. `-proc:full` ran it on both. A build that relies on a processor found this way skips it without an error, so any code the processor generates is missing. ✅[^win21][^win25][^rn23] Maven users set the processor path or `-proc:full`; the JDK 23 release note names the Maven Compiler plugin property for it. ✅[^rn23]

**Preview code from 21 must be rewritten, not recompiled.**
- `javac` 25 refused `--release 21 --enable-preview`: `error: invalid source release 21 with --enable-preview (preview language features are only supported for release 25)`. ✅[^win25]
- JDK 21 preview class files (version `65.65535`) failed on 25 with or without `--enable-preview`: `UnsupportedClassVersionError: StringTemplate21 (class file version 65.65535) was compiled with preview features that are unsupported. This version of the Java Runtime only recognizes preview features for class file version 69.65535`. ✅[^xwin][^xlin] JEP 12 requires this: a JVM for one Java SE release must not define a class file that depends on the preview features of another release. ✅[^jep12]
- String templates (`STR."…\{x}"`) no longer compile (`error: illegal escape character`): they were withdrawn from JDK 23. ✅[^win25][^jep465]
- `ScopedValue.runWhere` no longer exists (`error: cannot find symbol`): JEP 487 removed `callWhere` and `runWhere`; use `ScopedValue.where(KEY, value).run(…)`. ✅[^win25][^jep487]

## 8. Runtime platform: collectors, CDS and AOT cache, `jlink`, JFR

**Collector and heap chosen in a container.** `java -XX:+PrintFlagsFinal` gave the same choices on both images: Serial with a 268,435,456-byte maximum heap under `--cpus=1 --memory=1g` and `--cpus=2 --memory=1g`, G1 with 536,870,912 bytes under `--cpus=2 --memory=2g`, and G1 with 1,073,741,824 bytes under `--cpus=4 --memory=4g`. `-XshowSettings:system` printed `Provider: cgroupv2`, `Effective CPU Count: 2` and `Memory Limit: 1.00G` on both. ✅[^lin21][^lin25] For these four limit settings the upgrade did not change the collector or the heap size; JEP 523 changes the collector choice in JDK 27. ✅[^lin21][^lin25][^jep523]

**Compact object headers** (JEP 519) are accepted on 25 without an unlock option, and the `java` manual says they reduce heap use by 4 bytes per object on average and stay off by default. ✅[^win25][^jep519][^javaman25] For a record with two `int` fields the lab measured 8 bytes per object (§13).

**CDS archives from 21 are rejected.** A dynamic archive written by JDK 21 (`-XX:ArchiveClassesAtExit`) and given to JDK 25 printed `[warning][cds] The shared archive file version 0x12 does not match the required version 0x13.` and `Loading dynamic archive failed.`, then ran without it; with `-Xshare:on` the JVM stopped: `Unable to use shared archive. Unrecoverable archive loading error … Failed to initialize dynamic archive` (exit 1). Recreate archives in the image build. ✅[^xwin][^xlin]

**AOT cache (JEP 483, 514, 515).** On 25, `java -XX:AOTCacheOutput=app.aot -cp app.jar UpgradeLab work` ran the program, then a child JVM (`Launching child process … to assemble AOT cache app.aot`) and printed `AOTCache creation is complete: app.aot 10420224 bytes` (9,998,336 bytes in the container). With `-XX:AOTCache=app.aot -XX:AOTMode=on`, the class-load log showed `UpgradeLab source: shared objects file`. Starting from a directory instead of the training jar failed with `shared class paths mismatch` and `Unable to use AOT cache.` (exit 1) under `AOTMode=on`, and ran without the cache otherwise. ✅[^win25][^lin25] JEP 483 requires class paths of jar files only, identical to training or extended at the end, and does not support ZGC yet; JEP 514 says the one-step form needs about twice the training heap, because the child JVM gets a heap of the same size. ✅[^jep483][^jep514]

**`jlink` in Temurin 25 has no `jmods`.** The Windows zip and the image have no `jmods` folder, and `jlink --help` ends with `Capabilities:` / `Linking from run-time image enabled`. A `java.base`-only image built fine on both JDKs. Two things that worked on 21 fail on 25: an image that contains `jdk.jlink` (`Error: This JDK does not contain packaged modules and cannot be used to create another image with the jdk.jlink module`), and any `jlink` run after `conf/security/java.security` was edited (`Error: /opt/java/openjdk/conf/security/java.security has been modified`, exit 1). ✅[^win21][^win25][^lin21][^lin25] The `java.security` case ran only in the Linux containers (`c05-jlink.txt`: exit 0 on 21, the error on 25), not on Windows. ✅[^lin21][^lin25] JEP 493 describes both limits and leaves the feature to each vendor's build. ✅[^jep493] A Dockerfile that edits `java.security` before running `jlink` must swap the two steps, or pass the setting at run time.

**JFR.**
- Method timing (JEP 520) is new: `-XX:StartFlightRecording:method-timing=UpgradeLab::work` recorded `method = UpgradeLab.work(int)` with `invocations = 1000`; JDK 21 printed `The .jfc option/setting 'method-timing' doesn't exist.` ✅[^win21][^win25][^jep520]
- CPU-time sampling (JEP 509) is Linux only: `jdk.CPUTimeSample#enabled=true` recorded 61 events in the 25 container, and printed `CPU time method sampling not supported in JFR on your platform` (0 events) natively on Windows. ✅[^lin25][^win25][^jep509]

## 9. Features that are final in 25 and ran without flags

`Features25.java` compiled and ran on 25 with no options; on 21 it failed to compile (`error: '.' expected` at `import module`, and `unnamed variables are a preview feature`). ✅[^win21][^win25]

| Feature | What the run printed on 25 | JEP |
|---|---|---|
| Scoped values | `scoped value inside run(): req-42`; `bound after run() returned: false`; `ScopedValue.orElse(null) threw NullPointerException`; a thread from `Thread.ofVirtual()` started inside `run()` `sees the value bound: false` | 506 ✅[^jep506] |
| Flexible constructor bodies | `Base() called describe(), which saw name=orders`: the subclass validated and assigned its field before `super()` | 513 ✅[^jep513] |
| Module import declarations | `import module java.base;` resolved `List` and `Gatherers`: `[[1, 2], [3, 4], [5]]` | 511 ✅[^jep511] |
| Compact source files and instance main methods | `java Compact.java` with `void main()` printed `IO is java.lang.IO` | 512 ✅[^jep512][^mig-sig25] |
| Unnamed variables (final since 22) | `unnamed variable loop counted 5` | 456 ✅[^jep456] |

JEP 506 describes scoped values being inherited by child threads that `StructuredTaskScope` creates, and that API is still in preview in 25 (JEP 505, fifth preview). A thread started with `Thread.ofVirtual()` inside `run()` did not see the binding in the run. ✅[^jep506][^jep505][^win25] `ScopedValue` was a preview API on 21: compiling `ScopedValue21.java` there without `--enable-preview` gave `ScopedValue is a preview API and is disabled by default.` ✅[^win21]

## 10. What did not change

- The `service-practices` fixtures compiled with `--release 21`: **36** `PASS`, 2 `OBSERVED` and one `lab.LookupWork` JFR event on Windows 21, Windows 25, Linux 21 and Linux 25; the four line sets are byte-for-byte identical. The classes compiled by `javac` 21 and run on 25 printed the same lines on both platforms. ✅[^win21][^win25][^lin21][^lin25][^xwin][^xlin]
- `JdbcBoundaryLab` against PostgreSQL 18.7 with pgJDBC 42.7.8: **9** `PASS` on 21 and 9 on 25, natively and in containers. ✅[^jdbc]
- TLS (Transport Layer Security) defaults on 21.0.13.1 and 25.0.5.1: `TLS_RSA_*` and `rsa_pkcs1_sha1 usage HandshakeSignature` both in `jdk.tls.disabledAlgorithms`, 31 default client cipher suites with no `TLS_RSA_*`, protocols `[TLSv1.3, TLSv1.2]`. ✅[^win21][^win25]
- `jdeps --jdk-internals app.jar`: the same single `sun.misc.Unsafe` line. Finalization, `Thread.stop`, `doPrivileged` and `ReentrantLock` hand-off behaved the same. ✅[^win21][^win25]
- The default time zone in a container: both JDKs took `/etc/localtime` when it disagreed with `/etc/timezone` (`tz default=Asia/Tokyo`), `TZ` overrode both, and the image as built gave `Etc/UTC`. ✅[^lin21][^lin25]

## 11. Windows vs Linux

| Check | Windows 11 x64 native | Linux container | Same JDK difference on both? |
|---|---|---|---|
| `File.delete` on a read-only file | 21 `true`, 25 `false` | `true` on both | No: Windows only ✅[^win21][^win25][^lin21][^lin25] |
| Names ending in a space | 21 strips the space, 25 `Invalid file path` | Kept with the space on both: `[[trailing ], [trailingdir ]]` | No: Windows only ✅[^win21][^win25][^lin21][^lin25] |
| `-XX:+UseContainerSupport` | `Unrecognized VM option` on both | Accepted on both | — ✅[^win21][^win25][^lin21][^lin25] |
| JFR CPU-time sampling (25) | Not supported, 0 events | 61 events | — ✅[^win25][^lin25] |
| `UnknownHostException` message for `no-such-host.invalid` | `No such host is known (no-such-host.invalid)` | `no-such-host.invalid: Temporary failure in name resolution` | Same on 21 and 25 ✅[^win21][^win25][^lin21][^lin25] |
| `stdin.encoding` (25) | `cp437` | `UTF-8` | `null` on 21 ✅[^win21][^win25][^lin25] |
| `jmods` folder | 21 has it, 25 does not | 21 has it, 25 does not | Yes ✅[^win21][^win25][^lin21][^lin25] |
| Every other check in §3 to §10 that ran on both | The same 21-vs-25 difference | The same 21-vs-25 difference | Yes ✅[^win21][^win25][^lin21][^lin25] (the container-only checks, `c00` to `c05`: image, ergonomics, `--cpus`, time zone, `jlink` after editing `java.security`, ran only on Linux) |

## 12. Already changed inside JDK 21 update releases

A JDK 21 that is kept up to date already has some of the 24 and 25 changes, so moving from an old 21 build shows more differences than this lab:
- `jdk.tls.disabledAlgorithms` in the JDK 21 GA (general availability) source has no `TLS_RSA_*`; the 21.0.13.1+2 source adds `TLS_RSA_*` and the three `… usage HandshakeSignature` SHA-1 entries, which JDK 24 (JDK-8245545) and 25 (JDK-8340321) introduced. The Migration Guide lists the two mechanisms behind these entries under JDK 24 and JDK 25. ✅[^sec21][^sec21u][^rn24][^rn25][^mig-sec]
- The JDK 21 GA time-zone code reads `/etc/timezone` first on Debian-style systems; the 21.0.13.1+2 code no longer reads `/etc/timezone` and starts from `/etc/localtime`, the JDK 25 change (JDK-8345213). The container run confirms it: 21.0.13.1 chose `Asia/Tokyo` over `Europe/Paris`. ✅[^tzmd21][^tzmd21u][^rn25][^lin21]
- `javac -proc:full` exists in 21.0.13.1 (it ran there); the JDK 23 release note says the option was backported to update trains. ✅[^win21][^rn23]

## 13. Speed and memory: start-up time and heap footprint

Other jobs shared the machine during the runs of §1 to §12, so no timing or memory figure from them is evidence. `research/java/upgrade-21-to-25/timing/timing.sh <jdk21-bin> <jdk25-bin> <new-dir> [runs]` measures, on a quiet machine: start-up time of one jar on 21, on 25, and on 25 with an AOT cache trained on the same command; and the heap taken by 2,000,000 small records (`timing/Footprint.java`) on 21, on 25, and on 25 with `-XX:+UseCompactObjectHeaders`. It ran once on 2026-12-03 at 03:21 UTC to check that it works (exit 0, every configuration printed); those numbers were not kept. ✅[^lab] It ran again at 06:38 UTC, alone on the machine, with 21 start-up runs per configuration; every number below comes from that run. ✅[^timing]

**Conditions.** One laptop and one session: Windows 11 x64 native (Smart App Control off), Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, AC power, Git Bash from Git for Windows 2.56.0, the Temurin 21.0.13.1+2 and 25.0.5.1+2 Windows x64 zips of §1. The script compiles `UpgradeLab.java` and `Footprint.java` with `javac` 21 and `--release 21` into one `app.jar`, so both JDKs run the same class files. ✅[^lab][^timing] Other machines, containers, collectors and heap sizes were not measured.

### 13.1 Start-up time

Each run starts a new JVM with `java -cp app.jar UpgradeLab noop`, which prints the date and the collector names (§3), and takes Git Bash's `date +%s%N` before and after it. The time therefore includes starting the process from Git Bash, a fixed part that is the same for every configuration and that no JVM option can shorten. ✅[^lab] The AOT cache was made in one step (JEP 514) by `java -XX:AOTCacheOutput=app.aot -cp app.jar UpgradeLab noop`, which printed `AOTCache creation is complete: app.aot 13893632 bytes`, and used with `-XX:AOTCache=app.aot -XX:AOTMode=on`. ✅[^timing][^jep514]

| Configuration | Median of 21 runs | Range of the 21 runs | Difference |
|---|---|---|---|
| JDK 21 | 236 ms | 221–391 ms; the first run took 391 ms, the other 20 at most 274 ms | — |
| JDK 25 | 201 ms | 190–234 ms | 35 ms less than JDK 21: (236 − 201) ÷ 236 = 14.8% |
| JDK 25 with the AOT cache | 161 ms | 154–182 ms | 40 ms less than JDK 25 without it: (201 − 161) ÷ 201 = 19.9%; 75 ms less than JDK 21: (236 − 161) ÷ 236 = 31.8% |

✅[^timing] The median ignores the slow first JDK 21 run; the lab does not show why that run was slow, nor which change between JDK 21 and 25 saves the 35 ms.

**Against JEP 483.** JEP 483 gives two examples, JDK 23 without a cache against JDK 24 with one: a small `HelloStream` program went from 0.031 s to 0.018 s and Spring PetClinic 3.2.0 from 4.486 s to 2.604 s, 42% less for both, with caches of 11.4 and 130 megabytes. ✅[^jep483] The lab's 19.9% is not the same measurement: it compares JDK 25 with and without a cache, and its times include the fixed process start from Git Bash, which makes any percentage smaller than the share of the JVM's own start-up that the cache removed. The difference of the two medians, 40 ms, does not contain that fixed part.

### 13.2 Heap taken by small objects (compact object headers)

`Footprint 2000000` keeps 2,000,000 `record Point(int x, int y)` objects alive in an `Object[]` and prints how much the heap's used bytes, read from the `MemoryMXBean`, grew between a `System.gc()` before and one after; the script runs it with `-Xms512m -Xmx512m -XX:+UseSerialGC`, three times per configuration. All three runs printed the same number in each configuration. ✅[^lab][^timing]

| Configuration | Heap growth for 2,000,000 records | Per record, array slot included |
|---|---|---|
| JDK 21 | 53,138,560 bytes | 26.6 bytes |
| JDK 25 | 53,138,600 bytes | 26.6 bytes |
| JDK 25 with `-XX:+UseCompactObjectHeaders` | 37,138,472 bytes | 18.6 bytes |

✅[^timing]

- **The upgrade alone changes nothing here:** JDK 21 and 25 differ by 40 bytes for 2,000,000 objects, because compact headers are off by default in 25. ✅[^timing][^javaman25]
- **Compact headers save 8 bytes per record:** 53,138,600 − 37,138,472 = 16,000,128 bytes, and 16,000,128 ÷ 2,000,000 = 8.0 bytes, 30.1% of the heap growth. ✅[^timing]
- **Why 8 and not the manual's 4.** JEP 450, which introduced the feature, shrinks the header from 96 to 128 bits (12 to 16 bytes) to 64 bits (8 bytes) on 64-bit platforms; the usual header is a 64-bit mark word (identity hash code, garbage-collection age and lock bits) plus a 32-bit compressed class pointer, which is on by default. ✅[^jep450] Objects are aligned to 8 bytes by default. ✅[^javaman25] From these, a `Point` takes 12 + 8 = 20 bytes, rounded up to 24, with the old header, and 8 + 8 = 16 bytes with the compact one. An object whose size rounds the other way saves nothing, for example one `int` field: 12 + 4 = 16 against 8 + 4 = 12, rounded up to 16. That is how an average of 4 bytes per object, the `java` manual's figure ✅[^javaman25], fits with 8 bytes for this record; the lab measured only `Point`.
- **Use the difference, not the per-record figure.** With compressed references, 4 bytes each by default for heaps under 32 GB ✅[^javaman25], the layout above predicts about 2,000,000 × (24 + 4) = 56,000,000 bytes for JDK 25 and 2,000,000 × (16 + 4) = 40,000,000 bytes with compact headers. The measured growth is about 2.86 MB lower in both (2,861,400 and 2,861,528 bytes; corrected on 2026-12-04: the first figure read 2,861,440, which is the JDK 21 gap, 56,000,000 − 53,138,560; for JDK 25 it is 56,000,000 − 53,138,600 = 2,861,400), and the lab does not explain that gap; it cancels in the difference between configurations.
- **Against JEPs 519 and 450.** JEP 519 reports, in one setting, SPECjbb2015 using 22% less heap space and 8% less CPU time, 15% fewer collections in another, and a highly parallel JSON parser benchmark running in 10% less time; JEP 450 reports that early adopters of Project Lilliput typically saw live data shrink by 10%–20% in real applications, and puts the average object size of many workloads at 32 to 64 bytes. ✅[^jep519][^jep450] The lab's 30.1% comes from a heap that holds almost nothing but 2,000,000 records of 24 bytes and their array, so headers are a larger share of it than in those workloads; it measured no CPU time and no collections.

## References

**Specifications, guides and release notes**
- [Significant Changes in JDK 25 Release](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-25.html) — Oracle, JDK 25 Migration Guide. Backs: module imports described as re-previewed (§6 conflict), compact source files final and `IO` in `java.lang`. [^mig-sig25]
- [Significant Changes in JDK 24 Release](https://docs.oracle.com/en/java/javase/25/migrate/significant-changes-jdk-24.html) — Oracle, JDK 25 Migration Guide. Backs: the Security Manager is permanently disabled and its API will be removed; module import declarations re-previewed in JDK 24 (§6). [^mig-sig24]
- [Removed APIs](https://docs.oracle.com/en/java/javase/25/migrate/removed-apis.html) — Oracle, JDK 25 Migration Guide. Backs: `Thread.countStackFrames` removed in 22; `Thread.suspend`/`resume` and `ThreadGroup.stop`/`resume`/`suspend` removed in 23. [^mig-removed]
- [Preparing for Migration](https://docs.oracle.com/en/java/javase/25/migrate/preparing-migration.html) — Oracle, JDK 25 Migration Guide. Backs: the order of migration tasks, `jdeps`, the warning about changed date and currency formats. [^mig-prep]
- [Security Updates](https://docs.oracle.com/en/java/javase/25/migrate/security-updates.html) — Oracle, JDK 25 Migration Guide. Read for this doc: JDK 24 adds disabling TLS cipher suites by pattern and JDK 25 disabling signature schemes by TLS scope, the mechanisms behind the `TLS_RSA_*` and `HandshakeSignature` entries in §10 and §12. [^mig-sec]
- [JDK 22 Release Notes](https://www.oracle.com/java/technologies/javase/22-relnote-issues.html) — Oracle, 2024. Backs: CLDR 44. [^rn22]
- [JDK 23 Release Notes](https://www.oracle.com/java/technologies/javase/23-relnote-issues.html) — Oracle, 2024. Backs: JDK-8321314 annotation processing off by default and `-proc:full`; JDK-8174269 COMPAT locale data removed; JDK-8296244 `Subject.getSubject`; JDK-8326908 `DecimalFormat("")`; CLDR 45. [^rn23]
- [JDK 24 Release Notes](https://www.oracle.com/java/technologies/javase/24-relnote-issues.html) — Oracle, 2025. Backs: JDK-8340477 EST/MST/HST and `sun.timezone.ids.oldmapping`; JDK-8343791 `Socket.connect` closes the socket; JDK-8245545 `TLS_RSA_*`; JDK-8350820 CPU load -1 on Windows; CLDR 46. [^rn24]
- [JDK 25 Release Notes](https://www.oracle.com/java/technologies/javase/25-relnote-issues.html) — Oracle, 2025. Backs: JDK-8319447 `ForkJoinPool` and `CompletableFuture`; JDK-8024695, JDK-8355954, JDK-8354450 `java.io.File`; JDK-8351594 JFR defaults; JDK-8340321 SHA-1 handshake signatures; JDK-8348986 `jdk.includeInExceptions`; JDK-8345213 `/etc/localtime`; JDK-8241678 PerfData sampling; CLDR 47. [^rn25]
- [The java Command, JDK 27](https://docs.oracle.com/en/java/javase/27/docs/specs/man/java.html) — Oracle, retrieved 2026-12-04. Backs: §6 `AOTMode=on` is a discouraged alias for `required` in JDK 27. [^javaman27]
- [The java Command, JDK 25](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle. Backs: `--sun-misc-unsafe-memory-access` values and default `warn`; `--enable-native-access`; `--illegal-native-access` default `warn`; `-XX:+UseCompactObjectHeaders` off by default, 4 bytes per object; `-XX:-UseContainerSupport` Linux only; `-XX:ObjectAlignmentInBytes` 8 by default; compressed oops on by default, references as 32-bit offsets, for heaps up to 32 GB (§13). [^javaman25]
- [JEP 12: Preview Features](https://openjdk.org/jeps/12) — OpenJDK. Backs: a preview class file has minor version 65535 and belongs to one release. [^jep12]
- [JEP 465: String Templates](https://openjdk.org/jeps/465) — OpenJDK. Backs: withdrawn and removed from JDK 23. [^jep465]
- [JEP 456: Unnamed Variables & Patterns](https://openjdk.org/jeps/456) — OpenJDK, JDK 22. Backs: unnamed variables final since 22. [^jep456]
- [JEP 472: Prepare to Restrict the Use of JNI](https://openjdk.org/jeps/472) — OpenJDK, JDK 24. Backs: `--illegal-native-access` modes, one warning per module. [^jep472]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24. Backs: jar-only, consistent class paths; ZGC not supported; `AOTMode=on` renamed `required` in JDK 27 (the JEP's note); the `HelloStream` (0.031 s → 0.018 s) and Spring PetClinic 3.2.0 (4.486 s → 2.604 s) start-up figures, JDK 23 against JDK 24 with a cache (§13). [^jep483]
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486) — OpenJDK, JDK 24. Backs: the startup error, `doPrivileged` runs the action at once. [^jep486]
- [JEP 487: Scoped Values (Fourth Preview)](https://openjdk.org/jeps/487) — OpenJDK, JDK 24. Backs: `callWhere` and `runWhere` removed. [^jep487]
- [JEP 490: ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490) — OpenJDK, JDK 24. Backs: `ZGenerational` obsolete. [^jep490]
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491) — OpenJDK, JDK 24. Backs: `synchronized` no longer pins; `jdk.tracePinnedThreads` removed; remaining pinning cases. [^jep491]
- [JEP 493: Linking Run-Time Images without JMODs](https://openjdk.org/jeps/493) — OpenJDK, JDK 24. Backs: the capability line, no image with `jdk.jlink`, failure after editing configuration files, vendor choice. [^jep493]
- [JEP 498: Warn upon Use of Memory-Access Methods in sun.misc.Unsafe](https://openjdk.org/jeps/498) — OpenJDK, JDK 24. Backs: phases warn (24), throw (26 or later), remove. [^jep498]
- [JEP 505: Structured Concurrency (Fifth Preview)](https://openjdk.org/jeps/505) — OpenJDK, JDK 25. Backs: `StructuredTaskScope` is still a preview API in 25. [^jep505]
- [JEP 506: Scoped Values](https://openjdk.org/jeps/506) — OpenJDK, JDK 25. Backs: final API, `orElse` rejects `null`, inheritance through `StructuredTaskScope`. [^jep506]
- [JEP 509: JFR CPU-Time Profiling (Experimental)](https://openjdk.org/jeps/509) — OpenJDK, JDK 25. Backs: Linux only. [^jep509]
- [JEP 511: Module Import Declarations](https://openjdk.org/jeps/511) — OpenJDK, JDK 25. Backs: Closed / Delivered in 25. [^jep511]
- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512) — OpenJDK, JDK 25. Backs: final in 25. [^jep512]
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513) — OpenJDK, JDK 25. Backs: statements, including field assignments, before `super(…)`. [^jep513]
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514) — OpenJDK, JDK 25. Backs: one-step `-XX:AOTCacheOutput`, the child JVM's heap. [^jep514]
- [JEP 450: Compact Object Headers (Experimental)](https://openjdk.org/jeps/450) — OpenJDK, JDK 24. Backs: headers from 96–128 bits to 64 bits on 64-bit platforms, the mark word and the 32-bit compressed class pointer on by default, live data 10%–20% smaller for early adopters, average object sizes of 32 to 64 bytes (§13). [^jep450]
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519) — OpenJDK, JDK 25. Backs: product feature, no longer experimental; SPECjbb2015 22% less heap and 8% less CPU time, 15% fewer collections, a JSON parser benchmark 10% faster (§13). [^jep519]
- [JEP 520: JFR Method Timing & Tracing](https://openjdk.org/jeps/520) — OpenJDK, JDK 25. Backs: `method-timing` option and `jdk.MethodTiming`. [^jep520]
- [JEP 523: Make G1 the Default Garbage Collector in All Environments](https://openjdk.org/jeps/523) — OpenJDK, release 27. Backs: not in 25. [^jep523]

**JDK source files**
- [TimeZone.java at jdk-25+36](https://raw.githubusercontent.com/openjdk/jdk/jdk-25%2B36/src/java.base/share/classes/java/util/TimeZone.java) — OpenJDK, JDK 25 GA source. Backs: `getTimeZone` prints the three-letter warning on every call with a `SHORT_IDS` key. [^tz25]
- [TimeZone.java at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/share/classes/java/util/TimeZone.java) — OpenJDK, JDK 21 GA source. Backs: the old mapping `EST` → `America/New_York`, `MST` → `America/Denver`, `HST` → `America/Honolulu`. [^tz21]
- [TimeZone_md.c at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/unix/native/libjava/TimeZone_md.c) — OpenJDK, JDK 21 GA source. Backs: `/etc/timezone` read first. [^tzmd21]
- [TimeZone_md.c at jdk21u jdk-21.0.13.1+2](https://raw.githubusercontent.com/openjdk/jdk21u/jdk-21.0.13.1%2B2/src/java.base/unix/native/libjava/TimeZone_md.c) — OpenJDK, JDK 21 update source. Backs: no `/etc/timezone` any more. [^tzmd21u]
- [java.security at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/share/conf/security/java.security) — OpenJDK, JDK 21 GA source. Backs: no `TLS_RSA_*` in `jdk.tls.disabledAlgorithms`; `jdk.includeInExceptions` commented out. [^sec21]
- [java.security at jdk21u jdk-21.0.13.1+2](https://raw.githubusercontent.com/openjdk/jdk21u/jdk-21.0.13.1%2B2/src/java.base/share/conf/security/java.security) — OpenJDK, JDK 21 update source. Backs: `TLS_RSA_*` and the `HandshakeSignature` entries. [^sec21u]

**Lab runs and programs (2026-12-03)**
- [UpgradeLab.java](../../research/java/upgrade-21-to-25/UpgradeLab.java), [run.sh](../../research/java/upgrade-21-to-25/run.sh), [container.sh](../../research/java/upgrade-21-to-25/container.sh), [cross.sh](../../research/java/upgrade-21-to-25/cross.sh), [container-cross.sh](../../research/java/upgrade-21-to-25/container-cross.sh), [fixtures-jdbc.sh](../../research/java/upgrade-21-to-25/fixtures-jdbc.sh), [fixtures-jdbc-native.ps1](../../research/java/upgrade-21-to-25/fixtures-jdbc-native.ps1), [timing/timing.sh](../../research/java/upgrade-21-to-25/timing/timing.sh), [timing/Footprint.java](../../research/java/upgrade-21-to-25/timing/Footprint.java) — the programs and runners; `features/`, `preview21/` and `processor/` hold the language, preview and annotation-processor checks. The timing script ran once natively at 03:21 UTC for correctness only, and again at 06:38 UTC for §13 (next entry). [^lab]
- [out/timing-win/timing.console.txt](../../research/java/upgrade-21-to-25/out/timing-win/timing.console.txt) — `bash research/java/upgrade-21-to-25/timing/timing.sh <temurin-21.0.13.1+2>/bin <temurin-25.0.5.1+2>/bin <new-dir> 21` under Git Bash (Git for Windows 2.56.0), Windows 11 x64 native (Smart App Control off), Intel Core i7-10750H, 31.8 GB, AC power, alone on the machine, 2026-12-03 06:38 UTC; the same folder holds each run's number (`startup-*.txt`, `footprint-*.txt`) and the cache creation log (`aot-create.txt`, JDK folder replaced by `<jdk>`). [^timing]
- [out/win-21/](../../research/java/upgrade-21-to-25/out/win-21/00-env.txt) — Windows 11 x64 native (Smart App Control off), Temurin 21.0.13.1+2 Windows x64 zip, `run.sh` under Git Bash (Git for Windows 2.56.0), 03:13–03:16 UTC: files `00-env.txt` to `23-fixtures.txt`, one per check. [^win21]
- [out/win-25/](../../research/java/upgrade-21-to-25/out/win-25/00-env.txt) — the same machine and script, Temurin 25.0.5.1+2 Windows x64 zip, 03:16–03:18 UTC. [^win25]
- [out/linux-21/](../../research/java/upgrade-21-to-25/out/linux-21/c00-image.txt) — `container.sh` with `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` (Temurin 21.0.13.1+2) on Docker Desktop 29.9.2 linux/amd64: `c00`–`c05` (image, ergonomics, `--cpus`, time zone, `jlink`) and `run/` (the same checks as `win-21`). [^lin21]
- [out/linux-25/](../../research/java/upgrade-21-to-25/out/linux-25/c00-image.txt) — the same with `eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), ending 03:19 UTC. [^lin25]
- [out/cross-win/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-win/x01-cross.txt) — `cross.sh` natively on Windows: a `javac` 21 jar, JDK 21 preview class files and a JDK 21 dynamic CDS archive run on JDK 25; `x02-*` holds the fixtures compiled by 21 and run on 25. [^xwin]
- [out/cross-linux/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-linux/x01-cross.txt) — `container-cross.sh`: the JDK 21 image's JDK copied into a throwaway volume and used inside the JDK 25 image, same checks. [^xlin]
- [out/jdbc/](../../research/java/upgrade-21-to-25/out/jdbc/linux-25.txt) — `fixtures-jdbc.sh` with each image against `postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (PostgreSQL 18.7), and `fixtures-jdbc-native.ps1` with EDB's PostgreSQL 18.7 Windows x64 zip on `127.0.0.1:5432`, both JDKs, pgJDBC 42.7.8 (SHA-256 checked). [^jdbc]
- [Pinning detection lab](../../research/java/vthread-pinning-2026-12-04/README.md), 2026-12-04 — Docker Desktop 29.9.2 linux/amd64, the same two image digests as [^lin21] and [^lin25]. On 25, `-Djdk.tracePinnedThreads=full` and `short` printed nothing for a virtual thread blocked inside `synchronized`, a class initializer or an FFM upcall (`out/jdk25-trace-*-*.txt`), while JFR recorded one `jdk.VirtualThreadPinned` event each for the class initializer (`out/jdk25-jfr-clinit.txt` lines 11 and 17: `pinnedReason = "VM call to Pinning$SlowInit.<clinit> on stack"`) and the upcall (`out/jdk25-jfr-native.txt` lines 11 and 17: `pinnedReason = "Native or VM frame on stack"`), and none for `synchronized` (`out/jdk25-jfr-monitor.txt` line 10). [^pinlab]
- Download record, 2026-12-03: `OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip` from `github.com/adoptium/temurin25-binaries`, release `jdk-25.0.5.1+2`; SHA-256 compared with `api.adoptium.net` and the release's `.sha256.txt`; `Get-AuthenticodeSignature` on `bin\java.exe` gave `Valid`, signer Eclipse Foundation; licence read from `legal/java.base/LICENSE`. pgJDBC 42.7.8 from Maven Central, SHA-256 and SHA-1 compared with the published values. Lab files, the published checksum file among them: [`research/java/upgrade-21-to-25/windows-lab-b2-t115/`](../../research/java/upgrade-21-to-25/windows-lab-b2-t115/README.md). [^dl]

## Related
- [Upgrade a Java service from JDK 21 to JDK 25](upgrade-service-jdk-21-to-25.md): the steps of §2 as a checklist, with verification and troubleshooting (synthesized from this dive).
- [JDK 25 launch options](jdk-25-launch-options.md): the option table of §3 and the options of §4 to §8, as lookup tables (synthesized from this dive).
- [JDK 21 to 25: behaviour changes](jdk-21-to-25-behaviour-changes.md): §4 to §13 as lookup tables (synthesized from this dive).
- [Java service lab](service-lab.md): the fixtures this doc re-ran on both JDKs.
- [Synchronization and virtual threads](synchronization-and-virtual-threads.md): pinning and locks on JDK 21.
- [Async timeouts and cancellation](async-timeouts-and-cancellation.md): `ForkJoinPool` and `CompletableFuture` on JDK 21 and 22.
- [Troubleshooting leaks and hangs](troubleshooting-leaks-and-hangs.md): JFR, `jcmd` and heap tools on 21 and 25.

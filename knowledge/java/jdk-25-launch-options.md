---
schema: knowledge-doc/v1
type: reference
topic: java
status: verified
applies-to: ["Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2: Windows x64 zips on Windows 11 x64 native (Smart App Control off), and eclipse-temurin:21 and :25 images pinned by digest on Docker Desktop 29.9.2 (linux/amd64, cgroup v2)", "JDK 22 to 25 release notes, JEPs and the JDK 25 java manual; the JDK 27 rename in JEP 483 noted"]
last-updated: 2026-12-03
last-verified: 2026-12-03
derived-from: [java/upgrading-21-to-25.md]
tags: [jdk-25, upgrade, launch-options, jvm-options, security-manager, zgc, aot-cache, cds, unsafe, jni, compact-object-headers, jfr]
---

# JDK 25 launch options for a service built on JDK 21

## Summary
**TL;DR:** What Temurin 25.0.5.1 does with 31 `java` option sets that a JDK 21 service may carry, next to what Temurin 21.0.13.1 did. Three that JDK 21 ran stop JDK 25 with exit 1: `-Djava.security.manager`, `-Djava.security.manager=allow` and `-Xnoagent`. Others print a warning or are ignored, and options that are new in JDK 25 make JDK 21 exit, so a launch script shared by both JDKs cannot carry them. ✅[^win21][^win25][^lin21][^lin25] Catalog 7 lists the options and properties that switch one behaviour: the new warnings, file deletion and time zones, CDS archives and the AOT cache, compact object headers and JFR.

**Use this when:** reviewing the `java` command, launch script or container command of a service that moves from JDK 21 to JDK 25; when JDK 25 refuses to start or prints a warning about an option; or when one script must start the service on both JDKs.

**Not this doc:**
- the order of the upgrade work → [upgrade checklist](upgrade-service-jdk-21-to-25.md);
- API, warning, build and result changes that no option causes → [behaviour changes](jdk-21-to-25-behaviour-changes.md);
- the programs, commands and raw outputs → [the deep dive](upgrading-21-to-25.md).

## Scope
- **Builds and platforms.** Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2, natively on Windows 11 x64 (Smart App Control off) from the Windows x64 zips, and in Linux amd64 containers from `eclipse-temurin:21` and `eclipse-temurin:25` pinned by digest, on Docker Desktop 29.9.2 with cgroup v2. ✅[^win21][^win25][^lin21][^lin25]
- **How Catalog 1 to 6 ran.** Each option set ran as `java <options> -cp classes UpgradeLab noop`, which prints the date and the garbage-collector names; the classes were compiled with `javac --release 21`, so both JDKs ran the same class files. "OK" means exit 0 with no message. Every set ran on both platforms, and a cell that names no platform holds for both. ✅[^lab][^win21][^win25][^lin21][^lin25]
- **The "Documented in" column** names the release note, JEP or manual page that explains the JDK 25 behaviour; "—" means the lab output is the only evidence.
- **Abbreviations.** JDK: Java Development Kit. JVM: Java Virtual Machine. JEP: JDK Enhancement Proposal, the design note for one change. ZGC: the Z Garbage Collector. CDS: class data sharing. AOT: ahead-of-time. JNI: Java Native Interface. JFR: JDK Flight Recorder. What a CDS archive and an AOT cache are, with an analogy, is in the [upgrade checklist](upgrade-service-jdk-21-to-25.md).
- **Not covered:** `javac` options (in [behaviour changes](jdk-21-to-25-behaviour-changes.md), Catalog 4), other vendors' JDK builds, and options the lab did not run.

## Catalog

### 1. Stops JDK 25 at start-up

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Documented in |
|---|---|---|---|
| `-Djava.security.manager=allow`, `-Djava.security.manager` | Runs; the second prints `WARNING: A command line option has enabled the Security Manager` | **Exit 1:** `java.lang.Error: A command line option has attempted to allow or enable the Security Manager. Enabling a Security Manager is not supported.` | JEP 486 (JDK 24) ✅[^jep486] |
| `-Xnoagent` | OK | **Exit 1:** `Unrecognized option: -Xnoagent` | — |

### 2. Rejected by both JDKs

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Documented in |
|---|---|---|---|
| `-XX:-UseBiasedLocking`, `-XX:MaxPermSize=256m` | Exit 1: `Unrecognized VM option` | The same | — |
| `-XX:+UseContainerSupport` | Windows: exit 1, `Unrecognized VM option`; Linux: OK | The same | The `java` manual marks it Linux only ✅[^javaman25] |

### 3. Runs on JDK 25 with a warning, an error line or an ignored setting

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Documented in |
|---|---|---|---|
| `-XX:+UseZGC -XX:+ZGenerational`, `-XX:+UseZGC -XX:-ZGenerational` | Selects the mode | `warning: Ignoring option ZGenerational; support was removed in 24.0`; ZGC runs generational | JEP 490 removed the non-generational mode ✅[^jep490] |
| `-Djava.locale.providers=COMPAT`, `-Djava.locale.providers=COMPAT,CLDR` | `WARNING: COMPAT locale provider will be removed in a future release` | `INFO: Invalid locale provider adapter "COMPAT" ignored.` and `WARNING: COMPAT locale provider has been removed` | JDK-8174269, JDK 23 ✅[^rn23] |
| `-XX:LockingMode=2` | Exit 1: `VM option 'LockingMode' is experimental` | `warning: Option LockingMode was deprecated in version 24.0` | — |
| `-XX:-UseCompressedClassPointers` | OK | `deprecated in version 25.0`, then `[warning][cds] Unable to use shared archive file.`: CDS is turned off | — |
| `-XX:PerfDataSamplingInterval=100` | OK | `warning: Ignoring option PerfDataSamplingInterval; support was removed in 25.0` | JDK-8241678, JDK 25 ✅[^rn25] |
| `-Xdebug` | OK | `warning: Option -Xdebug was deprecated in JDK 22` | — |
| `-verbosegc` | OK | `Warning: -verbosegc option is deprecated and may be removed in a future release.` | — |
| `-XX:+PrintGC`, `-Xverify:none` | Deprecation warnings | The same warnings | — |
| `-XX:AOTCache=missing.aot` | Exit 1: `Unrecognized VM option` | Runs, after `[error][aot] … Loading static archive failed.` | — |

### 4. Runs on JDK 25 with no message but a different effect

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Documented in |
|---|---|---|---|
| `-XX:+UseZGC` | Non-generational ZGC: `gc=[ZGC Cycles, ZGC Pauses]` | Generational ZGC: `gc=[ZGC Minor Cycles, ZGC Minor Pauses, ZGC Major Cycles, ZGC Major Pauses]` | JEP 490 ✅[^jep490] |
| `-Djdk.tracePinnedThreads=full` | OK | OK, but JDK 25 no longer reads the property | JEP 491 removed it ✅[^jep491] |

### 5. New in JDK 25: JDK 21 exits

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Documented in |
|---|---|---|---|
| `-XX:+UseShenandoahGC -XX:ShenandoahGCMode=generational` | Exit 1: `Unknown -XX:ShenandoahGCMode option` | OK | — |
| `-XX:+UseCompactObjectHeaders`, with or without `-XX:+UnlockExperimentalVMOptions` | Exit 1: `Unrecognized VM option` | OK | JEP 519 and the `java` manual: a product option, still off by default ✅[^jep519][^javaman25] |
| `--sun-misc-unsafe-memory-access=allow` | Exit 1: `Unrecognized option` | OK | JEP 498 ✅[^jep498] |
| `--illegal-native-access=allow` | Exit 1: `Unrecognized option` | OK | JEP 472 ✅[^jep472] |

`-XX:LockingMode=2` and `-XX:AOTCache` (Catalog 3) also make JDK 21 exit.

### 6. The same on both JDKs

| Options | Temurin 21.0.13.1 | Temurin 25.0.5.1 |
|---|---|---|
| `-Djava.security.manager=disallow`, `--enable-native-access=ALL-UNNAMED`, `--finalization=disabled`, `-XX:+EnableDynamicAgentLoading`, `-XX:+AlwaysActAsServerClassMachine`, `-Xshare:auto` | OK | OK |

### 7. Options and properties that switch one behaviour

| Option or property | Temurin 21.0.13.1 | Temurin 25.0.5.1 | Documented in |
|---|---|---|---|
| `--sun-misc-unsafe-memory-access=allow`, `=deny`; the default is `warn` | Exit 1: `Unrecognized option` | Default: at the first call to a memory-access method such as `Unsafe.allocateMemory`, four `WARNING:` lines, then the program continues. `allow` removes the warning; `deny` makes the call throw `java.lang.UnsupportedOperationException: allocateMemory`. ✅[^win25] | The `java` manual: default `warn`, at most one warning per run ✅[^javaman25]; JEP 498 plans to throw on every such call in JDK 26 or later, then remove the methods ✅[^jep498] |
| `--enable-native-access=ALL-UNNAMED` | Accepted ✅[^win21] | Removes the warning that `System.load` prints for callers in the unnamed module ✅[^win25][^lin25] | JEP 472 ✅[^jep472] |
| `--illegal-native-access=deny`; the default is `warn` | Exit 1: `Unrecognized option` ✅[^win21] | `deny` makes `System.load` throw `java.lang.IllegalCallerException: Illegal native access from an unnamed module` ✅[^win25][^lin25] | The `java` manual: `warn` is the current default, at most one warning per module, and the default will change in a future release ✅[^javaman25][^jep472] |
| `-Djdk.io.File.allowDeleteReadOnlyFiles=true` (Windows) | Without the property, `File.delete()` on a read-only file returned `true` and the file was gone | Restores the JDK 21 result: `File.delete()` on a read-only file returns `true` again; without the property it returns `false` and the file stays ✅[^win21][^win25] | JDK-8355954, JDK 25 ✅[^rn25] |
| `-Dsun.timezone.ids.oldmapping=true` | `EST` → `America/New_York` with `useDaylightTime=true`, `MST` → `America/Denver`; `HST` → `America/Honolulu`, then `toZoneId()` threw `java.time.zone.ZoneRulesException: Unknown time-zone ID: America/Honolulu` (exit 1), on Windows and in the container ✅[^win21][^lin21] | Ignored: the result is the same as without it ✅[^win25][^lin25] | JDK-8340477, JDK 24; the JDK 21 source hard-codes the old mapping ✅[^rn24][^tz21] |
| `--finalization=disabled` | The finalizer does not run; it runs by default | The same ✅[^win21][^win25] | — |
| `-Djdk.tracePinnedThreads=short` | Printed `reason:MONITOR` for a virtual thread blocked inside `synchronized` | Prints nothing ✅[^win21][^win25] | JEP 491 ✅[^jep491] |
| `-XX:SharedArchiveFile=<archive>` with a dynamic CDS archive that JDK 21 wrote (`-XX:ArchiveClassesAtExit`) | — | Prints `[warning][cds] The shared archive file version 0x12 does not match the required version 0x13.` and `Loading dynamic archive failed.`, then runs without the archive; with `-Xshare:on` it stops: `Unable to use shared archive. Unrecoverable archive loading error … Failed to initialize dynamic archive` (exit 1) ✅[^xwin][^xlin] | — |
| `-XX:AOTCacheOutput=app.aot` | Not run | Runs the program, then a child JVM (`Launching child process … to assemble AOT cache app.aot`), and prints `AOTCache creation is complete: app.aot 10420224 bytes` on Windows (9,998,336 bytes in the container) ✅[^win25][^lin25] | JEP 514: this one-step form needs about twice the training heap, because the child JVM gets a heap of the same size ✅[^jep514] |
| `-XX:AOTCache=app.aot -XX:AOTMode=on` | `-XX:AOTCache=missing.aot` gave exit 1, `Unrecognized VM option` (Catalog 3) | The class-load log shows `UpgradeLab source: shared objects file`. Started from a directory instead of the training jar: `shared class paths mismatch` and `Unable to use AOT cache.`, exit 1; without `AOTMode=on`, the same start runs without the cache ✅[^win25][^lin25] | JEP 483: a class path of jar files only, identical to the training run or extended at the end; ZGC is not supported yet ✅[^jep483] |
| `-XX:+UseCompactObjectHeaders` | Exit 1 (Catalog 5) | Accepted without an unlock option ✅[^win25]; 8 bytes less heap per `record Point(int x, int y)` in one measured run ([behaviour changes](jdk-21-to-25-behaviour-changes.md), Catalog 10) | The `java` manual: 4 bytes less heap per object on average, off by default ✅[^jep519][^javaman25] |
| `-XX:StartFlightRecording:method-timing=UpgradeLab::work` | `The .jfc option/setting 'method-timing' doesn't exist.` | Recorded `method = UpgradeLab.work(int)` with `invocations = 1000` ✅[^win21][^win25] | JEP 520 ✅[^jep520] |
| `-XX:StartFlightRecording:jdk.CPUTimeSample#enabled=true` | Not run | Linux container: 61 events; natively on Windows: `CPU time method sampling not supported in JFR on your platform`, 0 events ✅[^lin25][^win25] | JEP 509: Linux only ✅[^jep509] |

## Lookup notes
- **The Security Manager error cannot be turned into a warning.** JEP 486 says so, and it does not replace the sandboxing that a policy file gave; it points to mechanisms outside the JDK, such as containers and operating-system controls. ✅[^jep486]
- **Silent no-ops.** `-Djdk.tracePinnedThreads` is accepted and ignored on 25, and `-XX:AOTCache` with a missing or mismatched cache logs `[error][aot]` lines and starts anyway, unless `-XX:AOTMode=on` is set. ✅[^win25][^jep491]
- **One script for both JDKs.** `--sun-misc-unsafe-memory-access` and `--illegal-native-access` make JDK 21 exit with `Unrecognized option`, so a launch script that both JDKs run cannot carry them; `--enable-native-access=ALL-UNNAMED` works on both. ✅[^win21][^win25]
- **`-XX:AOTMode=on` changes again:** JEP 483 notes that it is renamed `-XX:AOTMode=required` in JDK 27, so a JDK 25 launch script that uses `on` must change later. ✅[^jep483]
- **`-Dsun.timezone.ids.oldmapping=true` is safe to remove on both JDKs:** 25 ignores it, and on 21.0.13.1 it makes `HST` crash (Catalog 7). ✅[^win21][^lin21][^tz21][^rn24]

## Takeaways
- Before the first JDK 25 start, remove `-Djava.security.manager` in every form except `=disallow`, and `-Xnoagent`. [rule-candidate]
- Keep options that only JDK 25 knows out of launch scripts that JDK 21 also runs; `--enable-native-access=ALL-UNNAMED` works on both. [rule-candidate]
- Pair `-XX:AOTCache` with `-XX:AOTMode=on` when starting without the cache must be an error rather than a log line, and plan the JDK 27 rename to `required`.
- Remove `-Dsun.timezone.ids.oldmapping=true` and `-Djdk.tracePinnedThreads`: JDK 25 ignores both.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [JDK 23 Release Notes](https://www.oracle.com/java/technologies/javase/23-relnote-issues.html) — Oracle, 2024. Backs: Catalog 3, JDK-8174269 COMPAT locale data removed. [^rn23]
- [JDK 24 Release Notes](https://www.oracle.com/java/technologies/javase/24-relnote-issues.html) — Oracle, 2025. Backs: Catalog 7 and Lookup notes, JDK-8340477 `sun.timezone.ids.oldmapping`. [^rn24]
- [JDK 25 Release Notes](https://www.oracle.com/java/technologies/javase/25-relnote-issues.html) — Oracle, 2025. Backs: Catalog 3, JDK-8241678 PerfData sampling removed; Catalog 7, JDK-8355954 read-only files on Windows. [^rn25]
- [The java Command, JDK 25](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle. Backs: Catalog 2, `UseContainerSupport` Linux only; Catalog 5 and 7, `-XX:+UseCompactObjectHeaders` off by default and 4 bytes per object; `--sun-misc-unsafe-memory-access` default `warn`; `--illegal-native-access` default `warn`, one warning per module. [^javaman25]
- [JEP 472: Prepare to Restrict the Use of JNI](https://openjdk.org/jeps/472) — OpenJDK, JDK 24. Backs: Catalog 5 and 7, the native-access options and modes. [^jep472]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24. Backs: Catalog 7, jar-only and consistent class paths, no ZGC; Lookup notes, `AOTMode=on` renamed `required` in JDK 27. [^jep483]
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486) — OpenJDK, JDK 24. Backs: Catalog 1, the start-up error; Lookup notes, no warning mode and no in-JDK sandbox replacement. [^jep486]
- [JEP 490: ZGC: Remove the Non-Generational Mode](https://openjdk.org/jeps/490) — OpenJDK, JDK 24. Backs: Catalog 3 and 4, `ZGenerational` obsolete. [^jep490]
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491) — OpenJDK, JDK 24. Backs: Catalog 4 and 7, `jdk.tracePinnedThreads` removed. [^jep491]
- [JEP 498: Warn upon Use of Memory-Access Methods in sun.misc.Unsafe](https://openjdk.org/jeps/498) — OpenJDK, JDK 24. Backs: Catalog 5 and 7, the option and its phases: warn (24), throw (26 or later), remove. [^jep498]
- [JEP 509: JFR CPU-Time Profiling (Experimental)](https://openjdk.org/jeps/509) — OpenJDK, JDK 25. Backs: Catalog 7, Linux only. [^jep509]
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514) — OpenJDK, JDK 25. Backs: Catalog 7, one-step `-XX:AOTCacheOutput` and the child JVM's heap. [^jep514]
- [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519) — OpenJDK, JDK 25. Backs: Catalog 5 and 7, a product option. [^jep519]
- [JEP 520: JFR Method Timing & Tracing](https://openjdk.org/jeps/520) — OpenJDK, JDK 25. Backs: Catalog 7, the `method-timing` setting. [^jep520]
- [TimeZone.java at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/share/classes/java/util/TimeZone.java) — OpenJDK, JDK 21 GA source. Backs: Catalog 7, the old mapping `EST` → `America/New_York`, `MST` → `America/Denver`, `HST` → `America/Honolulu`. [^tz21]
- [UpgradeLab.java and the runners](../../research/java/upgrade-21-to-25/run.sh) — `research/java/upgrade-21-to-25/`: `UpgradeLab.java`, `run.sh`, `container.sh`, `cross.sh`, `container-cross.sh`, 2026-12-03. Backs: Scope, how each option set ran. [^lab]
- [out/win-21/](../../research/java/upgrade-21-to-25/out/win-21/00-env.txt) — Windows 11 x64 native (Smart App Control off), Temurin 21.0.13.1+2 Windows x64 zip, `run.sh` under Git Bash (Git for Windows 2.56.0), 2026-12-03 03:13–03:16 UTC. Backs: every JDK 21 cell on Windows. [^win21]
- [out/win-25/](../../research/java/upgrade-21-to-25/out/win-25/00-env.txt) — the same machine and script, Temurin 25.0.5.1+2 Windows x64 zip, 03:16–03:18 UTC. Backs: every JDK 25 cell on Windows. [^win25]
- [out/linux-21/](../../research/java/upgrade-21-to-25/out/linux-21/c00-image.txt) — `container.sh` with `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` (Temurin 21.0.13.1+2) on Docker Desktop 29.9.2 linux/amd64. Backs: every JDK 21 cell in the container. [^lin21]
- [out/linux-25/](../../research/java/upgrade-21-to-25/out/linux-25/c00-image.txt) — the same with `eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), ending 03:19 UTC. Backs: every JDK 25 cell in the container. [^lin25]
- [out/cross-win/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-win/x01-cross.txt) — `cross.sh` natively on Windows: a JDK 21 dynamic CDS archive given to JDK 25. Backs: Catalog 7, the CDS row. [^xwin]
- [out/cross-linux/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-linux/x01-cross.txt) — `container-cross.sh`: the JDK 21 image's JDK used inside the JDK 25 image, same checks. Backs: Catalog 7, the CDS row. [^xlin]
- `knowledge/java/upgrading-21-to-25.md` — the deep dive this doc was synthesized from: every program, command and raw output, the Windows-vs-Linux matrix and the conflicting sources.

## Related
- [Upgrade a Java service from JDK 21 to JDK 25](upgrade-service-jdk-21-to-25.md): the steps, in order.
- [JDK 21 to 25: behaviour changes](jdk-21-to-25-behaviour-changes.md): what changes without any option.
- [Upgrading a Java service from JDK 21 to JDK 25](upgrading-21-to-25.md): the deep dive behind both tables.
- [Troubleshooting leaks and hangs](troubleshooting-leaks-and-hangs.md): JFR, `jcmd` and heap tools on 21 and 25.

---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2: Windows x64 zips on Windows 11 x64 native (Smart App Control off), and eclipse-temurin:21 and :25 images pinned by digest on Docker Desktop 29.9.2 (linux/amd64, cgroup v2)", "pgJDBC 42.7.8, PostgreSQL 18.7", "JDK 25 Migration Guide, JDK 22 to 25 release notes and JEPs; the JDK 27 rename in JEP 483 noted"]
last-updated: 2026-12-04
last-verified: 2026-12-03
derived-from: [java/upgrading-21-to-25.md]
tags: [jdk-25, upgrade, migration, checklist, lts, jdeprscan, jdeps, aot-cache, cds, jlink, annotation-processing]
---

# Upgrade a Java service from JDK 21 to JDK 25

## Summary
**TL;DR:** Scan with the JDK 21 tools, remove the launch options that stop JDK 25, switch the runtime while the build still emits `--release 21` class files, read the new warnings, re-run the tests that touch silently changed results, then rebuild what is tied to the release (CDS archives, preview class files, the AOT cache) and switch the build JDK. In the lab, a service's plain-Java fixtures (36 assertions) and JDBC fixtures (9 assertions) passed unchanged after the switch, on Windows and in Linux containers. ✅[^win21][^win25][^lin21][^lin25][^jdbc]

**Use this when:** planning or doing the move of a service, its build or its container image from JDK 21 to JDK 25.

**Not this doc:**
- what JDK 25 does with each `java` option → [launch options](jdk-25-launch-options.md);
- every API, warning, build and result change, with the JDK 21 and 25 values → [behaviour changes](jdk-21-to-25-behaviour-changes.md);
- the lab's programs and raw outputs → [the deep dive](upgrading-21-to-25.md).

## Goal & prerequisites

**End state.** The service starts on JDK 25 with no start-up error; every new warning has a decision (fix the code, upgrade the library, or grant the access); the tests that touch the silent changes pass on JDK 25; CDS archives and the AOT cache are rebuilt for JDK 25; the build runs on JDK 25 with its annotation processors.

**Terms.**
- **LTS (long-term support) release:** a model year that the vendor keeps repairing for years, while the releases in between get repairs only until the next one. `java -version` prints `2026-11-17 LTS` for both Temurin builds of the lab; JDK 22, 23 and 24 sat between them, so their release notes apply to a 21 → 25 move. ✅[^win21][^win25]
- **JEP (JDK Enhancement Proposal):** the design note for one change, with its status and the release it shipped in. Example: JEP 486 "Permanently Disable the Security Manager", release 24. ✅[^jep486]
- **Preview feature:** a feature on a test track: it works only when you opt in, and only on the release that compiled it. Example: `STR."hello \{user}"` compiled with `--enable-preview` on 21 gives class file version 65.65535. ✅[^jep12][^xwin]
- **CDS (class data sharing) archive and AOT (ahead-of-time) cache:** a pre-packed lunch box: classes the JVM (Java Virtual Machine) would load and link at start-up are stored in a file and mapped in, instead of being prepared again. Example: `-XX:AOTCacheOutput=app.aot` wrote a 10,420,224-byte `app.aot` on Windows. ✅[^win25]

**What you need.**
- JDK 21 and JDK 25 installed side by side; below, `<temurin-21>` and `<temurin-25>` are their folders. The lab used Eclipse Temurin 21.0.13.1+2 and 25.0.5.1+2, as Windows x64 zips and as the `eclipse-temurin:21` and `eclipse-temurin:25` images pinned by digest. ✅[^win21][^win25][^lin21][^lin25]
- A checked JDK 25 download. The lab's zip came from Adoptium's `temurin25-binaries` GitHub release; its SHA-256 matched both `api.adoptium.net` and the release's `.sha256.txt`, `Get-AuthenticodeSignature` on `bin\java.exe` gave `Valid` with the Eclipse Foundation as signer, and `legal/java.base/LICENSE` is the GPLv2 with the Classpath Exception. ✅[^dl]
- The service's jar (`app.jar` below), its launch scripts and container files, and its tests.
- The Migration Guide's order of work: run the program on the new JDK first; then, in parallel, update third-party libraries, compile if needed and run `jdeps`; and read the significant changes of every release in between. ✅[^mig-prep] The steps below follow it and add what to look for at each step.

## Steps

1. **Scan with the JDK 21 tools, before switching.**
   ```sh
   "<temurin-21>/bin/jdeprscan" --for-removal app.jar
   "<temurin-21>/bin/jdeps" --jdk-internals app.jar
   ```
   The JDK 21 `jdeprscan` lists calls to `Thread.suspend`, `resume`, `countStackFrames` and `ThreadGroup.stop`; the JDK 25 one does not, because those methods no longer exist there. `jdeps --jdk-internals` printed the same `sun.misc.Unsafe JDK internal API (jdk.unsupported)` line on both. ✅[^win21][^win25] Each hit is a call to replace: see [behaviour changes](jdk-21-to-25-behaviour-changes.md), Catalog 1.

2. **Remove the launch options that stop JDK 25.** Delete `-Djava.security.manager` in every form other than `=disallow`, and `-Xnoagent`, from the `java` command, launch scripts and container files. ✅[^win25] Options that JDK 25 only warns about can go in the same change ([launch options](jdk-25-launch-options.md), Catalog 3). While you are there:
   - remove `-Dsun.timezone.ids.oldmapping=true`: JDK 25 ignores it, and on 21.0.13.1 it makes `HST` crash; ✅[^win21][^lin21][^rn24]
   - do not add `--sun-misc-unsafe-memory-access` or `--illegal-native-access` to a script that JDK 21 also runs, because JDK 21 exits with `Unrecognized option`; `--enable-native-access=ALL-UNNAMED` works on both. ✅[^win21][^win25]

3. **Switch the runtime first; keep the class files at `--release 21`.**
   ```sh
   "<temurin-21>/bin/javac" --release 21 -d classes <sources>
   "<temurin-25>/bin/java" <options> -cp classes <main-class>
   ```
   Classes built by `javac` 21 and run on JDK 25 printed the same lines as the same sources built by `javac` 25 with `--release 21`, including the same failures and the same fixture results. ✅[^xwin][^xlin][^win25][^lin25]

4. **Read the new warnings in the logs** and decide per warning: fix the code, upgrade the library, or add the option that grants the access. The first lines to look for on standard error:
   - `WARNING: A terminally deprecated method in sun.misc.Unsafe has been called`; the line after it names the calling class and where it was loaded from, which tells which jar to upgrade or report; ✅[^win25][^xwin]
   - `WARNING: A restricted method in java.lang.System has been called` (JNI, the Java Native Interface); ✅[^win25][^lin25]
   - `WARNING: Use of the three-letter time zone ID "PST" is deprecated and it will be removed in a future release`, printed for **each** `TimeZone.getTimeZone` call with such an ID. ✅[^win25][^tz25]

   What each warning means and which option silences or enforces it: [behaviour changes](jdk-21-to-25-behaviour-changes.md), Catalog 2.

5. **Re-run the tests that touch the silent changes** ([behaviour changes](jdk-21-to-25-behaviour-changes.md), Catalog 3): executors on machines with one or two CPUs, socket reconnect logic, file handling on Windows, time zones, formatted dates and numbers, metrics read from `jstat` or PerfData, and JFR (JDK Flight Recorder) settings. To reproduce a one- or two-CPU machine, start the JVM with `-XX:ActiveProcessorCount=1` or `2`, or run the container with `--cpus=1` or `--cpus=2`; under those settings `CompletableFuture.supplyAsync` without an executor moved from a new thread per task on 21 to the common pool on 25. ✅[^win21][^win25][^lin21][^lin25] Fix what the lab showed:
   - pass an explicit executor for blocking work inside `supplyAsync`; ✅[^rn25][^win25][^lin25]
   - create a new `Socket` per connection attempt; ✅[^win21][^win25][^rn24]
   - read Eden usage of the Serial and Parallel collectors from JFR or JMX (Java Management Extensions) rather than PerfData. ✅[^rn25]

6. **Rebuild what is tied to the release.** CDS archives and preview class files from JDK 21 did not work on 25, and a JDK 25 AOT cache worked only with the class path it was trained on. ✅[^xwin][^win25]
   - Recreate CDS archives with JDK 25 in the image build. ✅[^xwin][^xlin]
   - Rewrite JDK 21 preview code instead of recompiling it: string templates no longer compile, and `ScopedValue.runWhere` is gone (use `ScopedValue.where(KEY, value).run(…)`). ✅[^win25][^jep465][^jep487]
   - Train the AOT cache on JDK 25 with the jar class path the service starts with, then start with it:
     ```sh
     "<temurin-25>/bin/java" -XX:AOTCacheOutput=app.aot -cp app.jar <main-class> <training-args>
     "<temurin-25>/bin/java" -XX:AOTCache=app.aot -cp app.jar <main-class>
     ```
     Leave `-XX:AOTMode` at its default `auto` in production: a cache that cannot load is then skipped, while `on` makes the JVM exit and is meant as a fail-fast check ✅[^javaman25]; use `on` only in the Verify step below. Corrected on 2026-12-04: the start command read `-XX:AOTCache=app.aot -XX:AOTMode=on -cp app.jar <main-class>`.
     The first command runs the program, then a child JVM that assembles the cache; JEP 514 says this one-step form needs about twice the training heap. ✅[^win25][^jep514] JEP 483 requires a class path of jar files only, identical to the training run or extended at the end, and does not support ZGC yet. ✅[^jep483]
   - In a Dockerfile, run `jlink` before any step that edits `conf/security/java.security`, or pass that setting at run time: Temurin 25's `jlink` refuses to run after the file was edited, and cannot build an image that contains `jdk.jlink`. ✅[^win25][^lin25][^jep493]

7. **Switch the build JDK and fix annotation processing.** `javac` 25 does not run an annotation processor that is only found on the class path, and says nothing; add `-proc:full` or set the processor path (the JDK 23 release note names the Maven Compiler plugin property). ✅[^win25][^rn23] Compiling with `--release 25` then reports calls to removed methods as `cannot find symbol` errors, plus `[removal]` warnings. ✅[^win25]

## Verify
- `"<temurin-25>/bin/java" -version` prints the 25 build and `LTS`. ✅[^win25]
- The service starts with exit code 0 and none of the start-up errors of [launch options](jdk-25-launch-options.md), Catalog 1; in particular no `java.lang.Error: A command line option has attempted to allow or enable the Security Manager.` ✅[^win25]
- The test suite gives the same results on JDK 21 and JDK 25. In the lab, the `service-practices` fixtures printed **36** `PASS` and 2 `OBSERVED` on Windows 21, Windows 25, Linux 21 and Linux 25, with byte-for-byte identical line sets, and `JdbcBoundaryLab` printed **9** `PASS` on each JDK, natively and in containers. ✅[^win21][^win25][^lin21][^lin25][^jdbc]
- The three warnings of step 4 are gone, or each one has its decided option in place: for example, `--sun-misc-unsafe-memory-access=allow` removed the Unsafe warning, and `--enable-native-access=ALL-UNNAMED` the JNI one. ✅[^win25][^lin25]
- The AOT cache is used: with `-XX:AOTCache=app.aot -XX:AOTMode=on -Xlog:class+load:file=aot-load.txt`, the class-load log shows the main class with `source: shared objects file`. ✅[^win25]
- The annotation processors ran: with `-proc:full`, the lab's processor printed `Note: LabProcessor ran` on both JDKs. ✅[^win21][^win25]
- Optional, to check that your JDK builds behave as the lab's: run the lab against each JDK into a new folder and compare its files with the committed outputs in `research/java/upgrade-21-to-25/out/win-21/` and `out/win-25/`. ✅[^lab]
  ```sh
  bash research/java/upgrade-21-to-25/run.sh "<temurin-21>/bin" <new-dir>/win-21
  bash research/java/upgrade-21-to-25/run.sh "<temurin-25>/bin" <new-dir>/win-25
  ```

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| JDK 25 exits 1 at start-up: `java.lang.Error: A command line option has attempted to allow or enable the Security Manager. Enabling a Security Manager is not supported.` | `-Djava.security.manager` or `-Djava.security.manager=allow`; JEP 486 offers no warning mode ✅[^win25][^jep486] | Remove the option (`=disallow` is fine). The JDK has no replacement for a policy-file sandbox; JEP 486 points to containers and operating-system controls ✅[^jep486] |
| JDK 25 exits 1: `Unrecognized option: -Xnoagent` | The option is gone ✅[^win25] | Remove it |
| JDK 21 exits 1: `Unrecognized option: --sun-misc-unsafe-memory-access=allow` (or `--illegal-native-access`) | A JDK 25-only option in a script that JDK 21 also runs ✅[^win21] | Keep it out of shared scripts; `--enable-native-access=ALL-UNNAMED` works on both ✅[^win21][^win25] |
| `java.lang.UnsupportedOperationException: getSubject is not supported` | `Subject.getSubject` always throws on JDK 25 ✅[^win25][^rn23][^jep486] | `Subject.callAs` + `Subject.current()`, which also work on 21 ✅[^win21][^win25] |
| `java.lang.NoSuchMethodError: 'void java.lang.Thread.suspend()'` (or `resume`, `countStackFrames`, `ThreadGroup.stop`), not caught by an existing `catch (UnsupportedOperationException e)` | The methods were removed in Java SE 22 and 23; `NoSuchMethodError` is an `Error` ✅[^win25][^mig-removed] | Remove the calls; step 1 or `javac --release 25` finds them ✅[^win21][^win25] |
| `UnsupportedClassVersionError: … (class file version 65.65535) was compiled with preview features that are unsupported` | JDK 21 preview class files ✅[^xwin][^xlin][^jep12] | Rewrite the code without preview features (step 6) |
| `[warning][cds] The shared archive file version 0x12 does not match the required version 0x13.`, or with `-Xshare:on` exit 1 and `Failed to initialize dynamic archive` | A CDS archive that JDK 21 wrote ✅[^xwin][^xlin] | Recreate it with JDK 25 in the image build |
| `shared class paths mismatch` and `Unable to use AOT cache.`, exit 1 | `-XX:AOTMode=on` with a class path other than the training one, such as a directory instead of the jar ✅[^win25][^lin25] | Start with the jar class path used in training (step 6) |
| `[error][aot] … Loading static archive failed.`, then the JVM starts anyway | `-XX:AOTCache` names a missing or mismatched cache, and `-XX:AOTMode=on` is not set ✅[^win25] | Point it at a cache trained on JDK 25 with the same class path (step 6); add `-XX:AOTMode=on` only where starting without the cache must fail, such as a start-up check in CI (continuous integration); the `java` manual calls it a fail-fast debugging aid and recommends `auto` for production ✅[^javaman25] |
| `jlink`: `Error: This JDK does not contain packaged modules and cannot be used to create another image with the jdk.jlink module` | Temurin 25 has no `jmods` folder ✅[^win25][^lin25][^jep493] | Build images without `jdk.jlink` |
| `jlink`: `Error: /opt/java/openjdk/conf/security/java.security has been modified`, exit 1 | `java.security` was edited before `jlink` ran ✅[^lin25][^jep493] | Run `jlink` first, or pass the setting at run time |
| Code that an annotation processor generates is missing after the build switch, with no error | Since JDK 23, `javac` does not run processors found only on the class path ✅[^win25][^rn23] | `-proc:full` or a processor path (step 7) |
| On 21.0.13.1: `java.time.zone.ZoneRulesException: Unknown time-zone ID: America/Honolulu`, exit 1 | `-Dsun.timezone.ids.oldmapping=true` with `HST` ✅[^win21][^lin21][^tz21] | Remove the property; JDK 25 ignores it ✅[^win25][^rn24] |
| `jstat -gc` shows Eden usage `0.0` with the Serial or Parallel collector | Since JDK 25 those PerfData counters update only after a collection ✅[^rn25] | Read the values from JFR or JMX ✅[^rn25] |
| `-Djdk.tracePinnedThreads` prints nothing | JEP 491 removed the property; `synchronized` no longer pins, and the lab recorded zero `jdk.VirtualThreadPinned` events on 25 ✅[^win25][^jep491] | Remove the property; JEP 491 names the cases that still pin: blocking while a class is loaded or initialized, and native frames on the stack ✅[^jep491]. To see those on 25, record JFR and read `jdk.VirtualThreadPinned`: a class-initializer case gave one event with `pinnedReason = "VM call to Pinning$SlowInit.<clinit> on stack"` ✅[^pinlab] |

## Rollback
Going back to JDK 21 after a partial move:
1. Switch the runtime back. Class files built with `--release 21` run on both JDKs. ✅[^xwin][^xlin]
2. Remove the options that only JDK 25 knows first: on JDK 21, `--sun-misc-unsafe-memory-access`, `--illegal-native-access`, `-XX:+UseCompactObjectHeaders`, `-XX:AOTCache=…`, `-XX:ShenandoahGCMode=generational` and `-XX:LockingMode=2` each stop the JVM with exit 1 ([launch options](jdk-25-launch-options.md), Catalog 3 and 5). ✅[^win21][^lin21]
3. Change back any source that already uses language features final only in 25: `javac` 21 rejected `import module` (`error: '.' expected`) and unnamed variables (`unnamed variables are a preview feature`). ✅[^win21]
4. Keep `-proc:full` in the build: 21.0.13.1 has it. ✅[^win21][^rn23]

## Takeaways
- Run `jdeprscan --for-removal` from the old JDK: the new one cannot list methods it no longer has. [rule-candidate]
- Switch the runtime before the build JDK, and keep `--release 21` class files until JDK 25 runs the service cleanly. [rule-candidate]
- Ship the replacements that work on both JDKs before the switch: `Subject.callAs` with `Subject.current()`, `--enable-native-access=ALL-UNNAMED`, `-proc:full`.
- Rebuild CDS archives and AOT caches in the image build, with the JDK and the class path that the service runs with. [rule-candidate]

## Verification status
- Verified: 64 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [Removed APIs](https://docs.oracle.com/en/java/javase/25/migrate/removed-apis.html) — Oracle, JDK 25 Migration Guide. Backs: Troubleshooting, `Thread.countStackFrames` removed in 22; `Thread.suspend`/`resume` and `ThreadGroup.stop`/`resume`/`suspend` removed in 23. [^mig-removed]
- [Preparing for Migration](https://docs.oracle.com/en/java/javase/25/migrate/preparing-migration.html) — Oracle, JDK 25 Migration Guide. Backs: Goal & prerequisites, the order of migration tasks and `jdeps`. [^mig-prep]
- [JDK 23 Release Notes](https://www.oracle.com/java/technologies/javase/23-relnote-issues.html) — Oracle, 2024. Backs: Step 7 and Troubleshooting, JDK-8321314 annotation processing off by default, `-proc:full` and the Maven property; JDK-8296244 `Subject.getSubject`; Rollback, `-proc:full` backported. [^rn23]
- [JDK 24 Release Notes](https://www.oracle.com/java/technologies/javase/24-relnote-issues.html) — Oracle, 2025. Backs: Step 2 and Troubleshooting, JDK-8340477 `sun.timezone.ids.oldmapping`; Step 5, JDK-8343791 `Socket.connect` closes the socket. [^rn24]
- [JDK 25 Release Notes](https://www.oracle.com/java/technologies/javase/25-relnote-issues.html) — Oracle, 2025. Backs: Step 5 and Troubleshooting, JDK-8319447 `CompletableFuture` and the common pool, JDK-8241678 PerfData counters and JFR or JMX instead. [^rn25]
- [JEP 12: Preview Features](https://openjdk.org/jeps/12) — OpenJDK. Backs: Goal & prerequisites and Troubleshooting, a preview class file has minor version 65535 and belongs to one release. [^jep12]
- [JEP 465: String Templates](https://openjdk.org/jeps/465) — OpenJDK. Backs: Step 6, withdrawn and removed from JDK 23. [^jep465]
- [The java Command, JDK 25](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, retrieved 2026-12-04. Backs: Step 6 and Troubleshooting, `AOTMode=auto` for production, `on` a fail-fast debugging aid. [^javaman25]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24. Backs: Step 6, jar-only and consistent class paths, no ZGC. [^jep483]
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486) — OpenJDK, JDK 24. Backs: Goal & prerequisites (release 24); Troubleshooting, the start-up error, no warning mode, no in-JDK sandbox replacement, `getSubject`. [^jep486]
- [JEP 487: Scoped Values (Fourth Preview)](https://openjdk.org/jeps/487) — OpenJDK, JDK 24. Backs: Step 6, `callWhere` and `runWhere` removed. [^jep487]
- [JEP 491: Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491) — OpenJDK, JDK 24. Backs: Troubleshooting, `jdk.tracePinnedThreads` removed; the remaining pinning cases. [^jep491]
- [JEP 493: Linking Run-Time Images without JMODs](https://openjdk.org/jeps/493) — OpenJDK, JDK 24. Backs: Step 6 and Troubleshooting, no image with `jdk.jlink`, failure after editing configuration files. [^jep493]
- [JEP 514: Ahead-of-Time Command-Line Ergonomics](https://openjdk.org/jeps/514) — OpenJDK, JDK 25. Backs: Step 6, one-step `-XX:AOTCacheOutput` and the child JVM's heap. [^jep514]
- [TimeZone.java at jdk-25+36](https://raw.githubusercontent.com/openjdk/jdk/jdk-25%2B36/src/java.base/share/classes/java/util/TimeZone.java) — OpenJDK, JDK 25 GA source. Backs: Step 4, the three-letter warning on every call. [^tz25]
- [TimeZone.java at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/share/classes/java/util/TimeZone.java) — OpenJDK, JDK 21 GA source. Backs: Troubleshooting, the old mapping of `HST` to `America/Honolulu`. [^tz21]
- [Pinning detection lab](../../research/java/vthread-pinning-2026-12-04/README.md), 2026-12-04 — `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), Docker Desktop 29.9.2 linux/amd64: a virtual thread blocked 200 ms inside a class initializer; `jfr print --events jdk.VirtualThreadPinned` showed one event with that `pinnedReason` (`out/jdk25-jfr-clinit.txt` lines 11 and 17). Backs: Troubleshooting, the JFR route on 25. [^pinlab]
- [UpgradeLab.java and the runners](../../research/java/upgrade-21-to-25/run.sh) — `research/java/upgrade-21-to-25/`: `UpgradeLab.java`, `run.sh` (one file per check, each command echoed as `$ …` with its output and `exit=<code>`), `container.sh`, `cross.sh`, `container-cross.sh`, `fixtures-jdbc.sh`, `fixtures-jdbc-native.ps1`; outputs under `out/`; 2026-12-03. Backs: Verify, re-running the lab. [^lab]
- [out/win-21/](../../research/java/upgrade-21-to-25/out/win-21/00-env.txt) — Windows 11 x64 native (Smart App Control off), Temurin 21.0.13.1+2 Windows x64 zip, `run.sh` under Git Bash (Git for Windows 2.56.0), 2026-12-03 03:13–03:16 UTC. Backs: every JDK 21 result on Windows. [^win21]
- [out/win-25/](../../research/java/upgrade-21-to-25/out/win-25/00-env.txt) — the same machine and script, Temurin 25.0.5.1+2 Windows x64 zip, 03:16–03:18 UTC. Backs: every JDK 25 result on Windows. [^win25]
- [out/linux-21/](../../research/java/upgrade-21-to-25/out/linux-21/c00-image.txt) — `container.sh` with `eclipse-temurin:21@sha256:c861c938f5ca89b5f2c22ac53d1dc270a1b029bace4fbccb6aa7966d569656d0` (Temurin 21.0.13.1+2) on Docker Desktop 29.9.2 linux/amd64. Backs: every JDK 21 result in the container. [^lin21]
- [out/linux-25/](../../research/java/upgrade-21-to-25/out/linux-25/c00-image.txt) — the same with `eclipse-temurin:25@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), ending 03:19 UTC. Backs: every JDK 25 result in the container. [^lin25]
- [out/cross-win/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-win/x01-cross.txt) — `cross.sh` natively on Windows: a `javac` 21 jar, JDK 21 preview class files and a JDK 21 dynamic CDS archive run on JDK 25; `x02-*` holds the fixtures compiled by 21 and run on 25. Backs: Steps 3, 4 and 6, Troubleshooting, Rollback. [^xwin]
- [out/cross-linux/x01-cross.txt](../../research/java/upgrade-21-to-25/out/cross-linux/x01-cross.txt) — `container-cross.sh`: the JDK 21 image's JDK copied into a throwaway volume and used inside the JDK 25 image, same checks. Backs: Steps 3 and 6, Troubleshooting, Rollback. [^xlin]
- [out/jdbc/](../../research/java/upgrade-21-to-25/out/jdbc/linux-25.txt) — `fixtures-jdbc.sh` with each image against `postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328` (PostgreSQL 18.7), and `fixtures-jdbc-native.ps1` with EDB's PostgreSQL 18.7 Windows x64 zip on `127.0.0.1:5432`, both JDKs, pgJDBC 42.7.8 (SHA-256 checked). Backs: Summary and Verify, the 9 JDBC assertions. [^jdbc]
- Download record, 2026-12-03: `OpenJDK25U-jdk_x64_windows_hotspot_25.0.5.1_2.zip` from `github.com/adoptium/temurin25-binaries`, release `jdk-25.0.5.1+2`; SHA-256 compared with `api.adoptium.net` and the release's `.sha256.txt`; `Get-AuthenticodeSignature` on `bin\java.exe` gave `Valid`, signer Eclipse Foundation; licence read from `legal/java.base/LICENSE`. Lab files, the published checksum file among them: [`research/java/upgrade-21-to-25/windows-lab-b2-t115/`](../../research/java/upgrade-21-to-25/windows-lab-b2-t115/README.md). Backs: Goal & prerequisites, the checked download. [^dl]
- `knowledge/java/upgrading-21-to-25.md` — the deep dive this doc was synthesized from: every program, command and raw output, the Windows-vs-Linux matrix and the conflicting sources.

## Related
- [JDK 25 launch options](jdk-25-launch-options.md): what each JDK does with each `java` option.
- [JDK 21 to 25: behaviour changes](jdk-21-to-25-behaviour-changes.md): every API, warning, build and result change, with values.
- [Upgrading a Java service from JDK 21 to JDK 25](upgrading-21-to-25.md): the deep dive behind this checklist.
- [Java service lab](service-lab.md): the fixtures re-run on both JDKs.
- [Java decision map](decision-map.md): row 12, the review question for this move.

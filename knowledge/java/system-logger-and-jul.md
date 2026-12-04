---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "java.lang.System.Logger and java.util.logging, JDK 9 to 25 API"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [logging, system.logger, java.util.logging, loggerfinder, jlink, jdk-25]
---

# System.Logger and java.util.logging: which backend prints, and at which level

## Summary
**TL;DR:** `System.getLogger(name)` is a facade: the JDK picks one backend per JVM. By default that is `java.util.logging` (JUL), whose default configuration prints `INFO` and above, so `DEBUG` lines vanish until a JUL configuration lowers the level; `DEBUG` becomes JUL `FINE` and `ERROR` becomes `SEVERE`. A `System.LoggerFinder` on the class path replaces the backend, and a `jlink` image without `java.logging` falls back to a simple console logger. ✅[^lf][^lv][^l1][^l2][^l3][^j4]

**Use this when:** a library logs through `System.Logger` and its messages do not appear, appear twice or under another level name; or when building a `jlink` image for a service that logs.

**Depth:** the backend choice (default, custom finder, image without `java.logging`); level mapping and JUL configuration; lazy messages; one run each on Temurin 25 in a container.

**Abbreviations.** JUL: `java.util.logging`. JDK: Java Development Kit. JVM: Java Virtual Machine. API: application programming interface.

## 1. Mental model

**Analogy:** `System.Logger` is a wall socket; the backend is whatever is plugged in behind the wall. The building (JVM) has one wiring plan, chosen once: a custom plug (`LoggerFinder`) if one is registered, otherwise JUL if the `java.logging` module is there, otherwise a bare bulb that only lights for `INFO` and above.

| JVM | Logger class printed | Source |
|---|---|---|
| Full JDK, default | `sun.util.logging.internal.LoggingProviderImpl$JULWrapper` | ✅[^l1] |
| A `System.LoggerFinder` registered with `ServiceLoader` (`META-INF/services/java.lang.System$LoggerFinder`) on the class path | `LabLoggerFinder$1` | ✅[^l3] |
| `jlink` image with `java.base`, `java.net.http` and the app, no `java.logging` | `jdk.internal.logger.SimpleConsoleLogger` | ✅[^j4] |
| The same image plus `java.logging` | `…LoggingProviderImpl$JULWrapper` | ✅[^j7] |

The API documents this order: a custom `LoggerFinder` found by `ServiceLoader` first, otherwise the default, which uses JUL when `java.logging` is present and otherwise a simple logger that prints `INFO` and above to `System.err`. ✅[^lf]

## 2. Levels

`System.Logger.Level` maps to JUL levels: `TRACE`→`FINER`, `DEBUG`→`FINE`, `INFO`→`INFO`, `WARNING`→`WARNING`, `ERROR`→`SEVERE`. ✅[^lv] The lab showed it:

| Run | `TRACE` | `DEBUG` | `INFO` | `WARNING` | `ERROR` | File |
|---|---|---|---|---|---|---|
| default JUL configuration | off | off | `INFO:` | `WARNING:` | printed as `SEVERE:` | ✅[^l1] |
| `-Djava.util.logging.config.file` with `lab.orders.level = FINE` and `ConsoleHandler.level = ALL` | off (`FINER` is below `FINE`) | `JUL-LEVEL=FINE` | `INFO` | `WARNING` | `SEVERE` | ✅[^l2] |
| custom finder | `TRACE` | `DEBUG` | `INFO` | `WARNING` | `ERROR` | ✅[^l3] |
| `jlink` image without `java.logging` | — | not printed | `INFO:` | — | — | ✅[^j4] |

Configuration belongs to the backend: the `System.Logger` API has no level setter, and for the JUL backend the JUL configuration applies. ✅[^lf] Log aggregators that filter on `ERROR` will see `SEVERE` from JUL.

## 3. Lazy messages and parameters

- `log.log(Level.DEBUG, () -> …)` ran its supplier 0 times when `DEBUG` was off and once when it was on: building an expensive message costs nothing while the level is off. ✅[^l1][^l2]
- `log.log(level, "order id={1}", level, 42)` formatted the parameters in every backend (`order id=42`); the lab's finder formatted them with `MessageFormat` itself. ✅[^l1][^l3]

## 4. Pitfalls

| Situation | Effect | Source |
|---|---|---|
| Expect `DEBUG` output with no JUL configuration | Nothing printed: `isLoggable(DEBUG)` is `false` | ✅[^l1] |
| `jlink` image built from `jdeps --print-module-deps`, which printed `java.base,java.net.http` | No `java.logging`, so there is no JUL to configure and only `INFO` and above print; the simple loggers' configuration is "implementation dependent" (LoggerFinder API). Corrected on 2026-12-04: this cell said "JUL configuration files are ignored"; the lab passed no configuration file to the image | ✅[^j2][^j4][^lf] |
| An application logging framework is in use | Without a `System.LoggerFinder` that routes to it, `System.Logger` output goes to JUL beside it; providing one replaces the backend | ✅[^lf][^l3] |

## References
- [System.LoggerFinder](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.LoggerFinder.html) — Oracle, Java SE 25 API. Backs: §1 backend order; §2 configuration belongs to the backend; §4. [^lf]
- [System.Logger.Level](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.Logger.Level.html) — Oracle, Java SE 25 API. Backs: §2 the mapping. [^lv]
- [Lab README](../../research/java/lookup-branches-2026-12-04/README.md) — `research/java/lookup-branches-2026-12-04/`: `logging/`, `jlink/`, `run.sh`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-04.
- [out/l1-default.txt](../../research/java/lookup-branches-2026-12-04/out/l1-default.txt) — default backend. [^l1]
- [out/l2-fine.txt](../../research/java/lookup-branches-2026-12-04/out/l2-fine.txt) — JUL at `FINE`. [^l2]
- [out/l3-custom-finder.txt](../../research/java/lookup-branches-2026-12-04/out/l3-custom-finder.txt) — custom `LoggerFinder`. [^l3]
- [out/j2-jdeps.txt](../../research/java/lookup-branches-2026-12-04/out/j2-jdeps.txt) — `jdeps --print-module-deps`. [^j2]
- [out/j4-image.txt](../../research/java/lookup-branches-2026-12-04/out/j4-image.txt) — the `jlink` image without `java.logging`. [^j4]
- [out/j7-image-plus-logging.txt](../../research/java/lookup-branches-2026-12-04/out/j7-image-plus-logging.txt) — the image with `java.logging`. [^j7]

## Related
- [Java decision map](decision-map.md): where this branch sits.
- [Modules and jlink](modules-and-jlink.md): how the images above were built.
- [Deserialization filters](deserialization-filters.md): the `java.io.serialization` JUL logger in use.

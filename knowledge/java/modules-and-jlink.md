---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "jdeps and jlink of JDK 25"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [modules, jlink, jdeps, runtime-image, containers, jdk-25]
---

# Modules and jlink: a custom runtime image for one service

## Summary
**TL;DR:** `jdeps --print-module-deps` lists the JDK modules a jar needs, and `jlink --add-modules` builds a runtime image with only those. For a small modular app that needs `java.net.http`, the image held 3 modules and took 43,724 KB against 258,108 KB for the full JDK in `eclipse-temurin:25-jdk`. What the image leaves out is gone at run time: a missing module stops the JVM before `main`, and a missing `java.logging` silently changes how `System.Logger` prints. ✅[^j2][^j4][^j6]

**Use this when:** shrinking a service's container image with `jlink`, or when a `jlink`-built image fails at start-up or behaves differently from the full JDK.

**Depth:** one modular app; `jdeps`; three images (the `jdeps` set, `java.base` only, the `jdeps` set plus `java.logging`); sizes, module counts and the start-up error; the `--compress` warning on JDK 25.

**Abbreviations.** JDK: Java Development Kit. JVM: Java Virtual Machine. KB: kilobytes (1,024 bytes, as `du -sk` counts).

## 1. Mental model

**Analogy:** the JDK is a full toolbox; `jlink` packs a tool bag for one job. `jdeps` reads the job sheet (your jar's bytecode) and lists the tools it names. Anything left out of the bag is not there on site, even if the job only needed it once in a while.

**Artifact:** the app's module declaration (`jlink/src/lab.app/module-info.java` in the lab):

```java
module lab.app {
    requires java.net.http;
}
```

## 2. The runs

| Step | Command (abridged) | Result | File |
|---|---|---|---|
| Find the modules | `jdeps --print-module-deps lab.app.jar` | `java.base,java.net.http` | ✅[^j2] |
| Build the image | `jlink --module-path mods --add-modules lab.app --strip-debug --no-header-files --no-man-pages --compress=2 --output image` | image built; `Warning: The 2 argument for --compress is deprecated and may be removed in a future release` | ✅[^j3] |
| Inspect it | `image/bin/java --list-modules`; `du -sk` | `java.base@25.0.5.1`, `java.net.http@25.0.5.1`, `lab.app`; 43,724 KB against 258,108 KB for `/opt/java/openjdk` | ✅[^j4] |
| Run it | `image/bin/java -m lab.app` | runs; 3 modules in the boot layer, against 46 on the full JDK | ✅[^j4][^j5] |
| Too small an image | `jlink --add-modules java.base`, then run the app with `-p mods` | `Error occurred during initialization of boot layer` / `java.lang.module.FindException: Module java.net.http not found, required by lab.app`, exit 1 | ✅[^j6] |
| Add a module | the first image plus `java.logging` | 4 modules, 43,808 KB | ✅[^j7] |

`jdeps --print-module-deps` prints a comma-separated list meant for `jlink --add-modules`; `jlink`'s default root set is empty, so only the named modules and what they require go in. ✅[^jdeps][^jlink] The image is 43,724 ÷ 258,108 = 16.9% of the JDK directory, which also holds tools such as `javac` and `jlink` that a runtime does not need. ✅[^j4]

## 3. What the module list does not see

- **Behaviour that depends on an optional module.** `jdeps` did not list `java.logging`, because the app never names it; without it, `System.Logger` used `jdk.internal.logger.SimpleConsoleLogger` instead of the JUL wrapper the full JDK used. ✅[^j4][^j5] Details: [System.Logger and java.util.logging](system-logger-and-jul.md).
- **Service providers.** `jlink` adds service-provider modules only with `--bind-services`. ✅[^jlink] The lab did not test a missing provider.
- **`--compress=2`** still works on JDK 25 but warns that the numeric argument is deprecated. ✅[^j3] The JDK 25 `jlink` manual page still documents `--compress={0|1|2}`. ✅[^jlink]

## 4. Review checklist

1. Was the module list made with `jdeps --print-module-deps` on the real jars, then reviewed for optional modules (logging, locales, crypto providers)?
2. Does the image start the service and pass a smoke test, not just `--list-modules`?
3. Are the `jlink` options free of deprecation warnings for the JDK used?

The `jlink` runs done earlier for the JDK 21 to 25 upgrade are in [upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md).

## References
- [jlink](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jlink.html) — Oracle, JDK 25 Tool Specifications. Backs: §2 empty default root set; §3 `--bind-services`, `--compress` values. [^jlink]
- [jdeps](https://docs.oracle.com/en/java/javase/25/docs/specs/man/jdeps.html) — Oracle, JDK 25 Tool Specifications. Backs: §2 `--print-module-deps` output for `jlink`. [^jdeps]
- [Lab README](../../research/java/lookup-branches-2026-12-04/README.md) — `research/java/lookup-branches-2026-12-04/`: `jlink/src/lab.app/`, `run.sh`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-04.
- [out/j2-jdeps.txt](../../research/java/lookup-branches-2026-12-04/out/j2-jdeps.txt) — `jdeps`. [^j2]
- [out/j3-jlink.txt](../../research/java/lookup-branches-2026-12-04/out/j3-jlink.txt) — `jlink` and its warning. [^j3]
- [out/j4-image.txt](../../research/java/lookup-branches-2026-12-04/out/j4-image.txt) — modules, sizes, the app on the image. [^j4]
- [out/j5-full-jdk.txt](../../research/java/lookup-branches-2026-12-04/out/j5-full-jdk.txt) — the app on the full JDK. [^j5]
- [out/j6-jlink-base-only.txt](../../research/java/lookup-branches-2026-12-04/out/j6-jlink-base-only.txt) — `java.base` only. [^j6]
- [out/j7-image-plus-logging.txt](../../research/java/lookup-branches-2026-12-04/out/j7-image-plus-logging.txt) — plus `java.logging`. [^j7]

## Related
- [Java decision map](decision-map.md): where this branch sits.
- [System.Logger and java.util.logging](system-logger-and-jul.md): the logging difference in the image.
- [Start-up time and heap footprint in containers](startup-and-footprint.md): the other way to cut container start-up cost.

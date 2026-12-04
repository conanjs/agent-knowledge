---
schema: knowledge-doc/v1
type: reference
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on linux/amd64", "Strong encapsulation as in JDK 17 to 25; JDK 26 rows from JEP 500, not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [java/reflection-and-strong-encapsulation.md]
tags: [reflection, modules, strong-encapsulation, add-opens, add-exports, unsafe, troubleshooting, jdk-25, upgrade]
---

# Reflection access errors on JDK 25: messages, causes and fixes

## Summary
**TL;DR:** Look up the exact error or warning text a JDK 25 service printed, and find what it means and which option or `module-info` change removes it. The verb in the message picks the fix: `does not "opens …"` or `does not open` needs `--add-opens`; `does not export` or `does not "exports …"` needs only `--add-exports`. The text after `to` names the caller module the option must target. ✅[^r01][^r06][^m1]

**Use this when:** a service or a library fails after a JDK upgrade with `InaccessibleObjectException`, `IllegalAccessException` or `IllegalAccessError`, or prints a reflection- or `Unsafe`-related warning at start-up.

**Not this doc:** why the rules are what they are, and every lab case → [Reflection and strong encapsulation on JDK 25](reflection-and-strong-encapsulation.md). Upgrade steps for a whole service → [Upgrade a service from JDK 21 to 25](upgrade-service-jdk-21-to-25.md).

## Scope
Messages and options observed on Temurin 25.0.5.1+2 in a Linux container, one run per case, for: core reflection (`setAccessible`, `trySetAccessible`, `Method.invoke`, `Field.get` and `set`), `MethodHandles.privateLookupIn`, a compiled reference to a non-exported JDK package, `sun.misc.Unsafe` memory access, and launch options. JDK 26 rows come from JEP 500 and are marked "not run". In messages, `@2b2fa4f7` stands for the unnamed module's identity hash, which changes between runs. ✅[^r01][^jep500]

Deep reflection means reaching non-public members through `setAccessible(true)` or `privateLookupIn`, for example reading the private `byte[] value` inside a `String`.

Abbreviations: JDK, Java Development Kit; JVM, Java Virtual Machine; JEP, JDK Enhancement Proposal; JFR, JDK Flight Recorder. `M/P=T` means module `M`, package `P`, target (caller) module `T`; for example `java.base/java.lang=ALL-UNNAMED` opens `java.lang` of `java.base` to all class-path code.

## Catalog

### 1. Exceptions and compiler errors

| Message (Temurin 25) | Thrown by | Cause | Fix |
|---|---|---|---|
| `java.lang.reflect.InaccessibleObjectException: Unable to make field private final byte[] java.lang.String.value accessible: module java.base does not "opens java.lang" to unnamed module @2b2fa4f7` ✅[^r01] | `setAccessible(true)` | a non-public member, in a package not open to the caller; here class-path code and a `java.*` class ✅[^ao] | `--add-opens java.base/java.lang=ALL-UNNAMED` ✅[^r03]; `--add-exports` does not help ✅[^r04] |
| `… accessible: module lab.lib does not "opens lab.lib.internal" to module lab.app` ✅[^m1] | `setAccessible(true)` from a named module | the same, the caller is module `lab.app` | if you own `lab.lib`: `opens lab.lib.internal to lab.app;` or `open module` ✅[^m3][^m4]; otherwise `--add-opens lab.lib/lab.lib.internal=lab.app` ✅[^m5]; `=ALL-UNNAMED` does not reach a named caller ✅[^m6] |
| `InaccessibleObjectException: Unable to make public static boolean jdk.internal.misc.VM.isBooted() accessible: module java.base does not "exports jdk.internal.misc" to unnamed module @2b2fa4f7` ✅[^r06] | `setAccessible(true)` on a **public** member | the package is not exported to the caller | `--add-exports java.base/jdk.internal.misc=ALL-UNNAMED` ✅[^r07] (`--add-opens` also works ✅[^r08]) |
| `java.lang.IllegalAccessException: class ReflectLab cannot access class jdk.internal.misc.VM (in module java.base) because module java.base does not export jdk.internal.misc to unnamed module @2b2fa4f7` ✅[^r06] | `Method.invoke`, `Field.get` on a public member, no `setAccessible` | the same | `--add-exports …=ALL-UNNAMED` ✅[^r07]; for a named caller `--add-exports M/P=<caller>` ✅[^m7] |
| `IllegalAccessException: module java.base does not open java.lang to unnamed module @2b2fa4f7` ✅[^r14] | `MethodHandles.privateLookupIn` | the target's package is not open to the caller's module ✅[^mh] | `--add-opens java.base/java.lang=ALL-UNNAMED` ✅[^r15] |
| `IllegalAccessException: class ReflectLab cannot access a member of class java.lang.String (in module java.base) with modifiers "private final"` ✅[^r01] | `Field.get` after a `setAccessible` that failed and was caught | a follow-on error | fix the first error in the log (the `InaccessibleObjectException`) |
| `IllegalAccessException: member is private: java.lang.String.value/[B/getField, from class ReflectLab (unnamed module @2b2fa4f7)` ✅[^r14] | plain `MethodHandles.lookup().findVarHandle` | a normal lookup has no private access to another class; `--add-opens` alone leaves it ✅[^r15] | `privateLookupIn` plus `--add-opens` ✅[^r15] |
| `java.lang.IllegalAccessError: class DirectInternal (in unnamed module @0x2b2fa4f7) cannot access class jdk.internal.misc.VM (in module java.base) because module java.base does not export jdk.internal.misc to unnamed module @0x2b2fa4f7`, exit 1 ✅[^r11] | the JVM, at a compiled call | code compiled with `javac --add-exports` runs without it | the same `--add-exports` at run time ✅[^r12] |
| `javac`: `error: package jdk.internal.misc is not visible` / `(package jdk.internal.misc is declared in module java.base, which does not export it to the unnamed module)` ✅[^r09] | `javac` | a source reference to a non-exported package | `javac --add-exports java.base/jdk.internal.misc=ALL-UNNAMED` ✅[^r10][^javacman] |
| `IllegalAccessException: Can not set static final int field ReflectLab.STATIC_FINAL to (int)42` ✅[^r13] | `Field.set` | static final fields are not modifiable, even after `setAccessible(true)` ✅[^ao][^field] | none: change the design |
| `IllegalAccessException: Can not set final int field ReflectLab$Point.x to (int)42` ✅[^r13] | `Field.set` on a record field | record fields are not modifiable ✅[^ao][^field] | none: build a new record |
| `java.lang.UnsupportedOperationException: allocateMemory` ✅[^u06] | a `sun.misc.Unsafe` memory-access method | `--sun-misc-unsafe-memory-access=deny` ✅[^javaman] | upgrade the library; or `warn` / `allow` while it is upgraded ✅[^u02][^u04] |
| `Unrecognized option: --illegal-final-field-mutation=warn` (or `--enable-final-field-mutation=ALL-UNNAMED`), `Error: Could not create the Java Virtual Machine.`, exit 1 ✅[^r22][^r23] | the launcher | JDK 26 options (JEP 500) on JDK 25 ✅[^jep500] | keep them out of launch scripts that JDK 25 also runs |

### 2. Warnings and notes

| Text | When | Meaning | Action |
|---|---|---|---|
| `OpenJDK 64-Bit Server VM warning: Ignoring option --illegal-access=permit; support was removed in 17.0` ✅[^r16] | start-up | the option is obsolete and does nothing ✅[^javaman][^jep403] | remove it; add the `--add-opens` the failures name |
| `WARNING: Unknown module: java.bse specified to --add-opens` ✅[^r17] | start-up | a misspelled module; the JVM still starts and the opening is missing | fix the value |
| `WARNING: package java.lan not in java.base` ✅[^r18] | start-up | a misspelled package | fix the value |
| `NOTE: Picked up JDK_JAVA_OPTIONS: --add-opens java.base/java.lang=ALL-UNNAMED` ✅[^r19] | start-up | the launcher prepended the variable's content to its arguments ✅[^javaman] | none; it confirms the option arrived |
| `WARNING: A terminally deprecated method in sun.misc.Unsafe has been called`, then `WARNING: sun.misc.Unsafe::allocateMemory has been called by <class> (<location>)`, `WARNING: Please consider reporting this to the maintainers of <class>`, `WARNING: sun.misc.Unsafe::<method> will be removed in a future release` ✅[^u02] | first call of any memory-access method, also `objectFieldOffset`; once per run ✅[^u02][^u03][^jep498] | default `--sun-misc-unsafe-memory-access=warn` since JDK 24 ✅[^jep498][^javaman] | report or upgrade the named class's library; `=allow` hides it, `=debug` prints every call with a stack trace ✅[^u04][^u05] |
| `WARNING: Final field f in p.C has been [mutated/unreflected for mutation] by class … in module N (…)`, `WARNING: Use --enable-final-field-mutation=N to avoid a warning`, `WARNING: Mutating final fields will be blocked in a future release unless final field mutation is enabled` | JDK 26 only, not run; at most one per module ✅[^jep500] | final-field mutation by deep reflection; on 25 the same mutation printed nothing ✅[^r13] | JDK 26: `--enable-final-field-mutation=<module>`, or find callers with `--illegal-final-field-mutation=debug` or the JFR event `jdk.FinalFieldMutation` ✅[^jep500] |

### 3. Where an opening or export can be declared

| Place | Form | Target modules | Applies when | Source |
|---|---|---|---|---|
| `module-info.java` of the target module | `opens P;`, `opens P to T;`, `open module M { }`; `exports P;` | any, named in the declaration | always; needs the target module's source | ✅[^jls7][^m3][^m4] |
| `java` command line | `--add-opens M/P=T(,T)*`, `--add-exports M/P=T(,T)*` | a module name or `ALL-UNNAMED` | that JVM | ✅[^javaman][^r03][^m5] |
| `JDK_JAVA_OPTIONS` environment variable | the same options, space-separated | same | every `java` launch that sees the variable | ✅[^javaman][^r19] |
| Main-JAR manifest | `Add-Opens: M/P M2/P2`, `Add-Exports: …` | `ALL-UNNAMED` only | only `java -jar app.jar`; ignored with `java -cp app.jar Main` | ✅[^jarspec][^r20][^r21] |
| `javac` | `--add-exports M/P=T` | same | compile time | ✅[^javacman][^r10] |

## Lookup notes
- `getDeclaredField` and `Class.forName` succeed whatever the module rules; the error comes at `setAccessible`, `get`, `set` or `invoke`. ✅[^r01][^m1]
- `trySetAccessible()` returns `false` where `setAccessible(true)` would throw; it never grants more. ✅[^ao][^r01][^r03]
- `sun.misc.Unsafe` itself is reachable: `setAccessible` on `Unsafe.theUnsafe` worked with no flag and no warning, because `jdk.unsupported` keeps `sun.misc` open. Only the memory-access methods warn. ✅[^u01][^jep403] `Unsafe.addressSize()` is an exception seen in the lab: JEP 471 lists it among the memory-access methods ✅[^jep471], yet it printed no warning on Temurin 25.0.5.1 ✅[^u01].
- `jdeps --jdk-internals` lists compiled references (`jdk.internal.misc.VM`, `sun.misc.Unsafe`) but not reflection by name; tests on the new JDK find the rest. ✅[^j1]
- Setting a final instance field worked on 25, but code that read a constant final field kept the compiled value (`42` by reflection, `1` in code). ✅[^r13][^field]

## Takeaways
- Read the verb in the message before adding a flag: `opens` needs `--add-opens`, `export` needs only `--add-exports`, and the module after `to` is the target to write. [rule-candidate]
- Use `=ALL-UNNAMED` only for class-path code; a modular caller needs its own module name. [rule-candidate]
- Put `Add-Opens` in the manifest only when the service starts with `java -jar`; otherwise use the command line or `JDK_JAVA_OPTIONS`.
- Treat every `--add-opens` added during an upgrade as a debt on the library that needs it, and grep start-up logs for `Unknown module`, `not in` and `sun.misc.Unsafe`.

## Verification status
- Verified: 61 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [JEP 403: Strongly Encapsulate JDK Internals](https://openjdk.org/jeps/403) — OpenJDK, JDK 17, read 2026-12-04. Backs: `--illegal-access` obsolete; `sun.misc` open in `jdk.unsupported`. [^jep403]
- [JEP 471: Deprecate the Memory-Access Methods in sun.misc.Unsafe for Removal](https://openjdk.org/jeps/471) — OpenJDK, JDK 23, read 2026-12-04. Backs: `addressSize` is on the list of memory-access methods. [^jep471]
- [JEP 498: Warn upon Use of Memory-Access Methods in sun.misc.Unsafe](https://openjdk.org/jeps/498) — OpenJDK, JDK 24, read 2026-12-04. Backs: default `warn`, one warning per run. [^jep498]
- [JEP 500: Prepare to Make Final Mean Final](https://openjdk.org/jeps/500) — OpenJDK, delivered in JDK 26, read 2026-12-04. Backs: the JDK 26 warning text, options and JFR event. [^jep500]
- [AccessibleObject](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/AccessibleObject.html) — Oracle, Java SE 25 API, read 2026-12-04. Backs: when `setAccessible` succeeds; non-modifiable finals; `trySetAccessible`. [^ao]
- [Field](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/Field.html) — Oracle, Java SE 25 API, read 2026-12-04. Backs: `Field.set` on final fields. [^field]
- [MethodHandles](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/invoke/MethodHandles.html) — Oracle, Java SE 25 API, read 2026-12-04. Backs: `privateLookupIn` needs an open package. [^mh]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: `--add-opens`, `--add-exports`, `--sun-misc-unsafe-memory-access`, obsolete `--illegal-access`, `JDK_JAVA_OPTIONS`. [^javaman]
- [The javac Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: `javac --add-exports`. [^javacman]
- [JAR File Specification](https://docs.oracle.com/en/java/javase/25/docs/specs/jar/jar.html) — Oracle, JDK 25, read 2026-12-04. Backs: `Add-Opens`, `Add-Exports`, only with `java -jar`. [^jarspec]
- [JLS Chapter 7: Packages and Modules](https://docs.oracle.com/javase/specs/jls/se25/html/jls-7.html) — Oracle, Java SE 25 Edition, read 2026-12-04. Backs: `exports`, `opens`, open modules. [^jls7]
- [Lab README](../../research/java/reflection-limits-2026-12-04/README.md) — `research/java/reflection-limits-2026-12-04/`, `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-04.
- [out/r01-string-default.txt](../../research/java/reflection-limits-2026-12-04/out/r01-string-default.txt) — lines 4–8. [^r01]
- [out/r03-string-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r03-string-add-opens.txt) — lines 6–8. [^r03]
- [out/r04-string-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r04-string-add-exports.txt) — line 7. [^r04]
- [out/r06-internal-default.txt](../../research/java/reflection-limits-2026-12-04/out/r06-internal-default.txt) — lines 5–6. [^r06]
- [out/r07-internal-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r07-internal-add-exports.txt) — lines 5–6. [^r07]
- [out/r08-internal-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r08-internal-add-opens.txt) — lines 5–6. [^r08]
- [out/r09-direct-javac-default.txt](../../research/java/reflection-limits-2026-12-04/out/r09-direct-javac-default.txt) — lines 3–8. [^r09]
- [out/r10-direct-javac-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r10-direct-javac-add-exports.txt) — line 3. [^r10]
- [out/r11-direct-run-default.txt](../../research/java/reflection-limits-2026-12-04/out/r11-direct-run-default.txt) — lines 3–5. [^r11]
- [out/r12-direct-run-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r12-direct-run-add-exports.txt) — line 3. [^r12]
- [out/r13-own-classes.txt](../../research/java/reflection-limits-2026-12-04/out/r13-own-classes.txt) — lines 6–8; no `WARNING` line. [^r13]
- [out/r14-lookup-default.txt](../../research/java/reflection-limits-2026-12-04/out/r14-lookup-default.txt) — lines 5–6. [^r14]
- [out/r15-lookup-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r15-lookup-add-opens.txt) — lines 5–6. [^r15]
- [out/r16-illegal-access-permit.txt](../../research/java/reflection-limits-2026-12-04/out/r16-illegal-access-permit.txt) — line 3. [^r16]
- [out/r17-add-opens-unknown-module.txt](../../research/java/reflection-limits-2026-12-04/out/r17-add-opens-unknown-module.txt) — line 3. [^r17]
- [out/r18-add-opens-unknown-package.txt](../../research/java/reflection-limits-2026-12-04/out/r18-add-opens-unknown-package.txt) — line 3. [^r18]
- [out/r19-jdk-java-options.txt](../../research/java/reflection-limits-2026-12-04/out/r19-jdk-java-options.txt) — lines 3, 7–9. [^r19]
- [out/r20-manifest-java-jar.txt](../../research/java/reflection-limits-2026-12-04/out/r20-manifest-java-jar.txt) — lines 6–8. [^r20]
- [out/r21-manifest-class-path.txt](../../research/java/reflection-limits-2026-12-04/out/r21-manifest-class-path.txt) — line 7. [^r21]
- [out/r22-final-option-illegal.txt](../../research/java/reflection-limits-2026-12-04/out/r22-final-option-illegal.txt) — lines 3–6. [^r22]
- [out/r23-final-option-enable.txt](../../research/java/reflection-limits-2026-12-04/out/r23-final-option-enable.txt) — lines 3–6. [^r23]
- [out/j1-jdeps-internals.txt](../../research/java/reflection-limits-2026-12-04/out/j1-jdeps-internals.txt) — lines 3–6. [^j1]
- [out/u01-unsafe-ref.txt](../../research/java/reflection-limits-2026-12-04/out/u01-unsafe-ref.txt) — lines 4–5. [^u01]
- [out/u02-unsafe-alloc-default.txt](../../research/java/reflection-limits-2026-12-04/out/u02-unsafe-alloc-default.txt) — lines 4–9. [^u02]
- [out/u03-unsafe-offset-default.txt](../../research/java/reflection-limits-2026-12-04/out/u03-unsafe-offset-default.txt) — lines 4–7. [^u03]
- [out/u04-unsafe-alloc-allow.txt](../../research/java/reflection-limits-2026-12-04/out/u04-unsafe-alloc-allow.txt) — lines 3–6. [^u04]
- [out/u05-unsafe-alloc-debug.txt](../../research/java/reflection-limits-2026-12-04/out/u05-unsafe-alloc-debug.txt) — lines 4–25. [^u05]
- [out/u06-unsafe-alloc-deny.txt](../../research/java/reflection-limits-2026-12-04/out/u06-unsafe-alloc-deny.txt) — lines 4–5. [^u06]
- [out/m1-closed.txt](../../research/java/reflection-limits-2026-12-04/out/m1-closed.txt) — lines 4–9. [^m1]
- [out/m3-opens-to-app.txt](../../research/java/reflection-limits-2026-12-04/out/m3-opens-to-app.txt) — lines 6–8. [^m3]
- [out/m4-open-module.txt](../../research/java/reflection-limits-2026-12-04/out/m4-open-module.txt) — lines 6–8. [^m4]
- [out/m5-closed-add-opens-app.txt](../../research/java/reflection-limits-2026-12-04/out/m5-closed-add-opens-app.txt) — lines 6–8. [^m5]
- [out/m6-closed-add-opens-unnamed.txt](../../research/java/reflection-limits-2026-12-04/out/m6-closed-add-opens-unnamed.txt) — line 6. [^m6]
- [out/m7-closed-add-exports-app.txt](../../research/java/reflection-limits-2026-12-04/out/m7-closed-add-exports-app.txt) — line 5. [^m7]
- [Reflection and strong encapsulation on JDK 25](reflection-and-strong-encapsulation.md) — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- [Reflection and strong encapsulation on JDK 25](reflection-and-strong-encapsulation.md): the cases behind every row.
- [JDK 25 launch options](jdk-25-launch-options.md): other options that stop, warn or are ignored on 25.
- [Upgrade a service from JDK 21 to 25](upgrade-service-jdk-21-to-25.md): where these fixes fit in an upgrade.
- [Java decision map](decision-map.md)

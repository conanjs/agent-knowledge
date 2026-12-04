---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "Strong encapsulation as in JDK 17 to 25; JDK 26 final-field warnings from JEP 500 only, not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/reflection-access-errors.md, on: 2026-12-04 }
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [reflection, modules, strong-encapsulation, add-opens, add-exports, methodhandles, unsafe, final-fields, jdk-25, upgrade]
---

# Reflection and strong encapsulation on JDK 25

## Summary
**TL;DR:** Since JDK 17, code on the class path cannot call `setAccessible(true)` on a private member of a `java.*` class: it gets `InaccessibleObjectException … module java.base does not "opens java.lang" to unnamed module`, and only `--add-opens` (on the command line, in `JDK_JAVA_OPTIONS`, or as `Add-Opens` in the manifest of a jar started with `java -jar`) changes that. `--add-exports` does not: it grants public members only. The same rules govern reflection between your own named modules through `exports`, `opens` and `open module`. On Temurin 25 the only reflection-related warning printed by default came from `sun.misc.Unsafe` memory-access methods; mutating a final field printed nothing on 25, and JDK 26 adds a warning for it. ✅[^r01][^r03][^r04][^u02][^r13][^jep500]

**Use this when:** a service moved to a newer JDK fails with `InaccessibleObjectException`, `IllegalAccessException` or `IllegalAccessError`; you must decide between `--add-opens` and `--add-exports`, or where to put them; a library prints `WARNING: A terminally deprecated method in sun.misc.Unsafe has been called`; or you design `module-info.java` for code that frameworks reflect on.

**Depth:** deep reflection into `java.lang.String` from the class path with no flag, `--add-opens`, `--add-exports`, the obsolete `--illegal-access`, misspelled values, `JDK_JAVA_OPTIONS` and the `Add-Opens` manifest attribute; a public method in a non-exported JDK package by reflection and by a compiled reference; `trySetAccessible` and `canAccess`; the application's own private, final, static final and record fields; two named modules with four `module-info` variants and three command-line options; `MethodHandles.privateLookupIn`; the `sun.misc.Unsafe` warning in its four modes; `jdeps --jdk-internals`. One run per case on Temurin 25 in a Linux container; every finding is an error text, a value or an exit code.

**Abbreviations.** JDK: Java Development Kit. JVM: Java Virtual Machine. JEP: JDK Enhancement Proposal. JLS: Java Language Specification. API: application programming interface. JAR: Java archive. JFR: JDK Flight Recorder.

**Terms.** *Deep reflection*: reflection that reaches non-public members, through `setAccessible(true)` or `MethodHandles.privateLookupIn`; for example, reading the private `byte[] value` inside a `String`. *Strong encapsulation*: the JDK refuses deep reflection into its own packages unless the start-up command opens them; for example, `java.lang` of module `java.base` is closed to all application code by default.

## 1. Mental model

**Analogy:** each module is an office building. `exports` puts a package's public rooms on the visitor map: anyone may walk into public rooms, but locked (private) doors stay locked. `opens` hands visitors a master key for that floor, which is what `setAccessible(true)` needs. `--add-opens` is a visitor pass written at the gate by whoever starts the JVM, without changing the building's own rules. The class path is one big building with no locks at all (the unnamed module), which is why code there can reflect freely on itself but not on the JDK's buildings.

**Artifact:** the failure and the fix, from the lab (`unnamed/ReflectLab.java`):

```java
Field f = String.class.getDeclaredField("value"); // works: looking up a member is not access
f.setAccessible(true);                             // throws on JDK 17+ without --add-opens
```

```
java.lang.reflect.InaccessibleObjectException: Unable to make field private final byte[] java.lang.String.value accessible: module java.base does not "opens java.lang" to unnamed module @2b2fa4f7
```

```sh
java --add-opens java.base/java.lang=ALL-UNNAMED -cp app ReflectLab   # setAccessible succeeds
```

✅[^r01][^r02][^r03] The text after `module java.base does not` names the exact package and the exact caller module; that is the `<module>/<package>=<caller>` triple `--add-opens` needs.

## 2. The rule: who may call `setAccessible(true)`

The Java SE 25 API lets a caller in class C enable access to a member of class D when any of these holds: C and D are in the same module; the member and D are public and D's package is exported to C's module; the member is `protected static`, D is public in an exported package and C is a subclass of D; or D's package is **open** to C's module. Every package of an unnamed or open module is open to all modules. ✅[^ao] The JLS says the same for modules: `exports` grants reflective access to public and protected types and members only, `opens` grants reflective access to all types and all their members, and an `open module` behaves as if every package were opened. ✅[^jls7]

Strong encapsulation is the JDK applying this rule to itself: from JDK 17, packages of `java.*` modules are not open, so non-public fields and methods of `java.*` APIs throw `InaccessibleObjectException`; JDK 9 to 16 had allowed that reflection with warnings. ✅[^migrate][^jep403] Exceptions: `sun.misc` and `sun.reflect`, which the `jdk.unsupported` module still exports and opens. ✅[^jep403][^migrate]

| JDK | Deep reflection into JDK internals from the class path | Source |
|---|---|---|
| 9 to 15 | allowed for packages that existed in JDK 8 (`--illegal-access=permit` default), first access warned | ✅[^migrate][^jep396] |
| 16 | denied by default (JEP 396); `--illegal-access=permit` still restored it | ✅[^jep396] |
| 17 to 25 | denied; `--illegal-access` ignored with a warning; only `--add-opens` or `Add-Opens` opens a package | ✅[^jep403][^javaman][^r16] |

## 3. JDK internals from the class path

| # | Case (caller on the class path, target `String.value`) | Result on Temurin 25 | File |
|---|---|---|---|
| 1 | `getDeclaredField("value")` | works: `private final byte[] java.lang.String.value` | ✅[^r01] |
| 2 | `canAccess`, `trySetAccessible`, no flag | `false`, `false` | ✅[^r01] |
| 3 | `setAccessible(true)`, no flag | `InaccessibleObjectException … module java.base does not "opens java.lang" to unnamed module @2b2fa4f7`; uncaught: stack trace from `AccessibleObject.checkCanSetAccessible`, exit 1 | ✅[^r01][^r02] |
| 4 | `f.get("hello")` after the failed `setAccessible` | `IllegalAccessException: class ReflectLab cannot access a member of class java.lang.String (in module java.base) with modifiers "private final"` | ✅[^r01] |
| 5 | `--add-opens java.base/java.lang=ALL-UNNAMED` | `trySetAccessible` true, `value.length=5`; the uncaught variant exits 0 | ✅[^r03][^r05] |
| 6 | `--add-exports java.base/java.lang=ALL-UNNAMED` | same as case 3 (`java.lang` is already exported; exporting is not opening) | ✅[^r04] |
| 7 | `--illegal-access=permit` | `OpenJDK 64-Bit Server VM warning: Ignoring option --illegal-access=permit; support was removed in 17.0`, then case 3 | ✅[^r16] |
| 8 | `--add-opens java.bse/java.lang=ALL-UNNAMED` (module misspelled) | `WARNING: Unknown module: java.bse specified to --add-opens`, then case 3; exit 0 | ✅[^r17] |
| 9 | `--add-opens java.base/java.lan=ALL-UNNAMED` (package misspelled) | `WARNING: package java.lan not in java.base`, then case 3 | ✅[^r18] |
| 10 | `JDK_JAVA_OPTIONS='--add-opens java.base/java.lang=ALL-UNNAMED'` | `NOTE: Picked up JDK_JAVA_OPTIONS: …` on standard error, then case 5 | ✅[^r19] |
| 11 | `Add-Opens: java.base/java.lang` in the manifest, `java -jar app.jar` | case 5 | ✅[^b2][^r20] |
| 12 | the same jar, `java -cp app.jar ReflectLab` | case 3: the attribute is ignored | ✅[^r21] |
| 13 | `String.class.getMethod("length").invoke("hello")` (public member, exported package) | `5` with no flag | ✅[^r01] |

The documentation behind cases 10 to 12: `JDK_JAVA_OPTIONS` is prepended to the launcher's arguments and the launcher prints a reminder when it is set ✅[^javaman]; `Add-Opens` is equivalent to `--add-opens <module>/<package>=ALL-UNNAMED` and is ignored for JAR files not run with `java -jar` ✅[^jarspec][^jep261]. Cases 8 and 9 matter in review: a typo in `--add-opens` is only a warning, and the service still starts, then fails at the first reflective call.

## 4. `--add-opens` versus `--add-exports`

| | `--add-exports M/P=T` | `--add-opens M/P=T` |
|---|---|---|
| Grants | public and protected types and members of package P to module T, at compile time (`javac`) and run time ✅[^javaman][^javacman][^jls7] | at run time, reflective access to every type and member of P ✅[^javaman][^jls7] |
| `javac` | documents `--add-exports` ✅[^javacman]; the lab's compile of a static reference to `jdk.internal.misc.VM` needed it ✅[^r09][^r10] | the `javac` manual has no entry for `--add-opens` ✅[^javacman]; reflection compiles without it, because it names its targets in strings ✅[^r01] |
| Manifest form (`java -jar` only) | `Add-Exports` ✅[^jarspec] | `Add-Opens` ✅[^jarspec] |

Lab cases with the non-exported package `jdk.internal.misc` (class `VM`, public method `isBooted()`):

| Case | No flag | `--add-exports java.base/jdk.internal.misc=ALL-UNNAMED` | `--add-opens java.base/jdk.internal.misc=ALL-UNNAMED` |
|---|---|---|---|
| `Class.forName("jdk.internal.misc.VM")` | works ✅[^r06] | works ✅[^r07] | works ✅[^r08] |
| `getMethod("isBooted").invoke(null)` | `IllegalAccessException: class ReflectLab cannot access class jdk.internal.misc.VM (in module java.base) because module java.base does not export jdk.internal.misc to unnamed module @2b2fa4f7` ✅[^r06] | `true` ✅[^r07] | `true` ✅[^r08] |
| `setAccessible(true)` on that public method | `InaccessibleObjectException: Unable to make public static boolean jdk.internal.misc.VM.isBooted() accessible: module java.base does not "exports jdk.internal.misc" to unnamed module @2b2fa4f7` ✅[^r06] | works ✅[^r07] | works ✅[^r08] |
| `javac` of `jdk.internal.misc.VM.isBooted()` written in source | `error: package jdk.internal.misc is not visible` / `(package jdk.internal.misc is declared in module java.base, which does not export it to the unnamed module)`, exit 1 ✅[^r09] | compiles ✅[^r10] | not run |
| Running that compiled class | `java.lang.IllegalAccessError: class DirectInternal (in unnamed module @0x2b2fa4f7) cannot access class jdk.internal.misc.VM (in module java.base) because module java.base does not export jdk.internal.misc to unnamed module @0x2b2fa4f7`, exit 1 ✅[^r11] | `isBooted() = true` ✅[^r12] | not run |

**Rule of thumb from the table:** the word in the message tells you the option. `does not export` / `does not "exports …"` → `--add-exports` is enough. `does not "opens …"` / `does not open` → only `--add-opens` helps (cases 3 and 6 of §3). A class compiled with `javac --add-exports` needs the same `--add-exports` at run time, or it fails with `IllegalAccessError`, an `Error` rather than an exception. ✅[^r11]

## 5. `trySetAccessible` and `canAccess`

`trySetAccessible()` does what `setAccessible(true)` does but returns `false` instead of throwing `InaccessibleObjectException`. ✅[^ao] It returned `false` without a flag and `true` with `--add-opens`, and `canAccess` returned `false` before either call in both runs. ✅[^r01][^r03] Use it where a library has a fallback (for example a slower public path), so the failure is a branch rather than a caught exception; it does not grant anything `setAccessible` would not.

## 6. The application's own classes, and final fields

Code on the class path is in one unnamed module, so module rules do not restrict reflection on its own classes. ✅[^ao] What still applies are the final-field rules of `Field.set`: write access to a final field needs a successful `setAccessible(true)`, a non-static field, and a declaring class that is neither hidden nor a record. ✅[^field][^ao]

| Field of the app's own class | Result (no flag) | File |
|---|---|---|
| `private String secret`, read from inside the same class | works, even without `setAccessible` (ordinary private access from the declaring class) | ✅[^r13] |
| `private final int finalInstance = 1`, `setAccessible(true)` + `setInt(o, 42)` | works: reflection reads `42`, but `o.finalInstance` in the code still reads `1` | ✅[^r13] |
| `private static final int STATIC_FINAL`, same calls | `IllegalAccessException: Can not set static final int field ReflectLab.STATIC_FINAL to (int)42` | ✅[^r13] |
| record component field `Point.x`, `setInt` | `IllegalAccessException: Can not set final int field ReflectLab$Point.x to (int)42`; reading it works | ✅[^r13] |
| any of these, warnings | none printed on 25 | ✅[^r13] |

The `1` vs `42` row is the pitfall the `Field.set` documentation warns about: setting a final field outside deserialization "may have unpredictable effects". ✅[^field] Here the field is a constant variable (final, initialized with a constant), so the JLS requires a reference to it to be resolved at compile time to its value ✅[^jls13], and `o.finalInstance` read `1` ✅[^r13]. Corrected on 2026-12-04: this said "`javac` compiled `o.finalInstance` as the literal `1`" with only the lab as source; the lab did not disassemble the class, so the compile-time resolution rests on the JLS rule.

**JDK 26 changes this (JEP 500, delivered in JDK 26, not run here).** Mutating a final field by deep reflection prints a warning by default, at most one per module: `WARNING: Final field f in p.C has been [mutated/unreflected for mutation] by class … in module N …`, `WARNING: Use --enable-final-field-mutation=N to avoid a warning`, `WARNING: Mutating final fields will be blocked in a future release unless final field mutation is enabled`. ✅[^jep500] New options: `--enable-final-field-mutation=<modules>` (also `Enable-Final-Field-Mutation: ALL-UNNAMED` in an executable JAR's manifest) and `--illegal-final-field-mutation=allow|warn|debug|deny`, with `warn` the JDK 26 default and `deny` planned as a later default; `--add-opens` alone does not silence the warning; the JFR event `jdk.FinalFieldMutation` records each mutation with a stack trace. ✅[^jep500] On Temurin 25 both options stop the JVM with `Unrecognized option: …` and exit 1, so a launch script shared by 25 and 26 cannot carry them. ✅[^r22][^r23]

## 7. Between named modules: `exports`, `opens`, `open module`

Module `lab.app` (`requires lab.lib`) reflects on `lab.lib.internal.Secret` (`private String token`, `public static hello()`), and on `java.lang.String`. ✅[^m1]

| `lab.lib` declaration, or option added to the closed one | public `hello()` by reflection | private `token`: `setAccessible` + `get` | `trySetAccessible` | `privateLookupIn` + `findVarHandle` | `String.value` from `lab.app` | File |
|---|---|---|---|---|---|---|
| `module lab.lib { }` | `IllegalAccessException … module lab.lib does not export lab.lib.internal to module lab.app` | `InaccessibleObjectException … module lab.lib does not "opens lab.lib.internal" to module lab.app` | `false` | `IllegalAccessException: module lab.lib does not open lab.lib.internal to module lab.app` | `… module java.base does not "opens java.lang" to module lab.app` | ✅[^m1] |
| `exports lab.lib.internal;` | works | fails as above | `false` | fails as above | fails | ✅[^m2] |
| `opens lab.lib.internal to lab.app;` | works | works | `true` | works | fails | ✅[^m3] |
| `open module lab.lib { }` | works | works | `true` | works | fails | ✅[^m4] |
| closed + `--add-opens lab.lib/lab.lib.internal=lab.app` | works | works | `true` | works | fails | ✅[^m5] |
| closed + `--add-opens lab.lib/lab.lib.internal=ALL-UNNAMED` | fails | fails | `false` | fails | fails | ✅[^m6] |
| closed + `--add-exports lab.lib/lab.lib.internal=lab.app` | works | fails | `false` | fails | fails | ✅[^m7] |
| closed + `--add-opens java.base/java.lang=lab.app` | fails | fails | `false` | fails | works | ✅[^m8] |

What the matrix adds to §3:
- **The target of an option is the caller's module.** `=ALL-UNNAMED` opens a package to class-path code only; a caller in a named module needs its own name after `=`. ✅[^m6][^m8]
- **`opens` implies run-time access to public members too**, so an opened but not exported package still served `hello()`. ✅[^m3][^jls7]
- **A qualified `opens … to lab.app` compiled with `warning: [module] module not found: lab.app`** when `lab.lib` was compiled alone; it worked at run time. ✅[^b3]
- `Class.forName` and `getDeclaredField` succeeded in every row: the checks happen when access is enabled or used, not when a member is looked up. ✅[^m1][^r01]

## 8. `MethodHandles.privateLookupIn`

`privateLookupIn(target, lookup())` returns a lookup with private access to `target`. The caller lookup needs full privilege (the `MODULE` and `PRIVATE` modes), and when caller module M1 differs from target module M2, M1 must read M2 and M2 must open the target's package to M1; otherwise it throws `IllegalAccessException`. ✅[^mh] It is the method-handle equivalent of `setAccessible`, with the same open-package requirement:

| Target | No flag | `--add-opens java.base/java.lang=ALL-UNNAMED` |
|---|---|---|
| the app's own class (same unnamed module) | works, `findVarHandle` reads the private field ✅[^r14] | works ✅[^r15] |
| `String` | `IllegalAccessException: module java.base does not open java.lang to unnamed module @2b2fa4f7` ✅[^r14] | works, `value.length=5` ✅[^r15] |
| `String`, plain `MethodHandles.lookup().findVarHandle` (no `privateLookupIn`) | `IllegalAccessException: member is private: java.lang.String.value/[B/getField, from class ReflectLab (unnamed module …)` ✅[^r14] | the same ✅[^r15] |

Between named modules it followed the `opens` column of §7 exactly. ✅[^m1][^m3][^m5] A library that switched from `setAccessible` to `privateLookupIn` therefore needs the same `--add-opens`.

## 9. Warnings JDK 25 prints by default

| Trigger | Printed on Temurin 25 with no option | Options | Since |
|---|---|---|---|
| Deep reflection into JDK internals | no warning: it throws (§3) ✅[^r01] | `--add-opens` | throws since 17 (JEP 403) ✅[^jep403] |
| `--illegal-access=<any>` | `OpenJDK 64-Bit Server VM warning: Ignoring option --illegal-access=permit; support was removed in 17.0` ✅[^r16] | remove the option; the `java` manual lists it as obsolete ✅[^javaman] | 17 |
| A memory-access method of `sun.misc.Unsafe` (`allocateMemory`, `objectFieldOffset` …), first call only | four lines (below) ✅[^u02][^u03] | `--sun-misc-unsafe-memory-access=allow` silent, `debug` a line and stack trace per call, `deny` throws `UnsupportedOperationException: allocateMemory` ✅[^u04][^u05][^u06][^javaman] | warn by default since 24 (JEP 498); deprecated in 23 (JEP 471) ✅[^jep498][^jep471] |
| Getting `Unsafe.theUnsafe` by `setAccessible`, or `Unsafe.addressSize()` | nothing ✅[^u01] | — | `sun.misc` stays open ✅[^jep403]. JEP 471 lists `addressSize()` among the off-heap memory-access methods ✅[^jep471], and `javac` flagged it `[removal]` ✅[^b1], yet Temurin 25.0.5.1 printed no warning for it: the default warning did not fire for every method on JEP 471's list (observed for this one method; the lab's label "not a memory-access method" disagrees with JEP 471) ✅[^u01] |
| Mutating a final instance field by reflection | nothing ✅[^r13] | JDK 26: `--enable-final-field-mutation`, `--illegal-final-field-mutation` (unrecognized on 25 ✅[^r22][^r23]) | warns from 26 (JEP 500) ✅[^jep500] |
| A misspelled `--add-opens` module or package | `WARNING: Unknown module: … specified to --add-opens` / `WARNING: package … not in …` ✅[^r17][^r18] | fix the value | — |
| `JDK_JAVA_OPTIONS` set | `NOTE: Picked up JDK_JAVA_OPTIONS: …` ✅[^r19] | — | — |

The `Unsafe` warning, once per run (the second `allocateMemory` call printed nothing): ✅[^u02]

```
WARNING: A terminally deprecated method in sun.misc.Unsafe has been called
WARNING: sun.misc.Unsafe::allocateMemory has been called by ReflectLab (file:/lab/cache/build/unnamed/)
WARNING: Please consider reporting this to the maintainers of class ReflectLab
WARNING: sun.misc.Unsafe::allocateMemory will be removed in a future release
```

JEP 498 plans `deny` as the default in JDK 26 or later. ✅[^jep498] The same warning on Windows and Linux, and its side-by-side with JDK 21, is in [upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md) §4.5.

## 10. Finding the code that needs a flag

- **`jdeps --jdk-internals` sees compiled references only.** It listed `DirectInternal -> jdk.internal.misc.VM` and `ReflectLab -> sun.misc.Unsafe`, and nothing for the reflection on `String.value` or `jdk.internal.misc.VM`, which name their targets in strings. ✅[^j1] Running the test suite on the new JDK is what finds reflective access.
- **The stack trace names the caller.** The frame below `java.lang.reflect.Field.setAccessible` is the code that needs the opening (here `ReflectLab.main`). ✅[^r02] With many libraries, that frame's package tells which dependency to upgrade before adding a flag.
- **`--sun-misc-unsafe-memory-access=debug`** prints a stack trace for every memory-access call, not only the first. ✅[^u05][^jep498]
- **`javac` warns at compile time** for `sun.misc.Unsafe`: 11 warnings in the lab, `Unsafe is internal proprietary API and may be removed in a future release` and `[removal] allocateMemory(long) in Unsafe has been deprecated and marked for removal`. ✅[^b1]

## 11. Trade-offs, pitfalls & misconceptions

- **"`--add-exports` is the lighter `--add-opens`."** Only for public members. For `setAccessible` on anything private, exports change nothing (§3 case 6, §7 row 7). ✅[^r04][^m7]
- **`=ALL-UNNAMED` for a modular service.** It does not reach a caller in a named module (§7 row 6). ✅[^m6]
- **Manifest `Add-Opens` with a launcher that uses `-cp`.** Many container images start `java -cp app.jar:lib/* Main`; then the attribute is ignored and the service fails exactly as without it. ✅[^r21][^jarspec]
- **A typo in `--add-opens` starts the JVM.** Only a `WARNING:` line shows it; grep start-up logs for `Unknown module` and `not in`. ✅[^r17][^r18]
- **`--add-opens` and the AOT cache.** With `--add-opens` or `--add-exports` on the command line, the JVM by default warns and ignores an AOT cache (JEP 483) ✅[^jep483]; see [add an AOT cache](add-aot-cache-to-a-service.md). Each `--add-opens` added during an upgrade is one more reason to fix the library instead.
- **Setting a final field "works" but the code may not see it** (§6, constant inlining); from JDK 26 it also warns. ✅[^r13][^jep500]
- **Every opening weakens a guarantee.** JEP 261 says `--add-exports` and `--add-opens` "must be used with great care": they give code access to internals the module's author chose to hide. ✅[^jep261] Prefer, in order: a library version that no longer needs it; a public API; a narrow `--add-opens <module>/<package>=<caller>`; never a list copied from another project.

## References
- [JEP 403: Strongly Encapsulate JDK Internals](https://openjdk.org/jeps/403) — OpenJDK, JDK 17, read 2026-12-04. Backs: §2 strong encapsulation from 17, `sun.misc`/`sun.reflect` exported and open in `jdk.unsupported`, `--illegal-access` obsolete; §9. [^jep403]
- [JEP 396: Strongly Encapsulate JDK Internals by Default](https://openjdk.org/jeps/396) — OpenJDK, JDK 16, read 2026-12-04. Backs: §2 table, the JDK 16 default and `--illegal-access=permit`. [^jep396]
- [JEP 261: Module System](https://openjdk.org/jeps/261) — OpenJDK, JDK 9, read 2026-12-04. Backs: §3 `Add-Opens` attribute equals `--add-opens …=ALL-UNNAMED`; §11 "must be used with great care". [^jep261]
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483) — OpenJDK, JDK 24, read 2026-12-04. Backs: §11 `--add-exports` and `--add-opens` must not be used with an AOT cache; HotSpot warns and ignores the cache. [^jep483]
- [JEP 471: Deprecate the Memory-Access Methods in sun.misc.Unsafe for Removal](https://openjdk.org/jeps/471) — OpenJDK, JDK 23, read 2026-12-04. Backs: §9 deprecation in 23, `objectFieldOffset` and `addressSize` among the memory-access methods. [^jep471]
- [JEP 498: Warn upon Use of Memory-Access Methods in sun.misc.Unsafe](https://openjdk.org/jeps/498) — OpenJDK, JDK 24, read 2026-12-04. Backs: §9 default `warn` from 24, one warning per run, `debug` per call, `deny` default in 26 or later. [^jep498]
- [JEP 500: Prepare to Make Final Mean Final](https://openjdk.org/jeps/500) — OpenJDK, delivered in JDK 26 (page status "Closed / Delivered", Release 26), read 2026-12-04. Backs: §6 and §9 the JDK 26 warning text, options, defaults and JFR event. [^jep500]
- [AccessibleObject](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/AccessibleObject.html) — Oracle, Java SE 25 API, read 2026-12-04. Backs: §2 the `setAccessible` conditions; §5 `trySetAccessible`; §6 non-modifiable finals. [^ao]
- [Field](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/Field.html) — Oracle, Java SE 25 API, read 2026-12-04. Backs: §6 `Field.set` rules for final fields and "unpredictable effects". [^field]
- [MethodHandles](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/invoke/MethodHandles.html) — Oracle, Java SE 25 API, read 2026-12-04. Backs: §8 `privateLookupIn` conditions. [^mh]
- [The java Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: §2 `--illegal-access` under Obsolete Java Options; §3 `JDK_JAVA_OPTIONS`; §4 `--add-exports`, `--add-opens`; §9 `--sun-misc-unsafe-memory-access` values and default `warn`. [^javaman]
- [The javac Command](https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html) — Oracle, JDK 25 Tool Specifications, read 2026-12-04. Backs: §4 `javac --add-exports`. [^javacman]
- [JAR File Specification](https://docs.oracle.com/en/java/javase/25/docs/specs/jar/jar.html) — Oracle, JDK 25, read 2026-12-04. Backs: §3, §4, §11 `Add-Exports` and `Add-Opens`, ignored unless run with `java -jar`. [^jarspec]
- [JLS Chapter 13: Binary Compatibility](https://docs.oracle.com/javase/specs/jls/se25/html/jls-13.html) — Oracle, Java SE 25 Edition, read 2026-12-04. Backs: §6 a reference to a constant variable is resolved at compile time to its value (§13.1). [^jls13]
- [JLS Chapter 7: Packages and Modules](https://docs.oracle.com/javase/specs/jls/se25/html/jls-7.html) — Oracle, Java SE 25 Edition, read 2026-12-04. Backs: §2 and §4 reflective access granted by `exports`, `opens` and open modules; §7. [^jls7]
- [Migrating From JDK 8 to Later JDK Releases](https://docs.oracle.com/en/java/javase/25/migrate/migrating-jdk-8-later-jdk-releases.html) — Oracle, JDK 25 Migration Guide, read 2026-12-04. Backs: §2 "Strong Encapsulation in the JDK": JDK 9 to 16 warned, 17 and later throw `InaccessibleObjectException`, `sun.misc` and `sun.reflect` not encapsulated. [^migrate]
- [Lab README](../../research/java/reflection-limits-2026-12-04/README.md) — `research/java/reflection-limits-2026-12-04/`: `unnamed/`, `modular/`, `run.sh`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2, `out/00-java-version.txt` line 2), 2026-12-04.
- [out/b1-build-unnamed.txt](../../research/java/reflection-limits-2026-12-04/out/b1-build-unnamed.txt) — lines 3 and 12 (the two warning texts), 36 (`11 warnings`). [^b1]
- [out/r01-string-default.txt](../../research/java/reflection-limits-2026-12-04/out/r01-string-default.txt) — lines 3–9: module, `getDeclaredField`, `canAccess`, `trySetAccessible`, the `InaccessibleObjectException` (line 7), `IllegalAccessException` (line 8), public `length` (line 9). [^r01]
- [out/r02-uncaught-default.txt](../../research/java/reflection-limits-2026-12-04/out/r02-uncaught-default.txt) — lines 4–11: uncaught exception, stack trace, `exit=1`. [^r02]
- [out/r03-string-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r03-string-add-opens.txt) — lines 5–8: `canAccess` false, `trySetAccessible` true, `value.length=5`. [^r03]
- [out/r04-string-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r04-string-add-exports.txt) — lines 6–7: `--add-exports` leaves the exception. [^r04]
- [out/r05-uncaught-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r05-uncaught-add-opens.txt) — lines 4–5: `exit=0`. [^r05]
- [out/r06-internal-default.txt](../../research/java/reflection-limits-2026-12-04/out/r06-internal-default.txt) — lines 4–6. [^r06]
- [out/r07-internal-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r07-internal-add-exports.txt) — lines 5–6. [^r07]
- [out/r08-internal-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r08-internal-add-opens.txt) — lines 5–6. [^r08]
- [out/r09-direct-javac-default.txt](../../research/java/reflection-limits-2026-12-04/out/r09-direct-javac-default.txt) — lines 3–8: `javac` error, `exit=1`. [^r09]
- [out/r10-direct-javac-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r10-direct-javac-add-exports.txt) — line 3: `exit=0`. [^r10]
- [out/r11-direct-run-default.txt](../../research/java/reflection-limits-2026-12-04/out/r11-direct-run-default.txt) — lines 3–5: `IllegalAccessError`, `exit=1`. [^r11]
- [out/r12-direct-run-add-exports.txt](../../research/java/reflection-limits-2026-12-04/out/r12-direct-run-add-exports.txt) — line 3. [^r12]
- [out/r13-own-classes.txt](../../research/java/reflection-limits-2026-12-04/out/r13-own-classes.txt) — lines 3–10: own private field (4–5), final instance field `42` vs `1` (6), static final (7), record (8–9), no `WARNING` line in the file. [^r13]
- [out/r14-lookup-default.txt](../../research/java/reflection-limits-2026-12-04/out/r14-lookup-default.txt) — lines 4–6. [^r14]
- [out/r15-lookup-add-opens.txt](../../research/java/reflection-limits-2026-12-04/out/r15-lookup-add-opens.txt) — lines 4–6. [^r15]
- [out/r16-illegal-access-permit.txt](../../research/java/reflection-limits-2026-12-04/out/r16-illegal-access-permit.txt) — line 3 (warning), line 8 (exception). [^r16]
- [out/r17-add-opens-unknown-module.txt](../../research/java/reflection-limits-2026-12-04/out/r17-add-opens-unknown-module.txt) — lines 3, 8, 11. [^r17]
- [out/r18-add-opens-unknown-package.txt](../../research/java/reflection-limits-2026-12-04/out/r18-add-opens-unknown-package.txt) — lines 3, 8. [^r18]
- [out/r19-jdk-java-options.txt](../../research/java/reflection-limits-2026-12-04/out/r19-jdk-java-options.txt) — lines 3, 7–9. [^r19]
- [out/b2-build-jar.txt](../../research/java/reflection-limits-2026-12-04/out/b2-build-jar.txt) — lines 3–6: the manifest. [^b2]
- [out/r20-manifest-java-jar.txt](../../research/java/reflection-limits-2026-12-04/out/r20-manifest-java-jar.txt) — lines 6–8. [^r20]
- [out/r21-manifest-class-path.txt](../../research/java/reflection-limits-2026-12-04/out/r21-manifest-class-path.txt) — lines 6–7. [^r21]
- [out/r22-final-option-illegal.txt](../../research/java/reflection-limits-2026-12-04/out/r22-final-option-illegal.txt) — lines 3–6: `Unrecognized option`, `exit=1`. [^r22]
- [out/r23-final-option-enable.txt](../../research/java/reflection-limits-2026-12-04/out/r23-final-option-enable.txt) — lines 3–6. [^r23]
- [out/j1-jdeps-internals.txt](../../research/java/reflection-limits-2026-12-04/out/j1-jdeps-internals.txt) — lines 3–6. [^j1]
- [out/u01-unsafe-ref.txt](../../research/java/reflection-limits-2026-12-04/out/u01-unsafe-ref.txt) — lines 4–5, no `WARNING` line. [^u01]
- [out/u02-unsafe-alloc-default.txt](../../research/java/reflection-limits-2026-12-04/out/u02-unsafe-alloc-default.txt) — lines 4–7 (the warning), 8–9 (both calls, one warning). [^u02]
- [out/u03-unsafe-offset-default.txt](../../research/java/reflection-limits-2026-12-04/out/u03-unsafe-offset-default.txt) — lines 4–8. [^u03]
- [out/u04-unsafe-alloc-allow.txt](../../research/java/reflection-limits-2026-12-04/out/u04-unsafe-alloc-allow.txt) — lines 3–6, no `WARNING` line. [^u04]
- [out/u05-unsafe-alloc-debug.txt](../../research/java/reflection-limits-2026-12-04/out/u05-unsafe-alloc-debug.txt) — lines 4, 9, 15, 20: one warning per call. [^u05]
- [out/u06-unsafe-alloc-deny.txt](../../research/java/reflection-limits-2026-12-04/out/u06-unsafe-alloc-deny.txt) — lines 4–5. [^u06]
- [out/b3-build-module-opens-to-app.txt](../../research/java/reflection-limits-2026-12-04/out/b3-build-module-opens-to-app.txt) — lines 7–11: the `module not found` warning, then `built`. [^b3]
- [out/m1-closed.txt](../../research/java/reflection-limits-2026-12-04/out/m1-closed.txt) — lines 3–9. [^m1]
- [out/m2-exports.txt](../../research/java/reflection-limits-2026-12-04/out/m2-exports.txt) — lines 5–9. [^m2]
- [out/m3-opens-to-app.txt](../../research/java/reflection-limits-2026-12-04/out/m3-opens-to-app.txt) — lines 4–9. [^m3]
- [out/m4-open-module.txt](../../research/java/reflection-limits-2026-12-04/out/m4-open-module.txt) — lines 4–9. [^m4]
- [out/m5-closed-add-opens-app.txt](../../research/java/reflection-limits-2026-12-04/out/m5-closed-add-opens-app.txt) — lines 5–9. [^m5]
- [out/m6-closed-add-opens-unnamed.txt](../../research/java/reflection-limits-2026-12-04/out/m6-closed-add-opens-unnamed.txt) — lines 5–9. [^m6]
- [out/m7-closed-add-exports-app.txt](../../research/java/reflection-limits-2026-12-04/out/m7-closed-add-exports-app.txt) — lines 5–9. [^m7]
- [out/m8-java-lang-to-app.txt](../../research/java/reflection-limits-2026-12-04/out/m8-java-lang-to-app.txt) — lines 5–9. [^m8]

## Related
- [Reflection access errors on JDK 25](reflection-access-errors.md): the lookup table synthesized from this dive.
- [Upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md): the `Unsafe` and JNI warnings side by side with JDK 21.
- [Modules and jlink](modules-and-jlink.md): module graphs and runtime images.
- [Java decision map](decision-map.md): where this branch sits.

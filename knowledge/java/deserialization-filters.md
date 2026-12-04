---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "java.io.ObjectInputFilter API of JDK 17 to 25 (filter factories arrived in JDK 17)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/configure-deserialization-filters.md, on: 2026-12-04 }
tags: [security, serialization, deserialization, objectinputfilter, jdk.serialFilter, allow-list, jdk-25]
---

# Deserialization filters: ObjectInputFilter and jdk.serialFilter

## Summary
**TL;DR:** Reading Java serialization data creates objects of whatever classes the bytes name, and runs their `readObject` code, before your code sees the result. A deserialization filter checks each class, array length, graph depth, reference count and byte count first, and turns a `REJECTED` decision into `InvalidClassException: filter status: REJECTED`. The lab showed the trap that matters most: a class that no pattern matches is **undecided**, and undecided classes are read, so an allow-list must end with `!*` or be wrapped in `rejectUndecidedClass`. ✅[^cfg][^ois][^l05]

**Use this when:** a service reads `ObjectInputStream` data that a client, a queue, a cache or a file could have written; when reviewing a `jdk.serialFilter` value or a filter factory; or when a read fails with `filter status: REJECTED`.

**Depth:** pattern syntax and its first-match rule; the four resource limits, each with a crafted stream that trips it; the JVM-wide filter (system and Security property) and the per-stream filter; filter factories and a composition pitfall; invalid values and calls made too late; the `java.io.serialization` log. One lab on Temurin 25 in a Linux container, 15 cases.

**Abbreviations.** JDK: Java Development Kit. JVM: Java Virtual Machine. JEP: JDK Enhancement Proposal. API: application programming interface. RCE: remote code execution. RMI: Remote Method Invocation.

## 1. The problem in one run

**Analogy:** deserializing is a delivery where the box decides what gets built in your kitchen. The filter is a doorman with a guest list (class patterns) and a capacity sign (limits) who checks each guest *before* they walk in.

JEP 415 states the risk plainly: the bytes decide which objects are created, their field values and the references between them, and a crafted stream can make code in arbitrary classes run. ✅[^jep415] The lab's `com.other.Gadget` stands in for such a class: its `readObject` prints a line. With no filter, reading its 87-byte stream printed `SIDE EFFECT: Gadget.readObject ran with command=touch /tmp/pwned` and returned the object. ✅[^l03] The side effect happens inside `readObject()`, so a cast or a type check after the read comes too late.

## 2. Where a filter can come from

| Source | How it is set | Scope | Lab |
|---|---|---|---|
| `-Djdk.serialFilter=<patterns>` | `java` command line | every `ObjectInputStream` in the JVM | `04`, `05`, `10` |
| `jdk.serialFilter` Security property | `$JAVA_HOME/conf/security/java.security` | every application run with that JDK; the system property wins over it | not run |
| `ObjectInputFilter.Config.setSerialFilter(f)` | code, only when neither property is set | JVM-wide | not run |
| `in.setObjectInputFilter(f)` | code, per stream, once, before the first read | one stream | `06` to `09` |
| Filter factory: `-Djdk.serialFilterFactory=<class>`, the Security property, or `Config.setSerialFilterFactory` | exactly once, before any stream is created | chooses the filter for every stream | `11`, `11b`, `13` |

✅[^pat][^cfg][^ois]

Two rules from the `Config` API decide many bugs: `System.setProperty("jdk.serialFilter", …)` at run time does **not** set the filter, because the property is read once when the `Config` class initializes; and an invalid property value makes every later attempt to get the filter, set it or create an `ObjectInputStream` throw `IllegalStateException`, so no deserialization is possible. ✅[^cfg] The lab's `-Djdk.serialFilter=maxdepth=abc` logged `SEVERE: Error configuring filter: java.lang.NumberFormatException: For input string: "abc"` and stopped with `java.lang.IllegalStateException: Invalid jdk.serialFilter: For input string: "abc"`, exit 1. ✅[^l12]

## 3. How a pattern filter decides

`Config.createFilter` and `jdk.serialFilter` share one syntax. ✅[^cfg][^pat]

1. Patterns are separated by `;`, and white space is part of the pattern.
2. `name=value` sets a limit: `maxdepth`, `maxrefs`, `maxbytes`, `maxarray`. Limits are checked first, wherever they appear; a repeated limit keeps its last value. Any exceeded limit gives `REJECTED`.
3. The class name (from `Class.getName()`) is then matched left to right; the **first** matching pattern decides. A pattern starting with `!` rejects, any other allows.
4. Match forms: `*` (every class), `pkg.*` (the package), `pkg.**` (the package and its subpackages), `prefix*`, an exact name, and `module/pattern` to match the class's module name as well.
5. For an array, the **element type** is matched, whatever the number of dimensions.
6. If no limit is exceeded and no pattern matches, the result is `UNDECIDED`.

What the stream does with each status: `REJECTED`, `null` or a runtime exception from the filter makes the active `readObject` throw `InvalidClassException`; anything else, `UNDECIDED` included, lets reading continue. ✅[^ois] The `ObjectInputFilter` API says it directly: deserialization accepts a class when the filter returns `UNDECIDED`. ✅[^oif]

### 3.1 The lab: allow-list with and without `!*`

| Case | Filter | Order record | Gadget | File |
|---|---|---|---|---|
| JVM-wide allow-list | `-Djdk.serialFilter=com.example.*;!*` | `OK com.example.DeserLab$Order` | `java.io.InvalidClassException: filter status: REJECTED`, no side effect | ✅[^l04] |
| Allow-list without the closing `!*` | `-Djdk.serialFilter=com.example.*` | — | `SIDE EFFECT: Gadget.readObject ran…`, then `OK com.other.Gadget` | ✅[^l05] |
| Per-stream allow-list | `setObjectInputFilter(createFilter("com.example.*;!*"))` | `filter -> ALLOWED class=com.example.DeserLab$Order` | `filter -> REJECTED class=com.other.Gadget arrayLength=-1 depth=1 refs=1 bytes=66` | ✅[^l06] |

The Oracle guide states the same rule in prose: a class that matches no pattern is allowed, so an allow-list must end with `!*`. ✅[^pat]

The record has a `String` field, yet the per-stream filter was called once for the whole record (`stream filter calls=1`): strings are treated like primitives and do not reach the filter. ✅[^l06][^ois]

## 4. Resource limits, each tripped by a crafted stream

Each limit ran as a per-stream filter with no class patterns, so every class was `UNDECIDED` and only the limit could reject. ✅[^l07][^l08][^l09]

| Limit | Stream | Too small | Large enough | What the filter saw |
|---|---|---|---|---|
| `maxarray=1000` | one `int[100000]` (400,027 bytes) | `REJECTED` at `class=[I arrayLength=100000` | `maxarray=100000`: `OK [I` | First call for the array class (`arrayLength=-1`), second for the length ✅[^l07] |
| `maxdepth=10` | a chain of 50 `Node` objects (378 bytes) | `REJECTED` at `depth=11 refs=12` after 11 calls | `maxdepth=60`: `OK`, 50 calls | Depth counts nested `readObject` calls, starting at 1 ✅[^l08][^ois] |
| `maxrefs=100` | `Order[200]` (3,613 bytes) | `REJECTED` at `refs=102` | `maxrefs=1000`: `OK`, 202 calls | References count every object and back-reference already read ✅[^l09][^ois] |
| `maxbytes=1000` | the same | `REJECTED` at `bytes=1003` | `maxbytes=100000`: `OK` | Bytes consumed so far; the API calls the count implementation dependent ✅[^l09][^ois] |

The limits work JVM-wide too: `-Djdk.serialFilter=maxdepth=10;maxarray=1000` rejected the 50-node chain. ✅[^l10]

**Primitive arrays slip past `!*`.** `maxarray=100000;!*` read the `int[100000]`: both calls returned `UNDECIDED`, because the element type `int` is primitive and no class pattern matches a primitive. ✅[^l07] That is harmless for the class check (an `int[]` runs no code), but only `maxarray` bounds its size. `rejectUndecidedClass` keeps this case `UNDECIDED` on purpose: its rules return `UNDECIDED` when an array's base component type is primitive. ✅[^oif]

## 5. Filter factories (JDK 17)

**Why they exist.** JEP 290 (JDK 9) gave one static JVM-wide filter. One filter for a whole process is too coarse when libraries and the application read different kinds of streams, so JEP 415 added a JVM-wide **filter factory**: a `BinaryOperator<ObjectInputFilter>` that picks the filter for each stream. ✅[^jep415]

**When it runs.** The factory is called twice per stream that sets its own filter:

| Call | `current` argument | `requested` argument | Lab line |
|---|---|---|---|
| `new ObjectInputStream(…)` | `null` | the static JVM-wide filter | `MergeFactory.apply(current=null, requested=maxdepth=10)` |
| `in.setObjectInputFilter(f)` | what the first call returned | `f` | `MergeFactory.apply(current=maxdepth=10, requested=…Lambda…)` |

✅[^cfg][^ois][^l11]

Once a filter is set, the factory must not return `null`, so filtering cannot be switched off by accident. The factory can be set exactly once, and `setSerialFilterFactory` must run before any `ObjectInputStream` exists; one set by property cannot be replaced from code. ✅[^cfg]

**The lab's factory** keeps the JVM-wide filter at construction and, when a stream filter arrives, returns `rejectUndecidedClass(merge(requested, current))`. `merge` returns `REJECTED` if either filter rejects, `ALLOWED` if either allows, and `UNDECIDED` otherwise; `rejectUndecidedClass` turns `UNDECIDED` for a non-array class into `REJECTED`. ✅[^oif] With `-Djdk.serialFilter=maxdepth=10` and a stream filter of `com.example.*` (no `!*`):

| Stream | Result | Why |
|---|---|---|
| gadget | `InvalidClassException: filter status: REJECTED` | undecided by both, then rejected ✅[^l11] |
| 50-node chain | `REJECTED` | the JVM-wide depth limit still applies ✅[^l11] |
| order | `OK com.example.DeserLab$Order` | allowed by the stream filter ✅[^l11] |

### 5.1 Pitfall: wrapping a limits-only filter

`EagerFactory` differs in one place: it also wraps the JVM-wide filter in `rejectUndecidedClass` when the stream is constructed. The JVM-wide filter `maxdepth=10` decides no class, so the wrapped filter rejects every class, and `merge` then returns `REJECTED` even for the order that the stream filter allowed: `filter -> ALLOWED class=com.example.DeserLab$Order`, then `RESULT order.ser: java.io.InvalidClassException: filter status: REJECTED`. ✅[^l11b] Apply `rejectUndecidedClass` once, to the final composed filter.

## 6. Calls made too late

| Call | Message | Rule |
|---|---|---|
| `setObjectInputFilter` after `readObject` | `IllegalStateException: filter can not be set after an object has been read` ✅[^l13] | Once only, before reading any object ✅[^ois] |
| `Config.setSerialFilterFactory` after a stream was created | `IllegalStateException: Cannot replace filter factory: java.io.ObjectInputFilter$Config$BuiltinFilterFactory` ✅[^l13] | Only before any `ObjectInputStream` exists ✅[^cfg] |

## 7. Seeing decisions in the log

Filter actions go to the `java.io.serialization` logger: level `FINE` logs rejections, `FINEST` logs every result. ✅[^log] With `java.io.serialization.level = FINE` and a `ConsoleHandler` at `FINEST` (`logging.properties` in the lab), the run printed `FINE: Creating deserialization filter from com.example.*;!*` and `FINE: ObjectInputFilter REJECTED: class com.other.Gadget, array length: -1, nRefs: 1, depth: 1, bytes: 66, ex: n/a`. ✅[^l14] The Oracle guide edits `$JDK_HOME/conf/logging.properties`; the lab pointed `-Djava.util.logging.config.file` at its own file instead, which left the JDK unchanged. ✅[^log][^l14]

## 8. What patterns cannot do

A pattern filter cannot allow different array sizes per class, cannot match by supertype or interface, and keeps no state between classes; it is called for interfaces named in the stream, not for interfaces that the read classes implement. ✅[^pat] A custom `ObjectInputFilter` (a lambda over `FilterInfo`) is ordinary code called for each check with the `Class` (`serialClass()`) and the array length (`arrayLength()`) ✅[^oif], so it can set a size per class, test a supertype on the `Class` object, and keep state in its own fields: the first three. The lab did not run a custom filter. (Corrected on 2026-12-04: this sentence shared the ✅[^pat] of the sentence before, but the pattern-filter guide does not say it; it now rests on the `ObjectInputFilter` API.)

## 9. Checklist for a review

1. Is there any `ObjectInputStream` over data from outside the process? If not, nothing here applies.
2. Is there a filter, set before the first `readObject`? A JVM-wide one via `-Djdk.serialFilter`, or a per-stream one?
3. Does the class list end with `!*`, or is the composed filter wrapped in `rejectUndecidedClass`? Without either, unknown classes are read (§3.1).
4. Are `maxarray`, `maxdepth`, `maxrefs` and `maxbytes` set? `!*` does not bound primitive arrays (§4).
5. Does a factory, if any, apply `rejectUndecidedClass` only once, to the final filter (§5.1)?
6. Does a run with `java.io.serialization` at `FINE` show the rejections expected (§7)?

The full steps, with commands and checks, are in [configure deserialization filters](configure-deserialization-filters.md).

## References
- [Creating Pattern-Based Filters](https://docs.oracle.com/en/java/javase/25/core/creating-pattern-based-filters.html) — Oracle, Java SE 25 Core Libraries. Backs: §2 system vs Security property; §3 syntax and the `!*` rule; §8 limitations. [^pat]
- [Logging Filter Actions](https://docs.oracle.com/en/java/javase/25/core/logging-filter-actions.html) — Oracle, Java SE 25 Core Libraries. Backs: §7 logger name and levels. [^log]
- [ObjectInputFilter](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.html) — Oracle, Java SE 25 API. Backs: §3 undecided classes are accepted; §4 primitive arrays stay undecided; §5 `merge` and `rejectUndecidedClass`. [^oif]
- [ObjectInputFilter.Config](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.Config.html) — Oracle, Java SE 25 API. Backs: §2 property rules, `System.setProperty`, invalid values; §3 `createFilter` rules; §5 factory set once, not null, when called; §6. [^cfg]
- [ObjectInputStream](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputStream.html) — Oracle, Java SE 25 API. Backs: §3 what each status does, strings not filtered; §4 depth and reference counting; §5 factory calls; §6 `setObjectInputFilter` once. [^ois]
- [JEP 415: Context-Specific Deserialization Filters](https://openjdk.org/jeps/415) — OpenJDK, JDK 17. Backs: §1 the risk; §5 why factories exist. [^jep415]
- [Lab README](../../research/java/deserialization-filters-2026-12-04/README.md) — `research/java/deserialization-filters-2026-12-04/`: `DeserLab.java`, `Gadget.java`, `run.sh`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), Docker Desktop 29.9.2 linux/amd64, 2026-12-04.
- [out/03-nofilter.txt](../../research/java/deserialization-filters-2026-12-04/out/03-nofilter.txt) — no filter. Backs: §1. [^l03]
- [out/04-jvm-allowlist.txt](../../research/java/deserialization-filters-2026-12-04/out/04-jvm-allowlist.txt) — JVM-wide `com.example.*;!*`. Backs: §3.1. [^l04]
- [out/05-jvm-no-bang.txt](../../research/java/deserialization-filters-2026-12-04/out/05-jvm-no-bang.txt) — `com.example.*` without `!*`. Backs: Summary, §3.1. [^l05]
- [out/06-stream-allowlist.txt](../../research/java/deserialization-filters-2026-12-04/out/06-stream-allowlist.txt) — per-stream allow-list. Backs: §3.1. [^l06]
- [out/07-maxarray.txt](../../research/java/deserialization-filters-2026-12-04/out/07-maxarray.txt) — `maxarray`. Backs: §4. [^l07]
- [out/08-maxdepth.txt](../../research/java/deserialization-filters-2026-12-04/out/08-maxdepth.txt) — `maxdepth`. Backs: §4. [^l08]
- [out/09-maxrefs-maxbytes.txt](../../research/java/deserialization-filters-2026-12-04/out/09-maxrefs-maxbytes.txt) — `maxrefs`, `maxbytes`. Backs: §4. [^l09]
- [out/10-jvm-limits.txt](../../research/java/deserialization-filters-2026-12-04/out/10-jvm-limits.txt) — JVM-wide limits. Backs: §4. [^l10]
- [out/11-factory.txt](../../research/java/deserialization-filters-2026-12-04/out/11-factory.txt) — `MergeFactory`. Backs: §5. [^l11]
- [out/11b-eager-factory.txt](../../research/java/deserialization-filters-2026-12-04/out/11b-eager-factory.txt) — `EagerFactory`. Backs: §5.1. [^l11b]
- [out/12-invalid-pattern.txt](../../research/java/deserialization-filters-2026-12-04/out/12-invalid-pattern.txt) — `maxdepth=abc`. Backs: §2. [^l12]
- [out/13-late-calls.txt](../../research/java/deserialization-filters-2026-12-04/out/13-late-calls.txt) — setters called too late. Backs: §6. [^l13]
- [out/14-logging.txt](../../research/java/deserialization-filters-2026-12-04/out/14-logging.txt) — logger at `FINE`. Backs: §7. [^l14]

## Related
- [Configure deserialization filters](configure-deserialization-filters.md): the how-to derived from this dive.
- [Troubleshooting leaks and hangs](troubleshooting-leaks-and-hangs.md): heap tools, when a large stream is the suspect.
- [JDK 25 launch options](jdk-25-launch-options.md): other `-D` and `-XX` options a service's launch script carries.

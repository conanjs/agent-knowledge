---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "java.io.ObjectInputFilter API of JDK 17 to 25"]
last-updated: 2026-12-04
last-verified: 2026-12-04
derived-from: [java/deserialization-filters.md]
tags: [security, serialization, deserialization, objectinputfilter, jdk.serialFilter, allow-list]
---

# Configure deserialization filters for a Java service

## Summary
**TL;DR:** Give every `ObjectInputStream` that reads outside data an allow-list that ends with `!*`, plus `maxarray`, `maxdepth`, `maxrefs` and `maxbytes` limits, set before the first read. Then prove it with one stream of an unlisted class: the read must fail with `java.io.InvalidClassException: filter status: REJECTED`, and the `java.io.serialization` log must show the rejection. ✅[^cfg][^l04][^l14]

**Use this when:** a service, worker or tool calls `readObject` on bytes from a client, a queue, a cache or a file, and no filter is set yet, or the one that is set has not been tested.

**Not this doc:** why each rule holds, with every lab case and the factory pitfall → [the deep dive](deserialization-filters.md).

## Goal & prerequisites
**End state:** classes outside your list are rejected before their `readObject` runs, oversized or overly deep graphs are rejected, and a log line shows each rejection.

**Needs:** JDK 17 or later for filter factories and for `ObjectInputFilter.merge` and `rejectUndecidedClass`, used in step 4 and in Troubleshooting ✅[^oif] (JDK 9 for the rest; corrected on 2026-12-04: this said "JDK 17 or later for filter factories (JDK 9 for the rest)", but both methods are "Since 17" in the API); the list of classes and packages your streams legitimately carry; and a test stream that contains one class outside that list. ✅[^jep415]

**Abbreviations.** JDK: Java Development Kit. JVM: Java Virtual Machine. JEP: JDK Enhancement Proposal.

**Analogy:** a doorman with a guest list and a capacity sign. Guests not on the list are turned away, and so is a group that is too big, before anyone enters.

## Steps
1. **Write the allow-list.** Name your packages with `pkg.*` (one package) or `pkg.**` (with subpackages), then add `!*` last. Put the limits first; they are checked first anyway. ✅[^pat][^cfg]
   ```text
   maxarray=100000;maxdepth=20;maxrefs=1000;maxbytes=500000;com.example.*;!*
   ```
   The values here are examples; pick them from the largest legitimate stream you see. Without `!*`, a class that no pattern matches is undecided and is read: the lab's gadget class ran its `readObject` under `com.example.*` alone. ✅[^oif][^l05]
2. **Set it JVM-wide** on the `java` command, where the whole service should follow one list:
   ```sh
   java '-Djdk.serialFilter=maxarray=100000;maxdepth=20;maxrefs=1000;maxbytes=500000;com.example.*;!*' -jar app.jar
   ```
   Quote it: `;` and `*` are special to the shell. The system property wins over the `jdk.serialFilter` Security property in `conf/security/java.security`. Setting it later with `System.setProperty` has no effect. ✅[^pat][^cfg]
3. **Or set it per stream**, where one code path reads a known shape, before the first `readObject`:
   ```java
   var in = new ObjectInputStream(input);
   in.setObjectInputFilter(ObjectInputFilter.Config.createFilter(
       "maxarray=100000;maxdepth=20;maxrefs=1000;maxbytes=500000;com.example.*;!*"));
   Object value = in.readObject();
   ```
   `setObjectInputFilter` may be called once, and only before any object is read. ✅[^ois][^l13]
4. **If you need both, use a filter factory** (JDK 17). The factory receives `(null, JVM-wide filter)` when a stream is built and `(current, stream filter)` when a stream sets its own. Apply `rejectUndecidedClass` once, to the composed filter:
   ```java
   public ObjectInputFilter apply(ObjectInputFilter current, ObjectInputFilter requested) {
       if (current == null) return requested;
       return ObjectInputFilter.rejectUndecidedClass(ObjectInputFilter.merge(requested, current));
   }
   ```
   Register it with `-Djdk.serialFilterFactory=<class name>`, or call `Config.setSerialFilterFactory` before any `ObjectInputStream` is created; it can be set only once. ✅[^cfg][^l11]
5. **Turn on the log** for the test run: `java.io.serialization.level = FINE` logs rejections, `FINEST` every decision. The logger needs a handler at that level, for example `java.util.logging.ConsoleHandler.level = FINEST`, in a file passed with `-Djava.util.logging.config.file=<file>`. ✅[^log][^l14]

## Verify
| Check | Command or input | Expected |
|---|---|---|
| The filter is active | `ObjectInputFilter.Config.getSerialFilter()` printed at start-up | your pattern string, for example `JVM-wide filter: com.example.*;!*` ✅[^l04] |
| A listed class still reads | a stream of one of your classes | the object, for example `OK com.example.DeserLab$Order` ✅[^l04] |
| An unlisted class is rejected | a stream of a serializable class outside the list | `java.io.InvalidClassException: filter status: REJECTED`, and that class's `readObject` side effect does not appear ✅[^l04] |
| The log shows it | the same run with the logger at `FINE` | `FINE: ObjectInputFilter REJECTED: class com.other.Gadget, array length: -1, nRefs: 1, depth: 1, bytes: 66, ex: n/a` ✅[^l14] |
| Limits bite | a stream with an array longer than `maxarray`, or nesting deeper than `maxdepth` | `REJECTED`; in the lab at `arrayLength=100000` for `maxarray=1000`, and at `depth=11` for `maxdepth=10` ✅[^l07][^l08] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| An unlisted class is read | The list has no `!*`, so the class is undecided, and undecided classes are accepted ✅[^oif][^l05] | End the list with `!*`, or wrap the composed filter in `rejectUndecidedClass` |
| A listed class fails with `filter status: REJECTED` | A limit is too low, or a factory wrapped a limits-only filter in `rejectUndecidedClass` before merging ✅[^l11b] | Read the `FINE` log line for depth, references and bytes; apply `rejectUndecidedClass` only to the final filter |
| `IllegalStateException: Invalid jdk.serialFilter: …` at the first get or set of the filter or the first new `ObjectInputStream` (in the lab, from `Config.getSerialFilter`), exit 1 (corrected on 2026-12-04: this said "at the first stream") | The property value does not parse, for example `maxdepth=abc`; then no deserialization is possible ✅[^cfg][^l12] | Fix the value; check it once with `Config.createFilter` in a test |
| `IllegalStateException: filter can not be set after an object has been read` | `setObjectInputFilter` was called after `readObject` ✅[^l13] | Set the filter right after constructing the stream |
| `IllegalStateException: Cannot replace filter factory` | `setSerialFilterFactory` ran after a stream existed, or a second time ✅[^cfg][^l13] | Set it once, at start-up, or use `-Djdk.serialFilterFactory` |
| A large `int[]` passes despite `!*` | Class patterns match the element type, and a primitive element type stays undecided ✅[^l07][^oif] | Set `maxarray` |
| The filter seems to ignore `String` fields | Strings are treated like primitives and are not filtered ✅[^ois] | Nothing to fix; bound size with `maxbytes` |

## Rollback
Remove `-Djdk.serialFilter` (or the `setObjectInputFilter` call) and restart. This removes the protection as well, so roll back only to a corrected list. A filter factory set by property cannot be replaced from code, only by changing the command line. ✅[^cfg]

## Takeaways
- Every `ObjectInputStream` over outside data gets a filter before its first read. [rule-candidate]
- An allow-list ends with `!*`, or the composed filter is wrapped in `rejectUndecidedClass` exactly once. [rule-candidate]
- Set `maxarray`, `maxdepth`, `maxrefs` and `maxbytes`; the class list does not bound primitive arrays.
- Test the filter with one rejected stream and the `java.io.serialization` log, not by reading the configuration.

## Verification status
- Verified: 22 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [Creating Pattern-Based Filters](https://docs.oracle.com/en/java/javase/25/core/creating-pattern-based-filters.html) — Oracle, Java SE 25 Core Libraries. Backs: Steps 1–2. [^pat]
- [Logging Filter Actions](https://docs.oracle.com/en/java/javase/25/core/logging-filter-actions.html) — Oracle, Java SE 25 Core Libraries. Backs: Step 5. [^log]
- [ObjectInputFilter](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.html) — Oracle, Java SE 25 API. Backs: undecided classes are accepted; primitive arrays stay undecided. [^oif]
- [ObjectInputFilter.Config](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.Config.html) — Oracle, Java SE 25 API. Backs: pattern rules, property rules, factory rules, Rollback. [^cfg]
- [ObjectInputStream](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputStream.html) — Oracle, Java SE 25 API. Backs: Step 3; strings not filtered. [^ois]
- [JEP 415: Context-Specific Deserialization Filters](https://openjdk.org/jeps/415) — OpenJDK, JDK 17. Backs: factories need JDK 17. [^jep415]
- [out/04-jvm-allowlist.txt](../../research/java/deserialization-filters-2026-12-04/out/04-jvm-allowlist.txt) — Temurin 25.0.5.1+2 in `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec`, 2026-12-04. Backs: Verify rows 1–3. [^l04]
- [out/05-jvm-no-bang.txt](../../research/java/deserialization-filters-2026-12-04/out/05-jvm-no-bang.txt) — the same image. Backs: Step 1, Troubleshooting row 1. [^l05]
- [out/07-maxarray.txt](../../research/java/deserialization-filters-2026-12-04/out/07-maxarray.txt) — the same image. Backs: Verify limits, primitive arrays. [^l07]
- [out/08-maxdepth.txt](../../research/java/deserialization-filters-2026-12-04/out/08-maxdepth.txt) — the same image. Backs: Verify limits. [^l08]
- [out/11-factory.txt](../../research/java/deserialization-filters-2026-12-04/out/11-factory.txt) — the same image. Backs: Step 4. [^l11]
- [out/11b-eager-factory.txt](../../research/java/deserialization-filters-2026-12-04/out/11b-eager-factory.txt) — the same image. Backs: Troubleshooting row 2. [^l11b]
- [out/12-invalid-pattern.txt](../../research/java/deserialization-filters-2026-12-04/out/12-invalid-pattern.txt) — the same image. Backs: Troubleshooting row 3. [^l12]
- [out/13-late-calls.txt](../../research/java/deserialization-filters-2026-12-04/out/13-late-calls.txt) — the same image. Backs: Step 3, Troubleshooting rows 4–5. [^l13]
- [out/14-logging.txt](../../research/java/deserialization-filters-2026-12-04/out/14-logging.txt) — the same image. Backs: Step 5, Verify row 4. [^l14]
- `knowledge/java/deserialization-filters.md` — the deep dive this doc was synthesized from.

## Related
- [Deserialization filters: ObjectInputFilter and jdk.serialFilter](deserialization-filters.md): every case, the factory pitfall and the limits table.
- [JDK 25 launch options](jdk-25-launch-options.md): other options in a service's launch script.

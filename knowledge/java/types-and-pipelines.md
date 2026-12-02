---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Java SE 21 without preview features", "Lab: Eclipse Temurin 21.0.13+9, Linux arm64"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-01 }
tags: [sealed-types, pattern-matching, generics, optional, collections, iterators, streams, unicode, files]
---

# Java types, collections and stream pipelines that reject wrong states

## Summary
**TL;DR:** Two questions decide a method signature: which values may callers pass, and what may the receiver do with them? `sealed` types close the set of results, wildcards separate a source you read from a destination you write, and a stream describes a computation over a source it does not own. Fail-fast iterators are a debugging aid, not a guarantee: removing the second-to-last element inside a for-each loop skipped an element without any exception. ✅[^switch][^types][^stream][^arraylist]

**Use this when:** replacing overlapping status flags, writing a method that takes or returns collections, editing a collection while looping over it, or reading a file line by line.

**Depth:** closed result types and exhaustive `switch`, bounded wildcards, eager vs lazy `Optional` fallbacks, order and duplicates, iterator modification, file streams and their lifetime, stream side effects and reductions, UTF-16 units vs code points; each with a run on Java 21.

## 1. Let the compiler find the forgotten branch

"Accepted with an id" and "rejected with a reason" are two different forms, like two paper forms with different fields. A class with `boolean ok`, `Long id` and `String reason` can also express `ok=true, id=null`, which means nothing. Model the two forms as `sealed interface Decision` with `record Accept(long id)` and `record Reject(String reason)`. If `reason` must not be `null`, `Reject`'s constructor still has to check it. ✅[^switch][^record]

```java
static String label(Decision d) {
    return switch (d) {
        case Accept(long id) -> "id:" + id;
        case Reject(String reason) -> "reason:" + reason;
    };
}
```

On Java 21, without preview flags, `Accept(7)` gives `id:7` and `Reject("closed")` gives `reason:closed`. When a new permitted subtype is added and this consumer is recompiled, the `switch` must cover it; an unconditional `default` would hide the gap. A `null` input does not become a `Reject`: check inputs or add `case null` if null is a legal branch. Do not seal a hierarchy that other teams must extend. ✅[^switch][^lab] `case Accept(long id)` is a record pattern; record patterns (JEP 440) and pattern matching for `switch` (JEP 441) are both final in Java 21 and need no preview flag. ✅[^changes]

## 2. Generics are a two-way contract

`List<Integer>` is not a `List<Number>`: if it were, a holder of the `List<Number>` could add `0.5` to a list that promises only integers. In `<T> void append(List<? extends T> from, List<? super T> to)`, the left list supplies `T` and the right list accepts `T`. Run: `from=[1,2]`, `to=ArrayList<Number>([0.5])` gives `[0.5, 1, 2]`. `? extends T` does **not** mean immutable; it limits what may be written through that reference. `? super T` does not promise that every element read is a `T`. ✅[^types][^gen][^super][^lab]

| What the method promises | How to keep the promise | Counter-example |
|---|---|---|
| Zero or one result | Return `Optional<T>`; use `orElseGet(supplier)` when the fallback is expensive | `orElse(compute())` runs `compute()` before `orElse` is even called. Run: with a present value `7`, the eager form called the fallback once and the lazy form did not. ✅[^optional][^lab] |
| A list in the caller's order, duplicates included | Keep the input `List`; use a map only for lookup; do not use `HashMap` iteration order for output | `["B","A","B"]` differs from `["B","A"]`; switch to a set only when the contract asks for de-duplication. `HashMap` makes no ordering promise. ✅[^list][^hash] |
| One value per key | Choose the duplicate policy: first wins, last wins, group, or reject | A `Map<Id,String>` cannot express two reasons for one id; use `Map<Id,List<Reason>>` when that is legal. ✅[^map] |

## 3. Changing a list while iterating over it

`ArrayList` iterators are *fail-fast*: a structural change not made through the iterator should make the next `next()` call (or the iterator's own `remove()`) throw `ConcurrentModificationException`; `hasNext()` does not check. The API states this is best effort and must not be relied on for correctness. ✅[^arraylist][^review]

| Run on `["a","b","c"]` inside `for (String s : list)` | Result |
|---|---|
| `list.remove("a")` when `s` is `"a"` | `ConcurrentModificationException` on the next step |
| `list.remove("b")` when `s` is `"b"` | **No exception.** The loop ends after visiting `a`, `b`; `c` is never visited; the list is `[a, c]` |
| `list.removeIf(s -> s.equals("b"))` instead of a loop | `[a, c]`, no exception |

The second row is why "no exception" does not mean "correct": in the JDK 21 source, `hasNext()` is just `cursor != size` and the modification check runs in `next()` (and in the iterator's own `remove()` and `forEachRemaining()`), never in `hasNext()`; after removing the second-to-last element the cursor equals the new size, so the loop ends before any check. Use `removeIf`, `Iterator.remove()`, or build a new list. ✅[^arraylist][^src][^review][^async]

## 4. From bytes in a file to the returned value

Lab input, UTF-8, one entry per line: `["ready","","ready","done"]`. The file owns the bytes; `Files.lines` opens a reader; `filter` drops blank lines; `distinct` keeps the first occurrence on an ordered stream; `toList` collects. Result: **`["ready","done"]`**. Close the stream with `try`-with-resources because it holds the file open, including when a later step throws. Returning the stream from inside that `try` hands the caller a pipeline whose source is already closed. ✅[^files][^stream][^lab]

```java
try (var lines = Files.lines(path, StandardCharsets.UTF_8)) {
    return lines.filter(s -> !s.isBlank()).distinct().toList();
}
```

`filter` is an intermediate operation and does nothing until a terminal operation such as `toList()` runs. Laziness does not bound memory: `toList` keeps every result and `distinct` remembers every value seen. To ask "is there a `ready` line?", use `anyMatch`, which can stop early. Do not put required work, such as writing an invoice, in `peek`: the implementation may skip it when it does not affect the result. A parallel reduction needs an associative operation with a true identity; subtraction fails because `(8-3)-2 ≠ 8-(3-2)`. ✅[^stream][^streamapi]

**Pick the unit for "length":** `"A🚀".length()` is **3** UTF-16 code units, but the string has **2** code points (run on Java 21). For a byte limit on the wire, encode and count bytes. For "characters a reader sees", even code points can mislead because of combining marks. Fix the unit at the API boundary and test with the same unit. ✅[^string][^lab]

## References
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441) — OpenJDK, 2023. Backs: exhaustiveness, `null`, final in Java 21. [^switch]
- [Java Language Changes, Java SE 21](https://docs.oracle.com/en/java/javase/21/language/java-language-changes.html) — Oracle, Java SE 21. Backs: record patterns (JEP 440) and pattern matching for `switch` (JEP 441) permanent in 21, usable without preview features. [^changes]
- [Record](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Record.html) — Oracle, Java SE 21. Backs: validation in constructors. [^record]
- [JLS Chapter 4: Types, Values, and Variables](https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html) — Oracle, 2023. Backs: parameterised types and wildcards. [^types]
- [Generic Methods](https://docs.oracle.com/javase/tutorial/extra/generics/methods.html) — Oracle Java Tutorials (JDK 8 era). Backs: `? extends T` source wildcard; the example was recompiled on Java 21. [^gen]
- [More Fun with Wildcards](https://docs.oracle.com/javase/tutorial/extra/generics/morefun.html) — Oracle Java Tutorials (JDK 8 era). Backs: `? super T` lower-bounded (destination) wildcard. [^super]
- [Optional](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html) — Oracle, Java SE 21. Backs: `orElse` vs `orElseGet`. [^optional]
- [List](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html) — Oracle, Java SE 21. Backs: order and duplicates. [^list]
- [Map](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) — Oracle, Java SE 21. Backs: one mapping per key. [^map]
- [HashMap](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/HashMap.html) — Oracle, Java SE 21. Backs: no ordering guarantee. [^hash]
- [ArrayList](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html) — Oracle, Java SE 21. Backs: fail-fast iterators are best effort. [^arraylist]
- [ArrayList.java in jdk21u](https://github.com/openjdk/jdk21u/blob/master/src/java.base/share/classes/java/util/ArrayList.java) — OpenJDK, JDK 21 update source. Backs: `hasNext()` compares cursor and size; `checkForComodification` runs in `next()`. [^src]
- [Files](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Files.html) — Oracle, Java SE 21. Backs: `lines`, charset, closing. [^files]
- [java.util.stream](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html) — Oracle, Java SE 21. Backs: laziness, side effects, reductions. [^stream]
- [Stream](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html) — Oracle, Java SE 21. Backs: `distinct`, `anyMatch`, `peek`, `toList`. [^streamapi]
- [String](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html) — Oracle, Java SE 21. Backs: UTF-16 code units vs code points. [^string]
- [LanguageLab.java](../../research/java/service-practices/LanguageLab.java) — sealed switch, wildcards, `Optional`, UTF-16, file stream. [^lab]
- [AsyncLab.java](../../research/java/service-practices/AsyncLab.java) — iterator modification cases. [^async]
- Review re-run, 2026-12-01 — `javap -c -p 'java.util.ArrayList$Itr'` in `eclipse-temurin:21-jdk` 21.0.13+9: `checkForComodification` is called from `next()`, `remove()` and `forEachRemaining(...)`; `hasNext()` only compares `cursor` with `ArrayList.size`. Backs: where the modification check runs. [^review]

## Related
- [Value contracts and errors](values-and-errors.md)
- [Pagination in Java code](pagination-in-java.md)

---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Java SE 21", "Lab: Eclipse Temurin 21.0.13+9, Linux arm64"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-01 }
tags: [api-design, records, immutability, equality, bigdecimal, clock, exceptions, try-with-resources]
---

# Java value contracts: who may change a value, and when two values are equal

## Summary
**TL;DR:** Pick a type by what callers may assume about it. A `record` fixes its **references**, not the objects they point to, and two numerically equal `BigDecimal`s can still be different map keys. Changing a field that takes part in `equals` while the object sits in a `HashSet` leaves the set's behaviour unspecified; in the lab run the set lost it. ✅[^record][^decimal][^set][^async]

**Use this when:** designing request or domain objects, choosing map keys, handling money, testing expiry times, or deciding what a caller sees when both the work and the cleanup fail.

**Depth:** ownership of collections inside records, canonicalising decimal values, mutable keys, boxed-integer identity, injectable clocks, primary and suppressed exceptions; each with a run on Java 21.

## 1. A value object from the moment it crosses the constructor

A record holding a `List` is like a receipt holding a shop's **address**, not a photocopy of its ledger: `final` stops the field from pointing at another list, but anyone still holding the same list can add a line tomorrow. The record's generated accessor returns that same component value. ✅[^record]

```java
record AmountWithLabels(BigDecimal amount, List<String> labels) {
    AmountWithLabels {
        amount = amount.setScale(2, RoundingMode.UNNECESSARY);
        if (amount.signum() < 0) throw new IllegalArgumentException("negative amount");
        labels = List.copyOf(labels);
    }
}
```

Four decisions belong to **this example's** business rules: accept `2` and `2.0` as `2.00`, reject any value that cannot be kept exactly at two decimals, reject negative amounts, and reject `null` labels. The compact constructor normalises the parameters before they become fields: the fields are assigned from the parameters after its body completes. ✅[^compact][^decimal]

Run on Java 21 with the lab's `Order(labels, amount)` record, which applies the same checks (labels first, with an explicit null check on `amount`): the caller adds `"edited"` to its source list after construction, and the record still holds only `"new"`. Then a `StringBuilder("A")` is placed in a list, the list is copied with `List.copyOf`, and the original builder gets `"B"` appended: the copy shows `"AB"`. `List.copyOf` copies the list structure, not its elements. ✅[^list][^lab]

| What the contract needs | Choose | Case that breaks the naive choice |
|---|---|---|
| An ordered snapshot that never changes, of immutable elements | `List.copyOf(input)` at the boundary | Not if `null` is a legal element (it throws). Mutable elements stay mutable. ✅[^list] |
| A reader that must see the owner's later changes | `Collections.unmodifiableList(source)` | It is a read-only **view** of the same storage: when the source changes, the view changes. ✅[^collections] |
| An object used as a hash key | Fields used by `equals` and `hashCode` must not change while it is a key ✅[^map] | Equal objects must have equal hash codes; equal hash codes do not prove equality. ✅[^object] |

**Mutable key, measured.** A `Tag` whose `equals`/`hashCode` use its `name` is added to a `HashSet` as `"blue"`, then renamed to `"green"`. The set still reports size 1, but `contains(tag)` and `contains(new Tag("blue"))` are both false: the element sits in the bucket for the old hash, and the old value no longer equals it. The `Set` contract says behaviour is unspecified in this situation, so the observed result is one possible outcome, not a guarantee. ✅[^set][^async] A review run shows another outcome: renaming `"Aa"` to `"BB"`, two strings with the same hash code, left `contains(tag)` **true**. ✅[^review]

## 2. Decide what "equal" means before choosing a number type

`new BigDecimal("2.0").compareTo(new BigDecimal("2.00"))` returns 0, but `equals` returns false because the scales differ (1 and 2). The constructor above sets the scale to 2, so two orders with the same labels and these two amounts are equal records. `2.005` is rejected with `ArithmeticException` instead of silently dropping `0.005`. ✅[^decimal][^lab]

| Input | Decision |
|---|---|
| A price arriving as text `"0.10"` | Parse the text into `BigDecimal`. `new BigDecimal(0.1)` holds the exact value of the binary `double` passed in, not the decimal the author meant. ✅[^decimal] |
| An integer total with known limits | Integer minor units are an option. `Math.addExact(Integer.MAX_VALUE, 1)` throws `ArithmeticException` instead of wrapping to a negative number (run on Java 21). ✅[^math][^language] |
| `1 / 3` in decimal | The exact quotient does not terminate, so `BigDecimal.ONE.divide(new BigDecimal("3"))` throws; the precision rule is an input you must supply. ✅[^decimal] |
| Comparing boxed integers | Use `equals`. JLS §5.1.7 guarantees that boxing the same constant in −128..127 gives the identical object; outside that range identity is not guaranteed. On Temurin 21 with default flags, `127 == 127` was true and `128 == 128` was false for boxed `Integer`. ✅[^boxing][^async] |

Two decimals and one fixed currency are assumptions of the example. When a payment rule needs rounding, state **when** it rounds (per line or per invoice) and which `RoundingMode` the business requires.

## 3. Expiry is a boundary decision, not a call to the system clock

Example contract: a token is valid strictly **before** `expiresAt`; at that instant it has expired. Pass a `Clock` into the code that decides and compare `Instant.now(clock).isBefore(expiresAt)`. With `Clock.fixed(2026-01-01T00:00:00Z, UTC)` and the same `expiresAt`, the result is **false**, without sleeping in a test. If the rule is "until the end of the user's local day", decide the date and time zone first; midnight UTC is a different rule. ✅[^clock][^lab]

## 4. When the work fails and the cleanup fails too

Files, connections and result sets hold resources outside the heap. For resources you own, use `try`-with-resources so they close on both success and failure; for borrowed resources, agree on who closes them. ✅[^resources]

Run on Java 21: resources `first` then `last` are opened; the body throws `IOException("work")`; both `close()` methods throw an exception named after themselves. The caller catches **`work`**, and `getSuppressed()` returns **`last`, `first`**, in reverse opening order. ✅[^resources][^lab] When the body succeeds and a `close()` throws, that close exception becomes the primary one; in a review run with both `close()` methods throwing, the primary was `last` and `first` was suppressed. ✅[^resources][^review]

**Service consequence:** keep "not found" apart from "could not look". A return type such as `Optional` can say "no result"; a failed lookup should keep its cause so the caller can decide whether to retry. Turning both into an empty list tells the reader a query succeeded when it did not. When wrapping an exception to add context, pass the original as the cause rather than copying `getMessage()`. ✅[^optional][^resources]

## References
- [Record](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Record.html) — Oracle, Java SE 21. Backs: shallow immutability, accessors. [^record]
- [JLS §8.10.4.2 Compact Canonical Constructors](https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.10.4.2) — Oracle, 2023. Backs: implicit parameters, fields assigned after the body completes. [^compact]
- [List](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html) — Oracle, Java SE 21. Backs: `copyOf`, nulls, mutable elements. [^list]
- [Collections](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Collections.html) — Oracle, Java SE 21. Backs: unmodifiable views. [^collections]
- [Object](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html) — Oracle, Java SE 21. Backs: `equals`/`hashCode` contract. [^object]
- [Map](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Map.html) — Oracle, Java SE 21. Backs: a key changed in a way that affects `equals` makes map behaviour unspecified. [^map]
- [Set](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Set.html) — Oracle, Java SE 21. Backs: mutable elements make set behaviour unspecified. [^set]
- [BigDecimal](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html) — Oracle, Java SE 21. Backs: scale, `equals` vs `compareTo`, `double` constructor, non-terminating division. [^decimal]
- [Math](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html) — Oracle, Java SE 21. Backs: `addExact`. [^math]
- [JLS §5.1.7 Boxing Conversion](https://docs.oracle.com/javase/specs/jls/se21/html/jls-5.html#jls-5.1.7) — Oracle, 2023. Backs: guaranteed identity range. [^boxing]
- [Clock](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/time/Clock.html) — Oracle, Java SE 21. Backs: injected and fixed clocks. [^clock]
- [JLS §14.20.3 try-with-resources](https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.20.3) — Oracle, 2023. Backs: close order, suppressed exceptions. [^resources]
- [Optional](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html) — Oracle, Java SE 21. Backs: representing "no result". [^optional]
- [PracticesLab.java](../../research/java/service-practices/PracticesLab.java) — record copy, decimals, clock, suppressed exceptions. [^lab]
- [LanguageLab.java](../../research/java/service-practices/LanguageLab.java) — `addExact` overflow. [^language]
- [AsyncLab.java](../../research/java/service-practices/AsyncLab.java) — mutated hash key, boxed identity. [^async]
- Review re-run, 2026-12-01 (scripts not saved in the repo) — `eclipse-temurin:21-jdk` 21.0.13+9, `--network none`. (1) The lab's `Tag` (`hashCode` = `Objects.hash(name)`) added to a `HashSet` as `"Aa"`, renamed to `"BB"`: `contains(tag)` is `true`, and the two hash codes are equal. (2) `try (var first = …; var last = …)` with a body that completes normally and both `close()` methods throwing: primary `last`, suppressed `[first]`. Backs: a mutated key can still be found; close exception as primary. [^review]

## Related
- [Types, collections and stream pipelines](types-and-pipelines.md)
- [Decision map](decision-map.md)

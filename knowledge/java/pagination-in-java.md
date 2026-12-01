---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Java SE 21", "Lab: Eclipse Temurin 21.0.13+9, Linux arm64"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-01 }
tags: [pagination, offset, keyset, cursor, navigableset, sublist, stream-skip, page-token, hmac]
---

# Pagination in Java code: offsets, views, keyset cursors and page tokens

## Summary
**TL;DR:** An offset says "start at position N"; a keyset cursor says "start right after this value". Both need a total, unique order. On Java 21, `stream().skip(990_000).limit(10)` read 990,010 elements to return 10, while `subList` read 10. A keyset cursor built on `NavigableSet.tailSet` neither repeated a row after an insert nor broke when its anchor row was deleted. ✅[^stream][^list][^navset][^lab]

**Use this when:** paging an in-memory collection, merging results from several sources, building "load more" for an API, or designing the page token a client sends back.

**Depth:** page-number arithmetic and overflow, the cost of `skip` vs `subList`, a comparator that is a total order, keyset paging with `NavigableSet`, the size+1 trick, a signed opaque token, concurrency notes. The database side (SQL row comparison, fetch size) is in [JDBC transactions and paging](jdbc-transactions-and-paging.md); the B-tree index that supports keyset paging is in [the PostgreSQL pagination deep dive](../postgresql/pagination.md).

## 1. Page arithmetic overflows before the data does

`page * size` with `int page = 50_000, size = 50_000` evaluates to **−1,794,967,296** on Java 21: `int` multiplication wraps silently. `Math.multiplyExact(page, size)` throws `ArithmeticException` instead. Validate both inputs (for example `1 ≤ size ≤ 100`, `page ≥ 0`), compute the offset in `long` or with `multiplyExact`, and reject a negative result before it reaches `skip`, which throws `IllegalArgumentException` for negative values. ✅[^math][^streamapi][^lab]

## 2. What an offset page costs in memory

A list of 1,000,000 elements whose `get(i)` counts calls (an `AbstractList`), asking for positions 990,000..990,009:

| Code | Elements returned | `get()` calls observed |
|---|---:|---:|
| `list.stream().skip(990_000).limit(10).toList()` | 10 | **990,010** |
| `List.copyOf(list.subList(990_000, 990_010))` | 10 | **10** |

Both return the same 10 values. The counts are what JDK 21.0.13 did for this sequential stream over this `AbstractList`, whose `get` is constant time but which does not implement `RandomAccess`; the API documents only that `skip` is generally cheap on sequential pipelines and can be expensive on ordered parallel ones, so treat the 990,010 as an observation, not a contract. `subList` is a **view**: its behaviour becomes undefined if the backing list is structurally modified, so copy it (as above) before returning it or releasing a lock. ✅[^streamapi][^list][^lab]

For a source with no random access (an iterator, a remote cursor, a file), every offset page re-reads everything before it, the same cost shape as SQL `OFFSET`.

## 3. Keyset paging over a sorted set

Hold rows in `TreeSet<Item>` sorted **newest first** by `(at desc, id desc)`. `id` is unique, so the comparator is a total order: no two different rows compare equal. `TreeSet` decides equality with the comparator, so a comparator that compared only `at` would treat two rows with the same time as **one element** and drop one of them. ✅[^navset][^treeset]

```java
static final Comparator<Item> NEWEST_FIRST =
        Comparator.comparingLong(Item::at).thenComparingLong(Item::id).reversed();

NavigableSet<Item> rest = token.isPresent()
        ? rows.tailSet(decode(token.get()), false)   // strictly after the anchor
        : rows;
```

Read `size + 1` items from `rest`; return `size`; if the extra item exists, the token is built from the **last returned** item, not from the extra one. The extra item only answers "is there more?", so no `count()` is needed. ✅[^navset][^lab]

Run with `(at,id)`: `(100,14) (100,13) (100,12) (99,11) (90,10)`, page size 2:

| Step | Result |
|---|---|
| First page | `[14, 13]`, token for `(100,13)` |
| Insert newer `(101,15)`; offset page 2 via `skip(2).limit(2)` | `[13, 12]`: **13 repeated** because every position moved by one |
| Keyset page 2 from the token | `[12, 11]`: the tie at `at=100` is kept because `id` breaks it |
| Delete `(100,13)`, the anchor itself; reuse the same token | still `[12, 11]`: `tailSet` compares against the value in the token, not against a stored row |
| Next token | `[10]`, no further token |

Keyset is not a snapshot: a row whose sort key changes can still jump over the boundary between two requests. If the client needs an exact frozen list, build and store that list once, or hold a snapshot (see the database doc). The JDBC lab shows the jump: after a row's timestamp moves ahead, the same token returns `[12, 10]`. ✅[^jdbclab]

`TreeSet` is not synchronized; its `add`, `remove` and `contains` cost log(n). Under concurrent writers, either copy under a lock and page the copy, or use `ConcurrentSkipListSet`, whose iterators are *weakly consistent*: they do not throw `ConcurrentModificationException` and may or may not show changes made during iteration. ✅[^treeset][^skiplist][^concpkg]

## 4. The page token is client input

A token travels to the client and back, so treat it like any request parameter. The lab token is `base64url(payload) + "." + base64url(HMAC-SHA256(payload))` where the payload is `v1:<at>:<id>`. ✅[^base64][^lab]

| Check on decode | Why | Lab result |
|---|---|---|
| Exactly two parts | Rejects garbage early | `"no-dot"` → `IllegalArgumentException` |
| Base64 URL decoding | The decoder rejects characters outside the alphabet | `"%%%.x"` → `IllegalArgumentException` |
| Signature compared with `MessageDigest.isEqual` | Detects a client-edited position; the JDK 21 implementation note says `isEqual`'s running time depends only on the length of its first argument, not on where the bytes differ ✅[^digest] | Payload swapped to `v1:999:999` with the old signature → rejected |
| Version, field count, numeric parse | Lets the format change without misreading old tokens | Not run: the lab has no correctly signed token with another version; `decode` rejects any payload whose first field is not `v1` |

Base64 is an encoding, not protection: without the signature anyone can decode and edit the payload. ✅[^base64][^lab] A signature proves the server issued the position; it does not authorise access. Apply the user's tenant and permission filters again on every page, and keep the sort and filter used to build the token in its payload (or reject a token used with a different sort or filter); the lab token binds only `v1:<at>:<id>`, and its key is a constant, so use a real secret from configuration. ✅[^aip][^lab]

## References
- [Math](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html) — Oracle, Java SE 21. Backs: `multiplyExact`. [^math]
- [Stream](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/Stream.html) — Oracle, Java SE 21. Backs: `skip`/`limit` semantics and cost notes, negative argument. [^streamapi]
- [java.util.stream](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/stream/package-summary.html) — Oracle, Java SE 21. Backs: sequential vs parallel pipelines. [^stream]
- [List](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html) — Oracle, Java SE 21. Backs: `subList` view and undefined behaviour after structural change. [^list]
- [NavigableSet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/NavigableSet.html) — Oracle, Java SE 21. Backs: `tailSet(e, inclusive)`, implementations. [^navset]
- [TreeSet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeSet.html) — Oracle, Java SE 21. Backs: equality by comparator, log(n) operations, not synchronized. [^treeset]
- [ConcurrentSkipListSet](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentSkipListSet.html) — Oracle, Java SE 21. Backs: weakly consistent iterators. [^skiplist]
- [java.util.concurrent](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/package-summary.html) — Oracle, Java SE 21. Backs: weakly consistent iterators never throw `ConcurrentModificationException` and may or may not reflect later changes. [^concpkg]
- [Base64](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Base64.html) — Oracle, Java SE 21. Backs: URL-safe alphabet, decoder rejects invalid characters. [^base64]
- [MessageDigest](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/security/MessageDigest.html) — Oracle, Java SE 21. Backs: implementation note, `isEqual` timing depends only on the first argument's length. [^digest]
- [AIP-158: Pagination](https://google.aip.dev/158) — Google API Improvement Proposals, living. Backs: a page token gives no authorization; other request arguments must match the call that issued it. [^aip]
- [PagingLab.java](../../research/java/service-practices/PagingLab.java) — overflow, counting list, keyset steps, token checks. [^lab]
- [JdbcBoundaryLab.java](../../research/java/service-practices/JdbcBoundaryLab.java) — keyset over PostgreSQL 18.7; a moved sort key hides row 11. [^jdbclab]

## Related
- [JDBC transactions and paging](jdbc-transactions-and-paging.md)
- [Measuring Java work](measuring-java-work.md)

---
schema: deep-dive/v1
topic: postgresql
status: draft
applies-to: ["PostgreSQL 18.7 (postgres:18 image), glibc 2.41, ICU 76.1, measured 2026-12-04", "PostgreSQL 18 documentation: 23.1, 23.2, ALTER COLLATION, CREATE COLLATION, 9.7 (read 2026-12-04)", "PostgreSQL source at REL_18_7: like_support.c (read 2026-12-04)", "Library-upgrade drift: simulated by editing the recorded version only; a real drift was not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: postgresql/collations-and-text-ordering.md, on: 2026-12-04 }
tags: [postgresql, collation, icu, libc, builtin-provider, pg_c_utf8, pg_unicode_fast, nondeterministic, case-insensitive, collversion, reindex]
ranked-sources: true
---

# PostgreSQL collations, ICU and the builtin provider: deep dive

## Summary
**TL;DR:** A collation decides how text sorts and compares, and it comes from one of three providers: the operating system's C library (libc), the ICU library (International Components for Unicode), or PostgreSQL's own builtin provider ✅[^coll] ✅[^locale]. The same 16 words sorted three different ways under `C`, libc `en_US.utf8` and ICU `en-US-x-icu` on one server, while the builtin `pg_c_utf8` and `pg_unicode_fast` sorted by code point like `C` ✅[^lab]. Because libc and ICU orders can change when the library changes, PostgreSQL records each collation's version, warns on a mismatch, and expects you to rebuild dependent indexes before `ALTER COLLATION … REFRESH VERSION`, which by itself checks nothing ✅[^alter] ✅[^lab]. Case-insensitive (nondeterministic) collations work for `=`, `UNIQUE` and, in 18, `LIKE`, but not for `ILIKE` or regular expressions, and their B-tree indexes do not deduplicate ✅[^coll] ✅[^match] ✅[^lab].
**Use this when:** choosing a collation for a new database or column, planning an OS or ICU upgrade, seeing a "version mismatch" warning, or building case-insensitive uniqueness.
**Depth:** the three providers and their stability; sort order and case mapping under five collations; nondeterministic collations (equality strength, `LIKE`, `ILIKE`, regex, `UNIQUE`, `DISTINCT`, deduplication, index use); version tracking, the mismatch warning and the repair sequence. A real library-upgrade drift was not run: only the recorded version was changed.

## 1. Mental model

**Analogy:** a collation is the **filing rule** a librarian uses. `C` files by the raw code on each label, so all capitals come before all lower-case letters. A language rule (libc or ICU `en-US`) files the way a dictionary does, ignoring case at first and placing `ä` next to `a`. The trouble starts when the rulebook is reprinted (a glibc or ICU upgrade) with small changes: the shelves (B-tree indexes) were filed under the old edition, so a search that follows the new edition can look on the wrong shelf. PostgreSQL stamps each rulebook's edition number on its catalog entry so it can warn you when the edition in use differs.

| Term | Plain meaning | Example |
|---|---|---|
| Provider | The library supplying the rules ✅[^coll] | `libc`, `icu`, `builtin` |
| Code point order | Sort by each character's Unicode number ✅[^coll] | `Z` (U+005A) before `a` (U+0061) |
| Deterministic collation | Equal only if the bytes are equal ✅[^coll] | `'abc' <> 'ABC'` |
| Nondeterministic collation | Equal by the language rule, e.g. ignoring case ✅[^coll] | `'abc' = 'ABC' COLLATE ci` |
| `collversion` | The provider version recorded when the collation was created ✅[^alter] | `153.128` (ICU 76), `2.41` (glibc) ✅[^lab] |

**Artifact** (lab, PostgreSQL 18.7 ✅[^lab]):
```text
C                 | -a 10 9 A B Z a a- b e f o Ö ß ä é
en_US.utf8 (libc) | 10 9 -a a a- A ä b B e é f o Ö ß Z
en-US-x-icu       | -a 10 9 a A ä a- b B e é f o Ö ß Z
```

## 2. Concept architecture

```
 column / expression collation ──► provider
                                    ├── builtin: C, C.UTF-8 (pg_c_utf8), PG_UNICODE_FAST (pg_unicode_fast)
                                    │      code point order, rules inside PostgreSQL, version "1"
                                    ├── libc:  en_US.utf8 … from the OS C library (glibc 2.41 here)
                                    │      version = glibc version
                                    └── icu:   en-US-x-icu, und-u-ks-level2 … from ICU (76.1 here)
                                           version = ICU collator version (153.128)
 used by: ORDER BY, <, =, B-tree indexes, UNIQUE, LIKE, upper/lower/casefold
 pg_collation.collversion (recorded)  vs  pg_collation_actual_version(oid) (library now)
        differ ──► WARNING on first use in a session ──► REINDEX dependents ──► ALTER COLLATION … REFRESH VERSION
```
Provider list and builtin locales: ✅[^create] ✅[^locale]; the version numbers are the lab's ✅[^lab]; the warning and repair order: ✅[^alter]; once per session, because the backend builds each collation's locale once and caches it: ✅[^src-locale].

## 3. How it works

### 3.1 Providers
- libc uses the operating system's C library, and the same locale name can behave differently on different platforms ✅[^locale].
- ICU behaves the same regardless of operating system and encoding, but its results may depend on the ICU version ✅[^locale].
- The builtin provider supports only `C`, `C.UTF-8` and `PG_UNICODE_FAST`, and sorts by code point ✅[^locale] ✅[^create]. `pg_c_utf8` and `pg_unicode_fast` are stable within a PostgreSQL major version ✅[^coll]; `ucs_basic` is stable across all versions, and `C` across all versions for a given encoding ✅[^coll].
- `CREATE COLLATION` defaults to `libc` ✅[^create].

### 3.2 Sort order
- Measured on 18.7 ✅[^lab]: `C`, `pg_c_utf8` and `pg_unicode_fast` gave the same code point order (`-a 10 9 A B Z a a- b …`, all capitals first, accented letters last). libc `en_US.utf8` and ICU `en-US-x-icu` both sorted case-insensitively first (`a A ä … Z` at the end) but disagreed on punctuation and digits: libc put `-a` after `9` and `a-` before `A`; ICU put `-a` first and `a-` after `ä`.
- So "English" does not name one order: the provider decides ✅[^lab].

### 3.3 Case mapping
- `pg_c_utf8` uses Unicode simple case mapping and `pg_unicode_fast` full case mapping for `lower`, `initcap` and `upper` ✅[^coll].
- Measured ✅[^lab]: `upper('straße')` gave `STRAßE` under `pg_c_utf8` and `C`, and `STRASSE` under `pg_unicode_fast` and ICU; `casefold('Straße')` gave `straße` and `strasse` respectively; `lower('İ')` gave `i` under `pg_c_utf8`, `i̇` (i plus a combining dot) under full mapping, and was left unchanged under `C`.

### 3.4 Nondeterministic collations
- A deterministic collation treats strings as equal only if their bytes are equal; `deterministic = false` lets the provider's rule decide, for example case- or accent-insensitive ✅[^coll] ✅[^create]. Only ICU supports it ✅[^create]; measured: `builtin` and `libc` both failed with `nondeterministic collations not supported with this provider` ✅[^lab].
- Strength: with `und-u-ks-level2`, `'abc' = 'ABC'` was true and `'é' = 'e'` false; with `und-u-ks-level1`, `'é' = 'E'` was true ✅[^lab].
- `LIKE` supports nondeterministic collations in 18; `ILIKE`, `SIMILAR TO` and POSIX regular expressions do not ✅[^match]. Measured: `'AbC' LIKE 'abc' COLLATE ci` true; `ILIKE` failed with `not supported for ILIKE`, `~` and `SIMILAR TO` with `not supported for regular expressions` ✅[^lab]. The `_` wildcard matches exactly one character whatever the collation ✅[^match] ✅[^lab].
- `UNIQUE` follows the collation: `alice@example.COM` was rejected after `Alice@Example.com`; `DISTINCT` and `GROUP BY` folded `Bob`, `BOB`, `bob` into one group ✅[^lab].
- B-tree cannot deduplicate with a nondeterministic collation ✅[^coll]. Measured: 200,000 rows holding 4 values gave a 1,400,832-byte index under `"C"` and 4,521,984 bytes under `ci`, and `bt_metap().allequalimage` was true and false ✅[^lab].
- Index use: with sequential scans disabled, equality on the `ci` index used an `Index Cond`; `LIKE 'alice%'` read the whole index and applied only a `Filter` ✅[^lab]. So a prefix `LIKE` on a nondeterministic column does not get an index range, and the 18.7 planner source says why: its `LIKE` support turns only a pattern with no wildcard into an `=` index condition, and only on an index of the same collation; for any other pattern under a nondeterministic collation it builds no index condition, because its prefix and range tests compare bytes, which does not agree with such a collation ✅[^like-src]. The exact-pattern case was not run. The documentation says only that some pattern-matching operations are not possible with nondeterministic collations ✅[^coll]. (Updated on 2026-12-04, T-201: the sentence ended "(analysis, ours, from that plan)" and was marked unverified.)
- Nondeterministic collations carry a performance penalty ✅[^coll].

### 3.5 Versions, drift and the repair sequence
- Changing the rules under an existing index corrupts it: `LC_COLLATE` and `LC_CTYPE` must stay fixed "or indexes on text columns would become corrupt" ✅[^locale].
- When a collation is used, the recorded version is compared with the library's, and a mismatch raises a warning ✅[^alter]. Measured with the recorded version faked to `1.0`: the first query in a new session that compared values printed `WARNING: collation "en-US-x-icu" has version mismatch` with the two versions and a hint to rebuild and refresh; the same for `en_US.utf8` ✅[^lab].
- Fix: rebuild every dependent object, for example with `REINDEX`, then refresh the recorded version; `REFRESH VERSION` does not check that the rebuild happened ✅[^alter]. Measured: the dependency query from the `ALTER COLLATION` page listed both columns and both indexes; `REFRESH VERSION` printed `changing version from 1.0 to 153.128`; a second refresh printed `version has not changed`; a new session then ran without a warning ✅[^lab].
- The database default collation has its own `ALTER DATABASE … REFRESH COLLATION VERSION` ✅[^alter] ✅[^lab].
- Recorded and actual versions on 18.7: ICU collations `153.128`, libc `en_US.utf8` `2.41`, builtin `1`, `C` and `POSIX` none ✅[^lab].
- Not run: a real glibc or ICU upgrade. What a changed order does to query results (rows missed through a corrupt index) is documented as corruption ✅[^locale], but no wrong result was observed here ⚠️ unverified. `amcheck`'s `bt_index_check` passed on the simulated case, as expected when the order did not really change ✅[^lab].

## 4. Worked examples

| Case | Statement | Result on 18.7 ✅[^lab] |
|---|---|---|
| Case-insensitive unique email | `CREATE TABLE users_ci (email text COLLATE ci UNIQUE)`; insert `Alice@Example.com`, then `alice@example.COM` | second insert: `duplicate key value violates unique constraint "users_ci_email_key"` |
| Search | `WHERE email = 'ALICE@example.com'` | `Index Only Scan … Index Cond` |
| Prefix search | `WHERE email LIKE 'alice%'` | whole index read, `Filter: (email ~~ 'alice%')` |
| Wrong operator | `'AbC' ILIKE 'abc' COLLATE ci` | `ERROR: nondeterministic collations are not supported for ILIKE` |
| Simulated drift | recorded `1.0`, library `153.128`; `SELECT count(*) FROM names WHERE n > 'name5'` | `WARNING … version mismatch`, then `554` |
| Repair | `REINDEX INDEX names_n; ALTER COLLATION "en-US-x-icu" REFRESH VERSION;` | `NOTICE: changing version from 1.0 to 153.128` |

## 5. Reference & invariants

| Collation | Provider | Order | Case mapping | Stability | Source |
|---|---|---|---|---|---|
| `C` / `POSIX` | libc | byte | ASCII only | all versions, per encoding | ✅[^coll] ✅[^lab] |
| `ucs_basic` | builtin | code point | — | all versions | ✅[^coll] ✅[^lab] (provider `b`) |
| `pg_c_utf8` | builtin | code point | simple | within a major version | ✅[^coll] ✅[^lab] |
| `pg_unicode_fast` | builtin | code point | full | within a major version | ✅[^coll] ✅[^lab] |
| `en_US.utf8` | libc | language | — | follows glibc | ✅[^locale] ✅[^lab] |
| `en-US-x-icu`, `und-x-icu` | icu | language | full | follows ICU | ✅[^coll] ✅[^locale] ✅[^lab] |
| `und-u-ks-level2`, `deterministic = false` | icu | language, case-insensitive equality | — | follows ICU | ✅[^coll] ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "`REFRESH VERSION` fixes the mismatch" | It only updates the number and silences the warning; rebuild the indexes first ✅[^alter] |
| "An OS image update cannot touch my data" | libc collations follow the C library; indexes on text must keep their order ✅[^locale] |
| "`en_US` sorts the same everywhere" | libc and ICU disagreed on the same words ✅[^lab]; the same libc locale name can differ by platform ✅[^locale] |
| "The builtin provider is always stable" | `pg_c_utf8` and `pg_unicode_fast` are stable within a major version ✅[^coll] |
| "`C` sorts like a dictionary" | It sorts by byte: all capitals first ✅[^coll] ✅[^lab] |
| Case-insensitive search with `ILIKE` on a `ci` column | Error; use `LIKE` ✅[^match] ✅[^lab] |
| `citext`-style uniqueness with a nondeterministic collation | Works ✅[^lab]; indexes are larger (no deduplication) ✅[^coll] ✅[^lab] |
| `upper()` for case-insensitive comparison | Depends on the mapping: `ß` stays under simple mapping ✅[^lab] |
| A version warning that appears only sometimes | It appears on the first comparing use in a session ✅[^lab]: the check runs when the collation is used ✅[^alter], and the backend builds each collation's locale once and caches it for the session ✅[^src-locale]. Corrected on 2026-12-04: this cell cited only [^alter] and [^lab]; the `ALTER COLLATION` page does not mention sessions |
| Choosing a provider for a new database | The builtin provider uses built-in operations, not an external library ✅[^locale]; its collations sort by Unicode code point rather than natural language order, and `pg_c_utf8` and `pg_unicode_fast` are stable within a PostgreSQL major version ✅[^coll]: no library drift, but non-linguistic order, and behaviour may change at a major upgrade. Corrected on 2026-12-04: this cell read "Code point order with builtin avoids library drift but gives non-linguistic order", marked as unverified analysis; both pages state it |

## References
- `research/postgresql/collations-2026-12-04/` ([README](../../research/postgresql/collations-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7, digest `sha256:64c8b0d3…`), glibc 2.41, ICU 76.1; `collations.sql`, `drift.sql`, `drift2.sql`, `drift3.sql`, `run.sh`; outputs `out-collations.txt`, `out-drift.txt`, `out-env.txt`. [^lab]
- [PostgreSQL 18: 23.2 Collation Support](https://www.postgresql.org/docs/18/collation.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §3.1, §3.3, §3.4, §5, §6. [^coll]
- [PostgreSQL 18: 23.1 Locale Support](https://www.postgresql.org/docs/18/locale.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §2, §3.1, §3.5, §5, §6. [^locale]
- [PostgreSQL 18: ALTER COLLATION](https://www.postgresql.org/docs/18/sql-altercollation.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.5, §6. [^alter]
- [PostgreSQL 18: CREATE COLLATION](https://www.postgresql.org/docs/18/sql-createcollation.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: §2, §3.1, §3.4. [^create]
- [PostgreSQL 18: 9.7 Pattern Matching](https://www.postgresql.org/docs/18/functions-matching.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §3.4, §6. [^match]
- [src/backend/utils/adt/pg_locale.c at REL_18_7](https://github.com/postgres/postgres/blob/REL_18_7/src/backend/utils/adt/pg_locale.c) — PostgreSQL source, tag REL_18_7, 2026. Rank 1. Backs: §2, §6: `create_pg_locale` raises the version-mismatch warning, and `pg_newlocale_from_collation` caches the result for the backend's lifetime ("called only once per session"). [^src-locale]
- [src/backend/utils/adt/like_support.c at REL_18_7](https://github.com/postgres/postgres/blob/REL_18_7/src/backend/utils/adt/like_support.c) — PostgreSQL source, tag REL_18_7, 2026, read 2026-12-04. Rank 1. Backs: §3.4: an exact pattern gives an `=` index condition only when the index collation matches a nondeterministic expression collation (lines 391–410), and any other pattern under a nondeterministic collation gives none, "The optimized equality or prefix tests use bytewise comparisons" (lines 414–420). Excerpt, with the matching `charset.sgml` and `func.sgml` lines: `research/_audit/t201-sources-2026-12-04/sys/pg-1-nondeterministic-like-index.txt`. [^like-src]

## Related
- `postgresql/collations-and-text-ordering.md` — the concept doc distilled from this deep dive.
- `postgresql/operations-and-migrations.md` — upgrades and maintenance.
- `postgresql/query-performance.md` — indexes and plans.

---
schema: knowledge-doc/v1
type: concept
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.7 (postgres:18 image), glibc 2.41, ICU 76.1, measured 2026-12-04", "PostgreSQL 18 documentation: 23.1, 23.2, ALTER COLLATION, CREATE COLLATION, 9.7 (read 2026-12-04)", "Library-upgrade drift: only the recorded version was changed (simulation)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [postgresql/collations-deep-dive.md]
tags: [postgresql, collation, icu, libc, builtin-provider, nondeterministic, collversion, reindex]
ranked-sources: true
---

# PostgreSQL collations: who decides text order, and why upgrades can corrupt indexes

## Summary
**TL;DR:** Every text comparison in PostgreSQL follows a collation supplied by libc (the operating system's C library), ICU (International Components for Unicode) or the builtin provider; libc and ICU give language-aware orders that can change with the library version, while the builtin collations sort by Unicode code point ✅[^coll] ✅[^locale]. B-tree indexes store text in collation order, so a changed order corrupts them; PostgreSQL records each collation's version and warns on a mismatch, and the fix is `REINDEX` first, `ALTER COLLATION … REFRESH VERSION` second, because the refresh checks nothing ✅[^locale] ✅[^alter] ✅[^lab]. Case-insensitive behaviour comes from an ICU nondeterministic collation, which supports `=`, `UNIQUE` and `LIKE` but not `ILIKE` or regular expressions, and disables B-tree deduplication ✅[^coll] ✅[^match] ✅[^lab].
**Use this when:** you pick a collation for a database or column, plan an OS, image or ICU upgrade, see `collation … has version mismatch`, or need case-insensitive uniqueness.
**Not this doc:** the full measurement tables, case-mapping results and every nondeterministic case → `postgresql/collations-deep-dive.md`; upgrades in general → `postgresql/operations-and-migrations.md`.

## Problem
- After moving a database to a new container image, a query using an index on a text column can return different rows from a sequential scan of the same table: the new image's glibc or ICU orders some strings differently from the one that built the index, and the docs call this index corruption ✅[^locale] (the wrong-rows symptom is our illustration; it was not reproduced here). Corrected on 2026-12-04: this read "returns fewer rows than a sequential scan would", a symptom no cited page or run shows.
- A team silences `WARNING: collation "en-US-x-icu" has version mismatch` with `ALTER COLLATION … REFRESH VERSION` and keeps the corrupt indexes, because the command does not check whether anything was rebuilt ✅[^alter].
- A sign-up form accepts `Alice@Example.com` and `alice@example.COM` as two users because the column compares bytes ✅[^coll].
- A sorted list puts `Zebra` before `apple` under `C`, and puts `-a` in different places under libc and ICU English ✅[^lab].

## Mental model
**Analogy:** a librarian's filing rulebook. `C` files by the raw code on each label (capitals first). libc and ICU `en-US` are dictionary rulebooks, printed by two different publishers who disagree on punctuation. When a publisher prints a new edition (a library upgrade), shelves filed under the old edition are in the wrong places for searches that follow the new one. PostgreSQL writes the edition number into its catalog and complains when the edition in use differs.

**Artifact** (lab, 18.7 ✅[^lab]): the recorded edition next to the edition in use, and the warning after the recorded value was faked to `1.0`.
```text
   collname     | collprovider | collversion | actual
 en-US-x-icu    | i            | 153.128     | 153.128
 en_US.utf8     | c            | 2.41        | 2.41
 pg_c_utf8      | b            | 1           | 1
WARNING:  collation "en-US-x-icu" has version mismatch
DETAIL:  The collation in the database was created using version 1.0, but the operating system provides version 153.128.
```

## How it works
Three actors:
- **Provider library** — its job: define the order and case rules, via glibc (libc), ICU, or code inside PostgreSQL (builtin) ✅[^locale].
- **Catalog** — its job: remember which collation each column and index uses and the provider version at creation, via `pg_collation.collversion` and `pg_database.datcollversion` ✅[^alter] ✅[^lab].
- **Operator (you)** — its job: rebuild affected objects and refresh the recorded version, via `REINDEX` and `ALTER COLLATION … REFRESH VERSION` ✅[^alter].

1. **Provider:** libc uses the OS C library, and one locale name can behave differently across platforms; ICU is OS-independent but its results may depend on the ICU version; builtin supports only `C`, `C.UTF-8` and `PG_UNICODE_FAST` and sorts by code point ✅[^locale]. `pg_c_utf8` and `pg_unicode_fast` are stable within a PostgreSQL major version ✅[^coll].
2. **Index:** a B-tree on a text column is ordered by its collation; the sort settings "must be kept fixed, or indexes on text columns would become corrupt" ✅[^locale].
3. **Server, on use:** when a collation is used, the recorded version is compared with the library's and a mismatch raises a warning ✅[^alter]. In the lab it appeared on the first comparing query in a new session, for ICU and libc alike ✅[^lab].
4. **Operator:** find dependents (the `pg_depend` query on the `ALTER COLLATION` page), rebuild them, for example with `REINDEX`, then `REFRESH VERSION`; the refresh does not check that the rebuild happened ✅[^alter]. The lab's query listed both columns and both indexes, and the refresh printed `changing version from 1.0 to 153.128` ✅[^lab]. The database default collation uses `ALTER DATABASE … REFRESH COLLATION VERSION` ✅[^alter].
5. **Nondeterministic collations:** with `deterministic = false`, equality follows the provider's rule instead of the bytes; only ICU supports it ✅[^coll] ✅[^create]. `LIKE` supports it in 18; `ILIKE`, `SIMILAR TO` and regular expressions do not ✅[^match] ✅[^lab]. B-tree cannot deduplicate such indexes ✅[^coll] ✅[^lab].

## Worked example
One server, PostgreSQL 18.7, ICU 76.1, glibc 2.41 ✅[^lab]:
1. The words `a B b A é e f Z ä ß -a a- 10 9 Ö o` sorted as `-a 10 9 A B Z a a- b e f o Ö ß ä é` under `C`, `pg_c_utf8` and `pg_unicode_fast`; as `10 9 -a a a- A ä b B e é f o Ö ß Z` under libc `en_US.utf8`; and as `-a 10 9 a A ä a- b B e é f o Ö ß Z` under ICU `en-US-x-icu`.
2. `CREATE COLLATION ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false)`; a column `email text COLLATE ci UNIQUE` rejected `alice@example.COM` after `Alice@Example.com`; `'abc' = 'ABC'` was true and `'é' = 'e'` false at this strength.
3. 200,000 rows with 4 distinct values: the B-tree was 1,400,832 bytes under `"C"` and 4,521,984 bytes under `ci`.
4. With the recorded version of `en-US-x-icu` faked to `1.0`, the next session warned; `REINDEX INDEX names_n; ALTER COLLATION "en-US-x-icu" REFRESH VERSION;` cleared it; a later session ran without a warning.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `REFRESH VERSION` without `REINDEX` | Warning gone, indexes unchanged ✅[^alter] | The command only updates the recorded number ✅[^alter] |
| `ILIKE`, `~`, `SIMILAR TO` with `ci` | Error ✅[^lab] | Not supported for nondeterministic collations ✅[^match] |
| `LIKE 'alice%'` on a `ci` index | Whole index read, `Filter` only ✅[^lab] | No `Index Cond` was produced for the prefix ✅[^lab] |
| `deterministic = false` with builtin or libc | `nondeterministic collations not supported with this provider` ✅[^lab] | ICU only ✅[^create] |
| `upper('straße')` | `STRAßE` under `pg_c_utf8`, `STRASSE` under `pg_unicode_fast` ✅[^lab] | Simple versus full case mapping ✅[^coll] |
| Level 1 versus level 2 strength | Level 1 also ignores accents (`'é' = 'E'`) ✅[^lab] | The ICU strength in the locale string ✅[^coll] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Builtin `pg_c_utf8` / `pg_unicode_fast` | Rules inside PostgreSQL, stable within a major version ✅[^coll] | Code point order, not dictionary order ✅[^lab] |
| libc locale | Matches the OS ✅[^locale] | Order follows glibc; can differ across platforms ✅[^locale] |
| ICU locale | OS-independent, tailorable, nondeterministic option ✅[^locale] ✅[^create] | Order follows the ICU version ✅[^locale] |
| Nondeterministic `ci` column | Case-insensitive `=`, `UNIQUE`, `LIKE` ✅[^lab] | No B-tree deduplication, no `ILIKE`/regex, a performance penalty ✅[^coll] ✅[^match] |

## Takeaways
- Before an OS, image or ICU upgrade, list text indexes per collation; after it, `REINDEX` them, then `REFRESH VERSION`. [rule-candidate]
- Never run `ALTER COLLATION … REFRESH VERSION` without rebuilding the objects the dependency query lists. [rule-candidate]
- Use an ICU nondeterministic collation for case-insensitive uniqueness, and `LIKE` instead of `ILIKE` on such columns.
- Prefer builtin collations where linguistic order is not needed.

## Verification status
- Verified: 54 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/postgresql/collations-2026-12-04/` ([README](../../research/postgresql/collations-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7), glibc 2.41, ICU 76.1; outputs `out-collations.txt`, `out-drift.txt`, `out-env.txt`. [^lab]
- `postgresql/collations-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [PostgreSQL 18: 23.2 Collation Support](https://www.postgresql.org/docs/18/collation.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Problem, How it works 1, 5, Edge cases, Trade-offs. [^coll]
- [PostgreSQL 18: 23.1 Locale Support](https://www.postgresql.org/docs/18/locale.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Problem, How it works 1–2, Trade-offs. [^locale]
- [PostgreSQL 18: ALTER COLLATION](https://www.postgresql.org/docs/18/sql-altercollation.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Problem, How it works 2–4, Edge cases. [^alter]
- [PostgreSQL 18: CREATE COLLATION](https://www.postgresql.org/docs/18/sql-createcollation.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: How it works 5, Edge cases, Trade-offs. [^create]
- [PostgreSQL 18: 9.7 Pattern Matching](https://www.postgresql.org/docs/18/functions-matching.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, How it works 5, Edge cases, Trade-offs. [^match]

## Related
- `postgresql/collations-deep-dive.md` — all measured cases and the stability table.
- `postgresql/operations-and-migrations.md` — upgrades and maintenance.
- `postgresql/query-performance.md` — indexes and plans.

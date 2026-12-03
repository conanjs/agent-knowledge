# Sources for T-130 (retrieved 2026-12-04)

Quotes are short excerpts.

1. **PostgreSQL 18, 23.2 Collation Support** — https://www.postgresql.org/docs/18/collation.html
   - Providers: libc maps to `LC_COLLATE`/`LC_CTYPE`; icu maps to a named ICU collator.
   - 23.2.2.1: `C`/`POSIX` "sort by byte values"; `ucs_basic` code point order, "stable across all versions"; `pg_unicode_fast` "Unicode full case mapping"; `pg_c_utf8` "Unicode simple case mapping"; both "efficient and stable within a Postgres major version"; `unicode` may change with the ICU version.
   - 23.2.2.2.2: ICU collations named with BCP 47 tags plus `-x-icu`; `und-x-icu` is the root collation.
   - 23.2.2.4: deterministic = same byte sequence; `deterministic = false`; `und-u-ks-level2` example; "a performance penalty"; "B-tree cannot use deduplication with indexes that use a nondeterministic collation"; some pattern matching not possible.
2. **PostgreSQL 18, 23.1 Locale Support** — https://www.postgresql.org/docs/18/locale.html
   - 23.1.1: `LC_COLLATE`/`LC_CTYPE` "affect the sort order of indexes, so they must be kept fixed, or indexes on text columns would become corrupt".
   - 23.1.4: builtin supports only `C`, `C.UTF-8`, `PG_UNICODE_FAST`; "uses the code point values only"; libc "uses the operating system's C library", same locale name may behave differently on different platforms; ICU "results may depend on the version of the ICU library used".
3. **PostgreSQL 18, ALTER COLLATION** — https://www.postgresql.org/docs/18/sql-altercollation.html
   - Version checked on use, "a warning is issued when there is a mismatch"; rebuild dependent objects, e.g. `REINDEX`; the command "does not actually check whether all affected objects have been rebuilt correctly"; dependency query; `ALTER DATABASE ... REFRESH COLLATION VERSION`.
4. **PostgreSQL 18, CREATE COLLATION** — https://www.postgresql.org/docs/18/sql-createcollation.html
   - `provider`: `builtin`, `icu`, `libc` (default libc); builtin locale `C`, `C.UTF-8` or `PG_UNICODE_FAST`; `deterministic` default true; "Nondeterministic collations are only supported with the ICU provider"; `rules` ICU only; `version` normally omitted.
5. **PostgreSQL 18, 9.7 Pattern Matching** — https://www.postgresql.org/docs/18/functions-matching.html
   - 9.7.1: "LIKE pattern matching supports nondeterministic collations"; `ILIKE` "does not support nondeterministic collations"; "the single-character wildcard always matches exactly one character"; `SIMILAR TO` and POSIX regular expressions do not support nondeterministic collations.

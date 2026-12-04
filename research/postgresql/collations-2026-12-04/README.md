# Collations lab, 2026-12-04 (T-130)

Probes behind `[^lab]` in `knowledge/postgresql/collations-and-text-ordering.md` and
`knowledge/postgresql/collations-deep-dive.md`.

**Setup:** Windows 11 Pro x64, Docker Engine 29.9.2 (Linux engine), container `c1-t130-pg` from the official image
`postgres:18` (`postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`). `SELECT
version()`: `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu`; glibc 2.41 (`libc6
2.41-12+deb13u5`), ICU 76.1 (`libicu76 76.1-4`); database `postgres` uses the libc provider with `en_US.utf8`,
encoding UTF8. Each `psql` run merges its error stream inside the container (`2>&1`) so warnings stay in order.

**Downloads:** none beyond the `postgres:18` image (669,597,069 bytes unpacked, shared by all c1 labs).

| File | What it is |
|---|---|
| `collations.sql` | O1 sort order under `C`, `pg_c_utf8`, `pg_unicode_fast`, `en_US.utf8` (libc), `en-US-x-icu`; O2 `upper`, `lower`, `casefold`; N1–N6 nondeterministic collations (equality, `LIKE`, `ILIKE`, regex, `SIMILAR TO`, `UNIQUE`, `DISTINCT`, `GROUP BY`, B-tree deduplication, index use, providers); V1 recorded and actual versions |
| `drift.sql`, `drift2.sql`, `drift3.sql` | A **simulated** version change: the recorded `collversion` of `en-US-x-icu` and `en_US.utf8` is set to `1.0` in the catalog; then the warning, the dependency query from the `ALTER COLLATION` page, `amcheck`, `REINDEX`, `REFRESH VERSION`, and a new session |
| `run.sh` | The exact commands (container start, the four `psql` runs, environment, container and volume removal) |
| `out-collations.txt`, `out-drift.txt`, `out-env.txt` | Raw outputs |

## Results

| Case | Result |
|---|---|
| O1 | `C`, `pg_c_utf8`, `pg_unicode_fast`: `-a 10 9 A B Z a a- b e f o Ö ß ä é`; libc `en_US.utf8`: `10 9 -a a a- A ä b B e é f o Ö ß Z`; ICU `en-US-x-icu`: `-a 10 9 a A ä a- b B e é f o Ö ß Z` |
| O2 | `upper('straße')`: `STRAßE` (`pg_c_utf8`, `C`), `STRASSE` (`pg_unicode_fast`, ICU); `casefold('Straße')`: `straße` / `strasse`; `lower('İ')`: `i` (`pg_c_utf8`), `i̇` (full mapping), unchanged (`C`) |
| N1 | `und-u-ks-level2`: `'abc' = 'ABC'` true, `'é' = 'e'` false; `und-u-ks-level1`: `'é' = 'E'` true |
| N2 | `LIKE` works (`'AbC' LIKE 'abc'` true); `ILIKE`, `~`, `SIMILAR TO`: errors |
| N3 | `UNIQUE` rejects `alice@example.COM` after `Alice@Example.com`; `DISTINCT` and `GROUP BY` fold the variants |
| N4 | 200,000 rows, 4 values: B-tree under `"C"` 1,400,832 bytes, under `ci` 4,521,984 bytes; `bt_metap.allequalimage` true / false |
| N5 | With sequential scans off: equality uses the index with an `Index Cond`; `LIKE 'alice%'` scans the whole index, only a `Filter` |
| N6 | `deterministic = false` with `builtin` or `libc`: `nondeterministic collations not supported with this provider` |
| V1 | `collversion` = actual: ICU `153.128`, libc `2.41`, builtin `1`, `C`/`POSIX` none |
| D1–D7 | Simulated mismatch: `WARNING: collation … has version mismatch` on first use in a session; query lists the columns and indexes; `REFRESH VERSION` prints `changing version from 1.0 to …`; a second refresh prints `version has not changed`; no warning in a new session afterwards |

## Run

```bash
bash run.sh     # about 30 seconds
```

## Not run

- **A real drift.** Two images with different glibc or ICU versions (for example Debian bookworm against trixie
  based `postgres` images) were not approved downloads for this run, so no sort-order change, wrong index result or
  `amcheck` failure caused by a library upgrade was observed. The simulation changes only the recorded version.
- PostgreSQL 17 and 19.0 images: only `postgres:18` was approved.
- `initdb --locale-provider=builtin` (a database whose default collation is builtin); ICU tailoring rules.

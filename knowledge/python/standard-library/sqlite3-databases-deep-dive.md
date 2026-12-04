---
schema: deep-dive/v1
topic: python/standard-library
status: draft
applies-to: ["CPython 3.12.7 and 3.13.0 (pyenv-win, Windows 11 x64, SQLite 3.45.3) and Ubuntu 24.04 system Python 3.12.3 (WSL, SQLite 3.45.1), lab of 2026-12-04", "Python 3.12 to 3.15 documentation (sqlite3 module, What's New) as served on 2026-12-04; 3.14 and 3.15 not run"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/standard-library/sqlite3-databases.md, on: 2026-12-04 }
tags: [python, sqlite3, sqlite, transactions, autocommit, isolation-level, placeholders, sql-injection, row-factory, adapters, converters, check-same-thread, db-api, pep-249]
ranked-sources: true
---

# sqlite3 in Python, measured: transactions, placeholders, rows and types

## Summary
**TL;DR:** `sqlite3` still defaults to its legacy transaction mode in every version up to 3.15: a new connection has `autocommit == LEGACY_TRANSACTION_CONTROL` (`-1`), opens a transaction only before `INSERT`, `UPDATE`, `DELETE` or `REPLACE`, and loses uncommitted rows on `close()` ✅[^sqlite3] ✅[^lab]. The docs recommend `autocommit=False` (added in 3.12), where a transaction is always open and `commit()` starts the next one ✅[^sqlite3] ✅[^wn312] ✅[^lab]. Named placeholders fed a sequence warned in 3.12 and 3.13 and raise `ProgrammingError` from 3.14; `connect()` takes only `database` positionally from 3.15 ✅[^wn314] ✅[^sqlite3] ✅[^lab] (3.14 and 3.15 not run).
**Use this when:** you open an SQLite database from Python, decide who commits, pass values into SQL, want rows as dictionaries, store a custom type, share a connection with threads, or upgrade code across 3.12 to 3.15.
**Depth:** the three transaction modes and `isolation_level`, each run on three interpreters (17 probes, two runs each); the connection as a context manager; placeholder styles and their version changes, down to a CPython source difference between 3.12.3 and 3.12.7; `sqlite3.Row` and custom row factories; the deprecated default adapters and custom adapters and converters; `check_same_thread`; the warnings 3.13 added; and the version timeline 3.12 to 3.15.

## 1. Mental model

SQLite is a database inside a file, and `sqlite3` is the clerk who talks to it for you. The question that trips people up is who says "start" and "save" for a batch of changes (a transaction). In legacy mode the clerk says "start" on its own, but only when you change rows; you must say "save" (`commit()`), and if you walk away (`close()`), unsaved work is thrown out. With `autocommit=False` the clerk always keeps a batch open and starts a new one the moment you save. With `autocommit=True` every statement is saved on the spot and "save" does nothing ✅[^sqlite3].

```python
import sqlite3
con = sqlite3.connect("app.db", autocommit=False)   # 3.12+: the recommended mode
with con:                                           # commit on success, roll back on error
    con.execute("INSERT INTO t VALUES (?, ?)", (1, "a"))
con.close()                                         # a with block does not close
```

## 2. Concept architecture

| Actor | Role | Source |
|---|---|---|
| SQLite library | The database engine, linked into Python; its own autocommit mode is what `Connection.in_transaction` reports | ✅[^sqlite3] |
| `sqlite3.Connection` | Holds the transaction mode (`autocommit`, `isolation_level`), the `row_factory`, and the thread check | ✅[^sqlite3] |
| `sqlite3.Cursor` | Runs statements and binds parameters; its `row_factory` is copied from the connection when the cursor is made | ✅[^sqlite3] ✅[^lab] |
| Adapters and converters | Module-wide registries that turn Python objects into SQLite values and declared column types back into Python objects | ✅[^sqlite3] |
| PEP 249, the DB-API (Python Database API Specification v2.0) | The interface `sqlite3` implements; `autocommit=False` is the PEP 249-compliant mode | ✅[^sqlite3] |

## 3. How it works

### 3.1 Transaction control: three modes

1. **`LEGACY_TRANSACTION_CONTROL` (the default).** The `autocommit` default is `LEGACY_TRANSACTION_CONTROL`, and the docs say it "will change to `False` in a future Python release" ✅[^sqlite3]. In this mode `isolation_level` decides: when it is not `None` (default `""`, an alias for `"DEFERRED"`), `execute()` and `executemany()` open a transaction before `INSERT`, `UPDATE`, `DELETE` or `REPLACE`, and do nothing implicit for other statements ✅[^sqlite3]. Since 3.6 there is no implicit commit before DDL (data definition language, such as `CREATE TABLE`) ✅[^sqlite3].
2. **`autocommit=False`.** `sqlite3` keeps a transaction open at all times: `connect()`, `commit()` and `rollback()` open a new one with `BEGIN DEFERRED`, and `close()` rolls back pending changes ✅[^sqlite3]. This is the recommended value ✅[^sqlite3], added in 3.12 ✅[^wn312].
3. **`autocommit=True`.** SQLite's own autocommit mode; `commit()` and `rollback()` have no effect ✅[^sqlite3].

`isolation_level=None` in legacy mode also leaves SQLite in autocommit mode but lets you write `BEGIN` and `COMMIT` yourself ✅[^sqlite3]. `executescript()` commits a pending transaction first in legacy mode and otherwise adds no transaction control ✅[^sqlite3].

### 3.2 The connection as a context manager

`with con:` commits when the body ends without an exception and rolls back when it raises or the commit fails; it neither opens a transaction on entry nor closes the connection ✅[^sqlite3]. Close it with `con.close()` or `contextlib.closing(con)` ✅[^lab].

### 3.3 Placeholders

`sqlite3.paramstyle` is `qmark` ✅[^lab]; `?` (qmark) and `:name` (named) both work ✅[^sqlite3]. With `?`, the parameters must be a sequence of the right length or `ProgrammingError` is raised ✅[^sqlite3]. A sequence with named placeholders was deprecated in 3.12 and raises `ProgrammingError` from 3.14 ✅[^wn314]. Numeric placeholders (`?1`) are not supported by the DB-API layer and are read as named ✅[^sqlite3].

### 3.4 Rows

`row_factory` is `None` by default, so rows are tuples; setting it on a connection does not change cursors that already exist ✅[^sqlite3]. `sqlite3.Row` supports iteration, equality, `len()`, `keys()`, and access by index or by column name, case-insensitively ✅[^sqlite3].

### 3.5 Types: adapters and converters

`register_adapter(type, fn)` turns a Python object into a value SQLite understands; `register_converter(typename, fn)` receives a `bytes` object for columns of that type ✅[^sqlite3]. Converters run only with `detect_types`: `PARSE_DECLTYPES` uses the first word of the declared column type, `PARSE_COLNAMES` a `[type]` in a quoted column alias, and column names win when both are set ✅[^sqlite3]. The default adapters and converters (for `date` and `datetime`) are deprecated as of 3.12 ✅[^sqlite3] ✅[^wn312].

### 3.6 Threads

With `check_same_thread=True` (the default) using a connection from another thread raises `ProgrammingError`; with `False` it may be shared, but writes may need serializing by the caller ✅[^sqlite3]. `threadsafety` has been set from SQLite's threading mode since 3.11 ✅[^sqlite3].

## 4. Worked examples

All lines below are copied from `out/win-3.13.0-run1.txt` unless another file is named; the 3.12.7 and Ubuntu 3.12.3 outputs match them except where §4.6 says ✅[^lab].

### 4.1 Defaults (S00, S01)

```text
S00 sqlite_version 3.45.3 threadsafety 3 paramstyle qmark
S00 has module attr 'version' True LEGACY_TRANSACTION_CONTROL -1
S01 autocommit -1 isolation_level '' in_transaction False row_factory None
```

### 4.2 The three modes (S02 to S06)

```text
S02 after CREATE TABLE in_transaction False
S02 after SELECT in_transaction False
S02 after INSERT in_transaction True
S02 other connection sees rows before commit 0
S02 rows after close without commit 0
S03 after executescript in_transaction False rows seen by other connection 1
S04 right after connect in_transaction True
S04 after commit in_transaction True
S04 rows after close without commit 0
S05 after INSERT in_transaction False rows seen by other connection 1
S05 rows after rollback() 1
S05 explicit BEGIN then commit(): in_transaction True rows seen 1
S05 after SQL COMMIT rows seen 2
S06 isolation_level None after INSERT in_transaction False rows seen 1
```

Reading: in legacy mode the `INSERT` opened a transaction, a second connection saw nothing, and closing without `commit()` lost the row (S02). With `autocommit=True`, `commit()` did not end a `BEGIN` that the program wrote itself; only SQL `COMMIT` did (S05) ✅[^lab].

### 4.3 Context manager (S07, S16)

```text
S07 legacy after clean with: rows seen 1
S07 legacy after with that raised: rows seen 1 connection still usable 1
S07 False after clean with: rows seen 1
S07 False after with that raised: rows seen 1 connection still usable 1
S16 after closing(): execute ('ProgrammingError: Cannot operate on a closed database.', [])
```

### 4.4 Placeholders (S08)

```text
S08 qmark too few ('ProgrammingError: Incorrect number of bindings supplied. The current statement uses 2, and there are 1 supplied.', [])
S08 named with sequence ('ok', 1, ["DeprecationWarning: Binding 1 (':a') is a named parameter, but you supplied a sequence which requires nameless (qmark) placeholders. Starting with Python 3.14 an sqlite3.ProgrammingError will be raised.", ...])
S08 string formatting injection demo 3 vs placeholder 0
```

The injection line builds `WHERE a = 'x' OR '1'='1'` with `%` formatting, which matched all 3 rows; the same text bound through `?` matched none ✅[^lab].

### 4.5 Rows and types (S09 to S11)

```text
S09 Row type Row keys ['Name', 'radius'] r['RADIUS'] 1.5 r[0] a tuple(r) ('a', 1.5) dict(r) {'Name': 'a', 'radius': 1.5}
S09 cursor made before assignment returns ('a', 1.5)
S10 insert date/datetime with default adapters ('ok', 1, ['DeprecationWarning: The default date adapter is deprecated as of Python 3.12; ...', 'DeprecationWarning: The default datetime adapter is deprecated as of Python 3.12; ...'])
S10 read back without detect_types ('2026-12-04',)
S11 declared type point (Point(1.0, 2.0),) converter got bytes
S11 undeclared column stored as ('3;4',)
S11 colname [point] (Point(3.0, 4.0),)
```

### 4.6 Threads, warnings and the differences between interpreters (S08, S12 to S15)

```text
S12 other thread, check_same_thread default ('ProgrammingError: SQLite objects created in a thread can only be used in that same thread. ...', [])
S12 other thread, check_same_thread=False ('ok', (1,), [])
S15 sqlite3.version ('ok', '2.6.0', ['DeprecationWarning: version is deprecated and will be removed in Python 3.14'])
```

| Probe | 3.12.7 Windows | 3.13.0 Windows | 3.12.3 Ubuntu |
|---|---|---|---|
| S13 delete an unclosed connection | no warning ✅[^lab] | `ResourceWarning: unclosed database ...` ✅[^lab] | no warning ✅[^lab] |
| S14 `connect(":memory:", 5.0)` | no warning ✅[^lab] | `DeprecationWarning: Passing more than 1 positional argument to sqlite3.connect() is deprecated ...` ✅[^lab] | no warning ✅[^lab] |
| S08 `SELECT ?1, ?1` with `(7,)` | `(7, 7)`, no warning ✅[^lab] | `(7, 7)`, no warning ✅[^lab] | `(7, 7)` with `DeprecationWarning: Binding 1 ('?1') is a named parameter ...` (`out/wsl-3.12.3-run1.txt`) ✅[^lab] |

The S13 warning matches the 3.13 change "A `ResourceWarning` is emitted if `close()` is not called" ✅[^sqlite3] ✅[^wn313]. The S08 difference is a patch-level fix inside 3.12: `bind_parameters()` in v3.12.3 warns whenever SQLite reports a parameter name (`if (name != NULL)`) ✅[^src3123], while v3.12.7 skips names that start with `?` (`if (name != NULL && name[0] != '?')`) ✅[^src3127]. The check first appears in the v3.12.4 tag ✅[^src3124]. (Corrected on 2026-12-04: this sentence said which 3.12 patch release made the change "was not looked up" and marked it unverified.)

### 4.7 Not run: 3.14 and 3.15

From the docs only (not run on 3.14/3.15):

- 3.14: a sequence with named placeholders raises `ProgrammingError` ✅[^wn314] ✅[^sqlite3]; `sqlite3.version` and `version_info` are removed (use `sqlite_version`) ✅[^wn314].
- 3.15: every `connect()` parameter except `database` is keyword-only; negative sizes in `fetchmany()` and negative `arraysize` raise `ValueError`; deleting `row_factory` or `text_factory` is no longer allowed ✅[^sqlite3]. The 3.15 "What's New" page lists the `connect()` change under "Porting to Python 3.15", together with positional-only first parameters for `create_function()`, `create_aggregate()`, `set_authorizer()`, `set_progress_handler()` and `set_trace_callback()`; its sqlite3 module section covers the command-line interface (keyword and name completion, colours) ✅[^wn315]. (Corrected on 2026-12-04: this said the 3.15 "What's New" sqlite3 entries cover only the command-line interface; the porting section was missed.) the `autocommit` default is still `LEGACY_TRANSACTION_CONTROL` in the docs served on 2026-12-04 ✅[^sqlite3].

## 5. Reference & invariants

- In legacy mode, a transaction is opened only by `INSERT`, `UPDATE`, `DELETE` or `REPLACE` (S02) ✅[^sqlite3] ✅[^lab].
- `close()` never commits, in any mode tried (S02, S04) ✅[^lab]; with `autocommit=False` the docs state the rollback ✅[^sqlite3].
- `with con:` never closes (S07, S16) ✅[^sqlite3] ✅[^lab].
- Converters always receive `bytes` (S11) ✅[^sqlite3] ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall | What happens | Source |
|---|---|---|
| Expecting `with sqlite3.connect(...) as con:` to close the file | The block commits or rolls back only; the connection stays open | ✅[^sqlite3] ✅[^lab] |
| Forgetting `commit()` in legacy mode | The rows vanish at `close()` | ✅[^lab] |
| Calling `commit()` after your own `BEGIN` with `autocommit=True` | Nothing is committed; `in_transaction` stays `True` | ✅[^lab] |
| Building SQL with `%` formatting (or f-strings, which build the same text) | Injection: `'x' OR '1'='1'` matched every row; only `%` was run | ✅[^lab] |
| Relying on the default `date`/`datetime` adapters | Deprecated since 3.12; register your own | ✅[^wn312] |
| Assuming 3.14 or 3.15 switched to `autocommit=False` by default | Not so: the docs still say the change will come in a future release | ✅[^sqlite3] |
| Seeing `?1` warn on one 3.12 and not on another, and suspecting your own code | The interpreters differ: the check that skips `?NNN` names arrived in 3.12.4, so 3.12.3 warns and 3.12.7 does not | ✅[^src3123] ✅[^src3124] ✅[^src3127] |
| Sharing one connection across threads with `check_same_thread=False` and no lock | Allowed, but writes may need serializing by the caller | ✅[^sqlite3] |

## Verification status
- Verified: 81 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/sqlite3-2026-12-04/` — `probe_sqlite3.py` (S00 to S16), `run.sh`, `wsl_run.sh`, two runs on 2026-12-04 01:26 and 01:27 local time on CPython 3.12.7 and 3.13.0 (pyenv-win, Windows 11 Pro 10.0.26300 x64, SQLite 3.45.3) and Ubuntu 24.04's Python 3.12.3 (WSL, SQLite 3.45.1), `-I`; raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, §1 to §6. [^lab]
- [`sqlite3` — DB-API 2.0 interface for SQLite databases](https://docs.python.org/3/library/sqlite3.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1 to §6. [^sqlite3]
- [What's New In Python 3.12](https://docs.python.org/3/whatsnew/3.12.html) — Python Software Foundation, 2023, retrieved 2026-12-04. Rank 1. Backs: `Connection.autocommit` added, default adapters deprecated. [^wn312]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: `ResourceWarning` for unclosed connections. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: named placeholders with a sequence raise; `version` removed. [^wn314]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: 3.15 sqlite3 entries read (command-line interface). [^wn315]
- [CPython `Modules/_sqlite/cursor.c` at v3.12.3](https://github.com/python/cpython/blob/v3.12.3/Modules/_sqlite/cursor.c) — CPython core developers, 2024, read 2026-12-04. Rank 1. Backs: §4.6, the `if (name != NULL)` check. [^src3123]
- [CPython `Modules/_sqlite/cursor.c` at v3.12.4](https://github.com/python/cpython/blob/v3.12.4/Modules/_sqlite/cursor.c) — CPython core developers, 2024, read 2026-12-04. Rank 1. Backs: §4.6, the first 3.12 tag with the `name[0] != '?'` check. [^src3124]
- [CPython `Modules/_sqlite/cursor.c` at v3.12.7](https://github.com/python/cpython/blob/v3.12.7/Modules/_sqlite/cursor.c) — CPython core developers, 2024, read 2026-12-04. Rank 1. Backs: §4.6, the `name[0] != '?'` check. [^src3127]

## Related
- `python/standard-library/sqlite3-databases.md` — the typed concept doc synthesized from this dive.
- `python/standard-library/standard-library-tour.md` — the other standard modules.
- `python/errors-and-resources/` — `with` statements and closing resources.
- `python/python-versions-and-support.md` — which of 3.12 to 3.15 are still supported.

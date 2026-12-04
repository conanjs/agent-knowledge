---
schema: knowledge-doc/v1
type: concept
topic: python/standard-library
status: verified
applies-to: ["CPython 3.12 and 3.13 (run: 3.12.7, 3.13.0, Ubuntu 3.12.3)", "CPython 3.14 and 3.15 (from the docs, not run)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/standard-library/sqlite3-databases-deep-dive.md]
tags: [python, sqlite3, sqlite, transactions, autocommit, placeholders, sql-injection, row-factory, adapters, converters, check-same-thread]
ranked-sources: true
---

# SQLite databases with the sqlite3 module

## Summary
**TL;DR:** Open connections with `autocommit=False` (3.12+), the mode the docs recommend: a transaction is always open, `commit()` saves and starts the next, and `close()` throws away anything unsaved ✅[^sqlite3]. The default is still the legacy mode, up to 3.15 ✅[^sqlite3]. Always pass values through `?` or `:name` placeholders, use `sqlite3.Row` for rows by column name, and remember that `with con:` commits but never closes ✅[^sqlite3] ✅[^lab].
**Use this when:** you write Python code that reads or writes an SQLite file, see rows vanish after `close()`, get `ProgrammingError` about bindings or threads, or upgrade sqlite3 code to 3.14 or 3.15.
**Not this doc:** every probe's raw output and the version differences in detail → `python/standard-library/sqlite3-databases-deep-dive.md`; other standard modules → `python/standard-library/standard-library-tour.md`.

## Problem
`sqlite3` code that looks right loses data or breaks on upgrade:
- In the default legacy mode an `INSERT` opens a transaction that nobody commits, and `close()` discards the row ✅[^lab].
- `with sqlite3.connect("app.db") as con:` reads like it closes the file; it only commits or rolls back ✅[^sqlite3].
- A query built with `%` formatting matched every row when given `x' OR '1'='1` (SQL injection, where data is run as SQL) ✅[^lab]; an f-string builds the same text. (Corrected on 2026-12-04: this said the lab built the query "with `%` or an f-string"; only `%` was run.)
- Code that passes a tuple to `:name` placeholders only warns on 3.12 and 3.13 and raises `ProgrammingError` on 3.14 ✅[^lab] ✅[^wn314].

## Mental model
**Analogy:** the connection is a clerk filling a ledger in pencil. "Commit" inks the page. In legacy mode the clerk picks up the pencil only when you change rows; with `autocommit=False` the pencil is always in hand and a fresh page starts the moment you ink one; with `autocommit=True` every line is inked as it is written. Walking away (`close()`) erases whatever is still in pencil.

**Artifact** (run on 3.13.0, lines from `out/win-3.13.0-run1.txt` ✅[^lab]):
```python
con = sqlite3.connect(path)                    # legacy mode: autocommit == -1
con.execute("CREATE TABLE t(x)")               # in_transaction False  (DDL: no implicit BEGIN)
con.execute("INSERT INTO t VALUES (1)")        # in_transaction True   (implicit BEGIN)
con.close()                                    # rows after close without commit: 0

con = sqlite3.connect(path, autocommit=False)  # in_transaction True right after connect
con.commit()                                   # in_transaction True: the next one is open
```

## How it works
1. **Three modes.** `Connection.autocommit` is `LEGACY_TRANSACTION_CONTROL` (`-1`) by default, `False` for PEP 249 (the Python Database API Specification v2.0) behaviour, or `True` for SQLite's own autocommit ✅[^sqlite3] ✅[^lab]. The docs say the default will change to `False` "in a future Python release" ✅[^sqlite3]; `autocommit` arrived in 3.12 ✅[^wn312].
2. **Legacy mode.** With `isolation_level` not `None` (default `""`, meaning `DEFERRED`), a transaction opens before `INSERT`, `UPDATE`, `DELETE` or `REPLACE` only ✅[^sqlite3]. `CREATE TABLE` and `SELECT` left `in_transaction` `False` ✅[^lab]. `executescript()` commits any pending transaction first ✅[^sqlite3] ✅[^lab].
3. **`autocommit=False`.** `connect()`, `commit()` and `rollback()` each leave a new `BEGIN DEFERRED` transaction open, and `close()` rolls back ✅[^sqlite3] ✅[^lab].
4. **`autocommit=True`.** `commit()` and `rollback()` have no effect ✅[^sqlite3]: after a hand-written `BEGIN`, `commit()` left the row invisible to a second connection until SQL `COMMIT` ✅[^lab].
5. **`with con:`.** Commits when the block ends cleanly, rolls back on an exception, and does not open a transaction or close the connection ✅[^sqlite3]; the connection answered queries after a block that raised ✅[^lab]. Use `contextlib.closing()` to close ✅[^lab].
6. **Placeholders.** `paramstyle` is `qmark`; `?` needs a sequence of the right length and `:name` a mapping ✅[^sqlite3] ✅[^lab]. A wrong count raises `ProgrammingError: Incorrect number of bindings supplied` ✅[^lab].
7. **Rows.** Tuples by default; `con.row_factory = sqlite3.Row` gives rows with `keys()` and case-insensitive access by name, and affects only cursors made afterwards ✅[^sqlite3] ✅[^lab].
8. **Types.** `register_adapter()` converts your object to an SQLite value; `register_converter()` gets `bytes` back, and runs only with `detect_types=PARSE_DECLTYPES` (declared column type) or `PARSE_COLNAMES` (an `AS "q [type]"` alias) ✅[^sqlite3] ✅[^lab]. The built-in `date` and `datetime` adapters and converters warn as deprecated since 3.12 ✅[^wn312] ✅[^lab]; without `detect_types` a stored `date` came back as the string `'2026-12-04'` ✅[^lab].
9. **Threads.** By default a connection used from another thread raises `ProgrammingError`; `check_same_thread=False` allows it and leaves serializing writes to you ✅[^sqlite3] ✅[^lab].

## Worked example
One bank-style transfer with `autocommit=False`, and what each step leaves behind:

```python
import sqlite3
from contextlib import closing

with closing(sqlite3.connect("bank.db", autocommit=False)) as con:
    con.row_factory = sqlite3.Row
    con.execute("CREATE TABLE IF NOT EXISTS acct(name PRIMARY KEY, cents INTEGER)")
    con.executemany("INSERT OR IGNORE INTO acct VALUES (?, ?)", [("a", 1000), ("b", 0)])
    con.commit()                                  # table and two rows saved; a new transaction is open
    try:
        with con:                                 # one transfer = one transaction
            con.execute("UPDATE acct SET cents = cents - :n WHERE name = 'a'", {"n": 300})
            con.execute("UPDATE acct SET cents = cents + :n WHERE name = 'b'", {"n": 300})
    except sqlite3.Error:
        pass                                      # both updates rolled back together
    print([dict(r) for r in con.execute("SELECT * FROM acct")])
# closed here by closing(); anything not committed would be rolled back
```

Output on 3.12.7, 3.13.0 and Ubuntu 3.12.3 (`worked_example.py`, raw in `out/worked-example.txt`): `[{'name': 'a', 'cents': 700}, {'name': 'b', 'cents': 300}]` ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `close()` without `commit()`, legacy mode | Row lost (S02) | Implicit transaction never committed ✅[^lab] |
| `with sqlite3.connect(...) as con:` then use `con` | Still open (S07) | The context manager does not close ✅[^sqlite3] |
| Tuple with `:a, :b` placeholders | 3.12/3.13: works with `DeprecationWarning`; 3.14+: `ProgrammingError` (not run on 3.14) | ✅[^lab] ✅[^wn314] |
| `SELECT ?1, ?1` with `(7,)` | `(7, 7)`; warns on Ubuntu 3.12.3, not on 3.12.7 or 3.13.0 | `?NNN` is read as named; from 3.12.4 the warning skips names starting with `?` ✅[^sqlite3] ✅[^src3124] ✅[^src3127] ✅[^lab] |
| Connection deleted without `close()` | `ResourceWarning: unclosed database` on 3.13.0 only | Added in 3.13 ✅[^wn313] ✅[^lab] |
| `sqlite3.connect(":memory:", 5.0)` | `DeprecationWarning` on 3.13.0; keyword-only in 3.15 (not run on 3.15) | ✅[^lab] ✅[^sqlite3] |
| `sqlite3.version` | `'2.6.0'` with `DeprecationWarning` on 3.12/3.13; removed in 3.14 (not run on 3.14) | ✅[^lab] ✅[^wn314] |
| Assign `con.row_factory` after making a cursor | Old cursor still returns tuples (S09) | Factory is copied at cursor creation ✅[^sqlite3] ✅[^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `autocommit=False` | PEP 249 behaviour, recommended; never an accidental autocommit ✅[^sqlite3] | A transaction is always open, so call `commit()` or use `with con:` |
| Legacy default | No code change for old programs | Implicit `BEGIN` only for some statements; the default is announced to change ✅[^sqlite3] |
| `autocommit=True` | Each statement saved at once | `commit()`/`rollback()` do nothing; multi-statement atomicity needs hand-written `BEGIN`/`COMMIT` ✅[^sqlite3] ✅[^lab] |

## Takeaways
- Pass `autocommit=False` to `sqlite3.connect()` in new code on 3.12+. [rule-candidate]
- Never build SQL with `%`, `+` or f-strings; bind values with `?` or `:name`. [rule-candidate]
- Pass a mapping to `:name` placeholders and keyword arguments to `connect()`, so the code runs on 3.14 and 3.15. [rule-candidate]
- Close connections explicitly (`closing()` or `close()`); `with con:` is a transaction, not a close. [rule-candidate]
- Register your own adapters and converters instead of the deprecated `date`/`datetime` defaults.

## Verification status
- Verified: 58 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/sqlite3-2026-12-04/` — `probe_sqlite3.py` S00 to S16, two runs on 2026-12-04 on CPython 3.12.7 and 3.13.0 (Windows 11 x64, SQLite 3.45.3) and Ubuntu 24.04's 3.12.3 (WSL, SQLite 3.45.1), `-I`; raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases, Trade-offs. [^lab]
- [`sqlite3` — DB-API 2.0 interface for SQLite databases](https://docs.python.org/3/library/sqlite3.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: transaction modes, context manager, placeholders, rows, adapters and converters, threads, 3.15 changes. [^sqlite3]
- [What's New In Python 3.12](https://docs.python.org/3/whatsnew/3.12.html) — Python Software Foundation, 2023, retrieved 2026-12-04. Rank 1. Backs: `autocommit` added; default adapters deprecated. [^wn312]
- [What's New In Python 3.13](https://docs.python.org/3/whatsnew/3.13.html) — Python Software Foundation, 2024, retrieved 2026-12-04. Rank 1. Backs: `ResourceWarning` for unclosed connections. [^wn313]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: named placeholders with a sequence raise; `version` removed. [^wn314]
- [CPython `Modules/_sqlite/cursor.c` at v3.12.4](https://github.com/python/cpython/blob/v3.12.4/Modules/_sqlite/cursor.c) — CPython core developers, 2024, read 2026-12-04. Rank 1. Backs: Edge cases, the first 3.12 tag with the `name[0] != '?'` check. [^src3124]
- [CPython `Modules/_sqlite/cursor.c` at v3.12.7](https://github.com/python/cpython/blob/v3.12.7/Modules/_sqlite/cursor.c) — CPython core developers, 2024, read 2026-12-04. Rank 1. Backs: Edge cases, `?NNN` names skipped. [^src3127]
- `python/standard-library/sqlite3-databases-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/standard-library/sqlite3-databases-deep-dive.md` — every probe, its raw output, and the 3.12.3 against 3.12.7 source difference.
- `python/standard-library/standard-library-tour.md` — the other standard modules.
- `python/python-versions-and-support.md` — which Python versions are still supported.

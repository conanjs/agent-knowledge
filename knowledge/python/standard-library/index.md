---
schema: topic-index/v1
kind: subtopic
topic: python/standard-library
last-updated: 2026-12-04
---

# Python standard library essentials

The modules a working programmer reaches for daily, following the Python Tutorial's two-part "Brief tour of the standard library": files and the OS, processes, command-line arguments, text, math, data formats, compression, internet access and collections, as a task-ordered catalog; then areas deep enough for their own docs: regular expressions, dates and times, `sqlite3` databases, sockets and network clients, and `pickle`. Measured in CPython 3.15.2, with no network access in the probes, except the `sqlite3`, network-client and `pickle` docs, run on CPython 3.12 and 3.13 (network checks against loopback servers only) with the 3.14 and 3.15 changes taken from the documentation. Not covered: threading, logging, weak references and testing (each has its own `python/` doc, linked from the catalog).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [standard-library-tour.md](standard-library-tour.md) | reference | Task-ordered catalog of the Tutorial's standard-library tour modules, with key calls run in the lab and documented gotchas per module | verified |
| [regular-expressions.md](regular-expressions.md) | concept | The `re` module: raw strings, `prefixmatch`/`search`/`fullmatch`, `findall` shapes, groups, lookaround, Unicode flags, and backtracking blow-ups fixed with possessive quantifiers | verified |
| [dates-and-times.md](dates-and-times.md) | concept | `datetime` naive vs aware, `zoneinfo` and `tzdata`, wall-clock `timedelta` arithmetic across DST and `fold`, ISO and `strptime` parsing, and which clock measures durations | verified |
| [sqlite3-databases.md](sqlite3-databases.md) | concept | `sqlite3` transactions (legacy default, `autocommit=False`, `autocommit=True`), `with con:` commits but never closes, placeholders and their 3.14 and 3.15 changes, `sqlite3.Row`, adapters and converters, `check_same_thread`; run on 3.12.7, 3.13.0 and Ubuntu 3.12.3 | verified |
| [sqlite3-databases-deep-dive.md](sqlite3-databases-deep-dive.md) | deep-dive | The sqlite3 lab notebook: 17 probes on three interpreters with their raw output, the 3.13 warnings, a `?1` placeholder difference traced to the CPython source of 3.12.3 against 3.12.7, and the 3.14 and 3.15 changes from the docs | draft |
| [sockets-and-network-clients.md](sockets-and-network-clients.md) | concept | TCP sockets as byte streams (framing, `b""` at close, timeouts, refused connections), `urllib.request` and `http.client` errors and redirects, and TLS clients with `create_default_context()`, including the 3.13 `VERIFY_X509_STRICT` failures on home-made test certificates; run on loopback | draft |
| [pickle-serialization.md](pickle-serialization.md) | concept | `pickle` protocols (default 4, 5 from 3.14), pickling by name, shared references, `__getstate__`/`__setstate__`/`__reduce__`, `copyreg`, out-of-band buffers, and why unpickling untrusted data runs code, with a `find_class` allow-list | verified |
| [network-clients-and-pickle-deep-dive.md](network-clients-and-pickle-deep-dive.md) | deep-dive | The lab notebook for sockets, HTTP and TLS clients and `pickle`: 34 probes (N00 to N30, P00 to P09) run twice on three interpreters against loopback servers, with raw output and the 3.12 against 3.13 differences | draft |

## References
- [Brief Tour of the Standard Library](https://docs.python.org/3/tutorial/stdlib.html) — Python Software Foundation, living. Backs: subtopic scope.
- [Brief Tour of the Standard Library — Part II](https://docs.python.org/3/tutorial/stdlib2.html) — Python Software Foundation, living. Backs: subtopic scope.

## Related
- `javascript/regular-expressions/regular-expressions-deep-dive.md` — regex theory shared across engines.
- `python/learning-path.md` — the order to read the `python/` docs in.

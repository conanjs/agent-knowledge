---
schema: topic-index/v1
kind: subtopic
topic: python/tooling
last-updated: 2026-12-03
---

# Python tooling in the standard library

The testing, debugging, logging and measuring tools that ship with CPython 3.15, as a lookup catalog of modules, commands and flags, plus a how-to for configuring logging in an application. Not covered: third-party tools such as pytest, coverage or IDE debuggers.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [logging-configuration.md](logging-configuration.md) | how-to | Configure application logging with one `dictConfig`: a `QueueHandler` whose listener you start, a `contextvars` request-ID filter, JSON lines, worker processes that send records to one writer, and rotation by that writer only; lab on CPython 3.15.2 (Windows, both builds; Linux container) | verified |
| [testing-debugging-and-profiling.md](testing-debugging-and-profiling.md) | reference | Catalog of the 3.15 standard-library testing, debugging and measuring tools: `unittest`, `mock`, `doctest`, `pdb`, `faulthandler`, `-X dev`, `-W`, `logging`, `timeit`, `profiling`, `tracemalloc`, `sys.monitoring` | verified |

## References
- [Development Tools](https://docs.python.org/3/library/development.html) — Python Software Foundation, living. Backs: subtopic scope.
- [Debugging and Profiling](https://docs.python.org/3/library/debug.html) — Python Software Foundation, living. Backs: subtopic scope.
- [Logging Cookbook](https://docs.python.org/3/howto/logging-cookbook.html) — Python Software Foundation, living. Backs: subtopic scope (logging configuration).

## Related
- `testing/` — testing techniques across languages.
- `python/learning-path.md` — the order to read the `python/` docs in.

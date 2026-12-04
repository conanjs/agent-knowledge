---
schema: topic-index/v1
kind: subtopic
topic: python/tooling
last-updated: 2026-12-04
---

# Python tooling in the standard library

The testing, debugging, logging and measuring tools that ship with CPython 3.15, as a lookup catalog of modules, commands and flags, a how-to for configuring logging in an application, and the default interactive shell (PyREPL). Not covered: third-party tools such as pytest, coverage or IDE debuggers.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [interactive-shell.md](interactive-shell.md) | reference | The default interactive shell (PyREPL, 3.13+): keys (auto-indent, Tab completion, F1 help, F2 history, F3 paste mode), `exit` without parentheses, the switches (`PYTHON_BASIC_REPL`, `PYTHON_HISTORY`, `PYTHON_COLORS`, `NO_COLOR`, `PYTHONSTARTUP`) and the 3.13 to 3.15 timeline; run through a pty on 3.15.2 | verified |
| [interactive-shell-deep-dive.md](interactive-shell-deep-dive.md) | deep-dive | The lab notebook for the shell: four pty sessions with every keystroke and the raw terminal bytes, PyREPL against the basic REPL, color codes, completion, paste mode and history | draft |
| [logging-configuration.md](logging-configuration.md) | how-to | Configure application logging with one `dictConfig`: a `QueueHandler` whose listener you start, a `contextvars` request-ID filter, JSON lines, worker processes that send records to one writer, and rotation by that writer only; lab on CPython 3.15.2 (Windows, both builds; Linux container) | verified |
| [testing-debugging-and-profiling.md](testing-debugging-and-profiling.md) | reference | Catalog of the 3.15 standard-library testing, debugging and measuring tools: `unittest`, `mock`, `doctest`, `pdb`, `faulthandler`, `-X dev`, `-W`, `logging`, `timeit`, `profiling`, `tracemalloc`, `sys.monitoring` | verified |

## References
- [Development Tools](https://docs.python.org/3/library/development.html) — Python Software Foundation, living. Backs: subtopic scope.
- [Debugging and Profiling](https://docs.python.org/3/library/debug.html) — Python Software Foundation, living. Backs: subtopic scope.
- [The Python Tutorial, 16. Appendix](https://docs.python.org/3/tutorial/appendix.html) — Python Software Foundation, living. Backs: subtopic scope (interactive shell).
- [Logging Cookbook](https://docs.python.org/3/howto/logging-cookbook.html) — Python Software Foundation, living. Backs: subtopic scope (logging configuration).

## Related
- `testing/` — testing techniques across languages.
- `python/learning-path.md` — the order to read the `python/` docs in.

---
schema: topic-index/v1
kind: subtopic
topic: python/best-practices
last-updated: 2026-12-02
---

# Python best practices

Practices for writing Python, in small catalogs: idioms and style, functions and application programming interface (API) design, classes and data modeling, errors and exceptions, type hints, performance, memory, concurrency and synchronization, security, text and data formats, project structure and packaging, and testing, logging and debugging. Each practice names the situation in the code, what to prefer, when it matters (the Applies value: `always`, `hot path`, `large data`, `startup`, `untrusted input`, `library code`, `min version`, `free-threaded`, or `no gain` when the advice was measured to make no useful difference), and its evidence: a run in the CPython 3.15.2 lab of this knowledge base (on the default build; the performance and memory evidence and the thread examples of the concurrency evidence also on the free-threaded build), or a statement of an official source (the Python documentation, Python Enhancement Proposals (PEPs), the typing and packaging guides). The lab notebook, `python-best-practices-lab-deep-dive.md`, holds every script and output; the concurrency catalog's evidence is in `python/concurrency/synchronization-deep-dive.md`. These are documents for readers, not installed agent skills or rules that a check enforces. Not covered: how the language works (the other `python/` subtopics explain it, and the catalogs link to them) and third-party tools and frameworks.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [idioms-and-style.md](idioms-and-style.md) | reference | Nineteen practices: iteration, unpacking, comprehensions, `is None` and truthiness, `isinstance`, dict idioms, EAFP, f-strings, sort keys, `any`/`all`, `itertools`, `:=`, shadowed built-ins, PEP 8 names, layout and imports, named lambdas, PEP 257 docstrings, public and internal names (`PY-I`) | verified |
| [functions-and-api-design.md](functions-and-api-design.md) | reference | Eleven practices: keyword-only and positional-only parameters, `None` and sentinel defaults, raising instead of error codes, unchanged arguments, one-pass results, late-binding closures, picklable callables, `functools.wraps`, deprecation warnings, `singledispatch` (`PY-F`) | verified |
| [classes-and-data-modeling.md](classes-and-data-modeling.md) | reference | Fourteen practices: dataclasses, frozen value objects, mutable defaults, equality and hashing, properties, class-method constructors, `repr`, enums, `__init_subclass__`, ABCs, `NotImplemented`, the cost of `total_ordering`, `with` instead of `__del__`, `NamedTuple` (`PY-C`) | verified |
| [errors-and-exceptions.md](errors-and-exceptions.md) | reference | Thirteen practices: narrow `try`, no bare `except`, chaining, one exception hierarchy per package, `assert`, nothing leaving `finally`, `suppress`, notes, `except*`, exit codes, `CancelledError`, stored exceptions, warnings (`PY-E`) | verified |
| [type-hints.md](type-hints.md) | reference | Thirteen practices: what to annotate, built-in generics and union shorthand, abstract parameters and concrete returns, `object` before `Any`, PEP 695 and `type`, lazy annotations, no run-time enforcement, `assert_never`, `TypeIs`, `@override`, `cast` and ignores, `NewType`, `Self` and `ParamSpec` (`PY-Y`) | verified |
| [performance.md](performance.md) | reference | Seventeen practices, sixteen of them measured on both builds: profile first, sets for membership, `deque`, `join`, comprehensions, built-ins, aliased methods now slower, locals in hot loops, `try` versus `get` by miss rate, `heapq`, key functions, caches, compiled patterns, flattening, formatting as no gain, call overhead, the free-threaded build's single-thread cost (`PY-P`) | verified |
| [memory.md](memory.md) | reference | Thirteen practices, eleven of them measured on both builds: streaming, `__slots__`, `array`, `memoryview`, `lru_cache` on methods, bounded caches, weak back-references, `tracemalloc` diffs, shallow `getsizeof`, interning, instance dictionaries, the free-threaded build's memory, `gc.freeze` (`PY-M`) | verified |
| [security.md](security.md) | reference | Nineteen practices: `secrets`, `compare_digest`, password hashing, `pickle`, `eval` and `literal_eval`, shell injection, archive filters, path traversal, XML and Expat, temporary and secret files, SQL placeholders, TLS, format strings, size limits, safe import path, audit hooks, secrets in `repr`, the security-notes list (`PY-S`) | verified |
| [text-files-and-data-formats.md](text-files-and-data-formats.md) | reference | Thirteen practices: explicit encodings, decoding at the edge, CSV `newline=''`, streaming files, atomic replace, TOML in binary mode, JSON options, `Decimal` from strings, aware datetimes, `struct` byte order, casefold and normalization, `with`, `shutil` copies (`PY-T`) | verified |
| [modules-packaging-and-projects.md](modules-packaging-and-projects.md) | reference | Thirteen practices: one environment per project, `pyproject.toml`, `src` layout, locks versus ranges, no import-time work, `-m`, import cycles, package data, versions from metadata, import time and `lazy import`, shadowed modules, `py.typed`, `__main__.py` (`PY-D`) | verified |
| [testing-logging-and-debugging.md](testing-logging-and-debugging.md) | reference | Fourteen practices: warnings as errors, where to patch, `autospec`, subtests, cleanups, deterministic tests, module loggers, lazy log arguments, `logger.exception`, queue handlers, `faulthandler`, `breakpoint()`, `doctest`, `--durations` (`PY-Q`) | verified |
| [concurrency-and-synchronization.md](concurrency-and-synchronization.md) | reference | Sixteen practices: the model by bottleneck, one lock per multi-step update, bounded queues with `shutdown()`, `wait_for`, lock order and timeouts, bounded semaphores, stop events, executor errors, `ContextVar` versus `threading.local`, thread-safe calls into the event loop, `Value` locks and `Manager` cost, shared memory, draining before `join`, the free-threaded build, caches that run twice, signals (`PY-K`) | verified |
| [python-best-practices-lab-deep-dive.md](python-best-practices-lab-deep-dive.md) | deep-dive | The lab notebook behind the catalogs above: the properties of Python the practices follow from, the lab method and the Applies legend, the mechanisms with their sources, every probe script with its verbatim output on both builds, and the misconceptions the lab overturned | verified |

## References
- [PEP 8 – Style Guide for Python Code](https://peps.python.org/pep-0008/) — Guido van Rossum, Barry Warsaw, Alyssa Coghlan, 2001. Backs: subtopic scope (style).
- [Python 3.15.2 documentation](https://docs.python.org/3/) — Python Software Foundation, living. Backs: subtopic scope.
- `python/python-lab-setup.md` — the lab every measured practice ran in.

## Related
- `python/learning-path.md` — where the language itself is taught, before these practices.
- `python/concurrency/` — threads, processes, `asyncio` and synchronization explained.
- `javascript/best-practices/` — the same kind of catalogs for JavaScript and TypeScript.
- `performance/code-review/` — language-neutral performance problem classes.

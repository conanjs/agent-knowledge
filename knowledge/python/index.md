---
schema: topic-index/v1
kind: topic
topic: python
last-updated: 2026-12-04
---

# Python, the language

The Python language and its standard library, from the basics to the internals, written in our own words from the official documentation (the Python Tutorial, the Language Reference, the Library Reference, the HOWTOs and the PEPs) and checked by running every behaviour in CPython 3.15.2 (the default build, the free-threaded build `python3.15t`, and the official `python:3.15.2-slim` container for `pip`). Corrected on 2026-12-04: the docs added on 2026-12-04 differ; the `sqlite3`, network-client and `pickle` docs ran on CPython 3.12.7, 3.13.0 and 3.12.3, not 3.15.2, and the version-support docs ran only `python -VV`; `learning-path.md` (Lookup notes) lists each lab. The docs go from objects, names and control flow, through data structures, modules, errors and classes, to iteration, decorators, descriptors, metaclasses, memory management, bytecode, threads, synchronization and `asyncio`, and type hints, and end with best-practice catalogs that turn the mechanisms into choices. Start with `learning-path.md`, which also maps every chapter of the Python Tutorial to the doc that covers it. Not covered: third-party frameworks and tools (web frameworks, NumPy, pytest; type checkers only in `typing/typing-libraries-and-stubs.md`, which runs mypy and pyright on a library) and embedding Python in C. Corrected on 2026-12-04: "type checkers" was listed as not covered without that exception.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [learning-path.md](learning-path.md) | reference | Ten stages with an exercise and a self-check each, plus a map of every Python Tutorial chapter to the doc that covers it and the topics not covered yet | verified |
| [python-lab-setup.md](python-lab-setup.md) | how-to | Install CPython 3.15.2 and the free-threaded `python3.15t` with Homebrew, run probes with `python3.15 -I`, and use the `python:3.15.2-slim` container for `pip` (the bottles' `pyexpat` fails on macOS 26.1) | verified |
| [python-versions-and-support.md](python-versions-and-support.md) | reference | Status of every CPython branch on 2026-12-04 (3.15 and 3.14 bugfix; 3.13, 3.12, 3.11 security; 3.10 end-of-life), the five phases of PEP 602, and the headline features of 3.12 to 3.15 | draft |
| [python-versions-and-support-deep-dive.md](python-versions-and-support-deep-dive.md) | deep-dive | How the yearly release calendar works, the bugfix-to-security dates worked out, the 3.13 switch to two years of bug fixes, and where the local 3.12.7, 3.13.0 and Ubuntu 3.12.3 interpreters sit | draft |

## Subtopics
| Subtopic | Summary |
|---|---|
| [fundamentals/](fundamentals/index.md) | Objects, names and scalar types; control flow and `match`; functions, scopes and closures |
| [data-structures/](data-structures/index.md) | Lists, tuples and sequences; dicts, sets and hashing; strings, bytes and formatting |
| [modules-and-packaging/](modules-and-packaging/index.md) | Modules, packages and the import system; virtual environments, `pyproject.toml` and wheels; building and publishing a package |
| [errors-and-resources/](errors-and-resources/index.md) | Exceptions, chaining and exception groups; `with`, `contextlib` and file I/O |
| [classes/](classes/index.md) | Classes, inheritance and the MRO; special methods; dataclasses, enums and ABCs |
| [iteration-and-functional/](iteration-and-functional/index.md) | Iterators, generators and `itertools`; decorators and `functools` |
| [standard-library/](standard-library/index.md) | A task-ordered tour of the standard library; regular expressions; dates and times |
| [metaprogramming/](metaprogramming/index.md) | Descriptors and attribute lookup; metaclasses and class creation |
| [runtime/](runtime/index.md) | Reference counting and the garbage collector; bytecode, `.pyc` files and the adaptive interpreter |
| [concurrency/](concurrency/index.md) | Threads, processes and the GIL; subinterpreters and `InterpreterPoolExecutor`; `asyncio` coroutines and tasks; synchronization primitives for threads, processes and tasks, with their lab evidence |
| [typing/](typing/index.md) | Type hints, generics and annotations; protocols, `TypedDict` and narrowing; shipping types from a library (`py.typed`, stubs, overloads) |
| [extending/](extending/index.md) | C extension modules (multi-phase init, the 3.15 `PyModExport_` hook, `Py_mod_gil`, `abi3` and `abi3t`) and `ctypes` |
| [tooling/](tooling/index.md) | Testing, debugging, logging and profiling tools in the standard library; configuring logging for an application (`dictConfig`, queues, request IDs, several processes, rotation); the interactive shell (PyREPL) |
| [best-practices/](best-practices/index.md) | Practices for writing Python in twelve catalogs (idioms and style, functions, classes, errors, type hints, performance, memory, concurrency, security, text and data formats, projects, testing and logging), each backed by the CPython 3.15.2 lab (on both builds where threads, memory or speed are involved), an official source, or both |

## References
- [Python 3 documentation](https://docs.python.org/3/) (3.15.2 when these docs were written) — Python Software Foundation, living. Backs: topic scope.
- [The Python Tutorial](https://docs.python.org/3/tutorial/index.html) — Python Software Foundation, living. Backs: topic structure and the chapter map.

## Related
- `floating-point/` — how Python floats are stored and rounded (IEEE 754).
- `concurrency/` — cross-language structured concurrency, blocking in async runtimes, data races.
- `error-handling/` — cross-language error design.
- `javascript/` — the same curriculum for JavaScript.

---
schema: topic-index/v1
kind: subtopic
topic: python/extending
last-updated: 2026-12-04
---

# Extending Python with C

Calling C from CPython: extension modules written against the C API (single-phase and multi-phase initialization, the 3.15 `PyModExport_` hook, per-module state, the `Py_mod_gil` and `Py_mod_multiple_interpreters` slots, the Limited API with the `abi3` and `abi3t` stable ABIs) and `ctypes` for calling ordinary C libraries. Measured in CPython 3.15.2 (default build) with gcc in the official `python:3.15` image; the free-threaded build is covered from the docs only. Not covered: Cython, cffi, pybind11, nanobind and PyO3, embedding Python in a C program, and build back ends (setuptools, meson-python, scikit-build-core).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [c-extensions-and-ctypes.md](c-extensions-and-ctypes.md) | concept | How an extension module is found, initialized and called; multi-phase init and the 3.15 export hook; the slots that free-threading and subinterpreters need; version-specific, `abi3` and `abi3t` builds; `ctypes` signatures, structures, callbacks and `errno`, with the wrong values the defaults gave | verified |
| [c-extensions-and-ctypes-deep-dive.md](c-extensions-and-ctypes-deep-dive.md) | deep-dive | The lab notebook: three compiled modules (multi-phase, `abi3`, `PyModExport`) and a C library probed on 3.15.2, symbol lists, the 3.14 and 3.15 `ctypes` changes, and what was not run | draft |

## References
- [Extending and Embedding the Python Interpreter](https://docs.python.org/3/extending/index.html) — Python Software Foundation, living. Backs: subtopic scope.
- [Python/C API Reference Manual](https://docs.python.org/3/c-api/index.html) — Python Software Foundation, living. Backs: subtopic scope.
- [ctypes — A foreign function library for Python](https://docs.python.org/3/library/ctypes.html) — Python Software Foundation, living. Backs: subtopic scope.

## Related
- `python/concurrency/subinterpreters.md` — subinterpreters, which only load modules that declare support.
- `python/learning-path.md` — the order to read the `python/` docs in.

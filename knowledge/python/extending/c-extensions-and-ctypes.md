---
schema: knowledge-doc/v1
type: concept
topic: python/extending
status: verified
applies-to: ["CPython 3.15 (run: 3.15.2, official python:3.15 image, default GIL build, gcc 14.2.0)", "free-threaded build and Windows: from the docs only, not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/extending/c-extensions-and-ctypes-deep-dive.md]
tags: [python, c-api, extension-modules, multi-phase-init, pymodexport, py-mod-gil, stable-abi, abi3, abi3t, ctypes]
ranked-sources: true
---

# Calling C from Python: extension modules and ctypes

## Summary
**TL;DR:** An extension module is C code compiled against the C API that the import system loads like a module; `ctypes` loads an ordinary C library at run time and calls it with the types you declare ✅[^ext] ✅[^ctypes]. Write new modules with multi-phase init (or, from 3.15, the `PyModExport_` hook), keep state per module, and declare `Py_mod_gil` and `Py_mod_multiple_interpreters`, so that a free-threaded build can import them without turning the GIL back on and interpreters with their own GIL can load them ✅[^extmod] ✅[^capimod] ✅[^ftext] ✅[^lab]. (Corrected on 2026-12-04: this said the slots let free-threaded builds and subinterpreters "load them"; without the slots a free-threaded build still loads the module but enables the GIL, and subinterpreters that share the main GIL load it too.) In `ctypes`, always set `argtypes` and `restype`: nothing checks them, and the defaults gave wrong numbers in the lab ✅[^ctypes] ✅[^lab].
**Use this when:** you need C speed or a C library from Python, read or write a module's init code, pick a build target (version-specific, `abi3`, `abi3t`), or a `ctypes` call returns nonsense.
**Not this doc:** every probe and its raw output, and the free-threaded details → `python/extending/c-extensions-and-ctypes-deep-dive.md`; subinterpreters themselves → `python/concurrency/subinterpreters.md`.

## Problem
- A `ctypes` call to `double half(double)` returned `1` for `3.0`, and a function returning `2**40 + 1` returned `1`, with no error, until `restype` was set ✅[^lab].
- An extension written in the old single-phase style keeps global state, cannot load in a subinterpreter, and is soft deprecated in 3.15 ✅[^extmod] ✅[^capimod].
- A module that does not declare `Py_mod_gil` re-enables the GIL, with a warning, when a free-threaded interpreter imports it ✅[^ftext], unless the GIL is forced off with `PYTHON_GIL=0` or `-X gil=0` ✅[^cmdline].
- An `abi3` wheel does not load on free-threaded Python, which recognizes only `abi3t` ✅[^stable].

## Mental model
**Analogy:** an extension module is a part machined to the interpreter's own drawings and fitted inside it; it speaks Python objects and Python exceptions. `ctypes` is an adapter cable to a device that has never heard of Python: you label every pin, and a wrong label still plugs in, only the signal is garbage.

**Artifact** (the lab's `spam.c`, multi-phase init, abridged ✅[^lab]):
```c
static PyModuleDef_Slot spam_slots[] = {
    {Py_mod_exec, spam_exec},                                   /* fills the module */
    {Py_mod_multiple_interpreters, Py_MOD_PER_INTERPRETER_GIL_SUPPORTED},
    {Py_mod_gil, Py_MOD_GIL_NOT_USED},
    {0, NULL}
};
static struct PyModuleDef spam_def = {
    .m_base = PyModuleDef_HEAD_INIT, .m_name = "spam",
    .m_size = sizeof(spam_state),                               /* per-module state */
    .m_methods = spam_methods, .m_slots = spam_slots, /* … */
};
PyMODINIT_FUNC PyInit_spam(void) { return PyModuleDef_Init(&spam_def); }
```

## How it works
1. **Finding the file.** `import spam` looks on `sys.path` for `spam` plus a suffix from `importlib.machinery.EXTENSION_SUFFIXES` ✅[^extmod]; on 3.15.2 for Linux these were `.cpython-315-x86_64-linux-gnu.so`, `.abi3-x86_64-linux-gnu.so`, `.abi3.so`, `.abi3t-x86_64-linux-gnu.so`, `.abi3t.so` and `.so` ✅[^lab].
2. **The hook.** Python calls `PyModExport_spam()` (3.15) if present, else `PyInit_spam()`; with both, `PyInit_` is ignored, and since 3.15 the `PyInit_` function is soft deprecated, with no plan to remove it ✅[^extmod]. In the lab the two modules exported `PyInit_spam` and `PyModExport_spam315` respectively ✅[^lab].
3. **Capability check.** `Py_mod_abi`, `Py_mod_gil` and `Py_mod_multiple_interpreters` are checked before any module code runs ✅[^extmod]. Defaults: `Py_MOD_GIL_USED` and `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED` ✅[^capimod]. For the second, on 3.15.2 a multi-phase module without the slot behaved like one declaring `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED`: `ImportError` in a `concurrent.interpreters` interpreter (own GIL), imported in subinterpreters sharing the main GIL ✅[^p1rerun] (`research/python/subinterpreters-2026-12-04/t200-rerun/out/run1.txt:10, 11, 13–24`).
4. **Create and execute.** Python creates the module, inserts it in `sys.modules`, and runs `Py_mod_exec` ✅[^extmod]. Because a module can be instantiated more than once (re-import, subinterpreters), state lives in per-module state ✅[^extmod].
5. **Calls.** Each C function parses its arguments (`PyArg_ParseTuple(args, "ll", &a, &b)`) and returns a new object, or `NULL` with an exception set ✅[^ext]; in the lab a wrong argument type raised `TypeError` and the module's own exception reached Python ✅[^lab].
6. **ABI target.** Defining `Py_LIMITED_API` (for example `0x030F0000`) before `Python.h` restricts the code to the Limited API and produces an `abi3` module that runs on that version and later, non-free-threaded builds; `abi3t` (3.15) is the free-threaded counterpart ✅[^stable]. The same `spam.c` built both ways and behaved the same ✅[^lab].
7. **ctypes.** `CDLL` loads a library and releases the GIL around each call ✅[^ctypes]. The return type defaults to C `int`, and without `argtypes` arguments are not checked ✅[^ctypes].

## Worked example
One C library, `libdemo.so`, called from Python on 3.15.2 (probes E03 and E04, `out/run1.txt` ✅[^lab]):

```python
import ctypes
lib = ctypes.CDLL("/tmp/build/libdemo.so")
lib.half(3.0)                    # ArgumentError: Don't know how to convert parameter 1
lib.half.argtypes = [ctypes.c_double]
lib.half(3.0)                    # 1           (restype is still c_int)
lib.half.restype = ctypes.c_double
lib.half(3.0)                    # 1.5
lib.big()                        # 1           (int64 2**40 + 1 read as c_int)
lib.big.restype = ctypes.c_int64
lib.big()                        # 1099511627777

class Point(ctypes.Structure):
    _fields_ = [("x", ctypes.c_int), ("y", ctypes.c_int)]
lib.manhattan.argtypes = [ctypes.POINTER(Point)]
lib.manhattan(ctypes.byref(Point(3, -4)))       # 7

CB = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_int)
keep = CB(lambda v: v * 10)      # hold the reference while C may call it
lib.apply.argtypes = [CB, ctypes.c_int]
lib.apply(keep, 4)               # 41
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `restype` left at default | Wrong value, no error (`1` for `1.5`) | Default return type is C `int` ✅[^ctypes] ✅[^lab] |
| Wrong `argtypes` | Can corrupt memory or crash | `ctypes` cannot check the real signature ✅[^ctypes] |
| `CFUNCTYPE` object garbage-collected | Crash at the next callback | `ctypes` keeps no reference ✅[^ctypes] |
| `errno` after a failing C call | Read with `use_errno=True` and `get_errno()` (`2` in the lab) | Thread-local copy kept by `ctypes` ✅[^ctypes] ✅[^lab] |
| Complex types on 3.15 | `_type_` is `'Zf'`, `'Zd'`, `'Zg'` (was `F`, `D`, `G`) | NumPy compatibility ✅[^wn315] ✅[^lab] |
| `ctypes.util.find_library()` | Returned `libc.so.6`; soft deprecated in 3.15 | Platform-dependent lookup ✅[^ctypes] ✅[^lab] |
| Module with `m_size = -1` (single-phase) | Not loadable in subinterpreters | Global state ✅[^capimod] |
| Multi-phase or export-hook module in a subinterpreter | Loaded and ran | Declares `PER_INTERPRETER_GIL_SUPPORTED` ✅[^lab] |
| No `Py_mod_gil` on a free-threaded build | Warning, GIL enabled (not run); `PYTHON_GIL=0` or `-X gil=0` forces it off ✅[^cmdline] | Default is `Py_MOD_GIL_USED` ✅[^ftext] ✅[^capimod] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Version-specific extension | Full C API, inline macros | One build per minor version and per build kind ✅[^stable] |
| `abi3` extension | One build for 3.x and later | Limited API only, no inlining; not loadable on free-threaded builds ✅[^stable] |
| `abi3` + `abi3t` (3.15+) | One build for both kinds of build | Stricter API limits than `abi3` ✅[^stable] |
| `ctypes` | No compiler, no C API; any C library | No signature checking; mistakes crash the process ✅[^ctypes] |

## Takeaways
- Use multi-phase init (or `PyModExport_` on 3.15+) with per-module state; never write new single-phase modules. [rule-candidate]
- Declare `Py_mod_gil` and `Py_mod_multiple_interpreters` in every new extension module. [rule-candidate]
- In `ctypes`, set `argtypes` and `restype` for every function before the first call, and keep callback objects referenced. [rule-candidate]
- Ship `abi3t` alongside or instead of `abi3` if free-threaded users matter.

## Verification status
- Verified: 50 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/c-extensions-2026-12-04/` — `spam.c` (multi-phase, version-specific and `abi3`), `spam315.c` (`PyModExport`), `demo.c` (C library), `probe_ext.py` E00 to E06, two identical runs on 2026-12-04 in `python:3.15` (CPython 3.15.2, gcc 14.2.0); raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases. [^lab]
- Lab re-run for T-200 (subinterpreters lab): `research/python/subinterpreters-2026-12-04/t200-rerun/` — a multi-phase module (`multiphase.c`) built without `Py_mod_multiple_interpreters` and with each of two slot values, imported in main, in `concurrent.interpreters` interpreters and in shared-GIL subinterpreters; two identical runs on 2026-12-04 in `python:3.15` (CPython 3.15.2, gcc 14.2.0); raw outputs in `out/`. Rank 1 (primary measurement). Backs: How it works step 3 (`Py_mod_multiple_interpreters` default). [^p1rerun]
- [Extending Python with C or C++](https://docs.python.org/3/extending/extending.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: argument parsing, error returns. [^ext]
- [Defining extension modules](https://docs.python.org/3/c-api/extension-modules.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: hooks, init phases, per-module state, file names. [^extmod]
- [Module Objects](https://docs.python.org/3/c-api/module.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: slot defaults, `m_size = -1`. [^capimod]
- [C API Stability](https://docs.python.org/3/c-api/stable.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: Limited API, `abi3`, `abi3t`. [^stable]
- [C API Extension Support for Free Threading](https://docs.python.org/3/howto/free-threading-extensions.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: `Py_mod_gil` warning and GIL re-enable. [^ftext]
- [Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: `PYTHON_GIL` and `-X gil`. [^cmdline]
- [`ctypes` — A foreign function library for Python](https://docs.python.org/3/library/ctypes.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: loading, defaults, callbacks, `errno`, `find_library`. [^ctypes]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: complex type codes. [^wn315]
- `python/extending/c-extensions-and-ctypes-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/extending/c-extensions-and-ctypes-deep-dive.md` — every probe, the symbol lists, and what was not run.
- `python/concurrency/subinterpreters.md` — extension modules that refuse to load in subinterpreters.
- `python/concurrency/threads-processes-and-the-gil.md` — the free-threaded build.

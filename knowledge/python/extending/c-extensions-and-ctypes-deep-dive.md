---
schema: deep-dive/v1
topic: python/extending
status: draft
applies-to: ["CPython 3.15.2 (official python:3.15 image, Debian 13, amd64, default GIL build) with gcc 14.2.0, lab of 2026-12-04", "Python 3.15 documentation (Extending, C API module and stable-ABI pages, free-threading HOWTO, ctypes) as served on 2026-12-04; free-threaded build not run", "System V AMD64 psABI (x86-64-ABI source at commit e1ce0983), read 2026-12-04"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/extending/c-extensions-and-ctypes.md, on: 2026-12-04 }
tags: [python, c-api, extension-modules, multi-phase-init, pep-489, pep-793, pymodexport, py-mod-gil, limited-api, stable-abi, abi3, abi3t, ctypes, ffi]
ranked-sources: true
---

# C extensions and ctypes on CPython 3.15, measured

## Summary
**TL;DR:** There are two ways to call C from CPython: compile an extension module against the C API, or load an ordinary shared library at run time with `ctypes` ✅[^ext] ✅[^ctypes]. For extensions, 3.15 adds a third way to define a module, the `PyModExport_<name>` hook that returns a slot array (PEP 793), and soft-deprecates the `PyInit_` function, both its single-phase use and the multi-phase `PyModuleDef_Init()` form, with no plan to remove either; the `Py_mod_gil` and `Py_mod_multiple_interpreters` slots are how a module declares that it supports free-threading and interpreters with their own GIL (a single-phase module can declare only the first, with `PyUnstable_Module_SetGIL()`) ✅[^extmod] ✅[^capimod] ✅[^ftext] ✅[^wn315]. (Corrected on 2026-12-04: this sentence said 3.15 "soft-deprecates single-phase `PyInit_` modules", but the docs soft-deprecate the `PyInit_` function itself, and said the slots are "what free-threading and subinterpreters need", which left out the single-phase route.) With `ctypes`, nothing checks the C signature: in the lab a `double` function returned `1` and a 64-bit result was cut to `1` until `restype` was set ✅[^ctypes] ✅[^lab].
**Use this when:** you choose between a C extension and `ctypes`, write or review a module's init code, decide between a version-specific build, `abi3` and `abi3t`, or debug wrong values, `ArgumentError` or crashes from `ctypes` calls.
**Depth:** the three init styles and the slots that matter, per-module state, the Limited API and the two stable ABIs, the free-threading declarations, `ctypes` loading, signatures, structures, buffers, callbacks and `errno`, and the 3.14 and 3.15 `ctypes` changes; three modules and a C library compiled and probed (E00 to E06, two identical runs). The free-threaded build was not run.

## 1. Mental model

An extension module is a part built to the interpreter's own specification and bolted inside it: it speaks in Python objects, sets Python exceptions, and the import system loads it like a `.py` file ✅[^ext] ✅[^extmod]. `ctypes` is an adapter cable to a device that knows nothing about Python: you describe each pin (`argtypes`, `restype`), and if the description is wrong, the cable still connects and the signal is garbage, or the machine crashes ✅[^ctypes] ✅[^lab].

```python
import ctypes
lib = ctypes.CDLL("./libdemo.so")
lib.half.argtypes = [ctypes.c_double]
print(lib.half(3.0))                 # 1     ← restype still defaults to c_int
lib.half.restype = ctypes.c_double
print(lib.half(3.0))                 # 1.5
```

## 2. Concept architecture

| Piece | What it is | Source |
|---|---|---|
| Single-phase init | `PyInit_<name>` returns a finished module; with `m_size = -1` it keeps global state and does not support subinterpreters; soft deprecated since 3.15, no removal planned | ✅[^extmod] ✅[^capimod] |
| Multi-phase init (PEP 489, 3.5) | `PyInit_<name>` returns `PyModuleDef_Init(&def)`; Python checks capabilities, creates the module, then runs `Py_mod_exec`. The `PyInit_` function is soft deprecated since 3.15 in favour of the export hook, with no removal planned | ✅[^extmod] |
| Export hook (PEP 793, 3.15) | `PyModExport_<name>(void)` returns a static `PySlot` array, ended by `PySlot_END`; if both hooks exist, `PyInit_` is ignored | ✅[^extmod] ✅[^wn315] |
| `Py_mod_multiple_interpreters` (3.12) | `NOT_SUPPORTED`, `SUPPORTED` (shared GIL only), `PER_INTERPRETER_GIL_SUPPORTED`; default `SUPPORTED` ✅[^capimod]. On 3.15.2 a multi-phase module without the slot behaved like one declaring `SUPPORTED`: both raised `ImportError` in a `concurrent.interpreters` interpreter (own GIL) and imported in subinterpreters sharing the main GIL ✅[^p1rerun] (`research/python/subinterpreters-2026-12-04/t200-rerun/out/run1.txt:10, 11, 13–24`) | ✅[^capimod] ✅[^p1rerun] |
| `Py_mod_gil` (3.13) | `Py_MOD_GIL_USED` (default) or `Py_MOD_GIL_NOT_USED`; ignored outside free-threaded builds | ✅[^capimod] |
| Limited API / Stable ABI | `Py_LIMITED_API` set to the lowest version, e.g. `0x030F0000`, before `Python.h`; an `abi3` build for 3.x runs on 3.x and later non-free-threaded builds | ✅[^stable] |
| `abi3t` (3.15, PEP 803) | Stable ABI for free-threaded builds, stricter than `abi3`; `Py_TARGET_ABI3T`; a build can target both | ✅[^stable] ✅[^wn315] |
| `ctypes` | Loads shared libraries (`CDLL`, `PyDLL`, `CFUNCTYPE` callbacks) and maps C types; bypasses Python's safety | ✅[^ctypes] |

## 3. How it works

### 3.1 A function in an extension

A C function receives `args`, parses them with `PyArg_ParseTuple()` (format `"ll"` for two C longs), and returns a new object or `NULL` with an exception set; methods are listed in a `PyMethodDef` table with `METH_VARARGS` ✅[^ext]. Python objects handed to the caller by the parser are borrowed references and must not be decremented ✅[^ext].

### 3.2 Multi-phase init, step by step

1. The import system finds `spam` plus a suffix from `importlib.machinery.EXTENSION_SUFFIXES` on `sys.path` and calls the hook ✅[^extmod].
2. It checks capabilities: `Py_mod_abi`, `Py_mod_gil` and `Py_mod_multiple_interpreters` act here ✅[^extmod].
3. It creates the module (or `Py_mod_create` does), sets `__loader__` and friends and inserts it in `sys.modules` ✅[^extmod].
4. `Py_mod_exec` fills it in ✅[^extmod].

Modules are not singletons: re-importing after removing the `sys.modules` entry, or importing in a subinterpreter, creates a new instance, so state belongs in per-module state, not in C globals ✅[^extmod].

### 3.3 Free-threaded builds

A multi-phase module declares `{Py_mod_gil, Py_MOD_GIL_NOT_USED}`; a single-phase one calls `PyUnstable_Module_SetGIL()` under `#ifdef Py_GIL_DISABLED`; otherwise importing it "will raise a warning and enable the GIL at runtime" ✅[^ftext]. `Py_GIL_DISABLED` is `1` in free-threaded builds and undefined otherwise; on Windows it must be passed to the compiler by hand ✅[^ftext]. Free-threaded interpreters recognize only the `abi3t` tag ✅[^stable]. Borrowed-reference APIs such as `PyList_GetItem()` are unsafe on shared containers there; use `PyList_GetItemRef()` and critical sections ✅[^ftext].

### 3.4 ctypes calls

`CDLL` releases the GIL around each call; `PyDLL` does not and checks the Python error flag, for calling the C API ✅[^ctypes]. Return values default to C `int` ✅[^ctypes]. Without `argtypes` the number of arguments is not checked, and a wrong signature "can corrupt memory or crash Python" ✅[^ctypes]. `byref()` is the cheap way to pass a pointer to a call; `create_string_buffer()` gives a mutable buffer ✅[^ctypes]. A `CFUNCTYPE` object must stay referenced while C may call it ✅[^ctypes]. `use_errno=True` keeps a thread-local copy of `errno`, read with `get_errno()`, and works only for libraries on the interpreter's C runtime ✅[^ctypes].

## 4. Worked examples

All from `out/run1.txt` (CPython 3.15.2, gcc 14.2.0, `-Wall -Werror`, no warnings) ✅[^lab].

### 4.1 The import suffixes (E00)

```text
E00 EXT_SUFFIX .cpython-315-x86_64-linux-gnu.so
E00 EXTENSION_SUFFIXES ['.cpython-315-x86_64-linux-gnu.so', '.abi3-x86_64-linux-gnu.so', '.abi3.so', '.abi3t-x86_64-linux-gnu.so', '.abi3t.so', '.so']
```

The default 3.15 build already accepts `abi3t` files, and the `abi3` names may carry the multiarch tuple, which What's New 3.15 lists as new ✅[^lab] ✅[^wn315].

### 4.2 One source, two builds (E01)

```text
E01 full | file spam.cpython-315-x86_64-linux-gnu.so | build version-specific
E01 full | add(maxsize, 1) -> spam.OverflowError | is ArithmeticError True | add overflowed a C long
E01 full | add('2', 3) -> TypeError | 'str' object cannot be interpreted as an integer
E01 abi3 | file spam.abi3.so | build abi3
E01 abi3 | add(2, 3) -> 5
```

The `abi3` build imported only these Python symbols: `PyArg_ParseTuple PyErr_NewException PyErr_SetString PyExc_ArithmeticError PyLong_FromLong PyModuleDef_Init PyModule_AddObjectRef PyModule_AddStringConstant PyModule_GetState _Py_DecRef` (`nm -D`); the reference-count decrement inside `Py_CLEAR` shows up as a call to the exported function `_Py_DecRef` ✅[^lab]. The Stable ABI page says it "disables this inlining" ✅[^stable].

### 4.3 The 3.15 export hook (E06)

```text
== exported symbols of the two version-specific modules
PyInit_spam
PyModExport_spam315
E06 spam315 | build PyModExport hook | doc 'Module defined by the PyModExport hook.' | add(40, 2) -> 42
```

`spam315.c` has no `PyInit_` and no `PyModuleDef`: `Py_mod_abi`, name, docstring, method table, exec function and the two capability slots are all entries of one `static PySlot` array ✅[^lab]. (Corrected on 2026-12-04: the list left out the `Py_mod_abi` entry.)

### 4.4 Subinterpreters (E02)

```text
E02 sub spam.add -> 42 | spam315.add -> 2
```

Both modules declare `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED` and loaded in an isolated subinterpreter; the single-phase module of the subinterpreters lab did not (see `python/concurrency/subinterpreters.md`) ✅[^lab].

### 4.5 ctypes signatures (E03)

```text
E03 half(3.0) with no argtypes -> ArgumentError | argument 1: TypeError: Don't know how to convert parameter 1
E03 half(3.0) with argtypes only, restype default -> 1 | default restype <class 'ctypes.c_int'>
E03 half(3.0) with argtypes and restype -> 1.5
E03 big() with default restype -> 1 | expected 1099511627777
E03 big() with restype c_int64 -> 1099511627777
E03 greet() with restype c_char_p -> b'hello from C'
```

A Python `float` argument without `argtypes` raised `ArgumentError`; the `double` result read as `c_int` gave `1` in both runs; `2**40 + 1` read as `c_int` kept only its low 32 bits (`1`) ✅[^lab]. Why `1` for `half()`: on x86-64 Linux (the lab's extension suffix is `x86_64-linux-gnu`) the System V psABI (processor-specific application binary interface, the calling convention) returns a `double`, class SSE, in `%xmm0` and an `int`, class INTEGER, in `%rax`, so `half()` left its result in `%xmm0` while `ctypes`, told the result was a `c_int`, read `%rax` ✅[^psabi]. What `%rax` held, here `1`, is whatever the callee left in that scratch register, which the psABI does not define for a `double` return ⚠️ unverified (analysis, ours; the register was not inspected). (Updated on 2026-12-04, T-201: the sentence read "the C function returned its value in a floating-point register while `ctypes` read the integer register, whose content was left over", marked unverified, "analysis, ours; x86-64 calling convention, not read in a cited source"; the psABI now backs the register part.)

### 4.6 Structures, buffers, callbacks, errno (E04)

```text
E04 manhattan(byref(Point(3, -4))) -> 7
E04 fill(buf) -> 11 | buf.value b'filled by C' | sizeof 32
E04 apply(lambda v: v * 10, 4) -> 41
E04 fail_with_errno() -> -1 | ctypes.get_errno() 2
```

`2` is `ENOENT` on Linux ✅[^lab].

### 4.7 3.14 and 3.15 additions (E05)

```text
E05 memoryview_at(buf, 6) -> b'filled' | readonly False
E05 c_float_complex _type_ = 'Zf'
E05 c_double_complex _type_ = 'Zd'
E05 c_longdouble_complex _type_ = 'Zg'
E05 c_double_complex(1+2j).value -> (1+2j)
E05 find_library('c') -> libc.so.6
```

`memoryview_at()` is new in 3.14; the complex types' `_type_` codes became `Zf`/`Zd`/`Zg` in 3.15; `find_library()` is soft deprecated in 3.15 ✅[^ctypes] ✅[^wn315] ✅[^lab].

### 4.8 Not run

- The free-threaded build (`python3.15t`): no official image tag. So the GIL re-enable warning for a module without `Py_mod_gil`, and building for `abi3t`, were not observed.
- Windows (`Py_GIL_DISABLED` by hand, `.pyd` files) and build back ends (setuptools, meson-python, scikit-build-core): not run.

## 5. Reference & invariants

| Invariant | Source |
|---|---|
| A module file is the module name plus one of `EXTENSION_SUFFIXES` | ✅[^extmod] ✅[^lab] |
| `PyModExport_<name>` (3.15) wins over `PyInit_<name>` when both exist | ✅[^extmod] |
| The slot array returned by the hook must stay valid until shutdown (static storage) | ✅[^extmod] |
| Without `Py_mod_gil`, a module counts as needing the GIL | ✅[^capimod] |
| Without `Py_mod_multiple_interpreters`, a multi-phase module counts as `SUPPORTED` (subinterpreters that share the main GIL only) | ✅[^capimod] ✅[^p1rerun] (`research/python/subinterpreters-2026-12-04/t200-rerun/out/run1.txt:10, 13–24`) |
| `abi3` = non-free-threaded only; `abi3t` = free-threaded (and accepted by default builds) | ✅[^stable] ✅[^lab] |
| `ctypes` default `restype` is `c_int` | ✅[^ctypes] ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall | What happens | Source |
|---|---|---|
| Forgetting `restype` | Wrong values, silently: `1` for `1.5` and for `2**40 + 1` | ✅[^ctypes] ✅[^lab] |
| Skipping `argtypes` | Argument count unchecked; a wrong signature can corrupt memory or crash | ✅[^ctypes] |
| A callback object collected while C still holds it | Crash when C calls back | ✅[^ctypes] |
| Iterating a `ctypes` pointer | Usually loops forever or crashes; dereferencing a bad non-`NULL` pointer crashes | ✅[^ctypes] |
| Module state in C globals | Breaks with subinterpreters and re-imports; use per-module state | ✅[^extmod] |
| Assuming `abi3` covers free-threaded Python | It does not; free-threaded builds load only `abi3t` | ✅[^stable] |
| "Free threading has no stable ABI" | The free-threading HOWTO still says the free-threaded build "does not currently support the Limited C API or the stable ABI"; the 3.15 Stable ABI page and What's New 3.15 describe `abi3t` for it, so the HOWTO sentence is out of date for 3.15 | ✅[^ftext] ✅[^stable] ✅[^wn315] |
| A Stable ABI build is not a behaviour guarantee | Test on every minor version you support | ✅[^stable] |
| Writing C when `ctypes` would do, or the reverse | `ctypes` needs no compiler but checks nothing; an extension is checked by the compiler and speaks Python objects ⚠️ unverified (analysis, ours) | |

## Verification status
- Verified: 78 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/c-extensions-2026-12-04/` — `spam.c` (multi-phase, built version-specific and `abi3`), `spam315.c` (`PyModExport` hook), `demo.c` (C library for `ctypes`), `probe_ext.py` E00 to E06 and `run.sh`, two identical runs on 2026-12-04 in the official `python:3.15` image (CPython 3.15.2, gcc 14.2.0); raw outputs in `out/`. Rank 1 (primary measurement). Backs: §1, §4, §5, §6. [^lab]
- Lab re-run for T-200 (subinterpreters lab): `research/python/subinterpreters-2026-12-04/t200-rerun/` — a multi-phase module (`multiphase.c`) built without `Py_mod_multiple_interpreters`, with `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED` and with `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED`, imported in main, in `concurrent.interpreters` interpreters and in shared-GIL subinterpreters; two identical runs on 2026-12-04 in the same `python:3.15` image (CPython 3.15.2, gcc 14.2.0); raw outputs in `out/`. Rank 1 (primary measurement). Backs: §2, §5 (`Py_mod_multiple_interpreters` default). [^p1rerun]
- [Extending Python with C or C++](https://docs.python.org/3/extending/extending.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §3.1. [^ext]
- [Defining extension modules](https://docs.python.org/3/c-api/extension-modules.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.2, §5, §6. [^extmod]
- [Module Objects](https://docs.python.org/3/c-api/module.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §2, §5. [^capimod]
- [C API Stability](https://docs.python.org/3/c-api/stable.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §2, §3.3, §4.2, §5, §6. [^stable]
- [C API Extension Support for Free Threading](https://docs.python.org/3/howto/free-threading-extensions.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §3.3, §6. [^ftext]
- [`ctypes` — A foreign function library for Python](https://docs.python.org/3/library/ctypes.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.4, §4.7, §5, §6. [^ctypes]
- [What's new in Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026, retrieved 2026-12-04. Rank 1. Backs: §2, §4.1, §4.7, §6. [^wn315]
- [System V Application Binary Interface, AMD64 Architecture Processor Supplement: Low Level System Information (LaTeX source)](https://gitlab.com/x86-psABIs/x86-64-ABI/-/raw/e1ce098331da5dbd66e1ffc74162380bcc213236/x86-64-ABI/low-level-sys-info.tex) — x86-64 psABI maintainers, commit e1ce0983 of 2025-03-12 (the newest on 2026-12-04), read 2026-12-04. Rank 1. Backs: §4.5: `int` is class INTEGER and `double` class SSE (lines 577–582), `%rax` is the first return register and not preserved, `%xmm0` returns floating-point values (lines 740–742, 758–759), INTEGER results come back in `%rax`, SSE results in `%xmm0` (lines 821–825). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/python-1-psabi-return-registers.txt`. [^psabi]

## Related
- `python/extending/c-extensions-and-ctypes.md` — the concept doc synthesized from this deep dive.
- `python/concurrency/subinterpreters.md` — why single-phase modules fail in subinterpreters.
- `python/concurrency/threads-processes-and-the-gil.md` — the free-threaded build.

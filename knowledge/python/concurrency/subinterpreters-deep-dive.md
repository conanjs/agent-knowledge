---
schema: deep-dive/v1
topic: python/concurrency
status: draft
applies-to: ["CPython 3.15.2 (official python:3.15 image, Debian 13, amd64, default GIL build), lab of 2026-12-04", "Python 3.14 and 3.15 documentation (concurrent.interpreters, concurrent.futures, C API Module Objects) and PEP 734 as served on 2026-12-04; free-threaded build not run"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/concurrency/subinterpreters.md, on: 2026-12-04 }
tags: [python, subinterpreters, concurrent-interpreters, interpreterpoolexecutor, pep-734, pep-684, notshareableerror, executionfailed, memoryview, extension-modules, isolation]
ranked-sources: true
---

# Subinterpreters in Python 3.14 and 3.15, measured: what crosses, what fails, what loads

## Summary
**TL;DR:** `concurrent.interpreters` (3.14+) runs several isolated Python interpreters in one process, each with its own GIL (global interpreter lock), so threads that each run in their own interpreter use several cores ✅[^interp] ✅[^wn314]. Almost nothing is shared: `str`, `int`, `bytes`, tuples and the like are copied, other objects are pickled into copies, and only `memoryview` buffers and `Queue` objects stay in sync ✅[^interp] ✅[^lab]. An uncaught exception comes back as `ExecutionFailed`, an object that cannot be sent raises `NotShareableError`, and a single-phase-init extension module refuses to import in a subinterpreter ✅[^interp] ✅[^lab].
**Use this when:** you consider subinterpreters or `InterpreterPoolExecutor` for CPU-bound work, need to know what you can pass to another interpreter, debug `NotShareableError`, `ExecutionFailed` or "does not support loading in subinterpreters", or must decide whether they can isolate untrusted code (they cannot).
**Depth:** the module's objects and functions, isolation and its limits, sharing rules (14 probes, two runs, on 3.15.2), the executor's exception path down to its source, extension-module compatibility with a compiled single-phase module, the 3.14 limitations, and three places where the lab and a first reading of the docs differ. Timings and the free-threaded build were not run.

## 1. Mental model

Think of one process as an office building and each interpreter as a separate office in it. Every office has its own staff, filing cabinets and copy of every module (`sys`, `builtins`, even `__main__`) ✅[^futures], and its own key to its own door (its own GIL) ✅[^interp]. Offices pass paper notes: a note is a photocopy, so changing your copy changes nothing next door ✅[^interp] ✅[^lab]. Two things are not copied: a shared whiteboard (`memoryview` over the same buffer) and the internal mail chute (`Queue`) ✅[^interp]. The building's walls are thin: offices share the process's memory, file descriptors and environment, so this is no place to lock away a stranger ✅[^interp] ✅[^pep734].

```python
from concurrent import interpreters

interp = interpreters.create()            # a new, idle interpreter
interp.exec('print("spam!")')             # runs in its __main__, in this thread
print(interp.call(len, "abc"))            # 3: call a function there, get the result back
interp.close()
```

The What's New page puts it as "the isolation of processes with the efficiency of threads" ✅[^wn314].

## 2. Concept architecture

| Piece | What it is | Source |
|---|---|---|
| `concurrent.interpreters` | The high-level module, added in 3.14, built on the private `_interpreters` module; not on WASI or WebAssembly | ✅[^interp] |
| `Interpreter` | Handle with `id`, `whence`, `is_running()`, `exec()`, `call()`, `call_in_thread()`, `prepare_main()`, `close()` | ✅[^interp] |
| `create()`, `list_all()`, `get_current()`, `get_main()` | Make or look up interpreters; the main one is "usually the only one" | ✅[^interp] |
| `create_queue(maxsize=0)` → `Queue` | Cross-interpreter FIFO queue; `queue.Queue` methods except `task_done()`, `join()`, `shutdown()` | ✅[^interp] |
| `InterpreterPoolExecutor` | A `ThreadPoolExecutor` subclass whose threads each run tasks in their own interpreter (3.14+) | ✅[^futures] |
| Exceptions | `InterpreterError`, `InterpreterNotFoundError`, `ExecutionFailed` (with `excinfo`), `NotShareableError` (a `TypeError`), `QueueEmpty`, `QueueFull`; `BrokenInterpreterPool` for a failed initializer | ✅[^interp] ✅[^futures] |
| Per-interpreter GIL | Since 3.12 interpreters do not share the GIL (PEP 684) | ✅[^interp] ✅[^wn314] |
| PEP 734 | Proposed the module as `interpreters`; accepted on condition it be named `concurrent.interpreters`; Final, Python 3.14; replaces PEP 554 | ✅[^pep734] |

Interpreters bring no concurrency by themselves: `exec()` and `call()` run in the calling thread, and parallel work needs `call_in_thread()` or the executor ✅[^interp].

## 3. How it works

### 3.1 Isolation

Each interpreter has its own runtime state: imports are not shared, and redirecting `sys.stdout` in one does not affect another ✅[^futures]. In the lab, `sys.c4_marker` set in a subinterpreter was visible there and absent in main (I02) ✅[^lab]. PEP 734 lists the process-global state that stays shared and mutable: file descriptors, low-level environment variables, process memory (allocators are isolated) and the list of interpreters ✅[^pep734].

### 3.2 Sharing rules

The library page names the objects that are "copied efficiently or shared directly": `None`, `bool`, `bytes`, `str`, `int`, `float`, and tuples of those ✅[^interp]. Only `memoryview` and `Queue` share mutable data ✅[^interp]. Other objects are "mostly copied via `pickle`", and `NotShareableError` is raised when an object cannot be sent ✅[^interp]. PEP 734 says the buffer under a `memoryview` is shared, not copied, and that the buffer protocol gives no protection against data races ✅[^pep734].

### 3.3 Errors

An uncaught exception in `exec()` or `call()` raises `ExecutionFailed` in the caller; its `excinfo` is "a basic snapshot" of the exception, not the exception object ✅[^interp]. Using a closed interpreter raises `InterpreterNotFoundError` ✅[^interp] ✅[^lab].

### 3.4 The executor

`InterpreterPoolExecutor(max_workers=None, thread_name_prefix='', initializer=None, initargs=())` has no `**ctxkwargs`, and `map()`'s `chunksize` has no effect ✅[^futures]. The docs say the worker serializes the callable, its arguments and its return value with `pickle` ✅[^futures]. When a task raises, the worker "tries to preserve the exception as-is" and sets its `__cause__` to an `ExecutionFailed` ✅[^futures]. In the 3.15.2 source, the worker calls `interp.call(do_call, results, fn, args, kwargs)`; `do_call` puts the exception on a results `Queue`, and `WorkerContext.run()` catches `ExecutionFailed` and runs `raise exc from wrapper` ✅[^lab].

### 3.5 Extension modules

The C API's `Py_mod_multiple_interpreters` slot (3.12+) decides whether importing a module in a subinterpreter fails: `NOT_SUPPORTED`, `SUPPORTED` (only when sharing the main GIL), or `PER_INTERPRETER_GIL_SUPPORTED`; without the slot the default is `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED` ✅[^capimod]. A single-phase module with `m_size = -1` "does not support sub-interpreters, because it has global state" ✅[^capimod]. All standard-library extension modules support multiple interpreters; many PyPI extensions do not yet ✅[^wn314].

## 4. Worked examples

All lines are from `out/run1.txt` (CPython 3.15.2, default build, `sys._is_gil_enabled()` `True`, `sys.implementation.supports_isolated_interpreters` `True`) ✅[^lab].

### 4.1 Basics (I01, I09, I10)

```text
I01 main id 0 new id 1 whence '_interpreters module'
I01 list_all ids [0, 1]
I01 printed inside the subinterpreter
I01 call(square, 7) -> 49
I09 call_in_thread returns Thread
I10 exec after close -> InterpreterNotFoundError unrecognized interpreter ID 1
```

A `print()` inside the subinterpreter writes to that interpreter's own `sys.stdout` object; without `flush=True` its lines appeared after the main interpreter's in a first run, so every probe flushes ✅[^lab].

### 4.2 Copies and shared buffers (I03 to I06)

```text
I03 prepare_main(list) -> NotShareableError [1, 2, 3] does not support cross-interpreter data
I03 sub got tuple (1, 'two', None)
I04 list equal True same object False
I05 sub wrote b'ZZaa'
I05 main buffer after sub write b'ZZaa'
I06 sub dict {'n': 99}
I06 main dict {'n': 1}
```

A list sent through a `Queue` came back equal but not the same object; a dict changed in the subinterpreter stayed `{'n': 1}` in main; a `memoryview` over a main-interpreter `bytearray` let the subinterpreter write `ZZ` into main's buffer ✅[^lab].

### 4.3 What cannot be sent (I07)

```text
I07 lambda sent OK -> function | same object False | call -> 1
I07 closure -> concurrent.interpreters.NotShareableError | cause: None | <function make_closure.<locals>.<lambda> at 0x7bd3344c2cf0> does not support cross-interpreter data
I07 threading.Lock -> concurrent.interpreters.NotShareableError | cause: None | <unlocked _thread.lock object at 0x7bd3345dcb10> does not support cross-interpreter data
I07 generator -> concurrent.interpreters.NotShareableError | cause: None | <generator object <genexpr> at 0x7bd3345ccc80> does not support cross-interpreter data
I07 NotShareableError MRO ['NotShareableError', 'TypeError', 'Exception', 'BaseException', 'object']
```

### 4.4 Exceptions (I08, I11)

```text
I08 ExecutionFailed: KeyError: 'missing'
I08 excinfo.type namespace(__name__='KeyError', __qualname__='KeyError', __module__='builtins') msg "'missing'"
I08 call(boom) raised ExecutionFailed | cause None
I11 map(square) [0, 1, 4, 9, 16]
I11 worker interpreter ids [2, 3] main id 0
I11 exception ValueError 'bad 2' | __cause__ ExecutionFailed
I11 lambda -> 1
```

`excinfo.type` is a plain namespace with the exception's names, not the class ✅[^lab]. The same `ValueError` came back as itself from the executor but as `ExecutionFailed` from `Interpreter.call()` ✅[^lab]. Two workers ran eight tasks in interpreters 2 and 3, so the pool reuses its interpreters ✅[^lab].

### 4.5 Extension modules (I12)

```text
I12 legacyext | imports in main | sub: ImportError | module legacyext does not support loading in subinterpreters
I12 _testsinglephase | imports in main | sub: ImportError | module _testsinglephase does not support loading in subinterpreters
I12 _testmultiphase | imports in main | sub: imported
```

`legacyext.c` is 20 lines: a `PyModuleDef` with `m_size = -1` returned from `PyInit_legacyext()` by `PyModule_Create()` ✅[^lab]. The two `_test*` modules ship in the image's `lib-dynload` ✅[^lab].

### 4.6 Not run

- Timings of the same CPU-bound job under `ProcessPoolExecutor`, `InterpreterPoolExecutor` and threads: left out of this lab on purpose (no timing).
- The free-threaded build: no official `python` image tag for `3.15t` existed on 2026-12-04.
- Start-up cost and memory per interpreter: the 3.14 What's New says starting interpreters "has not been optimized yet" and each uses "more memory than necessary", with no numbers ✅[^wn314].

## 5. Reference & invariants

| Invariant | Source |
|---|---|
| `None`, `bool`, `bytes`, `str`, `int`, `float` and tuples of them cross as copies or shared immutable objects | ✅[^interp] ✅[^lab] |
| Only `memoryview` and `Queue` share mutable state | ✅[^interp] ✅[^lab] |
| `NotShareableError` is a subclass of `TypeError` | ✅[^interp] ✅[^lab] |
| `ExecutionFailed.excinfo` is a snapshot, not the exception | ✅[^interp] ✅[^lab] |
| The executor re-raises the original exception `from` an `ExecutionFailed` when it can | ✅[^futures] ✅[^lab] |
| Without `Py_mod_multiple_interpreters` a multi-phase module counts as `SUPPORTED` | ✅[^capimod] |
| A single-phase module (`m_size = -1`) fails to import in a subinterpreter | ✅[^capimod] ✅[^lab] |
| Not available on WASI or WebAssembly | ✅[^interp] |

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall | What happens | Source |
|---|---|---|
| Treating subinterpreters as a sandbox | The docs say interpreters in one process "can technically never be strictly isolated" and not to use them "in security-sensitive situations" | ✅[^interp] |
| Expecting shared state | A mutable object arrives as an independent copy; changes do not sync | ✅[^interp] ✅[^lab] |
| `prepare_main()` with a list | Raised `NotShareableError` on 3.15.2, although the library page says values passed to it are shared or copied like other data; pass a tuple, or send the list through a `Queue` | ✅[^lab] |
| Reading "pickled" as "lambdas fail" | The docs say the executor pickles the callable, yet a `lambda` crossed and ran, while a closure raised `NotShareableError`. Our reading: functions without free variables cross by a path other than `pickle` ⚠️ unverified (analysis, ours; the C code was not read) | ✅[^futures] ✅[^lab] |
| Catching your own exception type from `Interpreter.call()` | It raises `ExecutionFailed`; only the executor restores the original | ✅[^lab] |
| Sharing a `memoryview` between threads | No GIL protects the buffer across interpreters; races are yours to prevent | ✅[^interp] ✅[^pep734] |
| Third-party extension modules | Many PyPI extensions are not yet compatible; a single-phase one raises `ImportError` | ✅[^wn314] ✅[^lab] |
| Forgetting `close()` | Exiting while a name still held an `Interpreter` printed `RuntimeWarning: remaining subinterpreters; close them with Interpreter.close()`; when the handle had been dropped, no warning appeared (I13b against I13a) | ✅[^lab] |

## Verification status
- Verified: 77 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/subinterpreters-2026-12-04/` — `probe_interp.py` I00 to I12, the I13 exit checks in `run.sh`, and `legacyext.c`, two runs on 2026-12-04 in the official `python:3.15` image (CPython 3.15.2, digest `sha256:9a432b7f…4741028`); raw outputs in `out/`, plus the executor's source lines 80 to 140 from the image. Rank 1 (primary measurement). Backs: §3.1, §3.3, §3.4, §4, §5, §6. [^lab]
- [`concurrent.interpreters` — Multiple interpreters in the same process](https://docs.python.org/3/library/concurrent.interpreters.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1 to §3, §5, §6. [^interp]
- [`concurrent.futures` — Launching parallel tasks, InterpreterPoolExecutor](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.1, §3.4, §5, §6. [^futures]
- [PEP 734 – Multiple Interpreters in the Stdlib](https://peps.python.org/pep-0734/) — Eric Snow, 2023, Final, retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.1, §3.2, §6. [^pep734]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.5, §4.6, §6. [^wn314]
- [Module Objects (C API)](https://docs.python.org/3/c-api/module.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: §3.5, §5. [^capimod]

## Related
- `python/concurrency/subinterpreters.md` — the concept doc synthesized from this deep dive.
- `python/concurrency/threads-processes-and-the-gil.md` — threads, processes, the GIL and the free-threaded build.
- `python/extending/index.md` — C extension modules, including the init styles that decide subinterpreter support.

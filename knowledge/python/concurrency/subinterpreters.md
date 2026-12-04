---
schema: knowledge-doc/v1
type: concept
topic: python/concurrency
status: verified
applies-to: ["CPython 3.14 and 3.15 (run: 3.15.2, official python:3.15 image, default GIL build)", "free-threaded build: from the docs only, not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/concurrency/subinterpreters-deep-dive.md]
tags: [python, subinterpreters, concurrent-interpreters, interpreterpoolexecutor, pep-734, notshareableerror, executionfailed, memoryview, extension-modules]
ranked-sources: true
---

# Subinterpreters and InterpreterPoolExecutor

## Summary
**TL;DR:** Since 3.14, `concurrent.interpreters` and `InterpreterPoolExecutor` run code in isolated interpreters inside one process, each with its own GIL (global interpreter lock), so CPU-bound work can use several cores without starting processes ✅[^interp] ✅[^futures]. Only immutable basics cross cheaply and only `memoryview` and `Queue` share mutable state; everything else arrives as a copy or raises `NotShareableError` ✅[^interp] ✅[^lab]. They are not a security boundary, and single-phase-init extension modules will not import in them ✅[^interp] ✅[^capimod] ✅[^lab].
**Use this when:** you choose between processes, threads and interpreters for CPU-bound work, see `NotShareableError`, `ExecutionFailed` or "does not support loading in subinterpreters", or someone proposes subinterpreters to isolate untrusted code.
**Not this doc:** the GIL, threads, processes and the free-threaded build in general → `python/concurrency/threads-processes-and-the-gil.md`; every probe and its raw output → `python/concurrency/subinterpreters-deep-dive.md`.

## Problem
Subinterpreters look like threads, so code written for threads breaks in them:
- A dict changed inside a subinterpreter stayed unchanged in the main interpreter ✅[^lab].
- `prepare_main(data=[1, 2, 3])` raised `NotShareableError` on 3.15.2 ✅[^lab].
- `Interpreter.call()` raised `ExecutionFailed`, not the `ValueError` the function threw, so `except ValueError` missed it ✅[^lab].
- A C extension built in the old single-phase style imported in the main interpreter and raised `ImportError` in a subinterpreter ✅[^lab].

## Mental model
**Analogy:** one office building (the process) with several offices (interpreters). Each office has its own staff, its own copy of every module and its own door key (GIL). Offices exchange photocopies; only a shared whiteboard (`memoryview`) and the mail chute (`Queue`) are truly shared. The walls are thin: all offices share the building's memory, files and environment.

**Artifact** (run on 3.15.2, lines from `out/run1.txt` ✅[^lab]):
```python
q = interpreters.create_queue()
d = {"n": 1}; q.put(d)
interp.exec("x = q.get(); x['n'] = 99")       # sub dict {'n': 99}
print(d)                                        # main dict {'n': 1}  (a copy crossed)

buf = bytearray(b"aaaa"); q.put(memoryview(buf))
interp.exec("mv = q.get(); mv[0:2] = b'ZZ'")
print(bytes(buf))                               # b'ZZaa'             (the buffer is shared)
```

## How it works
1. **Isolation.** Each interpreter has its own runtime state and its own separate module objects, `sys`, `builtins` and `__main__` included ✅[^futures]. Some process-global state stays shared: file descriptors, low-level environment variables and process memory ✅[^pep734].
2. **Parallelism.** Interpreters have not shared the GIL since 3.12, so threads that each run in their own interpreter use several cores ✅[^interp]. `exec()` and `call()` run in the calling thread; `call_in_thread()` returns a `threading.Thread` ✅[^interp] ✅[^lab].
3. **Crossing.** `None`, `bool`, `bytes`, `str`, `int`, `float` and tuples of them cross as copies or shared immutable objects; `memoryview` and `Queue` share mutable data; most other objects are copied with `pickle`; an object that cannot be sent raises `NotShareableError`, a subclass of `TypeError` ✅[^interp] ✅[^lab].
4. **Errors.** An uncaught exception raises `ExecutionFailed` in the caller, whose `excinfo` is a snapshot (names and message), not the exception ✅[^interp] ✅[^lab].
5. **The executor.** `InterpreterPoolExecutor` is a `ThreadPoolExecutor` subclass whose threads each run tasks in their own interpreter; it sends callables, arguments and results across, and re-raises a task's exception as-is with `__cause__` set to an `ExecutionFailed`; when the exception itself cannot be sent back, it raises the `ExecutionFailed` instead ✅[^futures] ✅[^lab].
6. **Extension modules.** A module's `Py_mod_multiple_interpreters` slot decides whether it may load in a subinterpreter. A multi-phase module without the slot gets `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED`, which covers only subinterpreters that share the main interpreter's GIL; a module that also supports interpreters with their own GIL, as `concurrent.interpreters` creates, declares `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED`. A single-phase module with `m_size = -1` has global state and does not support subinterpreters ✅[^capimod] ✅[^interp] ✅[^lab]. (Corrected on 2026-12-04: this step said the slot defaults "to supported for multi-phase modules", leaving out that the default covers only interpreters that share the main GIL.)

## Worked example
Two workers, five squares, one failing task and a `lambda`, on 3.15.2 (probe I11, `out/run1.txt` ✅[^lab]):

```python
from concurrent.futures import InterpreterPoolExecutor

def square(n): return n * n
def boom(n): raise ValueError(f"bad {n}")

with InterpreterPoolExecutor(max_workers=2) as ex:
    print(list(ex.map(square, range(5))))       # [0, 1, 4, 9, 16]
    try:
        ex.submit(boom, 2).result()
    except ValueError as e:                     # the original type comes back
        print(repr(str(e)), type(e.__cause__).__name__)   # 'bad 2' ExecutionFailed
    print(ex.submit(lambda: 1).result())        # 1
```

Eight tasks ran in interpreters 2 and 3 only ✅[^lab], which fits the docs: each worker thread has its own interpreter and runs every task in it ✅[^futures].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Closure, `threading.Lock` or generator put on a `Queue` | `NotShareableError: … does not support cross-interpreter data` | Not a shareable type and not sendable ✅[^interp] ✅[^lab] |
| `lambda` without free variables | Crossed a `Queue` and the executor, returned `1` | Observed on 3.15.2, although the docs describe the executor's path as `pickle` ✅[^lab] ✅[^futures]. In the 3.15.2 C source, a function with no closure and no default values is sent by marshalling its code object before `pickle` is tried ✅[^xisrc] |
| `prepare_main(data=[...])` | `NotShareableError`; a tuple of basics works | Observed on 3.15.2 ✅[^lab] |
| Exception from `Interpreter.call()` | `ExecutionFailed`, no `__cause__` | Only the executor restores the original ✅[^lab] |
| Interpreter used after `close()` | `InterpreterNotFoundError: unrecognized interpreter ID 1` | The interpreter was destroyed ✅[^interp] ✅[^lab] |
| Program exits while a name still holds an `Interpreter` | `RuntimeWarning: remaining subinterpreters; close them with Interpreter.close()` | Seen only when the handle was kept ✅[^lab] |
| `_testmultiphase` imported in a subinterpreter | Imports ✅[^lab] | Its source declares `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED` ✅[^tmpsrc]. (Corrected on 2026-12-04: the reason given was "Multi-phase init, no global state"; multi-phase init alone gives only the shared-GIL default ✅[^capimod].) |
| Multi-phase module without a `Py_mod_multiple_interpreters` slot, imported in a `concurrent.interpreters` interpreter | On 3.15.2: imported in main; `ImportError: module mp_noslot does not support loading in subinterpreters` in the subinterpreter ✅[^rerun] (`t200-rerun/out/run1.txt:6, 10`) | The missing slot means `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED`, which covers only subinterpreters that share the main GIL ✅[^capimod]; `concurrent.interpreters.create()` gave `gil='own'`, and the same module imported in shared-GIL subinterpreters ✅[^rerun] (`t200-rerun/out/run1.txt:9, 13–24`) |
| WASI or WebAssembly | Module not available | Platform limit ✅[^interp] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `InterpreterPoolExecutor` | Own GIL per worker in one process; fewer system resources than processes ✅[^wn314] | Start-up not optimized, more memory than necessary, many PyPI extensions not compatible yet ✅[^wn314] |
| `ProcessPoolExecutor` | Each worker is a separate process ✅[^futures] | A process per worker; callables, arguments and results pickled ✅[^futures] |
| Threads on the free-threaded build | Objects are shared, not copied | Shared state needs locks; measured in `threads-processes-and-the-gil.md` |
| Subinterpreters as a sandbox | none | The docs say not to use them "in security-sensitive situations" ✅[^interp] |

## Takeaways
- Send only immutable basics, `memoryview` buffers and `Queue` objects between interpreters, and design work as messages, not shared objects. [rule-candidate]
- Never use subinterpreters to isolate untrusted code; use separate processes or OS-level sandboxes. [rule-candidate]
- Catch `ExecutionFailed` around `Interpreter.exec()` and `call()`; expect the original exception only from `InterpreterPoolExecutor`.
- Before adopting subinterpreters, import every extension module you use inside one; a single-phase module fails with `ImportError`, and so does a multi-phase one that does not declare `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED` (Edge cases). [rule-candidate]
- Close interpreters you create (`close()`), or the exit warns.

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/subinterpreters-2026-12-04/` — `probe_interp.py` I00 to I12, the I13 exit checks in `run.sh`, and `legacyext.c`, two runs on 2026-12-04 in the official `python:3.15` image (CPython 3.15.2, default build); raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases. [^lab]
- Lab re-run for T-200: `research/python/subinterpreters-2026-12-04/t200-rerun/` — a multi-phase module (`multiphase.c`) built without the `Py_mod_multiple_interpreters` slot and with each of two slot values, imported in main, in `concurrent.interpreters` interpreters and in shared-GIL subinterpreters; two identical runs on 2026-12-04 in the same `python:3.15` image (CPython 3.15.2, default build); raw outputs in `out/` (`out/run1.txt:6–24`). Rank 1 (primary measurement). Backs: Edge cases (multi-phase module without the slot). [^rerun]
- [CPython `Python/crossinterp.c` at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/crossinterp.c) (`_PyObject_GetXIData`), with [`Python/crossinterp_data_lookup.h`](https://github.com/python/cpython/blob/v3.15.2/Python/crossinterp_data_lookup.h) (`_PyFunction_GetXIData`) and [`Objects/funcobject.c`](https://github.com/python/cpython/blob/v3.15.2/Objects/funcobject.c) (`_PyFunction_VerifyStateless`) — CPython core developers, 2026, retrieved 2026-12-04. Rank 1. Backs: Edge cases (how a function crosses). [^xisrc]
- [CPython `Modules/_testmultiphase.c` at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Modules/_testmultiphase.c) — CPython core developers, 2026, retrieved 2026-12-04. Rank 1. Backs: Edge cases (`_testmultiphase`). [^tmpsrc]
- [`concurrent.interpreters` — Multiple interpreters in the same process](https://docs.python.org/3/library/concurrent.interpreters.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: isolation, sharing rules, errors, security note, availability. [^interp]
- [`concurrent.futures` — Launching parallel tasks](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: `InterpreterPoolExecutor`, separate modules per interpreter, exception path. [^futures]
- [PEP 734 – Multiple Interpreters in the Stdlib](https://peps.python.org/pep-0734/) — Eric Snow, 2023, Final, retrieved 2026-12-04. Rank 1. Backs: shared process-global state. [^pep734]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025, retrieved 2026-12-04. Rank 1. Backs: Trade-offs (resources and current limitations). [^wn314]
- [Module Objects (C API)](https://docs.python.org/3/c-api/module.html) — Python Software Foundation, living (3.15 docs), retrieved 2026-12-04. Rank 1. Backs: `Py_mod_multiple_interpreters`, `m_size = -1`. [^capimod]
- `python/concurrency/subinterpreters-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/concurrency/subinterpreters-deep-dive.md` — every probe, its raw output, and the places where the lab and the docs differ.
- `python/concurrency/threads-processes-and-the-gil.md` — threads, processes, the GIL and the free-threaded build.
- `python/best-practices/concurrency-and-synchronization.md` — the concurrency practices.

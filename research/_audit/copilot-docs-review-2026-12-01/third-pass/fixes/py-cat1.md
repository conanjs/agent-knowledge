# py-cat1 fixes (round 3)

Worktree: <workspace>/agent-knowledge-python-review, folder knowledge/python/best-practices/. Nothing was committed.

New evidence came from one container run on 2026-12-02: `python:3.15.2-slim`, `python -I`, `--network none`. Each doc that cites it has a new References entry, "Review re-run" (Rank 1, local artifact, footnote `[^rerun]`).

In every edited doc:
- The Verification status counts were recounted.
- `last-verified` and `last-updated` became 2026-12-02.
- The container run was added to `applies-to` where the doc cites it.

## Applied
- **F1** → idioms-and-style.md:39, :70–72 (`PY-I3`)
  - The row now says to pass a generator expression to `sum`, `any`, `all` or `max`, and a list comprehension to `''.join`.
  - The evidence cites the lab's measurement: `join(generator)` took 1.23–1.26 times as long as `join` over a list (1.33–1.40 on the free-threaded build).
  - The lookup note gained a Prefer/Avoid pair for `join` and points to `PY-P16`.
  - The Lab reference now lists `bench_perf.py` (§4.6).
- **F2** → type-hints.md:40, :79 (`PY-Y6`)
  - The practice now limits `TYPE_CHECKING` imports to names that only a type checker needs, and says to read such annotations at run time through `annotationlib`.
  - The re-run is recorded: `__annotations__`, `get_type_hints()` and `inspect.signature()` raised `NameError`; `singledispatch` registration raised `TypeError`; the FORWARDREF format and a dataclass worked.
- **F3** (catalog half only) → classes-and-data-modeling.md:45, :122 (`PY-C11`)
  - The lab is now cited only for the 4.048 result.
  - "A raising `__add__` blocks the fallback" is backed by the data model sentence: the reflected method runs only when the left method is missing or returns `NotImplemented`.
  - The re-run is recorded: with a `__radd__` that accepts any operand, the raising version gave `TypeError: only RaisingMeters`, and the `NotImplemented` version gave 4.048.
- **F4** → idioms-and-style.md:97 (`PY-I8`): the Prefer example is now `print(f"{retries=}")` while debugging, and `log.debug("retries=%r", retries)` in logging calls.
- **F5** → type-hints.md:113 (`PY-Y13`): the `[**P, R]` example is marked 3.12+ (cites PEP 695), with the `ParamSpec("P")`/`TypeVar("R")` form for 3.10–3.11.
- **F6** (catalog half only) → type-hints.md:110 (`PY-Y12`): "no wrapper, no run-time cost" became "no wrapper object, only the overhead of a function call ✅[^typing]".
- **F7** → errors-and-exceptions.md:94 (`PY-E9`): the text now says "one or more tasks ... even for a single failure", citing the asyncio-task docs and the re-run (`ExceptionGroup ... (1 sub-exception)`).
- **F8** → errors-and-exceptions.md:63 (`PY-E3`): "adds a misleading frame" became "adds a traceback entry for the `raise err` line on top of the original one", backed by the re-run.
- **F9** → idioms-and-style.md:119 (`PY-I12`): the Avoid example is now `(x := 5)` as a statement, noting that without the parentheses it is a `SyntaxError` (cites PEP 572).
- **F10** → idioms-and-style.md:52, :140 (`PY-I16`): the text now says one module per `import` line (`from x import a, b` is fine), and adds PEP 8's wildcard exception (republishing an internal interface as part of a public API).
- **F11** → classes-and-data-modeling.md:133 (`PY-C13`): the cycle and garbage-collector timing is now scoped to CPython, and the data model's "do not depend on immediate finalization" is cited.
- **F12** → functions-and-api-design.md:73 (`PY-F5`): "Methods that change a list in place return `None`" became "`list.sort()` changes the list in place and returns `None`".
- **F13** → idioms-and-style.md:125 (`PY-I13`): the text now says a module-level name hides the built-in from its assignment on, and a local name hides it in the whole function (`UnboundLocalError`, backed by the re-run).
- **F14** → index.md:10: evidence is now described as default build, "the performance, memory and concurrency evidence also on the free-threaded build".
- **F15** → type-hints.md:6: PEPs 585 and 604 were dropped from `applies-to`; the doc cites neither.
- **F16** → idioms-and-style.md:42 (`PY-I6`): Applies is now "always; `|` min version 3.9", and the evidence says "added in 3.9" (stdtypes: "Added in version 3.9").
- **Cross-item py-lab F12** → type-hints.md:95 (`PY-Y9`)
  - I ran a `TypeGuard[list[str]]` helper; it returned plain `True` and `False` (`bool`).
  - The sentence now names both runs: "the lab's `TypeIs` helper ✅[^lab] and, in a re-run, a `TypeGuard[list[str]]` helper ✅[^rerun]".

## Not applied
- **F3 and F6, deep-dive halves** (the §4.3 probe and the §4.5 heading): these belong to the deep dive's owner.
- None of my findings was left out.

## Validator
- **Result:** `FAIL (7)`. All 7 are KB-12 in files I do not own: python-best-practices-lab-deep-dive.md (`[^rerun]`, `[^bytecodes]`) and concurrency/synchronization-deep-dive.md. Their owners are editing them.
- **My files:** no FAIL and no warning.
- **Remaining warnings:** five DD-4 warnings sit on the deep dive's `synthesized-into` dates for my five catalogs ("updated 2026-12-02 after synthesis ... re-synthesize"). The deep dive's owner should set those `on:` dates to 2026-12-02 once both sides are final.

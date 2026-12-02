# Verification of the Python knowledge-doc corrections (py1 scope)

Scope: the uncommitted diff in `<workspace>/agent-knowledge-python-review` (branch `kb/python-bp-review`) for 7 files:
- `knowledge/python/best-practices/python-best-practices-lab-deep-dive.md` (written **L** below)
- `knowledge/python/concurrency/synchronization-deep-dive.md` (**S**)
- `knowledge/python/concurrency/synchronization-primitives.md` (**P**)
- `knowledge/python/best-practices/concurrency-and-synchronization.md` (**C**)
- the three `index.md` files

Line numbers refer to the working-tree files. Nothing in the worktree was edited.

Verdict: no blocking error in the race, GIL (global interpreter lock), JSON, NewType, `__radd__`, signal, queue or executor claims. All of them reproduce. Found: 1 provenance error, 9 gaps and 9 nits. Fix the error and gaps G1 to G5 before committing.

## Findings

### E1 — error — L:5 (applies-to) and L:3247–3248 (the `[^rerun]` sub-bullets)
- **Text:** "CPython 3.13.7 and 3.14.5, Homebrew, same host"; "gave `False False` on Homebrew 3.13.7"; "`probe_specialize.py` on Homebrew 3.13.7 and 3.14.5".
- **Problem:** 3.13.7 is not the Homebrew build.
  - `/usr/local/bin/python3.13` links to `/Library/Frameworks/Python.framework/Versions/3.13/bin/python3.13`, and `-VV` prints `3.13.7 (v3.13.7:bcee1c32211, Aug 14 2025) [Clang 16.0.0]`. That is the python.org installer build, and it comes first on the `PATH`.
  - The only Homebrew keg is `/opt/homebrew/Cellar/python@3.13/3.13.13_1`, which reports 3.13.13.
  - The results still hold on both 3.13 builds. Both gave `gc.is_tracked({})` and `gc.is_tracked({'a': 1})` → `False`, and `gc.is_tracked(tuple([1, 2]))` → `True`. Both printed the same `CALL_LIST_APPEND` / `CALL_BUILTIN_O` pair.
- **Replacement:**
  - L:5 entry: `"CPython 3.13.7 (python.org installer) and 3.14.5 (Homebrew), same host, for the version comparisons of the 2026-12-02 re-run"`
  - L:3247: "... gave `False False` on 3.13.7 (python.org build; Homebrew 3.13.13 gave the same) and `True True` on 3.14.5 and 3.15.2 ..."
  - L:3248: "`probe_specialize.py` on 3.13.7 (python.org build) and Homebrew 3.14.5 printed ..."

### G1 — gap — S:85, S:1237, P:34, C:40, C:79, C:81 (`multiprocessing.BoundedSemaphore` on macOS)
- **Text:**
  - S:85: "`multiprocessing.BoundedSemaphore` cannot make that check on macOS"
  - P:34: "on macOS it cannot catch an extra release"
  - C:40: "except on macOS, where it cannot detect an extra release"
  - C:81: "The process version cannot check on macOS"
- **Problem:** this holds only when the start value is above 1. With a start value of 1, the check still runs on macOS. The documentation's "indistinguishable from `Semaphore`" (which the docs back correctly with `[^multiprocessing]`) simplifies the source.
- **Evidence:**
  - CPython v3.15.2 `Modules/_multiprocessing/semaphore.c`, lines 415–417: `#ifdef HAVE_BROKEN_SEM_GETVALUE` / `/* We will only check properly the maxvalue == 1 case */` / `if (self->maxvalue == 1) {` … raises `ValueError`.
  - Re-run on the host with `python3.15 -I`: `BoundedSemaphore(1).release()` → `ValueError: semaphore or lock released too many times`. `BoundedSemaphore(2)` and `BoundedSemaphore(3)` → no error. `multiprocessing.Lock().release()` on an unlocked lock → `ValueError`.
  - In the container, all three start values raise.
- **Replacement:**
  - S:85: "`multiprocessing.BoundedSemaphore` cannot make that check on macOS when its start value is above 1. The documentation calls it indistinguishable from `Semaphore` there, because `sem_getvalue()` is not implemented ✅[^multiprocessing], and without it CPython checks only a start value of 1 ✅[^mp-semaphore]. On the lab Mac an extra release of `BoundedSemaphore(2)` raised nothing, while `BoundedSemaphore(1)`, and every bounded semaphore in the Linux container, raised `ValueError` ✅[^rerun]."
    - Add the References entry: `- [CPython source: Modules/_multiprocessing/semaphore.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Modules/_multiprocessing/semaphore.c) — CPython core developers, 2026. Rank 1. Backs: §3.3 (only a start value of 1 is checked where sem_getvalue() is broken). [^mp-semaphore]`
    - Record the start-value-1 run in RR8.
    - Verified count +1.
  - P:34: "`BoundedSemaphore(n)`; on macOS with n > 1 it cannot catch an extra release ✅[^multiprocessing]"
  - C:40: "... `multiprocessing.BoundedSemaphore(n)` for processes, except on macOS with n > 1, where it cannot detect an extra release"
  - C:79: "... for processes, except on macOS with a limit above 1"
  - C:81: "The process version cannot check on macOS when its start value is above 1, because `sem_getvalue()` is not implemented ✅[^multiprocessing]: ..."
  - S:1237 (RR8 bullet): add "`BoundedSemaphore(1)` still raised `ValueError` on macOS."

### G2 — gap — L:111 (§3.3)
- **Text:** "In 3.15.2 a tuple of atomic values was untracked, while every dict was tracked, even an empty one".
- **Problem:** this generalizes from the single case that was recorded, `tuple([1, 2])`. Tuples of atomic values that are built in other ways stay tracked.
- **Evidence:** re-run with `python3.15 -I`, `python3.15t -I` and in the container, with `a, b = 1, 2`:
  - `tuple([1, 2])`, `(a, b)` and `tuple(['s', 2])` → `False`.
  - `tuple(range(3))` and `(a,) + (b,)` → `True`.
  - `tuple(range(3))` became untracked only after `gc.collect()`.
  - The dict half is correct: `{}`, `dict()`, `{'a': 1}`, `dict(a=1)` and a dict comprehension all gave `True` on 3.14.5 and on 3.15.2 (both builds and the container).
- **Replacement:** "In 3.15.2 `tuple([1, 2])` was untracked as soon as it was built, while every dict was tracked, even an empty one. A tuple of atomic values built in other ways, such as `tuple(range(3))`, stayed tracked until a collection untracked it. The dict example the `gc` page still gives stopped holding in 3.14 (§6) ✅[^rerun]". Add those two tuple cases to the gc sub-bullet at L:3247.

### G3 — gap — L:127 (§3.5) and L:3250 (record)
- **Text:** "a file next to a script that is named like a standard module which is neither built in nor already imported at start-up (`random.py` or `json.py`, but not `os.py` or `time.py`) hijacks the import ✅[^rerun]".
- **Problem:** the rule misses frozen modules, and the record does not cover `random`.
  - Frozen modules that start-up does not import cannot be shadowed either, so the "neither … nor" rule has counter-cases.
  - The recorded re-run tested only `os`, `time`, `json` and `math`, not the `random.py` the sentence names.
- **Evidence:** the container and the host each ran `python main.py` in a temp folder with a local file for each name.
  - `json`, `math` and `random` were shadowed.
  - `ntpath`, `runpy` and `__hello__` were not shadowed. For these, `_imp.is_frozen()` → `True` and they were not in `sys.modules` at start-up.
  - `time` is the only built-in among the names tested.
- **Replacement:**
  - L:127: "... named like a standard module which is neither built in, frozen, nor already imported at start-up (`random.py` or `json.py`, but not `os.py`, `time.py` or `runpy.py`) hijacks the import ..."
  - L:3250: "Files `os.py`, `time.py`, `json.py`, `math.py`, `random.py` and `runpy.py` next to a `main.py` that imports them ...: `json`, `math` and `random` were shadowed; `os` (imported at start-up), `time` (built in) and `runpy` (frozen) were not."

### G4 — gap — C:43, C:96 (`PY-K9`) and P:17 (TL;DR): the `ContextVar` finding was not carried into the catalogs
- **Problem:** the synthesis did not carry RR5 into the catalogs.
  - The deep dive now says (S:103, and the §6 row) that on the default build `loop.run_in_executor()` and a plain `Thread` see the variable's default value. It also says that on the free-threaded build a reused pool worker keeps the first request's value.
  - Catalog `PY-K9` still recommends `ContextVar` and mentions only `to_thread`.
  - P:17 offers `run_in_executor()` as an equal alternative to `to_thread()`.
  - The `synthesized-into` dates were nevertheless bumped to 2026-12-02.
- **Evidence:**
  - RR5 reproduced. Default build: `{'asyncio.to_thread': 'req1', 'loop.run_in_executor': '-', 'threading.Thread': '-'}`. Free-threaded pool: `('req2', 'req1', 'req2')`. The container matched the default build.
  - The `to_thread` documentation states that the context is propagated. The `run_in_executor` documentation says nothing about context.
- **Replacement:**
  - C:43 Practice: "`contextvars.ContextVar`; reach threads through `asyncio.to_thread()`, not `loop.run_in_executor()`; keep `threading.local` for code that is purely threaded".
  - C:96, append: "`loop.run_in_executor()` and a plain `threading.Thread` do not carry it. In the re-run they saw the default value on the default build. On the free-threaded build, where a new thread copies the context of the thread that started it ✅[^free-threading], a reused pool worker kept the first request's value ✅[^lab]. Pass request values to executor jobs as arguments."
  - P:17: "... with `asyncio.to_thread()`, which also carries the task's context variables (`loop.run_in_executor()` does not ✅[^lab]), or `loop.run_in_executor()` ..."
  - Recount: C +2, P +1.

### G5 — gap — C:61 and C:48 (`PY-K2` lookup, `PY-K14` row): wording the re-runs contradict
- **Text C:61:** "because each thread's 100,000 updates took about one 5 ms switch interval, too short for the threads to interleave"
  - **Problem:** the re-run lost updates at 100,000 in 2 of 45 Mac trials (S:75; the `[^rerun]` record at S:1276). So the threads can interleave; the deep dive says "barely overlapped".
  - **Replacement:** "..., so the threads barely interleaved (a re-run lost updates in 2 of 45 such trials on the Mac);"
- **Text C:61:** "`d[k] = d[k] + 1` and `d[k] += 1` kept every update in the same tests"
  - **Problem:** `d[k] += 1` was tested only at 1 µs (microsecond) (RR3). The 1,000,000-update test (RR2) used only `box["n"] = box["n"] + 1`.
  - **Replacement:** "... kept every update in the re-runs that tested them (1 µs interval; and the first form also with 1,000,000 updates per thread) ..."
- **Text C:48:** "once each thread ran longer than a switch interval (1,000,000 updates)"
  - **Problem:** 100,000 updates already took 4.5–5.5 ms, sometimes longer than one 5 ms interval.
  - **Replacement:** "once each thread ran about ten switch intervals (1,000,000 updates)".

### G6 — gap — S:524 (TH11 bullet, under "What it shows ✅[^lab]")
- **Text:** "A writer-preferring version counts waiting writers and makes new readers wait while that count is above zero."
- **Problem:** neither the lab nor the re-run tested this, and no source is cited.
- **Evidence that it holds:** I ran RR6's driver unchanged against a TH11 variant whose `acquire_write` increments `_waiting_writers` and whose readers also wait for `_waiting_writers == 0`. The writer got in after 0.02 s (`python3.15 -I`) and 0.03 s (`python3.15t -I`). TH11's lock under the same driver timed out at 2.01 s and 2.00 s.
- **Replacement:** add this as RR6b in §4.5 (code and output), then append "✅[^rerun]: under RR6's readers it let the writer in after 0.02 s (default build) and 0.03 s (free-threaded build)". Verified count +1. The alternative is to move the sentence out of the "What it shows" list as plain design advice.

### G7 — gap — S:880 (AS6 bullet)
- **Text:** "With no other timer or I/O pending, nothing would have woken it."
- **Problem:** this is an untested inference inside a ✅-backed bullet. RR7 always had the `wait_for` timer pending.
- **Evidence that it holds:** I resolved the future directly with no timeout. A watchdog thread called `loop.call_soon_threadsafe(lambda: None)` at 4 s. The task woke 3.952 s (`python3.15`) and 3.951 s (`python3.15t`) after `set_result`.
- **Replacement:** record this as RR7b and write: "With no timer pending, it woke only when another thread called `call_soon_threadsafe` 4 s later, 3.95 s after the future was resolved ✅[^rerun]." Verified count +1.

### G8 — gap — L:7 (`last-verified`), L:3240 (status line), L:5 (documentation applies-to entry)
- **Text:** `last-verified: 2026-12-01`; "Last verified: 2026-12-01"; "Python 3.15 documentation and PEPs as served on 2026-12-01".
- **Problem:** 16 new ✅ marks rest on checks of 2026-12-02: `[^rerun]`, `[^bytecodes]`, the `gc` example and the `ast` quote. A ✅ means "verified against the cited source on `last-verified`" (`_system.md` §3). The sibling deep dive S bumped both dates.
- **Replacement:**
  - `last-verified: 2026-12-02`
  - Status line date: `2026-12-02`
  - Documentation entry: "Python 3.15 documentation and PEPs as served on 2026-12-01 (`gc`, `ast` and the CPython v3.15.2 source re-read on 2026-12-02)"

### G9 — gap — P:124 (Trade-offs, `asyncio` row)
- **Text:** "No lock needed for code that runs between two `await`s (an update that spans an `await` still needs `asyncio.Lock`)".
- **Problem:** this is a changed claim with no ✅.
- **Source that says it:** asyncio-dev, "While a Task is running in the event loop, no other Tasks can run in the same thread. When a Task executes an await expression, the running Task gets suspended".
- **Replacement:**
  - Add "✅[^asyncio-dev]" after "two `await`s".
  - Add the References entry: `- [Developing with asyncio](https://docs.python.org/3/library/asyncio-dev.html) — Python Software Foundation, living. Rank 1. Backs: Trade-offs (no other task runs until the current one awaits). [^asyncio-dev]`
  - Verified count 48 → 49, plus any change from G4.

### N1 — nit — L:27 (TL;DR)
- **Text:** "as 3.13 and 3.14 already did ✅[^rerun]".
- **Problem:** true, but it implies the instruction started in 3.13. The list-append specialization exists since 3.11: `PRECALL_NO_KW_LIST_APPEND` in v3.11.0 `Lib/opcode.py` line 307, and `CALL_NO_KW_LIST_APPEND` in v3.12.0 `Python/bytecodes.c` line 3046.
- **Replacement:** "as every release since 3.11 has (re-run on 3.13 and 3.14)". This needs the 3.11 source as a reference, or keep the measured wording.

### N2 — nit — L:95 and L:3220
- **Text:** "the form for any built-in C function that takes one argument".
- **Problem:** `CALL_BUILTIN_O` is guarded by `_GUARD_CALLABLE_BUILTIN_O` and commented "Builtin METH_O functions". A one-argument built-in that uses `METH_FASTCALL` specializes to `CALL_BUILTIN_FAST`.
- **Replacement:** "the form for built-in C functions declared to take exactly one argument (`METH_O`)".

### N3 — nit — S:74, P:115, C:61; reference entries S:1280, P:148 and C's `[^bytecodes]` entry
- **Text:** "the end of a call (`CALL`)"; "the `RESUME`, `JUMP_BACKWARD` and `CALL` macros include `_CHECK_PERIODIC`".
- **Problem:** in v3.15.2 the three macros end with three different ops:
  - `RESUME` uses `_CHECK_PERIODIC_IF_NOT_YIELD_FROM` (line 224). It is skipped when resuming after `yield from` or `await`.
  - `JUMP_BACKWARD` uses `_CHECK_PERIODIC` (line 3547).
  - Generic `CALL` uses `_CHECK_PERIODIC_AT_END` (line 4457), as do the C-call specializations, including `CALL_METHOD_DESCRIPTOR_FAST` (line 5372), which runs `d.get()`.
  - `CALL_LIST_APPEND`, `CALL_LEN`, `CALL_ISINSTANCE` and `CALL_TYPE_1` have no check. Calls into Python functions check at the callee's `RESUME`.
  - The `d.get` conclusion stands.
- **Replacement:**
  - Body text: "the end of most calls to C functions (`CALL`)".
  - References: "(`RESUME`, `JUMP_BACKWARD` and `CALL` include `_CHECK_PERIODIC_IF_NOT_YIELD_FROM`, `_CHECK_PERIODIC` and `_CHECK_PERIODIC_AT_END`)".

### N4 — nit — S:103
- **Text:** "on the free-threaded build, where a new thread starts with a copy of its creator's context ✅[^free-threading]".
- **Problem:** the how-to says "a copy of the Context() of the caller of start()". The behaviour depends on `sys.flags.thread_inherit_context`, which is true by default on the free-threaded build and false on the default build. RR5 prints this flag. The default-build result therefore assumes the default flags.
- **Replacement:** "where `sys.flags.thread_inherit_context` is on by default, so a `threading.Thread` starts with a copy of the context of the thread that called its `start()` ✅[^free-threading]".

### N5 — nit — L:3273 and L:3282
- **Problem:** the `[^gc]` entry ("Backs: §3.3") and the `[^ast]` entry ("Backs: §3.4, §5") are now also cited in the §6 table.
- **Replacement:** add "§6" to both Backs lists.

### N6 — nit — `knowledge/index.md`:4
- **Problem:** `last-updated: 2026-12-01`, although the python row changed today. The two other index files were bumped.
- **Replacement:** `last-updated: 2026-12-02`.

### N7 — nit — `knowledge/python/best-practices/index.md`:10
- **Text:** "the performance, memory and concurrency evidence also on the free-threaded build".
- **Problem:** only the thread examples of the concurrency evidence ran on `python3.15t`. The process and `asyncio` examples ran on the default build only (C Scope, C:22).
- **Replacement:** "(on the default build; the performance and memory evidence and the thread examples of the concurrency evidence also on the free-threaded build)".

### N8 — nit — L:3235 (Limits)
- **Text:** "One machine (arm64 macOS) …; x86-64 or Linux may shift them".
- **Problem:** the 2026-12-02 re-run ran every §4 script in a Linux arm64 container (the record at L:3245).
- **Replacement:** "One machine (arm64): macOS for the lab, and a Linux container on the same machine for the 2026-12-02 re-run, which kept every ratio's direction; x86-64 may shift them."

### N9 — nit — L:1454 (`PY-Y12` sentence)
- **Text:** "34–43 ns against 16–22 ns".
- **Problem:** my re-run measured `UserId(42)` at 30.7–30.8 ns on the host and 33.2–33.3 ns in the container, against 15.1–16.0 ns for `ident(42)`. That is the same direction and about twice the cost, but below the stated range.
- **Suggestion:** state it as a ratio: "about twice the cost of a plain Python function returning its argument (34–43 ns against 16–22 ns in one re-run)". Optionally add `[^typing]` for the documented "not much overhead beyond that of a regular function call".

## Verified

### Counts, footnotes and validator
- **Verification status counts** equal the real number of ✅ marks in the body: L 92, S 91, P 48, C 96. In each file the status line holds one extra ✅. HEAD counts (76, 67, 44, 87) follow the same convention.
- **Footnotes:** in all four docs, every footnote used has a References entry and every entry is used.
- **Paths, names and front matter:**
  - The only `/tmp` paths are the existing `/tmp/pylab` lab paths. There are no review paths, no `~/.copilot` paths and no personal names.
  - No new front-matter keys were added.
- **Validator:** `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → PASS, with no warnings on these files.
- **Source ranks:** the github.com/python/ rule in `source-ranks.json` gives Rank 1, which matches the new `[^bytecodes]` entries. The blob URL returns HTTP 200.

### KB-13 (no correct content removed without a reason)
Every `-` line is replaced by a narrower or corrected statement:
- "generic `CALL_BUILTIN_O`" (wrong)
- the gc dict example (wrong since 3.14)
- "146 modules" (they were 146 `-X importtime` lines, and the asyncio import itself added 115 modules)
- "cannot run pip" (it is venv's `ensurepip` that fails)
- "two failed" (they were 2 errors)
- the `[^timeit]` row (`timeit` does not back interleaving)
- "unrelated timer" (it was the `wait_for` call's own timer)
- "`ContextVar` follows into threads" (wrong)
- "deadlock" → "can deadlock"
- "blocks forever"
- `run.sh` in the docstrings: no script reads `sys.argv`, so the new docstrings are accurate

### Sources checked (docs.python.org 3.15.2 pages, CPython tag v3.15.2)
- **`Python/bytecodes.c`:**
  - Periodic checks: `RESUME` (`_CHECK_PERIODIC_IF_NOT_YIELD_FROM`), `JUMP_BACKWARD` (`_CHECK_PERIODIC`), `CALL` (`_CHECK_PERIODIC_AT_END`).
  - The `CALL` family includes `CALL_BUILTIN_O` and `CALL_LIST_APPEND`.
  - `_CALL_BUILTIN_O` ("Builtin METH_O functions") calls through `PyCFunction_GET_FUNCTION`.
  - `_CALL_LIST_APPEND` calls `_PyList_AppendTakeRef`.
- **`gc` page:** the "dicts containing only atomic keys and values" text, and an example showing `{"a": 1}` → `True`. The same example still shows `{}` → `False`, which 3.15.2 contradicts.
- **`multiprocessing`:** the macOS note on `BoundedSemaphore` and `sem_getvalue()`.
- **`contextvars`:** "Since each thread has its own context stack, ContextVar objects behave in a similar fashion to threading.local()".
- **Free-threading how-to:** `thread_inherit_context`.
- **asyncio-platforms:** Windows event loops do not support `add_signal_handler`.
- **asyncio-eventloop:** "Availability: Unix".
- **asyncio-future:** "Not thread-safe".
- **asyncio-dev:** "Almost all asyncio objects are not thread safe".
- **Library and Extension FAQ (frequently asked questions):** "Python interfaces were added in Python 3.14 through the concurrent.interpreters module and the InterpreterPoolExecutor class".
- **`concurrent.futures`:** `InterpreterPoolExecutor`, "Added in version 3.14".
- **`queue` and `asyncio.Queue`:** `shutdown`, "Added in version 3.13".
- **`ast.literal_eval`:** "not free from attack" and "Calling it on untrusted data is thus not recommended".
- **`typing.NewType`:** the overhead wording.

### Probes re-run (host `python3.15`, `python3.15t`, `python3.13` (3.13.7 and 3.13.13), `python3.14`, and the `python:3.15.2-slim` container)

**Container image.** The digest is `sha256:63bb298d…` as recorded. It reports OpenSSL 3.5.9, Expat 2.9.0, GCC 14.2.0, aarch64, 8 CPUs (central processing units), and start method forkserver.

**Race probes.**
- **RR1, 1,000,000 updates per thread.** Every trial lost updates.
  - Mac default build: kept 1,590,862–2,477,065 of 4,000,000 (lost 38–60%).
  - Container: kept 1,695,902–3,388,947 (lost 15–58%).
  - The docs' "29% to 70%" is the range of the recorded run; mine differs, which their "counts vary" caveat already covers.
- **RR2 and RR3.** The same pattern reproduced exactly:
  - The forms with no call between read and write kept every update on the default build (host and container).
  - The `d.get` form lost updates.
  - All three forms lost updates on the free-threaded build.
- **RR4.** All three TH6 splits occurred on each build and in the container. TH1b lost nothing in 20 of 20 default-build trials, and lost updates in 20 of 20 free-threaded trials.

**Thread-to-loop probes.**
- **RR5:** reproduced exactly.
- **RR6:** the writer timed out at 2.01 s and 2.00 s.
- **RR7:** the task woke 0.942, 1.942 and 2.943 s late.
- **RR8:** reproduced exactly.

**Full script re-runs.** I re-ran the whole of `sync_threads.py` (both builds and the container), `sync_asyncio.py` and `sync_pipeline.py`, and compared their output with the doc. They differ only in race counts, the TH6 split and AS6 milliseconds (1.945 s). The pipeline printed 210 and 4, in 0.09 s everywhere.

**Lab deep dive probes.**
- **Specialization:** the pair is the same on 3.13.7, 3.13.13, 3.14.5 and 3.15.2 (host and container). The aliased loop took 1.14, 1.22, 1.07, 1.16 and 1.14 times as long.
- **gc dicts:** untracked on 3.13, tracked on 3.14.5 and 3.15.2.
- **JSON nesting depth:**
  - Container: 8 MiB (mebibyte) stack; 100,000 levels → "used 8160 kB"; the deepest that parsed was about 47,400.
  - Host: `LINKFORSHARED` contains `-Wl,-stack_size,1000000` (0x1000000 = 16 MiB); 100,000 levels parsed; 1,000,000 → "used 16352 kB".
- **`probe_radd.py`:** the same output on the host and in the container. The `PY-C11` `Feet.__radd__` code does return `NotImplemented` for non-`Meters` operands.
- **`PY-E2`:** the handler labelled "bare" is `except BaseException`.
- **`PY-Q4`:** the output shows `errors: 2`.
- **`PY-D10`:**
  - `-X importtime` printed 25 module lines for `pass` and 146 for `import asyncio`, including `nt`, `msvcrt` and `_winapi`.
  - `import asyncio` added 115 modules to `sys.modules`.
  - With `lazy import asyncio`, the count went from 32 to 32, and to 148 after first use.
- **pip and venv on the host:** `python3.15 -I -m pip --version` → 26.2.2, while `python3.15 -I -m venv` fails at `ensurepip`.

## Not checked
- The PR1, PR2 and PR5 re-run numbers: `sync_processes.py` and `bench_manager.py` were not re-run.
- The load averages.
- The recorded 2-of-5 lossy TH1b re-run trials. They are not reproducible on demand; my 25 trials at 100,000 lost none.
- For the lab deep dive, the claim "behaviour matched §4" for every §4 script: only the probes listed above were re-run, not `bench_perf.py`, `bench_builtins.py` or the other probe scripts. The exact 1.16 (3.13.7) and 1.09 (3.14.5) ratios were not reproduced (mine were 1.14 and 1.07).
- The `test-tools` half of `pnpm run verify-before-commit`, and `--urls`. Only the validator ran.
- The other 11 files in the diff, including `performance.md`'s own list-append and "since 3.11" wording.

Probe scripts: `/tmp/kb-review/py1/scripts/`. Saved sources: `/tmp/kb-review/py1/src/`. Run outputs: `/tmp/kb-review/py1/bg_runs.txt`.

# Fixes from verify-py1, applied

All 19 findings from `verify-py1.md` are applied: E1, G1 to G9, and nits N1 to N9. Nothing was left out. The validator passes, with no warnings on these files. No git command was run, and no other file was touched.

File key, all paths relative to `knowledge/`:
- **L** = `python/best-practices/python-best-practices-lab-deep-dive.md`
- **S** = `python/concurrency/synchronization-deep-dive.md`
- **P** = `python/concurrency/synchronization-primitives.md`
- **C** = `python/best-practices/concurrency-and-synchronization.md`

## Applied

- **E1: 3.13.7 is the python.org build, not Homebrew's**
  - L:5 (`applies-to`): now reads "CPython 3.13.7 (python.org installer), 3.13.13 and 3.14.5 (Homebrew)".
  - In the `[^rerun]` entry, the gc and `probe_specialize` lines (L:3248–3249) now name the right builds. They add Homebrew 3.13.13, and the second-run ratios: 1.14–1.16, 1.22 and 1.07–1.09 times, "timings vary".

- **G1: `multiprocessing.BoundedSemaphore` on macOS fails to catch an extra release only when n > 1**
  - S:85 rewritten. It cites a new reference, `[^mp-semaphore]`: CPython `Modules/_multiprocessing/semaphore.c` at v3.15.2 (S:1371).
  - New probe RR8b in S, with code and output: start values 1 to 3, on the Mac and in the container (S:1293). Its result is also in the "What it shows" bullet (S:1323) and in the `[^rerun]` entry.
  - P:34: "on macOS with n > 1", now backed by ✅`[^lab]` as well.
  - C:40, C:79, C:81: "n > 1", "limit above 1" and "start value is above 1", plus the start-value-1 result.
  - The `[^lab]` entries of P and C now record the start-value-1 result.

- **G2: gc tracking of atomic tuples**
  - L:111: `tuple([1, 2])` is untracked as soon as it is built. Atomic tuples built other ways, such as `tuple(range(3))`, stay tracked until a collection untracks them.
  - The `[^rerun]` gc line (L:3248) records the extra dict and tuple cases.

- **G3: module shadowing**
  - L:127: the rule is now "neither built in, frozen, nor already imported at start-up", and the example says "not `os.py`, `time.py` or `runpy.py`".
  - The `[^rerun]` shadowing line (L:3251) adds `random`, which was shadowed, and `runpy`, `ntpath` and `__hello__`, which are frozen and were not shadowed.

- **G4: context variables do not reach `run_in_executor` threads**
  - C:43 (`PY-K9` row): the practice now says "reach threads through `asyncio.to_thread()`, not `loop.run_in_executor()`", and the evidence gives the re-run result.
  - C:96 (`PY-K9` lookup): explains that `run_in_executor` and a plain `Thread` do not carry the variable, cites the free-threaded copy-on-start rule (✅`[^free-threading]`, ✅`[^lab]`), and advises passing request values as arguments.
  - P:17 (summary): `run_in_executor` "in the lab's re-run did not carry them" ✅`[^lab]`.
  - The `[^lab]` entries of P and C and the Backs list of C's `[^free-threading]` entry were updated to match.

- **G5: catalog wording the re-runs contradict**
  - C:61 now says "so the threads barely interleaved (a re-run lost updates in 2 of 45 such trials on the Mac)", and "kept every update in the re-runs that tested them (…)".
  - C:48 now says "about ten switch intervals (1,000,000 updates)".

- **G6: the writer-preferring readers–writer lock**
  - New probe RR6b in S (S:1232), with the lock's code and output: the writer got in after 0.02 s on the default build and 0.03 s on the free-threaded build.
  - The TH11 bullet (S:524) now cites it with ✅`[^rerun]`.

- **G7: AS6, the late wake-up**
  - New probe RR7b in S (S:1271): no timer pending, and another thread calls `call_soon_threadsafe` at 4 s. The task woke 3.952 s and 3.951 s after the future was resolved.
  - The AS6 bullet (S:880) now gives that result with ✅`[^rerun]`, replacing the untested inference.

- **G8: dates in L**
  - L:7 `last-verified` and the Verification status line are now 2026-12-02.
  - The documentation entry in `applies-to` (L:5) notes the pages and source re-read on 2026-12-02.

- **G9: the `asyncio` trade-off had no source**
  - P:124 now cites ✅`[^asyncio-dev]` ("no other task … runs until the current one awaits").
  - New References entry for `[^asyncio-dev]` at P:147.

- **N1: list-append specialization is older than 3.13**
  - L:27 (summary) adds "3.11 already had such an instruction (`PRECALL_NO_KW_LIST_APPEND`)", citing a new reference `[^opcode311]`: CPython `Lib/opcode.py` at v3.11.0 (L:3262).

- **N2: `CALL_BUILTIN_O` scope**
  - L:95 and L:3220 now say "built-in C functions declared to take exactly one argument (`METH_O`)".

- **N3: where the default build can switch threads**
  - The text now says "the end of most calls to C functions". It names `CALL_LIST_APPEND`, `CALL_LEN` and `CALL_ISINSTANCE` as forms that do not check, and says `RESUME` skips the check after `await` or `yield from`: S:74, P:115, C:61.
  - The `[^bytecodes]` References entries name the exact macros: `_CHECK_PERIODIC_IF_NOT_YIELD_FROM`, `_CHECK_PERIODIC` and `_CHECK_PERIODIC_AT_END`.

- **N4: how new threads get a context**
  - S:103 now explains `sys.flags.thread_inherit_context`: it is on by default only on the free-threaded build, where a new thread copies the context of the thread that called its `start()`; on the default build a new thread starts with an empty context.
  - The RR5 bullet (S:1320) says "the thread that started it".
  - The Backs list of S's `[^free-threading]` entry was updated.

- **N5: Backs lists in L**
  - `[^gc]` (L:3274) and `[^ast]` (L:3283) now also list §6.

- **N6: `knowledge/index.md:4`**
  - `last-updated` is now 2026-12-02. Only this line changed in that file.

- **N7: `python/best-practices/index.md:10`**
  - Now reads "the performance and memory evidence and the thread examples of the concurrency evidence also on the free-threaded build".

- **N8: L's Limits section**
  - L:3235: "macOS for the lab, and a Linux container on the same machine for the 2026-12-02 re-run, which kept every ratio's direction" ✅`[^rerun]`.

- **N9: NewType call cost**
  - L:1454 now gives "31–43 ns against 15–22 ns … (about twice as long) in two re-runs whose timings vary".
  - The second run is recorded in the `[^rerun]` entry (L:3253).

- **Verification status counts** now equal the real ✅ counts: L 92 → 94, S 91 → 94, P 48 → 51, C 96 → 98. Every footnote has a References entry and every entry is used.

## Checks
- No `/tmp` paths and no personal names were added. No new front-matter keys.
- The re-runs are described in words in each doc's `[^rerun]` or `[^lab]` entry, and dated 2026-12-02.
- **GitHub links:** the github.com blob URLs (the new `[^mp-semaphore]` and `[^opcode311]`, and the existing `[^bytecodes]`) returned HTTP 503 at the time of these edits, although `[^bytecodes]` returned 200 earlier in the day. The same files load from raw.githubusercontent.com with HTTP 200. The blob form was kept to match the existing entries. Re-check the links with `--urls` before committing.
- `knowledge/python/index.md` was not changed: no finding applied to it.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → **PASS (5 warning(s))**. All 5 warnings are in other topics (KD-6 `ai-agents`, DD-4 `documentation` and `software-design`); none is in these files.

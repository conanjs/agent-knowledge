# py-sync fixes, round 3

Worktree: <workspace>/agent-knowledge-python-review (branch kb/python-bp-review). Nothing was committed. Abbreviations: DD = knowledge/python/concurrency/synchronization-deep-dive.md, SP = knowledge/python/concurrency/synchronization-primitives.md, BP = knowledge/python/best-practices/concurrency-and-synchronization.md, PI = knowledge/python/index.md.

Re-runs recorded: DD has a new §4.5 (DD:906–1238). It holds probes RR1 to RR8 with their code and verbatim output, plus a table comparing the first lab with the re-runs. The data comes from four sets of runs:
- the review's runs on 2026-12-02, with the Homebrew `python3.15` and `python3.15t` on the lab Mac;
- `python:3.15.2-slim` container runs (Linux aarch64);
- the lead's container runs: `counts.get` with 1,000,000 updates per thread kept 2,807,806, 2,698,254, 2,824,497, 1,724,173 and 1,181,449 of 4,000,000; `box["n"] = box["n"] + 1` kept every update in 3 of 3 trials at both sizes;
- a new free-threaded check: `box["n"] = box["n"] + 1` and `d[k] += 1` lost updates in every trial on `python3.15t`.

All of this is cited through a new local-artifact reference, `[^rerun]` at DD:1276, dated 2026-12-02, with the commands, image and versions, results, and a note that counts vary. SP's and BP's `[^lab]` entries now name the re-runs too.

## Applied
- **F1, macOS `multiprocessing.BoundedSemaphore`:**
  - DD:85 (§3.3): new sentence with ✅[^multiprocessing] and ✅[^rerun].
  - SP:34: the table cell now carries the macOS caveat, with ✅[^multiprocessing].
  - BP:40: the PY-K6 Practice and Evidence now carry the macOS exception. BP:79 adds it to Prefer. BP:81 Why quotes the macOS and Linux results.
  - The multiprocessing reference's Backs is updated in all three docs.
- **F2 and the lead's ask, "GIL does not make read-modify-write safe; the 100,000 test was too short":**
  - DD:18 Summary.
  - DD:75, new §3.1 item 4: one thread's 100,000 updates took 4.5 to 5.5 ms; a re-run lost updates in 2 of 5 trials; with 1,000,000 updates per thread, 15 of 15 trials lost 29% to 70%.
  - DD:514 TH1b bullet; DD:1243 §5 row; DD:1258 §6 row.
  - DD:1269 Limits now name the re-runs.
  - SP:22 Problem and SP:115 edge-case row, rewritten.
  - BP:17 Summary, BP:22 Scope, BP:36 PY-K2 Evidence, BP:48 PY-K14 Evidence, BP:61 PY-K2 Why, BP:122 PY-K14 Why.
- **F5, switches happen only where the interpreter checks:**
  - DD:74: added the 3.15 check points (`RESUME`, `JUMP_BACKWARD`, `CALL`), with a new reference `[^bytecodes]` to github.com/python/cpython/blob/v3.15.2/Python/bytecodes.c (Rank 1).
  - DD:76, new item 5: forms with no call between read and write kept every update on the default build, the `d.get` form lost updates, and all three lost updates on the free-threaded build. It ends with "depends on where the interpreter can switch, not on a guarantee", and the update still needs a lock.
  - SP:115 and BP:61: the same point, each with its own `[^bytecodes]` reference (SP:148, BP:164).
- **F3, `ContextVar` in threads:**
  - DD:103 now reads: only `to_thread` carries it; `run_in_executor` and `Thread` saw the default on the default build; on the free-threaded build a reused pool worker kept a stale value. Sources: ✅[^contextvars], ✅[^free-threading], ✅[^rerun] (RR5).
  - DD:1265: new §6 row.
  - SP:17 Summary: "`asyncio.to_thread()`, which also carries the task's context variables".
  - SP:114: wording changed from "a ContextVar is copied per task" to "each task runs in its own copy of the context".
- **F4, TH6's split is timing, not the build:** DD:520 TH6 bullet (RR4, 20 runs per build); BP:39 PY-K5 Evidence; BP:76 PY-K5 Why.
- **F6, PY-K11 Applies:** BP:45 changed from `hot path` to "always; proxy batching: hot path".
- **F7, `add_signal_handler()` is Unix-only:**
  - DD:106 §3.8, with a new reference `[^asyncio-platforms]` (DD:1289).
  - BP:50 PY-K16 Practice and Evidence; BP:130 Prefer; BP:132 Why.
  - New reference `[^asyncio-platforms]` in BP (BP:158).
- **F8, TH11 lock starves writers:** DD:524 TH11 bullet (RR6) and DD:1265 §6 row.
- **F9, AS6 woke on its own `wait_for` timer:** DD:880, with the 1 s, 2 s and 3 s results (RR7), replacing "an unrelated timer".
- **F10, thread-safety sources:**
  - DD:102: futures now cite `[^asyncio-future]` (new, DD:1287), and "almost all asyncio objects" cites `[^asyncio-dev]` (new in DD).
  - BP:101: "almost all `asyncio` objects are not thread-safe ✅[^asyncio-dev]" replaces the asyncio-sync citation.
- **F11, queue-shutdown rule-candidates:** SP:128 and BP:136 now say 3.13+ and give the process alternative (sentinel values).
- **F12, "lab on both builds":** PI row changed to "(on both builds where threads, memory or speed are involved)".
- **F13, reference label:** PI reference relabeled "Python 3 documentation … (3.15.2 when these docs were written)".
- **F14, undefined `run.sh`:** DD:116, plus the docstrings of `sync_processes.py`, `bench_manager.py` and `sync_asyncio.py`, now give plain `python3.15 -I …` commands.
- **F15, absolute wording:**
  - SP:53: "can deadlock".
  - SP:110: "blocks until another thread releases the lock, which usually means forever".
  - SP:124: `asyncio` needs no lock only for code between two `await`s.
- **F16, `InterpreterPoolExecutor` version:** BP:35 Applies is now "always; `InterpreterPoolExecutor` min version 3.14", with ✅[^faq-library]; BP:54 adds "(3.14+)".
- **Front matter, all three docs:** `last-updated` and `last-verified` set to 2026-12-02. `applies-to` names the re-runs and the container. DD's `synthesized-into` dates are set to 2026-12-02, so no DD-4 warning appears.
- **Verification counts** (recounted): DD 91, SP 48, BP 96; no ⚠️.

## Not applied
- The `Manager` ratio is 91 to 128 in the container against 29 to 52 in the lab. It is recorded in the DD §4.5 table, but the catalog numbers stay as they are, because they are scoped to the lab Mac and the Mac re-run gave 32 to 43.
- SP Problem's "something unrelated wakes the loop" is generic and not wrong (the timer is unrelated to the future), so it stays.
- concurrency/index.md and learning-path.md: no finding applied to them, so both are unchanged.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (5 warning(s))`. All 5 warnings are pre-existing and in files other than these: KD-6 graph-engineering-study-guide, and DD-4 for documentation/* and clean-architecture.

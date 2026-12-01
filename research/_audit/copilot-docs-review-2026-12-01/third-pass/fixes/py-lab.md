# py-lab fixes (round 3)

File: knowledge/python/best-practices/python-best-practices-lab-deep-dive.md, in the worktree <workspace>/agent-knowledge-python-review. This is the only file edited. No git command was run.

## Applied
Line numbers below are after the edits.

### F1: `-X importtime` count for asyncio
- **:2929, §4.10 "What it shows".** It now says the probe printed 146 `-X importtime` lines, and that those lines include:
  - the 25 modules that start-up imports anyway;
  - lines for modules that were never loaded, such as `nt` and `msvcrt`.
- `import asyncio` itself added 115 modules to `sys.modules`.
- With `lazy import asyncio`, the count stayed at its start-up value until first use ✅[^rerun].
- **Number for catalog owners.** The deep dive's number is now "added 115 modules to `sys.modules`". `modules-packaging-and-projects.md:44` and `:99` still say 146 and should cite 115.

### F2: dict tracking by the garbage collector
- **:111, §3.3.** The general rule stays ✅[^gc]. The new text says that in 3.15.2 a tuple of atomic values was untracked while every dict was tracked, and that the `gc` page's dict example stopped holding in 3.14 ✅[^rerun].
- **:3230, new §6 row (KB-17).** It records the conflict with the `gc` page's example in the pitfalls section, which is where KB-17 puts disagreements between sources.

### F3: `CALL_BUILTIN_O` is not a generic call
- **:95, §3.1.** "generic" is removed. Both instructions are specialized forms of `CALL`:
  - `CALL_LIST_APPEND` appends to the list directly;
  - `CALL_BUILTIN_O`, the form for any built-in C function that takes one argument, calls that function through its pointer ✅[^bytecodes].
- **:3220, §6 row.** Same correction.
- **New reference [^bytecodes].** `Python/bytecodes.c` at tag v3.15.2, Rank 1, GitHub org python. I checked the content through raw.githubusercontent (HTTP 200). github.com itself answers 503 to curl from here, including for the blob URLs other docs already use.

### F4: JSON nesting depth depends on the platform
- **:3229, §6 row.** It now says the C stack decides the depth, so it depends on the platform:
  - macOS lab host: a 16 MiB main-thread stack ✅[^rerun]. 100,000 levels parsed and 1,000,000 failed ✅[^lab].
  - Linux container: an 8 MiB stack. 100,000 levels failed, and about 47,400 was the deepest that parsed ✅[^rerun].
- The row now advises capping the input size.

### F5: the list-append instruction is not new in 3.15
- **:27, TL;DR.** "because 3.15 turns…" is replaced by "because the specializing interpreter runs `out.append(x)` as a dedicated list-append instruction that the alias cannot use, as 3.13 and 3.14 already did ✅[^rerun]".
- **Front matter.** `applies-to` gains the entry "CPython 3.13.7 and 3.14.5, Homebrew, same host" for this version check.

### F6: which local files shadow a standard module
- **:127, §3.5.** Only modules that are neither built in nor already imported at start-up are hijacked: `random.py` or `json.py`, but not `os.py` or `time.py` ✅[^rerun].

### F7: the timeit citation
- **:3206–3207, §5.** The row is split in two:
  - "interleaved in one process, compare ratios across runs (the lab's method)" ✅[^lab];
  - "within one timing, the lowest of several repeats is the estimate to trust" ✅[^timeit].

### F8: subtests errored, not failed
- **:3198.** "two failed" now reads "two raised `ValueError` (counted as errors, not failures)".

### F13: what fails with pip on the host
- **:2931, prose.** "cannot run pip" now reads "on the host `python3.15 -m venv` cannot bootstrap pip into a new environment".
- **:2934, the docstring of `probe_projects_container.py`.** Same correction, kept on one line, so behaviour and line count are unchanged.

### F14: literal_eval wording
- **:3228, §6 row.** It now quotes the ast page: "not free from attack" and "not recommended" ✅[^ast].

### F15: the "bare" handler
- **:1326.** The sentence now names the handler the probe used: "`except BaseException`, the handler the probe labels 'bare'…".

### F16: run.sh and the free-threaded outputs
- **:30.** "verbatim output on both builds" now reads "verbatim default-build output, plus the free-threaded output of the timing, specialization and memory probes".
- **:70.** It now says that the `run.sh` named in the docstrings is the lab's wrapper for these commands and is not reproduced here.

### Cross-item py-cat1 F3: the `PY-C11` probe
- **:929–966, §4.3.** A new probe, `probe_radd.py`, is added with its code and output, run on the host `python3.15` and in the container on 2026-12-02 ✅[^rerun]. A sentence explains why the `PY-C11` lines of `probe_classes.py` cannot show the claim.
- **:1076, new "What it shows" bullet.** Two results:
  - `Meters(1) + Feet(10)` gave 4.048, and `Meters(1) + 5` got the standard `TypeError`;
  - with a `__radd__` that accepts any operand, the `NotImplemented` version gave 4.048, while the raising version stopped with `TypeError: only RaisingMeters`.
- **Recorded outputs kept as run.** `probe_classes.py` and its 2026-12-01 outputs are unchanged (KB-13).

### Cross-item py-cat1 F6: what a NewType call costs
- **:1454, §4.5 "What it shows".** It now says `NewType` returns a plain `int` with no wrapper object.
- It adds that the probe's label "costs nothing at run time" overstates. Each `UserId(42)` is still a call: 34–43 ns, against 16–22 ns for a plain Python function that returns its argument. The text says the timings vary ✅[^rerun].
- **Probe and outputs left as run.** The label text is in the probe and in its verbatim output, so it is corrected in the prose instead.

### References
- **:3245, new [^rerun].** A local-artifact entry for the 2026-12-02 re-run, Rank 1: what ran, the image, the versions and each added check with its result. No /tmp paths.

### Envelope
- **:9–19.** All 11 `synthesized-into` dates are set to 2026-12-02 (clears DD-4).
- **:6.** `last-updated` is 2026-12-02.
- **:27.** The TL;DR now mentions the added probe and the re-run.
- **:3240.** Verification status is now "Verified: 92 claims · Unverified: 0", recounted from 93 ✅ marks minus the one in that line itself; there are no ⚠️ marks.

## Not applied
- **F9–F12.** These are in catalogs that other reviewers own (testing-logging-and-debugging.md:75, security.md:22/:165/:95, type-hints.md:95). The deep-dive side was already correct:
  - §4.11 says "a cleanup ran";
  - §4.3 holds the three password runs, and §4.8 says so;
  - PY-S8 makes no symlink claim;
  - §4.5 names only `TypeIs`.
- **F16 (part).** `run.sh` itself is not added, because it is not available to me. The doc now says it is not reproduced.

## Validator
From the worktree root, `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs 2>&1 | tail -8` printed `PASS (5 warning(s))`. All 5 warnings are in other files (KD-6 graph-engineering-study-guide; DD-4 on documentation/* and clean-architecture). No DD-4, KB-12 or any other warning names this file.

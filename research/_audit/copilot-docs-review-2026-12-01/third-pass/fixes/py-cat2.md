# py-cat2 fixes, round 3

Worktree `<workspace>/agent-knowledge-python-review`. Only my files were edited (nothing committed). New evidence comes from re-runs in `python:3.15.2-slim` on 2026-12-02, recorded as a `Re-run … [^rerun]` local-artifact entry (Rank 1) in each catalog that cites it. In all six catalogs `last-verified` and `last-updated` are now 2026-12-02, and the Verification status counts match the real ✅ counts: memory 58, modules 61, performance 64, security 108, testing 75, text 65; no ⚠️ anywhere.

## Applied

- **F1 + py-lab F1** (146 modules) → `modules-packaging-and-projects.md`:
  - **:17, :44, :99:** the text now says "about 115 modules". It explains that 146 is the count of `-X importtime` lines and that about 25 of those are start-up imports, and that `lazy import` loaded none of the 115 before first use. Cites `[^lab]` and `[^rerun]`.
  - **Rerun entry:** 25 start-up lines; 146 for `asyncio`; `sys.modules` +115 (114 with an empty environment, where `pwd` is preloaded); lazy +0, then +116.
  - **applies-to:** names the re-run.
- **F2 + py-lab F4** (JSON depth) → `security.md`:
  - **:49:** "1,000,000 deep … on the macOS host, and 100,000 deep already did in the Linux container".
  - **:131:** the macOS result is now scoped to the host; adds the container's 100,000 and 50,000 levels at 8,160 kB, and "depth depends on the platform's C stack, cap the input size".
  - **Rerun entry:** added; applies-to updated.
- **F3** (casefold recipe) → `text-files-and-data-formats.md`:
  - **:45 and :107:** the recipe is now the HOWTO's `normalize("NFD", normalize("NFD", s).casefold())`.
  - **:109:** adds why (casefold can return a non-normalized string ✅[^unicode-howto]) and the `ᾷ` counterexample ✅[^rerun].
  - **Unicode HOWTO reference:** its Backs now name PY-T11.
- **F4** (PEP 338 cited for "package set") → `modules-packaging-and-projects.md:79`: `-m` is now attributed to cmdline and PEP 338 only; "records the module's package … relative imports work" is attributed to PEP 366 (2.6). A PEP 366 reference was added at :141.
- **F5** (`files(__package__)`) → `modules-packaging-and-projects.md:42`: now `files("shop")`, with "`__package__` is deprecated in 3.15" ✅[^whatsnew315]. A What's New 3.15 reference was added.
- **F6** (non-atomic rename across file systems) → `text-files-and-data-formats.md:78`: across file systems `os.replace` "may fail" ✅[^os]. The container raised `OSError [Errno 18] Invalid cross-device link` and left the target unchanged ✅[^rerun]. The os reference's Backs were extended.
- **F7** (editable install for testing) → `modules-packaging-and-projects.md:61` (Prefer) and :63 (Why): editable install while developing, regular install for CI tests, citing the guide sentence ✅[^pypug-src].
- **F8** (copyfileobj is not fast-copy) → `text-files-and-data-formats.md:47` and :120: fast copy is attributed to `copyfile`/`copy`/`copy2`, and "`copyfileobj` copies in chunks".
- **F9** (`gc.freeze` "fork start method only") → `memory.md:122`: "wherever a process will `fork()` without `exec()` ✅[^gc]: pre-fork servers … or the `fork` start method". The gc reference's Backs were extended.
- **F10** (unclosed file in Prefer) → `memory.md:51`: now `with open(...) as f:` then `for line in f:`.
- **F11** (assret evidence attributed to autospec) → `testing-logging-and-debugging.md:37` and :64: misspelled assertion names raise on every mock, specced or not ✅[^mock]; the lab's plain `Mock()` did ✅[^lab]; only a spec rejects other missing attributes ✅[^mock].
- **F12 + py-lab F9** (both clean-ups ran) → `testing-logging-and-debugging.md:75`: "the one that logs ran, and `tearDown` did not".
- **py-lab F8** (failures versus errors) → `testing-logging-and-debugging.md:70`: "the two that raised `ValueError` were reported as errors".
- **F13** (builds mixed, "measured no faster") → `performance.md:40` and :83: `str.count` is now 40.15–41.24 on the default build, the free-threaded 5.22–5.24 and 41.21–41.37 are given separately, and the text says "were not faster on the default build".
- **py-lab F3** (`CALL_BUILTIN_O` called "generic") → `performance.md:41` and :88:
  - `CALL_BUILTIN_O` is now described as the less specific specialization of `CALL` for a one-argument built-in.
  - Re-run evidence: `dis._specializations["CALL"]` lists it next to `CALL_LIST_APPEND`; with the adaptive `dis`, `abs(x)` ran as `CALL_BUILTIN_O` and `divmod(x, 3)` as `CALL_BUILTIN_FAST`.
  - The Rerun entry (:154) and applies-to were added.
- **py-lab F10** (§4.8 cited for password timing ranges) → `security.md:22` and :165: both now name §4.3 for the timing lines of all three runs.
- **py-lab F11** (symbolic-link claim with no symlink in the probe) → `security.md:95`:
  - `..` is credited to ✅[^lab] and symbolic links to ✅[^pathlib] (new reference, `Path.resolve()`).
  - Container check ✅[^rerun]: a link inside `base` pointing outside resolved to its target and failed `is_relative_to`.
- **F15** (index row) → `knowledge/index.md:23`, python row only: "every behaviour run in CPython 3.15.2, except the best-practice rows that rest on the documentation alone". The front matter was not touched.

## Not applied

- **F14** (faulthandler on the free-threaded build dumps only the current thread on a fatal signal): nit. The text says "up to 100 threads", which stays true, so this would be a scope addition.
- **py-lab F5** ("3.15 turns `out.append(x)` into…"): none of my catalogs contains that phrase. `performance.md` says only that the tip "predates the specializing interpreter" and reports what 3.15 does, which is not wrong. 3.13 and 3.14 were not re-run here (no images).

## For other owners

- **Deep dive owner:** the validator now warns DD-4 for all six of my catalogs, because the deep dive was updated on 2026-12-02 after its `synthesized-into … on: 2026-12-01` entries. These catalogs were re-synthesized on 2026-12-02, so their `on:` dates can become 2026-12-02.

## Validator

`FAIL (7)`. All seven are KB-12 missing-footnote errors in files I do not own and that are being edited now: `python-best-practices-lab-deep-dive.md` (`[^rerun]`, `[^bytecodes]`) and `concurrency/synchronization-deep-dive.md`. None of my files has a FAIL or a new warning, apart from the DD-4 warnings above, which sit on the deep dive.

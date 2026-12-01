# Fixes applied: Python best-practices catalogs, third review (verify-py2)

All 15 findings are applied. I edited only the 11 catalog files in `knowledge/python/best-practices/`, and ran no git command that changes state. Every changed claim carries a ✅ footnote, either to a source I opened or to a re-run recorded in that doc's `[^rerun]` entry. All new re-runs are dated 2026-12-02: in `python:3.15.2-slim`, and on the lab host for the pip and venv check.

## Applied

1. **`modules-packaging-and-projects.md:22` and `:53`**
   - Scope now says that on the lab host `python3.15 -m venv` cannot bootstrap pip ✅[^rerun].
   - `PY-D1` now says the host's `python3.15` runs its own pip, but venv fails at `ensurepip` because `pyexpat` does not load ✅[^rerun].
   - Host evidence added to the `[^rerun]` entry: `import pyexpat` failed, `-m pip list` listed pip 26.2.2, `-m venv` failed at `ensurepip`.
2. **`text-files-and-data-formats.md:109`**
   - Rewritten: "Decompose before folding and normalize again after it, as the HOWTO does… The order matters:…"
   - Added that the keys stay different with a second NFC after `casefold()`.
   - The `[^rerun]` entry gains the result of NFC, casefold, NFC: `[1fb6, 3b9]` against `[3b1, 1fd6]`.
3. **`classes-and-data-modeling.md:45` and `:122`**
   - The "only" is scoped to operands of different (unrelated) types, and the subclass case is added: a subclass's reflected method is called first ✅[^datamodel].
   - The re-run shows `Sub.__radd__` answering although the left operand's `__add__` raises ✅[^rerun].
   - The `[^datamodel]` Backs line now names the subclass case.
4. **`testing-logging-and-debugging.md:37` and `:64`**
   - Now "by default on every mock… unless created with `unsafe=True`" ✅[^mock], "or its spec lists that name" ✅[^rerun].
   - New `[^rerun]` entry: `Mock`, `MagicMock`, `spec=Real` and `create_autospec` raised `AttributeError`; `unsafe=True` and `spec=["assret_called_once"]` raised nothing.
   - The container re-run is added to applies-to, and the `[^mock]` Backs line updated.
5. **`modules-packaging-and-projects.md:63` (`PY-D3`)**
   - The uncited clause is replaced by the setuptools docs' statement: an editable install loads the project folder, may expose files a regular install would not, and is not a perfect replacement for a regular install in testing ✅[^setuptools-dev].
   - New References entry: setuptools "Development Mode", Rank 1 (tier B, the project's own docs).
6. **`errors-and-exceptions.md:94` (`PY-E9`)**
   - Added: a task that fails with `KeyboardInterrupt` or `SystemExit` makes the group re-raise that exception on its own ✅[^asyncio-task].
   - The `[^asyncio-task]` Backs line updated.
7. **`performance.md:88` (`PY-P7`)**
   - `CALL_BUILTIN_O` is now "the form for any built-in C function defined to take exactly one argument (`METH_O`)" ✅[^bytecodes].
   - Added that `max(data)` runs as `CALL_BUILTIN_FAST_WITH_KEYWORDS` ✅[^rerun].
   - New References entry `[^bytecodes]` (`Python/bytecodes.c` at v3.15.2, Rank 1).
   - The `[^rerun]` entry gains the `max` and `len` results; applies-to updated.
8. **`modules-packaging-and-projects.md:44` and `:99`**
   - The parenthetical now says the 146 lines also include the 25 that start-up prints and lines for Windows-only modules that were never loaded (`nt`, `msvcrt`).
   - The `[^rerun]` entry gains the 121 lines after start-up, which name `nt` and `_winapi` twice each and `msvcrt`, none of them loaded.
9. **`modules-packaging-and-projects.md:79` (`PY-D6`)**
   - Added that current versions read the package from `__spec__.parent`, with `__package__` only a deprecated fallback ✅[^datamodel].
   - Added that under `-m` both were `'shop'` and a relative import worked ✅[^rerun].
   - New References entry `[^datamodel]` (Data model, `#module.__package__`).
10. **`modules-packaging-and-projects.md:42` (`PY-D8`)**
    - Now "`__package__` is deprecated and scheduled for removal" ✅[^whatsnew315].
11. **`modules-packaging-and-projects.md:6` and `:42`**
    - Added `PY-D8` evidence from the re-run: `files("shop")`, `files(__package__)` and `files()` all read `defaults.json` ✅[^rerun].
    - applies-to now names `PY-D6`, `PY-D8` and `PY-D10`, the host re-run and the setuptools docs.
    - The `[^rerun]` Backs line now lists Scope, `PY-D1`, `PY-D6` and `PY-D8`.
12. **`classes-and-data-modeling.md:153`**
    - The `[^rerun]` entry now points to `probe_radd.py` (deep dive §4.3) and its recorded output (`PoliteMeters(1) + FeetAny(10) -> 4.048`, `RaisingMeters(1) + FeetAny(10) -> TypeError: only RaisingMeters`), plus the added `Sub(RaisingMeters)` case.
    - The lookup now names `FeetAny.__radd__`, which accepts any left operand holding a value `v`.
13. **`security.md:131` and `[^rerun]` (line 167)**
    - Now "after about 8,160 kB".
    - The entry records that the reported use varies from 8,156 to 8,160 kB: `probe_security.py` printed 8156 kB for both 100,000 and 1,000,000 levels, a direct call 8160 kB and a worker thread 8156 kB.
14. **`type-hints.md:110` (`PY-Y12`)**
    - Now "no wrapper object, and not much overhead beyond that of a regular function call" ✅[^typing], the source's own wording.
15. **`functions-and-api-design.md:73` (`PY-F5`)**
    - Now "returns `None` to remind users that it works by side effect" ✅[^stdtypes] ✅[^sorting].
    - The `[^stdtypes]` Backs line updated.

**Verification status counts**, recounted afterwards and equal to the real body ✅ count:

| File | Before | After |
|---|---|---|
| functions-and-api-design.md | 54 | 55 |
| classes-and-data-modeling.md | 71 | 73 |
| errors-and-exceptions.md | 64 | 65 |
| modules-packaging-and-projects.md | 61 | 67 |
| performance.md | 64 | 65 |
| testing-logging-and-debugging.md | 75 | 77 |
| idioms, type-hints, memory, security, text | unchanged | unchanged |

**Other checks:**
- Every footnote pairs with a References entry.
- No ⚠️ remains.
- No new front-matter keys.
- No `/tmp` review paths; the only `/tmp` in `security.md` is the existing `/tmp/myapp.lock` example of what to avoid.

## Not applied
None.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: PASS (7 warnings), none in these 11 files. My first run raised a KB-16 warning on `performance.md`, because a colon directly after `✅[^bytecodes]` reads as a footnote definition. I changed that colon to a full stop. The remaining warnings are older ones in other docs, plus two KD-9 count mismatches in the concurrency files that another verifier owns.

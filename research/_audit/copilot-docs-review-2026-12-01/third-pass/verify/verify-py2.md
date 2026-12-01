# Final check: Python best-practices catalogs, round of 2026-12-02 (11 files)

Worktree `agent-knowledge-python-review`, branch `kb/python-bp-review`, uncommitted diff. Nothing was edited and no git command changed state.

Verdict: not clean. There is 1 error, 4 gaps and 10 nits. Every changed claim I probed held at its core. The findings are about scope ("only", "every") and about how evidence is linked to claims. The worst problem is a sentence this round left standing, although the deep dive now records a re-run that contradicts it.

Severity scale: error = a false statement; gap = true but missing a documented exception, or uncited; nit = wording, precision or consistency.

## Findings

### 1. modules-packaging-and-projects.md:22 and :53 (error)
- **Text.** Line 22 (Scope): "because the lab host's interpreter cannot run pip". Line 53 (`PY-D1`): "the Homebrew `python3.15` cannot run pip at all, because its `pyexpat` does not load".
- **Problem.** The deep dive records that the host's pip works:
  - In this same diff it changed its own wording to "on the host `python3.15 -m venv` cannot bootstrap pip into a new environment" (deep dive, the line before `probe_projects_container.py`).
  - Its review re-run records "`python3.15 -I -m pip list` listed pip 26.2.2, while `python3.15 -I -m venv` failed at its `ensurepip` step".
  - The catalog's date and applies-to were updated this round, but these two sentences were not (checklist item j).
- **Evidence.** The deep dive's `[^rerun]` entry. `python/python-lab-setup.md` line 16 says pyexpat "breaks `ensurepip`", which is about venv bootstrapping, not about running pip.
- **Replacement.**
  - Line 22: "…in the `python:3.15.2-slim` container, because on the lab host `python3.15 -m venv` cannot bootstrap pip into a new environment)".
  - Line 53: "On this knowledge base's lab host, `python3.15 -m venv` fails at its `ensurepip` step because `pyexpat` does not load; there, create environments with `python3.15 -m venv --without-pip .venv`, or work in the container (`python/python-lab-setup.md`)."

### 2. text-files-and-data-formats.md:109, `PY-T11` lookup (gap)
- **Text.** "Normalize again after `casefold()`, which can return a non-normalized string ✅[^unicode-howto]: `"ᾷ"` (`ᾷ`) and `"ᾼ͂"` gave different keys with `normalize("NFC", s).casefold()` and equal keys with the recipe above ✅[^rerun]."
- **Problem.** The example is real, but it does not show what the sentence says it shows. The keys differ because NFC is applied before casefolding; decomposing first (NFD) is what fixes it. The second normalization plays no part here:
  - Adding NFC after `casefold()` still gives different keys.
  - `NFD(s).casefold()` without the outer NFD already gives equal keys.
  - A reader could "fix" their NFC key by adding a trailing normalize and still be wrong.
- **Evidence.** Re-run in `python:3.15.2-slim`, CPython 3.15.2, 2026-12-02, code points per form:

  | Form | First string | Second string | Equal? |
  |---|---|---|---|
  | `NFC, casefold` | `[3b1, 342, 3b9]` | `[3b1, 3b9, 342]` | no |
  | `NFC, casefold, NFC` | `[1fb6, 3b9]` | `[3b1, 1fd6]` | no |
  | `NFD, casefold` | `[3b1, 342, 3b9]` | `[3b1, 342, 3b9]` | yes |
  | `NFD, casefold, NFD` | `[3b1, 342, 3b9]` | `[3b1, 342, 3b9]` | yes |

  - Scanning every code point found 0 characters for which `NFD(c).casefold()` is not already in NFD.
  - The HOWTO's recipe and its "non-normalized string" sentence are quoted correctly (docs.python.org/3.15/howto/unicode.html).
- **Replacement.** "Decompose before folding and normalize again after it, as the HOWTO does, because `casefold()` can return a non-normalized string ✅[^unicode-howto]. The order matters: `"ᾷ"` (`ᾷ`) and `"ᾼ͂"` gave different keys with `normalize("NFC", s).casefold()`, still different with a second NFC after `casefold()`, and equal keys with the recipe above ✅[^rerun]." Also add the NFC-again result (`[1fb6, 3b9]` against `[3b1, 1fd6]`) to the `[^rerun]` entry.

### 3. classes-and-data-modeling.md:45 (Catalog `PY-C11`) and :122 (Lookup `PY-C11`) (gap)
- **Text.** "the reflected method runs only when the left operand's method is missing or returns it". Lookup: "the reflected method is called only when the left operand's method is missing or returns `NotImplemented`".
- **Problem.** This "only" leaves out the exception the data model itself names. When the right operand's class is derived from the left operand's class and overrides the reflected method, the reflected method is called before the left operand's method. Reflected methods are also never called for two operands of the same type (checklist item i).
- **Evidence.**
  - Data model 3.15, "Emulating numeric types": reflected methods "are only called if the operands are of different types, when the left operand does not support the corresponding operation [3], or the right operand's class is derived from the left operand's class".
  - Re-run: `RaisingMeters(1) + Sub(2)`, where `Sub(RaisingMeters)` defines `__radd__`, returned the result of `Sub.__radd__`; the raising `__add__` was never reached.
- **Replacement.**
  - Catalog: "…and, for operands of different types, the reflected method runs only when the left operand's method is missing or returns it, or when the right operand's class is a subclass that overrides the reflected method ✅[^datamodel]".
  - Lookup: "…because, for unrelated types, the reflected method is called only when the left operand's method is missing or returns `NotImplemented` (a subclass on the right that overrides it is tried first) ✅[^datamodel]".

### 4. testing-logging-and-debugging.md:37 (Catalog `PY-Q3`) and :64 (Lookup `PY-Q3`) (gap)
- **Text.** "raise `AttributeError` on every mock, with or without a spec ✅[^mock]". Lookup: "Every mock, specced or not, raises `AttributeError` for misspelled assertion methods…"
- **Problem.** "Every" leaves out two exceptions (checklist item i):
  - The documented one: `unsafe=True`.
  - A spec that lists the name: `Mock` checks these names only when they are not in its spec (CPython `unittest/mock.py`).
- **Evidence.**
  - The `unittest.mock` docs on `unsafe`: "By default, accessing any attribute whose name starts with *assert*, *assret*, *asert*, *aseert* or *assrt* will raise an AttributeError. Passing `unsafe=True` will allow access to these attributes."
  - Re-run of `assret_called_once()`:
    - `Mock()`, `MagicMock()`, `Mock(spec=Real)` and `create_autospec(Real)` raised `AttributeError`.
    - `Mock(unsafe=True)` and `Mock(spec=["assret_called_once"])` did not.
- **Replacement.**
  - Catalog: "…raise `AttributeError` by default on every mock, with or without a spec, unless it was created with `unsafe=True` ✅[^mock]".
  - Lookup: "By default every mock, specced or not, raises `AttributeError` for misspelled assertion methods such as `assret_called_once`; `unsafe=True` turns the check off ✅[^mock]".

### 5. modules-packaging-and-projects.md:63, `PY-D3` lookup (gap)
- **Text.** "…a regular installation for testing ✅[^pypug-src]: an editable install runs the source tree, so only a regular install shows files left out of the distribution."
- **Problem.** The clause after the colon is an uncited claim about how editable installs behave, in a `verified` doc. The guide gives its own reason, which can be cited.
- **Evidence.** The src-layout page says: "typically, an editable installation is used for development and a regular installation is used for testing", and "This would make certain imports work in editable installations but not regular installations."
- **Replacement.** "The guide uses an editable installation for development and a regular installation for testing, because some imports work in an editable installation but not in a regular one ✅[^pypug-src]; only the regular install shows what the distribution really contains."

### 6. errors-and-exceptions.md:94, `PY-E9` lookup (nit)
- **Text.** "when one or more tasks fail, the group raises one `ExceptionGroup` carrying all of them, even for a single failure".
- **Problem.** Two documented cases are missing:
  - A task that fails with `KeyboardInterrupt` or `SystemExit` makes the group re-raise that exception alone.
  - Base exceptions are grouped in a `BaseExceptionGroup`.
- **Evidence.**
  - asyncio-task 3.15, Task Groups: the failures "are combined in an ExceptionGroup or BaseExceptionGroup", and "If any task fails with KeyboardInterrupt or SystemExit … the initial KeyboardInterrupt or SystemExit is re-raised instead".
  - Re-run: a single `ValueError` gave `ExceptionGroup … (1 sub-exception)`, which `except ValueError` did not catch; a single `KeyboardInterrupt` came out as a bare `KeyboardInterrupt`.
- **Replacement.** Append after "even for a single failure ✅[^asyncio-task] ✅[^rerun]": "(a `KeyboardInterrupt` or `SystemExit` in a task is re-raised on its own instead ✅[^asyncio-task])".

### 7. performance.md:88, `PY-P7` lookup (nit)
- **Text.** "`CALL_BUILTIN_O` …, but the less specific one for a built-in function called with one argument".
- **Problem.** `CALL_BUILTIN_O` is the form for a built-in defined to take exactly one argument (`METH_O`), not for any built-in called with one argument.
- **Evidence.** Re-run after warm-up:
  - `max(data)`, one argument, ran as `CALL_BUILTIN_FAST_WITH_KEYWORDS`.
  - `len(data)` ran as `CALL_LEN`.
  - `abs(x)` and the alias ran as `CALL_BUILTIN_O`.
  - The deep dive's own wording is "the form for any built-in C function that takes one argument".
- **Replacement.** "…but the less specific one for any built-in C function that takes exactly one argument: CPython used it for `abs(x)` too…"

### 8. modules-packaging-and-projects.md:44 (Catalog `PY-D10`) and :99 (Lookup `PY-D10`) (nit)
- **Text.** "(its 146 `-X importtime` lines include about 25 modules that start-up imports anyway)".
- **Problem.** The figures do not add up for a reader: 146 − 25 = 121, not 115. The deep dive explains the rest (lines for modules that were never loaded); the catalog does not.
- **Evidence.** Re-run:
  - `-X importtime -c pass` printed 25 lines and `-c 'import asyncio'` 146 lines.
  - `import asyncio` added 115 entries to `sys.modules`.
  - The asyncio lines include modules that were never loaded: `_winapi`, `msvcrt`, `nt` and `sitecustomize`.
- **Replacement.** "(its 146 `-X importtime` lines also include the 25 modules that start-up imports anyway and Windows-only modules that were never loaded, such as `nt` and `msvcrt`)".

### 9. modules-packaging-and-projects.md:79, `PY-D6` lookup (nit)
- **Text.** "since Python 2.6 it also records the module's package, which is what lets its relative imports work (PEP 366) ✅[^pep366]".
- **Problem.** This is true historically (PEP 366's Python-Version is "2.6, 3.0"). On 3.15, however, the import system reads the package from `__spec__.parent`, and `__package__` is only a deprecated fallback. The same doc (`PY-D8`) calls `__package__` deprecated, so the two passages read as conflicting.
- **Evidence.** Data model 3.15, `module.__package__`: "`__package__` is now only used as a fallback if `__spec__.parent` is not set, and this fallback path is deprecated." In the re-run, `python -m shop.tool` had `__package__ == 'shop'` and `__spec__.parent == 'shop'`, and its relative import worked.
- **Replacement.** "…since Python 2.6 it also records the module's package (PEP 366's `__package__` ✅[^pep366]; current versions read it from `__spec__.parent` ✅[^datamodel]), which is what lets its relative imports work." This needs a new References entry for `[^datamodel]` (Data model, Rank 1).

### 10. modules-packaging-and-projects.md:42, Catalog `PY-D8` (nit)
- **Text.** "(`__package__` is deprecated in 3.15 ✅[^whatsnew315])".
- **Problem.** "Deprecated in 3.15" reads as "newly deprecated in 3.15". What's New only says it is "also deprecated and scheduled for removal", and the data model dates the deprecation to 3.13. The 3.15 data model even renders "removed in version 3.15", while the 3.15.2 runtime still sets `__package__`, so do not cite that line.
- **Evidence.** What's New 3.15, "Other language changes": "the `__loader__` and `__package__` attributes are also deprecated and scheduled for removal". Re-run: `__package__` was set, and accessing it raised no warning with `-W always`.
- **Replacement.** "(`__package__` is deprecated and scheduled for removal ✅[^whatsnew315])".

### 11. modules-packaging-and-projects.md:6, applies-to (nit)
- **Text.** "…the re-run of 2026-12-02 for PY-D8 and PY-D10".
- **Problem.** No `PY-D8` claim cites `[^rerun]`, and the entry's "Backs:" line lists only the Summary and `PY-D10`.
- **Replacement.** Either drop "PY-D8 and" from the applies-to, or add "; `files("shop")`, `files(__package__)` and `files()` all read the file ✅[^rerun]" to the `PY-D8` evidence and "Catalog `PY-D8`" to the `[^rerun]` Backs line.

### 12. classes-and-data-modeling.md:153, `[^rerun]` entry (nit)
- **Text.** "with `class FeetAny` whose `__radd__(self, o)` returns `round(o.v + self.v * 0.3048, 3)` for any operand … the same class with `__add__` returning `NotImplemented` gave `4.048`".
- **Problem.** This describes a different script from the canonical `probe_radd.py` the deep dive records in §4.3. There, `FeetAny.__radd__` returns `type(o)(…)` only if `hasattr(o, "v")`, and the `NotImplemented` version is a separate class, `PoliteMeters` (checklist item c: one canonical copy).
- **Replacement.** "Review re-run: … 2026-12-02: `probe_radd.py` (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.3) printed `PoliteMeters(1) + FeetAny(10) -> 4.048` and `RaisingMeters(1) + FeetAny(10) -> TypeError: only RaisingMeters`. Rank 1 …" I re-ran the deep dive's script: same output.

### 13. security.md:131, `PY-S15` lookup, and the `[^rerun]` entry (nit)
- **Text.** "…already raised it after 8,160 kB ✅[^rerun]". The entry says `probe_security.py` raised "used 8160 kB".
- **Problem.** The figure varies with the call site. Running the deep dive's `probe_security.py` in the container printed "used 8156 kB" for both 100,000 and 1,000,000 levels. A direct call printed 8160, and a worker thread 8156.
- **Replacement.** "…already raised it after about 8,160 kB" (the entry: "used 8156–8160 kB").

### 14. type-hints.md:110, `PY-Y12` lookup (nit)
- **Text.** "no wrapper object, only the overhead of a function call ✅[^typing]".
- **Problem.** The source says the call does not "introduce much overhead beyond that of a regular function call". The measured call costs about twice a plain Python function call.
- **Evidence.** typing 3.15, NewType section. Re-run: `UserId(42)` 33.3 ns, `ident(42)` 15.1 ns, a constant 4.3 ns. The deep dive records 34–43 ns against 16–22 ns.
- **Replacement.** "no wrapper object, and little overhead beyond a regular function call ✅[^typing] (`type(UserId(42))` was `int`) ✅[^lab]".

### 15. functions-and-api-design.md:73, `PY-F5` lookup (nit)
- **Text.** "`list.sort()` changes the list in place and returns `None` precisely to make that visible ✅[^sorting]".
- **Problem.** The cited page says only "returns `None` to avoid confusion". The intent wording comes from Built-in Types, which this doc already cites as `[^stdtypes]`.
- **Evidence.** stdtypes 3.15, `list.sort`: "To remind users that it operates by side effect, it does not return the sorted sequence".
- **Replacement.** "…returns `None` to remind users that it works by side effect ✅[^stdtypes] ✅[^sorting]", and add "Lookup notes `PY-F5`" to the `[^stdtypes]` Backs line.

## Verified

**Mechanical checks:**
- **✅ counts.** The Verification status count equals the real body count in all 11 files: idioms 79, functions 54, classes 71, errors 64, type-hints 67, memory 58, modules 61, performance 64, security 108, testing 75, text 65. Each added ✅ was counted against the diff.
- **Footnotes.** Every body footnote has a References entry and every References entry is cited (`[^rerun]`, `[^pep366]`, `[^whatsnew315]`, `[^pathlib]`, `[^asyncio-task]`, `[^unicode-howto]`, `[^os]`, `[^gc]`, `[^pep572]`, `[^pep695]`).
- **Front matter.** No new front-matter keys; the key sets are identical to HEAD.
- **Private content.** No `/tmp` review paths, `~/.copilot` paths or personal names in the `+` lines.
- **Validator.** `validate-knowledge.mjs` passed, with no warning on these files.

**Removed lines (KB-13).** Every `-` line was removed for a reason: wrong, contradicted by the lab, or narrowed to what its source supports. No correct content was dropped.

**Deep-dive numbers (current text):** these match.
- Join: 1.23–1.26 on the default build, 1.33–1.40 free-threaded.
- `sum`: 5.94–6.25 default, 5.22–5.24 free-threaded.
- `str.count`: 40.15–41.24 default, 41.21–41.37 free-threaded.
- `max()`/`min()`: 0.83–0.84 default, 1.03–1.17 free-threaded.
- `any()`/`all()`: 0.46–0.53.
- Alias: 1.16–1.20 default, 1.21–1.22 free-threaded.
- Imports: 146 importtime lines, 25 at start-up, 115 added.
- JSON: 16,352 kB on the host, 8,160 kB in the container.
- `PY-C11` result: 4.048.
- Torn reads: 325 in 370 in place, 0 in 81 with `os.replace`.
- `PY-Q4`: `(text='x')` and `(text='')` reported as errors.
- `PY-Q5`: `['cleanup ran']`.
- The password-hash timing lines are in §4.3, at the `summarize_timed.py` block.

**Re-runs in `python:3.15.2-slim` (CPython 3.15.2, GCC 14.2.0, `--network none`, `kbrev4-py2-*` containers, 2026-12-02):** every listed claim held.
- **Built-in shadowing:** `UnboundLocalError` for a local named like a built-in; a module-level name shadows only from its assignment on.
- **Walrus:** `x := 5` is a `SyntaxError`, while `(x := 5)` compiles.
- **`raise e`:** gives the entries `raise e` then `1/0`; a bare `raise` gives only `1/0`.
- **TaskGroup:** a single failure raised `ExceptionGroup (1 sub-exception)`, not caught by `except ValueError`.
- **`list.sort()`:** returns `None`.
- **`TypeGuard`/`TypeIs` at run time:** return plain `bool`.
- **`TYPE_CHECKING` imports:**
  - `__annotations__`, `get_type_hints` and `inspect.signature` raise `NameError`.
  - `Format.FORWARDREF` returns a `ForwardRef`.
  - A dataclass is created normally.
  - `singledispatch.register` raises `TypeError`.
- **`NewType`:** returns an `int`.
- **CALL family:** `dis._specializations["CALL"]` lists 20 forms. `CALL_LIST_APPEND` for `out.append`; `CALL_BUILTIN_O` for the alias and `abs`; `CALL_BUILTIN_FAST` for `divmod`.
- **Import counts:**
  - `import asyncio`: 146 and 25 importtime lines, 115 modules added.
  - `lazy import asyncio`: 32 modules before first use, 148 after (116 added).
- **JSON depth:** 100,000 and 50,000 levels failed at 8,156–8,160 kB, 47,000 parsed and 48,000 failed; a worker thread also failed at 50,000.
- **Symbolic links:** a link inside the base folder resolved outside it, and `is_relative_to` returned `False`.
- **`os.replace` across file systems:** `/dev/shm` to the root file system raised `OSError` Errno 18, and the target kept its old content.
- **Casefold figures:** see finding 2.
- **`-m` and package data:** under `-m`, `__package__` and `__spec__.parent` are both `'shop'` and the relative import works; `files("shop")`, `files(__package__)` and `files()` all read the file.
- **`probe_security.py` and `probe_text.py`:** same output as the lab except the JSON line, OpenSSL 3.5.9, coreutils quoting and the torn-read counts. The security and text `[^rerun]` entries say this.
- **`probe_radd.py`:** reproduced.

**Sources read (docs.python.org 3.15, PEPs, Packaging Guide):** each supports the claim it backs.
- PEP 8 imports: separate lines, the `from subprocess import Popen, PIPE` example, three groups, absolute and explicit relative imports, the "one defensible use case" for wildcards.
- PEP 572: unparenthesized at the top level is invalid, and the style recommendations.
- PEP 366: Python-Version "2.6, 3.0"; runpy sets the attribute so relative imports work under `-m`.
- PEP 695: Python-Version 3.12, `**P` syntax.
- typing: NewType overhead, `TypeIs` against `TypeGuard`, ParamSpec 3.10, `Self` 3.11.
- asyncio-task: TaskGroup grouping.
- Data model: finalization (CPython implementation detail, "Do not depend on immediate finalization"), reflected operands, `__package__`.
- What's New 3.15: `__package__` "also deprecated and scheduled for removal".
- Unicode HOWTO: the `compare_caseless` recipe and the "non-normalized string" sentence.
- Packaging Guide, src layout: editable install for development, regular install for testing.
- os: `os.replace` "may fail if src and dst are on different filesystems … atomic (POSIX requirement)".
- shutil: fast-copy in `copyfile`, `copy`, `copy2`, `copytree` and `move` since 3.8; `copyfileobj` reads in chunks.
- gc: the `freeze()` text on `fork()` without `exec()`, `disable`/`freeze`/`enable`.
- pathlib: `resolve()` resolves symbolic links and `..`.
- Sorting HOWTO and stdtypes: `list.sort`, `str.casefold`, `dict |` added in 3.9.
- unittest.mock: `unsafe`, `spec`.

## Not checked
- **URLs (KB-3).** `validate-docs-urls` (the `--urls` check) was not run. The pages above were opened under `/3.15/`, not under the `/3/` URLs the docs cite.
- **Free-threaded build and host timings.** Nothing was re-run on the macOS host or the free-threaded build. The 16,352 kB host result and every timing range were checked only against the deep dive's recorded output.
- **Unchanged lines.** Lines the diff did not touch were not reviewed, except where a changed line depends on them (finding 1).
- **Files outside scope.** The deep dive's own new claims (`gc.is_tracked` across 3.13, 3.14 and 3.15, `LINKFORSHARED` and the 16 MiB stack, the host pip check, the 3.13.7 and 3.14.5 specialization runs), and the concurrency and index files in the same diff.
- **Type checker.** No type checker was run, matching the docs' own scope.

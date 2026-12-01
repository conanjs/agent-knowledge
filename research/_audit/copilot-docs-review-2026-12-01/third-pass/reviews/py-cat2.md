# Review py-cat2: Python best-practice catalogs (memory, modules/packaging, performance, security, testing/logging, text/data) and the PR's knowledge/index.md row

Worktree: <workspace>/agent-knowledge-python-bp (63d8125). All files under `knowledge/python/best-practices/` unless a path is given.
Re-runs: `python:3.15.2-slim` (CPython 3.15.2, GCC 14.2.0, Linux aarch64, Expat 2.9.0, OpenSSL 3.5.9, pip 26.2.2), `--network none`, container `kbrev3-py-cat2-main` (now removed). Scripts were copied out of the deep dive into `/tmp/kb-review/work-py-cat2/scripts/`; outputs are in `/tmp/kb-review/work-py-cat2/run1.out` and `bench1.out`.

## Findings (most severe first)

### F1 · modules-packaging-and-projects.md:17, :44, :99 · error · confidence high
- **Claim:** "`import asyncio` loaded 146 modules, and `lazy import asyncio` deferred all of them until first use" (also: "pulled in 146 modules", "loaded none until used").
- **What is true:** 146 is the number of `-X importtime` rows. That output also lists the interpreter's own start-up imports, which are printed even for `-c pass` and are loaded whether or not `asyncio` is imported, lazily or not. `import asyncio` itself adds about 114–120 modules.
- **Evidence:** `python -I -X importtime -c pass` gives 26 rows (`_io`, `marshal`, `posix`, `codecs`, `encodings`, `abc`, `os`, `site`, `linecache` …), and `-c 'import asyncio'` gives 146 rows. `sys.modules` grew by 114 (from 34) after `import asyncio`. In a script with `lazy import asyncio`, no new modules appeared, and first use added 116. The doc's 146 is reproduced exactly by the lab script (`len(rows) - 1`), so this is a counting error, not a platform difference.
- **Suggested fix (:99):** "`-X importtime` printed 146 import rows for `python -c 'import asyncio'`, 26 of which the interpreter's own start-up prints even for `-c pass`; `import asyncio` itself added about 115 modules to `sys.modules`, and with `lazy import asyncio` none of them were loaded until the `--serve` path used it." Make the same correction in the TL;DR (:17) and in the PY-D10 row (:44).

### F2 · security.md:131 (also PY-S15 row :49) · gap · confidence high
- **Claim:** "JSON nested 100,000 levels deep parsed, and 1,000,000 levels raised `RecursionError` after using 16,352 kilobytes (kB) of C stack."
- **What is true:** the depth at which `json.loads` fails depends on the C stack of the platform and thread. The doc reports the macOS host as if it were general behaviour.
- **Evidence:** in `python:3.15.2-slim` (8 MiB stack limit), `json.loads` at 100,000 levels raised `RecursionError: Stack overflow (used 8160 kB) while decoding a JSON array…`. 50,000 levels failed too, in the main thread (8,160 kB) and in a worker thread (8,156 kB).
- **Suggested fix:** "On the macOS lab host JSON nested 100,000 levels deep parsed and 1,000,000 levels raised `RecursionError` after using 16,352 kB of C stack; in the Linux `python:3.15.2-slim` container 50,000 levels already raised it after 8,160 kB, so the safe depth depends on the platform's stack size: cap the input size instead of relying on it."

### F3 · text-files-and-data-formats.md:45, :107 · gap (contradiction with source and sibling doc) · confidence high
- **Claim:** compare `unicodedata.normalize("NFC", s).casefold()` on both sides.
- **What is true:** `casefold()` can return a non-normalized string, so the Unicode HOWTO normalizes again after casefolding: `NFD(NFD(s).casefold())`. The sibling doc `python/data-structures/strings-bytes-and-formatting.md:72` states the HOWTO recipe, so the two docs disagree.
- **Evidence:** the HOWTO (https://docs.python.org/3/howto/unicode.html) says: "there are a few characters that make `casefold()` return a non-normalized string, so the result needs to be normalized again." In the container, with `a = "ᾷ"` (ᾷ) and `b = "ᾼ͂"`, the doc's key gives `False` (`[3b1, 342, 3b9]` against `[3b1, 3b9, 342]`), the HOWTO's `compare_caseless` gives `True`, and even NFC after casefold stays `False`. A brute-force check found 238 such groups among Greek bases combined with up to three combining marks.
- **Suggested fix (:107):** "**Prefer:** `def key(s): return unicodedata.normalize("NFD", unicodedata.normalize("NFD", s).casefold())` and compare `key(a) == key(b)` (the Unicode HOWTO's recipe: `casefold()` can return a non-normalized string, so normalize again)." Make the PY-T11 row (:45) say the same.

### F4 · modules-packaging-and-projects.md:79 · gap (wrong source) · confidence high
- **Claim:** "`-m` finds the module on `sys.path` and runs it as `__main__` with its package set ✅[^cmdline] (PEP 338) ✅[^pep338]".
- **What is true:** neither cited source says the package is set. PEP 338 says the opposite for its version: explicit relative imports "don't work from a main module", to be revisited for 2.6. That fix came in PEP 366 (Python 2.6/3.0).
- **Evidence:** the cmdline `-m` entry describes locating the module and running it as `__main__`, and says nothing about `__package__` or relative imports. PEP 338 ("Import Statements and the Main Module") says relative imports "will always fail" from a main module. The PEP 366 abstract says it "allows relative imports to work automatically if the module is executed using the -m switch."
- **Suggested fix:** "`-m` finds the module on `sys.path` and runs it as `__main__` ✅[^cmdline]; since Python 2.6 it also records the module's package, which is what lets relative imports work (PEP 366) ✅[^pep366]." Add the reference "[PEP 366 – Main module explicit relative imports](https://peps.python.org/pep-0366/) — Alyssa Coghlan, 2007. Rank 1. Backs: Lookup notes `PY-D6`." Drop PEP 338 or keep it only for "-m runs a module as a script".

### F5 · modules-packaging-and-projects.md:42 · gap (conflicts with 3.15 deprecation and a sibling rule) · confidence medium
- **Claim:** Practice "`importlib.resources.files(__package__) / "defaults.json"`".
- **What is true:** What's New in 3.15 says "the `__loader__` and `__package__` attributes are also deprecated and scheduled for removal". The sibling doc `python/modules-and-packaging/modules-packages-and-imports.md:142` has the rule "Read `__spec__.cached` and `__spec__.parent`, not `__cached__` or `__package__`." The doc's own Lookup note (:87) already uses the package name.
- **Evidence:** https://docs.python.org/3/whatsnew/3.15.html (quoted above). importlib.resources docs: `files(anchor=None)`, and "If the anchor is omitted, the caller's module is used." In the container, `files(__package__)`, `files()` and `files("shop")` all read the file, and reading `__package__` did not warn yet.
- **Suggested fix:** "`importlib.resources.files("shop") / "defaults.json"` (name the package; `__package__` is deprecated in 3.15)".

### F6 · text-files-and-data-formats.md:78 · error (minor) · confidence high
- **Claim:** "The temporary file must be in the same folder (the same file system), or the rename is not atomic."
- **What is true:** across file systems the rename fails. It does not fall back to a non-atomic rename.
- **Evidence:** the `os.replace` docs say "The operation may fail if src and dst are on different filesystems. If successful, the renaming will be an atomic operation." In the container, `os.replace("/dev/shm/x", "/tmp/pylab/target")` raised `OSError [Errno 18] Invalid cross-device link`, and the target kept its old content.
- **Suggested fix:** "The temporary file must be in the same folder (the same file system): across file systems `os.replace` fails with `OSError` (`EXDEV`) instead of renaming."

### F7 · modules-packaging-and-projects.md:61 (PY-D3 Prefer) · gap · confidence medium
- **Claim:** "`pip install -e .` before testing", while the Why (:63) says the src layout catches "packaging mistakes such as files left out of the distribution".
- **What is true:** an editable install points at the source tree, so it does not catch files left out of the distribution. The Packaging Guide uses editable installs for development and regular installs for testing.
- **Evidence:** https://packaging.python.org/en/latest/discussions/src-layout-vs-flat-layout/ says "typically, an editable installation is used for development and a regular installation is used for testing."
- **Suggested fix:** "**Prefer:** `src/shop/__init__.py`, `tests/`, `pyproject.toml` at the root; `pip install -e .` while developing, and a regular `pip install .` (or the built wheel) for the test run in CI."

### F8 · text-files-and-data-formats.md:47 (PY-T13 row) · nit · confidence high
- **Claim:** "`shutil.copyfile`, `copy2` or `copyfileobj` … Since 3.8 these may use efficient, platform-specific copy operations".
- **What is true:** the docs list `copyfile()`, `copy()`, `copy2()`, `copytree()` and `move()`. `copyfileobj()` is the read/write loop those functions fall back to.
- **Evidence:** https://docs.python.org/3/library/shutil.html, "Platform-dependent efficient copy operations": "If the fast-copy operation fails … shutil will silently fall back to less efficient copyfileobj() function internally."
- **Suggested fix:** "Since 3.8 `copyfile`, `copy` and `copy2` may use efficient, platform-specific copy operations; `copyfileobj` copies between open files in chunks ✅[^shutil]; documentation only, not timed in the lab".

### F9 · memory.md:122 (PY-M13) · nit · confidence medium
- **Claim:** "This applies to the `fork` start method only".
- **What is true:** the `gc` docs scope the advice to any process that will "`fork()` without `exec()`". That includes pre-fork servers that call `os.fork()` directly (the row's own situation), and the children a forkserver process forks.
- **Evidence:** https://docs.python.org/3/library/gc.html#gc.freeze.
- **Suggested fix:** "This applies wherever a process calls `fork()` without `exec()`: pre-fork servers that call `os.fork()` themselves, or `multiprocessing` with the `fork` start method; `forkserver` is the POSIX default since 3.14 and `spawn` the macOS default (`python/concurrency/threads-processes-and-the-gil.md`)."

### F10 · memory.md:51 (PY-M1 Prefer) · nit (contradiction inside the group) · confidence high
- **Claim:** Prefer "`for line in open(path, encoding="utf-8"):`".
- **What is true:** this leaves the file unclosed, which `text-files-and-data-formats.md` `PY-T12` lists under Avoid. Development mode reports it as a `ResourceWarning` (devmode docs; lab PY-T12).
- **Suggested fix:** "**Prefer:** `total = sum(price(x) for x in rows)` · `with open(path, encoding="utf-8") as f:` then `for line in f:`"

### F11 · testing-logging-and-debugging.md:37, :64 (PY-Q3) · nit · confidence high
- **Claim:** "a misspelled `assret_called_once` raised `AttributeError`" is given as evidence for `autospec`.
- **What is true:** the protection comes from `Mock`'s `unsafe=False` default and applies to every mock, with or without a spec. The lab triggered it on a plain `mock.Mock()`.
- **Evidence:** mock docs: "By default, accessing any attribute whose name starts with assert, assret, asert, aseert or assrt will raise an AttributeError" (Added in 3.5, no spec condition). The lab code is `m = mock.Mock(); m.assret_called_once()`.
- **Suggested fix (:64):** "Every mock, specced or not, raises `AttributeError` for misspelled assertion methods such as `assret_called_once` ✅[^mock] ✅[^lab]; only a spec also catches other misspelled attributes and wrong arguments." Remove the clause from the PY-Q3 Evidence cell or reword it the same way.

### F12 · testing-logging-and-debugging.md:75 (PY-Q5) · nit (unsupported detail) · confidence high
- **Claim:** "`setUp` raised after registering two clean-ups: both ran, `tearDown` did not".
- **What is true:** the output is `['cleanup ran']`. Only the second clean-up, the logging one, is observable. The first, `self.tmp.cleanup`, prints nothing.
- **Evidence:** deep dive §4.11 output, reproduced in the container.
- **Suggested fix:** "In the lab `setUp` raised after registering its clean-ups: the clean-up that logs ran, and `tearDown` did not ✅[^lab]."

### F13 · performance.md:83 (and the PY-P6 row :40) · nit (scope) · confidence high
- **Claim:** "`max()`, `min()`, `any()` and `all()` are compiled too, but measured no faster".
- **What is true:** on the free-threaded build `max()` and `min()` were faster: the loop took 1.03–1.17 of their time. The PY-P6 row also mixes builds: "`str.count` 40.15–41.37" spans both builds (default 40.15–41.24, free-threaded 41.21–41.37), while the `sum()` figure next to it, 5.94–6.25, is default-build only (free-threaded 5.22–5.24).
- **Evidence:** deep dive §4.6, `summarize_perf.py bench_builtins` table.
- **Suggested fix:** "`max()`, `min()`, `any()` and `all()` are compiled too, but were not faster on the default build: …". In the row, write "`str.count` 40.15–41.24 times (default build)".

### F14 · testing-logging-and-debugging.md:105 (PY-Q11) · nit · confidence medium
- **Claim:** "`faulthandler` writes the tracebacks of up to 100 threads … after a timeout, or on a fatal signal".
- **What is true:** on the free-threaded build, since 3.14 `faulthandler.enable()` dumps only the current thread on a fatal error.
- **Evidence:** faulthandler docs, `enable()`: "Changed in version 3.14: Only the current thread is dumped if the GIL is disabled to prevent the risk of data races."
- **Suggested fix:** append "On a fatal signal in the free-threaded build, only the current thread is dumped (3.14) ✅[^faulthandler]."

### F15 · knowledge/index.md, python row (PR diff 9a74a0c..63d8125) · nit · confidence medium
- **Claim:** the row lists the best-practice catalogs, then ends with "— every behaviour run in CPython 3.15.2".
- **What is true:** several catalog rows rest on documentation only, as the catalogs say themselves: `PY-M6` and `PY-M13` (memory.md:17), `PY-P1`, `PY-T13`, `PY-D12`, `PY-S19` and `PY-Q7`.
- **Suggested fix:** "… — every behaviour run in CPython 3.15.2 except the best-practice rows marked as documentation-only, with a Tutorial-chapter map". The count "13 subtopics + 2 root docs" is correct.

## Checked and correct

- **memory.md:** about 40 claims checked. Re-ran `probe_memory.py` in the container (default build): every default-build number matches exactly: 40.45/0.00 MB; 88/48/88/48/72/64/184 bytes; 40.4/8.2/1.0 MB; small-int sharing `[True, True, False]` for 256/1024/1025; 40.0 MB against 0.4 kB; 50,000,000 bytes kept; lru_cache alive/cached_property freed; collector found 4; `probe_memory.py:99 +3.08 MB in 20001 blocks`; 8,856/64,856; header sizes 28/24/41/48/56/64/16; 54.2/8.4 MB; 96/96/96/160. Interned runtime strings are not immortal on the default build (`sys._is_immortal` False). Sources confirmed:
  - `sys.intern` "not immortal"
  - `getsizeof` "directly attributed"
  - free-threading HOWTO: "typically use more memory", and `sys.intern()` strings immortal there
  - FAQ: `lru_cache` keeps instances "until they age out… or until the cache is cleared"; `cached_property` "does not create a reference"
  - `gc.freeze` three-step recipe
  - `functools` maxsize=None unbounded
  - multiprocessing defaults: forkserver on POSIX since 3.14, spawn on macOS
- **modules-packaging-and-projects.md:** about 35 claims. Re-ran `probe_projects.py` and `probe_projects_container.py`: all outputs match (flat 0 / src `ModuleNotFoundError`; relative-import error text; partially-initialized-module text; `basic new`; `NotADirectoryError`; 146 rows; local `json.py` shadowing; `__main__.py` argv; venv `sys.prefix != sys.base_prefix`; pip 26.2.2; `PackageNotFoundError`). Sources confirmed:
  - PEP 751: title, Brett Cannon, Final, pylock naming, hashes required. pip 26.2.2 accepts `pylock.toml` in `-r`, marked experimental.
  - PEP 810: Final, 3.15, loads "the first time the imported name is used".
  - PEP 668 and PEP 561 (py.typed applies recursively).
  - Packaging Guide: the src layout prevents "accidental usage of the in-development copy"; requires-python; `[build-system]` "should always be present"; `[project.scripts]`.
  - cmdline: `-c`, `-m` and script `sys.path` rules; `-X importtime` cumulative/self.
- **performance.md:** about 60 claims. Every range checked against the saved six-run summary tables (§4.6) and load logs; all match, including the 64-variant median 1.15 (0.48–2.06). Re-ran `bench_perf.py`, `bench_builtins.py`, `probe_specialize.py` and `probe_builtins.py` once in the container (Linux, load about 0.7). The directions all held: alias 1.14 slower; `CALL_LIST_APPEND` against `CALL_BUILTIN_O`; loop 0.82 of `max`/`min` and 0.55–0.56 of `any`/`all`; `join(generator)` 1.31; `try` 0.83 at 0% and 2.18 at 50%; `str.format` 1.58. The `str.count` ratio was 146 on Linux against about 41 on macOS: platform-dependent, and the doc only quotes the macOS lab. Sources confirmed:
  - time-complexity page exists in the 3.15.2 docs (O(n) list, O(1) average set, `pop(k)` O(n−k))
  - profiling page: "not for benchmarking… use the timeit module"; `profiling.sampling run`; Added in 3.15
  - heapq, sorting key once per element, `re` cache, `sum` pointing to `itertools.chain`
  - PEP 709; What's New 3.11 zero-cost `try`
- **security.md:** about 70 claims. Re-ran `probe_security.py`, `probe_xml.py` and `bench_passwords.py`. All behaviours match: same-seed tokens; scrypt default `maxmem` `ValueError` and 256 MiB OK; pickle payload ran; `literal_eval` `SyntaxError: too many nested parentheses`; only `shell=True` printed INJECTED; tar `OutsideDestinationError`/`LinkOutsideDestinationError`, `/abs.txt` stripped, `extraction_filter` None; zip names kept inside; path traversal; modes `-rw-------`/`drwx------`/`-rw-r--r--`; f-string SQL returned all rows; CERT_REQUIRED/TLSv1_2; format-string leak; 4300 digits; `-P`/`-I` ignored `random.py`; audit events; repr without password; billion-laughs stopped (0.079 s), external entity undefined; threshold experiment. PBKDF2 72 ms and scrypt 271 ms are in line. Every three-run figure (0.36–0.39 µs, 67–70 ms, 289–383 ms, 175,811–185,356×, 778,232–1,011,644×) matches §4.3. Sources confirmed:
  - xml.html: "Expat versions lower than 2.7.2 may be vulnerable…"
  - pyexpat: 8 MiB threshold "usually", "below 4 MiB… not recommended", Added in 3.15
  - tarfile: `'data'` default since 3.14; filters do not prevent denial of service
  - security_warnings list and the `-I`/`-P` paragraph
  - hashlib: "As of 2022, hundreds of thousands…", "OpenSSL 1.1.0 defaults to 32 MiB"
  - OWASP: 600,000 iterations; N=2^17, r=8, p=1
  - PEP 578: "not sandboxing"; os.open mode masked by umask
- **testing-logging-and-debugging.md:** about 45 claims. Re-ran `probe_testing.py`: all behaviours match. Timings differ in absolute terms as expected (240/83 ns; 636/4.4 ms). Three-run ranges 259–283, 97–107, 606–611 and 0.8–1.5 match §4.3. Sources confirmed:
  - unittest: `--durations` 3.12; `--locals`; `-k` 3.7; `enterContext` 3.11; `tearDown` only if `setUp` succeeds; clean-ups still run
  - mock: "patch where an object is looked up"; autospec semantics and caveats
  - Logging HOWTO: "strongly advised" ×2; "Formatting… deferred"; `isEnabledFor`
  - `sys.breakpointhook` ("0" no-op; not consulted if overridden); PYTHONBREAKPOINT; `-E`/`-I`
  - faulthandler: 100 frames, 100 threads, `max_threads` in 3.15
  - devmode: default warning filter, `ResourceWarning`
- **text-files-and-data-formats.md:** about 45 claims. Re-ran `probe_text.py`. All outputs match except PY-T5 counts, which are timing-dependent (container: 20,046 torn reads in 20,071 direct, 0 in 140 atomic; same conclusion). PEP 686 confirmed: Final, "UTF-8 mode by default from Python 3.15". With `LANG=C.UTF-8` and no `PYTHONUTF8`, `sys.flags.utf8_mode` is 1 (3.14 would give 0), and `-X utf8=0` gives 0. The io docs say "Python 3.15 made Python UTF-8 Mode the default". Also confirmed: the Unicode HOWTO decode-early rule; RFC 5321 local part; `os.replace` atomic on POSIX; `tomllib` has no writer.
- **knowledge/index.md row:** "13 subtopics + 2 root docs" matches `knowledge/python/index.md` (13 subtopic rows, 2 root docs). The new "synchronization primitives" and the twelve-catalog list match the folders.
- **Links:** all 80 reference URLs in the six docs returned HTTP 200. No company names, internal hosts or personal names (KB-2).

## Not checked

- **Free-threaded build:** no `python3.15t` image is on this machine, so the free-threaded numbers (memory PY-M1/M3/M10/M12, performance free-threaded columns, PY-P17) were checked against the saved outputs only.
- **macOS-specific outputs:** the macOS host interpreter was not used (Homebrew lab host). APFS torn-read counts and macOS absolute timings come from the saved outputs only.
- **Windows behaviour:** the PY-S6 batch-file exception was checked against the subprocess docs only.
- **Durability:** nothing was tested for PY-T5 across a power loss; the doc itself scopes this out.

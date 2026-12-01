# py-lab review: knowledge/python/best-practices/python-best-practices-lab-deep-dive.md

Worktree: <workspace>/agent-knowledge-python-bp (kb/python-best-practices = origin/main for this file). Read-only; nothing in the repo was changed.
Lab copy: /tmp/kb-review/work-py-lab/ (21 scripts extracted verbatim from the doc's code blocks, so line numbers in warnings match: probe_idioms.py:41, probe_functions.py:105, probe_errors.py:177, probe_memory.py:99).

## Findings (most severe first)

**F1** · `python-best-practices-lab-deep-dive.md:2890` (output at :2878; repeated in `modules-packaging-and-projects.md:44` and `:99`) · error
- **Claim:** "`import asyncio` imported 146 modules, and `lazy import` deferred all of them until first use".
- **What is true:** the probe counts every `-X importtime` line. That count includes the 25 modules that interpreter start-up imports anyway (`encodings`, `codecs`, `os`, `site`, `linecache` and others). `import asyncio` itself adds about 115–121 modules. `lazy import` defers asyncio's own modules, not the 25 start-up ones.
- **Evidence:** in `python:3.15.2-slim` and on the host `python3.15`:
  - `python -I -X importtime -c pass 2>&1 | grep -c '^import time:'` → `26` (header plus 25 modules).
  - The same command with `-c 'import asyncio'` → `147` (header plus 146 modules).
  - `python -I -c "import sys; a=set(sys.modules); import asyncio; print(len(set(sys.modules)-a), len(a))"` → `115 33` (container), `115 34` (host).
  - With `lazy import asyncio`, `len(sys.modules)` stayed at 32 before first use and reached 148 after it.
- **Suggested fix:** "`import asyncio` added about 120 modules to the 25 that start-up imports anyway (146 `-X importtime` lines in all), and `lazy import asyncio` loaded none of asyncio's modules until first use (`PY-D10`)." In the probe, subtract the line count of `python -I -X importtime -c pass`.
- **Confidence:** high.

**F2** · `:111` · error
- **Claim:** "some types skip tracking for simple instances, such as dicts that hold only atomic keys and values ✅[^gc]".
- **What is true:** since 3.14, CPython tracks every dict, including empty ones and dicts holding only atomic values. Tuples of atomic values are the type that is still left untracked. The `gc` page's prose is stale, and its own 3.15 example contradicts the doc: `gc.is_tracked({"a": 1})` → `True`.
- **Evidence:**
  - 3.15.2 (container and host): `gc.is_tracked({})`, `gc.is_tracked({'a': 1})` and `dict(a=1)` after `gc.collect()` → `True True True`; `gc.is_tracked(tuple([1, 2]))` → `False`.
  - 3.14.5: `True True`, and the tuple `False`.
  - 3.13.7: `False False`, and the tuple `True`.
  - https://github.com/python/cpython/issues/127010 "Remove lazy dictionary tracking", fixed by PR #127027, merged 2024-11-20, labelled 3.14.
  - Doc/library/gc.rst on the 3.15 branch, lines 211–214, shows `{"a": 1}` → `True`.
  - Another KB doc already says so: `python/runtime/memory-management-and-garbage-collection.md:85` reads "`gc.is_tracked({})` | `True` in the lab".
- **Suggested fix:** "As a general rule, instances of atomic types such as `int`, `float` and `str` are not tracked by the cyclic garbage collector, while containers and user-defined objects are ✅[^gc]; in 3.15.2 a tuple holding only atomic values was untracked, while every dict was tracked, even an empty one (lazy dict untracking was removed in 3.14) ✅[^lab]."
- **Confidence:** high.

**F3** · `:95` and `:3180` (repeated in `performance.md:41` and `:88`) · error
- **Claim:** the alias "ran as the generic `CALL_BUILTIN_O`" (:95), and "the alias turns the specialized `CALL_LIST_APPEND` into a generic call" (:3180).
- **What is true:** `CALL_BUILTIN_O` is itself one of the specialized forms of `CALL`, the one for C functions that take one argument. The generic fallback is `CALL_NON_PY_GENERAL`. The alias still gets specialized; it just loses the list-specific instruction, which appends in place without a C function call.
- **Evidence:** in 3.15.2, `dis._specializations['CALL']` contains both 'CALL_BUILTIN_O' and 'CALL_LIST_APPEND', with 'CALL_NON_PY_GENERAL' as the generic member.
- **Suggested fix (:95):** "…while the same call through an alias, `append(x)`, ran as `CALL_BUILTIN_O`, the less specific specialization for any C function that takes one argument, on both builds ✅[^lab]."
- **Suggested fix (:3180):** "…the alias swaps the list-specific `CALL_LIST_APPEND` for `CALL_BUILTIN_O`, a general C-call specialization".
- **Confidence:** high.

**F4** · `:3189` (output at :2443–2444; repeated in `security.md:131`) · gap
- **Claim:** "100,000 levels parsed; 1,000,000 failed with a C-stack `RecursionError` ('Stack overflow (used 16352 kB)')".
- **What is true:** the depth limit depends on the main thread's C stack. The Homebrew macOS build links with a 16 MiB stack, which is where "16352 kB" comes from. In the official Linux container, with the default 8 MiB stack, 100,000 levels already fail; the deepest array that parsed there was about 47,400 levels. The conclusion holds (the limit is the C stack, not `sys.getrecursionlimit()`), but the numbers are macOS-only.
- **Evidence:**
  - Container `python -I probe_security.py` printed `json.loads nesting 100000: RecursionError: Stack overflow (used 8160 kB) while decoding a JSON array from a unicode string` (with `ulimit -s` = 8192).
  - A bisection in the container gave "max parsed depth about 47406".
  - Host `sysconfig.get_config_var('LINKFORSHARED')` → `-Wl,-stack_size,1000000 ...` (0x1000000 = 16 MiB). The host re-run reproduces "100000: parsed".
- **Suggested fix:** "The C stack, not the recursion limit, decides: on macOS, where CPython links a 16 MiB main-thread stack, 100,000 levels parsed and 1,000,000 failed ('Stack overflow (used 16352 kB)'); in the Linux container (8 MiB stack) 100,000 levels already failed ('used 8160 kB') — cap input size instead of relying on a depth."
- **Confidence:** high.

**F5** · `:27` (TL;DR) · gap
- **Claim:** aliasing was slower "because 3.15 turns `out.append(x)` into a dedicated instruction".
- **What is true:** this is not a 3.15 change. The list-append specialization exists since 3.11, and the instruction has been named `CALL_LIST_APPEND` since 3.13. The same instruction and the same slowdown already show on 3.13 and 3.14.
- **Evidence:** `probe_specialize.py` on host python3.13.7 and python3.14.5 printed `plain ... ['CALL_LIST_APPEND']` and `aliased ... ['CALL_BUILTIN_O']`. A 5-round alias timing gave ratio 1.16 on 3.13.7 and 1.09 on 3.14.5.
- **Suggested fix:** "…aliasing `append = out.append` made a loop 1.16–1.20 times slower, because the specializing interpreter (3.11 and later) runs `out.append(x)` as a dedicated list-append instruction that the alias cannot use…"
- **Confidence:** high.

**F6** · `:127` · gap
- **Claim:** "a file named like a standard module next to a script hijacks the import".
- **What is true:** only modules that are not built in and not already imported during start-up can be shadowed.
- **Evidence:** container, with `os.py`, `time.py`, `json.py` and `math.py` placed next to `main.py`, then `python main.py`:
  - Printed `SHADOW math` and `SHADOW json`.
  - `os from /usr/local/lib/python3.15/os.py`, and `time` stayed built-in.
- **Suggested fix:** "a file next to a script that is named like a standard module which is not built in and not already imported at start-up (for example `random.py` or `json.py`; not `os.py` or `time.py`) hijacks the import (`security.md`)."
- **Confidence:** high.

**F7** · `:3167` (§5) · gap
- **Claim:** "Measure in the same process, interleaved, and compare ratios; the lowest of several repeats is the estimate to trust ✅[^timeit]".
- **What is true:** the timeit page supports only the "lowest of several repeats" part. It says nothing about interleaving or ratios. The lab itself reports the median of per-round minima, not the lowest value.
- **Evidence:** https://docs.python.org/3.15/library/timeit.html, Note under `repeat()`: "the min() of the result is probably the only number you should be interested in". The page has no text on interleaving or ratios.
- **Suggested fix:** "Interleave the variants in one process and compare ratios across runs (the lab's method, §2.2 ✅[^lab]); within a run, the lowest of several repeats is the estimate to trust ✅[^timeit]."
- **Confidence:** high.

**F8** · `:3159` (also `testing-logging-and-debugging.md:70`) · nit
- **Claim:** "all four subtests ran although two failed"; the catalog says "the two failures were reported as…".
- **What is true:** both subtests errored (`int("x")` and `int("")` raised `ValueError`); none failed. The probe's own output says `failures: 0 | errors: 2`.
- **Evidence:** deep dive :3124, matched by the container re-run.
- **Suggested fix:** "all four subtests ran although two raised `ValueError` (reported as errors `(text='x')` and `(text='')`)".
- **Confidence:** high.

**F9** · contradiction with a catalog: `testing-logging-and-debugging.md:75` against deep dive :3016, :3127 · gap
- **Claim (catalog):** "`setUp` raised after registering two clean-ups: both ran".
- **What is true:** the probe prints only `['cleanup ran']`, so the deep dive (:3159, "a cleanup ran") shows one clean-up, not two.
- **Suggested fix (catalog):** "In the lab `setUp` raised after registering two clean-ups; the one that logged ran, and `tearDown` did not ✅[^lab]."
- **Confidence:** high.

**F10** · contradiction with a catalog: `security.md:22` and `:165` against deep dive :2517 · gap
- **Claim (catalog):** both lines say the password-timing outputs are in §4.8.
- **What is true:** the catalog's ranges at `security.md:37` ("67–70 ms", "289–383 ms") need runs 1 and 2, which are printed only in §4.3 (:952, :960, :961). §4.8 shows run 3 alone.
- **Suggested fix (catalog):** "…outputs in … §4.8 (the timing lines of all three password-hash runs are in §4.3)".
- **Confidence:** high.

**F11** · contradiction with a catalog: `security.md:95` against deep dive :2302, :2562 · gap
- **Claim (catalog):** "Resolving first also collapses `..` and symbolic links … ✅[^lab]".
- **What is true:** PY-S8 has no symbolic link (its inputs are "reports/q3.pdf", "../etc/passwd" and "/etc/passwd"). The lab backs only the `..` part.
- **Suggested fix (catalog):** cite `pathlib` docs for the symlink part, or "Resolving first also collapses `..` ✅[^lab] and symbolic links ✅[^pathlib]…".
- **Confidence:** high.

**F12** · contradiction with a catalog: `type-hints.md:95` against deep dive :1370, :1415 · gap
- **Claim (catalog):** "At run time both are ordinary `bool` functions ✅[^lab]", where "both" means `TypeIs` and `TypeGuard`.
- **What is true:** only a `TypeIs` helper was run.
- **Suggested fix (catalog):** "At run time a `TypeIs` helper was an ordinary `bool` function ✅[^lab]."
- **Confidence:** high.

**F13** · `:2892` and `:2895` · nit
- **Claim:** "because the host interpreter cannot run pip" (also in the container script's docstring).
- **What is true:** on the lab host, the base Homebrew `python3.15` runs pip 26.2.2, which has been installed there since 2026-11-24. What fails is `python -m venv`'s ensurepip step (pyexpat), which is what §2.2 :69 and `python/python-lab-setup.md` say.
- **Evidence:**
  - `python3.15 -I -m pip list` → `pip 26.2.2`.
  - `python3.15 -I -m venv /tmp/...` → `Error: Command [... '-m', 'ensurepip', '--upgrade', '--default-pip'] returned non-zero exit status 1.`
- **Suggested fix:** "…because on the host `python -m venv` cannot bootstrap pip into a new environment (`python/python-lab-setup.md`)".
- **Confidence:** high.

**F14** · `:3188` (§6) · nit
- **Claim:** literal_eval's "documentation now says it is not hardened".
- **What is true:** the ast page never says "hardened". It says the function "is not free from attack", that a small input can exhaust memory or the C stack, and "Calling it on untrusted data is thus not recommended" (https://docs.python.org/3.15/library/ast.html).
- **Suggested fix:** "Its documentation says it is 'not free from attack' (a small input can exhaust memory or the C stack) and that calling it on untrusted data is not recommended".
- **Confidence:** high.

**F15** · `:1287` · nit
- **Claim:** "A bare `except` caught `KeyboardInterrupt` and `SystemExit`".
- **What is true:** the probe (:1082) uses `except BaseException`, not a bare `except:`. The two are equivalent, but the sentence describes code the probe did not run.
- **Suggested fix:** "`except BaseException` (what a bare `except:` also catches) caught `KeyboardInterrupt` and `SystemExit`; `except Exception` did not (`PY-E2`)."
- **Confidence:** high.

**F16** · `:30` and the docstrings (e.g. :414, :603, :1423) · nit
- **Claim:** "every probe script in full with its verbatim output on both builds".
- **What is true:**
  - The `run.sh` wrapper, which every docstring names and which produced the `_runN` files and the three load logs, is not in the doc.
  - Free-threaded output is shown only for `probe_memory`, `probe_specialize`, `bench_perf` and `bench_builtins`.
  - My `python3.15t` re-run of the other probes gave the same behaviour as the default build. The only differences were counts: `gc.collect() found 472` against 29, and the `read().splitlines()` peak of 79.3 MB against 71.3 MB.
- **Suggested fix:** add `run.sh`, or change the sentence to "every probe script in full with its verbatim default-build output (free-threaded output where it differs: §4.6, §4.7)".
- **Confidence:** medium.

## Checked and correct

**Scope:**
- **Claims:** about 140 checked. That is every number, range and conclusion in the Summary, §1, §2.2, §3, all eleven "What it shows" blocks, §5 and §6, against the re-runs.
- **Sources:** 21 checked against docs.python.org 3.15.2:
  - The pages: time-complexity, What's New 3.11 and 3.12, xml, pyexpat, ast, security_warnings, cmdline, warnings, gc, timeit, tarfile, ssl, devmode, datamodel `__slots__`, heapq and typing.
  - PEP 709.
  - The typing best-practices page.
  - CPython issue #127010.
  - gc.rst on the 3.15 branch.
- **Links:** all 32 reference URLs returned HTTP 200.

**Container re-run:**
- **Command:** `docker run -d --name kbrev3-py-lab-main --network none -v /tmp/kb-review/work-py-lab:/tmp/pylab python:3.15.2-slim`, then `docker exec … python -I <probe>.py`.
- **Image:** the same index digest as the doc, sha256:63bb298d…; CPython 3.15.2 GCC 14.2.0, Expat 2.9.0, OpenSSL 3.5.9.
- **Results:**
  - probe_projects_container (PY-D1, PY-D9), probe_frozen and probe_builtins matched byte for byte.
  - probe_memory matched byte for byte, apart from the banner line.
  - probe_xml matched apart from the timing (0.080 s against 0.105 s).
  - probe_idioms, probe_oo (`-OO`), probe_functions, probe_errors, probe_typing, probe_specialize, probe_classes and probe_testing matched, apart from addresses, paths, the banner, timings, and the faulthandler thread label.
  - probe_security matched apart from the OpenSSL version, GNU `cat` quoting, and the JSON depth (F4).
  - probe_text matched apart from the PY-T5 counts: 11914 torn reads in 11916 against 325 in 370, and 0 torn with `os.replace`. Same conclusion.
  - probe_projects matched apart from the asyncio cumulative time (28,866 µs against 38,019 µs; the count is F1).

**Timing in the container (3 runs each; the default build only, since no free-threaded build is in the image). The direction of every ratio is the same; only the sizes shift:**
- **PY-P7:** 1.10–1.12 in a dedicated 6-run check. The suite's 0.76 was one noisy round (166 µs plain against about 90 µs).
- **PY-P9:** 0.81–0.82 at 0% misses, 0.85–0.87 at 1%, 1.10–1.11 at 10%, 2.16–2.25 at 50%.
- **PY-P8:** 0.92–0.96.
- **PY-P16:** `join(generator)` 1.30–1.32.
- **PY-P6 built-ins:**
  - `sum()` 5.61–6.49.
  - A loop over `max()` and `min()` 0.82–0.83, so the "built-ins not always faster" conclusion holds on Linux too.
  - `any()` and `all()` loops 0.54–0.56.
  - `str.count` 141.6–147.1 times, against the doc's "about 40" on macOS. The direction is the same, and §6's limits already say Linux may shift ratios.
- **PY-P4:** aliased `s += p` 241–281 times at 10,000 parts (doc 641–863). Still quadratic.
- **PY-P14:** `sum(lists, [])` 12.5–14.1 and 121–141. Still quadratic.
- **PY-C12:** `total_ordering >=` 1.53–1.56 (doc 1.62–1.69); `order=True` 1.89–1.92.
- **PY-Q8:** 245–252 ns against 85–92 ns.
- **PY-Q10:** 625–637 ms direct against 0.8–3.6 ms queued.
- **PY-S3:** pbkdf2 238k–240k times sha256; scrypt 905k–913k times. scrypt with N = 2^17 also failed at the default maxmem.

**Supplementary host re-run (the same Homebrew 3.15.2 builds the lab used; the load average was about 5 from other reviewers):**
- **bench_perf summary:**
  - PY-P17 free-threaded/default median 1.15, minimum 0.47, maximum 2.33 (doc 1.15, 0.48–2.06).
  - Every default range is within a few hundredths of the doc's, for example P7 1.15–1.22 default and 1.21–1.22 free-threaded, and P9 2.41–2.51 at 50%.
- **bench_builtins:** max/min loop 0.82–0.87 default and 1.01–1.08 free-threaded; any/all loop 0.46–0.54; str.count 40.1–41.0.
- **Byte-identical to the doc:**
  - probe_memory on both builds, including the free-threaded headers (44/28, 32/16) and 96 against 160 bytes after `vars(o)`.
  - probe_specialize on `python3.15t`.
- **summarize_perf.py and summarize_timed.py:** both ran unchanged on the new outputs.

**Sources confirmed:**
- What's New 3.11 says "eliminating the cost of `try` statements when no exception is raised".
- The xml page says Expat below 2.7.2 may be vulnerable; pyexpat gives 8 MiB and factor 100 as the usual defaults.
- The tarfile 3.14 'data' default, `extraction_filter` None, and the stripping of leading slashes.
- `ast.literal_eval`'s "not recommended" on untrusted data.
- The `-c`/`-m`/script rules for `sys.path[0]`, and that `-I` implies `-E -P -s`.
- The default filters, with `DeprecationWarning` shown for `__main__`, and the unittest runner enabling warnings.
- devmode shows `ResourceWarning`.
- The heapq n==1 note; PEP 709's "up to 2x"; Neumaier summation in `sum()` (gh-100425).
- The `__slots__` wording.
- `TypeAlias` deprecated since 3.12, while the typing best-practices page still recommends it.
- The ssl `CERT_REQUIRED`/`check_hostname`, and TLS 1.2 as the minimum since 3.10.
- All 13 security-considerations entries.
- The time-complexity page exists in 3.15 with O(n−k) for pop and insert.

**Other checks:** the load-average ranges in §2.2 (3.16–4.46, 3.30–3.63, 4.08–4.64) match the embedded logs. There are 16 probes, 3 suites and 64 variants. The 76 ✅ marks match the count.

## Not checked
- **Free-threaded results inside the container:** `python:3.15.2-slim` has no `python3.15t`. Free-threaded claims were re-checked only on the host Homebrew build.
- **Windows behaviour:** not run, as the doc itself states.
- **The other catalog rows:** only contradictions with the deep dive were checked (5 found: F8–F12). Other reviewers cover the catalogs' own claims.

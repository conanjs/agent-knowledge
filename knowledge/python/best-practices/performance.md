---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), macOS 26.1 arm64 (Apple M2), three timing runs per build on 2026-12-01 with the 1-minute load average between 3.10 and 4.46", "python:3.15.2-slim container (2026-12-02) for the specialized instructions of PY-P7", "CPython 3.15.2 default and free-threaded builds in Linux x86-64 containers (Intel Core i7-10750H, pinned to 8 virtual CPUs), three timing runs per build in a quiet pass on 2026-12-02, 1-minute load average 0.05 to 0.87", "Both python.org builds of CPython 3.15.2 natively on Windows 11 x64 (same laptop, affinity on 8 logical CPUs), three timing runs per build in a quiet pass on 2026-12-03, Windows CPU use below 15% at each start", "Python 3.15 documentation as served on 2026-12-01; CPython source Python/bytecodes.c at v3.15.2 as served on 2026-12-02"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, performance, cpython, timeit, profiling, set, deque, join, comprehension, specialization, exceptions, heapq, lru-cache, regex, free-threading]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: performance

## Summary
**TL;DR:** Seventeen practices for central processing unit (CPU) time in CPython 3.15: sixteen measured on the default and the free-threaded build, and one, `PY-P1` (how to measure), taken from the documentation. Pick the container with the right cost (a `set` lookup beat a list scan 17,951–19,051 times at 100,000 items; `deque.popleft()` beat `list.pop(0)` 277–289 times), let `sum()`, string methods and comprehensions do the looping, build strings with `''.join`, choose `try`/`except` or `dict.get` by how often the key is missing, and use `heapq`, `key=` and caches for the work they were made for ✅[^lab]. Some well-known tips are outdated: aliasing `append = out.append` made a loop 1.16–1.20 times slower on 3.15, `''.join()` over a generator was 1.23–1.26 times slower than over a list comprehension, and a plain loop beat `max()` and `min()` on the default build and `any()` or `all()` over a generator expression on both builds ✅[^lab]. The free-threaded build took a median 1.15 times as long single-threaded ✅[^lab]. A quiet pass on an x86-64 laptop kept every direction on the default build, with some sizes moved (the alias 1.33–1.34 times slower, the free-threaded median 1.12) ✅[^quiet-x86]. A native quiet pass on Windows on the same laptop kept most directions, but there `max()` and `min()` beat a plain loop, and `s += p` took about 24 times as long as `join` ✅[^quiet-win].
**Use this when:** a profile points at Python code, you choose between two equally clear forms in code that runs per element or per request, or someone proposes a rewrite "for speed".
**Not this doc:** memory use → `python/best-practices/memory.md`; threads, processes and parallel speed-ups → `python/best-practices/concurrency-and-synchronization.md` and `python/concurrency/threads-processes-and-the-gil.md`; import and start-up time → `python/best-practices/modules-packaging-and-projects.md`; logging overhead → `python/best-practices/testing-logging-and-debugging.md`; how the interpreter specializes bytecode → `python/runtime/bytecode-and-the-interpreter.md`; language-neutral problem classes → `performance/code-review/problem-classes.md`.

## Scope
Practices `PY-P1` to `PY-P17`; `PY-P1` rests on the documentation, the others on the lab. The timing suite `bench_perf.py`, and `bench_builtins.py` for `PY-P6`, ran 3 times on each build on 2026-12-01: 5 interleaved rounds per group, the best of 3 repeats per round, and the median of the rounds; every ratio below is the range across the 3 runs, against the group's first variant ✅[^lab]. Scripts, outputs and the load log are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.6. Other work ran on the machine (1-minute load average 3.10 to 4.46), so read the ratios, not the absolute times; a single run on a busy machine can flip a difference of 10 to 20%, which is why every ratio here is a range over 3 runs. The same two suites ran again on 2026-12-02 on an x86-64 laptop (Intel Core i7-10750H), in Linux containers pinned to 8 virtual CPUs, 3 times per build, with nothing else running (1-minute load average 0.05 to 0.87); those ranges follow the arm64 ones in the Catalog, marked x86-64, and their outputs are in the same deep dive, §4.6 ✅[^quiet-x86]. On 2026-12-03 they ran a third time natively on Windows on the same laptop, with the python.org builds, 3 times per build, each run limited to 8 logical CPUs and started only when the Windows CPU use was below 15%; those ranges are marked Windows x64 ✅[^quiet-win]. Correct and clear code comes first: a practice here chooses between two equally clear forms, and justifies a less clear one only where its Applies value holds. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Hot path | Code that runs per element, per request or per frame, so its cost is multiplied | The till at a supermarket, not the manager's office |
| Specialization | CPython replacing a general bytecode instruction with a faster one for the types it keeps seeing | A worker who learns that every parcel on this belt is the same size and stops measuring each one |
| O(n) / O(1) | Cost growing with the number of items / staying flat | Searching a stack of papers one by one / opening the right drawer of a filing cabinet |
| Quadratic | Cost growing with the square of the size: 10 times more data, about 100 times more time | Re-reading a whole book from page one every time you add a page |
| Ratio | The variant's median time divided by the first variant's median in the same group and run | "1.20" means 20% slower; "0.83" means 17% faster |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-P1` | A rewrite "for speed" with no measurement; a profiler's numbers used to compare two snippets | Profile the program to find the hot spot (`profiling.sampling` or `profiling.tracing`, 3.15); compare forms with `timeit` | always | The profilers are for execution profiles, `timeit` for benchmarks ✅[^profiling]; `timeit` advises the lowest of several repeats ✅[^timeit] |
| `PY-P2` | `x in some_list` inside a loop; a list of allowed values checked per request | Build a `set` (or `frozenset`, `dict`) once and test membership against it | hot path | List search is O(n), set lookup O(1) on average ✅[^time-complexity]; 3.10–3.17 times slower for the list at 10 items, 257–262 at 1,000, 17,951–19,051 at 100,000 ✅[^lab]; x86-64: 3.32–3.38, 260–281 and 16,905–18,433 ✅[^quiet-x86]; Windows x64: 3.12–3.21, 170–265 and 18,734–21,225 ✅[^quiet-win] |
| `PY-P3` | `queue.pop(0)` or `queue.insert(0, x)` on a list | `collections.deque` with `popleft()` / `appendleft()` | large data | A list pays O(n) memory movement for `pop(0)` ✅[^collections]; 4.29–4.43 times slower at 1,000 items, 277–289 at 100,000 ✅[^lab]; x86-64: 2.25–2.36 and 157–166 ✅[^quiet-x86]; Windows x64: 2.58–2.65 and 180–190 ✅[^quiet-win] |
| `PY-P4` | `s += part` in a loop over many parts | Collect the parts and `''.join(parts)` once | large data | PEP 8 says not to rely on CPython's in-place concatenation ✅[^pep8]; `+=` took 8.2–8.6 times as long as `join`, and 641–863 times at 10,000 parts once a second reference to the string existed ✅[^lab]; x86-64: 5.69–6.58 times, and 99–103 times with the second reference ✅[^quiet-x86]; Windows x64: 23.57–24.46 times (8.43–8.92 free-threaded), and 295–312 times with the second reference ✅[^quiet-win] |
| `PY-P5` | `for x in data: out.append(f(x))`; `list(map(lambda x: …, data))` | A list comprehension; `map` only with an existing function such as `str` | hot path | Comprehensions run inline since 3.12 ✅[^pep709]; the loop took 1.17–1.22 times as long, `map(lambda)` 2.06–2.21; `[str(x) for x in data]` took 0.99–1.19 times as long as `map(str, data)` ✅[^lab]; x86-64: 1.12–1.18, 1.97–2.12 and 1.02–1.09 ✅[^quiet-x86]; Windows x64: 1.19–1.22, 2.14–2.21 and 1.02–1.04 ✅[^quiet-win] |
| `PY-P6` | A Python loop that sums numbers, or counts or searches in a string; a loop rewritten as `max()` or `any()` "for speed" | `sum()`, and `str` and `bytes` methods (`count`, `find`, `replace`, `join`); `min()`, `max()`, `any()` and `all()` for clarity, not for speed | always | `sum()` was 5.94–6.25 times and `str.count` 40.15–41.24 times faster than a `for` loop on the default build; a plain loop took 0.83–0.84 of the time of `max()` and `min()` on the default build (1.03–1.17 free-threaded), and an explicit loop 0.46–0.53 of the time of `any()` and `all()` over a generator expression ✅[^lab]; x86-64: `sum()` 7.41–7.79 and `str.count` 77.29–81.62 times faster, the loop 0.83–0.87 of `max()` and `min()` (0.84–1.08 free-threaded) and 0.53–0.57 of `any()` and `all()` ✅[^quiet-x86]; Windows x64: `sum()` 5.32–5.63 and `str.count` 15.22–15.58 times faster, but the loop took 1.69–1.79 times as long as `max()` and `min()` (1.40–1.43 free-threaded), and 0.54–0.59 of `any()` and `all()` ✅[^quiet-win] |
| `PY-P7` | `append = out.append` (or another bound method) cached before a loop "to save the lookup" | Call `out.append(x)` directly | no gain | 1.16–1.22 times slower when aliased, on both builds: the direct call ran as `CALL_LIST_APPEND`, the list-specific specialization of `CALL`, the alias as `CALL_BUILTIN_O` ✅[^lab], the less specific specialization CPython also used for `abs(x)` ✅[^rerun]; x86-64: 1.33–1.34 times (1.15–1.18 free-threaded) ✅[^quiet-x86]; Windows x64: 1.19–1.22 times (1.10–1.11 free-threaded) ✅[^quiet-win] |
| `PY-P8` | A module-level constant read in a tight loop | Leave it as a global unless a profile shows the loop is hot; then bind it to a local or default parameter | hot path | The local version took 0.92–0.95 of the time (0.94–0.95 free-threaded): a real but small gain ✅[^lab]; x86-64: 0.98–0.99, and no stable difference free-threaded (0.96–1.02) ✅[^quiet-x86]; Windows x64: 0.93–0.94 (0.94–0.98 free-threaded) ✅[^quiet-win] |
| `PY-P9` | `try: v = d[k]` / `except KeyError` versus `d.get(k)` versus `if k in d` in a hot loop | `try`/`except` when misses are rare (about 1% or less); `dict.get` when misses are common; avoid `if k in d: d[k]`, which looks the key up twice | hot path | `try` costs nothing until it raises ✅[^whatsnew311]; against `get`: 0.77–0.79 at 0% misses, 0.84–0.85 at 1%, 1.14–1.15 at 10%, 2.36–2.41 at 50%; `if k in d` 1.13–1.50 ✅[^lab]; x86-64: 0.77–0.83, 0.81–0.85, 1.18–1.20, 2.76–2.95; `if k in d` 1.21–1.58 ✅[^quiet-x86]; Windows x64: 0.68–0.74, 0.73–0.79, 1.02–1.13, 2.24–2.48; `if k in d` 1.08–1.45 ✅[^quiet-win] |
| `PY-P10` | `sorted(data)[:k]` for the k smallest; `sorted(data)[0]` for the minimum | `heapq.nsmallest(k, data)` for small k; `min()` / `max()` for one item; `sorted()` when k approaches n | large data | The `heapq` docs give the same guidance ✅[^heapq]; 13.4–13.7 times slower to sort for k = 10 of 100,000, 13.6–14.4 for k = 1 ✅[^lab]; x86-64: 9.38–9.49 and 9.60–10.22 ✅[^quiet-x86]; Windows x64: 8.49–8.64 and 15.33–15.51 ✅[^quiet-win] |
| `PY-P11` | `sorted(rows, key=cmp_to_key(cmp))` or `key=lambda r: r[1]` for a field | `key=operator.itemgetter(1)` (or `attrgetter`) | large data | A key function runs once per element ✅[^sorting]; `cmp_to_key` took 8.08–8.38 times as long, a lambda key 1.16–1.18 ✅[^lab]; x86-64: 11.45–11.62 and 1.20–1.25 ✅[^quiet-x86]; Windows x64: 12.07–13.23 and 1.26–1.30 ✅[^quiet-win] |
| `PY-P12` | A pure function recomputed with the same arguments (recursion, parsing, lookups) | `@functools.cache` or `@lru_cache(maxsize=N)` | hot path | Plain recursion for `fib(24)` took 1,158–1,179 times as long as the cached version, even with the cache cleared before each run ✅[^lab]; x86-64: 922–969 times ✅[^quiet-x86]; Windows x64: 924–954 times ✅[^quiet-win]; memory caveats in `python/best-practices/memory.md` |
| `PY-P13` | `re.match(pattern_text, s)` for every line in a large loop | `pattern = re.compile(...)` once, then `pattern.match(s)` | hot path | Module-level functions look patterns up in a cache ✅[^re]; still 2.05–2.13 times slower than a compiled pattern over 10,080 lines ✅[^lab]; x86-64: 1.94–1.99 ✅[^quiet-x86]; Windows x64: 1.84–1.86 ✅[^quiet-win] |
| `PY-P14` | `sum(list_of_lists, [])` to flatten | `list(itertools.chain.from_iterable(lists))` or a nested comprehension | large data | `sum()`'s docs point to `itertools.chain()` ✅[^functions]; 9.1–10.2 times slower at 100 lists, 95–100 times at 1,000: quadratic ✅[^lab]; x86-64: 6.62–6.88 and 61.18–64.46 ✅[^quiet-x86]; Windows x64: 6.54–6.76 and 68.23–74.05 ✅[^quiet-win] |
| `PY-P15` | A rewrite between f-strings, `str.format`, `%` and `+` "for speed" | Choose for readability: f-strings; `str.format` only for templates kept apart from the code | no gain | `str.format` took 1.49–1.53 times as long, `%` 1.07–1.09, `+` 1.08–1.12; tens of nanoseconds per call ✅[^lab]; x86-64: 1.46–1.52, 1.05–1.07 and 1.02–1.06 ✅[^quiet-x86]; Windows x64: 1.93, 1.06 and 1.10–1.12 ✅[^quiet-win] |
| `PY-P16` | A tiny helper called per element of a large loop; `''.join(x for x in …)` | Inline the expression or use a comprehension in the loop a profile flagged; pass `join` a list comprehension | hot path | The helper took 1.66–1.70 times as long; `join(generator)` 1.23–1.26 times as long as `join([...])` ✅[^lab]; x86-64: 1.50–1.63 and 1.25–1.27 ✅[^quiet-x86]; Windows x64: 1.60–1.67 and 1.19–1.23 ✅[^quiet-win] |
| `PY-P17` | Moving single-threaded code to the free-threaded build "to make it faster" | Choose the free-threaded build for parallel threads, not for single-threaded speed; measure your own workload | free-threaded | Over 64 single-threaded variants it took a median 1.15 times the default build's time, from 0.48 to 2.06 ✅[^lab]; x86-64: median 1.12, from 0.78 to 3.04 ✅[^quiet-x86]; Windows x64: median 1.13, from 0.34 to 2.76 ✅[^quiet-win] |

## Lookup notes
### `PY-P1` Measure first, then compare
**Prefer:** `python3.15 -m profiling.sampling run app.py` (or `-m profiling.tracing`) to find where the time goes, then `python3.15 -m timeit` or `timeit.repeat` for the two candidate forms, in one process, interleaved
**Avoid:** comparing two forms with a profiler; trusting one run; trusting the mean of repeats
**Why:** the 3.15 `profiling` package offers a sampling profiler with very low overhead and a tracing profiler with exact call counts, and states that profilers are not for benchmarking ✅[^profiling]; `timeit` explains that the lowest repeat is the meaningful number, higher ones coming from other processes ✅[^timeit]. Tool options: `python/tooling/testing-debugging-and-profiling.md`.

### `PY-P2` Sets for repeated membership tests
**Prefer:** `allowed = frozenset(config["roles"])` once, then `if role in allowed:`
**Avoid:** `if role in config["roles"]:` per request when the list is long
**Why:** a list is searched from the start; a set hashes the value ✅[^time-complexity]. The gap grows with the size: 3.10–3.17 times at 10 items, 17,951–19,051 times at 100,000 ✅[^lab].
**Exceptions:** a one-off lookup does not pay for building the set; tiny constant tuples are fine (`x in ('a', 'b')`).

### `PY-P3` `deque` for queues
**Prefer:** `jobs = deque()` · `jobs.append(j)` · `jobs.popleft()`
**Avoid:** `jobs.pop(0)` on a list that grows past a few hundred items
**Why:** removing the first list item moves every other item ✅[^collections]; draining 100,000 items took 277–289 times as long ✅[^lab]. On the free-threaded build the ratio was 204–220.

### `PY-P4` Build strings with `join`
**Prefer:** `parts.append(f"{i:09d};")` in the loop, `"".join(parts)` after it
**Avoid:** `s += piece` over thousands of pieces
**Why:** CPython can extend a string in place when nothing else refers to it, so `+=` stayed linear in the lab (8.2–8.6 times slower than `join` at both 1,000 and 10,000 pieces, not worse); one extra reference to the string, such as `keep = s`, makes every step copy the whole string, and 10,000 pieces took 641–863 times as long as `join` ✅[^lab]. Natively on Windows the default build's `+=` stayed linear but took 23.57–24.46 times as long as `join` at both sizes, against 8.43–8.92 on the free-threaded build there ✅[^quiet-win]: the shortcut is worth less on some platforms. The CPython source points to the allocator: each in-place `+=` reallocates the string to its exact new size; on the default build a string above 512 bytes is left to the C library's `realloc`, while the free-threaded build's mimalloc keeps the block whenever the new size still fits ✅[^obmalloc]. That fits the Windows gap, but no run has isolated it yet (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.14). PEP 8 says not to rely on the in-place shortcut, which other Python implementations lack ✅[^pep8].

### `PY-P5` Comprehensions over loops and `map(lambda)`
**Prefer:** `[x * 2 for x in data]` · `list(map(str, data))`
**Avoid:** `out = []` / `for x in data: out.append(x * 2)` in a hot path; `list(map(lambda x: x * 2, data))`
**Why:** since 3.12 comprehensions run inline instead of in a hidden function ✅[^pep709]; the loop took 1.17–1.22 times as long and `map` with a lambda 2.06–2.21 times, because the lambda is a Python call per item ✅[^lab]. `map` with a built-in such as `str` was as fast or faster: the comprehension `[str(x) for x in data]` took 0.99–1.19 times as long ✅[^lab].

### `PY-P6` Built-ins: faster for sums and strings, clearer for the rest
**Prefer:** `total = sum(values)` · `text.count("\n")` · `largest = max(values)` and `any(v < 0 for v in values)` where clarity counts
**Avoid:** `total = 0` / `for v in values: total += v`; a character-by-character loop over a string; rewriting a loop as `any(...)` in a hot path to make it faster
**Why:** `sum()` and the `str` methods run their whole loop in C: `sum()` was 5.94–6.25 times faster than a `for` loop over 100,000 integers, and `text.count("\n")` 40.15–41.24 times faster than counting characters in a loop, on the default build (5.22–5.24 and 41.21–41.37 on the free-threaded build) ✅[^lab]. `max()`, `min()`, `any()` and `all()` are compiled too, but were not faster on the default build: on the default build a plain loop took 0.83–0.84 of the time of `max()` and `min()` over a list of integers (1.03–1.17 on the free-threaded build), and on both builds an explicit loop with an early `return` took 0.46–0.53 of the time of `any()` or `all()` over a generator expression ✅[^lab]. On an x86-64 laptop the default build gave the same picture (0.83–0.87 for the `max()` and `min()` loops, 0.53–0.57 for `any()` and `all()`), while on the free-threaded build the `max()` loop also beat `max()` (0.84–0.89), unlike on the M2 ✅[^quiet-x86]. Natively on Windows on the same laptop it went the other way: the loop took 1.72–1.79 times as long as `max()` and 1.69–1.73 times as long as `min()` on the default build (1.40–1.43 free-threaded), and `str.count` beat its loop only 15.22–15.58 times; the `any()` and `all()` loops still won (0.54–0.59) ✅[^quiet-win]. The source explains part of the `str.count` gap: its one-character count is written so that the compiler can vectorize it ✅[^fastsearch], and compiled on its own, GCC 14.2 vectorized that loop at `-O3` while MSVC 19.52 at `/O2` did not ✅[^lab-t159]; why `max()` and `min()` beat the loop on Windows is still open (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.14). So `max()` and `min()` are not reliably slower or faster than a loop; the clear form is the safe choice. Choose those four for clarity; in a loop a profile flags, measure. Since 3.12 `sum()` of floats is also more accurate (`python/best-practices/text-files-and-data-formats.md`).

### `PY-P7` Do not alias bound methods
**Prefer:** `out.append(x)`
**Avoid:** `append = out.append` before the loop
**Why:** the tip predates the specializing interpreter. In 3.15, after warm-up, `out.append(x)` runs as `CALL_LIST_APPEND`, an instruction for exactly this call, while the alias runs as `CALL_BUILTIN_O` ✅[^lab], also a specialization of `CALL`, but the less specific one for any built-in C function defined to take exactly one argument (`METH_O`) ✅[^bytecodes]. CPython used it for `abs(x)` too, `CALL_BUILTIN_FAST` for the two-argument `divmod(x, 3)`, and `CALL_BUILTIN_FAST_WITH_KEYWORDS` for `max(data)`, a one-argument call of a built-in that accepts more ✅[^rerun]. The alias was 1.16–1.20 times slower on the default build and 1.21–1.22 on the free-threaded build ✅[^lab], and 1.33–1.34 and 1.15–1.18 on an x86-64 laptop ✅[^quiet-x86], and 1.19–1.22 and 1.10–1.11 natively on Windows on that laptop ✅[^quiet-win]. Remove the alias when you touch such code.

### `PY-P8` Local names in hot loops only
**Prefer:** plain module constants; in a loop a profile flagged, `def f(data, scale=SCALE):` or `scale = SCALE` before the loop
**Avoid:** copying every global and built-in into locals by habit
**Why:** the local version took 0.92–0.95 of the time on the default build and 0.94–0.95 on the free-threaded build ✅[^lab]: a 5–8% gain that matters only in the hottest loops. On an x86-64 laptop the gain shrank to 1–2% on the default build (0.98–0.99) and showed no stable difference on the free-threaded build (0.96–1.02) ✅[^quiet-x86], while natively on Windows it was 6–7% again (0.93–0.94; 0.94–0.98 free-threaded) ✅[^quiet-win], so measure on the machine that runs the code before keeping such a rewrite.

### `PY-P9` Choose by miss rate
**Prefer:** `try: v = d[k]` / `except KeyError:` when nearly every key exists; `v = d.get(k)` when misses are common
**Avoid:** `if k in d: v = d[k]` (two lookups); `try`/`except` in a loop where a third of the keys are missing
**Why:** since 3.11 a `try` costs nothing until it raises ✅[^whatsnew311], but raising and catching does. Against `dict.get`, `try` was faster at 0% and 1% misses (0.77–0.85), slower at 10% (1.14–1.15), and 2.36–2.41 times slower at 50% ✅[^lab]. Readability usually decides first (`python/best-practices/idioms-and-style.md`); this row decides only in a hot loop.

### `PY-P10` `heapq` and `min` for top-k
**Prefer:** `heapq.nsmallest(10, prices)` · `min(prices)` · `heapq.nlargest(5, rows, key=itemgetter(2))`
**Avoid:** `sorted(prices)[:10]` on a large list
**Why:** the `heapq` documentation recommends `nsmallest` for small k, `min()` for k = 1, and `sorted()` when k is large ✅[^heapq]; sorting 100,000 floats to take 10 was 13.4–13.7 times slower ✅[^lab].

### `PY-P11` Key functions, not comparisons
**Prefer:** `sorted(rows, key=itemgetter(1))`
**Avoid:** `sorted(rows, key=cmp_to_key(compare))` for a field order; a lambda key in a large, frequent sort
**Why:** a key function is called once per element ✅[^sorting], a comparison many times per element: `cmp_to_key` took 8.08–8.38 times as long, a lambda key 1.16–1.18 times ✅[^lab].

### `PY-P12` Cache pure, repeated work
**Prefer:** `@functools.cache` on a pure function with hashable arguments; `@lru_cache(maxsize=1024)` when the set of arguments is unbounded
**Avoid:** caching functions with side effects or unhashable arguments; `lru_cache` on instance methods (memory leak, `python/best-practices/memory.md`)
**Why:** recursion with overlapping subproblems becomes linear: `fib(24)` took 1,158–1,179 times as long without the cache ✅[^lab]. How the caches behave, including under threads: `python/iteration-and-functional/decorators-and-functools.md`.

### `PY-P13` Compile patterns used in loops
**Prefer:** `DATE = re.compile(r"(\d{4})-(\d{2})-(\d{2})")` at module level, `DATE.match(line)` in the loop
**Avoid:** `re.match(r"…", line)` per line of a large file
**Why:** the module-level functions do cache compiled patterns, so compiling is not about correctness ✅[^re]; but each call still looks the pattern up, which made it 2.05–2.13 times slower over 10,080 lines ✅[^lab]. Outside loops, either form is fine.

### `PY-P14` Flatten in linear time
**Prefer:** `list(itertools.chain.from_iterable(lists))` · `[x for sub in lists for x in sub]`
**Avoid:** `sum(lists, [])`
**Why:** `sum()` builds a new list for every addition, so the work grows with the square of the input: 9.1–10.2 times slower at 100 lists of 10, 95–100 times at 1,000 ✅[^lab]. `sum()`'s own documentation points to `itertools.chain()` for concatenating iterables ✅[^functions].

### `PY-P15` String formatting is not a speed choice
**Prefer:** f-strings for readability
**Avoid:** rewriting between f-strings, `%` and `str.format` to save time
**Why:** the whole spread was tens of nanoseconds per call: `%` took 1.07–1.09 times as long as an f-string, `+` with `str()` 1.08–1.12, `str.format` 1.49–1.53 ✅[^lab]. Logging calls are the exception: there the formatting can be skipped entirely (`python/best-practices/testing-logging-and-debugging.md`).

### `PY-P16` Small overheads in hot loops
**Prefer:** `[x * x for x in data]` in a loop a profile flagged; `",".join([w.upper() for w in words])`
**Avoid:** a one-line helper called per element there; `",".join(w.upper() for w in words)`
**Why:** each Python-level call costs: the helper version took 1.66–1.70 times as long (1.54–1.62 free-threaded) ✅[^lab]. `join` needs the whole sequence before it can size the result, so a generator only adds work: 1.23–1.26 times as long ✅[^lab].
**Exceptions:** outside hot paths, keep the helper: a named function is clearer and testable.

### `PY-P17` The free-threaded build is for parallelism
**Prefer:** the free-threaded build when threads must run Python code in parallel, measured on your workload
**Avoid:** switching builds to speed up single-threaded code
**Why:** across the 64 single-threaded variants the free-threaded build took a median 1.15 times the default build's time, ranging from 0.48 (the quadratic string case ran faster) to 2.06 (`chain.from_iterable` over 1,000 lists) ✅[^lab]. On an x86-64 laptop the median was 1.12, from 0.78 (`s += p` over 10,000 parts) to 3.04 (again `chain.from_iterable` over 1,000 lists) ✅[^quiet-x86]. Natively on Windows the median was 1.13, from 0.34 (`s += p` with a second reference, 1,000 parts) to 2.76 (`chain.from_iterable` over 1,000 lists) ✅[^quiet-win]. Its parallel speed-ups and the thread-safety rules: `python/concurrency/threads-processes-and-the-gil.md` and `python/best-practices/concurrency-and-synchronization.md`.

## Takeaways
- Profile first; compare candidate forms with `timeit`, interleaved, and trust ratios over absolute times. [rule-candidate]
- Use a `set` or `dict` for repeated membership tests and a `deque` for queues. [rule-candidate]
- Build strings with `''.join()` and flatten with `itertools.chain.from_iterable()`; never `sum(lists, [])`. [rule-candidate]
- Remove `append = out.append`-style aliases: on 3.15 they are slower.
- Pick `try`/`except` or `dict.get` by miss rate in hot loops only.
- Do not move code to the free-threaded build for single-threaded speed.

## Verification status
- Verified: 113 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2, `python3.15 -I` and `python3.15t -I`, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), 2026-12-01; `bench_perf.py` run 3 times per build (1-minute load average 3.10–4.46), `bench_builtins.py` run 3 times per build (3.30–3.63), `summarize_perf.py`, `probe_specialize.py` and `probe_builtins.py`, with all scripts and outputs in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.6. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Quiet pass on x86-64: CPython 3.15.2, the default build (`python3 -I`) in the `python:3.15.2-slim` linux/amd64 image and the free-threaded build (`python3.15t -I`) in `pylab-ft:3.15.2`, on Windows 11 x64 (Intel Core i7-10750H, Docker Desktop, WSL 2 virtual machine), 2026-12-02, with nothing else running; one container per run, `--network none`, `--cpuset-cpus=0-7`; `bench_perf.py` and `bench_builtins.py` 3 times per build, summarized by `summarize_perf.py`; 1-minute load average 0.05 to 0.87 and Windows CPU use 4.9% to 19.4% around the runs; outputs and load logs in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.6, method in §2.2. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes `PY-P6` to `PY-P8`, `PY-P17`. [^quiet-x86]
- Native quiet pass on Windows: CPython 3.15.2, the python.org default build (`python -I`, `python` NuGet package) and free-threaded build (`python3.15t.exe -I`, `python-freethreaded` NuGet package), Windows 11 Pro 10.0.26300 x64 on the same laptop (Intel Core i7-10750H), 2026-12-03, 00:35–00:46 local time, with nothing else running; each run its own process with CPU affinity on 8 logical CPUs and started only when the Windows CPU use (2 s average) was below 15%; `bench_perf.py` and `bench_builtins.py` 3 times per build, summarized by `summarize_perf.py`; outputs, runner and method in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2 and §4.6. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes `PY-P4`, `PY-P6` to `PY-P8`, `PY-P17`. [^quiet-win]
- Source and build follow-up: 2026-12-03, no timing; the two `str.count` loops of `Objects/stringlib/fastsearch.h` copied verbatim into one file and compiled with MSVC 19.52.37029 for x64 (`cl /O2 /Qvec-report:2`: "loop not vectorized due to reason '1100'") and with GCC 14.2.0 in the `python:3.15.2-slim` image (`gcc -O3 -fopt-info-vec-optimized`: "loop vectorized using 16 byte vectors"); commands and outputs in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.14. Rank 1 (primary measurement). Backs: Lookup notes `PY-P6`. [^lab-t159]
- Re-run: `python:3.15.2-slim` (CPython 3.15.2), `--network none`, 2026-12-02: `dis._specializations["CALL"]` listed 20 specialized forms, among them `CALL_LIST_APPEND`, `CALL_BUILTIN_O`, `CALL_BUILTIN_FAST` and `CALL_NON_PY_GENERAL`; after 50 warm-up calls, `dis.dis(fn, adaptive=True)` showed `CALL_LIST_APPEND` for `out.append(x)`, `CALL_BUILTIN_O` for an alias `append(x)` and for `abs(x)`, and `CALL_BUILTIN_FAST` for `divmod(x, 3)`; in a second run after 60 warm-up calls, `max(data)` ran as `CALL_BUILTIN_FAST_WITH_KEYWORDS` and `len(data)` as `CALL_LEN`. Rank 1 (primary measurement). Backs: Catalog `PY-P7`; Lookup notes `PY-P7`. [^rerun]
- [Python/bytecodes.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/bytecodes.c) — CPython source, 2026. Rank 1. Backs: Lookup notes `PY-P7` (`CALL_BUILTIN_O`, commented "Builtin METH_O functions", runs only when the callable's flags are `METH_O` and there is exactly one argument). [^bytecodes]
- [CPython source: Objects/obmalloc.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/obmalloc.c) — CPython core developers, 2026. Rank 1. Backs: Lookup notes `PY-P4` (`pymalloc_alloc` declines requests above `SMALL_REQUEST_THRESHOLD`, 512 bytes, which then go to `PyMem_RawMalloc`, and `pymalloc_realloc` leaves blocks it does not manage to `PyMem_RawRealloc`, whose default calls `realloc`; the free-threaded `_PyObject_MiRealloc` returns the same block when the new size fits and is at least half the usable size; read on 2026-12-03 in the 3.15.2 source tarball). [^obmalloc]
- [CPython source: Objects/stringlib/fastsearch.h at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Objects/stringlib/fastsearch.h) — CPython core developers, 2026. Rank 1. Backs: Lookup notes `PY-P6` (`count_char_no_maxcount`: "As a result, the compiler is able to vectorize the loop."; read on 2026-12-03 in the 3.15.2 source tarball). [^fastsearch]
- [profiling — Python profilers](https://docs.python.org/3/library/profiling.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P1`. [^profiling]
- [timeit — Measure execution time of small code snippets](https://docs.python.org/3/library/timeit.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P1`. [^timeit]
- [Time complexity of operations on built-in types](https://docs.python.org/3/library/time-complexity.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P2`. [^time-complexity]
- [collections — Container datatypes](https://docs.python.org/3/library/collections.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P3` (`deque`). [^collections]
- [PEP 8 – Style Guide for Python Code](https://peps.python.org/pep-0008/) — Guido van Rossum, Barry Warsaw, Alyssa Coghlan, 2001. Rank 1. Backs: Catalog `PY-P4`. [^pep8]
- [PEP 709 – Inlined comprehensions](https://peps.python.org/pep-0709/) — Carl Meyer, 2023. Rank 1. Backs: Catalog `PY-P5`. [^pep709]
- [What’s New In Python 3.11](https://docs.python.org/3/whatsnew/3.11.html) — Python Software Foundation, 2022. Rank 1. Backs: Catalog `PY-P9` (zero-cost exceptions). [^whatsnew311]
- [heapq — Heap queue algorithm](https://docs.python.org/3/library/heapq.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P10`. [^heapq]
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P11`. [^sorting]
- [re — Regular expression operations](https://docs.python.org/3/library/re.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P13` (pattern cache). [^re]
- [Built-in functions](https://docs.python.org/3/library/functions.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-P14` (`sum`). [^functions]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the suite, its six outputs and the specialization check (§4.6).
- `python/best-practices/memory.md` — the memory side of the same choices.
- `python/runtime/bytecode-and-the-interpreter.md` — the specializing interpreter behind `PY-P7`.
- `performance/code-review/problem-classes.md` — the language-neutral problem classes these practices instantiate.

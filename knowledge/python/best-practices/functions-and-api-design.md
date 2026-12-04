---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), lab of 2026-12-01 on macOS 26.1 arm64", "CPython 3.15.2 python.org default build, Windows 11 x64 native (Smart App Control off), two runs of 2026-12-02 that printed the macOS lines", "Python 3.15 documentation, PEP 3102, PEP 570, PEP 565 and PEP 702 as served on 2026-12-01"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, functions, api-design, keyword-only, positional-only, defaults, sentinel, closures, decorators, functools, deprecation, pickle]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: functions and API design

## Summary
**TL;DR:** Eleven practices for function signatures and the contract a function offers its callers: make options keyword-only and meaningless names positional-only, use `None` or a private sentinel for defaults that must not be shared, raise on failure instead of returning a code, leave the caller's arguments unchanged, return a generator only for one-pass data, bind loop values into closures, keep decorated functions' metadata, and deprecate with a warning that points at the caller. The costliest mistakes in the lab were silent: one default list collected the items of three separate calls, and `str.find` returned −1, which a slice then used as "the last character" ✅[^lab].
**Use this when:** you design or review a function's parameters, defaults, return values or decorators, or retire part of an application programming interface (API).
**Not this doc:** how parameters, scopes and closures work → `python/fundamentals/functions-scopes-and-closures.md`; decorators and `functools` in depth → `python/iteration-and-functional/decorators-and-functools.md`; annotating signatures → `python/best-practices/type-hints.md`; exception classes and messages → `python/best-practices/errors-and-exceptions.md`; classes → `python/best-practices/classes-and-data-modeling.md`.

## Scope
Practices `PY-F1` to `PY-F11`, run in CPython 3.15.2 on 2026-12-01; the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.2 ✅[^lab]. On 2026-12-02 the script also ran natively on Windows 11 x64 with the python.org build, twice, and printed the macOS lines apart from the version line, file paths and object addresses; its `PicklingError` line is cut at a fixed length, so the longer Windows address pushed the final `>` off that line (deep dive §4.12) ✅[^lab-win-native]. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Keyword-only parameter | A parameter after `*` that callers must pass by name, `f(x, timeout=5)` | A form field that must be labelled, not just filled in by position |
| Positional-only parameter | A parameter before `/` that callers must pass by position, so its name is free to change | A numbered seat: you sit in seat 3, whatever the seat is called |
| Sentinel | A unique private object used as a default to mean "nothing was passed" | A "no entry" token that nobody else can hand you by accident |
| Late binding | A closure reads the variable when it runs, not when it was created | A note saying "see the board", which shows whatever is on the board when you look |
| Deprecation warning | A warning that a feature will be removed, raised when it is used | A "this exit closes next month" sign |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-F1` | `connect(host, 10, False)` with positional flags and options | Put options after `*` so callers must name them: `def connect(host, *, timeout=10.0, verify=True)` | always | The tutorial advises keyword-only parameters when names carry meaning ✅[^tut-controlflow]; `connect("db", 2.5, False)` raised `TypeError` ✅[^lab] |
| `PY-F2` | A library function whose parameter names have no meaning (`value`, `obj`) | Put them before `/` so they can be renamed later and do not clash with `**kwargs` | library code | Once callers pass a parameter by keyword, it cannot be renamed without breaking them ✅[^pep570]; `scale(value=3)` raised `TypeError`, and `render("…", template="report")` worked ✅[^lab] |
| `PY-F3` | `def add(item, bucket=[])`; `None` passed on purpose cannot be told from "not passed" | Default to `None`, or to a private `_MISSING = object()` when `None` is a valid value | always | Defaults are evaluated once ✅[^tut-controlflow]; three calls shared one list, and the sentinel told the two cases apart ✅[^lab] |
| `PY-F4` | Returning `-1`, `None` or `False` to signal failure; some paths returning a value and others falling off the end | Raise an exception for failure; return one type; make every `return` explicit when any returns a value | always | The rule on return statements in PEP 8 (Python Enhancement Proposal 8, the style guide) ✅[^pep8]; `str.find` returns −1 when not found ✅[^stdtypes], and `s[s.find("#"):]` silently returned `'v'` ✅[^lab] |
| `PY-F5` | A function that sorts, extends or pops its list argument as a side effect | Work on a copy or return a new value (`sorted(xs)`), unless changing the argument is the documented purpose | always | `list.sort()` sorts in place and returns `None` ✅[^sorting]; `top2_inplace(mine)` reordered the caller's list ✅[^lab] |
| `PY-F6` | Returning a generator that callers iterate twice or call `len()` on | Return a list (or another collection) for small results used more than once; a generator for large or streaming results, documented as one-pass | large data | An exhausted iterator looks like an empty container ✅[^glossary]; the same generator summed to 12, then to 0 ✅[^lab] |
| `PY-F7` | `[lambda: i for i in range(3)]`; callbacks created in a loop | Bind the value: `lambda i=i: i`, or `functools.partial(f, i)` | always | The FAQ explains why such lambdas all return the last value ✅[^faq-programming]; `[2, 2, 2]` became `[0, 1, 2]` ✅[^lab] |
| `PY-F8` | A lambda passed to a process pool or stored in a pickled object | Pass a module-level function or a `functools.partial` of one | always | Lambdas cannot be pickled because they all share the name `<lambda>` ✅[^pickle]; `pickle.dumps(lambda x: x * 2)` raised `PicklingError`, `partial(pow, exp=2)` pickled in 78 bytes ✅[^lab] |
| `PY-F9` | A decorator whose wrapper hides the wrapped function's name, docstring and signature | Decorate the wrapper with `@functools.wraps(fn)` | always | `wraps` copies the metadata and sets `__wrapped__` ✅[^functools], which `inspect.signature` follows by default ✅[^inspect]; without it the signature became `(*args, **kwargs)` ✅[^lab] |
| `PY-F10` | Removing or renaming a public function without notice | Mark it with `@warnings.deprecated(...)` (3.13) or `warnings.warn(..., DeprecationWarning, stacklevel=2)`, and keep it working for the deprecation period your project's compatibility policy promises | library code | `deprecated` is new in 3.13 ✅[^warnings]; CPython's own policy waits until the warning has appeared in at least two minor versions ✅[^pep387]; `DeprecationWarning` is hidden unless triggered by code in `__main__` ✅[^pep565]; the lab's warnings showed for calls from `__main__` and stayed silent for calls from another module ✅[^lab] |
| `PY-F11` | `if isinstance(x, int): … elif isinstance(x, list): …` spread across a codebase | `functools.singledispatch`, with one `register` per type | always | Dispatch happens on the type of the first argument ✅[^functools]; a `float` subclass registered later was dispatched to its own implementation ✅[^lab] |

## Lookup notes
### `PY-F1` Make options keyword-only
**Prefer:** `def connect(host, *, timeout=10.0, verify=True)` — called as `connect("db", timeout=2.5)`
**Avoid:** `def connect(host, timeout=10.0, verify=True)` — called as `connect("db", 2.5, False)`
**Why:** a bare `True` or `2.5` at a call site tells the reader nothing, and adding a parameter in the middle later shifts every positional call. The tutorial recommends keyword-only parameters when names have meaning and make the definition clearer ✅[^tut-controlflow]; PEP 3102 introduced them for options that follow a variable number of positional arguments ✅[^pep3102].

### `PY-F2` Make meaningless names positional-only in libraries
**Prefer:** `def scale(value, /, factor=2)` · `def render(template, /, **fields)`
**Avoid:** exposing names such as `value` or `obj` that callers then start passing by keyword
**Why:** the tutorial recommends positional-only parameters when the names have no real meaning or the function also takes arbitrary keywords ✅[^tut-controlflow]. With `template` positional-only, `render("{template} by {name}", template="report", name="ana")` puts `template=` into `**fields` without a clash ✅[^lab].
**Exceptions:** application code that nobody else imports gains little; keep it simple.

### `PY-F3` `None` or a sentinel for defaults
**Prefer:** `def add(item, bucket=None): bucket = [] if bucket is None else bucket` · `_MISSING = object()` with `if default is _MISSING:`
**Avoid:** `def add(item, bucket=[])` · `def get(key, default=None)` when callers may legitimately pass `None`
**Why:** a default is evaluated once, when `def` runs, so a mutable default is shared by every call ✅[^tut-controlflow] ✅[^faq-programming]. The lab's three calls returned the same list `[1, 2, 3]` three times ✅[^lab]. Mechanism: `python/fundamentals/functions-scopes-and-closures.md`.

### `PY-F4` Raise on failure; return one type
**Prefer:** `index = text.index("#")` inside `try`/`except ValueError`, or a function that raises `NotFoundError`
**Avoid:** `pos = text.find("#")` followed by `text[pos:]`; `return None` on some paths and a value on others
**Why:** an error code is a valid value of the return type, so it flows on: `-1` as a slice start means "the last character" ✅[^lab]. PEP 8 asks that either every `return` returns an expression or none does ✅[^pep8]. Exception design: `python/best-practices/errors-and-exceptions.md`.
**Exceptions:** lookups that are expected to miss often may return a default the caller chooses (`dict.get(key, default)`).

### `PY-F5` Leave the caller's arguments alone
**Prefer:** `def top2(scores): return sorted(scores, reverse=True)[:2]`
**Avoid:** `def top2(scores): scores.sort(reverse=True); return scores[:2]`
**Why:** a name is a reference to the caller's object, so changing the object changes it for the caller ✅[^lab] (`python/fundamentals/objects-names-and-types.md`). `list.sort()` changes the list in place and returns `None` to remind users that it works by side effect ✅[^stdtypes] ✅[^sorting].

### `PY-F6` One-pass results and reusable results
**Prefer:** `def read_events(path): yield from …` for a large log, documented as one-pass · `def active_users(): return [u for u in users if u.active]` for a small result used twice
**Avoid:** returning a generator to callers who write `if not result:` or iterate twice
**Why:** an iterator is used up by one pass and then looks empty, without any error ✅[^glossary]: the lab's generator summed to 12 and then to 0 ✅[^lab]. Memory savings of streaming: `python/best-practices/memory.md`.

### `PY-F7` Bind loop values into closures
**Prefer:** `handlers = [lambda i=i: i for i in range(3)]` · `functools.partial(send, channel)`
**Avoid:** `handlers = [lambda: i for i in range(3)]`
**Why:** a closure looks the variable up when it runs, so every lambda sees the loop's final value; the FAQ gives the same default-argument fix ✅[^faq-programming]. The lab printed `[2, 2, 2]`, then `[0, 1, 2]` ✅[^lab].

### `PY-F8` Picklable callables
**Prefer:** `pool.map(functools.partial(resize, width=640), files)` with `resize` defined at module level
**Avoid:** `pool.map(lambda f: resize(f, width=640), files)`
**Why:** pickle stores a function by its importable name, and every lambda is called `<lambda>` ✅[^pickle]. Process pools pickle what they send (`python/concurrency/threads-processes-and-the-gil.md`).

### `PY-F9` Keep decorated functions recognizable
**Prefer:** `@functools.wraps(fn)` on the inner `wrapper`
**Avoid:** a bare `def wrapper(*args, **kwargs)`
**Why:** without `wraps`, the decorated function reports the name `wrapper`, the signature `(*args, **kwargs)` and no docstring ✅[^lab]; `wraps` copies the metadata and records the original in `__wrapped__` ✅[^functools], which `inspect.signature` follows ✅[^inspect]. Mechanics: `python/iteration-and-functional/decorators-and-functools.md`.

### `PY-F10` Deprecate before removing
**Prefer:** `@warnings.deprecated("use total() instead")` on 3.13 and later; `warnings.warn("old() is deprecated", DeprecationWarning, stacklevel=2)` on older versions
**Avoid:** deleting the function without a deprecation period; `stacklevel=1`, which blames the library's own line
**Why:** the decorator (3.13, PEP 702) warns at run time, tells type checkers, and stores the message in `__deprecated__` ✅[^warnings] ✅[^pep702]. Default filters show `DeprecationWarning` only when the code that triggered it is in `__main__` ✅[^pep565]: in the lab, calls from the script showed both warnings, and the same calls from an imported module showed none ✅[^lab]. So users see the warning only when `stacklevel` points at their code, and their test suites should run with warnings enabled (`python/best-practices/testing-logging-and-debugging.md`). How long to keep the old name is a project policy, not a language rule: CPython's backwards-compatibility policy, PEP 387, waits for the warning to appear in at least two minor versions (a warning added in 3.10 allows removal in 3.12 at the earliest) and prefers five years ✅[^pep387].

### `PY-F11` Dispatch on type with `singledispatch`
**Prefer:**
```python
@functools.singledispatch
def describe(x): ...
@describe.register
def _(x: int): ...
```
**Avoid:** one function with a growing `isinstance` chain that every new type must edit
**Why:** dispatch happens on the type of the first argument ✅[^functools], and new types register from anywhere without editing the original function: the lab's `Celsius` subclass of `float` got its own implementation ✅[^lab].
**Exceptions:** two or three fixed cases are clearer as an `if`/`match`.

## Takeaways
- Options after `*`; meaningless library parameter names before `/`. [rule-candidate]
- Never use a mutable default for state that must not be shared between calls; default to `None` or a private sentinel. [rule-candidate]
- Raise exceptions for failures instead of returning sentinel codes such as −1 or `None`.
- Do not change arguments in place unless the function exists to do that.
- Use `functools.wraps` in every decorator meant to keep the wrapped function's name, docstring and signature. [rule-candidate]
- Deprecate with `warnings.deprecated` (3.13+) or `DeprecationWarning` and `stacklevel=2` before removing anything public.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`), macOS 26.1 arm64 (Apple M2), 2026-12-01; script `probe_functions.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.2. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Native Windows lab: CPython 3.15.2 python.org default build (`python` NuGet package, `python -I`), Windows 11 Pro 10.0.26300 x64 native (Intel Core i7-10750H, Smart App Control off), 2026-12-02, two runs of `probe_functions.py`, each output compared line by line with the macOS output (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.2 and §4.12). Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Scope. [^lab-win-native]
- [4. More Control Flow Tools](https://docs.python.org/3/tutorial/controlflow.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F1`, `PY-F3`; Lookup notes `PY-F1`–`PY-F3` (special parameters, defaults evaluated once). [^tut-controlflow]
- [PEP 3102 – Keyword-Only Arguments](https://peps.python.org/pep-3102/) — Talin, 2006. Rank 1. Backs: Lookup notes `PY-F1`. [^pep3102]
- [PEP 570 – Python Positional-Only Parameters](https://peps.python.org/pep-0570/) — Larry Hastings, Pablo Galindo Salgado, Mario Corchero, Eric N. Vander Weele, 2018. Rank 1. Backs: Catalog `PY-F2`. [^pep570]
- [PEP 8 – Style Guide for Python Code](https://peps.python.org/pep-0008/) — Guido van Rossum, Barry Warsaw, Alyssa Coghlan, 2001. Rank 1. Backs: Catalog `PY-F4`. [^pep8]
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F4` (`str.find`); Lookup notes `PY-F5` (`list.sort` returns `None` to show it works by side effect). [^stdtypes]
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F5`. [^sorting]
- [Glossary](https://docs.python.org/3/glossary.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F6` (iterator). [^glossary]
- [Programming FAQ](https://docs.python.org/3/faq/programming.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F7`; Lookup notes `PY-F3`. [^faq-programming]
- [pickle — Python object serialization](https://docs.python.org/3/library/pickle.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F8`. [^pickle]
- [functools — Higher-order functions and operations on callable objects](https://docs.python.org/3/library/functools.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F9`, `PY-F11`. [^functools]
- [inspect — Inspect live objects](https://docs.python.org/3/library/inspect.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F9` (`follow_wrapped`). [^inspect]
- [warnings — Warning control](https://docs.python.org/3/library/warnings.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-F10` (`deprecated`). [^warnings]
- [PEP 702 – Marking deprecations using the type system](https://peps.python.org/pep-0702/) — Jelle Zijlstra, 2022. Rank 1. Backs: Lookup notes `PY-F10`. [^pep702]
- [PEP 565 – Show DeprecationWarning in __main__](https://peps.python.org/pep-0565/) — Alyssa Coghlan, 2017. Rank 1. Backs: Catalog `PY-F10`. [^pep565]
- [PEP 387 – Backwards Compatibility Policy](https://peps.python.org/pep-0387/) — Benjamin Peterson, 2009. Rank 1. Backs: Catalog `PY-F10`; Lookup notes `PY-F10` (deprecation period). [^pep387]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.2).
- `python/fundamentals/functions-scopes-and-closures.md` — parameter kinds, defaults and closures explained.
- `python/iteration-and-functional/decorators-and-functools.md` — decorators and `functools` in depth.
- `python/best-practices/type-hints.md` — annotating the signatures designed here.

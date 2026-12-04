---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), lab of 2026-12-01 on macOS 26.1 arm64", "CPython 3.15.2 in the python:3.15.2-slim container (linux arm64), re-run of 2026-12-02", "CPython 3.15.2 python.org default build, Windows 11 x64 native (Smart App Control off), two runs of 2026-12-02 that printed the macOS lines", "Both builds of CPython 3.15.2 on an x86-64 laptop, quiet passes of 2026-12-02 (Linux containers) and 2026-12-03 (Windows 11 native), for the PY-P16 join ratio", "PEP 8, PEP 257, PEP 572 and the Python 3.15 documentation as served on 2026-12-01"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, idioms, pythonic, pep-8, pep-257, naming, imports, docstrings, eafp, zip-strict, truthiness]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: idioms and style

## Summary
**TL;DR:** Nineteen practices for writing Python that reads as Python: iterate over items rather than indexes, unpack, let comprehensions build and loops act, test `None` by identity and emptiness by truthiness, ask forgiveness rather than permission, and follow the naming, layout and import rules of PEP 8 (Python Enhancement Proposal 8, the style guide) and the docstring form of PEP 257. Two checks show why the details matter: `zip()` silently drops the extra items of a longer list unless `strict=True` is passed, and `any()` over a generator stopped after 2 calls where the same test over a list made 1,000,002 ✅[^lab].
**Use this when:** you write or review everyday Python and want the idiomatic form, with the PEP 8 or documentation rule behind it and the case where it does not apply.
**Not this doc:** how the constructs work → `python/fundamentals/` and `python/data-structures/`; parameters, defaults and return values → `python/best-practices/functions-and-api-design.md`; exceptions → `python/best-practices/errors-and-exceptions.md`; speed of the alternatives → `python/best-practices/performance.md`; docstring formats beside other languages → `code-documentation/doc-comments.md`.

## Scope
Practices `PY-I1` to `PY-I19`: idioms (`PY-I1`–`PY-I13`) and style, naming and docstrings (`PY-I14`–`PY-I19`). The behaviour was run in CPython 3.15.2 on 2026-12-01; the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.1 ✅[^lab]. On 2026-12-02 the scripts of §4.1 and `probe_builtins.py` also ran natively on Windows 11 x64 with the python.org build, twice, and printed the macOS lines apart from the version line, file paths, object addresses and times (deep dive §4.12) ✅[^lab-win-native]. Style rules come from PEP 8 (Python Enhancement Proposal 8, the style guide for the standard library) and PEP 257 (docstring conventions). PEP 8 itself puts consistency within a project and within a module above consistency with the guide, so a project's own established style wins where the two differ ✅[^pep8].

**Applies** values (defined in the deep dive, §2.3): `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` (oldest Python the code must run on) · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Idiom | The form most Python programmers use and recognize for a common task | A fixed phrase such as "by the way": shorter and clearer than spelling it out |
| Truthiness | Whether a value counts as true in `if x:`; empty containers, `0`, `''` and `None` count as false | Asking "is the box empty?" instead of counting the items |
| EAFP / LBYL | Easier to ask for forgiveness than permission (try, then handle the error) / look before you leap (check first, then act) | Trying the door handle versus first checking whether the door is locked, while someone else may lock it in between |
| Wildcard import | `from module import *`, which binds every public name of the module | Emptying a whole toolbox onto your desk to get one screwdriver |
| Docstring | The string literal that opens a module, class or function and becomes its `__doc__` | The label printed on a product's box |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-I1` | `for i in range(len(xs)): x = xs[i]`; parallel lists walked by index | Iterate over the items; `enumerate(xs, start=1)` when the index is needed; `zip(a, b, strict=True)` when the lengths must match | always; `strict` min version 3.10 | `zip` dropped the third item silently; `strict=True` raised `ValueError` ✅[^lab]; `strict` added in 3.10 ✅[^functions] |
| `PY-I2` | `row[0]`, `row[1]`, `row[2]` on a fixed-shape record; a temporary variable to swap | Unpack: `name, age = row`, `first, *rest = items`, `a, b = b, a` | always | A wrong length raised `ValueError: too many values to unpack (expected 2, got 3)` instead of reading a wrong field ✅[^lab] |
| `PY-I3` | A comprehension used only for its side effects; a loop that only appends | Comprehensions build a value; a loop performs actions; pass a generator expression straight to `sum`, `any`, `all` or `max`, and a list comprehension to `''.join` | always | `[print(n) for n in range(3)]` built `[None, None, None]` as waste; `''.join(generator)` took 1.23–1.26 times as long as `''.join([...])` ✅[^lab] |
| `PY-I4` | `x == None`, `if len(items) == 0`, `if flag == True`, `if x:` where `0` or `''` is a valid value | `x is None`; `if not items:`; `if flag:`; `if x is not None:` when false-y values are valid | always | PEP 8 rules ✅[^pep8]; an object with a permissive `__eq__` equalled `None`, and `if not t` treated `0` as missing ✅[^lab] |
| `PY-I5` | `type(x) == str`; `name[:4] == 'tmp_'` | `isinstance(x, str)` (or a `collections.abc` class); `name.startswith('tmp_')`, with a tuple for several prefixes | always | PEP 8 rules ✅[^pep8]; `type(u) == str` was `False` for a `str` subclass, and a mistyped slice length failed a true prefix ✅[^lab] |
| `PY-I6` | `if k in d: d[k] += 1 else: d[k] = 1`; grouping with `if k not in d: d[k] = []` | `Counter`, `defaultdict(list)`, `d.get(k, default)`, `d.setdefault(k, [])`, `d1 \| d2` | always; `\|` min version 3.9 | `dict.get` returns the default instead of raising `KeyError` for a missing key; `\|` merges two dicts, right side winning, added in 3.9 ✅[^stdtypes]; `Counter` and `defaultdict` ✅[^collections] |
| `PY-I7` | `if os.path.exists(p): open(p)`; `if key in d: d[key]` in shared code | Try the action and handle its exception (EAFP); check first (LBYL) only when failure is common or the check is the point | always | The glossary names EAFP the common style and warns that LBYL can race ✅[^glossary]; the file vanished between the check and `open()` ✅[^lab] |
| `PY-I8` | `"bad port " + str(port)`; `print("total", total)` while debugging | f-strings; `{value!r}` in error messages; `{expr=}` for debugging output | always; `=` min version 3.8 | `f"{port!r}"` printed `'80'`, showing the string's quotes; `f"{total=}"` printed `total=17` ✅[^lab]; `=` added in 3.8 ✅[^whatsnew38] |
| `PY-I9` | A `cmp` function; sorting by several fields with a hand-written comparison | `key=` with `operator.itemgetter` / `attrgetter` or a tuple key; for mixed directions, sort twice, relying on stability | always | Python's sort is stable ✅[^sorting]; `itemgetter(2, 0)` sorted by age, then name ✅[^lab] |
| `PY-I10` | `any([test(x) for x in xs])`, `all([...])` | Pass a generator expression: `any(test(x) for x in xs)` | large data | `any()` returns at the first true element ✅[^functions]; 2 calls against 1,000,002 ✅[^lab] |
| `PY-I11` | Index arithmetic for neighbours or chunks: `xs[i], xs[i + 1]`, `xs[i:i + n]` | `itertools.pairwise(xs)`, `itertools.batched(xs, n, strict=...)`, `reversed(xs)` | min version 3.10 (`pairwise`), 3.12 (`batched`), 3.13 (`strict`) | Versions per the docs ✅[^itertools]; `batched(..., strict=True)` raised `ValueError: batched(): incomplete batch` ✅[^lab] |
| `PY-I12` | The same call written twice to test and use its result; `:=` in a plain assignment | `:=` only where it removes a repeated computation (`while chunk := f.read(n):`) | min version 3.8 | PEP 572: prefer a statement whenever either form works ✅[^pep572]; the loop read chunks of 4, 4 and 2 ✅[^lab] |
| `PY-I13` | Variables named `list`, `dict`, `id`, `type`, `input`, `sum` | Pick another name (`items`, `user_id`) | always | After `list = [3, 1, 2]`, `list((1, 2))` raised `TypeError: 'list' object is not callable` ✅[^lab] |
| `PY-I14` | `CamelCase` functions, `lowercase` classes, `l` / `O` / `I` as names | PEP 8 names: `snake_case` functions and variables, `CapWords` classes, `UPPER_CASE` constants, short lowercase modules, `Error` suffix on exception classes, `trailing_` to avoid a keyword | always | Naming conventions ✅[^pep8] |
| `PY-I15` | Tabs mixed with spaces; 120-column lines; operators at line ends | 4 spaces; lines of at most 79 characters (72 for docstrings and comments; a team may agree on up to 99); break before binary operators; continue lines inside brackets | always | PEP 8 layout rules ✅[^pep8]; mixed indentation raised `TabError` ✅[^lab] |
| `PY-I16` | `from module import *`; several modules on one `import` line; imports in random order | One module per `import` line (`from module import a, b` is fine); standard library, third-party, then local groups, separated by a blank line; absolute imports, or explicit relative imports in complex packages; no wildcard imports, except to republish an internal interface as part of a public API | always | PEP 8 import rules ✅[^pep8]; `from os import *` replaced the built-in `open` with `os.open` ✅[^lab] |
| `PY-I17` | `area = lambda r: 3.14159 * r * r` | `def area(r): ...` | always | PEP 8 rule ✅[^pep8]; the lambda reports itself as `<lambda>` in tracebacks ✅[^lab] |
| `PY-I18` | No docstring, a docstring that repeats the signature, code that reads `__doc__` at run time; comments that restate the code | PEP 257 docstrings: triple double quotes, a one-line summary written as a command ("Return …") ending in a period, a blank line, then details; comments that say why, kept current | always | PEP 257 form ✅[^pep257]; PEP 8 on stale comments ✅[^pep8]; `-OO` sets `__doc__` to `None` ✅[^cmdline] ✅[^lab] |
| `PY-I19` | Helpers without a leading underscore in a library; no `__all__` | Prefix internal names with `_`; list the public application programming interface (API) in `__all__`; `__name` only to avoid clashes with subclasses | library code | PEP 8 public and internal interfaces ✅[^pep8]; `import *` skipped `_helper`; `self.__token` became `_Base__token` ✅[^lab] |

## Lookup notes
### `PY-I1` Iterate over items, not indexes
**Prefer:** `for name in names:` · `for i, name in enumerate(names, start=1):` · `for name, score in zip(names, scores, strict=True):`
**Avoid:** `for i in range(len(names)): print(names[i], scores[i])`
**Why:** indexes add a second variable that can drift out of step with the data. Plain `zip` stops at the shortest input, so a missing value vanishes without an error; `strict=True` (3.10) turns that into a `ValueError` ✅[^functions].
**Exceptions:** when the loop must change the list it walks by position, or needs neighbours (`PY-I11`).

### `PY-I2` Unpack fixed-shape values
**Prefer:** `host, port = address` · `head, *tail = parts` · `a, b = b, a`
**Avoid:** `host = address[0]; port = address[1]`
**Why:** unpacking checks the length, so a three-field record assigned to two names fails at that line instead of feeding a wrong field onward ✅[^lab]. Use it only for small, fixed shapes; a record with many fields wants a dataclass (`python/best-practices/classes-and-data-modeling.md`).

### `PY-I3` Comprehensions build values; loops perform actions
**Prefer:** `squares = [n * n for n in nums]` · `total = sum(n * n for n in nums)` · `", ".join([w.upper() for w in words])` · `for user in users: notify(user)`
**Avoid:** `[notify(user) for user in users]` · `", ".join(w.upper() for w in words)`
**Why:** a comprehension is an expression that creates a list; used for its side effects it allocates a list of `None` values that nobody reads ✅[^lab]. Comprehensions are also the faster way to build a list (`python/best-practices/performance.md`). `''.join` is the exception to "pass a generator": in the lab `join(generator)` took 1.23–1.26 times as long as `join` over a list comprehension (1.33–1.40 on the free-threaded build) ✅[^lab], and on an x86-64 laptop 1.25–1.27 in Linux ✅[^quiet-x86] and 1.19–1.23 natively on Windows ✅[^quiet-win] on the default build (`python/best-practices/performance.md`, `PY-P16`). How their scope works: `python/data-structures/lists-tuples-and-sequences.md`.
**Exceptions:** a comprehension with several nested `for` and `if` clauses is often clearer as a loop.

### `PY-I4` Compare with `None` by identity; test emptiness by truthiness
**Prefer:** `if result is None:` · `if not items:` · `if is_ready:` · `if timeout is not None:`
**Avoid:** `if result == None:` · `if len(items) == 0:` · `if is_ready == True:` · `if timeout:` when `0` is a valid timeout
**Why:** `==` calls the left operand's `__eq__`, which any class can redefine; `is` cannot be fooled ✅[^pep8]. The lab's `AlwaysEqual()` object compared equal to `None`, and a default-handling function that tested `if not t` replaced a real `0` with its default ✅[^lab]. The compiler warns about `is` with a literal (`1 is True`) ✅[^lab]: such identity checks can work by accident in CPython but are not guaranteed by the language ✅[^whatsnew38].

### `PY-I5` `isinstance` and `startswith`
**Prefer:** `isinstance(value, str)` · `isinstance(n, int) and not isinstance(n, bool)` when `bool` must be excluded · `path.endswith(('.csv', '.tsv'))`
**Avoid:** `type(value) == str` · `path[-4:] == '.csv'`
**Why:** `isinstance` accepts subclasses, which is what callers expect from a type test, and `bool` is a subclass of `int` ✅[^lab]. A slice comparison breaks silently when the slice length and the literal disagree, which `startswith` makes impossible ✅[^pep8].

### `PY-I6` Dictionary idioms
**Prefer:** `counts = Counter(words)` · `groups = defaultdict(list); groups[key].append(x)` · `port = config.get('port', 8080)` · `merged = defaults | overrides`
**Avoid:** `if w in counts: counts[w] += 1` / `else: counts[w] = 1`
**Why:** each helper states the intent in one call ✅[^collections]; `d1 | d2` (3.9) keeps the right-hand value on a conflict ✅[^stdtypes]. Mechanics, views and hashing: `python/data-structures/dicts-sets-and-hashing.md`.

### `PY-I7` Ask forgiveness rather than permission
**Prefer:** `try: f = open(path)` / `except FileNotFoundError: ...`
**Avoid:** `if os.path.exists(path): f = open(path)`
**Why:** between a check and the action, another thread or process can change the world; the glossary names this risk for LBYL in multi-threaded code ✅[^glossary]. The lab deleted the file between `exists()` and `open()`, and `open()` still raised ✅[^lab].
**Exceptions:** when the failure is the common case, a check is cheaper than a raised exception (`python/best-practices/performance.md`, the miss-rate row); when the check is the business rule ("refuse if the account is closed"), write the check.

### `PY-I8` f-strings, `!r` and `=`
**Prefer:** `raise ValueError(f"bad port {port!r}")` · `print(f"{retries=}")` while debugging; in logging calls `log.debug("retries=%r", retries)`
**Avoid:** `"bad port " + str(port)`
**Why:** `!r` shows the value's `repr`, so `'80'` (a string) and `80` (a number) look different in the message ✅[^lab]; `=` (3.8) prints the expression with its value ✅[^whatsnew38]. In logging calls, pass arguments instead of an f-string (`python/best-practices/testing-logging-and-debugging.md`).

### `PY-I9` Sort with keys; rely on stability
**Prefer:** `sorted(rows, key=itemgetter(2, 0))` · `rows.sort(key=attrgetter('name'))`, then `rows.sort(key=attrgetter('age'), reverse=True)` for "age descending, then name"
**Avoid:** `sorted(rows, key=cmp_to_key(compare))` for a plain field order
**Why:** sorts are stable, so records with equal keys keep their earlier order and a second sort can refine the first ✅[^sorting]; `itemgetter` returns a callable that fetches the item from its operand ✅[^operator], and in CPython it is a compiled built-in from the C accelerator module `_operator`, not a Python function ✅[^lab]. `cmp_to_key` exists for comparisons that cannot be expressed as a key, and was about 8 times slower in the lab (`python/best-practices/performance.md`).

### `PY-I10` Feed `any()` and `all()` a generator
**Prefer:** `any(order.total > limit for order in orders)`
**Avoid:** `any([order.total > limit for order in orders])`
**Why:** `any()` stops at the first true element ✅[^functions], but the brackets build the whole list first: 1,000,002 predicate calls instead of 2 when the second item decided ✅[^lab].
**Exceptions:** this is a clarity rule. In a loop a profile flags, an explicit `for` loop with an early `return` was about twice as fast as `any()` over a generator expression (`python/best-practices/performance.md`, `PY-P6`).

### `PY-I11` Use the `itertools` helpers
**Prefer:** `for prev, cur in pairwise(readings):` · `for batch in batched(rows, 500):`
**Avoid:** `for i in range(len(readings) - 1): prev, cur = readings[i], readings[i + 1]`
**Why:** the helpers work on any iterable, including generators that cannot be indexed ✅[^itertools]. With `strict=True` (3.13), `batched` raises if the last batch is short instead of yielding it ✅[^lab].

### `PY-I12` Use `:=` only to remove duplication
**Prefer:** `while chunk := stream.read(4096): process(chunk)` · `[y for x in data if (y := parse(x)) is not None]`
**Avoid:** `if (n := len(items)) > 10:` when `n` is not used again; `(x := 5)` as a statement (without the parentheses it is a `SyntaxError`) ✅[^pep572]
**Why:** PEP 572 recommends a plain assignment statement whenever either form works, and restructuring when the expression would blur the order of execution ✅[^pep572].

### `PY-I13` Do not shadow built-in names
**Prefer:** `items = [3, 1, 2]` · `user_id = ...`
**Avoid:** `list = [3, 1, 2]` · `id = ...` · `input = ...`
**Why:** a module-level name hides the built-in from its assignment on, and a local name hides it in the whole function, so even a use before the assignment raises `UnboundLocalError` ✅[^rerun] (name lookup is local, enclosing, global, then built-in: `python/fundamentals/functions-scopes-and-closures.md`). The failure shows up later, far from the assignment: `TypeError: 'list' object is not callable` ✅[^lab].

### `PY-I14` Name things the PEP 8 way
**Prefer:** `def load_orders():` · `class OrderBook:` · `MAX_RETRIES = 3` · `class PaymentError(Exception):` · `class_=` as a parameter name
**Avoid:** `def LoadOrders():` · `class order_book:` · `l = 1` (looks like `1`)
**Why:** PEP 8 asks public names to reflect how they are used rather than how they are built, gives one style per kind of name, and forbids `l`, `O` and `I` as single-character names because they look like the digits one and zero ✅[^pep8]. Consistency lets a reader tell a class from a function at a glance.

### `PY-I15` Lay out code the PEP 8 way
**Prefer:** 4-space indents; `total = (gross` / `+ interest` / `- deductions)` with operators at the start of continuation lines; line breaks inside brackets
**Avoid:** tabs mixed with spaces; backslash continuations; lines past 79 characters (or past the limit the team agreed, at most 99)
**Why:** PEP 8 sets 4 spaces, says Python disallows mixing tabs and spaces, limits lines to 79 characters (72 for flowing text, up to 99 when a team agrees), and suggests breaking before binary operators for new code ✅[^pep8]. The compiler rejects inconsistent indentation with `TabError` ✅[^lab]. Spacing details are in PEP 8 itself; a formatter enforces them mechanically.

### `PY-I16` Lay out imports the PEP 8 way
**Prefer:** `import os` / `import sys` (one per line); groups for the standard library, third-party packages and local modules; absolute imports, or explicit relative imports (`from . import sibling`) inside a complex package
**Avoid:** `from module import *`; `import os, sys`
**Why:** PEP 8 asks for imports on separate lines (`from subprocess import Popen, PIPE` is fine), three groups separated by blank lines, and no wildcard imports because they hide which names exist, with one defensible exception: republishing an internal interface as part of a public API; it recommends absolute imports and accepts explicit relative imports where a complex package layout would make absolute ones needlessly long ✅[^pep8]. In the lab, `from os import *` silently replaced the built-in `open` with `os.open`, whose arguments differ ✅[^lab]. Package structure, relative imports and `-m`: `python/best-practices/modules-packaging-and-projects.md`.

### `PY-I17` Use `def`, not a named lambda
**Prefer:** `def area(r): return 3.14159 * r * r`
**Avoid:** `area = lambda r: 3.14159 * r * r`
**Why:** PEP 8 asks for `def` when a function gets a name ✅[^pep8]; a named lambda's `__name__` is `<lambda>`, so tracebacks and profiles cannot tell such functions apart ✅[^lab]. Lambdas stay fine inline, for example as a `key=`.

### `PY-I18` Docstrings and comments
**Prefer:** `"""Return the area of a circle of radius r."""`, then a blank line and details for anything longer; a comment that explains why a branch exists
**Avoid:** `"""area(r) -> float"""`; `# increment i` above `i += 1`; code that reads `func.__doc__` to work
**Why:** PEP 257 asks for triple double quotes and a summary phrased as a command ("Return …", not "Returns …") ending in a period ✅[^pep257]; PEP 8 warns that comments contradicting the code are worse than none ✅[^pep8]. `-OO` discards docstrings ✅[^cmdline], so code must never depend on them at run time: the lab's `area.__doc__` became `None` ✅[^lab]. Formats beside other languages and the lint that enforces them: `code-documentation/doc-comments.md`.

### `PY-I19` Mark what is public
**Prefer:** `__all__ = ["load", "save"]` and `_parse_header()` for helpers in a library module
**Avoid:** public-looking helpers that callers start depending on; `__name` attributes for "privacy"
**Why:** PEP 8 limits compatibility promises to public interfaces and asks modules to declare them in `__all__`; a leading underscore marks a name as internal ✅[^pep8]. `from module import *` skipped `_helper` and `_Cache`, and a double underscore only renamed `__token` to `_Base__token`, which any caller can still reach ✅[^lab].

## Takeaways
- Write `x is None`, `if not seq:` and `isinstance()`; never `== None` or `type(x) ==`. [rule-candidate]
- Pass `strict=True` to `zip()` (3.10+) when the inputs must have the same length. [rule-candidate]
- Feed `any()`, `all()`, `sum()` and `max()` a generator expression, not a list comprehension.
- Prefer `try`/`except` around the action over a check before it, unless failure is the common case.
- No wildcard imports and no lambdas bound to names; follow PEP 8 names and layout unless the project's own style differs. [rule-candidate]
- Never let code depend on docstrings at run time: `-OO` removes them.

## Verification status
- Verified: 82 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`), macOS 26.1 arm64 (Apple M2), 2026-12-01; scripts `probe_idioms.py` (§4.1), `probe_builtins.py` (§4.6) and `bench_perf.py` (§4.6, `PY-P16` join timings, three runs per build) and their outputs in `python/best-practices/python-best-practices-lab-deep-dive.md`. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Review re-run: CPython 3.15.2 in the `python:3.15.2-slim` container (linux arm64, `python -I`, no network), 2026-12-02: a function that called `len("ab")` before a later `len = 3` in its own body raised `UnboundLocalError: cannot access local variable 'len' where it is not associated with a value`. Rank 1 (primary measurement). Backs: Lookup notes `PY-I13`. [^rerun]
- Native Windows lab: CPython 3.15.2 python.org default build (`python` NuGet package, `python -I`), Windows 11 Pro 10.0.26300 x64 native (Intel Core i7-10750H, Smart App Control off), 2026-12-02, two runs of `probe_idioms.py`, `probe_oo.py` with `-OO` and `probe_builtins.py`, each output compared line by line with the macOS output (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.1, §4.6 and §4.12). Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Scope. [^lab-win-native]
- Quiet pass on x86-64: 2026-12-02, an Intel Core i7-10750H laptop with nothing else running; `bench_perf.py` 3 times per build, the default build (`python3 -I`) in the `python:3.15.2-slim` linux/amd64 image and the free-threaded build in a container built from the 3.15.2 source, `--network none`, `--cpuset-cpus=0-7`; summary in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.6. Rank 1 (primary measurement). Backs: Lookup notes `PY-I3` (`join(generator)` 1.25–1.27 times `join` over a list comprehension on the default build). [^quiet-x86]
- Native quiet pass on Windows: 2026-12-03, the same laptop with nothing else running, Windows 11 Pro 10.0.26300 x64; `bench_perf.py` 3 times per python.org build (`python -I`, `python3.15t.exe -I`), each run limited to 8 logical CPUs and started below 15% Windows CPU use; summary in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.6. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Lookup notes `PY-I3` (`join(generator)` 1.19–1.23 times `join` over a list comprehension on the default build). [^quiet-win]
- [PEP 8 – Style Guide for Python Code](https://peps.python.org/pep-0008/) — Guido van Rossum, Barry Warsaw, Alyssa Coghlan, 2001. Rank 1. Backs: Scope (consistency), Catalog `PY-I4`, `PY-I5`, `PY-I14`–`PY-I19`. [^pep8]
- [PEP 257 – Docstring Conventions](https://peps.python.org/pep-0257/) — David Goodger, Guido van Rossum, 2001. Rank 1. Backs: Catalog `PY-I18`. [^pep257]
- [PEP 572 – Assignment Expressions](https://peps.python.org/pep-0572/) — Chris Angelico, Tim Peters, Guido van Rossum, 2018. Rank 1. Backs: Catalog `PY-I12` (style guide recommendations); Lookup notes `PY-I12` (unparenthesized `:=` statement invalid). [^pep572]
- [Glossary](https://docs.python.org/3/glossary.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I7` (EAFP, LBYL). [^glossary]
- [Built-in functions](https://docs.python.org/3/library/functions.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I1` (`zip` `strict`), `PY-I10` (`any`). [^functions]
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I6` (`dict.get`, `|` and its version). [^stdtypes]
- [collections — Container datatypes](https://docs.python.org/3/library/collections.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I6`. [^collections]
- [Sorting Techniques](https://docs.python.org/3/howto/sorting.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I9` (stability). [^sorting]
- [operator — Standard operators as functions](https://docs.python.org/3/library/operator.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-I9`. [^operator]
- [itertools — Functions creating iterators for efficient looping](https://docs.python.org/3/library/itertools.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I11`. [^itertools]
- [What’s New In Python 3.8](https://docs.python.org/3/whatsnew/3.8.html) — Python Software Foundation, 2019. Rank 1. Backs: Catalog `PY-I8` (`=` in f-strings); Lookup notes `PY-I4` (warning on `is` with literals). [^whatsnew38]
- [1. Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-I18` (`-OO`). [^cmdline]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.1).
- `python/fundamentals/control-flow-and-pattern-matching.md` — loops, `:=` and `match`, including the capture-pattern trap.
- `python/data-structures/dicts-sets-and-hashing.md` — the dictionary mechanics behind `PY-I6`.
- `code-documentation/doc-comments.md` — docstrings beside other languages' doc comments.

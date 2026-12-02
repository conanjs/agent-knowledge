# Review: py-cat1 (idioms-and-style, functions-and-api-design, classes-and-data-modeling, errors-and-exceptions, type-hints, index)

Worktree: <workspace>/agent-knowledge-python-bp (HEAD 63d8125), folder knowledge/python/best-practices/.
Re-runs: python:3.15.2-slim (Python 3.15.2, GCC 14.2.0, linux arm64), `--network none`, containers `kbrev3-py-cat1-*` (all removed). Work copy: /tmp/kb-review/work-py-cat1/.

## Findings (most severe first)

### F1 · idioms-and-style.md:39 (`PY-I3`) · error · confidence high
**Claim:** "pass a generator expression straight to `sum`, `any`, `max` or `''.join`" (Applies: `always`).
**What is true:** for `''.join` the generator form is slower and saves no memory (CPython builds a list from the iterable before joining). The knowledge base's own `performance.md` `PY-P16` says the opposite: "pass `join` a list comprehension", and the lab deep dive measured `join(generator)` at 1.23–1.26 times the time of `join([...])`.
**Evidence:** performance.md:50 (`PY-P16` row); deep dive line 1942 ("`''.join(generator)` was 1.23 to 1.26 times slower than `''.join([list comprehension])`"). Re-run in the container, 10,000 strings: `join(gen)/join(list) = 1.87`.
**Suggested fix:** "Comprehensions build a value; a loop performs actions; pass a generator expression straight to `sum`, `any`, `all` or `max`, but a list comprehension to `''.join`, which builds a list from its argument anyway (`python/best-practices/performance.md`, `PY-P16`)."

### F2 · type-hints.md:40 and :77–79 (`PY-Y6`) · gap · confidence high
**Claim:** "Write the annotations unquoted; put annotation-only imports under `if TYPE_CHECKING:`", with no caveat.
**What is true:** a name imported only under `TYPE_CHECKING` never exists at run time, so every consumer that evaluates annotations in the default (VALUE) format fails on 3.15: `__annotations__`, `typing.get_type_hints()`, `inspect.signature()` and `functools.singledispatch` registration by annotation. Only `annotationlib.get_annotations(..., format=Format.FORWARDREF or STRING)` (and `dataclasses`) cope. The KB's `python/typing/type-hints-and-generics.md:132` already states this for `get_type_hints()`; the catalog omits it, and its own `PY-F11` recommends annotation-based `singledispatch` registration, which breaks under this advice.
**Evidence:** re-run (`tc.py`, `if TYPE_CHECKING: from decimal import Decimal`, `def f(x: Decimal)`):
`f.__annotations__ -> NameError name 'Decimal' is not defined` · `typing.get_type_hints(f) -> NameError` · `inspect.signature(f) -> NameError` · `get_annotations FORWARDREF -> {'x': ForwardRef('Decimal', ...)}` · `@dataclass` with that annotation: works · `singledispatch.register by annotation: TypeError Invalid annotation for 'x'. ForwardRef('Decimal', ...) is an unresolved forward reference`.
**Suggested fix (add to Lookup notes `PY-Y6` Why):** "A name imported only under `if TYPE_CHECKING:` never exists at run time, so anything that evaluates those annotations, such as `__annotations__`, `typing.get_type_hints()`, `inspect.signature()` or `functools.singledispatch` registration by annotation, raises `NameError` or `TypeError`; keep such imports for annotations that only a type checker reads, and read them at run time with `annotationlib.get_annotations(obj, format=Format.FORWARDREF)`."

### F3 · classes-and-data-modeling.md:45 and :122 (`PY-C11`) · gap · confidence high
**Claim:** "`Meters(1) + Feet(10)` worked through `Feet.__radd__`, and the raising version blocked it ✅[^lab]".
**What is true:** the mechanism is right (a raising `__add__` stops Python before it tries `__radd__`), but the lab does not show it: the lab's `Feet.__radd__` returns `NotImplemented` for anything that is not a `Meters`, and `RaisingMeters` is not a `Meters` subclass, so `RaisingMeters(1) + Feet(10)` would have raised `TypeError` even if `RaisingMeters.__add__` had returned `NotImplemented`. The only observed difference is the message text.
**Evidence:** deep dive lines 741–755 (probe code). Re-run with the lab's `Feet` and with a `Feet` whose `__radd__` accepts any object with `.v`:
`PoliteMeters + FeetLab -> TypeError: unsupported operand type(s)` (the NotImplemented version also fails with the lab's Feet) · `RaisingMeters + FeetAny -> TypeError: only RaisingMeters` · `PoliteMeters + FeetAny -> 4.048`.
**Suggested fix:** catalog evidence: "Returning `NotImplemented` is the documented signal ✅[^datamodel]; `Meters(1) + Feet(10)` gave 4.048 through `Feet.__radd__` ✅[^lab]." Lookup note: "`Meters(1) + Feet(10)` gave 4.048 through `Feet.__radd__`, and `Meters(1) + 5` still got Python's standard `TypeError` ✅[^lab]; an `__add__` that raises instead stops Python before it tries the other operand's `__radd__`, so the sum fails even when that operand could handle it ✅[^datamodel]." (Or fix the probe: let `Feet.__radd__` accept any operand with a `v` attribute, then the existing sentence is backed.)

### F4 · idioms-and-style.md:97 and :99 (`PY-I8`) · gap · confidence high
**Claim:** Prefer "`log.debug(f"{retries=}")` while debugging", then two lines later "In logging calls, pass arguments instead of an f-string".
**What is true:** the Prefer example is the form the same note (and `testing-logging-and-debugging.md` `PY-Q8`, takeaway "never as f-strings") tells readers to avoid; the lab measured the f-string form formatting on every disabled call.
**Evidence:** idioms-and-style.md:97 vs :99; testing-logging-and-debugging.md:42 (`PY-Q8`) and :126.
**Suggested fix:** "**Prefer:** `raise ValueError(f"bad port {port!r}")` · `print(f"{retries=}")` while debugging; in logging calls `log.debug("retries=%r", retries)`."

### F5 · type-hints.md:47 and :113 (`PY-Y13`) · gap · confidence high
**Claim:** Applies "min version 3.11 (`Self`), 3.10 (`ParamSpec`)"; Prefer "`def logged[**P, R](fn: Callable[P, R]) -> Callable[P, R]:`".
**What is true:** the `[**P, R]` type-parameter list is PEP 695 syntax, Python 3.12+; on 3.10–3.11 `ParamSpec` must be declared with `P = ParamSpec("P")`. The example contradicts the row's stated minimum version.
**Evidence:** PEP 695 header "Python-Version: 3.12" (https://peps.python.org/pep-0695/); typing docs: `ParamSpec` "Added in version 3.10".
**Suggested fix:** "**Prefer:** `def with_limit(self, n: int) -> Self:` · `def logged[**P, R](fn: Callable[P, R]) -> Callable[P, R]:` on 3.12+, or `P = ParamSpec("P")` and `R = TypeVar("R")` at module level on 3.10 and 3.11."

### F6 · type-hints.md:110 (`PY-Y12`) · gap · confidence high
**Claim:** "calling it returns the argument unchanged ✅[^typing]: no wrapper, no run-time cost".
**What is true:** no wrapper object, but each call costs a call; the typing docs say it does not "introduce much overhead beyond that of a regular function call" (and note 3.10 made it slower, 3.11 restored it).
**Evidence:** https://docs.python.org/3/library/typing.html (NewType section). Re-run: `plain 42: 5.3 ns | UserId(42): 33.6 ns`.
**Suggested fix:** "a `NewType` is a separate type to the checker, but calling it returns the argument unchanged ✅[^typing]: no wrapper object, only the cost of a function call (`type(UserId(42))` was `int`) ✅[^lab]."

### F7 · errors-and-exceptions.md:94 (`PY-E9`) · nit · confidence high
**Claim:** "when several tasks fail, the group raises one `ExceptionGroup` carrying all of them".
**What is true:** a single failing task is also wrapped in an `ExceptionGroup`, which is why `except ValueError` never matches; the "several" wording invites the belief that one failure arrives bare.
**Evidence:** asyncio-task docs: failures "are combined in an ExceptionGroup or BaseExceptionGroup ... which is then raised" (KeyboardInterrupt/SystemExit excepted). Re-run, one failing task: `ExceptionGroup: unhandled errors in a TaskGroup (1 sub-exception)`; `except ValueError` did not match.
**Suggested fix:** "when one or more tasks fail, the group raises one `ExceptionGroup` carrying all of them, even for a single failure, and each `except*` clause receives the matching subset ✅[^pep654] ✅[^lab]."

### F8 · errors-and-exceptions.md:63 (`PY-E3`) · nit · confidence high
**Claim:** "`raise err` (adds a misleading frame)".
**What is true:** no new frame; it adds a traceback entry for the `raise err` line in the same frame, above the original line.
**Evidence:** re-run: `raise e` → `[('<module>', ...), ('f1', 'raise e'), ('f1', '1/0')]`; bare `raise` → `[('<module>', ...), ('f2', '1/0')]`.
**Suggested fix:** "**Avoid:** `raise err` (adds a traceback entry for the `raise err` line on top of the original one); a new exception inside `except` with no `from`".

### F9 · idioms-and-style.md:119 (`PY-I12`) · nit · confidence high
**Claim:** Avoid "`x := 5` as a statement".
**What is true:** the unparenthesized form cannot be written: PEP 572 makes it a `SyntaxError` ("`y := f(x)  # INVALID`"); only `(x := 5)` is valid, "though not recommended".
**Evidence:** https://peps.python.org/pep-0572/; re-run: `'x := 5' SyntaxError: invalid syntax`, `'(x := 5)' compiles`.
**Suggested fix:** "**Avoid:** `if (n := len(items)) > 10:` when `n` is not used again; `(x := 5)` as a statement (without parentheses it is a `SyntaxError`)".

### F10 · idioms-and-style.md:52 and :140 (`PY-I16`) · nit · confidence high
**Claim:** "One import per line ... no wildcard imports" as absolute rules attributed to PEP 8.
**What is true:** PEP 8 says imports "should usually be on separate lines" and explicitly allows `from subprocess import Popen, PIPE`; it names "one defensible use case for a wildcard import, which is to republish an internal interface as part of a public API".
**Evidence:** https://peps.python.org/pep-0008/ (Imports section).
**Suggested fix:** "PEP 8 asks for one module per `import` line (`from x import a, b` is fine), three groups separated by blank lines, and no wildcard imports except to republish an internal interface as part of a public API, because they hide which names exist; ..."

### F11 · classes-and-data-modeling.md:133 (`PY-C13`) · nit · confidence high
**Claim:** "objects in a reference cycle wait for the garbage collector" (implying other objects are finalized at once).
**What is true:** prompt finalization of non-cycle objects is a CPython reference-counting detail; the data model says other implementations act differently and "Do not depend on immediate finalization". The lab timings are CPython-only.
**Evidence:** https://docs.python.org/3/reference/datamodel.html §3.1, CPython implementation detail.
**Suggested fix:** "`__del__` may never run for objects that are still alive when the interpreter exits ✅[^datamodel]; in CPython, objects in a reference cycle wait for the cyclic garbage collector, and other implementations may delay finalization of any object ✅[^datamodel]."

### F12 · functions-and-api-design.md:73 (`PY-F5`) · nit · confidence high
**Claim:** "Methods that change a list in place return `None` precisely to make that visible ✅[^sorting]".
**What is true:** the Sorting HOWTO says this of `list.sort()` only; `list.pop()` changes the list in place and returns the item.
**Evidence:** Sorting HOWTO: "It modifies the list in-place (and returns None to avoid confusion)." Re-run: `sort -> None | append -> None | pop -> 9`.
**Suggested fix:** "`list.sort()` changes the list in place and returns `None` precisely to make that visible ✅[^sorting]."

### F13 · idioms-and-style.md:125 (`PY-I13`) · nit · confidence high
**Claim:** "a local or module name hides the built-in for the rest of that scope".
**What is true:** a local assignment hides the built-in in the whole function, including lines before the assignment (`UnboundLocalError`), not only "the rest" of it.
**Evidence:** re-run: `len` used before `len = 3` in the same function → `UnboundLocalError: cannot access local variable 'len' ...`.
**Suggested fix:** "a module-level name hides the built-in from its assignment on, and a local name hides it in the whole function, so even an earlier use raises `UnboundLocalError` (name lookup is local, enclosing, global, then built-in: ...)."

### F14 · index.md:10 · nit · confidence medium
**Claim:** evidence is "a run in the CPython 3.15.2 lab ..., on the default build and the free-threaded build".
**What is true:** for the five catalogs reviewed here (`PY-I`, `PY-F`, `PY-C`, `PY-E`, `PY-Y`) the deep dive shows only `python3.15 -I` (default build) commands and outputs (§4.1–§4.5); only `PY-P`, `PY-M` (and the specialization probe) show free-threaded runs.
**Evidence:** `grep 'python3.15t'` in the deep dive hits only §2.2, §4.6 and §4.7 (lines 1419, 1758, 1826, 1952, 2147).
**Suggested fix:** "... its evidence: a run in the CPython 3.15.2 lab of this knowledge base (default build; the performance and memory catalogs also on the free-threaded build), or a statement of an official source ..."

### F15 · type-hints.md:6 · nit · confidence high
**Claim:** applies-to lists "PEPs 585, 604, 612, 695, 742 and 749".
**What is true:** PEP 585 and PEP 604 are not cited anywhere in the doc and have no References entry (the `PY-Y2` rows rest on the typing guide and typing docs).
**Suggested fix:** "typing module documentation 3.15, the typing guides and specification on typing.python.org, PEPs 612, 695, 742 and 749 as served on 2026-12-01" (or add PEP 585/604 references to `PY-Y2`).

### F16 · idioms-and-style.md:42 (`PY-I6`) · nit · confidence high
**Claim:** Applies `always` for a row that recommends `d1 | d2`.
**What is true:** dict `|` needs 3.9 (the lookup note says so); other rows in this catalog put such versions in the Applies column (`PY-I8` `=` 3.8).
**Suggested fix:** Applies: "always; `|` min version 3.9".

## Checked and correct

Lab re-runs (all `docker run --rm --network none python:3.15.2-slim python -I <probe>`; scripts extracted byte-for-line from the deep dive, so line numbers match):
- `probe_idioms.py` (§4.1): match (only path prefix and build string differ). `probe_oo.py -OO`: match (`None | sys.flags.optimize: 2`). `probe_builtins.py`: match.
- `probe_functions.py` (§4.2): match, including warnings at line 105 for `__main__` calls and none for module `consumer`, `78 bytes` for `partial(pow, exp=2)` (pickle protocol 5).
- `probe_classes.py` (§4.3): all behaviour lines match. Timings, 3 runs in the container: `total_ordering >=` 1.53–1.57 (lab 1.62–1.69), `<` control 1.00 (lab 0.95–1.00), `dataclass(order=True) >=` 1.90–1.93 (lab 1.85–2.10), `<` 1.88–1.91 (lab 1.82–1.89). Direction reproduced; the `total_ordering` magnitude on this Linux/GCC build is just under the macOS/Clang range the doc quotes (the doc's applies-to names the macOS host, so no finding). The doc's ranges match the lab's three saved runs exactly. `probe_frozen.py`: match.
- `probe_errors.py` (§4.4): match (warning line 177; `swallow` returned after 0.06 s vs 0.05 s, timing noise).
- `probe_typing.py` (§4.5): match (addresses differ only).
- Extra checks: `dataclass(order=True).__ge__` builds tuples (BUILD_TUPLE present) while `__eq__` does not (3.13 change), so `PY-C12`'s "compare as tuples" is right for order methods; `break`/`continue` in `finally` also give `SyntaxWarning` (`PY-E6`); an empty generator is truthy (supports `PY-F6` Avoid).

Sources opened and confirmed (wording matches the doc's paraphrase, titles/authors/years correct):
- idioms-and-style.md (≈45 claims): PEP 8 (consistency, naming incl. l/O/I and "reflect usage", 79/72/99, Knuth break, tabs, imports groups and relative imports, lambda, comments, singletons, booleans, startswith, isinstance, public/internal and `__all__`; authors van Rossum, Warsaw, Coghlan); PEP 257 (triple double quotes, command form, no signature, summary/blank/details; Goodger, van Rossum, 2001); PEP 572 style rules (Angelico, Peters, van Rossum, 2018); glossary EAFP/LBYL race; itertools `pairwise` 3.10, `batched` 3.12, `strict` 3.13; What's New 3.8 `=` specifier and the "work by accident in CPython" `is`-literal warning; cmdline `-OO` discards docstrings; Sorting HOWTO stability and reverse stability; `cmp_to_key` "about 8 times" = lab 8.08–8.38 / 7.93–8.66; "about twice as fast" loop vs `any()` = lab 0.46–0.53.
- functions-and-api-design.md (≈35 claims): tutorial controlflow (default evaluated once; positional-only/keyword-only guidance incl. API bullet); PEP 3102 (Talin, 2006); PEP 570 (renaming breaks callers; four authors, 2018); PEP 8 return consistency; pickle footnote "all lambda functions share the same name: <lambda>"; FAQ lambdas-in-loop and shared defaults; functools wraps/`__wrapped__`, singledispatch first argument; inspect `follow_wrapped=True`; warnings `deprecated` (3.13, `__deprecated__`, default stacklevel at direct caller), default filter `default::DeprecationWarning:__main__`; PEP 565 (Coghlan, 2017, 3.7); PEP 702 (Zijlstra, 2022); PEP 387 "at least two minor Python versions" and "preferred ... to wait 5 years" (Peterson, 2009).
- classes-and-data-modeling.md (≈40 claims): dataclasses `frozen` "emulates read-only frozen instances", `slots` 3.10, eq/frozen hash rule, `order` tuple comparison, unhashable-default check; `copy.replace` 3.13; data model `__hash__` mutable rule and identity default ("x == y implies both that x is y and hash(x) == hash(y)"), `__repr__` guidance, `NotImplemented` → reflected operation, `__del__` at exit; functools `total_ordering` note; enum `StrEnum` 3.11 and `@unique`; PEP 487 metaclass lifecycle/conflicts (Teichmann, 2015); tutorial classes shared `tricks`.
- errors-and-exceptions.md (≈35 claims): PEP 8 minimal `try`, bare except catches SystemExit/KeyboardInterrupt, derive from Exception, hierarchy by catching needs, `Error` suffix; exceptions docs (BaseException rationale, `add_note` 3.11); tutorial chaining messages and `from None`, "Error" naming; simple_stmts assert under optimization; compound_stmts 3.14 SyntaxWarning and `as` name cleared because of the frame cycle; PEP 765 (Katriel, Coghlan, 2024, 3.14); contextlib `suppress`; PEP 654 (Katriel, Selivanov, van Rossum, 2021); `sys.exit` int/None/other → stderr and 1; asyncio-task cancellation + `uncancel()` text; warnings `skip_file_prefixes` (3.12, `max(2, stacklevel)`).
- type-hints.md (≈40 claims): typing guide "Type Completeness" exemptions (private symbols, simple-literal constants, enum members, aliases, self/cls, `__init__` return, `__all__`/`__version__`); Typing Best Practices (shorthand unions with `None` last, built-in generics, abstract arguments/concrete returns, case-by-case for protocols/ABCs, avoid union returns, `object` vs `Any`, and it does still show only `TypeAlias`); directives spec (`# type: ignore[code]` support optional, may be treated as bare); typing docs (`List` deprecated 3.9, removal not planned and no warnings; `TypeAlias` deprecated 3.12; runtime does not enforce; `assert_never` 3.11; `TypeIs` vs `TypeGuard` three differences and consistency rule; `override` 3.12 sets `__override__`, no runtime check; `Final` 3.8; `cast` returns value unchanged; `Self` 3.11; `ParamSpec` 3.10); PEP 749 deprecation "no sooner than the first release after Python 3.13 reaches its end-of-life" (Zijlstra, 2024); PEP 742 (Zijlstra, 2024, 3.13); PEP 695 (Traut, 2022, 3.12); PEP 612 (Mendoza, 2019, 3.10).
- index.md: practice counts (19, 11, 14, 13, 13) match the catalogs; all cross-referenced KB paths in the six files exist.
- Verification-status counts: ✅ marks in each doc equal the claimed number plus the one in the status line.

## Not checked
- Free-threaded build (`python3.15t`): no free-threaded image on this machine; the reviewed catalogs do not claim free-threaded results (see F14).
- The macOS/Clang host build itself: re-runs used the Linux/GCC `python:3.15.2-slim` image, so absolute timings and the exact `total_ordering` ratio could not be reproduced on the same build.
- No type checker was run (none on the machine without a download), so the type-checker behaviours in type-hints.md were checked against the typing docs, guides and spec only.
- The deep dive itself is another reviewer's; note for them: §4.3's `PY-C11` probe cannot show the "raising version blocks `__radd__`" claim (F3), and §4.5's heading "NewType costs nothing at run time" overstates (F6).

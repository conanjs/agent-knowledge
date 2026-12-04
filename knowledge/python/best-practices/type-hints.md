---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), lab of 2026-12-01 on macOS 26.1 arm64", "CPython 3.15.2 in the python:3.15.2-slim container (linux arm64), re-run of 2026-12-02", "CPython 3.15.2 python.org default build, Windows 11 x64 native (Smart App Control off), two runs of 2026-12-02 that printed the macOS lines", "typing module documentation 3.15, the typing guides and specification on typing.python.org, PEPs 612, 695, 742 and 749 as served on 2026-12-01"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, typing, type-hints, annotations, generics, pep-695, typealias, typeis, typeguard, override, final, newtype, cast, type-checking, annotationlib, pep-749]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: type hints

## Summary
**TL;DR:** Thirteen practices for annotating Python code: annotate every public interface, write modern syntax (`list[int]`, `X | None`, `def f[T]`, `type` aliases), accept abstract types and return concrete ones, prefer `object` to `Any`, rely on lazy annotations instead of `from __future__ import annotations` on 3.14 and later, validate untrusted data yourself because annotations are never enforced, and use the narrowing, override and distinct-type tools for what they are: promises to a type checker that change nothing at run time. In the lab an `int`-annotated function happily doubled a string, and `Final`, `cast()` and `@override` checked nothing at run time (`@override` only set a `__override__` marker), while a function annotated with three undefined names was defined without error ✅[^lab].
**Use this when:** you add or review type hints, choose between `Any`, `object`, a protocol and a concrete type, or decide which typing feature a minimum Python version allows.
**Not this doc:** how annotations, generics, protocols and narrowing work → `python/typing/type-hints-and-generics.md` and `python/typing/protocols-typeddict-and-narrowing.md`; shipping `py.typed` → `python/best-practices/modules-packaging-and-projects.md`; signature design itself → `python/best-practices/functions-and-api-design.md`.

## Scope
Practices `PY-Y1` to `PY-Y13`. Run-time behaviour was checked in CPython 3.15.2 on 2026-12-01; the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.5 ✅[^lab]. On 2026-12-02 the script also ran natively on Windows 11 x64 with the python.org build, twice, and printed the macOS lines apart from the version line, file paths and object addresses (deep dive §4.12) ✅[^lab-win-native]. What a type checker does with the annotations comes from the typing documentation, guides and specification, not from a lab run: the lab ran no type checker. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Type checker | A separate tool that reads annotations and reports mismatches without running the code | A proofreader who checks the manuscript before it is printed |
| Narrowing | A checker learning a more precise type inside a branch (`if isinstance(x, str):`) | A guard who, after checking your badge, knows which floor you may visit |
| `Any` vs `object` | `Any` switches checking off for a value; `object` accepts every value but allows only what every object supports | A blank cheque versus a cheque for "any amount up to what everyone can afford" |
| Lazy annotations | Since 3.14, annotations are evaluated only when something asks for them | A recipe's ingredient list read only when someone actually cooks |
| Type complete | Every public symbol of a library has annotations that refer to known types | A product catalogue with a price on every item |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-Y1` | A library with unannotated public functions; every local variable annotated | Annotate every public function, method, class attribute and instance attribute, and module constants whose value is not a simple literal; leave obvious locals to inference | library code | The typing guide calls a library "type complete" when all public symbols carry annotations; it exempts private symbols, constants assigned simple literals, enum members, type aliases, `self` and `cls`, and names such as `__all__` and `__version__` ✅[^typing-libraries] |
| `PY-Y2` | `List[int]`, `Dict[str, Any]`, `Optional[str]`, `Union[a, b]` | `list[int]`, `dict[str, Any]`, `str \| None` (with `None` last), `a \| b`; whether `Any` should become `object` is `PY-Y4`'s question | min version 3.9 (generics), 3.10 (`\|`) | The typing best-practices guide recommends both ✅[^typing-bp]; `typing.List` is a deprecated alias since 3.9 ✅[^typing]; both forms worked at run time in the lab ✅[^lab] |
| `PY-Y3` | `def total(items: list[float]) -> Iterable[float]` | Parameters: `Iterable`, `Sequence`, `Mapping` or a protocol; return values of concrete implementations: concrete types (for protocols and abstract base classes, case by case); avoid union return types | always | The guide's "Arguments and Return Types" rules ✅[^typing-bp] |
| `PY-Y4` | `def log(value: Any)` when any object is accepted; `Any` returned from helpers | `object` for "accepts anything"; `Any` only when a type cannot be expressed | always | The guide's "Using Any and object" rule ✅[^typing-bp] |
| `PY-Y5` | `T = TypeVar("T")` and `Alias: TypeAlias = ...` in code that requires 3.12 or later | `def first[T](xs: list[T]) -> T`, `class Box[T]:`, `type Pair[T] = tuple[T, T]` | min version 3.12 | PEP 695 (Python Enhancement Proposal 695) syntax ✅[^pep695]; `TypeAlias` is deprecated since 3.12 in favour of the `type` statement ✅[^typing]; the lab's alias was a `TypeAliasType` with lazy `__value__` ✅[^lab] |
| `PY-Y6` | `from __future__ import annotations` in new code for 3.14+; quoted forward references | Write the annotations unquoted; put imports that only a type checker needs under `if TYPE_CHECKING:`, and read such annotations at run time only through `annotationlib` formats that tolerate missing names | min version 3.14 | Annotations are evaluated lazily since 3.14, and PEP 749 plans to deprecate the future import ✅[^pep749]; the lab defined a function annotated with undefined names, and `TYPE_CHECKING` was `False` ✅[^lab]; with a name imported only under `TYPE_CHECKING`, `inspect.signature()` and `typing.get_type_hints()` raised `NameError` ✅[^rerun] |
| `PY-Y7` | Annotated parameters trusted as validated input | Validate data at trust boundaries in code; run a type checker in continuous integration (CI) | untrusted input | The runtime does not enforce annotations ✅[^typing]; `double("ab")` returned `'abab'` ✅[^lab] |
| `PY-Y8` | String constants for a closed set; a `match` that silently ignores new cases | `Literal[...]` or an `Enum`, and `case _: assert_never(x)` | always; `assert_never` min version 3.11 | `assert_never` added in 3.11 ✅[^typing]; an unhandled `"c"` raised `AssertionError: Expected code to be unreachable` ✅[^lab] |
| `PY-Y9` | A helper returning `bool` that should narrow a type; `TypeGuard` for an ordinary subtype check | `TypeIs` for narrowing helpers; `TypeGuard` only when the narrowed type is not a subtype of the input | min version 3.13 | How the two differ ✅[^typing]; PEP 742 ✅[^pep742]; at run time it is an ordinary `bool` function ✅[^lab] |
| `PY-Y10` | Overriding methods and constants with no marker | `@override` (3.12) on overriding methods, `Final` on constants, `ClassVar` on class-level attributes | min version 3.12 (`override`) | `override` added in 3.12, `Final` in 3.8 ✅[^typing]; at run time `@override` only set `__override__`, and a `Final` was reassigned without error ✅[^lab] |
| `PY-Y11` | `cast()` sprinkled to silence errors; bare `# type: ignore` | Narrow instead of casting; when silencing, use `# type: ignore[code]` with the error code | always | `cast` returns its value unchanged ✅[^typing]; the code form is allowed but checkers may treat it as a bare ignore ✅[^typing-directives]; `cast(int, "x")` returned `'x'` ✅[^lab] |
| `PY-Y12` | User ids, order ids and amounts all typed `int` | `UserId = NewType("UserId", int)` for values that must not be mixed | always | A `NewType` returns its argument unchanged at run time ✅[^typing]; `type(UserId(42))` was `int` ✅[^lab] |
| `PY-Y13` | Fluent methods returning the class by name; decorators typed `Callable[..., Any]` | `Self` (3.11) for methods returning their own class; `ParamSpec` (3.10) for decorators that keep the wrapped signature | min version 3.11 (`Self`), 3.10 (`ParamSpec`) | `Self` added in 3.11 ✅[^typing]; `ParamSpec` per PEP 612 ✅[^pep612] |

## Lookup notes
### `PY-Y1` Annotate the public interface
**Prefer:** `def load_orders(path: Path, *, limit: int | None = None) -> list[Order]:` · `TIMEOUT: Final = 30`
**Avoid:** `def load_orders(path, limit=None):` in a library; `count: int = 0` on every local
**Why:** callers, documentation tools and type checkers read the signature, not the body. The typing guide calls a library "type complete" when every public symbol's annotations refer to known types, and exempts private symbols ✅[^typing-libraries]. It also lets a few public symbols go unannotated because their type is obvious: constants assigned a simple literal (`MAX_TIMEOUT = 50`), enum members, type aliases, `self` and `cls`, the return type of `__init__`, and module metadata such as `__all__` and `__version__` ✅[^typing-libraries].

### `PY-Y2` Built-in generics and `|`
**Prefer:** `def f(x: str | None) -> dict[str, list[int]]:` · `from collections.abc import Iterable`
**Avoid:** `from typing import Dict, List, Optional` in code for 3.10 and later
**Why:** the best-practices guide asks for shorthand unions with `None` last and built-in generics ✅[^typing-bp]. The `typing` aliases are deprecated since 3.9 but issue no run-time warning and are not scheduled for removal ✅[^typing], so this is a readability rule, not an urgent migration. `list[int]` and `int | None` are real objects at run time: `isinstance(3, int | str)` was `True` ✅[^lab].

### `PY-Y3` Accept abstract, return concrete
**Prefer:** `def map_it(items: Iterable[str]) -> list[int]:`
**Avoid:** `def map_it(items: list[str]) -> Iterable[int]:` · `-> int | str` that forces every caller to test the type
**Why:** an abstract parameter type accepts more callers' data; a concrete return type gives callers every method of the real object ✅[^typing-bp]. Union return types push `isinstance()` checks onto every caller, which the guide advises against ✅[^typing-bp].
**Exceptions:** for the methods of protocols and abstract base classes the guide judges return types case by case ✅[^typing-bp]: a concrete type there binds every implementation to it.

### `PY-Y4` `object` before `Any`
**Prefer:** `def to_text(o: object) -> str: return str(o)` · `cb: Callable[[int], object]` when the callback's result is ignored
**Avoid:** `def to_text(o: Any) -> str:`
**Why:** `Any` turns checking off for everything the value touches; `object` accepts every value but lets you use only what every object supports, so mistakes stay visible ✅[^typing-bp].

### `PY-Y5` PEP 695 generics and the `type` statement
**Prefer:** `def first[T](items: list[T]) -> T:` · `type Json = dict[str, Json] | list[Json] | str | int | float | bool | None`
**Avoid:** `T = TypeVar("T")` at module level and `Json: TypeAlias = ...` in code that requires 3.12+
**Why:** PEP 695 (3.12) scopes type parameters to the function or class that declares them ✅[^pep695]. The `typing` documentation deprecates `TypeAlias` since 3.12 in favour of the `type` statement, which supports forward references natively ✅[^typing]: the lab's recursive `Json` alias worked without quotes ✅[^lab]. The typing guide's best-practices page still shows `TypeAlias` ✅[^typing-bp]; that advice still fits code that must run on 3.11 or older.

### `PY-Y6` Lazy annotations instead of the `__future__` import
**Prefer:** `def ship(order: Order) -> Receipt:` with `Order` defined later in the module · `if TYPE_CHECKING: from .billing import Invoice` for names needed only in annotations
**Avoid:** `from __future__ import annotations` in new code that requires 3.14 or later
**Why:** since 3.14 annotations are evaluated only on request, so forward references need no quotes; PEP 749 keeps the future import working for now and plans to deprecate it no sooner than the first release after 3.13 reaches its end of life ✅[^pep749]. In the lab, reading `ship.__annotations__` before the classes existed raised `NameError`, `annotationlib` returned forward references or strings on request, and after the classes were defined the same attribute returned real classes ✅[^lab]. A name imported only under `if TYPE_CHECKING:` never exists at run time, so whatever evaluates those annotations fails: in a re-run, `__annotations__`, `typing.get_type_hints()` and `inspect.signature()` raised `NameError` and `functools.singledispatch` registration by annotation raised `TypeError`, while `annotationlib.get_annotations(f, format=Format.FORWARDREF)` returned a `ForwardRef` and a dataclass with such a field was created normally ✅[^rerun]. Keep such imports for annotations that only a type checker reads. Mechanism: `python/typing/type-hints-and-generics.md`.
**Exceptions:** code that must also run on 3.13 or older still needs quotes or the future import.

### `PY-Y7` Annotations are not validation
**Prefer:** `if not isinstance(port, int) or not 0 < port < 65536: raise ValueError(f"bad port {port!r}")` where data enters the program, plus a type checker in CI
**Avoid:** trusting `def connect(port: int)` to reject a string from a configuration file
**Why:** the runtime does not enforce annotations; they are for tools ✅[^typing]. `double("ab")` returned `'abab'` despite `x: int` ✅[^lab].

### `PY-Y8` Exhaustive matches
**Prefer:** `match kind:` with one `case` per `Literal` value and `case _: assert_never(kind)`
**Avoid:** a trailing `case _: return None` that silently absorbs new values
**Why:** a checker reports the `assert_never` line when a new member is not handled, and at run time `assert_never` raises ✅[^typing]: `label("c")` raised `AssertionError: Expected code to be unreachable, but got: 'c'` ✅[^lab]. Narrowing rules: `python/typing/protocols-typeddict-and-narrowing.md`.

### `PY-Y9` `TypeIs` for narrowing helpers
**Prefer:** `def is_str_list(val: object) -> TypeIs[list[str]]:` returning `isinstance(val, list) and all(isinstance(x, str) for x in val)`, when `list[str]` is what the caller should see
**Avoid:** `TypeGuard` for ordinary subtype checks
**Why:** `TypeIs` (3.13, PEP 742) requires the narrowed type to be a subtype of the input and narrows both branches, while `TypeGuard` narrows only when it returns `True` and allows non-subtypes such as `list[object]` to `list[str]` ✅[^typing] ✅[^pep742]. The type inside `TypeIs` must be consistent with the parameter's type, or checkers report an error ✅[^typing]; because `list` is invariant, `list[str]` is not a subtype of `list[object]` ✅[^typing], so a `TypeIs[list[str]]` helper takes `object` (or a covariant type such as `Sequence[object]`). At run time both are ordinary functions that return `bool`: the lab's `TypeIs` helper ✅[^lab] and, in a re-run, a `TypeGuard[list[str]]` helper returned plain `True` and `False` ✅[^rerun].

### `PY-Y10` Mark overrides and constants
**Prefer:** `@override` above `def save(self) -> None:` · `RATE: Final = 0.2` · `registry: ClassVar[dict[str, type]] = {}`
**Avoid:** relying on reviewers to notice that a base-class method was renamed and its "override" now overrides nothing
**Why:** a checker flags an `@override` method that no longer overrides anything and a reassigned `Final` ✅[^typing]. Nothing is enforced at run time: `@override` only set `Child.save.__override__ = True`, and `RATE = 0.5` succeeded ✅[^lab].

### `PY-Y11` Few casts, precise ignores
**Prefer:** `if isinstance(x, str): …` (narrowing) · `value = cfg["port"]  # type: ignore[index]`
**Avoid:** `cast(str, x)` to silence a real error; a bare `# type: ignore`
**Why:** `cast` returns its value unchanged and checks nothing ✅[^typing], so a wrong cast hides a bug: `cast(int, "x")` returned `'x'` ✅[^lab]. The specification lets a checker honour or ignore the error code in `# type: ignore[code]`, so the code documents intent even where a checker treats it as a bare ignore ✅[^typing-directives].

### `PY-Y12` Distinct types for ids
**Prefer:** `UserId = NewType("UserId", int)` and `def load(uid: UserId)`
**Avoid:** `def transfer(src: int, dst: int, amount: int)` where any two arguments can be swapped unnoticed
**Why:** a `NewType` is a separate type to the checker, but calling it returns the argument unchanged ✅[^typing]: no wrapper object, and not much overhead beyond that of a regular function call ✅[^typing] (`type(UserId(42))` was `int`) ✅[^lab].

### `PY-Y13` `Self` and `ParamSpec`
**Prefer:** `def with_limit(self, n: int) -> Self:` · `def logged[**P, R](fn: Callable[P, R]) -> Callable[P, R]:` on 3.12 and later, where this type-parameter syntax arrived ✅[^pep695]; on 3.10 and 3.11, `P = ParamSpec("P")` and `R = TypeVar("R")` at module level
**Avoid:** `-> "QueryBuilder"` on a method subclasses inherit; `Callable[..., Any]` for a decorator
**Why:** `Self` (3.11) follows the subclass that calls the method ✅[^typing]; `ParamSpec` (PEP 612, 3.10) carries the wrapped function's parameters through a decorator so calls stay checked ✅[^pep612]. Pair it with `functools.wraps` (`python/best-practices/functions-and-api-design.md`).

## Takeaways
- Annotate every public function, method and attribute of a library; leave obvious locals to inference.
- Write `list[int]`, `X | None` and PEP 695 generics in code that requires 3.10 or 3.12+. [rule-candidate]
- Accept `Iterable`/`Mapping`/protocols; return concrete types; prefer `object` to `Any`. [rule-candidate]
- Never treat annotations as validation; validate untrusted data in code. [rule-candidate]
- End every `match` over a closed set with `assert_never`.
- Use `cast` and `# type: ignore[code]` rarely, always with the narrowest form.

## Verification status
- Verified: 68 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`), macOS 26.1 arm64 (Apple M2), 2026-12-01; script `probe_typing.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.5. No type checker was run. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Review re-run: CPython 3.15.2 in the `python:3.15.2-slim` container (linux arm64, `python -I`, no network), 2026-12-02. (1) `if TYPE_CHECKING: from decimal import Decimal` and `def f(x: Decimal) -> None`: `f.__annotations__`, `typing.get_type_hints(f)` and `inspect.signature(f)` raised `NameError: name 'Decimal' is not defined`; `annotationlib.get_annotations(f, format=Format.FORWARDREF)` returned `{'x': ForwardRef('Decimal', ...), 'return': None}`; `@dataclass class Price: amount: Decimal` was created and `Price(1)` worked; `@show.register def _(x: Decimal)` on a `singledispatch` function raised `TypeError: Invalid annotation for 'x'. ForwardRef('Decimal', ...) is an unresolved forward reference`. (2) `def is_str_list_tg(val: list[object]) -> TypeGuard[list[str]]` returned `True` for `["a", "b"]` and `False` for `["a", 1]`, both of type `bool`. No type checker was run. Rank 1 (primary measurement). Backs: Catalog `PY-Y6`; Lookup notes `PY-Y6`, `PY-Y9`. [^rerun]
- Native Windows lab: CPython 3.15.2 python.org default build (`python` NuGet package, `python -I`), Windows 11 Pro 10.0.26300 x64 native (Intel Core i7-10750H, Smart App Control off), 2026-12-02, two runs of `probe_typing.py`, each output compared line by line with the macOS output (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.5 and §4.12). Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Scope. [^lab-win-native]
- [typing — Support for type hints](https://docs.python.org/3/library/typing.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Y2`, `PY-Y5`, `PY-Y7`–`PY-Y13`. [^typing]
- [Typing Best Practices](https://typing.python.org/en/latest/reference/best_practices.html) — The Python Typing Team, living. Rank 1. Backs: Catalog `PY-Y2`–`PY-Y4`; Lookup notes `PY-Y5`. [^typing-bp]
- [Typing Python Libraries](https://typing.python.org/en/latest/guides/libraries.html) — The Python Typing Team, living. Rank 1. Backs: Catalog `PY-Y1` (type completeness). [^typing-libraries]
- [Type checker directives](https://typing.python.org/en/latest/spec/directives.html) — The Python Typing Team, living. Rank 1. Backs: Catalog `PY-Y11` (`# type: ignore[code]`). [^typing-directives]
- [PEP 695 – Type Parameter Syntax](https://peps.python.org/pep-0695/) — Eric Traut, 2022. Rank 1. Backs: Catalog `PY-Y5`; Lookup notes `PY-Y13` (3.12 syntax). [^pep695]
- [PEP 749 – Implementing PEP 649](https://peps.python.org/pep-0749/) — Jelle Zijlstra, 2024. Rank 1. Backs: Catalog `PY-Y6`. [^pep749]
- [PEP 742 – Narrowing types with TypeIs](https://peps.python.org/pep-0742/) — Jelle Zijlstra, 2024. Rank 1. Backs: Catalog `PY-Y9`. [^pep742]
- [PEP 612 – Parameter Specification Variables](https://peps.python.org/pep-0612/) — Mark Mendoza, 2019. Rank 1. Backs: Catalog `PY-Y13`. [^pep612]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.5).
- `python/typing/type-hints-and-generics.md` — how annotations, lazy evaluation and generics work.
- `python/typing/protocols-typeddict-and-narrowing.md` — protocols, `TypedDict` and narrowing in depth.
- `python/best-practices/functions-and-api-design.md` — the signatures these hints describe.

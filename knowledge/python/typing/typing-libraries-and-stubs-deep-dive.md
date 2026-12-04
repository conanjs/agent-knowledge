---
schema: deep-dive/v1
topic: python/typing
status: verified
last-verified: 2026-12-04
applies-to: ["CPython 3.15.2 (official python:3.15 image), mypy 2.4.1, pyright 1.1.414, lab of 2026-12-04", "typing.python.org guides, reference and specification, mypy 2.4.1 docs and pyright docs as served on 2026-12-04"]
last-updated: 2026-12-04
synthesized-into:
  - { path: python/typing/typing-libraries-and-stubs.md, on: 2026-12-04 }
tags: [python, typing, py-typed, pep-561, stubs, pyi, stub-only-package, overload, stubtest, verifytypes, mypy, pyright, type-completeness]
ranked-sources: true
---

# Shipping types from a Python library, measured: py.typed, stub packages, overloads and checks

## Summary
**TL;DR:** A type checker uses an installed library's inline annotations only if the package carries a `py.typed` marker; otherwise it needs a stub-only `<name>-stubs` package, which outranks the inline types ✅[^dist] ✅[^libs]. In the lab, mypy 2.4.1 refused a package without the marker (`import-untyped`, everything `Any`), while pyright 1.1.414 read its annotations and even inferred types from unannotated source ✅[^lab]. `stubtest` caught a stub whose parameter names differ from the runtime, and `pyright --verifytypes` scored a half-annotated package at 57.1% ✅[^lab].
**Use this when:** you publish a library and want its users' type checkers to see your types, write `.pyi` stubs or a `-stubs` package, add `@overload`s, or test that your annotations are complete and right.
**Depth:** the three ways to ship types and how checkers pick between them (the specification's resolution order and pyright's), `py.typed` placement and partial stubs, `.pyi` style rules, overload rules, the quality tools, and 13 lab scenarios on four hand-built wheels run with both checkers.

## 1. Mental model

A library's types are a label on a box. Checkers trust only labelled boxes: `py.typed` is the sticker that says "the annotations inside are meant for you" ✅[^libs]. A stub package is a separate, printed label for a box that has none, or a better one; when both exist, the separate label wins ✅[^dist]. mypy ignores unlabelled boxes; pyright looks inside anyway ✅[^lab].

```text
mylib/                 ← wheel contents (inline types)
  __init__.py
  py.typed             ← empty marker file, next to __init__.py
mylib-stubs/           ← a separate distribution (stub-only)
  __init__.pyi
```

## 2. Concept architecture

| Way to ship types | Where they live | Marker | Notes |
|---|---|---|---|
| Inline annotations | `.py` files of the package | `py.typed` required | Preferred: least effort, "always remains consistent with the implementation" ✅[^libs] |
| Stubs inside the package | `.pyi` next to `.py` | `py.typed` required | Checkers read only the `.pyi`; suits extension modules ✅[^libs] |
| Stub-only package | `<pkg>-stubs/` in a separate distribution | none needed, except `partial\n` for partial stubs | Develop types independently of the library ✅[^dist] ✅[^libs] ✅[^mypyinst] |
| typeshed | third-party stubs maintained by the community | — | Other stub distributions "SHOULD NOT" be named `types-*`, because typeshed's stub-only packages use that prefix by convention ✅[^dist]. Corrected on 2026-12-04: this row said the prefix is "reserved" for typeshed; the specification states a convention and a SHOULD NOT, not a reservation |

## 3. How it works

### 3.1 Resolution order (specification)

Type checkers should resolve an import in this order: stubs or source put first on the path by the user; user code; typeshed's standard-library stubs; stub packages, which "SHOULD supersede any installed inline package"; packages with `py.typed`; and last any third-party stubs the checker vendors ✅[^dist]. If a stub file exists for a module, the checker should not read the real module ✅[^dist].

Pyright's own order for installed packages is stub packages, then inline `.pyi`, then inline types in `py.typed` packages, then library `.py` code, which it uses when `useLibraryCodeForTypes` is on and from which it will "do its best to infer any missing type information" ✅[^pyright].

### 3.2 `py.typed`

The marker goes "inside the package, along with `__init__.py`" ✅[^libs], applies to every subpackage ✅[^dist], and for namespace packages belongs in the submodules ✅[^dist]. A stub-only package needs none; a partial one puts `partial\n` in a `py.typed`, and modules missing from it are then looked up in the inline package, or in third-party stubs the checker vendors ✅[^dist]. mypy looks for typed packages only in the Python environment it runs for; `--python-executable` points it at another ✅[^mypyinst].

### 3.3 What mypy does with an unmarked package

mypy reports "module is installed, but missing library stubs or py.typed marker" (error code `import-untyped`); the fixes are a stub package, `follow_untyped_imports` (analyse it as if it had `py.typed`, with poor quality), or `ignore_missing_imports` per module ✅[^mypyrun].

### 3.4 Stub file rules

Bodies are `...`; simple defaults may be literal, complex ones `...`; a `None` default is annotated `X | None` ✅[^stubs]. Private helpers start with `_`; `__all__` appears only if it exists at runtime, with the same contents ✅[^stubs]. Placeholders use `_typeshed.Incomplete`, not `Any`; `object` means "accepts anything" ✅[^stubs]. Every overload variant carries `@overload` and the implementation is omitted; no `__future__` imports and no quoted forward references ✅[^stubs]. Tools: `stubgen` (mypy), `pyright --createstub`, `stubtest` (mypy) to compare stubs with the runtime, and `flake8-pyi` ✅[^stubs].

### 3.5 Overloads

At least two `@overload` definitions; in a `.py` file they must be followed by exactly one implementation without `@overload`, which stubs, protocols and abstract methods may omit ✅[^overload]. The implementation must accept what each overload accepts and return something each overload's return type is assignable to ✅[^overload]. At a call site only the overloads are considered, filtered by argument count, then by types, with argument expansion, `*args` elimination and `Any` handling, and the first survivor wins ✅[^overload]. Calling a function that has only `@overload` definitions raises `NotImplementedError` ✅[^overload] ✅[^lab].

### 3.6 Type completeness and quality

A library is "type complete" when every public symbol's annotation refers to fully known types; private symbols are exempt, and simple literal constants, enum members, `self`, `cls` and `__init__`'s return may be left to inference ✅[^libs]. The quality reference lists `assert_type()` test files, `mypy --warn-unused-ignores` over lines marked `# type: ignore`, `reveal_type` with `mypy.api.run`, `pytest-mypy-plugins`, a `typing_tests/` directory, and `pyright --verifytypes` for completeness ✅[^quality].

## 4. Worked examples

All from `out/run1.txt` (Python 3.15.2, mypy 2.4.1, pyright 1.1.414) ✅[^lab].

### 4.1 The wheels (T01)

```text
built typedlib-1.0-py3-none-any.whl files: ['typedlib/__init__.py', 'typedlib/py.typed']
built nomarker-1.0-py3-none-any.whl files: ['nomarker/__init__.py']
built plainlib-1.0-py3-none-any.whl files: ['plainlib/__init__.py']
built plainlib_stubs-1.0-py3-none-any.whl files: ['plainlib-stubs/__init__.pyi']
```

### 4.2 mypy without stubs (T03)

```text
consumer.py:1: error: Skipping analyzing "nomarker": module is installed, but missing library stubs or py.typed marker  [import-untyped]
consumer.py:2: error: Skipping analyzing "plainlib": module is installed, but missing library stubs or py.typed marker  [import-untyped]
consumer.py:5: note: Revealed type is "int"
consumer.py:6: note: Revealed type is "str"
consumer.py:7: note: Revealed type is "Any"
consumer.py:8: note: Revealed type is "None"
consumer.py:9: note: Revealed type is "Any"
consumer.py:10: note: Revealed type is "Any"
consumer.py:11: error: No overload variant of "parse" matches argument type "float"  [call-overload]
```

`nomarker` holds the same annotated code as `typedlib`, yet `nomarker.parse("1")` was `Any` ✅[^lab].

### 4.3 pyright without stubs (T04)

```text
consumer.py:7:13 - information: Type of "untyped_helper(3)" is "Unknown"
consumer.py:9:13 - information: Type of "nomarker.parse("1")" is "int"
consumer.py:10:13 - information: Type of "plainlib.area(2, 3)" is "Literal[6]"
consumer.py:11:1 - error: No overloads for "parse" match the provided arguments (reportCallIssue)
```

Pyright used `nomarker`'s annotations without a marker and inferred `Literal[6]` from `plainlib`'s unannotated `width * height` ✅[^lab]. The two checkers therefore disagree about the same unmarked package.

### 4.4 With the stub package (T06, T07)

```text
consumer.py:10: note: Revealed type is "int"
consumer.py:12: error: Argument 1 to "area" has incompatible type "str"; expected "int"  [arg-type]
consumer.py:12:15 - error: Argument of type "Literal['a']" cannot be assigned to parameter "w" of type "int" in function "area"
```

Both checkers switched to the stub's `int`, and pyright named the stub's parameter `w`, not the runtime's `width` ✅[^lab].

### 4.5 stubtest (T08)

```text
error: plainlib.area is inconsistent, stub parameter "w" differs from runtime parameter "width"
error: plainlib.area is inconsistent, stub parameter "h" differs from runtime parameter "height"
Found 2 errors (checked 1 module)
```

### 4.6 Completeness (T09, T10)

```text
typedlib.untyped_helper
  …/typedlib/__init__.py:17:5 - error: Type annotation for parameter "x" is missing
  …/typedlib/__init__.py:17:5 - error: Type annotation for parameter "y" is missing
  …/typedlib/__init__.py:17:5 - error: Return type annotation is missing
typedlib.Point.label
  …/typedlib/__init__.py:25:14 - error: Type is missing type annotation and could be inferred differently by type checkers
Symbols exported by "typedlib": 7
  With known type: 4
  With ambiguous type: 2
  With unknown type: 1
Type completeness score: 57.1%
```

For `nomarker`, `--verifytypes` stopped at `error: No py.typed file found` and scored 0% ✅[^lab]. In the lab, `--verifytypes` was run with the virtual environment's `bin` first on `PATH` (`run.sh`), so that pyright found the installed packages ✅[^lab].

### 4.7 Annotation tests (T11, T12)

```text
typing_tests/test_parse.py:12: error: Unused "type: ignore" comment  [unused-ignore]
typing_tests/test_parse.py:12:15 - error: Unnecessary "# type: ignore" comment (reportUnnecessaryTypeIgnoreComment)
```

Both checkers passed the two `assert_type()` lines and the expected-failure line, and flagged the deliberately needless ignore ✅[^lab]. For pyright, `run.sh` wrote `"reportUnnecessaryTypeIgnoreComment": "error"` to `pyrightconfig.json` before T12 ✅[^lab]; the lab did not run T12 without it. Corrected on 2026-12-04: this sentence said pyright "needed" the setting, which the lab did not test.

### 4.8 Overloads at run time (T13)

```text
parse("7") -> 7 | parse(b"x") -> 'x'
get_overloads -> 2
calling a function that has only @overload definitions -> NotImplementedError You should not call an overloaded function. …
```

## 5. Reference & invariants

| Invariant | Source |
|---|---|
| Inline types count only with `py.typed` next to `__init__.py` | ✅[^libs] ✅[^dist] |
| A stub-only package is named `<pkg>-stubs` and needs no `py.typed` unless partial | ✅[^dist] ✅[^mypyinst] |
| Stub packages outrank inline types; the lab showed it only over an unmarked, unannotated package (pyright's `Literal[6]` became the stub's `int`, T04 and T07) | ✅[^dist] ✅[^pyright] ✅[^lab] |
| `.pyi` beats `.py` in the same package | ✅[^dist] ✅[^mypyinst] |
| Overloads: two or more, then one implementation in `.py`, none in `.pyi` | ✅[^overload] ✅[^stubs] |
| `stubtest` compares stubs with the runtime by introspection | ✅[^stubs] ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall | What happens | Source |
|---|---|---|
| Annotating a package but not shipping `py.typed` | mypy users get `import-untyped` and `Any`; pyright users get the types, so the bug hides from pyright-only authors | ✅[^mypyrun] ✅[^lab] |
| `py.typed` left out of the wheel | Same as no marker; the libraries guide does not say how to include it; the spec mentions setuptools' `package_data` | ✅[^libs] ✅[^dist] |
| Stub names that drift from the runtime | Checkers report the stub's names; `stubtest` finds the drift | ✅[^lab] ✅[^stubs] |
| `Any` for unknown types in stubs | The stub guide asks for `Incomplete` (a to-do) or `object` (accepts anything) instead | ✅[^stubs] |
| An unannotated public helper | `Any` in mypy, `Unknown` in pyright, and a lower completeness score | ✅[^lab] |
| An attribute set to `None` in `__init__` without a declaration | `--verifytypes` calls it ambiguous: "could be inferred differently by type checkers" | ✅[^lab] |
| Naming your stub distribution `types-<pkg>` | The specification says it "SHOULD NOT": typeshed's stub-only packages use that prefix by convention (Corrected on 2026-12-04: was "Reserved for typeshed") | ✅[^dist] |

## Verification status
- Verified: 65 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/typing-libraries-2026-12-04/` — four wheels built with `mkwheel.py`, `consumer/` files, `run.sh` T01 to T13, two runs on 2026-12-04 in the official `python:3.15` image (CPython 3.15.2) with mypy 2.4.1 and pyright 1.1.414; raw outputs in `out/`. Rank 1 (primary measurement). Backs: §1, §3.5, §4, §5, §6. [^lab]
- [Distributing type information](https://typing.python.org/en/latest/spec/distributing.html) — Python typing council, living (specification), retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.1, §3.2, §5, §6. [^dist]
- [Overloads](https://typing.python.org/en/latest/spec/overload.html) — Python typing council, living (specification), retrieved 2026-12-04. Rank 1. Backs: §3.5, §5. [^overload]
- [Typing Python Libraries](https://typing.python.org/en/latest/guides/libraries.html) — Python typing community, living, retrieved 2026-12-04. Rank 1. Backs: §1, §2, §3.2, §3.6, §5, §6. [^libs]
- [Writing and Maintaining Stub Files](https://typing.python.org/en/latest/guides/writing_stubs.html) — Python typing community, living, retrieved 2026-12-04. Rank 1. Backs: §3.4, §5, §6. [^stubs]
- [Testing and Ensuring Type Annotation Quality](https://typing.python.org/en/latest/reference/quality.html) — Python typing community, living, retrieved 2026-12-04. Rank 1. Backs: §3.6. [^quality]
- [Using installed packages](https://mypy.readthedocs.io/en/stable/installed_packages.html) — mypy project, living (2.4.1 docs), retrieved 2026-12-04. Rank 1. Backs: §2, §3.2, §5. [^mypyinst]
- [Running mypy and managing imports](https://mypy.readthedocs.io/en/stable/running_mypy.html) — mypy project, living (2.4.1 docs), retrieved 2026-12-04. Rank 1. Backs: §3.3, §6. [^mypyrun]
- [Import Resolution](https://github.com/microsoft/pyright/blob/main/docs/import-resolution.md) — pyright project (Microsoft), living, retrieved 2026-12-04. Rank 1. Backs: §3.1, §5. [^pyright]

## Related
- `python/typing/typing-libraries-and-stubs.md` — the how-to synthesized from this deep dive.
- `python/typing/protocols-typeddict-and-narrowing.md` — overloads and other typing features as language features.
- `python/modules-and-packaging/building-and-publishing-packages.md` — building and publishing wheels.

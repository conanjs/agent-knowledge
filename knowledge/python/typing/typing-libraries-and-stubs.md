---
schema: knowledge-doc/v1
type: how-to
topic: python/typing
status: verified
applies-to: ["any PEP 561-aware type checker; run with mypy 2.4.1 and pyright 1.1.414 on CPython 3.15.2"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [python/typing/typing-libraries-and-stubs-deep-dive.md]
tags: [python, typing, py-typed, pep-561, stubs, pyi, stub-only-package, overload, stubtest, verifytypes, mypy, pyright]
ranked-sources: true
---

# Ship type information from a Python library

## Summary
**TL;DR:** Annotate the code inline and put an empty `py.typed` file next to the package's `__init__.py`, inside the wheel; without it mypy treats the package as untyped ✅[^libs] ✅[^lab]. Use a separate `<pkg>-stubs` distribution only when you cannot annotate the code itself, and check stubs against the runtime with `stubtest` ✅[^dist] ✅[^stubs] ✅[^lab]. Test the annotations with `assert_type()` files, `--warn-unused-ignores` and `pyright --verifytypes` ✅[^quality] ✅[^lab].
**Use this when:** you publish a library and its users' type checkers report `import-untyped` or `Any` for it, you write stubs for an untyped or compiled package, or you want a check in CI that your public types are complete.
**Not this doc:** how checkers resolve imports in detail, and every lab output → `python/typing/typing-libraries-and-stubs-deep-dive.md`; overloads, protocols and narrowing as language features → `python/typing/protocols-typeddict-and-narrowing.md`; building and uploading wheels → `python/modules-and-packaging/building-and-publishing-packages.md`.

## Goal & prerequisites
**End state:** a wheel whose public API a user's mypy and pyright both see with your types, plus checks that fail when the annotations break.

**Needs:** a package with a regular `__init__.py` (namespace packages put `py.typed` in their submodules ✅[^dist]); a build backend that includes non-Python files in the wheel; mypy (which ships `stubtest`) and pyright in a test environment. The lab used CPython 3.15.2, mypy 2.4.1 and pyright 1.1.414 ✅[^lab].

## Steps
1. **Annotate inline.** Inline annotations are the preferred way: least effort, and they stay consistent with the code ✅[^libs]. Annotate every public function's parameters and return type, public class and instance variables, and non-literal constants (preferably `Final`); private names are exempt ✅[^libs].
2. **Add `py.typed`.** Create an empty `src/mylib/py.typed` next to `__init__.py` ✅[^libs]. It covers all subpackages ✅[^dist].
3. **Ship it in the wheel.** List it as package data (with setuptools, `package_data`) ✅[^dist], build, and look inside the wheel: the lab's typed wheel held `typedlib/__init__.py` and `typedlib/py.typed` ✅[^lab].
   ```sh
   python -m zipfile -l dist/mylib-1.0-py3-none-any.whl | grep py.typed
   ```
4. **Use `@overload` where the return type depends on the arguments.** Write two or more `@overload` signatures followed by exactly one implementation without `@overload`, which must accept everything each overload accepts ✅[^overload] ✅[^libs].
   ```python
   @overload
   def parse(raw: str) -> int: ...
   @overload
   def parse(raw: bytes) -> str: ...
   def parse(raw: str | bytes) -> int | str:
       return int(raw) if isinstance(raw, str) else raw.decode()
   ```
5. **Only if you cannot annotate the code** (a compiled module, a package you do not own): write `.pyi` stubs, next to the `.py` files in a `py.typed` package or in a separate distribution named `<pkg>-stubs` whose folder is `<pkg>-stubs/` ✅[^libs] ✅[^dist]. Stub bodies are `...`, overloads omit the implementation, `__all__` appears only if the runtime has it, and unknown types are `_typeshed.Incomplete`, not `Any` ✅[^stubs]. A stub package that covers only some modules puts `partial\n` in its `py.typed` ✅[^dist]. `stubgen -p mylib` (mypy) or `pyright --createstub mylib` give a first draft ✅[^stubs].
6. **Add annotation tests** in a `typing_tests/` directory: `assert_type()` for what must hold, and `# type: ignore[code]` on lines that must fail ✅[^quality].
   ```python
   from typing import assert_type
   from mylib import parse
   assert_type(parse("1"), int)
   assert_type(parse(b"1"), str)
   parse(3.0)  # type: ignore[call-overload]
   ```
7. **Run the checks in CI**, inside an environment where the built wheel is installed (mypy looks only in the environment it runs for, or the one `--python-executable` names ✅[^mypyinst]):
   ```sh
   mypy --warn-unused-ignores typing_tests
   pyright typing_tests            # with "reportUnnecessaryTypeIgnoreComment": "error" in pyrightconfig.json
   pyright --verifytypes mylib     # type completeness of the public API
   python -m mypy.stubtest mylib   # only when you ship .pyi stubs
   ```

## Verify
| Check | Expected result (lab output) |
|---|---|
| `reveal_type(mylib.parse("1"))` in a consumer, under mypy | `note: Revealed type is "int"`, and no `import-untyped` error for `mylib` ✅[^lab] |
| The same under pyright | `Type of "parse("1")" is "int"` ✅[^lab] |
| `mypy --warn-unused-ignores typing_tests` | Passes; in the lab a deliberately needless ignore printed `error: Unused "type: ignore" comment [unused-ignore]` ✅[^lab] |
| `pyright --verifytypes mylib` | `Type completeness score: 100%`; the lab's package with one unannotated function and one undeclared attribute scored `57.1%` ✅[^lab] |
| `python -m mypy.stubtest mylib` | Passes; in the lab a stub with renamed parameters printed `stub parameter "w" differs from runtime parameter "width"` ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Users' mypy: `Skipping analyzing "mylib": module is installed, but missing library stubs or py.typed marker [import-untyped]` | No `py.typed` in the installed package ✅[^mypyrun] ✅[^lab] | Steps 2 and 3; users can meanwhile set `follow_untyped_imports` or `ignore_missing_imports` for that module ✅[^mypyrun] |
| pyright shows your types but mypy says `Any` | pyright read the unmarked package's annotations anyway; mypy does not ✅[^lab] | Add `py.typed`; test with both checkers |
| Your inline types are ignored | An installed `<pkg>-stubs` package outranks inline types ✅[^dist]; the lab showed a stub package winning only over an unannotated package without `py.typed` ✅[^lab] | Fix or remove the stub package |
| Checker errors name parameters your code does not have | The stub's names differ from the runtime's; checkers report the stub's ✅[^lab] | Run `stubtest` and fix the `.pyi` ✅[^stubs] |
| `--verifytypes`: `error: No py.typed file found` | The installed package has no marker ✅[^lab]. Corrected on 2026-12-04: this cell also said "or pyright did not find the environment"; the lab ran only the no-marker case, so that cause is not shown | Add `py.typed`; run pyright from the environment the package is installed in (the lab put the virtual environment's `bin` first on `PATH`) ✅[^lab] |
| `--verifytypes`: "could be inferred differently by type checkers" | A public attribute without a declared type, such as `self.label = None` ✅[^lab] | Declare it, for example `self.label: str \| None = None` |
| `NotImplementedError: You should not call an overloaded function` | Overloads without an implementation in a `.py` file ✅[^overload] ✅[^lab] | Add the implementation after the overloads |

## Takeaways
- Ship `py.typed` inside every annotated package's wheel, and check the built wheel for it. [rule-candidate]
- Annotate inline; keep `.pyi` stubs for code you cannot annotate. [rule-candidate]
- Run `stubtest` in CI whenever you ship stubs. [rule-candidate]
- Test the public types with both mypy and pyright: they treat an unmarked package differently.
- Gate on `pyright --verifytypes` to keep the public API fully typed.

## Verification status
- Verified: 42 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- Lab: `research/python/typing-libraries-2026-12-04/` — four wheels (`typedlib` with `py.typed`, `nomarker` without, untyped `plainlib`, stub-only `plainlib-stubs`), a consumer and annotation tests, `run.sh` T01 to T13, two runs on 2026-12-04 in `python:3.15` (CPython 3.15.2) with mypy 2.4.1 and pyright 1.1.414; raw outputs in `out/`. Rank 1 (primary measurement). Backs: Summary, Goal & prerequisites, Steps, Verify, Troubleshooting. [^lab]
- [Distributing type information](https://typing.python.org/en/latest/spec/distributing.html) — Python typing council, living (specification), retrieved 2026-12-04. Rank 1. Backs: marker scope, stub packages, partial stubs, resolution order. [^dist]
- [Overloads](https://typing.python.org/en/latest/spec/overload.html) — Python typing council, living (specification), retrieved 2026-12-04. Rank 1. Backs: Step 4, Troubleshooting. [^overload]
- [Typing Python Libraries](https://typing.python.org/en/latest/guides/libraries.html) — Python typing community, living, retrieved 2026-12-04. Rank 1. Backs: Steps 1, 2, 4, 5. [^libs]
- [Writing and Maintaining Stub Files](https://typing.python.org/en/latest/guides/writing_stubs.html) — Python typing community, living, retrieved 2026-12-04. Rank 1. Backs: Step 5, stubtest. [^stubs]
- [Testing and Ensuring Type Annotation Quality](https://typing.python.org/en/latest/reference/quality.html) — Python typing community, living, retrieved 2026-12-04. Rank 1. Backs: Steps 6 and 7. [^quality]
- [Using installed packages](https://mypy.readthedocs.io/en/stable/installed_packages.html) — mypy project, living (2.4.1 docs), retrieved 2026-12-04. Rank 1. Backs: Step 7 (environment lookup). [^mypyinst]
- [Running mypy and managing imports](https://mypy.readthedocs.io/en/stable/running_mypy.html) — mypy project, living (2.4.1 docs), retrieved 2026-12-04. Rank 1. Backs: Troubleshooting (`import-untyped` and its options). [^mypyrun]
- `python/typing/typing-libraries-and-stubs-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a source of facts).

## Related
- `python/typing/typing-libraries-and-stubs-deep-dive.md` — resolution order, every lab scenario and its raw output.
- `python/typing/protocols-typeddict-and-narrowing.md` — overloads and other typing features.
- `python/modules-and-packaging/building-and-publishing-packages.md` — building and publishing the wheel.

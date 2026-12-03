---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), macOS 26.1 arm64, lab of 2026-12-01 and pip and venv re-run of 2026-12-02", "python:3.15.2-slim container (pip 26.2.2) for the pip and metadata rows, PY-D1 and PY-D9, and the re-run of 2026-12-02 for PY-D6, PY-D8 and PY-D10", "CPython 3.15.2 python.org build, Windows 11 x64 native (Smart App Control off), runs of 2026-12-02 and a re-check of 2026-12-03, for the Windows lines of PY-D1, PY-D8 and PY-D10", "Python 3.15 documentation, the Python Packaging User Guide, the setuptools documentation and PEPs 338, 366, 561, 668, 751 and 810 as served on 2026-12-01 and 2026-12-02"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, modules, packages, imports, src-layout, pyproject-toml, venv, pep-668, lock-files, pylock, pep-751, main-guard, python-m, circular-imports, importlib-resources, importlib-metadata, importtime, lazy-imports, pep-810, py-typed]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: modules, packaging and projects

## Summary
**TL;DR:** Thirteen practices for structuring a Python project so it imports, installs and starts the same way everywhere: one virtual environment per project, metadata in `pyproject.toml`, a `src/` layout for libraries, locked dependencies for applications and ranges for libraries, no work at import time, modules run with `-m`, import cycles broken by importing modules, package data read through `importlib.resources`, the version read from installed metadata, import time measured and deferred with 3.15's `lazy import`, no module named after a standard one, `py.typed` for typed libraries, and `__main__.py` for runnable packages. In the lab a flat layout imported the package from the working tree without installing it ✅[^lab], `import asyncio` added about 115 modules to the ones start-up loads anyway (116 natively on Windows ✅[^lab-win-native]), and `lazy import asyncio` deferred all of those until first use ✅[^lab] ✅[^rerun].
**Use this when:** you lay out a new project, add a command-line tool, ship data files or type information, or chase an `ImportError`, a circular import or slow start-up.
**Not this doc:** how `import`, `sys.path`, packages and 3.15 lazy imports work → `python/modules-and-packaging/modules-packages-and-imports.md`; how virtual environments, wheels, specifiers and lock files work → `python/modules-and-packaging/virtual-environments-and-packaging.md`; the PEP 8 (Python Enhancement Proposal 8) rules for laying out `import` lines → `python/best-practices/idioms-and-style.md`.

## Scope
Practices `PY-D1` to `PY-D13`, run in CPython 3.15.2 on 2026-12-01 (the rows that need pip, `PY-D1` and `PY-D9`, in the `python:3.15.2-slim` container, because on the lab host `python3.15 -m venv` cannot bootstrap pip into a new environment ✅[^rerun]); scripts and outputs are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.10 ✅[^lab]. The probes also ran natively on Windows 11 x64 with the python.org build on 2026-12-02, twice, including the pip rows, because that build's `venv` bootstraps pip; three rows printed Windows-specific lines (`PY-D1`, `PY-D8`, `PY-D10`, deep dive §4.12) ✅[^lab-win-native]. The `import asyncio` time was measured once on a loaded machine; use it as a count of modules, not as a timing. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Virtual environment | A folder with its own `site-packages` that one project installs into | A separate toolbox per job, so one job's tools never mix with another's |
| `src` layout | The import package lives in `src/<name>/` instead of at the project root | Keeping the cake in its tin until it is served, so nobody tastes the raw batter by mistake |
| Lock file | A file recording the exact version (and hash) of every installed dependency | A shopping receipt, as opposed to a shopping list |
| Import-time side effect | Work done by a module's top-level code when it is first imported | A doorbell that also turns on the oven |
| Package data | Non-code files shipped inside a package (templates, JSON (JavaScript Object Notation) defaults) | The manual packed in the product's box |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-D1` | `pip install` into the system or Homebrew interpreter; one environment shared by several projects | One virtual environment per project; run tools as `python -m pip`, `python -m venv` with the interpreter you mean | always | PEP 668 marks distribution-managed interpreters so installers refuse to change them ✅[^pep668]; the Packaging Guide installs with `-m pip` inside a venv ✅[^pypug-venv]; in the container, `-m pip` from a new venv was the venv's own pip ✅[^lab-container], and natively on Windows too, with the interpreter in `Scripts\python.exe` ✅[^lab-win-native] |
| `PY-D2` | `setup.py` with metadata in code; no stated minimum Python | `pyproject.toml` with `[build-system]` and `[project]`, including `requires-python` | always | The guide's `pyproject.toml` layout ✅[^pypug-pyproject] |
| `PY-D3` | A library's package at the repository root next to its tests | `src/<package>/`, so tests run against the installed package | library code | The guide: the src layout prevents accidental use of the in-development copy ✅[^pypug-src]; the flat layout imported `shop` from the working tree, the src layout raised `ModuleNotFoundError` ✅[^lab] |
| `PY-D4` | An application deployed from unpinned ranges; a library that pins exact versions | Applications: lock exact versions and hashes (`pylock.toml`, PEP 751, or hashed requirements); libraries: declare compatible ranges | always | Library requirements are abstract, requirements files concrete ✅[^pypug-requires]; PEP 751 defines a lock file format for reproducible installs ✅[^pep751] |
| `PY-D5` | Database connections, logging set-up or argument parsing at module level | At top level, only definitions and cheap set-up (constants, decorators, registrations); no I/O, argument parsing or irreversible work, which goes in `main()` under `if __name__ == "__main__":`; command-line tools through `[project.scripts]` | always | The idiom per the `__main__` docs ✅[^main]; importing `report` printed "connecting to the database...", the guarded module ran nothing ✅[^lab] |
| `PY-D6` | `python pkg/tool.py` for a module inside a package; `sys.path.insert(0, "..")` | `python -m pkg.tool` from the project root (or an installed entry point) | always | `-m` runs a module found on `sys.path` as `__main__` ✅[^cmdline]; the file form failed with "attempted relative import with no known parent package", `-m` worked ✅[^lab] |
| `PY-D7` | `from a import X` in `b` and `from b import Y` in `a` | Move shared code to a third module, import modules instead of names (`import a` … `a.X` at call time), or import inside the function | always | The from-import cycle failed with "partially initialized module"; module imports with late attribute access worked ✅[^lab] |
| `PY-D8` | `open(os.path.join(os.path.dirname(__file__), "defaults.json"))` | `importlib.resources.files("shop") / "defaults.json"`, naming the package (`__package__` is deprecated and scheduled for removal ✅[^whatsnew315]) | library code | `files()` returns a traversable container of a package's resources ✅[^resources]; it read the file from a zip where the `__file__` path raised `NotADirectoryError` ✅[^lab] (`FileNotFoundError` natively on Windows ✅[^lab-win-native]); in a re-run `files("shop")`, `files(__package__)` and `files()` all read a package's `defaults.json` ✅[^rerun] |
| `PY-D9` | A version string kept in `__init__.py` and in `pyproject.toml` | Keep it in `pyproject.toml`; read it at run time with `importlib.metadata.version("dist-name")` | library code | The function returns an installed distribution's version ✅[^metadata]; `version("pip")` returned `26.2.2`, an unknown name raised `PackageNotFoundError` ✅[^lab-container] |
| `PY-D10` | A command-line tool that imports heavy modules it rarely uses | Measure with `-X importtime`; defer rarely used modules with `lazy import` (3.15) or an import inside the function | startup | `-X importtime` shows cumulative and self time per import ✅[^cmdline]; PEP 810 adds `lazy import` ✅[^pep810]; `import asyncio` added about 115 modules (its 146 `-X importtime` lines also include the 25 that start-up prints anyway and lines for Windows-only modules that were never loaded, such as `nt` and `msvcrt`), and `lazy import asyncio` loaded none of them until used ✅[^lab] ✅[^rerun]; natively on Windows `import asyncio` added 116 modules and printed 148 `-X importtime` lines ✅[^lab-win-native] |
| `PY-D11` | Top-level local modules named `json.py`, `random.py`, `email.py`, `test.py` | Never give a top-level module or package (one that sits in a folder on `sys.path`) the name of a standard-library module; inside your own package (`shop/json.py`) the name is safe | always | `-c`, `-m` and scripts put a folder before the standard library on `sys.path` ✅[^cmdline]; `python -c 'import json'` imported a local `json.py`, `-I` did not ✅[^lab] |
| `PY-D12` | A typed library that users' type checkers treat as untyped | Ship an empty `py.typed` file inside the package | library code | PEP 561 defines the `py.typed` marker ✅[^pep561] |
| `PY-D13` | A package that users can only run through a deep path | Add `__main__.py`, so `python -m package` runs it | always | A package's `__main__.py` runs under `-m` ✅[^main]; `python -m exporter --dry-run` ran it with its arguments ✅[^lab] |

## Lookup notes
### `PY-D1` One environment per project
**Prefer:** `python3.15 -m venv .venv` · `.venv/bin/python -m pip install -e .` · on Windows `python -m venv .venv` · `.venv\Scripts\python.exe -m pip install -e .`
**Avoid:** `pip install` (which `pip`?) · `sudo pip install` · `--break-system-packages`
**Why:** `python -m pip` installs into exactly the interpreter you named, and the Packaging Guide's steps install with `-m pip` inside a virtual environment ✅[^pypug-venv]. In the container, the new environment's interpreter reported `sys.prefix != sys.base_prefix`, and its `-m pip` was pip 26.2.2 installed inside the environment ✅[^lab-container]. On Windows, `venv` puts the environment's interpreter in `Scripts` instead of `bin` ✅[^venv]; natively on Windows 11 the python.org build printed the container's lines: the environment's `Scripts\python.exe` reported `sys.prefix != sys.base_prefix`, and pip 26.2.2 ran from inside it ✅[^lab-win-native]. On this knowledge base's lab host the Homebrew `python3.15` runs its own pip, but `python3.15 -m venv` fails at its `ensurepip` step because `pyexpat` does not load ✅[^rerun]; there, create environments with `python3.15 -m venv --without-pip .venv` or work in the container (`python/python-lab-setup.md`). PEP 668 lets a distribution mark its interpreter as externally managed so that installers refuse to change it ✅[^pep668]; the lab's Homebrew interpreter has that marker (`python/python-lab-setup.md`). How environments work: `python/modules-and-packaging/virtual-environments-and-packaging.md`.

### `PY-D2` `pyproject.toml` with `requires-python`
**Prefer:** `[build-system]` naming the backend, and `[project]` with `name`, `version` (or `dynamic`), `requires-python = ">=3.12"`, `dependencies` and `scripts`
**Avoid:** metadata computed in `setup.py`; leaving `requires-python` unset
**Why:** `pyproject.toml` is the standard place for build requirements and project metadata ✅[^pypug-pyproject]; `requires-python` stops installers from installing the project on interpreters it cannot run on.

### `PY-D3` `src` layout for libraries
**Prefer:** `src/shop/__init__.py`, `tests/`, `pyproject.toml` at the root; `pip install -e .` while developing, and a regular `pip install .` (or the built wheel) for the test run in continuous integration
**Avoid:** `shop/` next to `tests/` at the root of a library
**Why:** the interpreter puts the current folder first on the import path, so a flat layout imports the working copy even when the project is not installed, hiding packaging mistakes such as files left out of the distribution ✅[^pypug-src]. In the lab `import shop` succeeded from the flat project's root without any installation and failed from the src project's root ✅[^lab]. The guide uses an editable installation for development and a regular installation for testing ✅[^pypug-src]; setuptools adds that an editable install loads the code from the project folder, may expose files a regular install would not, and is not a perfect replacement for a regular install in a test environment ✅[^setuptools-dev].
**Exceptions:** applications and scripts that are never installed can stay flat.

### `PY-D4` Lock applications, range libraries
**Prefer:** for an application, a lock file with exact versions and hashes (`pylock.toml`, or `pip install --require-hashes -r requirements.txt`); for a library, `dependencies = ["somelib>=2.3,<3"]`
**Avoid:** deploying an application from `>=` ranges; pinning `==` in a library, which over-constrains every application that installs it: two libraries pinning different versions of a shared dependency cannot be installed together, and users cannot take a fixed release without a new release of yours
**Why:** library requirements are abstract (names and ranges), while requirements files and lock files are concrete installs ✅[^pypug-requires]; PEP 751 defines `pylock.toml` for reproducible installs ✅[^pep751]. Hashes also stop a replaced package from being installed silently.

### `PY-D5` No work at import time
**Prefer:** `def main() -> int: …` and `if __name__ == "__main__": sys.exit(main())`; `[project.scripts] report = "report.cli:main"`
**Avoid:** connecting, reading configuration, parsing `sys.argv` or other irreversible work at module level; constants, decorators and registrations at top level are fine
**Why:** a module's top level runs on its first import, from any importer, including test discovery and documentation tools: importing `report` printed "connecting to the database..." ✅[^lab]. The `__name__ == "__main__"` check is the documented way to run code only when the file is executed directly ✅[^main]. Exit codes: `python/best-practices/errors-and-exceptions.md`.

### `PY-D6` Run package modules with `-m`
**Prefer:** `python -m billing.invoice` from the project root
**Avoid:** `python billing/invoice.py`; `sys.path.insert(0, os.path.dirname(__file__) + "/..")`
**Why:** run as a file, the module has no parent package, so relative imports fail: "attempted relative import with no known parent package" ✅[^lab]. `-m` finds the module on `sys.path` and runs it as `__main__` ✅[^cmdline] (PEP 338) ✅[^pep338]; since Python 2.6 it also records the module's package, which is what lets its relative imports work (PEP 366's `__package__`) ✅[^pep366]; current versions read the package from `__spec__.parent` and use `__package__` only as a deprecated fallback ✅[^datamodel], and in a re-run under `-m` both were `'shop'` and a relative import worked ✅[^rerun]. Path hacks make imports depend on the current folder.

### `PY-D7` Break import cycles
**Prefer:** moving the shared constants to `common.py`; `import customers` and `customers.DEFAULT_TIER` inside functions; a function-level import as a last resort
**Avoid:** `from customers import DEFAULT_TIER` in `orders` while `customers` imports `orders`
**Why:** the second module runs while the first is still half-initialized, so a name the first has not defined yet does not exist: `ImportError: cannot import name 'DEFAULT_STATUS' from partially initialized module 'orders'` ✅[^lab]. Importing the module object and reading attributes later avoids needing the name during start-up; the module-import version printed `basic new` ✅[^lab]. Mechanism: `python/modules-and-packaging/modules-packages-and-imports.md`.

### `PY-D8` Package data through `importlib.resources`
**Prefer:** `(importlib.resources.files("shop") / "defaults.json").read_text(encoding="utf-8")`
**Avoid:** paths built from `__file__`
**Why:** a package is not always a folder on disk; it may be inside a zip or another loader's storage. `files()` returns a traversable view of the package's resources whatever the storage ✅[^resources]: it read `defaults.json` from a zip in the lab, where the `__file__`-based path raised `NotADirectoryError` ✅[^lab]; natively on Windows the same path raised `FileNotFoundError` instead, and `files()` still read the file ✅[^lab-win-native]. Code that catches one of the two errors around a `__file__` path therefore behaves differently per platform.

### `PY-D9` One version, read from metadata
**Prefer:** `version = "1.4.0"` in `pyproject.toml` and `importlib.metadata.version("shop")` where the program reports it
**Avoid:** `__version__ = "1.4.0"` maintained by hand next to the metadata
**Why:** the installed distribution's metadata is the single source; `importlib.metadata.version()` reads it ✅[^metadata]. In the container `version("pip")` returned `26.2.2` and an unknown name raised `PackageNotFoundError` ✅[^lab-container], so handle that exception when running from an uninstalled checkout.

### `PY-D10` Measure and defer imports
**Prefer:** `python3.15 -X importtime -c "import mytool"` to find the slow imports; `lazy import asyncio` (3.15) for a module only one subcommand needs
**Avoid:** importing every optional dependency at the top of a command-line tool
**Why:** `-X importtime` prints cumulative and self time for each import ✅[^cmdline]. PEP 810 makes `lazy import` load the module only when the name is first used ✅[^pep810]: `import asyncio` pulled in about 115 modules (its `-X importtime` output had 146 module lines, which also include the 25 that start-up prints anyway and lines for Windows-only modules that were never loaded, such as `nt` and `msvcrt`), and with `lazy import asyncio` none of the 115 were loaded until the `--serve` path used it ✅[^lab] ✅[^rerun]. Natively on Windows `import asyncio` added 116 modules, and its 148 `-X importtime` lines name the Windows modules it loads (`_overlapped`, `_winapi`, `msvcrt`, `asyncio.windows_events`) and also have lines for POSIX-only modules that Windows does not have (`posix`, `pwd`, `grp`, `fcntl`) ✅[^lab-win-native]: count the modules on the platform the tool runs on. How lazy imports work, and their limits: `python/modules-and-packaging/modules-packages-and-imports.md`.
**Exceptions:** long-running services gain little; import errors also move from start-up to first use.

### `PY-D11` Do not shadow standard modules
**Prefer:** project-specific names (`shop_json.py`, `test_orders.py`)
**Avoid:** `json.py`, `random.py`, `email.py`, `logging.py` as scripts or top-level modules in folders that end up first on `sys.path`
**Why:** `python -c`, `python -m` and `python script.py` put the current or script folder before the standard library on `sys.path` ✅[^cmdline]; in the lab `python -c 'import json'` in a folder containing `json.py` imported the local file (`hasattr(json, 'dumps')` was `False`), while `-I` imported the real one ✅[^lab]. A module inside your own package, such as `shop/json.py`, is imported as `shop.json` and does not shadow the top-level `json`; and `-I` or `-P` stop Python from adding the script's folder in the first place (`python/best-practices/security.md`). The security side: `python/best-practices/security.md`.

### `PY-D12` Ship `py.typed`
**Prefer:** an empty `src/shop/py.typed`, included in the package data
**Avoid:** publishing inline annotations without the marker
**Why:** PEP 561 makes type checkers use a package's inline annotations only when the package carries a `py.typed` marker, which applies to all its subpackages ✅[^pep561]. What to annotate: `python/best-practices/type-hints.md`.

### `PY-D13` Runnable packages
**Prefer:** `exporter/__main__.py` containing `from .cli import main; raise SystemExit(main())`
**Avoid:** documenting `python path/to/exporter/cli.py`
**Why:** `python -m package` executes the package's `__main__.py` ✅[^main]; the lab's `python -m exporter --dry-run` ran it and received the argument ✅[^lab].

## Takeaways
- One virtual environment per project; install with `python -m pip`. [rule-candidate]
- Use a `src/` layout for libraries, and test the installed package.
- Lock exact versions with hashes for applications; declare ranges for libraries. [rule-candidate]
- No work at import time: top level defines, `main()` acts. [rule-candidate]
- Run package modules with `python -m`; never edit `sys.path` to make imports work. [rule-candidate]
- Read package data with `importlib.resources` and the version with `importlib.metadata`.

## Verification status
- Verified: 76 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`; child interpreters with the flags in the script), macOS 26.1 arm64 (Apple M2), 2026-12-01; script `probe_projects.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.10. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Lab container: `python:3.15.2-slim` (CPython 3.15.2, pip 26.2.2), `--network none`, 2026-12-01; script `probe_projects_container.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.10. Rank 1 (primary measurement). Backs: Scope, Catalog `PY-D1`, `PY-D9`; Lookup notes `PY-D1`, `PY-D9`. [^lab-container]
- Re-run: `python:3.15.2-slim` (CPython 3.15.2), `--network none`, 2026-12-02: `python -I -X importtime -c pass` printed 25 module lines and `-c 'import asyncio'` 146, whose 121 lines after the start-up ones named `nt` and `_winapi` twice each and `msvcrt`, none of them loaded; `import sys; a = set(sys.modules); import asyncio` grew `sys.modules` by 115 (114 with an empty environment, where start-up already imports `pwd`); a script with `lazy import asyncio` added no modules before first use and 116 after it; in a package `shop` with `defaults.json`, `importlib.resources.files("shop")`, `files(__package__)` and `files()` all read the file, and in `python -m shop.tool` both `__package__` and `__spec__.parent` were `'shop'` and `from .helper import X` worked. On the lab host (macOS 26.1 arm64, Apple M2, Homebrew CPython 3.15.2), 2026-12-02: `import pyexpat` failed, `python3.15 -I -m pip list` listed pip 26.2.2, and `python3.15 -I -m venv` failed at its `ensurepip` step. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog `PY-D8`, `PY-D10`; Lookup notes `PY-D1`, `PY-D6`, `PY-D10`. [^rerun]
- Native Windows lab: CPython 3.15.2 python.org default build (`python` NuGet package, `python -I`), Windows 11 Pro 10.0.26300 x64 native (Intel Core i7-10750H, Smart App Control off), 2026-12-02, two runs of `probe_projects.py` and `probe_projects_container.py`, compared line by line with the macOS and container output (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.12): the `__file__` path inside the zip raised `FileNotFoundError`; `import asyncio` printed 148 `-X importtime` lines; the new environment's interpreter reported `sys.prefix != sys.base_prefix` and ran pip 26.2.2 from inside it. Re-check on 2026-12-03 with the same interpreter (`3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]`): `python -I -c "import sys; a = set(sys.modules); import asyncio; print(len(set(sys.modules) - a))"` printed 116, and `python -I -X importtime -c "import asyncio"` printed 148 module lines after its header, among them `nt`, `_winapi`, `msvcrt`, `_overlapped`, `asyncio.windows_events` and `posix`, `pwd`, `grp`, `fcntl`. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Summary, Scope, Catalog `PY-D1`, `PY-D8`, `PY-D10`; Lookup notes `PY-D1`, `PY-D8`, `PY-D10`. [^lab-win-native]
- [PEP 668 – Marking Python base environments as "externally managed"](https://peps.python.org/pep-0668/) — Geoffrey Thomas, Matthias Klose, Filipe Laíns, Donald Stufft, Tzu-ping Chung, Stefano Rivera, Elana Hashman, Pradyun Gedam, 2021. Rank 1. Backs: Catalog `PY-D1`. [^pep668]
- [Install packages in a virtual environment using pip and venv](https://packaging.python.org/en/latest/guides/installing-using-pip-and-virtual-environments/) — Python Packaging Authority, living. Rank 1. Backs: Catalog `PY-D1`. [^pypug-venv]
- [venv — Creation of virtual environments](https://docs.python.org/3/library/venv.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-D1` (the environment's executables go in `bin`, or `Scripts` on Windows; read in the 3.15.2 source's `Doc/library/venv.rst` on 2026-12-03). [^venv]
- [Writing your pyproject.toml](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/) — Python Packaging Authority, living. Rank 1. Backs: Catalog `PY-D2`. [^pypug-pyproject]
- [src layout vs flat layout](https://packaging.python.org/en/latest/discussions/src-layout-vs-flat-layout/) — Python Packaging Authority, living. Rank 1. Backs: Catalog `PY-D3`. [^pypug-src]
- [Development Mode (a.k.a. "Editable Installs")](https://setuptools.pypa.io/en/latest/userguide/development_mode.html) — setuptools project, living. Rank 1. Backs: Lookup notes `PY-D3` (editable installs load the project folder, may expose files a regular install would not, and are not a perfect replacement for regular installs in testing). [^setuptools-dev]
- [install_requires vs requirements files](https://packaging.python.org/en/latest/discussions/install-requires-vs-requirements/) — Python Packaging Authority, living. Rank 1. Backs: Catalog `PY-D4`. [^pypug-requires]
- [PEP 751 – A file format to record Python dependencies for installation reproducibility](https://peps.python.org/pep-0751/) — Brett Cannon, 2024. Rank 1. Backs: Catalog `PY-D4`. [^pep751]
- [__main__ — Top-level code environment](https://docs.python.org/3/library/__main__.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-D5`, `PY-D13`. [^main]
- [1. Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-D6`, `PY-D10`, `PY-D11`. [^cmdline]
- [PEP 338 – Executing modules as scripts](https://peps.python.org/pep-0338/) — Alyssa Coghlan, 2004. Rank 1. Backs: Lookup notes `PY-D6`. [^pep338]
- [PEP 366 – Main module explicit relative imports](https://peps.python.org/pep-0366/) — Alyssa Coghlan, 2007. Rank 1. Backs: Lookup notes `PY-D6` (the package recorded under `-m`). [^pep366]
- [3. Data model](https://docs.python.org/3/reference/datamodel.html#module.__package__) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-D6` (`__spec__.parent` first, `__package__` a deprecated fallback). [^datamodel]
- [importlib.resources – Package resource reading, opening and access](https://docs.python.org/3/library/importlib.resources.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-D8`. [^resources]
- [importlib.metadata – Accessing package metadata](https://docs.python.org/3/library/importlib.metadata.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-D9`. [^metadata]
- [What’s New In Python 3.15](https://docs.python.org/3/whatsnew/3.15.html) — Python Software Foundation, 2026. Rank 1. Backs: Catalog `PY-D8` (`__package__` deprecated and scheduled for removal). [^whatsnew315]
- [PEP 810 – Explicit lazy imports](https://peps.python.org/pep-0810/) — Pablo Galindo Salgado, Germán Méndez Bravo, Thomas Wouters, Dino Viehland, Brittany Reynoso, Noah Kim, Tim Stumbaugh, 2025. Rank 1. Backs: Catalog `PY-D10`. [^pep810]
- [PEP 561 – Distributing and Packaging Type Information](https://peps.python.org/pep-0561/) — Emma Harper Smith, 2017. Rank 1. Backs: Catalog `PY-D12`. [^pep561]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.10).
- `python/modules-and-packaging/modules-packages-and-imports.md` — how imports, packages and lazy imports work.
- `python/modules-and-packaging/virtual-environments-and-packaging.md` — environments, wheels, specifiers and lock files.
- `python/best-practices/testing-logging-and-debugging.md` — running the project's tests and diagnosing it.

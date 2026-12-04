---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), lab of 2026-12-01 on macOS 26.1 arm64", "CPython 3.15.2 in the python:3.15.2-slim container (linux arm64), re-run of 2026-12-02", "CPython 3.15.2 python.org default build, Windows 11 x64 native (Smart App Control off), two runs of 2026-12-02 that printed the macOS lines", "Python 3.15 documentation, PEP 8, PEP 654 and PEP 765 as served on 2026-12-01"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, exceptions, try-except, bare-except, exception-chaining, raise-from, assert, finally, pep-765, contextlib-suppress, add-note, exceptiongroup, except-star, sys-exit, cancellederror, warnings]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: errors and exceptions

## Summary
**TL;DR:** Thirteen practices for raising, catching and reporting errors: catch the narrowest exception around the one statement that can fail, never use a bare `except`, chain with `raise … from err`, give each package one base exception class, keep `assert` for internal invariants, never `return` from `finally`, ignore errors only through `contextlib.suppress`, add context with `add_note`, handle concurrent failures with `except*`, exit with a deliberate status, let `CancelledError` propagate unless you also call `uncancel()`, do not keep exception objects alive, and warn with a `stacklevel`. In the lab a broad `try` turned a typo into a silent fallback value, `-O` removed an `assert` and let a −50 balance through, and a coroutine that caught `CancelledError` made `asyncio.timeout()` return a result instead of raising ✅[^lab].
**Use this when:** you write `try`/`except`, design exception classes for a package, decide how a program exits, or review error handling.
**Not this doc:** how `try`, chaining and exception groups work → `python/errors-and-resources/exceptions-and-exception-groups.md`; language-neutral error design → `error-handling/handle-errors-once.md` and `error-handling/library-vs-application-errors.md`; the speed cost of raising → `python/best-practices/performance.md`; deprecation warnings for an application programming interface (API) → `python/best-practices/functions-and-api-design.md`; logging the error → `python/best-practices/testing-logging-and-debugging.md`.

## Scope
Practices `PY-E1` to `PY-E13`, run in CPython 3.15.2 on 2026-12-01; the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.4 ✅[^lab]. On 2026-12-02 the script also ran natively on Windows 11 x64 with the python.org build, twice, and printed the macOS lines apart from the version line, file paths and object addresses (deep dive §4.12) ✅[^lab-win-native]. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Bare `except` | `except:` with no class, which catches everything, including requests to stop the program | A net that catches the fish and also the fisherman's hand |
| Exception chaining | Recording the original error as the cause of a new one (`raise New(...) from err`) | A forwarded email that keeps the original message underneath |
| Exception group | One exception that carries several, raised when concurrent tasks fail together; `except*` handles each kind | A delivery report listing every parcel that failed, by reason |
| Boundary | The outermost place that owns a unit of work: `main()`, one request handler, a thread's or task's entry function | The front desk that answers to the customer, whatever happened in the back office |
| Exit status | The number a process returns to the shell: 0 for success, nonzero for failure | A light at the exit door: green or red |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-E1` | `try:` around many lines with `except Exception:` returning a default | Catch the narrowest class, around only the statement that can raise it | always | PEP 8 (Python Enhancement Proposal 8, the style guide) asks for a minimal `try` clause ✅[^pep8]; the broad version returned 8080 for the valid input "80", hiding a typo, the narrow one raised `AttributeError` ✅[^lab] |
| `PY-E2` | `except:` or `except BaseException:` that does not re-raise; `except Exception: pass` deep in a library | No bare `except`; `except Exception` only at a boundary, where it logs the traceback and decides what to do | always | A bare `except` also catches `SystemExit` and `KeyboardInterrupt` ✅[^pep8], which derive from `BaseException` so that `except Exception` misses them ✅[^exceptions]; the lab caught both only with the bare form ✅[^lab] |
| `PY-E3` | `except ValueError: raise ConfigError("bad")` (implicit chaining); `raise e` to re-raise | Re-raise with a bare `raise`; translate with `raise New(...) from err`; hide the cause only on purpose with `from None` | always | Chaining and `from None` per the tutorial ✅[^tut-errors]; the three forms printed "direct cause", "During handling …" and no header ✅[^lab] |
| `PY-E4` | Every error raised as `Exception` or `ValueError`; a package's own errors with no common base | One base class per package (`class StoreError(Exception)`), specific subclasses named `…Error`, messages carrying the bad value with `!r` | library code | PEP 8: derive from `Exception`, name with `Error` ✅[^pep8]; most exceptions end in "Error" ✅[^tut-errors]; one `except StoreError` caught both subclasses ✅[^lab] |
| `PY-E5` | `assert user.is_admin`; `assert amount <= balance` on input | `if not …: raise …` for validation and permissions; `assert` only for "cannot happen" invariants | always | No code is emitted for `assert` when optimization is requested ✅[^simple-stmts]; under `-O` the withdrawal returned −50 ✅[^lab] |
| `PY-E6` | `return`, `break` or `continue` inside `finally` | Move the statement after the `try`; let `finally` only clean up | always | Since 3.14 the compiler warns ✅[^compound] (PEP 765) ✅[^pep765]; the lab got `SyntaxWarning: 'return' in a 'finally' block`, and the `ValueError` vanished ✅[^lab] |
| `PY-E7` | `try: os.remove(p)` / `except FileNotFoundError: pass` | `with contextlib.suppress(FileNotFoundError): os.remove(p)` | always | `suppress` ignores exactly the listed exceptions ✅[^contextlib]; the lab continued after a missing file ✅[^lab] |
| `PY-E8` | Catching and raising a new exception only to add context ("while reading row 17") | `err.add_note("…")`, then a bare `raise` | min version 3.11 | `add_note` added in 3.11; notes print after the message ✅[^exceptions]; the traceback ended with the note, type unchanged ✅[^lab] |
| `PY-E9` | `except ValueError:` around an `asyncio.TaskGroup` or other concurrent work | `except* ValueError:` and `except* KeyError:` for each kind | min version 3.11 | Exception groups and `except*` per PEP 654 ✅[^pep654]; two failing tasks reached their own `except*` clauses ✅[^lab] |
| `PY-E10` | `print(error); exit()`; `os._exit()` in normal code; scripts that always exit 0 | `sys.exit(main())` with `main()` returning a status; `sys.exit("message")` for a fatal message | always | `sys.exit` semantics ✅[^sys]; an uncaught error exited 1, `sys.exit('bad config')` printed to stderr and exited 1, `sys.exit(None)` exited 0 ✅[^lab] |
| `PY-E11` | `except asyncio.CancelledError: pass` or `return` in a coroutine; `except BaseException` around `await` | Clean up and re-raise `CancelledError`; suppress it only on purpose, and then call `uncancel()` too | always | `TaskGroup` and `timeout()` rely on cancellation and may misbehave if a coroutine swallows it ✅[^asyncio-task]; the swallowing coroutine made `timeout(0.05)` return a value ✅[^lab] |
| `PY-E12` | `self.last_error = err`; a list that collects caught exceptions in a long-running process | Keep the message, type or formatted traceback, not the exception object; remember the `as` name is deleted after the block | always | A stored exception keeps its frame and the frame's locals alive ✅[^compound]; the lab's `Big` object stayed alive until the list was cleared ✅[^lab] |
| `PY-E13` | `print("warning: …")`; `warnings.warn` without a category or with the default `stacklevel` | `warnings.warn(msg, UserWarning or a specific category, stacklevel=2)` for recoverable problems; `skip_file_prefixes=(package_dir,)` (3.12) when the call depth inside the package varies | library code | `warn` takes a category and a `stacklevel`, and `skip_file_prefixes` attributes the warning to the first caller outside the package ✅[^warnings]; the reported line was the caller's ✅[^lab] |

## Lookup notes
### `PY-E1` Narrow `try`, narrow `except`
**Prefer:** `try: port = int(text)` / `except ValueError: return 8080` / then `return port + cfg.offset` after the `try`
**Avoid:** one `try` around the conversion and the arithmetic with `except Exception: return 8080`
**Why:** PEP 8 limits the `try` clause to the minimum code because a wide clause masks bugs ✅[^pep8]. The lab's broad version answered 8080 for the valid input "80", because the typo `cfg.offest` raised `AttributeError` inside the `try` ✅[^lab].

### `PY-E2` No bare `except`; broad catches only at boundaries
**Prefer:** at the top of a request handler: `except Exception: log.exception("request failed"); return error_response()`
**Avoid:** `except:` anywhere; `except Exception: pass` in library code
**Why:** a bare `except` catches `SystemExit` and `KeyboardInterrupt`, so Ctrl-C stops working ✅[^pep8]; those two derive from `BaseException` precisely so that `except Exception` lets them through ✅[^exceptions] ✅[^lab]. A boundary is the one place that can decide what failure means for the whole unit of work; deeper code should let exceptions travel (`error-handling/handle-errors-once.md`).
**Exceptions:** `except BaseException:` followed by cleanup and a bare `raise` is fine.

### `PY-E3` Re-raise and chain deliberately
**Prefer:** `raise` (re-raise unchanged) · `raise ConfigError(f"bad id {raw!r}") from err` · `from None` when the original is an implementation detail
**Avoid:** `raise err` (adds a traceback entry for the `raise err` line on top of the original one ✅[^rerun]); a new exception inside `except` with no `from`
**Why:** `from err` records the cause and prints "The above exception was the direct cause of the following exception"; without it Python prints "During handling of the above exception, another exception occurred", which reads like a second bug; `from None` prints neither ✅[^tut-errors] ✅[^lab]. Mechanics of `__cause__` and `__context__`: `python/errors-and-resources/exceptions-and-exception-groups.md`.

### `PY-E4` One exception hierarchy per package
**Prefer:** `class StoreError(Exception): """Base class for this package's errors."""` with `class NotFoundError(StoreError)` and `class ConflictError(StoreError)`
**Avoid:** raising bare `Exception("not found")`; subclassing `BaseException`
**Why:** PEP 8 asks to derive from `Exception`, to design the hierarchy around what callers need to tell apart, and to add the suffix `Error` ✅[^pep8]; the tutorial notes most exceptions are named that way ✅[^tut-errors]. Callers can then catch everything from the package with one clause, or one kind precisely ✅[^lab]. Put the offending value in the message with `!r` so `'80'` and `80` look different (`python/best-practices/idioms-and-style.md`).

### `PY-E5` `assert` is not a check
**Prefer:** `if amount > balance: raise InsufficientFunds(amount, balance)` · `assert len(buffer) == expected  # invariant`
**Avoid:** `assert request.user.is_admin` · `assert amount <= balance` on user input
**Why:** when Python runs with `-O`, the compiler emits no code for `assert` ✅[^simple-stmts]; the lab's withdrawal of 150 from 100 returned −50 under `-O` ✅[^lab].

### `PY-E6` Nothing leaves a `finally` block
**Prefer:** `try: …` / `finally: cleanup()` and the `return` after the statement
**Avoid:** `finally: return result`
**Why:** a `return`, `break` or `continue` in `finally` discards the exception in flight. Since 3.14 the compiler emits a `SyntaxWarning` ✅[^compound], following PEP 765 ✅[^pep765]; the lab's function returned `'swallowed'` and the `ValueError('lost')` disappeared ✅[^lab].

### `PY-E7` Ignore errors visibly
**Prefer:** `with contextlib.suppress(FileNotFoundError): os.remove(path)`
**Avoid:** `try:` / `except OSError: pass`
**Why:** `suppress` names exactly what is ignored and nothing more ✅[^contextlib]. Ignore only the specific class you expect; an `OSError` also covers permission errors you probably want to see.

### `PY-E8` Add context with notes
**Prefer:** `except ValueError as e: e.add_note(f"while reading row {n} of {path}"); raise`
**Avoid:** `raise ValueError(f"row {n}: {e}")`, which loses the original type and traceback
**Why:** notes (3.11) are printed after the exception message in the standard traceback ✅[^exceptions]; the lab's traceback ended with "while reading row 17 of orders.csv" and kept the `ValueError` ✅[^lab].

### `PY-E9` Handle concurrent failures with `except*`
**Prefer:** `except* ValueError as eg:` and `except* KeyError as eg:` after `async with asyncio.TaskGroup() as tg:`
**Avoid:** `except ValueError:` around a task group: it never matches the `ExceptionGroup`
**Why:** when one or more tasks fail, the group raises one `ExceptionGroup` carrying all of them, even for a single failure ✅[^asyncio-task] ✅[^rerun] (a task that fails with `KeyboardInterrupt` or `SystemExit` makes the group re-raise that exception on its own instead ✅[^asyncio-task]), and each `except*` clause receives the matching subset ✅[^pep654] ✅[^lab]. Semantics: `python/errors-and-resources/exceptions-and-exception-groups.md`.

### `PY-E10` Exit deliberately
**Prefer:** `def main() -> int: … return 0` and `if __name__ == "__main__": sys.exit(main())`; `sys.exit("config file not found")` for a fatal message
**Avoid:** `print(e)` followed by falling off the end, which exits 0
**Why:** `sys.exit` raises `SystemExit`; an integer is the status, `None` means 0, and any other object is printed to stderr with status 1 ✅[^sys]. Uncaught exceptions also exit 1 ✅[^lab]. Shells, schedulers and continuous integration (CI) jobs read only the status.

### `PY-E11` Let `CancelledError` propagate
**Prefer:** `except asyncio.CancelledError: await cleanup(); raise`
**Avoid:** `except asyncio.CancelledError: return None`; `except BaseException: pass` around an `await`
**Why:** `TaskGroup` and `timeout()` are built on cancellation and may misbehave when a coroutine swallows it ✅[^asyncio-task]. In the lab, `asyncio.timeout(0.05)` around such a coroutine returned `'pretended to finish'` after 0.05 s, with no `TimeoutError` ✅[^lab]. More in `python/concurrency/asyncio-coroutines-and-tasks.md`.
**Exceptions:** when suppressing cancellation is truly intended, the docs require calling `uncancel()` as well, to remove the cancellation state ✅[^asyncio-task]; the structured-concurrency risk above still applies, so keep such code rare and commented.

### `PY-E12` Do not keep exception objects alive
**Prefer:** `self.last_error = f"{type(e).__name__}: {e}"`, or `traceback.format_exception(e)` when the stack is needed
**Avoid:** `self.errors.append(e)` in a long-running loop
**Why:** an exception's traceback references the frame, and the frame its local variables; that cycle keeps them alive, which is why the `except … as e` name is deleted at the end of the clause ✅[^compound]. In the lab a stored exception kept a local `Big` object alive until the list was cleared, and reading `e` after the block raised `UnboundLocalError` ✅[^lab].

### `PY-E13` Warn with a category and the caller's line
**Prefer:** `warnings.warn("parse(): pass strict= explicitly", UserWarning, stacklevel=2)`
**Avoid:** `print("WARNING …")`; `warnings.warn(msg)` from inside a helper, which points at the helper
**Why:** a warning goes through filters that users and test runners control, and `stacklevel=2` reports the caller's line ✅[^warnings]; the lab's warning named line 177, the call site ✅[^lab]. A fixed `stacklevel` fits one call depth only: when public functions reach `warn` through different numbers of internal helpers, pass `skip_file_prefixes` with the package's folder (3.12), which skips the package's own frames and blames the first caller outside it ✅[^warnings]. Turning warnings into errors in tests: `python/best-practices/testing-logging-and-debugging.md`.

## Takeaways
- Catch the narrowest exception around the one statement that raises it; never write a bare `except:`. [rule-candidate]
- Catch `Exception` broadly only at boundaries, and log the traceback there.
- Translate exceptions with `raise … from err`; re-raise with a bare `raise`. [rule-candidate]
- Never use `assert` for input validation or permission checks. [rule-candidate]
- No `return`, `break` or `continue` in `finally`.
- Re-raise `asyncio.CancelledError` after cleanup; suppress it only deliberately, together with `uncancel()`. [rule-candidate]

## Verification status
- Verified: 66 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`; child interpreters with `-I` and `-I -O`), macOS 26.1 arm64 (Apple M2), 2026-12-01; script `probe_errors.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.4. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Review re-run: CPython 3.15.2 in the `python:3.15.2-slim` container (linux arm64, `python -I`, no network), 2026-12-02: `raise e` inside `except ZeroDivisionError as e` gave the traceback entries `raise e` then `1/0` in the same function, a bare `raise` only `1/0`; a `TaskGroup` with one task raising `ValueError` raised `ExceptionGroup: unhandled errors in a TaskGroup (1 sub-exception)`, which `except ValueError` did not catch. Rank 1 (primary measurement). Backs: Lookup notes `PY-E3`, `PY-E9`. [^rerun]
- Native Windows lab: CPython 3.15.2 python.org default build (`python` NuGet package, `python -I`), Windows 11 Pro 10.0.26300 x64 native (Intel Core i7-10750H, Smart App Control off), 2026-12-02, two runs of `probe_errors.py` (with its child interpreters started with `-I` and `-I -O`), each output compared line by line with the macOS output (`python/best-practices/python-best-practices-lab-deep-dive.md` §4.4 and §4.12). Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Scope. [^lab-win-native]
- [PEP 8 – Style Guide for Python Code](https://peps.python.org/pep-0008/) — Guido van Rossum, Barry Warsaw, Alyssa Coghlan, 2001. Rank 1. Backs: Catalog `PY-E1`, `PY-E2`, `PY-E4`. [^pep8]
- [Built-in Exceptions](https://docs.python.org/3/library/exceptions.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E2` (`BaseException` subclasses), `PY-E8` (`add_note`). [^exceptions]
- [8. Errors and Exceptions](https://docs.python.org/3/tutorial/errors.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E3`, `PY-E4`. [^tut-errors]
- [7. Simple statements](https://docs.python.org/3/reference/simple_stmts.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E5` (`assert`). [^simple-stmts]
- [8. Compound statements](https://docs.python.org/3/reference/compound_stmts.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E6`, `PY-E12`. [^compound]
- [PEP 765 – Disallow return/break/continue that exit a finally block](https://peps.python.org/pep-0765/) — Irit Katriel, Alyssa Coghlan, 2024. Rank 1. Backs: Catalog `PY-E6`. [^pep765]
- [contextlib — Utilities for with-statement contexts](https://docs.python.org/3/library/contextlib.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E7`. [^contextlib]
- [PEP 654 – Exception Groups and except*](https://peps.python.org/pep-0654/) — Irit Katriel, Yury Selivanov, Guido van Rossum, 2021. Rank 1. Backs: Catalog `PY-E9`. [^pep654]
- [sys — System-specific parameters and functions](https://docs.python.org/3/library/sys.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E10` (`sys.exit`). [^sys]
- [Coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E11`; Lookup notes `PY-E9` (failures combined in an `ExceptionGroup`; `KeyboardInterrupt` and `SystemExit` re-raised alone). [^asyncio-task]
- [warnings — Warning control](https://docs.python.org/3/library/warnings.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-E13`. [^warnings]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.4).
- `python/errors-and-resources/exceptions-and-exception-groups.md` — how exceptions, chaining and groups work.
- `error-handling/handle-errors-once.md` — why an error is logged or translated in one place.
- `python/best-practices/testing-logging-and-debugging.md` — logging exceptions and failing tests on warnings.

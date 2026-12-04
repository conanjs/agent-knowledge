---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), macOS 26.1 arm64, lab of 2026-12-01", "CPython 3.15.2 in the python:3.15.2-slim container (linux arm64), re-run of 2026-12-02 for PY-Q3", "CPython 3.15.2 in a Linux x86-64 container (Intel Core i7-10750H), quiet pass of 2026-12-02, for the PY-Q8 and PY-Q10 timings", "CPython 3.15.2 python.org build natively on Windows 11 x64 (same laptop), quiet pass of 2026-12-03, for the same timings", "Python 3.15 documentation (unittest, unittest.mock, logging HOWTO and cookbook, faulthandler, doctest, devmode) as served on 2026-12-01"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, testing, unittest, mock, autospec, subtest, addcleanup, warnings, dev-mode, determinism, pythonhashseed, logging, lazy-formatting, queuehandler, faulthandler, breakpoint, doctest, durations]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: testing, logging and debugging

## Summary
**TL;DR:** Fourteen practices for tests that catch real problems, logs that cost little and help much, and programs that can be debugged when they hang: run tests with development mode and warnings as errors, patch names where they are looked up and with `autospec`, use subtests and cleanups, make tests deterministic, log through module loggers with lazy arguments, log exceptions once with their traceback, move slow handlers behind a queue, and keep `faulthandler`, `breakpoint()` controls, `doctest` and `--durations` at hand. In the lab a disabled `logger.debug(f"…")` still built its message 300,000 times in 300,000 calls while `%s` arguments built none, and a queue cut 100 calls to a 5-millisecond (ms) handler from 606–611 ms to 0.8–1.5 ms in the caller, over three runs ✅[^lab].
**Use this when:** you write or review tests, add logging to a library or service, or need to find out why a program is slow, hung or crashed.
**Not this doc:** the tools themselves (options, output formats) → `python/tooling/testing-debugging-and-profiling.md`; profiling for speed → `python/best-practices/performance.md`; language-neutral logging design → `operations/structured-logging.md`; where errors are handled → `python/best-practices/errors-and-exceptions.md`.

## Scope
Practices `PY-Q1` to `PY-Q14`, run in CPython 3.15.2 on 2026-12-01; the script and its full output are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.11, and the timings of `PY-Q8` and `PY-Q10` are ranges over three runs (§4.3 of that deep dive) ✅[^lab]. The examples use `unittest` from the standard library; the patching and warning rules apply to other test runners too. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Mock | A stand-in object that records how it is called and returns what the test says | A crash-test dummy in the driver's seat |
| Autospec | A mock shaped like the real object, which rejects calls the real object would reject | A dummy with the same seat size and seat belt as a real passenger |
| Subtest | One case of a table-driven test that is reported on its own and does not stop the others | Marking each question of an exam separately instead of failing the paper at the first error |
| Handler | The logging part that writes a record somewhere: the screen, a file, the network | The postman who carries the letter, as opposed to the person who writes it |
| Hang dump | A printout of the threads' current stacks (up to 100 threads by default), taken while the program is stuck | A photo of the traffic jam showing which car is blocking the junction |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-Q1` | Tests that pass while printing `DeprecationWarning` or `ResourceWarning` | Run tests with `-X dev` and `-W error` (at least `-W error::DeprecationWarning`) | always | Development mode shows warnings that are off by default ✅[^devmode]; warning filters turn them into exceptions ✅[^warnings]; the same test passed by default and failed with `-W error::DeprecationWarning` ✅[^lab] |
| `PY-Q2` | `mock.patch("rates.fetch_rate")` while the code under test did `from rates import fetch_rate` | Patch the name where it is looked up: `mock.patch("pricing.fetch_rate")` | always | The mock docs' rule ✅[^mock]; patching `rates.fetch_rate` left the real function running, patching `pricing.fetch_rate` worked ✅[^lab] |
| `PY-Q3` | Plain `Mock()` or `patch()` for objects with a known interface | `autospec=True` or `create_autospec(obj)` | always | An autospec mock takes its spec from the replaced object ✅[^mock]; the plain mock accepted a call with wrong arguments, the autospec one raised `TypeError` ✅[^lab]; misspelled assertion names such as `assret_called_once` raise `AttributeError` by default on every mock, with or without a spec, unless it was created with `unsafe=True` ✅[^mock] or its spec lists that name ✅[^rerun] |
| `PY-Q4` | A loop of `assertEqual` calls that stops at the first failure; `try`/`except` around code expected to raise | `with self.subTest(case=…):` per case; `with self.assertRaises(Error):` (or `assertRaisesRegex`) around only the raising call | always | `subTest` reports each case ✅[^unittest]; four cases ran and two were reported separately ✅[^lab] |
| `PY-Q5` | Clean-up in `tearDown` that is skipped when `setUp` fails half-way | `self.addCleanup(...)` right after acquiring each resource, or `self.enterContext(cm)` (3.11) | always | `enterContext` enters a context manager and registers its exit as a clean-up ✅[^unittest]; a clean-up ran although `setUp` raised, and `tearDown` did not ✅[^lab] |
| `PY-Q6` | Tests that depend on the module-level `random`, the clock, or the order of a `set` of strings | A private `random.Random(seed)`; an injected clock; sort before comparing | always | Separate `Random` instances do not share state ✅[^random]; string hashes are salted per process ✅[^cmdline]; the same set printed in two orders under two hash seeds ✅[^lab] |
| `PY-Q7` | `logging.info(...)` on the root logger in library code; `basicConfig` in a library | `logger = logging.getLogger(__name__)` per module; configure handlers only in the application; libraries add at most a `NullHandler` | library code | The HOWTO strongly advises libraries not to log to the root logger or add other handlers ✅[^logging-howto] |
| `PY-Q8` | `logger.debug(f"state {obj}")` in code that runs often | `logger.debug("state %s", obj)`; wrap expensive argument computation in `if logger.isEnabledFor(logging.DEBUG):` | hot path | Formatting is deferred until needed ✅[^logging-howto]; with DEBUG disabled, the f-string version took 259–283 nanoseconds (ns) per call over three runs and called `__str__` every time, the `%s` version 97–107 ns and never ✅[^lab]; on an x86-64 laptop 557–576 ns against 178–188 ns ✅[^quiet-x86], natively on Windows 491–508 ns against 136–149 ns ✅[^quiet-win] |
| `PY-Q9` | `logger.error(str(e))` in `except`; logging the same error at every layer | `logger.exception("what failed")` inside the `except` block, once, at the boundary that handles the error | always | `exception()` logs at `ERROR` and adds the exception information ✅[^logging]; the lab's record carried the full traceback ✅[^lab] |
| `PY-Q10` | Handlers that send logs over the network or write to slow disks, called from request threads or the event loop | `QueueHandler` on the logger and a `QueueListener` that owns the slow handlers | hot path | The cookbook's recipe for handlers that block ✅[^logging-cookbook]; 100 calls to a 5 ms handler took 606–611 ms in the caller directly and 0.8–1.5 ms through the queue, over three runs ✅[^lab]; on an x86-64 laptop 519.6–521.8 ms against 1.7–1.8 ms ✅[^quiet-x86], natively on Windows 549.0–552.5 ms against 2.0–3.0 ms ✅[^quiet-win] |
| `PY-Q11` | A process that hangs or crashes with no Python traceback | `python -X faulthandler`, or `faulthandler.dump_traceback_later(timeout)` around suspect work | always | It dumps the tracebacks of up to 100 threads by default (configurable with `max_threads` since 3.15) after the timeout ✅[^faulthandler]; the hung probe printed its stack, function and line after 0.3 s ✅[^lab] |
| `PY-Q12` | `breakpoint()` left in code that may reach production; `import pdb; pdb.set_trace()` | Use `breakpoint()` while debugging; where a stray call must not stop the process, set `PYTHONBREAKPOINT=0`, or a no-op `sys.breakpointhook` when the program runs with `-E` or `-I` | always | `PYTHONBREAKPOINT=0` makes the default hook return at once ✅[^sys]; `-E` and `-I` ignore all `PYTHON*` variables ✅[^cmdline]; the lab's script continued past it ✅[^lab] |
| `PY-Q13` | Examples in docstrings that nobody runs | Run them with `doctest` as part of the tests | library code | `doctest` executes interactive examples and compares the output ✅[^doctest]; the stale example reported `Expected: 115`, `Got: 114` ✅[^lab] |
| `PY-Q14` | A slow test suite with no idea which tests are slow | `python -m unittest --durations 10` (3.12); `-k pattern` to run a subset | always | `--durations` added in 3.12 ✅[^unittest]; it listed `0.300s test_slow` ✅[^lab] |

## Lookup notes
### `PY-Q1` Warnings fail the tests
**Prefer:** `python -X dev -W error -m unittest` in continuous integration (CI), or `-W error::DeprecationWarning` when third-party warnings are noisy
**Avoid:** ignoring the warning summary at the end of a test run
**Why:** development mode enables checks and warnings that are off by default, including `ResourceWarning` for unclosed files ✅[^devmode]; `-W error` makes a warning raise ✅[^warnings]. The lab's test passed and printed the deprecation by default, and errored with `-W error::DeprecationWarning` ✅[^lab]. A library's deprecations only reach your code this way (`python/best-practices/functions-and-api-design.md`).

### `PY-Q2` Patch where the name is looked up
**Prefer:** `with mock.patch("pricing.fetch_rate", return_value=2.0):` when `pricing` did `from rates import fetch_rate`
**Avoid:** `mock.patch("rates.fetch_rate")` in that case
**Why:** `from rates import fetch_rate` copies the reference into `pricing`, so replacing `rates.fetch_rate` later does not change what `pricing` calls; the mock documentation states the rule as "patch where an object is looked up" ✅[^mock]. In the lab the wrong target let the real function raise "network call" ✅[^lab].

### `PY-Q3` Mocks with a spec
**Prefer:** `mock.patch("pricing.fetch_rate", autospec=True)` · `mock.create_autospec(Client, instance=True)`
**Avoid:** bare `Mock()` objects standing in for real interfaces
**Why:** a plain mock accepts any call, so a test keeps passing after the real signature changes: `fetch_rate("EUR", "USD", retry=3)` returned 2.0 ✅[^lab]. With `autospec` the mock takes its spec from the replaced object ✅[^mock] and raised `TypeError: too many positional arguments` ✅[^lab]. By default every mock, specced or not, raises `AttributeError` for misspelled assertion methods such as `assret_called_once` instead of silently passing, and `unsafe=True` turns that check off ✅[^mock]; a spec that lists the name also lets it through ✅[^rerun]. The lab's plain `Mock()` raised it ✅[^lab]. Only a spec also rejects other attributes the real object lacks ✅[^mock].
**Exceptions:** autospec introspects the real object, so properties or descriptors that run code may execute, and attributes created in `__init__` are unknown to it ✅[^mock]; for such classes pass an explicit `spec`, or set the missing attributes on the mock.

### `PY-Q4` Subtests and narrow `assertRaises`
**Prefer:** `for text, expected in cases:` / `with self.subTest(text=text): self.assertEqual(parse(text), expected)` · `with self.assertRaisesRegex(ValueError, "invalid literal"): int("x")`
**Avoid:** a loop that stops at the first failing case; `assertRaises` around a whole block in which several lines could raise
**Why:** each subtest is reported on its own with its parameters ✅[^unittest]: the lab's four cases all ran, and the two that raised `ValueError` were reported as errors, `(text='x')` and `(text='')` ✅[^lab].

### `PY-Q5` Cleanups that always run
**Prefer:** `self.tmp = self.enterContext(tempfile.TemporaryDirectory())` · `self.addCleanup(conn.close)` right after `connect()`
**Avoid:** releasing resources in `tearDown`
**Why:** `tearDown` runs only if `setUp` succeeded, while clean-ups registered so far run anyway; `enterContext` (3.11) enters a context manager and registers its exit as a clean-up ✅[^unittest]. In the lab `setUp` raised after registering two clean-ups: the one that logs ran, and `tearDown` did not ✅[^lab].

### `PY-Q6` Deterministic tests
**Prefer:** `rng = random.Random(1234)` passed to the code under test · a `now` parameter or clock object · `assertEqual(sorted(result), [...])`
**Avoid:** `random.seed()` on the shared generator; `datetime.now()` inside the code under test; comparing `list(a_set)` to a fixed order
**Why:** your own `Random` instances do not share state with other code ✅[^random], so a seeded one gives the same sequence on every run ✅[^lab]. String hashes are salted with a per-process random value ✅[^cmdline], so the order of a set of strings can change between runs: the lab printed `['cherry', 'date', 'apple', 'banana']` and `['apple', 'banana', 'date', 'cherry']` for the same set under two seeds ✅[^lab].

### `PY-Q7` One logger per module, configured once
**Prefer:** `logger = logging.getLogger(__name__)` at the top of each module; `logging.basicConfig(...)` or `dictConfig` in the application's entry point; `logging.getLogger("mylib").addHandler(logging.NullHandler())` in a library
**Avoid:** `logging.info(...)` (the root logger) in a library; `basicConfig` at import time
**Why:** the HOWTO strongly advises libraries not to log to the root logger and not to add handlers other than `NullHandler`, leaving output decisions to the application ✅[^logging-howto]. Measured details of the hierarchy and `lastResort`: `python/tooling/testing-debugging-and-profiling.md`.

### `PY-Q8` Lazy logging arguments
**Prefer:** `logger.debug("order %s state %s", order_id, state)` · `if logger.isEnabledFor(logging.DEBUG): logger.debug("dump %s", expensive_dump())`
**Avoid:** `logger.debug(f"order {order_id} state {state}")` in code that runs often
**Why:** the logger formats the message only if a handler will emit it ✅[^logging-howto], but an f-string is formatted before the call: with DEBUG disabled the f-string version called `__str__` 300,000 times and took 259–283 ns per call over three runs, the `%s` version 0 times and 97–107 ns ✅[^lab]. On an x86-64 laptop (Intel Core i7-10750H, Linux container, quiet pass) the two took 557–576 ns and 178–188 ns, so the f-string version took 3.0 to 3.2 times as long, against 2.4 to 2.9 times on the M2 ✅[^quiet-x86]; natively on Windows on that laptop 491–508 ns and 136–149 ns, 3.4 to 3.6 times ✅[^quiet-win]. `isEnabledFor` also skips computing arguments ✅[^logging-howto]. Keeping the message template constant also groups the records in log tools (`operations/structured-logging.md`).

### `PY-Q9` Log exceptions once, with their traceback
**Prefer:** `except KeyError: logger.exception("order lookup failed")` at the place that handles the error
**Avoid:** `logger.error(str(e))`, which drops the traceback; logging and re-raising at every layer
**Why:** `exception()` logs at `ERROR` and adds the exception information, and belongs inside an exception handler ✅[^logging]: the lab's record held `ERROR order lookup failed`, the traceback and `KeyError: 'missing'` ✅[^lab]. One log entry per error: `error-handling/handle-errors-once.md`.

### `PY-Q10` Put slow handlers behind a queue
**Prefer:** `q = queue.SimpleQueue()`; `logger.addHandler(QueueHandler(q))`; `QueueListener(q, slow_handler).start()`, stopped at shutdown
**Avoid:** network or remote-disk handlers attached directly to loggers used in request threads or the event loop
**Why:** a handler's `emit` runs in the caller's thread; the cookbook's answer for handlers that block is a `QueueHandler` plus a `QueueListener` that runs them in its own thread ✅[^logging-cookbook]. In the lab 100 records through a 5 ms handler cost the caller 606–611 ms directly and 0.8–1.5 ms through the queue, over three runs ✅[^lab], and 519.6–521.8 ms against 1.7–1.8 ms on an x86-64 laptop ✅[^quiet-x86], and 549.0–552.5 ms against 2.0–3.0 ms natively on Windows on that laptop ✅[^quiet-win]. Stop the listener at shutdown so queued records are written.

### `PY-Q11` Make hangs and crashes visible
**Prefer:** `python -X faulthandler app.py` in services; `faulthandler.dump_traceback_later(30, exit=False)` before a step that must not hang, cancelled after it
**Avoid:** killing a hung process with no information
**Why:** `faulthandler` writes the tracebacks of up to 100 threads, at most 100 frames each, after a timeout, or on a fatal signal, without needing the interpreter to be healthy ✅[^faulthandler]; since 3.15 `max_threads` changes the thread limit, so raise it in services that run more threads ✅[^faulthandler]. The lab's hung script printed `Timeout (0:00:00.300000)!`, the thread, and the function and line it was stuck in ✅[^lab].

### `PY-Q12` `breakpoint()` under control
**Prefer:** `breakpoint()` while debugging; `PYTHONBREAKPOINT=0` in production environments
**Avoid:** `import pdb; pdb.set_trace()` committed to the codebase
**Why:** `breakpoint()` calls the hook that `PYTHONBREAKPOINT` names, and `0` makes it return immediately ✅[^cmdline]: the lab script printed "continued past breakpoint()" ✅[^lab]. The same variable can point `breakpoint()` at another debugger without code changes ✅[^cmdline].
**Exceptions:** only the default `sys.breakpointhook` reads the variable, so a program that installs its own hook ignores it ✅[^sys], and `-E` or `-I` ignore every `PYTHON*` variable ✅[^cmdline]. There, set `sys.breakpointhook = lambda *args, **kwargs: None` at start-up, and keep `breakpoint()` calls out of committed code.

### `PY-Q13` Test docstring examples
**Prefer:** `python -m doctest module.py` (or `doctest.testmod()` in the test suite)
**Avoid:** examples in docstrings that are never run
**Why:** `doctest` finds text that looks like an interactive session, runs it and compares the output ✅[^doctest]. The lab's example `cents(1.15)` claimed `115`, and doctest reported `Got: 114`, because `1.15 * 100` is slightly below 115 ✅[^lab]: the example was wrong, not the reader.

### `PY-Q14` Find slow tests
**Prefer:** `python -m unittest --durations 10` (3.12); `python -m unittest -k parse` to run matching tests
**Avoid:** guessing which tests slow the suite down
**Why:** `--durations` prints the slowest test cases ✅[^unittest]; the lab listed `0.300s test_slow (test_speed.T.test_slow)` ✅[^lab]. The run must be able to import the test module: `-I` does not put the current folder on `sys.path` ✅[^cmdline], so the lab ran this child interpreter with `-E -s` instead ✅[^lab].

## Takeaways
- Run tests with `-X dev -W error` so deprecations and resource leaks fail the build. [rule-candidate]
- Patch names where the code under test looks them up, and with `autospec=True`. [rule-candidate]
- Pass logging arguments separately (`"%s", value`), never as f-strings, in code that runs often. [rule-candidate]
- Libraries log to `getLogger(__name__)` and add only a `NullHandler`. [rule-candidate]
- Log an exception once, with `logger.exception`, where it is handled.
- Keep `faulthandler` on in services, and `PYTHONBREAKPOINT=0` in production.

## Verification status
- Verified: 85 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`; child interpreters with `-W error::DeprecationWarning`, `-E -s`, `PYTHONHASHSEED` and `PYTHONBREAKPOINT` as shown in the script), macOS 26.1 arm64 (Apple M2), 2026-12-01; script `probe_testing.py` and its output in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.11. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Native quiet pass on Windows: CPython 3.15.2, the python.org default build (`python -I`), Windows 11 Pro 10.0.26300 x64 on the same laptop (Intel Core i7-10750H), 2026-12-03, with nothing else running; CPU affinity on 8 logical CPUs, each run started only when the Windows CPU use was below 15%; `probe_testing.py` run 3 times, timing lines in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.3, method in §2.2. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: Catalog `PY-Q8`, `PY-Q10`, Lookup notes `PY-Q8`, `PY-Q10`. [^quiet-win]
- Quiet pass on x86-64: CPython 3.15.2 default build (`python3 -I`) in the `python:3.15.2-slim` linux/amd64 container, `--network none`, pinned to 8 virtual CPUs, on Windows 11 x64 (Intel Core i7-10750H, Docker Desktop), 2026-12-02, with nothing else running (1-minute load average 0.60 to 0.78); `probe_testing.py` run 3 times, timing lines in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.3. Rank 1 (primary measurement). Backs: Catalog `PY-Q8`, `PY-Q10`; Lookup notes `PY-Q8`, `PY-Q10`. [^quiet-x86]
- Review re-run: CPython 3.15.2 in the `python:3.15.2-slim` container (linux arm64, `python -I`, no network), 2026-12-02: `m.assret_called_once()` raised `AttributeError` for `Mock()`, `MagicMock()`, `Mock(spec=Real)` and `create_autospec(Real)` (where `Real` has no such attribute), and raised nothing for `Mock(unsafe=True)` and `Mock(spec=["assret_called_once"])`. Rank 1 (primary measurement). Backs: Catalog `PY-Q3`; Lookup notes `PY-Q3`. [^rerun]
- [Python Development Mode](https://docs.python.org/3/library/devmode.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q1`. [^devmode]
- [warnings — Warning control](https://docs.python.org/3/library/warnings.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q1`. [^warnings]
- [unittest.mock — mock object library](https://docs.python.org/3/library/unittest.mock.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q2`, `PY-Q3`; Lookup notes `PY-Q3` (`unsafe`, `spec`). [^mock]
- [unittest — Unit testing framework](https://docs.python.org/3/library/unittest.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q4`, `PY-Q5`, `PY-Q14`. [^unittest]
- [random — Generate pseudo-random numbers](https://docs.python.org/3/library/random.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q6`. [^random]
- [1. Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q6` (`PYTHONHASHSEED`), `PY-Q12` (`PYTHONBREAKPOINT`). [^cmdline]
- [Logging HOWTO](https://docs.python.org/3/howto/logging.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q7`, `PY-Q8`. [^logging-howto]
- [logging — Logging facility for Python](https://docs.python.org/3/library/logging.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q9` (`Logger.exception`). [^logging]
- [Logging Cookbook](https://docs.python.org/3/howto/logging-cookbook.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q10`. [^logging-cookbook]
- [faulthandler — Dump the Python traceback](https://docs.python.org/3/library/faulthandler.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q11`. [^faulthandler]
- [doctest — Test interactive Python examples](https://docs.python.org/3/library/doctest.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q13`. [^doctest]
- [sys — System-specific parameters and functions](https://docs.python.org/3/library/sys.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-Q12` (`breakpointhook`); Lookup notes `PY-Q12`. [^sys]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the script and output behind every row (§4.11).
- `python/tooling/testing-debugging-and-profiling.md` — the testing, debugging and logging tools and their options.
- `python/tooling/logging-configuration.md` — the full set-up behind `PY-Q7` and `PY-Q10`: `dictConfig` with a `QueueHandler`, its listener, request IDs, worker processes and rotation.
- `operations/structured-logging.md` — structured logging across languages.
- `error-handling/handle-errors-once.md` — why an error is logged in one place.

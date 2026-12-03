# Python logging configuration lab (tracker item T-112)

Programs and outputs behind `knowledge/python/tooling/logging-configuration.md`. Every check is about correctness, shown by the order of events, thread names and counts; nothing here is timed.

## Versions

| Item | Value |
|---|---|
| Native | Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel Core i7-10750H; python.org CPython 3.15.2 builds: `Python 3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]` and `Python 3.15.2 free-threading build (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:19:11) [MSC v.1951 64 bit (AMD64)]` |
| Container | `python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5` (the `python:3.15.2-slim` image, linux/amd64, `Python 3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0]`), Docker Desktop 29.9.2, `--network none`; default build only |
| Date | 2026-12-03, two full runs on each platform (`-run1`, `-run2`) |

The scripts run with `-E -s` (ignore `PYTHON*` variables and the user's site-packages). Unlike `-I`, these flags keep the script's folder on `sys.path`, which the scripts need to import `logsetup.py`.

## Files

| File | What it is |
|---|---|
| `logsetup.py` | The application set-up the doc shows: the `dictConfig` dictionary, `RequestIdFilter`, `StructuredQueueHandler`, `JsonFormatter`, `setup_logging()`, `worker_logging()` |
| `labutil.py` | Lab helpers: the banner line, a collecting handler, a reset between parts |
| `lab_queue.py` | dictConfig does not start the listener; a call returns while the handler is blocked; a direct handler blocks the call; `respect_handler_level`; `disable_existing_loggers`; `QueueListener` in `with` |
| `lab_context.py` | Request ID from a `contextvars` filter in asyncio tasks, on the `QueueHandler` and behind the listener; `threading.Thread`, `asyncio.to_thread`, `run_in_executor`; `LoggerAdapter(merge_extra=)` |
| `lab_processpool.py` | `ProcessPoolExecutor` workers write one rotating file through one queue; start methods; handlers a worker starts with; a `multiprocessing.Queue` passed to `submit()` |
| `lab_rotation.py` | Two handlers rotating one file: two handlers in one process; two processes with `backupCount=10` and `backupCount=2` |
| `lab_json.py` | JSON lines through `StructuredQueueHandler`; the stock `QueueHandler.prepare()`; arguments changed after the call; the cookbook's `StructuredMessage` |
| `lab_library.py` | A library that adds a `StreamHandler`; `NullHandler` versus `lastResort`; a logger per connection |
| `run_native.ps1` | Runs every script on both Windows builds; writes `out/win-<build>-<script>-run<N>.txt` |
| `run_container.sh` | Runs every script in the container, plus the pool under `spawn`, `fork`, and `fork` with `-W default::DeprecationWarning`; writes `out/linux-<script>-run<N>.txt` |

## Run

```console
PS> pwsh -NoProfile -File run_native.ps1 -Run 1
$ sh run_container.sh 1
```

`run_native.ps1` creates `work-<build>-run<N>` folders next to the scripts; they are ignored by git. Container names start with `r1203-r1-t112-`, and `--rm` removes them.

## Run 1 against run 2

Every output of run 2 matched run 1 except lines that depend on scheduling or on the folder: the size of the largest pool file (19,916 to 19,985 bytes across all pool outputs, always under the 20,000 limit), the number of the 4 started workers that ran jobs (1 to 4 across the outputs; for example 4 in run 1 and 3 in run 2 of the free-threaded `manager` run), the process ID in the `fork` warning, and the work-folder path in the `lab_json.py` tracebacks. Apart from the banner line, the Windows default-build and Linux outputs of `lab_queue.py`, `lab_context.py` and `lab_library.py` are identical, and `lab_json.py` differs only in the traceback path. Apart from the banner and those scheduling and path lines, the free-threaded build's outputs differ from the default build's only in `lab_context.py` part C.

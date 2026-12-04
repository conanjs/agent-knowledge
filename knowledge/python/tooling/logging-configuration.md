---
schema: knowledge-doc/v1
type: how-to
topic: python/tooling
status: verified
applies-to: ["CPython ≥ 3.12 for the dictConfig queue keys (3.13 for merge_extra, 3.14 for the QueueListener context manager and the forkserver default)", "Lab: CPython 3.15.2 python.org default and free-threaded builds, Windows 11 x64 native (Smart App Control off), 2026-12-03", "Lab: python:3.15.2-slim container, linux/amd64, default build, 2026-12-03", "Python 3.15.2 documentation (logging HOWTO and cookbook, logging, logging.config, logging.handlers, multiprocessing, concurrent.futures, contextvars, asyncio, threading) as served on 2026-12-03"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, logging, dictconfig, queuehandler, queuelistener, contextvars, request-id, loggeradapter, multiprocessing, processpoolexecutor, rotatingfilehandler, json, structured-logging, free-threading]
ranked-sources: true
---

# Logging configuration for Python applications

## Summary
**TL;DR:** Configure logging once, in the entry point, from one `dictConfig` dictionary: a `QueueHandler` on the root logger whose listener thread runs the slow handlers, a filter on that `QueueHandler` that copies a request ID from a `contextvars` variable, a JSON formatter, and exactly one process that writes and rotates each file. Start the listener yourself: in the CPython 3.15.2 lab `dictConfig` built it but left 2 records waiting in the queue until `start()` was called, a logging call returned while the file handler was still blocked, the request ID was right in 9 of 9 records with the filter on the `QueueHandler` and wrong in 9 of 9 with it behind the listener, and 400 of 400 records from `ProcessPoolExecutor` workers reached one rotating file ✅[^lab-win][^lab-linux]. Two handlers rotating one file lost 17 of 20 records on Windows and silently lost a newer record on Linux ✅[^lab-win][^lab-linux].
**Use this when:** you set up logging for a service, worker or command-line application; logs must not slow request threads or the `asyncio` event loop; records need a request ID; several processes write one log; or log files rotate.
**Not this doc:** levels, `basicConfig()`, the logger hierarchy and `lastResort` → `python/tooling/testing-debugging-and-profiling.md`; the short catalog entries (lazy `%s` arguments, `logger.exception`, a queue for slow handlers) with timings → `python/best-practices/testing-logging-and-debugging.md`; what to put in a log record in any language → `operations/structured-logging.md`.

## Goal & prerequisites
**End state:**
- Every module logs through `logging.getLogger(__name__)`; libraries add no handler except `NullHandler`.
- The entry point calls one `setup_logging()` that applies a `dictConfig` dictionary, starts the queue listener and stops it at exit.
- A logging call only puts the record on a queue; a listener thread formats and writes it.
- Each record carries the ID of the request (or job) that produced it, also across `await`.
- The file holds one JSON (JavaScript Object Notation) object per line and is written and rotated by one process only, even when worker processes log.

**Picture it as a post box.** A `QueueHandler` is the post box at the door: the code that logs drops the record in and walks on. The `QueueListener` is the postman: a separate thread that empties the box and does the slow walk to the file, the console or the network. The request ID is a name tag that the filter copies onto each letter before it goes into the box, while the sender is still there to read the tag from.

**Needs:**

| Feature used below | Since | Source |
|---|---|---|
| `handlers`, `queue` and `listener` keys for a `QueueHandler` in `dictConfig`; `QueueHandler.listener` | 3.12 | ✅[^config][^handlers] |
| `logging.getHandlerByName()`; filters that return a replacement record; the `taskName` record attribute | 3.12 | ✅[^logging] |
| `LoggerAdapter(..., merge_extra=True)` | 3.13 | ✅[^logging] |
| `QueueListener` in a `with` block; a second `start()` raises `RuntimeError` | 3.14 | ✅[^handlers][^whatsnew314] |
| `forkserver` as the default start method on POSIX (Portable Operating System Interface) systems such as Linux; `fork` the default nowhere | 3.14 | ✅[^mp] |
| `thread_inherit_context` flag (true on the free-threaded build, false otherwise) | 3.14 | ✅[^threading][^cmdline] |

The lab programs, both runners and every output are in [`research/python/logging-lab/`](../../../research/python/logging-lab/README.md): the set-up module `logsetup.py` that the steps print, and six scripts that check it. They ran twice natively on Windows with both CPython 3.15.2 builds and twice in the `python:3.15.2-slim` container ✅[^lab-win][^lab-linux].

## Steps
1. **Log through module loggers; keep libraries quiet.** Write `logger = logging.getLogger(__name__)` at the top of each module. A library may add a `NullHandler` to its top-level logger and nothing else: configuring handlers is the application's job, and a library that adds its own interferes with that ✅[^howto][^cookbook]. In the lab a library that added a `StreamHandler` printed each of its records twice once the application configured logging (`lib: mylib.client retrying request`, then `app: mylib.client retrying request`); with a `NullHandler` it printed once ✅[^lab-win]. Without any configuration, warnings go to `lastResort` on `sys.stderr` unless the library added a `NullHandler` ✅[^howto]; the lab printed `'retrying request\n'` without it and nothing with it ✅[^lab-win]. There is no point in passing loggers around or keeping them as class attributes, because `getLogger(name)` returns the same logger everywhere, and creating one per connection or per file wastes memory, because loggers are never freed ✅[^cookbook]: 1,000 `getLogger(f"conn.{i}")` calls left 1,000 more `Logger` objects after `gc.collect()` ✅[^lab-win]. Use a filter or an adapter for per-connection data (step 3).

2. **Write the whole configuration as one dictionary.** `dictConfig` is the recommended way for new applications, and the dictionary can come from code, JSON or YAML ✅[^howto]. The dictionary below is `config()` in the lab's `logsetup.py` ✅[^lab-win]:
   ```python
   {
       "version": 1,
       "disable_existing_loggers": False,
       "filters": {"request_id": {"()": RequestIdFilter}},
       "formatters": {
           "text": {"format": "%(levelname)s %(name)s [%(request_id)s] %(message)s"},
           "json": {"()": JsonFormatter},
       },
       "handlers": {
           "console": {"class": "logging.StreamHandler", "level": "WARNING",
                       "formatter": "text", "stream": "ext://sys.stdout"},
           "file": {"class": "logging.handlers.RotatingFileHandler",
                    "filename": "app.jsonl", "maxBytes": 10_000_000,
                    "backupCount": 5, "encoding": "utf-8", "formatter": "json"},
           "queue": {"class": "logsetup.StructuredQueueHandler",
                     "handlers": ["console", "file"],
                     "respect_handler_level": True,
                     "filters": ["request_id"]},
       },
       "root": {"level": "INFO", "handlers": ["queue"]},
   }
   ```
   What each choice does:
   - `"disable_existing_loggers": False`. Left out, it defaults to true and disables every non-root logger that already exists and is not named in the configuration ✅[^config][^howto]. In the lab a logger created before `dictConfig` reported `disabled=True` and its record was lost; with `False` both records arrived ✅[^lab-win].
   - `"()"` names a factory to call instead of a class, `ext://sys.stdout` refers to an object outside the dictionary, and every key a handler entry does not use itself is passed to the handler's constructor ✅[^config].
   - Under `queue`, `handlers` lists the handlers the listener feeds; `queue` and `listener` are optional, and without them `dictConfig` uses an unbounded `queue.Queue` and a plain `QueueListener` ✅[^config].
   - `"respect_handler_level": True` is read by `dictConfig` and passed to the listener, although the `logging.config` page does not list the key ✅[^src-config]. It matters: `Logger.callHandlers()` compares a record's level with each handler's level, but `Handler.handle()`, which the listener calls, does not ✅[^src-init], so without the flag the listener gives every record to every handler ✅[^cookbook][^handlers]. In the lab a `WARNING` handler behind the listener received the `INFO` record too when the key was absent or false, and only the `WARNING` record when it was true ✅[^lab-win].
   - Load configuration only from a trusted source: `dictConfig` imports and calls whatever callables the dictionary names ✅[^config].

3. **Attach context with a `contextvars` filter on the `QueueHandler`.** A context variable is a value that each `asyncio` task and each thread sees its own copy of; `asyncio` supports it without set-up, and `create_task()` gives each task a copy of the current context ✅[^contextvars][^asyncio-task]. Set it once per request, and read it in a filter:
   ```python
   request_id = contextvars.ContextVar("request_id", default="-")

   class RequestIdFilter(logging.Filter):
       def filter(self, record):
           record.request_id = request_id.get()
           return True
   ```
   Filters on a handler run before that handler emits ✅[^logging], so where the filter sits decides which thread reads the variable. On the `QueueHandler` it runs in the task that logs; on a handler behind the listener it runs in the listener thread, which has no request. In the lab three interleaved tasks logged 9 records: all 9 carried the right ID with the filter on the `QueueHandler`, and all 9 carried `-` with the same filter on the target handler ✅[^lab-win][^lab-linux]. The record's `taskName` (here `task-req-1`) is filled in either way, because the logger sets it when it creates the record ✅[^logging][^lab-win].

   Work handed to another thread keeps the ID only if the context goes with it. `asyncio.to_thread()` propagates the current context ✅[^asyncio-task]. A `threading.Thread` starts with a copy of the caller's context only when `sys.flags.thread_inherit_context` is true, which is the default on the free-threaded build only; `Thread(context=contextvars.copy_context())` sets it explicitly ✅[^threading][^cmdline]. Results from the lab, one request after another, with a one-thread `ThreadPoolExecutor` ✅[^lab-win][^lab-linux]:

   | Hand-off from request `req-2` | Default build (Windows, Linux) | Free-threaded build (Windows) |
   |---|---|---|
   | `threading.Thread(...).start()` | `-` | `req-2` |
   | `threading.Thread(..., context=contextvars.copy_context())` | `req-2` | `req-2` |
   | `await asyncio.to_thread(...)` | `req-2` | `req-2` |
   | `await loop.run_in_executor(pool, func, ...)` | `-` | `req-1`: the pool's thread was created during `req-1` and kept that context |
   | `await loop.run_in_executor(pool, contextvars.copy_context().run, func, ...)` | `req-2` | `req-2` |

   So hand the context over explicitly: `asyncio.to_thread()`, `Thread(context=...)`, or `copy_context().run` in front of the function given to an executor.

   For data that belongs to one object rather than one request (a connection, a job), a `LoggerAdapter` adds its `extra` dictionary to every call ✅[^cookbook]. By default it ignores the `extra` of an individual call; `merge_extra=True` (3.13) merges both ✅[^logging]. The lab printed `query sent conn=c-7 user=?` without and `query sent conn=c-7 user=u-1` with `merge_extra=True` ✅[^lab-win].

4. **Write JSON lines, and keep the traceback out of the message.** The cookbook's simplest structured form is a message object whose `__str__` returns JSON, giving `message 1 >>> {"foo": "bar", "num": 123, "fnum": 123.456}` in the lab ✅[^cookbook][^lab-win]. For one JSON object per line, use a formatter that writes the record's standard fields plus every attribute added through `extra=` or a filter (`JsonFormatter` in `logsetup.py`, which passes `default=str` to `json.dumps` so that a `Decimal` or a `date` becomes a string) ✅[^lab-win]. Behind a queue, also replace `QueueHandler.prepare()`: the stock one formats the record with the queue handler's own formatter, puts the result, traceback included, into `msg` and `message`, and clears `args`, `exc_info` and `exc_text` (and `stack_info`), so a formatter behind the listener can no longer format the exception itself ✅[^handlers][^src-handlers]:
   ```python
   class StructuredQueueHandler(logging.handlers.QueueHandler):
       def prepare(self, record):
           record = copy.copy(record)
           record.message = record.msg = record.getMessage()
           record.args = None
           if record.exc_info:
               record.exc_text = logging.Formatter().formatException(record.exc_info)
               record.exc_info = None
           return record
   ```
   In the lab all 3 lines (an `extra` dictionary, a message with a newline, an exception) parsed with `json.loads`, the exception record had an `exc` key from `Traceback (most recent call last):` to `KeyError: 'missing'`, and the newline stayed inside the JSON string, while the text console printed it as two lines. With the stock `QueueHandler`, the same formatter wrote no `exc` key and a 6-line `message` ending in `KeyError: 'missing'` ✅[^lab-win][^lab-linux]. Keep merging `msg % args` in `prepare()`: a record that skips it is formatted later in the listener thread, and the lab's `cart %s` record then showed `['apple', 'pear']`, a change made after the call, instead of `['apple']` ✅[^lab-win].

5. **Apply it once at start-up; start and stop the listener yourself.**
   ```python
   def setup_logging(**kwargs):
       logging.config.dictConfig(config(**kwargs))
       listener = logging.getHandlerByName("queue").listener
       listener.start()                  # dictConfig creates it but does not start it
       atexit.register(listener.stop)    # runs before logging's own shutdown hook
       return listener
   ```
   `dictConfig` stores the listener in the handler's `listener` attribute ✅[^config][^handlers], and the 3.15.2 source creates it without starting it ✅[^src-config]: in the lab 2 records stayed in the queue, unhandled, until `start()` ✅[^lab-win]. The listener's thread is a daemon thread ✅[^src-handlers], and daemon threads are stopped abruptly at shutdown ✅[^threading]; records still queued when the program exits without `stop()` are not processed ✅[^handlers]. Exit handlers run in reverse order of registration ✅[^atexit] and `logging` registers its `shutdown()` when it is imported ✅[^logging], so a `listener.stop` registered later runs first, then `shutdown()` flushes and closes the handlers. In scripts, `with QueueListener(q, handler):` (3.14) starts and stops it ✅[^handlers]; a second `start()` raised `RuntimeError: Listener already started` in the lab ✅[^lab-win].

   What the queue buys: the caller's thread only prepares the record and puts it on the queue, and the handlers run in the listener's thread ✅[^handlers]. The lab held the file handler's `emit()` on a closed gate: through the queue, logging calls 2 and 3 returned while `emit()` of record 1 was still blocked in thread `Thread-2 (_monitor)`; attached directly, the same handler ran in `MainThread` and the call returned only after the gate opened ✅[^lab-win][^lab-linux]. The cookbook recommends this set-up for `asyncio` applications, because a network or even a file handler called from the event loop can block it ✅[^cookbook]. With a bounded queue that is full, `QueueHandler` calls `handleError()`, which drops the record silently when `logging.raiseExceptions` is false ✅[^handlers].

6. **Worker processes: send records to the parent's queue.** Logging to one file from several processes is not supported, because Python has no standard way to serialize access to a file across processes; the cookbook's answers include a queue to one process and a `SocketHandler` to a separate listener process ✅[^cookbook]. With `ProcessPoolExecutor`, create the queue with a manager and configure each worker in the pool's initializer, which runs at the start of every worker process ✅[^cookbook][^futures]:
   ```python
   def worker_logging(queue, level=logging.INFO):
       root = logging.getLogger()
       for h in root.handlers[:]:          # handlers inherited through fork, if any
           root.removeHandler(h)
       handler = StructuredQueueHandler(queue)
       handler.addFilter(RequestIdFilter())
       root.addHandler(handler)
       root.setLevel(level)

   with multiprocessing.Manager() as manager:
       q = manager.Queue()
       setup_logging(queue=q)               # the parent's listener reads the same queue
       with ProcessPoolExecutor(max_workers=4, initializer=worker_logging,
                                initargs=(q,)) as pool:
           ...
   ```
   In the lab 8 jobs of 50 records each ran in a pool of 4 workers, with the parent rotating the file at 20,000 bytes: every run found 400 of 400 job records, none duplicated, none with a wrong request ID, all 406 lines valid JSON, and every file under 20,000 bytes, on Windows (`spawn`, both builds) and on Linux (`forkserver`, `spawn` and `fork`) ✅[^lab-win][^lab-linux]. A `multiprocessing.Queue` also worked when passed through `initargs`, but passed to `submit()` it failed with `RuntimeError: Queue objects should only be shared between processes through inheritance` ✅[^lab-win][^lab-linux].

   The start method decides what a worker inherits. `spawn` (the default on Windows and macOS) and `forkserver` (the default on Linux since 3.14) start workers without the parent's logging set-up; `fork` copies the parent, and it warns when the parent has threads ✅[^mp][^futures]. Under `spawn` and `forkserver` each lab worker started with no root handlers (`[]`); under `fork` it started with the parent's `StructuredQueueHandler`, and `-W default::DeprecationWarning` showed `This process (pid=8) is multi-threaded, use of fork() may lead to deadlocks in the child.` (run 1) ✅[^lab-win][^lab-linux]. That is why `worker_logging()` removes inherited handlers first. Two more rules from the `QueueHandler` page: with processes, use `multiprocessing.Queue` rather than `SimpleQueue`; and do not feed `multiprocessing`'s own internal logger into a `QueueHandler` that uses the same `multiprocessing.Queue`, because the queue logs at `DEBUG` as it works, which can deadlock or recurse ✅[^handlers]. Under Gunicorn or uWSGI, which start the worker processes themselves, the cookbook advises a `SocketHandler` to a listener in a separate process instead of file handlers in the workers ✅[^cookbook].

7. **Let one process rotate each file.** `RotatingFileHandler` rolls over when the next record would bring the file to `maxBytes`, renames `app.log` to `app.log.1` (shifting older backups up) and never rolls over when either `maxBytes` or `backupCount` is 0 ✅[^handlers][^src-handlers]. `TimedRotatingFileHandler` rolls over on time intervals, but only when a record is emitted ✅[^handlers]. `namer` and `rotator` customize the backup name and the rotation, for example to compress backups ✅[^handlers][^cookbook]. If an external tool such as `logrotate` moves the file, use `WatchedFileHandler`, which reopens the file when its device or inode changes; it is for Unix-like systems only, because on Windows open log files cannot be moved or renamed ✅[^handlers]. Never point two handlers at one file, in one process or in two: the cookbook lists this as a pattern to avoid, with garbled output, renames that silently fail, and records that end up in unexpected places or are lost ✅[^cookbook]. The lab ran each case with 10 backups of 120 bytes, enough for a single writer to keep every record ✅[^lab-win][^lab-linux]:

   | Case | Windows (both builds) | Linux container |
   |---|---|---|
   | One process, two handlers on `app.log`, 12 records (24 lines expected) | 4 `PermissionError: [WinError 32]` logging errors on the rename to `app.log.1`; 20 lines in `app.log`, `.2`, `.4`, `.6` (130 bytes each, above the limit); 4 records written once instead of twice | No error; 24 lines over 7 files of 25 to 125 bytes; copies of one record split across files |
   | Two processes; the child keeps `app.log` open while the parent writes P00–P19 | 17 logging errors in the parent; P03–P19 lost | No error; nothing lost, but the child's C2 went into `app.log.6`, the oldest backup |
   | The same with `backupCount=2` | The same 17 errors and P03–P19 lost | No error; C2, the second-newest record, lost with the deleted backup while older P15–P19 were kept |

   On Windows, each of the parent's 17 rollover attempts failed while the child held the file open, and each failure dropped the record being written ✅[^lab-win]. The fix is the set-up of steps 5 and 6: one listener, one file handler, one process.

8. **Decide how logging errors surface.** Exceptions raised while emitting go to `handleError()`, which prints a traceback to `sys.stderr` while `logging.raiseExceptions` is true (the default) and drops them silently when it is false; the HOWTO advises false for production ✅[^howto]. The rotation failures of step 7 appeared only through that traceback (`--- Logging error ---`) ✅[^lab-win], so if you set it to false, watch the log files' sizes and backups by other means.

## Verify
Run the lab from `research/python/logging-lab/` (`python -E -s <script>`; the runners do every script) and compare with the recorded outputs, or apply the same checks to your application:

| Check | Command | Expected (recorded on 2026-12-03) |
|---|---|---|
| `dictConfig` does not start the listener | `lab_queue.py`, part A | `before start(): handled = 0 \| waiting in queue = 2`, then `after start() and stop(): handled = 2 \| waiting in queue = 0` ✅[^lab-win][^lab-linux] |
| A logging call does not wait for the handler | `lab_queue.py`, part B | `calls 2 and 3 returned while emit of record 1 was blocked: True` and `emit threads: ['Thread-2 (_monitor)']` ✅[^lab-win][^lab-linux] |
| Handler levels are respected behind the listener | `lab_queue.py`, part D | `respect_handler_level=True   handler level WARNING: received ['a WARNING record']` ✅[^lab-win] |
| Each record carries its own request ID | `lab_context.py`, part A | `records: 9, wrong request_id: 0` ✅[^lab-win][^lab-linux] |
| Every worker record reaches the one file | `lab_processpool.py default manager` | `job records: 400 of 400 expected, distinct: 400, duplicated: 0, wrong request_id: 0` and `lines: 406, not valid JSON: 0` ✅[^lab-win][^lab-linux] |
| Every line is one JSON object | `lab_json.py`, part A | `lines: 3, not valid JSON: 0` ✅[^lab-win][^lab-linux] |
| The listener runs in your application | After start-up: `type(logging.getHandlerByName("queue").listener).__name__` and `[t.name for t in threading.enumerate()]` | `QueueListener`, and a thread name ending in `(_monitor)`, as in the lab's `Thread-2 (_monitor)` ✅[^lab-win] |
| Your file is complete and parses | Log one last record just before exit, then read the file with `json.loads` line by line | The last record is in the file, and no line raises `ValueError` |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| Nothing is written after `dictConfig`, and no error | The queue handler's listener was never started; records wait in the queue ✅[^lab-win] | `logging.getHandlerByName("queue").listener.start()` after `dictConfig` (step 5) |
| The last records before exit are missing | The listener's daemon thread was stopped at exit with records still queued ✅[^handlers][^src-handlers] | `atexit.register(listener.stop)`, or `stop()` on every exit path |
| A handler set to `WARNING` prints `INFO` records | Records come through a `QueueListener`, which ignores handler levels by default ✅[^cookbook][^lab-win] | `"respect_handler_level": True` in the queue handler's entry ✅[^src-config] |
| A module's log calls vanish after `dictConfig` | `disable_existing_loggers` defaulted to true and disabled loggers created before the call ✅[^config][^lab-win] | `"disable_existing_loggers": False` |
| `request_id` is `-` in every record | The filter sits on a handler behind the listener, so it runs in the listener thread ✅[^lab-win] | Put the filter on the `QueueHandler` (step 3) |
| `request_id` is `-`, or another request's ID, for work done in a thread | A plain `Thread` (default build) or an executor thread does not carry the request's context; on the free-threaded build a pool thread keeps the context of the request that created it ✅[^threading][^lab-win] | `asyncio.to_thread()`, `Thread(context=contextvars.copy_context())`, or submit `contextvars.copy_context().run` |
| JSON lines have the traceback inside `message` and no exception field | The stock `QueueHandler.prepare()` merged it into the message ✅[^handlers][^lab-win] | Override `prepare()` as `StructuredQueueHandler` does (step 4) |
| A logged list or object shows changes made after the call | The record was enqueued without merging `msg % args`, then formatted later in the listener thread ✅[^lab-win] | Keep the `getMessage()` merge in `prepare()` |
| Each library record appears twice | The library added its own handler and the record also propagates to the application's root handler ✅[^lab-win] | Libraries add only `NullHandler` ✅[^cookbook] |
| `--- Logging error ---` with `PermissionError: [WinError 32]` on `app.log` → `app.log.1` (Windows) | Another handler or process holds the file open during rollover; the record being written is lost ✅[^lab-win] | One writer per file (steps 6 and 7) |
| Records in old backups, backups smaller than `maxBytes`, or recent records missing (Linux, no error) | Two handlers or processes rotate the same file; renames succeed while the other side keeps writing to the renamed or deleted file ✅[^cookbook][^lab-linux] | One writer per file (steps 6 and 7) |
| `RuntimeError: Queue objects should only be shared between processes through inheritance` | A `multiprocessing.Queue` was passed to `submit()` or `map()` ✅[^lab-win][^lab-linux] | `multiprocessing.Manager().Queue()` ✅[^cookbook], or pass the queue through `initargs` |
| Garbled lines, or a file that keeps growing despite rotation, after workers were started with `fork` (Linux) | `fork` copies the parent's handlers into each worker, so parent and children hold the same open file ✅[^cookbook][^lab-linux] | Remove inherited handlers in the initializer, or use `spawn` or `forkserver` ✅[^mp] |
| `RuntimeError: Listener already started` | `start()` called twice, for example by both `setup_logging()` and a `with` block (3.14 and later) ✅[^handlers][^lab-win] | Start each listener once |
| Records from a bounded queue disappear under load | The queue was full, and `handleError()` dropped them ✅[^handlers] | Use an unbounded queue, or subclass `QueueHandler.enqueue()` to block or time out ✅[^handlers] |

## Rollback
Stop the listener (`listener.stop()`) so queued records are written, then replace the configuration: `logging.basicConfig(force=True, ...)` removes and closes the root logger's existing handlers before adding its own ✅[^logging]. Loggers that an earlier `dictConfig` disabled stay disabled: `basicConfig()` does not touch them, and only a later `dictConfig` that names them, or that sets `disable_existing_loggers` to false, enables them again ✅[^src-config][^src-init].

## Takeaways
- Configure logging once, in the entry point, with one `dictConfig` dictionary; libraries add only `NullHandler`. [rule-candidate]
- Put a `QueueHandler` on the root logger and start its listener yourself; register `listener.stop` with `atexit`. [rule-candidate]
- Set `disable_existing_loggers` to `False` and `respect_handler_level` to `True` in every `dictConfig` that uses a queue. [rule-candidate]
- Read context variables in a filter on the `QueueHandler`, never behind the listener, and hand context to threads explicitly. [rule-candidate]
- One process writes and rotates each log file; worker processes send records to it through a queue. [rule-candidate]
- For JSON output behind a queue, override `QueueHandler.prepare()` so the traceback stays a separate field.

## Verification status
- Verified: 101 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab, native Windows: Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel Core i7-10750H; python.org CPython 3.15.2 default build (`tags/v3.15.2:5e58eaa`) and free-threaded build, each script run with `-E -s` by `run_native.ps1`, twice, on 2026-12-03; programs and outputs `out/win-*.txt` in [research/python/logging-lab](../../../research/python/logging-lab/README.md). Rank 1 (primary measurement). Backs: Summary, Goal & prerequisites, Steps 1–8, Verify, Troubleshooting. [^lab-win]
- Lab, Linux container: the `python:3.15.2-slim` image by digest `sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5` (linux/amd64, CPython 3.15.2 default build) under Docker Desktop 29.9.2 on the same machine, `--network none`, each script run with `-E -s` by `run_container.sh`, twice, on 2026-12-03, including the pool under `forkserver`, `spawn` and `fork`; outputs `out/linux-*.txt` in the same folder. Rank 1 (primary measurement). Backs: Summary, Steps 3–7, Verify, Troubleshooting. [^lab-linux]
- [Logging HOWTO](https://docs.python.org/3/howto/logging.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Steps 1, 2, 8 (library advice, `lastResort`, dictConfig as the recommended method, `disable_existing_loggers` default, `raiseExceptions`). [^howto]
- [Logging Cookbook](https://docs.python.org/3/howto/logging-cookbook.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Steps 1–7 (patterns to avoid, handlers that block, `respect_handler_level`, `asyncio` note, `LoggerAdapter`, structured logging, logging from several processes, `ProcessPoolExecutor` with a manager queue, Gunicorn and uWSGI, rotator and namer); Troubleshooting. [^cookbook]
- [logging.config — Logging configuration](https://docs.python.org/3/library/logging.config.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Goal & prerequisites (3.12 keys); Step 2 (schema, `()`, `ext://`, `disable_existing_loggers`, queue and listener keys, security); Step 5 (`listener` attribute); Rollback. [^config]
- [logging.handlers — Logging handlers](https://docs.python.org/3/library/logging.handlers.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Goal & prerequisites; Steps 2, 4–7 (`QueueHandler.prepare`, `enqueue`, bounded queues, `QueueListener` start, stop and `with`, `SimpleQueue` and the `multiprocessing` deadlock warning, rotating, timed and watched file handlers); Troubleshooting. [^handlers]
- [logging — Logging facility for Python](https://docs.python.org/3/library/logging.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Goal & prerequisites (3.12, 3.13 additions); Steps 3, 5 (filters on handlers, `taskName`, `LoggerAdapter` and `merge_extra`, `shutdown()` registered at import); Rollback (`basicConfig(force=True)`). [^logging]
- [multiprocessing — Process-based parallelism](https://docs.python.org/3/library/multiprocessing.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Goal & prerequisites; Step 6 (start methods and their defaults, the `fork` warning); Troubleshooting. [^mp]
- [concurrent.futures — Launching parallel tasks](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Step 6 (`initializer`, `mp_context`, the 3.12 `fork` warning, the 3.14 default change). [^futures]
- [contextvars — Context Variables](https://docs.python.org/3/library/contextvars.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Step 3 (`asyncio` support). [^contextvars]
- [Coroutines and Tasks](https://docs.python.org/3/library/asyncio-task.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Step 3 (`create_task` copies the context; `to_thread` propagates it). [^asyncio-task]
- [threading — Thread-based parallelism](https://docs.python.org/3/library/threading.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Goal & prerequisites; Steps 3, 5 (`Thread(context=)` and `thread_inherit_context`; daemon threads stop abruptly); Troubleshooting. [^threading]
- [Command line and environment](https://docs.python.org/3/using/cmdline.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Goal & prerequisites; Step 3 (`-X thread_inherit_context` and its defaults). [^cmdline]
- [atexit — Exit handlers](https://docs.python.org/3/library/atexit.html) — Python Software Foundation, living (3.15.2). Rank 1. Backs: Step 5 (reverse order of exit handlers). [^atexit]
- [What's new in Python 3.14](https://docs.python.org/3/whatsnew/3.14.html) — Python Software Foundation, 2025. Rank 1. Backs: Goal & prerequisites (`QueueListener` context manager and `RuntimeError`). [^whatsnew314]
- [Lib/logging/config.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/logging/config.py) — CPython developers, 2026. Rank 1. Backs: Steps 2, 5 (`respect_handler_level` key; the listener is created, not started); Troubleshooting. Identical to the copy in the lab's python.org install. [^src-config]
- [Lib/logging/handlers.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/logging/handlers.py) — CPython developers, 2026. Rank 1. Backs: Steps 4, 5 (`QueueHandler.prepare` clears `stack_info` too; the listener thread is a daemon); Troubleshooting. Identical to the lab's copy. [^src-handlers]
- [Lib/logging/__init__.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/logging/__init__.py) — CPython developers, 2026. Rank 1. Backs: Step 2 (`callHandlers` checks handler levels, `Handler.handle` does not); Rollback (`basicConfig()` leaves `disabled` alone). Identical to the lab's copy. [^src-init]

## Related
- `python/tooling/testing-debugging-and-profiling.md` — logging basics: levels, `basicConfig()`, the hierarchy, `lastResort`.
- `python/best-practices/testing-logging-and-debugging.md` — `PY-Q7` to `PY-Q10`: one logger per module, lazy arguments, `logger.exception`, a queue for slow handlers, with timings.
- `python/concurrency/threads-processes-and-the-gil.md` — processes, start methods and the free-threaded build.
- `python/concurrency/asyncio-coroutines-and-tasks.md` — tasks and context variables in `asyncio`.
- `operations/structured-logging.md` — event names, correlation fields and redaction in any language.

"""Helpers shared by the lab scripts (not part of the application set-up)."""
import logging
import multiprocessing
import platform
import sys
import threading


def banner(name):
    gil = sys._is_gil_enabled() if hasattr(sys, "_is_gil_enabled") else True
    print(f"== {name}")
    print(f"python {platform.python_version()} {platform.system()} "
          f"{platform.machine()} gil_enabled={gil} "
          f"thread_inherit_context={sys.flags.thread_inherit_context} "
          f"default_start_method={multiprocessing.get_start_method()}")


class Collect(logging.Handler):
    """Keeps (message, request_id, record's thread, emitting thread) tuples."""

    def __init__(self, level=logging.NOTSET):
        super().__init__(level)
        self.items = []

    def emit(self, record):
        self.items.append((record.getMessage(),
                           getattr(record, "request_id", None),
                           record.threadName,
                           threading.current_thread().name,
                           getattr(record, "taskName", None)))


def reset_logging():
    """Remove every handler and filter from the root logger and named loggers."""
    for lg in [logging.getLogger()] + [
            l for l in logging.Logger.manager.loggerDict.values()
            if isinstance(l, logging.Logger)]:
        for h in lg.handlers[:]:
            lg.removeHandler(h)
            h.close()
        for f in lg.filters[:]:
            lg.removeFilter(f)
        lg.disabled = False
        lg.propagate = True
        lg.setLevel(logging.NOTSET)
    logging.getLogger().setLevel(logging.WARNING)

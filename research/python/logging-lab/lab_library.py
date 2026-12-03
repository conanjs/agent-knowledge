"""T-112 lab 6: the cookbook's patterns to avoid, run.

  A. A library that adds its own StreamHandler, inside an application that
     configures logging: every library record is printed twice.
  B. Without any application configuration: a NullHandler on the library's
     top logger silences it; with no handler at all, lastResort prints.
  C. A logger per connection: loggers are never freed.
"""
import contextlib
import gc
import io
import logging
import sys

from labutil import banner, reset_logging


def library_call():
    logging.getLogger("mylib.client").warning("retrying request")


def part_a():
    print("\n-- A. a library that adds a StreamHandler")
    for library_handler in (logging.StreamHandler(sys.stdout), logging.NullHandler()):
        logging.getLogger("mylib").addHandler(library_handler)          # library import
        logging.basicConfig(stream=sys.stdout, format="app: %(name)s %(message)s",
                            force=True)                                  # application
        library_handler.setFormatter(logging.Formatter("lib: %(name)s %(message)s"))
        print(f"  library adds {type(library_handler).__name__}:")
        library_call()
        reset_logging()


def part_b():
    print("\n-- B. no application configuration")
    for library_handler in (None, logging.NullHandler()):
        if library_handler:
            logging.getLogger("mylib").addHandler(library_handler)
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            library_call()
        name = type(library_handler).__name__ if library_handler else "no handler"
        print(f"  {name:<12} stderr: {err.getvalue()!r}")
        reset_logging()


def part_c():
    print("\n-- C. one logger per connection")
    def count():
        return sum(isinstance(v, logging.Logger)
                   for v in logging.Logger.manager.loggerDict.values())
    before = count()
    for i in range(1000):
        logging.getLogger(f"conn.{i}").debug("opened")
    gc.collect()
    print(f"  Logger objects before: {before}, after 1,000 connections "
          f"and gc.collect(): {count()}")


if __name__ == "__main__":
    banner("lab_library.py")
    part_a(); part_b(); part_c()

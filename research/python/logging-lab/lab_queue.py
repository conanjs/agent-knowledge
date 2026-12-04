"""T-112 lab 1: dictConfig with a QueueHandler and its 'listener' (3.12+).

Shows, by order of events and thread names (no timings):
  A. dictConfig creates the QueueListener but does not start it.
  B. Through the queue, the logging call returns while the slow handler is
     still blocked; the handler runs in the listener's thread.
  C. Attached directly, the call returns only after the handler finishes.
  D. Handler levels behind a listener: ignored unless respect_handler_level.
  E. disable_existing_loggers defaults to True.
  F. QueueListener as a context manager; start() twice (3.14).
"""
import logging
import logging.config
import logging.handlers
import threading

from labutil import Collect, banner, reset_logging

events = []          # (who, what) in the order they happened
gate = threading.Event()
entered = threading.Event()


class GateHandler(logging.Handler):
    """A handler whose emit() blocks until the gate opens (a stand-in for a
    slow network or disk write)."""

    def emit(self, record):
        events.append((threading.current_thread().name,
                       f"emit start {record.getMessage()!r} "
                       f"(record made in {record.threadName})"))
        entered.set()
        gate.wait()
        events.append((threading.current_thread().name,
                       f"emit end {record.getMessage()!r}"))


def queue_config(**queue_extra):
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "handlers": {
            "slow": {"()": GateHandler},
            "queue": {"class": "logging.handlers.QueueHandler",
                      "handlers": ["slow"], **queue_extra},
        },
        "root": {"level": "INFO", "handlers": ["queue"]},
    }


def part_a():
    print("\n-- A. dictConfig creates the listener but does not start it")
    collect = Collect()
    logging.config.dictConfig({
        "version": 1, "disable_existing_loggers": False,
        "handlers": {"collect": {"()": lambda: collect},
                     "queue": {"class": "logging.handlers.QueueHandler",
                               "handlers": ["collect"]}},
        "root": {"level": "INFO", "handlers": ["queue"]}})
    qh = logging.getHandlerByName("queue")
    print("queue handler:", type(qh).__name__, "| listener:", type(qh.listener).__name__,
          "| queue:", type(qh.queue).__module__ + "." + type(qh.queue).__name__)
    logging.getLogger("app").warning("one")
    logging.getLogger("app").warning("two")
    print("before start(): handled =", len(collect.items), "| waiting in queue =", qh.queue.qsize())
    qh.listener.start()
    qh.listener.stop()
    print("after start() and stop(): handled =", len(collect.items),
          "| waiting in queue =", qh.queue.qsize())
    reset_logging()


def part_b():
    print("\n-- B. through the queue: the call returns while emit() is blocked")
    events.clear(); gate.clear(); entered.clear()
    logging.config.dictConfig(queue_config())
    listener = logging.getHandlerByName("queue").listener
    listener.start()
    log = logging.getLogger("app")
    me = threading.current_thread().name
    log.warning("record 1")
    entered.wait()   # the listener thread is now inside emit(), held by the gate
    events.append((me, "log call 1 returned; emit of record 1 is blocked"))
    for i in (2, 3):
        log.warning("record %d", i)
        events.append((me, f"log call {i} returned"))
    events.append((me, "opens the gate"))
    gate.set()
    listener.stop()
    for who, what in events:
        print(f"  {who:<22} {what}")
    at = {what: i for i, (w, what) in enumerate(events)}
    print("calls 2 and 3 returned while emit of record 1 was blocked:",
          at["log call 3 returned"] < at["emit end 'record 1'"])
    print("every emit ended after the gate opened:",
          all(at[f"emit end 'record {i}'"] > at["opens the gate"] for i in (1, 2, 3)))
    print("emit threads:", sorted({w for w, what in events if what.startswith("emit")}))
    reset_logging()


def part_c():
    print("\n-- C. attached directly: the call waits for emit()")
    events.clear(); gate.clear(); entered.clear()
    log = logging.getLogger("direct")
    log.addHandler(GateHandler())
    log.propagate = False

    def opener():
        entered.wait()
        events.append((threading.current_thread().name, "opens the gate"))
        gate.set()

    t = threading.Thread(target=opener, name="opener")
    t.start()
    log.warning("record 1")
    events.append((threading.current_thread().name, "log call 1 returned"))
    t.join()
    for who, what in events:
        print(f"  {who:<22} {what}")
    reset_logging()


def part_d():
    print("\n-- D. a WARNING-level handler behind a listener")
    for rhl in (None, False, True):
        warn_only = Collect(level=logging.WARNING)
        extra = {} if rhl is None else {"respect_handler_level": rhl}
        logging.config.dictConfig({
            "version": 1, "disable_existing_loggers": False,
            "handlers": {"warn_only": {"()": lambda: warn_only, "level": "WARNING"},
                         "queue": {"class": "logging.handlers.QueueHandler",
                                   "handlers": ["warn_only"], **extra}},
            "root": {"level": "DEBUG", "handlers": ["queue"]}})
        listener = logging.getHandlerByName("queue").listener
        listener.start()
        logging.getLogger("app").info("an INFO record")
        logging.getLogger("app").warning("a WARNING record")
        listener.stop()
        label = "key absent" if rhl is None else f"respect_handler_level={rhl}"
        print(f"  {label:<28} handler level {logging.getLevelName(warn_only.level)}: "
              f"received {[m for m, *_ in warn_only.items]}")
        reset_logging()
    direct = Collect(level=logging.WARNING)
    logging.getLogger().addHandler(direct)
    logging.getLogger().setLevel(logging.DEBUG)
    logging.getLogger("app").info("an INFO record")
    logging.getLogger("app").warning("a WARNING record")
    print(f"  {'attached directly':<28} handler level WARNING: "
          f"received {[m for m, *_ in direct.items]}")
    reset_logging()


def part_e():
    print("\n-- E. disable_existing_loggers")
    for value in (None, False):
        early = logging.getLogger("lib.early")     # created before dictConfig
        collect = Collect()
        cfg = {"version": 1,
               "handlers": {"c": {"()": lambda: collect}},
               "root": {"level": "INFO", "handlers": ["c"]}}
        if value is not None:
            cfg["disable_existing_loggers"] = value
        logging.config.dictConfig(cfg)
        early.warning("from a logger created before dictConfig")
        logging.getLogger("lib.late").warning("from a logger created after dictConfig")
        label = "key absent" if value is None else f"disable_existing_loggers={value}"
        print(f"  {label:<31} lib.early.disabled={early.disabled} "
              f"received {[m for m, *_ in collect.items]}")
        reset_logging()


def part_f():
    print("\n-- F. QueueListener as a context manager; start() twice")
    import queue
    q = queue.SimpleQueue()
    collect = Collect()
    log = logging.getLogger("ctx")
    log.addHandler(logging.handlers.QueueHandler(q))
    log.propagate = False
    with logging.handlers.QueueListener(q, collect) as listener:
        log.warning("inside with")
        try:
            listener.start()
        except RuntimeError as e:
            print("  second start():", type(e).__name__, e)
    print("  after the with block: handled", [m for m, *_ in collect.items])
    reset_logging()


if __name__ == "__main__":
    banner("lab_queue.py")
    part_a(); part_b(); part_c(); part_d(); part_e(); part_f()

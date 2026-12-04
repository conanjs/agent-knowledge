"""T-112 lab 5: structured (JSON lines) output through the queue.

  A. logsetup.setup_logging(): extra fields, a newline in a message, an
     exception, a value json cannot encode; every line must parse.
  B. The same formatter behind the stock QueueHandler: its prepare() folds
     the traceback into the message and clears exc_info and exc_text.
  C. A message whose arguments change after the call: formatted when?
  D. The cookbook's StructuredMessage: JSON inside a text message.
"""
import datetime as dt
import decimal
import json
import logging
import logging.config
import logging.handlers
import os

from labutil import banner, reset_logging
import logsetup

log = logging.getLogger("app.orders")


def emit_samples():
    logsetup.request_id.set("req-42")
    log.info("order placed", extra={"order_id": 1001, "items": ["a", "b"],
                                    "total": decimal.Decimal("9.90"),
                                    "due": dt.date(2026, 12, 3)})
    log.warning("two\nlines")
    try:
        {}["missing"]
    except KeyError:
        log.exception("lookup failed")


def read(path):
    docs, bad = [], 0
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            try:
                docs.append(json.loads(line))
            except ValueError:
                bad += 1
    return docs, bad


def part_a():
    print("\n-- A. setup_logging(): JSON lines through StructuredQueueHandler")
    path = "orders.jsonl"
    if os.path.exists(path):
        os.remove(path)
    listener = logsetup.setup_logging(filename=path)
    emit_samples()
    listener.stop()
    docs, bad = read(path)
    print(f"  lines: {len(docs) + bad}, not valid JSON: {bad}")
    for d in docs:
        shown = {k: d[k] for k in d if k not in ("time", "process", "thread", "exc")}
        print("  ", json.dumps(shown, ensure_ascii=False))
        if "exc" in d:
            print(f"     exc: {d['exc'].splitlines()[0]} ... {d['exc'].splitlines()[-1]}")
    print(f"  keys of a record: {sorted(docs[0])}")
    reset_logging()


def part_b():
    print("\n-- B. the same JsonFormatter behind the stock QueueHandler")
    path = "stock.jsonl"
    if os.path.exists(path):
        os.remove(path)
    cfg = logsetup.config(filename=path)
    cfg["handlers"]["queue"]["class"] = "logging.handlers.QueueHandler"
    logging.config.dictConfig(cfg)
    listener = logging.getHandlerByName("queue").listener
    listener.start()
    emit_samples()
    listener.stop()
    docs, bad = read(path)
    d = docs[-1]
    print(f"  exception record: has 'exc' key: {'exc' in d}; "
          f"message has {len(d['message'].splitlines())} lines, first "
          f"{d['message'].splitlines()[0]!r}, last {d['message'].splitlines()[-1]!r}")
    reset_logging()


def part_c():
    print("\n-- C. arguments that change after the logging call")
    for cls in (logging.handlers.QueueHandler, logsetup.StructuredQueueHandler,
                "no prepare"):
        seen = []
        h = logging.Handler()
        h.emit = lambda record: seen.append(record.getMessage())
        q = __import__("queue").SimpleQueue()
        if cls == "no prepare":
            qh = logging.handlers.QueueHandler(q)
            qh.prepare = lambda record: record      # enqueue the record as is
        else:
            qh = cls(q)
        lg = logging.getLogger("c")
        lg.handlers[:] = [qh]
        lg.propagate = False
        cart = ["apple"]
        lg.warning("cart %s", cart)
        cart.append("pear")                        # changed after the call
        listener = logging.handlers.QueueListener(q, h)
        listener.start(); listener.stop()
        name = cls if isinstance(cls, str) else cls.__name__
        print(f"  {name:<24} listener formatted: {seen[0]!r}")
    reset_logging()


def part_d():
    print("\n-- D. the cookbook's StructuredMessage")

    class StructuredMessage:
        def __init__(self, message, /, **kwargs):
            self.message = message
            self.kwargs = kwargs

        def __str__(self):
            return "%s >>> %s" % (self.message, json.dumps(self.kwargs))

    out = []
    h = logging.Handler()
    h.setFormatter(logging.Formatter("%(message)s"))
    h.emit = lambda record: out.append(h.format(record))
    lg = logging.getLogger("d")
    lg.handlers[:] = [h]
    lg.propagate = False
    lg.warning(StructuredMessage("message 1", foo="bar", num=123, fnum=123.456))
    print("  ", out[0])
    reset_logging()


if __name__ == "__main__":
    banner("lab_json.py")
    part_a(); part_b(); part_c(); part_d()

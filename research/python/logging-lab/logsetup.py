"""Logging set-up for an application: dictConfig, a QueueHandler, a request ID.

Lab for tracker item T-112 (CPython 3.15.2). The entry point calls
setup_logging() once; every other module only does
    logger = logging.getLogger(__name__)
Worker processes call worker_logging(queue) from their initializer.
"""
import atexit
import contextvars
import copy
import datetime as dt
import json
import logging
import logging.config
import logging.handlers

# Set once per request (or task); read by the filter for every record.
request_id = contextvars.ContextVar("request_id", default="-")


class RequestIdFilter(logging.Filter):
    """Copy the current request ID into the record. Attach it to the
    QueueHandler, so it runs in the thread or task that logs."""

    def filter(self, record):
        record.request_id = request_id.get()
        return True


class StructuredQueueHandler(logging.handlers.QueueHandler):
    """A QueueHandler that keeps the traceback out of the message.

    The base prepare() folds the traceback into msg and clears exc_info and
    exc_text; this one merges msg % args (so the record pickles and later
    changes to the arguments cannot show up), keeps the traceback as text in
    exc_text, and drops exc_info (a traceback object does not pickle)."""

    def prepare(self, record):
        record = copy.copy(record)
        record.message = record.msg = record.getMessage()
        record.args = None
        if record.exc_info:
            record.exc_text = logging.Formatter().formatException(record.exc_info)
            record.exc_info = None
        return record


_STANDARD = set(vars(logging.makeLogRecord({}))) | {"message", "asctime"}


class JsonFormatter(logging.Formatter):
    """One JSON object per line: fixed keys, then every extra attribute."""

    def format(self, record):
        doc = {
            "time": dt.datetime.fromtimestamp(record.created, dt.UTC)
            .isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "process": record.processName,
            "thread": record.threadName,
        }
        doc.update((k, v) for k, v in vars(record).items() if k not in _STANDARD)
        if record.exc_info and not record.exc_text:
            record.exc_text = self.formatException(record.exc_info)
        if record.exc_text:
            doc["exc"] = record.exc_text
        return json.dumps(doc, default=str, ensure_ascii=False)


def config(filename="app.jsonl", max_bytes=10_000_000, backup_count=5, queue=None):
    """The dictConfig dictionary. Pass `queue` to share one with worker processes."""
    queue_handler = {
        "class": "logsetup.StructuredQueueHandler",
        "handlers": ["console", "file"],
        "respect_handler_level": True,   # otherwise handler levels are ignored
        "filters": ["request_id"],
    }
    if queue is not None:
        queue_handler["queue"] = queue
    return {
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
                     "filename": filename, "maxBytes": max_bytes,
                     "backupCount": backup_count, "encoding": "utf-8",
                     "formatter": "json"},
            "queue": queue_handler,
        },
        "root": {"level": "INFO", "handlers": ["queue"]},
    }


def setup_logging(**kwargs):
    """Apply the configuration, start the listener, stop it at exit."""
    logging.config.dictConfig(config(**kwargs))
    listener = logging.getHandlerByName("queue").listener
    listener.start()                 # dictConfig creates it but does not start it
    atexit.register(listener.stop)   # runs before logging's own shutdown hook
    return listener


def worker_logging(queue, level=logging.INFO):
    """Initializer for worker processes: every record goes to the parent."""
    root = logging.getLogger()
    for h in root.handlers[:]:       # handlers inherited through fork, if any
        root.removeHandler(h)
    handler = StructuredQueueHandler(queue)
    handler.addFilter(RequestIdFilter())
    root.addHandler(handler)
    root.setLevel(level)

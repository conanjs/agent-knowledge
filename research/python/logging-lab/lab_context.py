"""T-112 lab 2: a request ID from a contextvars filter, in asyncio tasks.

  A. Filter on the QueueHandler: each record carries its own task's ID,
     although the three tasks interleave.
  B. The same filter on the handler behind the listener: it runs in the
     listener thread and sees no request at all.
  C. Work handed to other threads from inside a request: threading.Thread,
     Thread(context=copy_context()), asyncio.to_thread, loop.run_in_executor
     and run_in_executor with copy_context().run (the result differs between
     the default and the free-threaded build, see thread_inherit_context).
  D. LoggerAdapter: the adapter's extra, and merge_extra (3.13).
"""
import asyncio
import concurrent.futures
import contextvars
import logging
import logging.config
import threading

from labutil import Collect, banner, reset_logging
from logsetup import RequestIdFilter, request_id

log = logging.getLogger("app.handler")


def configure(filter_on):
    collect = Collect()
    queue_cfg = {"class": "logging.handlers.QueueHandler", "handlers": ["collect"]}
    collect_cfg = {"()": lambda: collect}
    (queue_cfg if filter_on == "queue" else collect_cfg)["filters"] = ["request_id"]
    logging.config.dictConfig({
        "version": 1, "disable_existing_loggers": False,
        "filters": {"request_id": {"()": RequestIdFilter}},
        "handlers": {"collect": collect_cfg, "queue": queue_cfg},
        "root": {"level": "INFO", "handlers": ["queue"]}})
    listener = logging.getHandlerByName("queue").listener
    listener.start()
    return collect, listener


async def handle_request(rid):
    request_id.set(rid)                      # the task's own copy of the context
    for step in ("start", "middle", "end"):
        log.info("%s %s", rid, step)         # the message names the right ID
        await asyncio.sleep(0)               # let the other tasks run


async def three_requests():
    async with asyncio.TaskGroup() as tg:
        for rid in ("req-1", "req-2", "req-3"):
            tg.create_task(handle_request(rid), name=f"task-{rid}")


def report(collect):
    wrong = 0
    for msg, rid, rec_thread, emit_thread, task in collect.items:
        ok = msg.split()[0] == rid
        wrong += not ok
        print(f"  {msg:<14} request_id={rid:<6} taskName={task:<11} "
              f"emitted in {emit_thread:<20} {'ok' if ok else 'WRONG'}")
    print(f"  records: {len(collect.items)}, wrong request_id: {wrong}")


def part_a_b():
    for where in ("queue", "target"):
        label = ("on the QueueHandler (runs in the logging task)" if where == "queue"
                 else "on the handler behind the listener (runs in the listener thread)")
        print(f"\n-- {'A' if where == 'queue' else 'B'}. filter {label}")
        collect, listener = configure(where)
        asyncio.run(three_requests())
        listener.stop()
        report(collect)
        reset_logging()


def part_c():
    print("\n-- C. work handed to another thread from inside a request")
    collect, listener = configure("queue")
    pool = concurrent.futures.ThreadPoolExecutor(max_workers=1,
                                                 thread_name_prefix="pool")

    def blocking_work(how, rid):
        log.info("%s %s", rid, how)

    async def request(rid):
        request_id.set(rid)
        t = threading.Thread(target=blocking_work, args=("Thread", rid))
        t.start(); t.join()
        t = threading.Thread(target=blocking_work, args=("Thread(context=)", rid),
                             context=contextvars.copy_context())
        t.start(); t.join()
        await asyncio.to_thread(blocking_work, "to_thread", rid)
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(pool, blocking_work, "run_in_executor", rid)
        await loop.run_in_executor(pool, contextvars.copy_context().run,
                                   blocking_work, "executor+copy_context", rid)

    async def main():
        await request("req-1")     # the pool's one thread is created here
        await request("req-2")     # and reused here

    asyncio.run(main())
    pool.shutdown()
    listener.stop()
    for msg, rid, rec_thread, emit_thread, task in collect.items:
        ok = msg.split()[0] == rid
        print(f"  {msg:<32} request_id={rid:<6} thread={rec_thread:<28} "
              f"{'ok' if ok else 'WRONG'}")
    reset_logging()


def part_d():
    print("\n-- D. LoggerAdapter")
    collect = Collect()
    collect.setFormatter(logging.Formatter("%(message)s conn=%(conn)s user=%(user)s",
                                           defaults={"user": "?", "conn": "?"}))
    base = logging.getLogger("app.conn")
    base.addHandler(collect)
    base.propagate = False
    base.setLevel(logging.INFO)
    out = []
    collect.emit = lambda record: out.append(collect.format(record))
    for merge in (False, True):
        adapter = logging.LoggerAdapter(base, {"conn": "c-7"}, merge_extra=merge)
        adapter.info("query sent", extra={"user": "u-1"})
    print(f"  merge_extra=False -> {out[0]}")
    print(f"  merge_extra=True  -> {out[1]}")
    reset_logging()


if __name__ == "__main__":
    banner("lab_context.py")
    part_a_b(); part_c(); part_d()

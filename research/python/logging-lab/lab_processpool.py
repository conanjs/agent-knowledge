"""T-112 lab 3: ProcessPoolExecutor workers log to one file through a queue.

Usage: python -E -s lab_processpool.py [default|spawn|forkserver|fork] [manager|mp]

The parent owns the only file handler (behind its QueueListener); every
worker sends its records to the same queue. The file rotates at 20,000 bytes,
and every record must still be found exactly once, whole.
"""
import collections
import concurrent.futures
import glob
import json
import logging
import multiprocessing
import os
import sys

from labutil import banner
from logsetup import request_id, setup_logging, worker_logging

log = logging.getLogger("app.worker")
TASKS, PER_TASK, LOGFILE = 8, 50, "pool.jsonl"


def init(q):
    before = [type(h).__name__ for h in logging.getLogger().handlers]
    worker_logging(q)
    log.info("worker ready; root handlers it started with: %s", before)


def task(n):
    request_id.set(f"job-{n}")
    for i in range(PER_TASK):
        log.info("job %d record %d", n, i)
    return os.getpid()


def noop(q):
    return "ran"


def main(method, kind):
    for f in glob.glob(LOGFILE + "*"):
        os.remove(f)
    ctx = multiprocessing.get_context(None if method == "default" else method)
    print(f"start method: {ctx.get_start_method()} | queue: {kind}")
    manager = ctx.Manager() if kind == "manager" else None
    q = manager.Queue() if manager else ctx.Queue()
    listener = setup_logging(filename=LOGFILE, max_bytes=20_000, backup_count=50, queue=q)
    request_id.set("parent")
    logging.getLogger("app").info("parent: before the pool")
    with concurrent.futures.ProcessPoolExecutor(
            max_workers=4, mp_context=ctx, initializer=init, initargs=(q,)) as ex:
        pids = set(ex.map(task, range(TASKS)))
    logging.getLogger("app").info("parent: after the pool")
    listener.stop()                         # flush the queue before reading the file

    # oldest first: pool.jsonl.N ... pool.jsonl.1, then pool.jsonl
    files = sorted(glob.glob(LOGFILE + "*"),
                   key=lambda f: -int(f.rsplit(".", 1)[1]) if f[-1].isdigit() else 0)
    records, bad = [], 0
    for f in files:
        with open(f, encoding="utf-8") as fh:
            for line in fh:
                try:
                    records.append(json.loads(line))
                except ValueError:
                    bad += 1
    jobs = collections.Counter()
    mismatched = 0
    for r in records:
        if r["message"].startswith("job "):
            n = int(r["message"].split()[1])
            jobs[(n, int(r["message"].split()[3]))] += 1
            mismatched += r["request_id"] != f"job-{n}"
    ready = sorted({r["message"].split(": ", 1)[1] for r in records
                    if r["message"].startswith("worker ready")})
    job_procs = {r["process"] for r in records if r["message"].startswith("job ")}
    print(f"processes that ran jobs: {len(job_procs)}, all of them workers: "
          f"{'MainProcess' not in job_procs and os.getpid() not in pids}")
    print(f"files: {len(files)}, largest: {max(os.path.getsize(f) for f in files)} bytes (limit 20000)")
    print(f"lines: {len(records) + bad}, not valid JSON: {bad}")
    print(f"job records: {sum(jobs.values())} of {TASKS * PER_TASK} expected, "
          f"distinct: {len(jobs)}, duplicated: {sum(1 for c in jobs.values() if c > 1)}, "
          f"wrong request_id: {mismatched}")
    print(f"process names in the file: {len({r['process'] for r in records})}")
    print(f"handlers a worker started with: {ready}")
    print("parent records:", [r["message"] for r in records if r["process"] == "MainProcess"])

    q2 = ctx.Queue()
    with concurrent.futures.ProcessPoolExecutor(max_workers=1, mp_context=ctx) as ex:
        try:
            print("multiprocessing.Queue passed to submit():", ex.submit(noop, q2).result())
        except Exception as e:
            print("multiprocessing.Queue passed to submit():", type(e).__name__, e)
    if manager:
        manager.shutdown()


if __name__ == "__main__":
    banner("lab_processpool.py " + " ".join(sys.argv[1:]))
    main(sys.argv[1] if len(sys.argv) > 1 else "default",
         sys.argv[2] if len(sys.argv) > 2 else "manager")

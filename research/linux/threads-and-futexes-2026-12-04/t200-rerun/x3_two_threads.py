#!/usr/bin/env python3
"""T-200 X3: a Python process with 2 threads (main + 1 worker) that stays alive for ps and top.

Prints "pid=<getpid> main_tid=<gettid> worker_tid=<native id>" on one line, then sleeps
until killed (at most 30 s).
"""
import os, threading

ready, stop = threading.Event(), threading.Event()
ids = {}


def worker():
    ids["worker"] = threading.get_native_id()
    ready.set()
    stop.wait(30)


t = threading.Thread(target=worker, name="worker")
t.start()
ready.wait()
print(f"pid={os.getpid()} main_tid={threading.get_native_id()} worker_tid={ids['worker']}",
      flush=True)
t.join()

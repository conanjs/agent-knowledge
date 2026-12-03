"""asyncio synchronization and thread-bridging probes for python/concurrency/synchronization-deep-dive.md.
Run: python3.15 -I sync_asyncio.py"""
import asyncio, contextvars, os, signal, sys, threading, time

def head(tag): print(f"\n== {tag}", flush=True)

async def as1_event():
    head("AS1 Event: one signal releases every waiting task")
    go, started, t0 = asyncio.Event(), [], time.perf_counter()
    async def runner(i):
        await go.wait(); started.append((i, round(time.perf_counter() - t0, 2)))
    tasks = [asyncio.create_task(runner(i)) for i in range(5)]
    await asyncio.sleep(0.2); go.set(); await asyncio.gather(*tasks)
    print("all 5 started at:", sorted({t for _, t in started}))

async def as2_condition():
    head("AS2 Condition.wait_for: wait until the state is right")
    cond, stock, log = asyncio.Condition(), [], []
    async def consumer():
        async with cond:
            await cond.wait_for(lambda: len(stock) >= 3); log.append(f"took {stock[:3]}")
    async def producer():
        for i in range(3):
            await asyncio.sleep(0.05)
            async with cond:
                stock.append(i); log.append(f"put {i}"); cond.notify_all()
    await asyncio.gather(consumer(), producer())
    print(log)

async def as3_semaphores():
    head("AS3 Semaphore caps concurrency; BoundedSemaphore catches an extra release")
    sem, active, peak = asyncio.Semaphore(2), [0], [0]
    async def fetch():
        async with sem:
            active[0] += 1; peak[0] = max(peak[0], active[0]); await asyncio.sleep(0.05); active[0] -= 1
    await asyncio.gather(*(fetch() for _ in range(6)))
    print("most fetches at once:", peak[0])
    try:
        asyncio.BoundedSemaphore(2).release()
    except ValueError as e:
        print("BoundedSemaphore(2).release(): ValueError:", e)

async def as4_barrier():
    head("AS4 Barrier (3.11)")
    bar, log = asyncio.Barrier(3), []
    async def step(name, delay):
        await asyncio.sleep(delay); log.append(f"{name} arrived"); await bar.wait(); log.append(f"{name} passed")
    await asyncio.gather(step("a", 0.0), step("b", 0.05), step("c", 0.1))
    print(log)

async def as5_queue_shutdown():
    head("AS5 Queue.shutdown (3.13) ends the consumers")
    q, done = asyncio.Queue(), []
    async def consumer(name):
        while True:
            try:
                item = await q.get()
            except asyncio.QueueShutDown:
                done.append(f"{name}: QueueShutDown"); return
            done.append(f"{name}: {item}"); q.task_done()
    workers = [asyncio.create_task(consumer(n)) for n in ("w1", "w2")]
    for i in range(4): await q.put(i)
    await q.join(); q.shutdown(); await asyncio.gather(*workers)
    print(sorted(done))

async def as6_threads():
    head("AS6 waking the loop from another thread: unsafe call vs call_soon_threadsafe")
    loop = asyncio.get_running_loop()
    for mode in ("direct", "threadsafe"):
        fut = loop.create_future()
        def resolve():
            time.sleep(0.05)
            if mode == "direct": fut.set_result(time.perf_counter())       # wrong: not thread-safe
            else: loop.call_soon_threadsafe(fut.set_result, time.perf_counter())
        threading.Thread(target=resolve).start()
        try:
            sent = await asyncio.wait_for(fut, timeout=2)
            print(f"{mode:10s}: woke {time.perf_counter() - sent:.3f} s after the thread resolved the future")
        except TimeoutError:
            print(f"{mode:10s}: the waiting task did not wake within 2 s")
    async def compute(x):
        await asyncio.sleep(0.01); return x * 2
    result = []
    t = threading.Thread(target=lambda: result.append(asyncio.run_coroutine_threadsafe(compute(21), loop).result(timeout=5)))
    t.start()
    while t.is_alive(): await asyncio.sleep(0.01)
    print("run_coroutine_threadsafe from a thread returned:", result)

request_id = contextvars.ContextVar("request_id", default="-")
tl = threading.local()
async def as7_context():
    head("AS7 threading.local is shared by tasks on one thread; ContextVar is per task")
    seen = []
    async def handle(rid):
        tl.rid = rid; request_id.set(rid)
        await asyncio.sleep(0.01 * (3 - int(rid[-1])))      # let the other tasks run in between
        in_thread = await asyncio.to_thread(request_id.get)
        seen.append((rid, tl.rid, request_id.get(), in_thread))
    await asyncio.gather(*(handle(f"req{i}") for i in (1, 2)))
    for rid, local_val, ctx_val, thread_val in sorted(seen):
        print(f"{rid}: threading.local={local_val} ContextVar={ctx_val} ContextVar in to_thread={thread_val}")

async def as8_cancel_waiting():
    head("AS8 cancelling a task that waits for a lock leaves the lock consistent")
    lock = asyncio.Lock()
    async def holder():
        async with lock: await asyncio.sleep(0.1)
    async def waiter():
        async with lock: return "got it"
    h = asyncio.create_task(holder()); await asyncio.sleep(0)
    w = asyncio.create_task(waiter()); await asyncio.sleep(0.01)
    w.cancel()
    try:
        await w
    except asyncio.CancelledError:
        print("waiter cancelled; lock still held by holder:", lock.locked())
    await h
    print("after holder finished: locked =", lock.locked(), "| a new waiter gets it:", await asyncio.wait_for(waiter(), 1))

async def as9_signals():
    head("AS9 signal handlers run in the main thread")
    loop, got = asyncio.get_running_loop(), asyncio.Event()
    loop.add_signal_handler(signal.SIGUSR1, lambda: (print("SIGUSR1 handled in", threading.current_thread().name), got.set()))
    os.kill(os.getpid(), signal.SIGUSR1)
    await asyncio.wait_for(got.wait(), 2); loop.remove_signal_handler(signal.SIGUSR1)
    errs = []
    def from_thread():
        try:
            signal.signal(signal.SIGUSR2, lambda *a: None)
        except ValueError as e:
            errs.append(str(e))
    t = threading.Thread(target=from_thread); t.start(); t.join(5)
    print("signal.signal() from another thread: ValueError:", errs)

async def main():
    print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled())
    for step in (as1_event, as2_condition, as3_semaphores, as4_barrier, as5_queue_shutdown, as6_threads, as7_context, as8_cancel_waiting, as9_signals):
        await step()
asyncio.run(main())

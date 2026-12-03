import multiprocessing as mp, sys, threading, asyncio
print(sys.platform, sys.version.split()[0], "| start method:", mp.get_start_method())
if __name__ == "__main__":
    b = mp.BoundedSemaphore(2)
    try:
        b.release(); print("multiprocessing.BoundedSemaphore(2).release(): no error; get_value():", end=" ")
        try: print(b.get_value())
        except NotImplementedError as e: print("NotImplementedError", e)
    except ValueError as e:
        print("multiprocessing.BoundedSemaphore(2).release(): ValueError:", e)
    q = mp.Queue()
    print("multiprocessing.Queue has shutdown:", hasattr(q, "shutdown"), "| task_done:", hasattr(q, "task_done"), "| join:", hasattr(q, "join"))
    jq = mp.JoinableQueue()
    print("JoinableQueue has task_done/join/shutdown:", hasattr(jq, "task_done"), hasattr(jq, "join"), hasattr(jq, "shutdown"))
    c = mp.Condition(); print("multiprocessing.Condition has wait_for:", hasattr(c, "wait_for"))
    import inspect
    print("asyncio.Condition.wait_for signature:", inspect.signature(asyncio.Condition.wait_for), "| wait:", inspect.signature(asyncio.Condition.wait))
    v = mp.Value("i", 0); print("Value lock type:", type(v.get_lock()).__name__, v.get_lock())

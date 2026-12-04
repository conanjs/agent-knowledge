"""Process synchronization probes for python/concurrency/synchronization-deep-dive.md.
Run: python3.15 -I sync_processes.py  (macOS uses the spawn start method: everything runs under the __main__ guard)"""
import multiprocessing as mp, os, sys, time
from multiprocessing import shared_memory
from multiprocessing.managers import SharedMemoryManager

def add_unlocked(v, n):
    for _ in range(n): v.value += 1
def add_locked(v, n):
    for _ in range(n):
        with v.get_lock(): v.value += 1
def write_shared(name):
    shm = shared_memory.SharedMemory(name=name)
    shm.buf[:5] = b"hello"; shm.close()
def put_big(q):
    q.put(b"x" * 10_000_000)
def at_barrier(b, t0, out):
    arrived = time.perf_counter() - t0
    b.wait(timeout=10)
    out.put((round(arrived, 2), round(time.perf_counter() - t0, 2)))
def slow_arrival(b, t0, out, delay):
    time.sleep(delay); at_barrier(b, t0, out)
def echo(conn):
    msg = conn.recv(); conn.send({"echo": msg, "pid_differs": os.getpid() != msg["from"]}); conn.close()

def head(tag): print(f"\n== {tag}", flush=True)

if __name__ == "__main__":
    print(sys.version.split("\n")[0], "| start method:", mp.get_start_method(), "| cpu_count:", os.cpu_count())

    head("PR1 Value: += across 4 processes x 20,000, without and with get_lock(), three trials each")
    for fn in (add_unlocked, add_locked):
        totals = []
        for _ in range(3):
            v = mp.Value("i", 0)
            ps = [mp.Process(target=fn, args=(v, 20_000)) for _ in range(4)]
            [p.start() for p in ps]; [p.join(60) for p in ps]
            totals.append(v.value)
        print(f"{fn.__name__:12s} totals {totals} of 80000")

    # PR2, the cost of a Manager proxy, is timed with repetitions in bench_manager.py

    head("PR3 shared memory: attach by name, then close and unlink")
    shm = shared_memory.SharedMemory(create=True, size=16)
    p = mp.Process(target=write_shared, args=(shm.name,)); p.start(); p.join(30)
    print("parent reads what the child wrote:", bytes(shm.buf[:5]))
    shm.close(); shm.unlink()
    try:
        shared_memory.SharedMemory(name=shm.name)
    except FileNotFoundError:
        print("after unlink, attaching by name: FileNotFoundError")
    with SharedMemoryManager() as smm:
        sl = smm.ShareableList([1, 2.5, "ok", None])
        print("ShareableList:", list(sl), "| released when the manager block ends")

    head("PR4 joining a process before reading its queue")
    q = mp.Queue()
    p = mp.Process(target=put_big, args=(q,)); p.start()
    p.join(timeout=2)
    print("join(timeout=2) before get(): child still alive =", p.is_alive())
    data = q.get(timeout=10); p.join(timeout=10)
    print(f"after get() ({len(data)} bytes): alive = {p.is_alive()}, exit code = {p.exitcode}")

    head("PR5 a Barrier across processes")
    b, out, t0 = mp.Barrier(3), mp.Queue(), time.perf_counter()
    ps = [mp.Process(target=slow_arrival, args=(b, t0, out, d)) for d in (0.0, 0.3, 0.6)]
    [p.start() for p in ps]; res = sorted(out.get(timeout=30) for _ in ps); [p.join(30) for p in ps]
    print("(arrived s, released s):", res)

    head("PR6 a Pipe carries picklable objects between processes")
    parent, child = mp.Pipe()
    p = mp.Process(target=echo, args=(child,)); p.start()
    parent.send({"from": os.getpid(), "items": [1, 2, 3]})
    print(parent.recv(), "|", p.join(30) or p.exitcode)

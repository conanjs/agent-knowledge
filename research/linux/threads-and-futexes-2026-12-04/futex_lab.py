#!/usr/bin/env python3
"""Functional futex / NPTL lab (no timing claims). Linux x86-64 only.

Sections:
  A  raw futex(2) via ctypes syscall: EAGAIN, ETIMEDOUT, FUTEX_WAKE counts,
     FUTEX_PRIVATE_FLAG between threads and between processes
  B  threads as tasks: /proc/self/task, Tgid/Pid, gettid
  C  glibc pthread_mutex via ctypes: lock word 0/1/2, waiters parked in futex
  D  threading.Lock (CPython) waiters: which syscall they sit in
  E  robust futex list: get_robust_list, robust mutex whose owner died
"""
import ctypes, errno, mmap, os, sys, threading, time

libc = ctypes.CDLL(None, use_errno=True)
libc.syscall.restype = ctypes.c_long

SYS_futex, SYS_gettid, SYS_get_robust_list = 202, 186, 274   # x86-64
FUTEX_WAIT, FUTEX_WAKE, FUTEX_PRIVATE_FLAG = 0, 1, 128
INT_MAX = 2**31 - 1
FUTEX_OWNER_DIED, FUTEX_WAITERS = 0x40000000, 0x80000000


class timespec(ctypes.Structure):
    _fields_ = [("tv_sec", ctypes.c_long), ("tv_nsec", ctypes.c_long)]


def futex(addr, op, val, timeout_s=None):
    ts = None
    if timeout_s is not None:
        ts = ctypes.byref(timespec(int(timeout_s), int((timeout_s % 1) * 1e9)))
    ctypes.set_errno(0)
    r = libc.syscall(ctypes.c_long(SYS_futex), ctypes.c_void_p(addr),
                     ctypes.c_int(op), ctypes.c_int(val), ts,
                     ctypes.c_void_p(0), ctypes.c_int(0))
    e = ctypes.get_errno() if r == -1 else 0
    return r, (errno.errorcode.get(e, str(e)) if e else "-")


def gettid():
    return libc.syscall(ctypes.c_long(SYS_gettid))


def task_syscall(pid, tid):
    """First fields of /proc/<pid>/task/<tid>/syscall: nr, arg1 (uaddr), arg2 (op), arg3 (val)."""
    try:
        with open(f"/proc/{pid}/task/{tid}/syscall") as f:
            return f.read().split()[:4]
    except OSError as ex:
        return [f"ERR {ex.strerror}"]


def task_file(pid, tid, name):
    try:
        with open(f"/proc/{pid}/task/{tid}/{name}") as f:
            return f.read().strip()
    except OSError as ex:
        return f"ERR {ex.strerror}"


def wait_in_futex(pid, tids, addr=None, limit=5.0):
    """Poll until every tid shows syscall 202 (futex) [on addr]; return their lines."""
    end = time.monotonic() + limit
    while time.monotonic() < end:
        lines = {t: task_syscall(pid, t) for t in tids}
        ok = all(l and l[0] == "202" and (addr is None or int(l[1], 16) == addr)
                 for l in lines.values())
        if ok:
            return lines
        time.sleep(0.02)
    return lines


def show(label, value):
    print(f"{label}: {value}", flush=True)


# ---------------------------------------------------------------- A
def section_a():
    print("== A: raw futex(2) ==")
    word = ctypes.c_int(0)
    addr = ctypes.addressof(word)
    P = FUTEX_PRIVATE_FLAG
    show("A1 FUTEX_WAIT_PRIVATE val=1 while *uaddr=0", futex(addr, FUTEX_WAIT | P, 1))
    show("A2 FUTEX_WAIT_PRIVATE val=0, timeout 0.2 s", futex(addr, FUTEX_WAIT | P, 0, 0.2))
    show("A3 FUTEX_WAKE_PRIVATE n=1, no waiters", futex(addr, FUTEX_WAKE | P, 1))

    results, tids = {}, []
    lock = threading.Lock()

    def waiter(i):
        with lock:
            tids.append(gettid())
        results[i] = futex(addr, FUTEX_WAIT | P, 0, 5)

    ts = [threading.Thread(target=waiter, args=(i,)) for i in range(3)]
    for t in ts:
        t.start()
    while len(tids) < 3:
        time.sleep(0.01)
    lines = wait_in_futex(os.getpid(), tids, addr)
    show("A4 uaddr", hex(addr))
    for t, l in lines.items():
        show(f"A4 waiter tid {t} /proc syscall (nr uaddr op val)", " ".join(l))
    show("A4 FUTEX_WAKE_PRIVATE n=1 with 3 waiters", futex(addr, FUTEX_WAKE | P, 1))
    time.sleep(0.1)
    show("A4 FUTEX_WAKE_PRIVATE n=INT_MAX with 2 left", futex(addr, FUTEX_WAKE | P, INT_MAX))
    for t in ts:
        t.join()
    show("A4 waiter results", sorted(results.values()))

    # A5: waiter uses the private flag, waker does not
    tids.clear()
    res5 = {}
    t = threading.Thread(target=lambda: (tids.append(gettid()),
                                         res5.setdefault("r", futex(addr, FUTEX_WAIT | P, 0, 5))))
    t.start()
    while not tids:
        time.sleep(0.01)
    wait_in_futex(os.getpid(), tids, addr)
    show("A5 waiter PRIVATE; FUTEX_WAKE (shared) n=1", futex(addr, FUTEX_WAKE, 1))
    show("A5 then FUTEX_WAKE_PRIVATE n=1", futex(addr, FUTEX_WAKE | P, 1))
    t.join()
    show("A5 waiter result", res5["r"])

    # A6: two processes, shared anonymous mapping
    m = mmap.mmap(-1, 4096, flags=mmap.MAP_SHARED | mmap.MAP_ANONYMOUS)
    shw = ctypes.c_int.from_buffer(m)
    saddr = ctypes.addressof(shw)
    pid = os.fork()
    if pid == 0:
        r = futex(saddr, FUTEX_WAIT, 0, 5)
        os._exit(0 if r == (0, "-") else 1)
    lines = wait_in_futex(pid, [pid], saddr)
    show("A6 child (shared FUTEX_WAIT) /proc syscall", " ".join(lines[pid]))
    show("A6 parent FUTEX_WAKE_PRIVATE n=1", futex(saddr, FUTEX_WAKE | P, 1))
    show("A6 parent FUTEX_WAKE (shared) n=1", futex(saddr, FUTEX_WAKE, 1))
    _, st = os.waitpid(pid, 0)
    show("A6 child exit code (0 = woken)", os.waitstatus_to_exitcode(st))
    del shw
    m.close()


# ---------------------------------------------------------------- B
def section_b():
    print("== B: threads are tasks ==")
    ev = threading.Event()
    native = []

    def sleeper():
        native.append((threading.get_native_id(), gettid()))
        ev.wait()

    ts = [threading.Thread(target=sleeper, name=f"worker-{i}") for i in range(3)]
    for t in ts:
        t.start()
    while len(native) < 3:
        time.sleep(0.01)
    pid = os.getpid()
    show("B1 os.getpid()", pid)
    show("B1 main gettid()", gettid())
    show("B1 workers (threading.get_native_id, gettid)", native)
    tasks = sorted(int(x) for x in os.listdir(f"/proc/{pid}/task"))
    show("B2 /proc/<pid>/task", tasks)
    for tid in tasks:
        st = {}
        for line in task_file(pid, tid, "status").splitlines():
            k, _, v = line.partition(":")
            st[k] = v.strip()
        show(f"B3 task {tid}", f"Name={st.get('Name')} Tgid={st.get('Tgid')} "
             f"Pid={st.get('Pid')} Threads={st.get('Threads')}")
    with open(f"/proc/{pid}/status") as f:
        for line in f:
            if line.split(":")[0] in ("Tgid", "Pid", "Threads"):
                show("B4 /proc/<pid>/status", line.strip())
    ev.set()
    for t in ts:
        t.join()


# ---------------------------------------------------------------- C
def section_c():
    print("== C: glibc pthread_mutex_t lock word ==")
    m = (ctypes.c_long * 5)()             # sizeof(pthread_mutex_t) == 40 on x86-64
    maddr = ctypes.addressof(m)
    word = ctypes.c_int.from_address(maddr)   # __data.__lock is the first int
    show("C0 pthread_mutex_init", libc.pthread_mutex_init(m, None))
    show("C1 word, unlocked", word.value)
    libc.pthread_mutex_lock(m)
    show("C1 word after uncontended lock", word.value)
    libc.pthread_mutex_unlock(m)
    show("C1 word after unlock", word.value)

    libc.pthread_mutex_lock(m)            # main holds it
    tids, order = [], []
    tl = threading.Lock()

    def contender():
        with tl:
            tids.append(gettid())
        libc.pthread_mutex_lock(m)        # ctypes releases the GIL here
        order.append(gettid())
        libc.pthread_mutex_unlock(m)

    ts = [threading.Thread(target=contender) for _ in range(3)]
    for t in ts:
        t.start()
    while len(tids) < 3:
        time.sleep(0.01)
    lines = wait_in_futex(os.getpid(), tids, maddr)
    show("C2 mutex address", hex(maddr))
    for t, l in lines.items():
        show(f"C2 contender {t} /proc syscall (nr uaddr op val)", " ".join(l))
        show(f"C2 contender {t} wchan", task_file(os.getpid(), t, "wchan"))
    show("C2 word while main holds it and 3 threads wait", word.value)
    libc.pthread_mutex_unlock(m)
    for t in ts:
        t.join()
    show("C3 word after all done", word.value)
    show("C3 contenders acquired", len(order))


# ---------------------------------------------------------------- D
def section_d():
    print("== D: CPython threading.Lock waiters ==")
    lk = threading.Lock()
    lk.acquire()
    tids = []

    def contender():
        tids.append(gettid())
        with lk:
            pass

    ts = [threading.Thread(target=contender) for _ in range(2)]
    for t in ts:
        t.start()
    while len(tids) < 2:
        time.sleep(0.01)
    lines = wait_in_futex(os.getpid(), tids)
    for t, l in lines.items():
        show(f"D1 waiter {t} /proc syscall (nr uaddr op val)", " ".join(l))
    lk.release()
    for t in ts:
        t.join()
    show("D1 done", True)


# ---------------------------------------------------------------- E
def section_e():
    print("== E: robust futexes ==")
    head, ln = ctypes.c_void_p(0), ctypes.c_size_t(0)
    r = libc.syscall(ctypes.c_long(SYS_get_robust_list), ctypes.c_int(0),
                     ctypes.byref(head), ctypes.byref(ln))
    show("E1 main get_robust_list(0) ret, head!=0, len", (r, bool(head.value), ln.value))
    out = {}

    def th():
        h, l = ctypes.c_void_p(0), ctypes.c_size_t(0)
        rr = libc.syscall(ctypes.c_long(SYS_get_robust_list), ctypes.c_int(0),
                          ctypes.byref(h), ctypes.byref(l))
        out["v"] = (rr, bool(h.value), l.value, h.value != head.value)

    t = threading.Thread(target=th)
    t.start()
    t.join()
    show("E1 new thread get_robust_list(0) ret, head!=0, len, head differs from main", out["v"])

    shm = mmap.mmap(-1, 4096, flags=mmap.MAP_SHARED | mmap.MAP_ANONYMOUS)
    mtx = (ctypes.c_long * 5).from_buffer(shm)
    word = ctypes.c_uint.from_buffer(shm)
    attr = (ctypes.c_int * 2)()
    libc.pthread_mutexattr_init(attr)
    show("E2 setpshared(PTHREAD_PROCESS_SHARED)", libc.pthread_mutexattr_setpshared(attr, 1))
    show("E2 setrobust(PTHREAD_MUTEX_ROBUST)", libc.pthread_mutexattr_setrobust(attr, 1))
    show("E2 pthread_mutex_init", libc.pthread_mutex_init(mtx, attr))
    r_fd, w_fd = os.pipe()
    pid = os.fork()
    if pid == 0:
        rc = libc.pthread_mutex_lock(mtx)
        os.write(w_fd, f"{rc} {gettid()}".encode())
        os._exit(0)                        # exits while holding the mutex
    msg = os.read(r_fd, 64).decode().split()
    os.waitpid(pid, 0)
    child_tid = int(msg[1])
    show("E3 child lock rc, child tid", (int(msg[0]), child_tid))
    w = word.value
    show("E3 word after child exited holding it", hex(w))
    show("E3 word & FUTEX_TID_MASK == child tid", (w & 0x3FFFFFFF) == child_tid)
    show("E3 FUTEX_OWNER_DIED bit set", bool(w & FUTEX_OWNER_DIED))
    rc = libc.pthread_mutex_lock(mtx)
    show("E4 parent pthread_mutex_lock rc", f"{rc} ({errno.errorcode.get(rc, rc)})")
    show("E4 word after parent lock == parent tid", word.value == gettid())
    show("E4 pthread_mutex_consistent", libc.pthread_mutex_consistent(mtx))
    show("E4 pthread_mutex_unlock", libc.pthread_mutex_unlock(mtx))
    show("E4 word after unlock", word.value)
    del mtx, word
    shm.close()


if __name__ == "__main__":
    sections = sys.argv[1:] or ["a", "b", "c", "d", "e"]
    for s in sections:
        globals()[f"section_{s}"]()

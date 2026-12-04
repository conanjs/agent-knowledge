#!/usr/bin/env python3
"""T-200 X1: a robust, process-shared glibc mutex whose owner dies while another task is blocked on it.

Extends section E of ../futex_lab.py (which ran the case with no waiter) and reuses its helpers.
Linux x86-64 only; no timing claims.

  X1a  a parent thread blocks in pthread_mutex_lock; the child owner exits; record the waiter's
       return code, the lock word as the waiter sees it right after its lock returns, then
       pthread_mutex_consistent and pthread_mutex_unlock.
  X1b  a parent thread blocks in a raw shared FUTEX_WAIT on the word (FUTEX_WAITERS set by hand,
       as glibc's waiter does); the child owner exits; record the word exactly as the kernel left
       it, before any user-space lock code rewrites it.
"""
import ctypes, errno, mmap, os, sys, threading, time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import futex_lab as fl  # noqa: E402  (the original lab's ctypes helpers)

libc = fl.libc
FUTEX_WAITERS, FUTEX_OWNER_DIED, TID_MASK = 0x80000000, 0x40000000, 0x3FFFFFFF


def show(label, value):
    print(f"{label}: {value}", flush=True)


def bits(w):
    return (f"{w:#010x} tid_bits={w & TID_MASK} WAITERS={bool(w & FUTEX_WAITERS)} "
            f"OWNER_DIED={bool(w & FUTEX_OWNER_DIED)}")


def robust_mutex(tag):
    """A PTHREAD_PROCESS_SHARED + PTHREAD_MUTEX_ROBUST mutex at the start of a MAP_SHARED page."""
    shm = mmap.mmap(-1, 4096, flags=mmap.MAP_SHARED | mmap.MAP_ANONYMOUS)
    mtx = (ctypes.c_long * 5).from_buffer(shm)      # sizeof(pthread_mutex_t) == 40 on x86-64
    word = ctypes.c_uint.from_buffer(shm)           # __data.__lock is the first int
    attr = (ctypes.c_int * 2)()
    libc.pthread_mutexattr_init(attr)
    show(f"{tag} setpshared, setrobust, init",
         (libc.pthread_mutexattr_setpshared(attr, 1), libc.pthread_mutexattr_setrobust(attr, 1),
          libc.pthread_mutex_init(mtx, attr)))
    return shm, mtx, word, ctypes.addressof(mtx)


def owner_child(mtx):
    """Fork a child that locks mtx, reports 'rc tid', waits for one byte, then exits holding it."""
    r1, w1 = os.pipe()
    r2, w2 = os.pipe()
    pid = os.fork()
    if pid == 0:
        rc = libc.pthread_mutex_lock(mtx)
        os.write(w1, f"{rc} {fl.gettid()}".encode())
        os.read(r2, 1)
        os._exit(0)                                  # exits while holding the mutex
    rc, tid = map(int, os.read(r1, 64).decode().split())
    return pid, rc, tid, w2


def child_exit(tag, pid, go_fd):
    os.write(go_fd, b"x")
    _, st = os.waitpid(pid, 0)
    show(f"{tag} child exit code (it held the mutex)", os.waitstatus_to_exitcode(st))


def x1a():
    print("== X1a: pthread_mutex_lock waiter blocked when the owner dies ==", flush=True)
    shm, mtx, word, addr = robust_mutex("X1a")
    pid, crc, ctid, go = owner_child(mtx)            # fork before any extra thread exists
    show("X1a child lock rc, child tid", (crc, ctid))
    show("X1a word, child holds it, no waiter", bits(word.value))
    res, tids = {}, []

    def waiter():
        tids.append(fl.gettid())
        rc = libc.pthread_mutex_lock(mtx)            # ctypes releases the GIL here
        res["word_after_lock"] = word.value          # read first, before anything else runs
        res["rc"] = rc
        res["consistent"] = libc.pthread_mutex_consistent(mtx)
        res["word_after_consistent"] = word.value
        res["unlock"] = libc.pthread_mutex_unlock(mtx)
        res["word_after_unlock"] = word.value

    t = threading.Thread(target=waiter)
    t.start()
    while not tids:
        time.sleep(0.01)
    wtid = tids[0]
    lines = fl.wait_in_futex(os.getpid(), tids, addr)
    show("X1a mutex address", hex(addr))
    show(f"X1a waiter {wtid} /proc syscall (nr uaddr op val)", " ".join(lines[wtid]))
    show(f"X1a waiter {wtid} wchan", fl.task_file(os.getpid(), wtid, "wchan"))
    w = word.value
    show("X1a word while the waiter is blocked", bits(w))
    show("X1a word tid bits == child tid", (w & TID_MASK) == ctid)
    child_exit("X1a", pid, go)
    t.join(10)
    show("X1a waiter thread finished", not t.is_alive())
    rc = res.get("rc")
    show("X1a waiter pthread_mutex_lock rc", f"{rc} ({errno.errorcode.get(rc, rc)})")
    wl = res["word_after_lock"]
    show("X1a word as the waiter sees it after its lock returned", bits(wl))
    show("X1a word tid bits == waiter tid", (wl & TID_MASK) == wtid)
    show("X1a pthread_mutex_consistent", res["consistent"])
    show("X1a word after consistent", bits(res["word_after_consistent"]))
    show("X1a pthread_mutex_unlock", res["unlock"])
    show("X1a word after unlock", bits(res["word_after_unlock"]))
    del mtx, word
    shm.close()


def x1b():
    print("== X1b: raw shared FUTEX_WAIT waiter blocked when the owner dies ==", flush=True)
    shm, mtx, word, addr = robust_mutex("X1b")
    pid, crc, ctid, go = owner_child(mtx)
    show("X1b child lock rc, child tid", (crc, ctid))
    w0 = word.value
    show("X1b word, child holds it, no waiter", bits(w0))
    w1 = w0 | FUTEX_WAITERS
    word.value = w1                                  # what glibc's waiter does before it sleeps
    show("X1b word after setting FUTEX_WAITERS by hand", bits(word.value))
    res, tids = {}, []
    val = w1 - 2**32 if w1 >= 2**31 else w1          # same 32 bits as a C int

    def waiter():
        tids.append(fl.gettid())
        res["r"] = fl.futex(addr, fl.FUTEX_WAIT, val, 5)   # shared: no FUTEX_PRIVATE_FLAG
        res["word"] = word.value

    t = threading.Thread(target=waiter)
    t.start()
    while not tids:
        time.sleep(0.01)
    lines = fl.wait_in_futex(os.getpid(), tids, addr)
    show(f"X1b waiter {tids[0]} /proc syscall (nr uaddr op val)", " ".join(lines[tids[0]]))
    child_exit("X1b", pid, go)
    t.join(10)
    show("X1b raw FUTEX_WAIT result (0 = woken, ETIMEDOUT = not woken in 5 s)", res.get("r"))
    show("X1b word as the kernel left it, read by the woken waiter", bits(res["word"]))
    rc = libc.pthread_mutex_lock(mtx)
    show("X1b parent pthread_mutex_lock rc", f"{rc} ({errno.errorcode.get(rc, rc)})")
    show("X1b word after parent lock", bits(word.value))
    show("X1b word tid bits == parent tid", (word.value & TID_MASK) == fl.gettid())
    show("X1b pthread_mutex_consistent", libc.pthread_mutex_consistent(mtx))
    show("X1b pthread_mutex_unlock", libc.pthread_mutex_unlock(mtx))
    show("X1b word after unlock", bits(word.value))
    del mtx, word
    shm.close()


if __name__ == "__main__":
    for name in sys.argv[1:] or ["x1a", "x1b"]:
        globals()[name]()

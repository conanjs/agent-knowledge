---
schema: deep-dive/v1
topic: linux/processes
status: draft
applies-to: ["Linux man-pages 6.19 (futex(2), FUTEX_WAIT(2const), FUTEX_WAKE(2const), clone(2), pthreads(7), get_robust_list(2))", "glibc 2.39 (NPTL 2.39) source", "Linux v6.18 source (futex keys) and CPython 3.12.3 source (lock acquire), read 2026-12-04", "lab: Linux 6.18.58.1-microsoft-standard-WSL2 x86-64, Ubuntu 24.04.5, glibc 2.39, Python 3.12.3"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: linux/processes/threads-and-futexes.md, on: 2026-12-04 }
tags: [linux, threads, futex, nptl, glibc, pthread-mutex, clone, tgid, tid, robust-futex, lock-contention]
ranked-sources: true
---

# Linux threads, futexes and NPTL: from `clone` to a parked waiter

## Summary
**TL;DR:** On Linux a thread is a task that shares its creator's memory and thread group: all threads of a process report the same process ID (PID), which is the thread group ID (TGID), and each has its own thread ID (TID) ✅[^clone] ✅[^lab]. A lock built on a futex (fast user-space mutex) changes a 32-bit word in user memory with atomic instructions when nobody else wants it, and calls the kernel only to sleep (`FUTEX_WAIT`) or to wake sleepers (`FUTEX_WAKE`) when there is contention ✅[^futex2] ✅[^glibc-lll-h]. In the lab, three threads blocked on a glibc mutex all sat in syscall 202 (futex on x86-64) with the mutex's own address and expected value 2, while the mutex word read 2 ✅[^lab].
**Use this when:** a profile or `strace` shows many `futex` calls and you need to know whether that means lock contention; you read `/proc/<pid>/task` and wonder why "PID" means two things; you build or debug a lock, a condition variable or a process-shared robust mutex; or a runtime doc (Go, .NET, Python free-threading, Rust) says "parks on a futex" and you want the kernel side.
**Depth:** threads as tasks (`clone` flags, TGID and TID, `/proc` views); the `futex` system call (compare-and-block, wake counts, timeouts, the private flag between threads and between processes); the GNU C Library (glibc) low-level lock behind `pthread_mutex_t` (states 0, 1, 2; fast path and slow path; unlock); which futex operation a CPython `threading.Lock` waiter uses; robust futexes and a mutex whose owner died. One functional lab on WSL 2 (Windows Subsystem for Linux, version 2) with Python `ctypes`, no timing. Priority-inheritance (PI) futexes, `futex_waitv` and requeue operations are named only.

## 1. Mental model

**Analogy.** A futex is a "do not disturb" sign on a meeting-room door plus a receptionist. Most of the time you glance at the sign, flip it to "busy" and walk in: no receptionist involved (the user-space fast path). Only when the sign already says "busy" do you ask the receptionist (the kernel) to wake you when it changes, and you tell her what the sign said when you looked; if it already changed, she sends you straight back (`EAGAIN`) instead of letting you sleep through the change. The person leaving the room flips the sign back and, only if the sign showed "people waiting", asks the receptionist to wake one of them.

**Concrete artifact.** The lab's glibc mutex while the main thread holds it and three threads wait (`run-all.out.txt`, section C) ✅[^lab]:

```
C2 mutex address: 0x76b7303c03c0
C2 contender 53 /proc syscall (nr uaddr op val): 202 0x76b7303c03c0 0x80 0x2
C2 contender 53 wchan: futex_do_wait
C2 word while main holds it and 3 threads wait: 2
```

Each waiter is inside system call 202 with the mutex's address as `uaddr`, operation `0x80` and expected value 2; the lock word itself reads 2. Before any contention the same word went 0 → 1 → 0 across one lock and unlock ✅[^lab].

**Threads are tasks.** NPTL (the Native POSIX Threads Library, glibc's threads implementation) is a 1:1 implementation: each thread maps to a kernel scheduling entity, threads are created with `clone(2)`, and mutexes, thread joining and the other synchronization primitives are built on `futex(2)` ✅[^pthreads].

## 2. Concept architecture

| Term | What it is |
|---|---|
| Task | The kernel's scheduling entity; with NPTL, one per thread ✅[^pthreads] |
| Thread group, TGID | The set of tasks created with `CLONE_THREAD`; they share one PID, which is the thread group identifier (TGID), and `getpid(2)` returns it ✅[^clone] |
| TID | Thread ID: unique system-wide, returned by `gettid(2)`; a task created without `CLONE_THREAD` leads a new group whose TGID equals its TID ✅[^clone] |
| Futex word | A 32-bit value at an address passed to `futex()`, four-byte aligned, 32 bits even on 64-bit systems ✅[^futex2] |
| Waiter | A thread that started to sleep inside a futex wait on that word ✅[^fwait] |
| Private futex | An operation with `FUTEX_PRIVATE_FLAG`: the futex is used only between threads of one process, which lets the kernel optimize ✅[^futex2] |
| Shared futex | A futex word in shared memory (`mmap(2)`, `shmat(2)`), possibly at different virtual addresses in each process ✅[^futex2] |
| Low-level lock | glibc's internal lock word with states 0 (free), 1 (taken, no waiters), >1 (taken, maybe waiters) ✅[^glibc-lll-h] |
| Robust futex list | A per-thread list of held robust locks, kept in user space; the kernel only knows where its head is ✅[^robust2] |
| `FUTEX_OWNER_DIED` | Bit `0x40000000`, set by the kernel in a robust futex word held by a thread that exited ✅[^krobust] |

## 3. How it works

### 3.1 Creating a thread: `clone` with `CLONE_THREAD`

1. **NPTL** calls `clone(2)` for a new thread and puts every thread of a process into one thread group, so all threads share one PID; NPTL has no manager thread ✅[^pthreads].
2. **The kernel** places a `CLONE_THREAD` child in the caller's thread group. Since Linux 2.5.35 `CLONE_THREAD` requires `CLONE_SIGHAND`, and since 2.6.0 `CLONE_SIGHAND` requires `CLONE_VM`, so a thread always shares the address space and the signal handlers ✅[^clone].
3. **The new thread** gets its own TID; `getpid(2)` in any thread returns the shared TGID; `getppid(2)` is the same for all threads ✅[^clone].
4. **At thread exit**, a `CLONE_THREAD` thread sends no `SIGCHLD` and cannot be waited for with `wait(2)`; the parent gets the signal only after every thread of the group has ended ✅[^clone].
5. **`CLONE_CHILD_CLEARTID`** makes the kernel zero the child's TID at a given address when the child exits and wake the futex at that address; clone(2) says threading libraries use it ✅[^clone]. glibc 2.39's `pthread_join` waits on exactly this word: `create_thread` passes `CLONE_CHILD_CLEARTID` with the new thread's `pd->tid` as the child TID address, and the joiner loops on a futex wait on `pd->tid` while it is not 0, with the shared (not private) flag because kernels up to 3.16.3 woke that word with a shared wake ✅[^glibc-join]. (Updated on 2026-12-04, T-201: "That a thread joiner waits on exactly this word" was marked unverified, "analysis, ours; not in the cited pages"; glibc's join source settles it.)
6. **`execve` in any thread** ends every other thread and runs the new program in the thread-group leader ✅[^clone].

### 3.2 The `futex` system call: compare, then block

1. **Waiter:** `FUTEX_WAIT(uaddr, val, timeout)` checks that `*uaddr` still equals `val` and, if so, sleeps. The load, the comparison and going to sleep are atomic with respect to other futex operations on the same word ✅[^fwait].
2. **Mismatch:** if the word no longer equals `val`, the call fails at once with `EAGAIN`; this is what prevents a lost wake-up when the value changed between the user-space check and the call ✅[^fwait].
3. **Timeout:** a non-NULL `timeout` bounds the sleep and is relative for `FUTEX_WAIT`; on expiry the call fails with `ETIMEDOUT` ✅[^fwait].
4. **Waker:** `FUTEX_WAKE(uaddr, n)` wakes at most `n` waiters (usually 1 or `INT_MAX`) and returns how many it woke; which waiters wake is not specified, not even by scheduling priority ✅[^fwake].
5. **Spurious wake-ups:** a return of 0 from `FUTEX_WAIT` can come from unrelated code that used the same memory before, so callers re-check the word and wait again if needed ✅[^fwait].
6. **No set-up:** the kernel keeps its internal futex object only while an operation such as a wait is in progress on that word; there is no init or destroy call ✅[^futex2].
7. **Clock:** `FUTEX_CLOCK_REALTIME` makes the kernel measure the timeout against `CLOCK_REALTIME` instead of `CLOCK_MONOTONIC`; the flag exists since Linux 2.6.28 and is allowed with `FUTEX_WAIT_BITSET`, `FUTEX_WAIT_REQUEUE_PI`, `FUTEX_WAIT` (since 4.5) and `FUTEX_LOCK_PI2` (since 5.14) ✅[^futex2].

### 3.3 The glibc lock behind `pthread_mutex_t` (default type)

**3 actors:** the locking thread, the glibc low-level lock code, the kernel futex.

```
lock:    CAS word 0→1 ── success ──► owned (no syscall)
              │ fail
              ▼
         exchange word→2; old value 0? ── yes ──► owned (word stays 2)
              │ no
              ▼
         FUTEX_WAIT(word, 2) ──► woken ──► exchange again …

unlock:  old = exchange(word, 0); old > 1 ? ──► FUTEX_WAKE(word, 1)
                                   │ old == 1
                                   └──► done (no syscall)
```

The diagram leaves out one shortcut: if the word already reads 2 when the slow path starts, `__lll_lock_wait` skips the first exchange and goes straight to `FUTEX_WAIT(word, 2)` ✅[^glibc-lll-c].

1. **Fast path (thread, user space):** `__lll_lock` tries an atomic compare-and-swap (CAS) from 0 to 1; on success the lock is held and no kernel call is made ✅[^glibc-lll-h]. The man page states the same principle: uncontended lock changes are atomic instructions in user mode, and the kernel keeps no lock state ✅[^futex2].
2. **Slow path (glibc):** on failure, `__lll_lock_wait` swaps the word to 2 and, while the old value was not 0, calls `futex_wait(word, 2)`, that is, "sleep only if the word is still 2" ✅[^glibc-lll-c].
3. **Kernel:** parks the thread on that word (§3.2). In the lab each waiter showed operation `0x80` and expected value 2, and `wchan` (the kernel function a task sleeps in) `futex_do_wait` ✅[^lab].
4. **Unlock (glibc):** `__lll_unlock` swaps the word to 0; only if the old value was >1 does it call the wake helper, which wakes 1 waiter ✅[^glibc-lll-h] ✅[^glibc-lll-c].
5. **Woken waiter:** loops back to the swap-to-2 step, so the word stays >1 after a contended hand-off and the next unlock wakes again ✅[^glibc-lll-c] ✅[^glibc-lll-h].

`0x80` is `FUTEX_WAIT` (0) with `FUTEX_PRIVATE_FLAG` (128) ✅[^uapi-futex]: a default mutex is process-private. (Updated on 2026-12-04: this was marked unverified because `<linux/futex.h>` was not in the source set; the v6.18 header now is.)

### 3.4 Timed and condition-style waits use `FUTEX_WAIT_BITSET`

glibc's general waiting helper `__futex_abstimed_wait_common` builds its operation as `FUTEX_WAIT_BITSET`, plus `FUTEX_CLOCK_REALTIME` when the caller's clock is `CLOCK_REALTIME`, plus the private flag ✅[^glibc-futex]. In the lab, two threads blocked in CPython 3.12.3's `threading.Lock.acquire()` showed operation `0x189` and expected value 0 ✅[^lab]. `0x189` decodes as `FUTEX_WAIT_BITSET` (9) | `FUTEX_PRIVATE_FLAG` (0x80) | `FUTEX_CLOCK_REALTIME` (0x100) ✅[^uapi-futex] (updated on 2026-12-04: was unverified, "constant values not in the source set"), which fits that helper called with `CLOCK_REALTIME`. CPython 3.12.3 gets there through a POSIX semaphore: `Lock.acquire()` without a timeout calls `PyThread_acquire_lock_timed` with a negative timeout, which, in a build that uses semaphores, calls `sem_wait` on a lock made with `sem_init(lock, 0, 1)` ✅[^cpy-lock]; glibc's `sem_wait` hands `CLOCK_REALTIME` and no deadline to its slow path, which waits for the value 0 through the helper above, with the private flag because the semaphore is not process-shared ✅[^glibc-sem]. That chain gives the lab's `0x189` and expected value 0 ✅[^lab]; Ubuntu's `pyconfig.h`, which decides whether the build uses semaphores, was not read. (Updated on 2026-12-04, T-201: "which glibc function CPython calls to get there" was marked unverified, "CPython source not read".)

### 3.5 Robust futexes: what happens when the owner dies

1. **glibc** registers each new thread's robust list head with `set_robust_list(&pd->robust_head, sizeof(struct robust_list_head))` in `start_thread` ✅[^glibc-create], and the main thread's in `__tls_init_tp` at start-up ✅[^glibc-tls], whether or not the program uses robust mutexes; the kernel design note says this happens at most once per thread lifetime ✅[^krobust].
2. **A robust lock** stores the owner's TID in the word; `FUTEX_WAITERS` and `FUTEX_OWNER_DIED` are flag bits OR'd onto it ✅[^glibc-lll-h] ✅[^krobust].
3. **At thread exit** (and, since Linux 2.6.28, at `execve`) the kernel walks the list, sets `FUTEX_OWNER_DIED` in each lock the thread still holds, and wakes one waiter ✅[^robust2] ✅[^krobust].
4. **The next locker** gets `EOWNERDEAD` from `pthread_mutex_lock` and should call `pthread_mutex_consistent` before using the mutex further; if it unlocks first, the mutex becomes permanently unusable and later locks fail with `ENOTRECOVERABLE` ✅[^setrobust]. In the lab the return code was 130 (`EOWNERDEAD`) and both follow-up calls returned 0 ✅[^lab]. (Updated on 2026-12-04: the contract was marked unverified because `pthread_mutexattr_setrobust(3)` was not in the source set; it now is, and "must call `pthread_mutex_consistent` before unlocking" now states what the page says happens otherwise.)
5. **A per-thread `list_op_pending` field** covers the window between taking the lock and adding it to the list ✅[^krobust].

## 4. Worked examples

All runs: Linux 6.18.58.1-microsoft-standard-WSL2 x86-64, Ubuntu 24.04.5, glibc 2.39 (`getconf GNU_LIBPTHREAD_VERSION` → `NPTL 2.39`), Python 3.12.3, 2026-12-04 (local time; the file's UTC stamp reads 2026-12-03T18:23:33Z). Script `futex_lab.py`, raw output `run-all.out.txt` ✅[^lab]; a section-A-only smoke run is `smoke-futex.out.txt` ✅[^smoke]. Section letters below match the output lines.

### 4.1 Raw futex calls (section A)

| Step | Call | Result | Backs |
|---|---|---|---|
| A1 | `FUTEX_WAIT_PRIVATE`, `val=1`, word is 0 | `-1 EAGAIN` | §3.2 step 2 ✅[^lab] |
| A2 | `FUTEX_WAIT_PRIVATE`, `val=0`, timeout 0.2 s | `-1 ETIMEDOUT` | §3.2 step 3 ✅[^lab] |
| A3 | `FUTEX_WAKE_PRIVATE`, `n=1`, no waiters | `0` | §3.2 step 4 ✅[^lab] |
| A4 | 3 waiters; wake `n=1`, then `n=INT_MAX` | `1`, then `2`; all 3 waits returned 0 | §3.2 step 4 ✅[^lab] |
| A5 | waiter used the private flag; wake **without** it, then with it | `0`, then `1` | §6.2 ✅[^lab] |
| A6 | child process waits (shared) on a `MAP_SHARED` word; parent wakes private, then shared | `0`, then `1`; child exit code 0 (woken) | §6.2 ✅[^lab] |

While waiting, every A4 waiter's `/proc/self/task/<tid>/syscall` read `202 <uaddr> 0x80 0x0` with the same `uaddr` the script used ✅[^lab].

### 4.2 Threads in `/proc` (section B)

```
B1 os.getpid(): 44
B1 main gettid(): 44
B1 workers (threading.get_native_id, gettid): [(50, 50), (51, 51), (52, 52)]
B2 /proc/<pid>/task: [44, 50, 51, 52]
B3 task 50: Name=python3 Tgid=44 Pid=50 Threads=4
B4 /proc/<pid>/status: Tgid:	44
```

The main thread's TID equals the PID (it is the group leader); each worker has its own TID, the same `Tgid` 44, and its `Pid:` line in the per-task `status` file shows its TID ✅[^lab]. This matches clone(2): `getpid` returns the TGID, TIDs tell threads apart ✅[^clone].

### 4.3 glibc mutex word (section C)

| Moment | Word | Backs |
|---|---|---|
| after `pthread_mutex_init` | 0 | ✅[^lab] |
| after an uncontended `pthread_mutex_lock` | 1 | ✅[^lab] |
| after `pthread_mutex_unlock` | 0 | ✅[^lab] |
| main holds it, 3 threads blocked | 2; each waiter in `202 <mutex addr> 0x80 0x2`, `wchan` `futex_do_wait` | ✅[^lab] |
| after all 3 took and released it | 0; 3 acquisitions | ✅[^lab] |

### 4.4 CPython `threading.Lock` waiters (section D)

```
D1 waiter 56 /proc syscall (nr uaddr op val): 202 0x22bdeb80 0x189 0x0
```

Both waiters sat in futex with operation `0x189` on one heap address ✅[^lab]; §3.4 explains the decoding.

### 4.5 Robust mutex whose owner died (section E)

```
E1 main get_robust_list(0) ret, head!=0, len: (0, True, 24)
E1 new thread get_robust_list(0) ret, head!=0, len, head differs from main: (0, True, 24, True)
E3 child lock rc, child tid: (0, 59)
E3 word after child exited holding it: 0x40000000
E4 parent pthread_mutex_lock rc: 130 (EOWNERDEAD)
E4 word after parent lock == parent tid: True
```

Both threads checked, the main thread and one new thread started by Python, already had a registered robust list head of 24 bytes, a different one per thread ✅[^lab], as §3.5 step 1 predicts. (Corrected on 2026-12-04: this read "Every thread, including one started by Python"; the lab checked these two threads only.) A child process locked a process-shared robust mutex and exited without unlocking while no other task waited on it; the word then read exactly `0x40000000`: the owner-died bit set **and the TID bits cleared** ✅[^lab]. The parent's next lock returned `EOWNERDEAD` and stored the parent's TID ✅[^lab].

**With a blocked waiter (T-200 re-run, 2026-12-04, same kernel, glibc and Python; `t200-rerun/x1_robust_waiter.py`).** A forked child locked a fresh robust, process-shared mutex and kept it; a parent thread then blocked on it; then the child exited ✅[^t200-x1]:

```
X1a waiter 30 /proc syscall (nr uaddr op val): 202 0x77516d87a000 0x0 0x8000001d
X1a word while the waiter is blocked: 0x8000001d tid_bits=29 WAITERS=True OWNER_DIED=False
X1a waiter pthread_mutex_lock rc: 130 (EOWNERDEAD)
X1a word as the waiter sees it after its lock returned: 0x8000001e tid_bits=30 WAITERS=True OWNER_DIED=False
X1b word as the kernel left it, read by the woken waiter: 0xc0000000 tid_bits=0 WAITERS=True OWNER_DIED=True
```

- **X1a, waiter in `pthread_mutex_lock`:** while the waiter slept, the word read `0x8000001d`, the owner's TID 29 with `FUTEX_WAITERS` (`0x80000000`) added, and the waiter sat in a futex wait on that value with operation `0x0`, `FUTEX_WAIT` without the private flag, as a process-shared mutex needs (§6.2) ✅[^t200-x1] ✅[^uapi-futex]. When the child exited, the waiter's call returned 130 (`EOWNERDEAD`); the word then held the waiter's TID 30 with `FUTEX_WAITERS` still set and no owner-died bit, and `pthread_mutex_consistent` and `pthread_mutex_unlock` returned 0, leaving the word 0 ✅[^t200-x1].
- **X1b, raw waiter:** to see the word before glibc rewrites it, a parent thread set `FUTEX_WAITERS` by hand and slept in a raw shared `FUTEX_WAIT` instead. The child's exit woke it (the wait returned 0), and the word read `0xc0000000`: owner-died and waiters bits, TID bits 0. The parent's next `pthread_mutex_lock` returned 130 again ✅[^t200-x1].

### 4.6 Not run

| Planned step | Why not run |
|---|---|
| `perf stat -e 'syscalls:sys_enter_futex'` and `perf trace -s` to count futex calls with 1 and 4 threads | `/usr/bin/perf` is Ubuntu's wrapper and found no perf for kernel 6.18.58.1; the installed 6.8 perf binary reported "unknown tracepoint" and "Unable to find debugfs/tracefs" (tracefs is not mounted for the user, `perf_event_paranoid` is 2). Mounting tracefs or lowering the setting was out of scope ✅[^lab] |
| `strace -f -c` with 1 and 8 contended threads, and a C program | No `strace` or `gcc` in the distribution; installing was out of scope ✅[^t200-x2] (updated on 2026-12-04, T-200: this was marked unverified, "no committed output shows the check; `run-all.sh` and `smoke.sh` do not test for either tool"; the T-200 re-run on the same distribution found `command -v` exiting 127 for both and `dpkg-query` finding neither package) |

So the lab shows **where** a waiter sleeps and what the lock word holds, but not a count of futex calls per run. "No futex call on an uncontended lock" rests on the glibc source and futex(2) (§3.3), not on a lab count.

## 5. Reference & invariants

| Item | Value or rule | Backs |
|---|---|---|
| Futex word | 32 bits on all platforms, 4-byte aligned | ✅[^futex2] |
| `FUTEX_WAIT` mismatch | `EAGAIN` (or `EWOULDBLOCK`) | ✅[^fwait] |
| `FUTEX_WAIT` timeout | Relative, never early; `ETIMEDOUT` on expiry | ✅[^fwait] |
| `FUTEX_WAKE` return | Number of waiters woken | ✅[^fwake] |
| glibc low-level lock states | 0 free · 1 taken, no waiters · >1 taken, maybe waiters | ✅[^glibc-lll-h] |
| Robust lock word | Owner TID · `FUTEX_WAITERS` `0x80000000` · `FUTEX_OWNER_DIED` `0x40000000` | ✅[^krobust] ✅[^glibc-lll-h] |
| Robust list size on x86-64 | 24 bytes (`get_robust_list` length) | ✅[^lab] |
| `get_robust_list` permission | `PTRACE_MODE_READ_REALCREDS` check | ✅[^robust2] |
| `CLONE_THREAD` needs | `CLONE_SIGHAND`, which needs `CLONE_VM` | ✅[^clone] |
| Operation codes used in the lab | `FUTEX_WAIT` 0, `FUTEX_WAKE` 1, `FUTEX_WAIT_BITSET` 9, `FUTEX_PRIVATE_FLAG` 128, `FUTEX_CLOCK_REALTIME` 256 | ✅[^uapi-futex] (updated on 2026-12-04: was unverified, "from `<linux/futex.h>`, outside the source set") |
| x86-64 syscall numbers used | `futex` 202, `gettid` 186, `get_robust_list` 274 | ✅[^x86-syscalls] (updated on 2026-12-04: was unverified, "from the x86-64 syscall table, outside the source set") |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 "Many futex calls" means contention, not locking

An uncontended default glibc mutex never enters the kernel (§3.3), so futex calls on a mutex's word come from the slow path: a waiter going to sleep, or an unlock that found the word above 1 ("maybe waiters"), which after a contended hand-off can happen with nobody left waiting ✅[^glibc-lll-h] ✅[^glibc-lll-c]. (Corrected on 2026-12-04: this read "futex calls in a trace come from the slow path: a waiter going to sleep or an unlock that saw waiters"; joins and other primitives also produce futex calls, as the next sentence says.) Thread joining and the other NPTL synchronization primitives use futex too ✅[^pthreads], so a futex count alone does not say *which* lock; the `uaddr` argument does, as the `/proc/<tid>/syscall` lines in §4 show ✅[^lab].

### 6.2 The private flag must match on both sides

In the lab, a wake **without** the private flag did not wake a waiter that used it (A5), and a private wake from another process did not wake a shared waiter (A6) ✅[^lab]. futex(2) only says the flag marks the futex as process-private so the kernel can optimize ✅[^futex2]. The kernel source shows why mixing never matches. An operation without `FUTEX_PRIVATE_FLAG` is marked shared, and `get_futex_key` builds a different key for each kind: a private operation keys on (the process's address space, the address); a shared one on private anonymous memory keys on the same pair plus a "shared" bit in the key's offset; a shared one on a `MAP_SHARED` mapping keys on the backing object (inode sequence number, page offset). `futex_match` needs every key field to be equal ✅[^kfutex]. A5's word was a `ctypes.c_int` object in the process's own private memory (the "shared bit" case; `futex_lab.py` line 80) and A6's was in a `MAP_SHARED` anonymous mapping (the backing-object case) ✅[^lab]. Source read: the v6.18 tag; the lab kernel was Microsoft's 6.18.58.1 WSL 2 build. (Updated on 2026-12-04, T-201: "the reading that private and shared operations look up different keys, so mixing them never matches" was marked unverified, "analysis, ours; kernel source not in the source set".) Practical rule: a futex in shared memory used across processes must not use the private flag on either side.

### 6.3 The robust "owner died" word is not "TID | bit"

The kernel design note says the kernel *sets* `FUTEX_OWNER_DIED` in a held robust futex at exit ✅[^krobust]; in the lab the word became exactly `0x40000000`, so the dead owner's TID bits were cleared too ✅[^lab]. With a waiter blocked when the owner died, the word the kernel left was `0xc0000000`: `FUTEX_OWNER_DIED` set, `FUTEX_WAITERS` kept, TID bits cleared ✅[^t200-x1]. Code that recovers by reading the dead owner's TID from the word gets 0 in both cases; a waiter that goes through `pthread_mutex_lock` sees neither value: right after its call returned `EOWNERDEAD`, the word already held the waiter's own TID with `FUTEX_WAITERS` (§4.5) ✅[^t200-x1]. Scope: Linux 6.18.58.1, a child process as the owner, one run each with no other task waiting, with one parent thread blocked in `pthread_mutex_lock`, and with one parent thread blocked in a raw shared `FUTEX_WAIT` on the word; several waiters and a thread (not process) owner were not run. (Updated on 2026-12-04, T-200: the scope note read "one run on Linux 6.18.58.1, where a child process was the owner and no other task waited when it exited; the word with a blocked waiter (whether `FUTEX_WAITERS` stays set) was not run".)

### 6.4 Woken does not mean "you have it"

`FUTEX_WAIT` returning 0 can be spurious ✅[^fwait], and glibc's waiter therefore loops on the word (§3.3) ✅[^glibc-lll-c]. Hand-written futex code must do the same. `FUTEX_WAKE` gives no ordering guarantee, so a futex lock is not FIFO (first in, first out) by itself ✅[^fwake].

### 6.5 "PID" means two things in `/proc`

`/proc/<pid>/status` of the leader shows `Pid` = `Tgid`; the per-thread `/proc/<pid>/task/<tid>/status` shows the TID in `Pid:` and the group's PID in `Tgid:` ✅[^lab]. The thread views of the procps 4.0.4 tools differ: `top -H` prints each thread's TID in its `PID` column, while `ps -L` keeps the process ID (the TGID) in `PID` on every row and prints the TID in a separate `LWP` column ✅[^t200-x3]. (Corrected on 2026-12-04, T-200: this read "Tools that print "PID" per thread (`top -H`, `ps -L`) print TIDs", marked unverified, "not checked in this lab"; on a 2-thread Python process the re-run showed `ps -L` printing 34 under `PID` on both rows and the TIDs 34 and 36 under `LWP`, and `top -H` printing 34 and 36 under `PID`.)

### 6.6 Priority inversion is a separate feature

Plain futex locks do nothing about priority inversion; the PI (priority-inheritance) operations impose a word policy (0, owner TID, `FUTEX_WAITERS`) and hand contended cases to a kernel RT-mutex (real-time mutex) ✅[^futex2]. The default `pthread_mutex_t` in §3.3 uses the 0/1/2 scheme, not the PI policy ✅[^glibc-lll-h] ✅[^lab].

## References
- [futex(2)](https://man7.org/linux/man-pages/man2/futex.2.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: futex word, user-space fast path, private flag, `FUTEX_CLOCK_REALTIME`, no set-up, PI policy. [^futex2]
- [FUTEX_WAIT(2const)](https://man7.org/linux/man-pages/man2/FUTEX_WAIT.2const.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: compare-and-block, `EAGAIN`, relative timeout, `ETIMEDOUT`, spurious wake-ups. [^fwait]
- [FUTEX_WAKE(2const)](https://man7.org/linux/man-pages/man2/FUTEX_WAKE.2const.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: wake count and return value, no wake order. [^fwake]
- [clone(2)](https://man7.org/linux/man-pages/man2/clone.2.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: `CLONE_THREAD`, TGID and TID, flag dependencies, `CLONE_CHILD_CLEARTID`, exit and `execve` in a thread group. [^clone]
- [pthreads(7)](https://man7.org/linux/man-pages/man7/pthreads.7.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: NPTL is 1:1, uses `clone` and `futex`, one thread group per process. [^pthreads]
- [get_robust_list(2)](https://man7.org/linux/man-pages/man2/set_robust_list.2.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: per-thread list kept in user space, owner-died notification, `execve` since 2.6.28, permission check. [^robust2]
- [A description of what robust futexes are](https://docs.kernel.org/locking/robust-futexes.html) — Linux kernel documentation (Ingo Molnar), living. Rank 1. Backs: registration once per thread, exit-time walk, `list_op_pending`, `FUTEX_OWNER_DIED` and `FUTEX_WAITERS` values. (Corrected on 2026-12-04: the title read "Robust futexes: a new approach"; the page's title is the one above, and "New approach to robust futexes" is a section heading.) [^krobust]
- [pthread_mutexattr_setrobust(3)](https://man7.org/linux/man-pages/man3/pthread_mutexattr_setrobust.3.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: `EOWNERDEAD`, `pthread_mutex_consistent`, `ENOTRECOVERABLE`. [^setrobust]
- [include/uapi/linux/futex.h at v6.18](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/include/uapi/linux/futex.h?h=v6.18) — Linux kernel, 2025. Rank 1. Backs: operation and flag values in §3.3, §3.4 and §5. [^uapi-futex]
- [arch/x86/entry/syscalls/syscall_64.tbl at v6.18](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/arch/x86/entry/syscalls/syscall_64.tbl?h=v6.18) — Linux kernel, 2025. Rank 1. Backs: x86-64 numbers of `futex`, `gettid`, `get_robust_list` (§5). [^x86-syscalls]
- [sysdeps/nptl/lowlevellock.h at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=sysdeps/nptl/lowlevellock.h;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: lock states, `__lll_lock` fast path, `__lll_unlock`, robust lock word. [^glibc-lll-h]
- [nptl/lowlevellock.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=nptl/lowlevellock.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `__lll_lock_wait` swap-to-2 loop and `futex_wait(word, 2)`, wake 1. [^glibc-lll-c]
- [nptl/futex-internal.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=nptl/futex-internal.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `FUTEX_WAIT_BITSET` with `FUTEX_CLOCK_REALTIME` for `CLOCK_REALTIME` waits. [^glibc-futex]
- [nptl/pthread_create.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=nptl/pthread_create.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `set_robust_list` in `start_thread`. [^glibc-create]
- [sysdeps/nptl/dl-tls_init_tp.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=sysdeps/nptl/dl-tls_init_tp.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `set_robust_list` for the main thread in `__tls_init_tp`. [^glibc-tls]
- [nptl/pthread_join_common.c at glibc-2.39 (bminor/glibc mirror)](https://github.com/bminor/glibc/blob/glibc-2.39/nptl/pthread_join_common.c) — GNU C Library, 2024, read 2026-12-04 from the GitHub mirror because sourceware.org served a bot challenge. Rank 1. Backs: §3.1 step 5: the join loop's shared futex wait on `pd->tid` (lines 94–103) and, in `nptl/pthread_create.c` at the same tag, `CLONE_CHILD_CLEARTID` with `.child_tid = &pd->tid` (lines 279–292). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/linux-1-glibc-pthread-join.txt`. [^glibc-join]
- [nptl/sem_waitcommon.c at glibc-2.39 (bminor/glibc mirror)](https://github.com/bminor/glibc/blob/glibc-2.39/nptl/sem_waitcommon.c) — GNU C Library, 2024, read 2026-12-04 from the GitHub mirror. Rank 1. Backs: §3.4: `do_futex_wait` waits for value 0 with the semaphore's private flag (lines 104–118); `nptl/sem_wait.c` passes `CLOCK_REALTIME` and no deadline (lines 41–43); `nptl/sem_init.c` sets the private flag for a non-shared semaphore (lines 58–59); `nptl/futex-internal.c` builds `FUTEX_WAIT_BITSET` plus the clock and private flags (lines 83–84). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/linux-2-cpython-lock-acquire.txt`. [^glibc-sem]
- [Python/thread_pthread.h at v3.12.3](https://github.com/python/cpython/blob/v3.12.3/Python/thread_pthread.h) — Python Software Foundation, 2024, read 2026-12-04. Rank 1. Backs: §3.4: `USE_SEMAPHORES` condition (lines 102–106), `sem_init(lock,0,1)` (line 392), `sem_wait` for a negative timeout (lines 489–491); `Modules/_threadmodule.c` at the same tag: `acquire()` without a timeout passes a negative value to `PyThread_acquire_lock_timed` (lines 96–100, 135–137). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/linux-2-cpython-lock-acquire.txt`. [^cpy-lock]
- [kernel/futex/core.c at v6.18](https://github.com/torvalds/linux/blob/v6.18/kernel/futex/core.c) — Linux kernel, 2025, read 2026-12-04. Rank 1. Backs: §6.2: `get_futex_key` keys (lines 521–546, 608–631, 712–728, 761–763); in `kernel/futex/futex.h`, no private flag means `FLAGS_SHARED` (lines 49–50) and `futex_match` compares every key field (lines 255–260); `include/linux/futex.h` key kinds (lines 14–30). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/linux-3-kernel-futex-key.txt`. [^kfutex]
- `research/linux/threads-and-futexes-2026-12-04/run-all.out.txt` — full lab run (sections A–E, perf attempts), produced by `run-all.sh` and `futex_lab.py` in the same folder; `uname -a` and versions at the top. [^lab]
- `research/linux/threads-and-futexes-2026-12-04/smoke-futex.out.txt` — the 1-minute smoke run (section A only). [^smoke]
- `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 35–67 — T-200 re-run of 2026-12-04 (same kernel, glibc 2.39, Python 3.12.3; `x1_robust_waiter.py`): X1a, a waiter blocked in `pthread_mutex_lock` when the owner died (syscall line 40, word while blocked 42, return code 46, word after the lock 47, `consistent`/`unlock` 49–52); X1b, a raw shared `FUTEX_WAIT` waiter (word as the kernel left it, line 61). [^t200-x1]
- `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 69–74 — T-200 re-run: `command -v strace`, `command -v gcc` (exit 127 each) and `dpkg-query -W strace gcc` (no packages found). [^t200-x2]
- `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 76–95 — T-200 re-run: `ps -L -o pid,lwp,comm`, `ps -L` and `top -H -b -n1` (procps 2:4.0.4-4ubuntu3.3, line 14) on a Python process with PID 34 and threads 34 and 36. [^t200-x3]

## Related
- `linux/processes/threads-and-futexes.md` — the concept doc synthesized from this dive.
- `linux/processes/process-lifecycle.md` — `fork`, `execve`, `wait`: the process side of `clone`.
- `linux/processes/signals.md` — process-wide dispositions and per-thread masks.
- `linux/processes/cpu-scheduling.md` — what runs a woken waiter.
- `linux/processes/ipc-pipes-sockets-shm.md` — shared memory that cross-process futexes live in.
- `rust/best-practices/synchronization-patterns-deep-dive.md` — Rust std locks built on futex waits.

---
schema: knowledge-doc/v1
type: concept
topic: linux/processes
status: verified
applies-to: ["Linux man-pages 6.19", "glibc 2.39 (NPTL 2.39)", "lab: Linux 6.18.58.1-microsoft-standard-WSL2 x86-64, Python 3.12.3"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [linux/processes/threads-and-futexes-deep-dive.md]
tags: [linux, threads, futex, nptl, glibc, pthread-mutex, tgid, tid, robust-futex, lock-contention]
ranked-sources: true
---

# Threads, futexes and NPTL

## Summary
**TL;DR:** A Linux thread is a task in its process's thread group: every thread reports the same PID (process ID, which is the thread group ID or TGID) and its own TID (thread ID). A lock built on a futex (fast user-space mutex) takes and releases a 32-bit word with atomic instructions when nobody else wants it; only a thread that must wait calls the kernel to sleep, and only an unlock that found the word marked "maybe waiters" (2) calls it to wake one. On a default glibc mutex, futex calls therefore point at contention; thread joins and condition variables also wait in futex, so group the calls by their address argument to tell which lock or object they belong to. (Corrected on 2026-12-04: this read "only an unlock that saw waiters calls it to wake one" and "Futex calls in a trace therefore point at contention"; the word stays 2 after a contended hand-off even when nobody waits any more, and other NPTL primitives also use futex, see How it works.)
**Use this when:** `strace` or `perf` shows many `futex` calls; you read `/proc/<pid>/task` or see "PID" meaning a thread; a runtime doc says a thread "parks on a futex"; or you use process-shared or robust mutexes.
**Not this doc:** the full mechanism, every lab line, the not-run steps and the unverified analysis → `linux/processes/threads-and-futexes-deep-dive.md`; process creation and `wait` → `linux/processes/process-lifecycle.md`.

## Problem
Lock trouble shows up at the kernel boundary in confusing forms: a hot service shows thousands of `futex` system calls, a thread dump lists "PIDs" that `ps` does not show, and a process-shared mutex blocks forever after a worker crashed. Without knowing that futexes involve the kernel only under contention, and that threads are tasks with their own IDs, each of these looks like a different mystery.

## Mental model
**Analogy:** a "do not disturb" sign on a meeting-room door, and a receptionist. You flip the sign to "busy" yourself when it is free (no receptionist). Only when it is already "busy" do you ask the receptionist to wake you, telling her what the sign said; if it has changed meanwhile, she sends you back to look again instead of letting you sleep. Whoever leaves flips the sign back and calls the receptionist only if the sign showed people waiting.

**Artifact:** a glibc (GNU C Library) mutex in the lab while the main thread holds it and three threads wait (Linux 6.18.58.1, glibc 2.39) ✅[^lab]:
```
C2 contender 53 /proc syscall (nr uaddr op val): 202 0x76b7303c03c0 0x80 0x2
C2 contender 53 wchan: futex_do_wait
C2 word while main holds it and 3 threads wait: 2
```
Every waiter sits in system call 202 (futex on x86-64 ✅[^x86-syscalls]) with the mutex's address and expected value 2, and the lock word reads 2. Uncontended, the same word only went 0 → 1 → 0 ✅[^lab].

## How it works
**4 actors:**
- **NPTL (Native POSIX Threads Library, glibc's threads)** — its job: create threads and build mutexes, joins and other primitives, via `clone(2)` and `futex(2)`; each thread is one kernel scheduling entity ✅[^pthreads].
- **Locking thread** — its job: take the lock word with an atomic compare-and-swap (CAS) from 0 to 1, via glibc's `__lll_lock` ✅[^glibc-lll-h].
- **glibc slow path** — its job: mark the word 2 ("maybe waiters") and sleep while it stays 2, via `__lll_lock_wait` and a futex wait ✅[^glibc-lll-c].
- **Kernel** — its job: sleep the caller only if the word still holds the expected value, and wake up to N waiters on request, via `FUTEX_WAIT` and `FUTEX_WAKE` ✅[^fwait] ✅[^fwake].

**Threads.** A task created with `CLONE_THREAD` joins the caller's thread group; `getpid` returns the shared TGID, `gettid` the task's own TID; `CLONE_THREAD` requires `CLONE_SIGHAND`, which requires `CLONE_VM` (both since Linux 2.6.0), so threads always share memory and signal handlers ✅[^clone]. NPTL puts all threads of a process in one thread group ✅[^pthreads].

**Locking, step by step:**
1. **Lock, fast path:** CAS 0 → 1 succeeds; no system call. Uncontended lock changes are atomic instructions in user mode and the kernel keeps no lock state ✅[^futex2] ✅[^glibc-lll-h].
2. **Lock, slow path:** the CAS failed, so glibc swaps the word to 2 (if the word already reads 2, it skips the swap and waits at once); if the old value was not 0 it calls `futex_wait(word, 2)` and repeats after each wake-up ✅[^glibc-lll-c].
3. **Kernel wait:** load, compare with 2 and go to sleep happen atomically with respect to other futex operations on the word; a mismatch returns `EAGAIN` at once, which prevents lost wake-ups ✅[^fwait].
4. **Unlock:** glibc swaps the word to 0; only if the old value was >1 does it ask the kernel to wake 1 waiter ✅[^glibc-lll-h] ✅[^glibc-lll-c].
5. **Kernel wake:** wakes at most N waiters, in no guaranteed order, and returns how many it woke ✅[^fwake].

**Robust mutexes.** glibc registers each new thread's robust-list head with `set_robust_list` when the thread starts (`start_thread`) ✅[^glibc-create], and the main thread's during start-up (`__tls_init_tp`) ✅[^glibc-tls], whether or not the program uses robust mutexes. When a thread exits (or, since Linux 2.6.28, calls `execve`) while holding a robust futex, the kernel sets `FUTEX_OWNER_DIED` (`0x40000000`) in its word and wakes one waiter ✅[^robust2] ✅[^krobust].

## Worked example
One lab run of `futex_lab.py` (WSL 2, Ubuntu 24.04.5, Linux 6.18.58.1, glibc 2.39, Python 3.12.3 with `ctypes`, 2026-12-04) ✅[^lab]:

| Step | What the script did | Output |
|---|---|---|
| 1 | 3 Python threads started; read `/proc/<pid>/task` | `[44, 50, 51, 52]`; every task `Tgid=44`; main `gettid()` = 44 |
| 2 | Raw `FUTEX_WAIT_PRIVATE` with `val=1` while the word is 0 | `-1 EAGAIN` |
| 3 | Same with `val=0` and a 0.2 s timeout | `-1 ETIMEDOUT` |
| 4 | 3 waiters on one word; `FUTEX_WAKE_PRIVATE` 1, then `INT_MAX` | `1`, then `2` |
| 5 | glibc mutex: lock, unlock uncontended | word 1, then 0 |
| 6 | Main holds the mutex, 3 threads call `pthread_mutex_lock` | word 2; each waiter in `202 <mutex addr> 0x80 0x2` |
| 7 | Main unlocks | all 3 acquire in turn; word back to 0 |
| 8 | A child process locks a process-shared robust mutex and exits | word `0x40000000`; parent's lock returns 130 (`EOWNERDEAD`) |

Counting futex calls per run was not done: `perf` failed on this machine and `strace` was not run; the deep dive lists why. (Corrected on 2026-12-04: this read "with `perf` or `strace` was not possible on this machine"; the committed lab output shows only the `perf` failures.)

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Waiter uses `FUTEX_PRIVATE_FLAG`, waker does not | Wake returns 0; the waiter keeps sleeping | Observed in the lab ✅[^lab]; the flag marks a futex as process-private ✅[^futex2] |
| Futex in `MAP_SHARED` memory across 2 processes, waker uses the private flag | Wake returns 0; a shared wake returns 1 | Observed in the lab ✅[^lab] |
| `FUTEX_WAIT` returns 0 | Not proof the condition holds | Wake-ups can be spurious; re-check the word ✅[^fwait] |
| Several waiters, wake 1 | An unspecified waiter wakes; no FIFO (first in, first out) | `FUTEX_WAKE` gives no ordering ✅[^fwake] |
| Robust owner died (lab: a child process held a process-shared robust mutex and exited, once while no other task waited, once while one parent thread was blocked on it) | No waiter: the word becomes exactly `0x40000000`. Blocked waiter: the kernel leaves `0xc0000000` (`FUTEX_WAITERS` kept), and the waiter's `pthread_mutex_lock` returns 130 (`EOWNERDEAD`) with the word already holding its own TID plus `FUTEX_WAITERS`. Either way the dead owner's TID bits are cleared | Observed in the lab ✅[^lab] ✅[^t200-x1]; the kernel sets the owner-died bit at exit ✅[^krobust]. (Updated on 2026-12-04, T-200: the case read "exited while no other task waited; the case with a blocked waiter was not run", and the result read "Word becomes exactly `0x40000000`: the dead owner's TID bits are cleared".) |
| `CLONE_THREAD` thread exits | No `SIGCHLD`, cannot be `wait`ed | Threads are detached from `wait(2)` ✅[^clone] |
| A thread calls `execve` | All other threads end; the leader runs the new program | ✅[^clone] |
| Python `threading.Lock` waiter | Sits in futex with op `0x189` (a bitset wait: `FUTEX_WAIT_BITSET` 9 · `FUTEX_PRIVATE_FLAG` 0x80 · `FUTEX_CLOCK_REALTIME` 0x100 ✅[^uapi-futex]), not `0x80` | Observed in the lab ✅[^lab]; glibc's general timed wait uses `FUTEX_WAIT_BITSET` ✅[^glibc-futex] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Futex lock (glibc default mutex) | No system call when uncontended ✅[^glibc-lll-h] | Every contended acquire and hand-off costs kernel calls ✅[^glibc-lll-c] |
| Process-private futex | Lets the kernel optimize ✅[^futex2] | Cannot be shared across processes ✅[^lab] |
| Robust process-shared mutex | Survivors learn the owner died ✅[^robust2] | The next locker must handle `EOWNERDEAD` and call `pthread_mutex_consistent`, or the mutex becomes unusable ✅[^setrobust]; glibc keeps each held robust lock on the thread's user-space list ✅[^krobust]. (Corrected on 2026-12-04: this cell read "One extra system call per thread lifetime to register the list"; glibc 2.39 makes that call for every thread whether or not it uses robust mutexes ✅[^glibc-create] ✅[^glibc-tls], so choosing them adds none.) |

## Takeaways
- Group `futex` calls by their address argument first; many calls on a mutex's address mean contention on that lock, while joins and condition variables also wait in futex. (Corrected on 2026-12-04: read "Read many `futex` calls as contention, and group them by their address argument to find the lock"; thread joins and condition variables also wait in futex, so not every call is contention, see the Summary's correction and How it works; reason added on 2026-12-04.) [rule-candidate]
- In `/proc`, a per-thread `Pid:` is a TID; the process is the `Tgid:`.
- Never mix the private flag between waiter and waker; a futex in shared memory across processes must not use it.
- Use robust mutexes for locks in memory shared between processes that may crash, and handle `EOWNERDEAD`. [rule-candidate]

## Verification status
- Verified: 44 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [futex(2)](https://man7.org/linux/man-pages/man2/futex.2.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: user-space fast path, private flag. [^futex2]
- [FUTEX_WAIT(2const)](https://man7.org/linux/man-pages/man2/FUTEX_WAIT.2const.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: compare-and-block, `EAGAIN`, spurious wake-ups. [^fwait]
- [FUTEX_WAKE(2const)](https://man7.org/linux/man-pages/man2/FUTEX_WAKE.2const.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: wake count, no order. [^fwake]
- [clone(2)](https://man7.org/linux/man-pages/man2/clone.2.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: `CLONE_THREAD`, TGID and TID, flag dependencies, exit and `execve`. [^clone]
- [pthreads(7)](https://man7.org/linux/man-pages/man7/pthreads.7.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: NPTL 1:1, `clone` and `futex`, one thread group. [^pthreads]
- [get_robust_list(2)](https://man7.org/linux/man-pages/man2/set_robust_list.2.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: owner-died notification, `execve` since 2.6.28. [^robust2]
- [A description of what robust futexes are](https://docs.kernel.org/locking/robust-futexes.html) — Linux kernel documentation (Ingo Molnar), living. Rank 1. Backs: `FUTEX_OWNER_DIED` value, exit-time cleanup, one registration per thread, user-space list. (Corrected on 2026-12-04: the title read "Robust futexes: a new approach"; the page's title is the one above, and "New approach to robust futexes" is a section heading.) [^krobust]
- [pthread_mutexattr_setrobust(3)](https://man7.org/linux/man-pages/man3/pthread_mutexattr_setrobust.3.html) — Linux man-pages project (man-pages 6.19), living. Rank 1. Backs: `EOWNERDEAD`, `pthread_mutex_consistent`, unusable mutex if unlocked first. [^setrobust]
- [include/uapi/linux/futex.h at v6.18](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/include/uapi/linux/futex.h?h=v6.18) — Linux kernel, 2025. Rank 1. Backs: operation and flag values (`FUTEX_WAIT_BITSET` 9, `FUTEX_PRIVATE_FLAG` 128, `FUTEX_CLOCK_REALTIME` 256). [^uapi-futex]
- [arch/x86/entry/syscalls/syscall_64.tbl at v6.18](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/arch/x86/entry/syscalls/syscall_64.tbl?h=v6.18) — Linux kernel, 2025. Rank 1. Backs: `futex` is system call 202 on x86-64. [^x86-syscalls]
- [sysdeps/nptl/lowlevellock.h at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=sysdeps/nptl/lowlevellock.h;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: lock states, CAS fast path, unlock. [^glibc-lll-h]
- [nptl/lowlevellock.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=nptl/lowlevellock.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: slow-path loop, wake 1. [^glibc-lll-c]
- [nptl/futex-internal.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=nptl/futex-internal.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `FUTEX_WAIT_BITSET` timed waits. [^glibc-futex]
- [nptl/pthread_create.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=nptl/pthread_create.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `set_robust_list` at thread start. [^glibc-create]
- [sysdeps/nptl/dl-tls_init_tp.c at glibc-2.39](https://sourceware.org/git/?p=glibc.git;a=blob_plain;f=sysdeps/nptl/dl-tls_init_tp.c;hb=refs/tags/glibc-2.39) — GNU C Library, 2024. Rank 1. Backs: `set_robust_list` for the main thread in `__tls_init_tp`. [^glibc-tls]
- `research/linux/threads-and-futexes-2026-12-04/run-all.out.txt` — the lab run (`futex_lab.py`, `run-all.sh`), with `uname -a` and versions at the top. [^lab]
- `research/linux/threads-and-futexes-2026-12-04/t200-rerun/run-all.out.txt` lines 35–67 — T-200 re-run of 2026-12-04 on the same kernel, glibc and Python: a robust mutex whose owner died while a waiter was blocked (return code line 46, word seen by the waiter line 47, word as the kernel left it line 61). [^t200-x1]
- `linux/processes/threads-and-futexes-deep-dive.md` — the deep dive this doc was synthesized from (local artifact, not a fact source).

## Related
- `linux/processes/threads-and-futexes-deep-dive.md` — full mechanism, all lab sections, not-run steps.
- `linux/processes/process-lifecycle.md` — `fork`, `execve`, `wait`.
- `linux/processes/signals.md` — process-wide dispositions, per-thread masks.
- `linux/processes/cpu-scheduling.md` — what runs a woken waiter.
- `rust/best-practices/synchronization-patterns-deep-dive.md` — Rust std locks on futex waits.

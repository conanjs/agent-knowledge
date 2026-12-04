# Threads, futexes and NPTL lab, 2026-12-04 (tracker item T-138)

The lab behind `knowledge/linux/processes/threads-and-futexes-deep-dive.md` and `knowledge/linux/processes/threads-and-futexes.md`. Functional only: return codes, lock-word values and which system call a waiting thread sits in, read through Python `ctypes` and `/proc`; nothing is timed.

This README was added on 2026-12-04 for T-200 (flag 8 of `research/_audit/t200-plan-2026-12-04/README.md` §7). It describes only what the scripts and outputs in this folder show; the original run's date and versions come from `run-all.out.txt`.

## Versions (from `run-all.out.txt` lines 2–14)

| Item | Value |
|---|---|
| Run date | `2026-12-03T18:23:33Z` (UTC; 2026-12-04 local time) |
| Kernel | `Linux 6.18.58.1-microsoft-standard-WSL2 #1 SMP PREEMPT_DYNAMIC Tue Oct 27 00:24:11 UTC 2026 x86_64` (WSL 2, distribution `Ubuntu-24.04`) |
| Distribution | Ubuntu 24.04.5 LTS |
| glibc | 2.39 (`ldd (Ubuntu GLIBC 2.39-0ubuntu8.8) 2.39`), NPTL 2.39 |
| Python | 3.12.3 |
| `perf_event_paranoid` | 2 |
| Yama `ptrace_scope` | 1 |

`smoke.out.txt` adds: user ID 1000, and `/usr/bin/perf` is Ubuntu's wrapper script, which found no `perf` for kernel 6.18.58.1.

## Commands (from `commands.txt`)

From Git Bash on Windows 11, in this folder:

```sh
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -- sh ./smoke.sh > smoke.out.txt 2>&1              # environment check
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -- sh ./smoke-futex.sh > smoke-futex.out.txt 2>&1  # section A only, 60 s timeout
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -- sh ./run-all.sh > run-all.out.txt 2>&1          # sections A-E and the perf attempts
```

## Files

| File | What it is |
|---|---|
| `futex_lab.py` | The lab script, sections A to E (below); `python3 futex_lab.py a b c d e` |
| `contend.py` | Workload of the `perf` attempts: N threads share one `threading.Lock` for 2000 loops each |
| `smoke.sh`, `smoke.out.txt` | Environment check: `uname -a`, Python version, the `perf` wrapper, `perf_event_paranoid`, user ID, NPTL and `ldd` versions |
| `smoke-futex.sh`, `smoke-futex.out.txt` | Section A only, under `timeout 60`; exit 0 |
| `run-all.sh`, `run-all.out.txt` | Versions, sections A to E under `timeout 120` (exit 0), three `perf` attempts and a tracefs listing |
| `commands.txt` | The three commands above |
| `t200-rerun/` | The T-200 re-run of 2026-12-04 (robust mutex with a blocked waiter, `strace`/`gcc` check, `ps -L`/`top -H`, and two Python checks); see its README |

## Sections of `futex_lab.py` and what `run-all.out.txt` shows

| Section | What it does | Result (`run-all.out.txt` lines) |
|---|---|---|
| A | Raw `futex(2)` through `ctypes` `syscall`: wait with a wrong expected value, wait with a 0.2 s timeout, wake with no waiters, 3 waiters woken with `n=1` then `n=INT_MAX`, private/shared flag mismatch between threads (A5) and between a parent and a forked child on a `MAP_SHARED` word (A6) | `EAGAIN`, `ETIMEDOUT`, 0, then 1 and 2; each waiter in `202 <uaddr> 0x80 0x0`; A5 shared wake 0 then private wake 1; A6 private wake 0 then shared wake 1, child exit 0 (16–33) |
| B | 3 Python threads: `os.getpid()`, `gettid()`, `/proc/<pid>/task`, per-task `status` | PID 44 = main TID; workers 50, 51, 52, each `Tgid=44` and its own TID in `Pid:` (34–45) |
| C | A default glibc `pthread_mutex_t` driven through `ctypes`: lock word uncontended, then with 3 blocked threads | word 0 → 1 → 0; with 3 waiters word 2, each in `202 <mutex addr> 0x80 0x2`, `wchan` `futex_do_wait`; all 3 acquired, word 0 (46–60) |
| D | 2 threads blocked on a CPython `threading.Lock` | each in `202 <heap addr> 0x189 0x0` (61–64) |
| E | `get_robust_list` in the main thread and one new thread; a forked child locks a robust, process-shared mutex and exits holding it, with no other task waiting | both heads registered, 24 bytes, different per thread; word `0x40000000` after the child exited; parent's lock 130 (`EOWNERDEAD`), `consistent` 0, `unlock` 0 (65–79) |

## Not obtained

| Attempt | What the output shows (`run-all.out.txt` lines) |
|---|---|
| `perf stat -e syscalls:sys_enter_futex` with `/usr/bin/perf` | Ubuntu's wrapper: "perf not found for kernel 6.18.58.1-microsoft" (81–90) |
| The same with `/usr/lib/linux-tools/6.8.0-151-generic/perf` | "unknown tracepoint", "Unable to find debugfs/tracefs" (91–104) |
| `perf trace -s` with that binary, 4 threads | "Unable to find debugfs/tracefs" (105–110) |
| `ls /sys/kernel/tracing` as the user | printed nothing; the `exit=0` after it is the status of `head`, the last command of the pipe (111–112) |

No script in this folder runs `strace` or `gcc`; the T-200 re-run (`t200-rerun/run-all.out.txt` lines 69–74) records that neither is installed.

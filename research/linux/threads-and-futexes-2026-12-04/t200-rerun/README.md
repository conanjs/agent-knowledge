# T-200 re-run of the threads and futexes lab (row L2), 2026-12-04

**What.** Five checks (X1 to X5) run on WSL 2 (Windows Subsystem for Linux) `Ubuntu-24.04`, on the same kernel, glibc and Python as the original lab in the parent folder. Behaviour, return codes, lock-word values and tool output only; nothing is timed.

**Why.** Tracker item T-200 and its plan, `research/_audit/t200-plan-2026-12-04/README.md` §3 row "L2 Linux/WSL", listed these claims as unverified in the PR #61 docs:

| Case | Claim it settles | Doc and line (main at 3db1bd7) |
|---|---|---|
| X1 | A robust mutex whose owner dies while another task is blocked on it (T-200 item 3): the waiter's return code and whether `FUTEX_WAITERS` stays set in the word | `knowledge/linux/processes/threads-and-futexes-deep-dive.md:212`, `knowledge/linux/processes/threads-and-futexes.md:76` |
| X2 | No `strace` and no `gcc` in the distribution | `threads-and-futexes-deep-dive.md:180` |
| X3 | `top -H` and `ps -L` print TIDs (thread IDs) under "PID" | `threads-and-futexes-deep-dive.md:220` |
| X4 | Ubuntu rebuilds and patches its Python without changing the version number; its changelog is the record | `knowledge/python/python-versions-and-support-deep-dive.md:84` (second marker), `:112` |
| X5 | The effective TLS floor of `ssl.create_default_context()` on Ubuntu's 3.12.3, which reports `minimum_version` `MINIMUM_SUPPORTED` | `knowledge/python/standard-library/network-clients-and-pickle-deep-dive.md:116`, `knowledge/python/standard-library/sockets-and-network-clients.md:77` |

**Who and where.** A Claude Code subagent (Opus 5.5), from Git Bash on Windows 11 Pro 10.0.26300 x64, in the worktree `D:\Company\ak-wt\t200-l2` (branch `kb/t200-l2`), which WSL sees as `/mnt/d/Company/ak-wt/t200-l2`.

## Run-time estimate (written before the main run)

- Smoke (`smoke.sh`): under 1 minute.
- Main run (`run-all.sh`): under 2 minutes; every Python step has a 60-second `timeout`, and the X3 process sleeps at most 30 seconds.

## Versions (from `run-all.out.txt` lines 2–16)

| Item | Value | Same as the original lab (`../run-all.out.txt` lines 4–10)? |
|---|---|---|
| Kernel | `6.18.58.1-microsoft-standard-WSL2 #1 SMP PREEMPT_DYNAMIC Tue Oct 27 00:24:11 UTC 2026 x86_64` | yes |
| Distribution | Ubuntu 24.04.5 LTS | yes |
| glibc | 2.39 (`libc6 2.39-0ubuntu8.8`), NPTL 2.39 | yes |
| Python | `Python 3.12.3 (main, Jul 15 2026, 23:46:41) [GCC 13.3.0]`, package `python3.12 3.12.3-1ubuntu0.16` | yes (3.12.3) |
| OpenSSL | 3.0.13 30 Jan 2024, packages `libssl3t64` and `openssl` `3.0.13-0ubuntu3.15` | not recorded there |
| procps (`ps`, `top`) | `2:4.0.4-4ubuntu3.3` | not recorded there |

No Docker, no downloads, no packages installed. `strace` and `gcc` are absent and were not installed (X2).

## Commands

From Git Bash, in this folder:

```sh
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -- sh ./smoke.sh > smoke.out.txt 2>&1     # versions, tools, ctypes symbols; exits 1 at the first missing prerequisite
MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -- sh ./run-all.sh > run-all.out.txt 2>&1 # X1-X5
```

Smoke ran at 2026-12-04T06:04:28Z (`smoke.out.txt` line 2) and printed `smoke OK`. The committed `run-all.out.txt` is the second full run, at 2026-12-04T06:09:44Z (line 2): the first run (06:05:07Z) gave the same X1 to X5 results, and `run-all.sh` was then extended with the `sed -n` lines of the OpenSSL changelog (X5) and run again; the first run's output was overwritten.

## Files

| File | What it is |
|---|---|
| `smoke.sh`, `smoke.out.txt` | Smoke step and its output |
| `run-all.sh`, `run-all.out.txt` | The full run and its raw output |
| `x1_robust_waiter.py` | X1: imports the helpers of `../futex_lab.py` (`libc`, `gettid`, `futex`, `wait_in_futex`, `task_file`). X1a: a parent thread blocks in `pthread_mutex_lock` on a robust, process-shared mutex held by a forked child, then the child exits. X1b: the same, but the parent thread blocks in a raw shared `FUTEX_WAIT` on the word after `FUTEX_WAITERS` is set by hand, so it reads the word exactly as the kernel left it |
| `x3_two_threads.py` | X3: a Python process with a main thread and one worker that prints its PID and both TIDs, then sleeps |
| `x5_tls_floor.py` | X5: prints the default context's settings, makes a throwaway self-signed `localhost` certificate with the system `openssl` in a temporary directory (deleted at the end, not committed), and runs four handshakes on `127.0.0.1` |

## Results

| Case | Result | `run-all.out.txt` lines |
|---|---|---|
| X1 baseline | `../futex_lab.py e` again: no waiter, word `0x40000000` after the owner exited, next lock 130 (`EOWNERDEAD`), as in the original run | 17–33 (word 25, rc 28) |
| X1a | The waiter sat in syscall 202 (futex) on the mutex address with operation `0x0` (shared `FUTEX_WAIT`) and expected value `0x8000001d` = child TID 29 \| `FUTEX_WAITERS`; `wchan` `futex_do_wait`. After the child exited, the waiter's `pthread_mutex_lock` returned 130 (`EOWNERDEAD`); the word it then saw was `0x8000001e`: its own TID 30 with `FUTEX_WAITERS` still set and no `FUTEX_OWNER_DIED`. `pthread_mutex_consistent` 0, `pthread_mutex_unlock` 0, word 0 | 35–52 (syscall 40, rc 46, word 47) |
| X1b | With a raw waiter blocked, the word the kernel left was `0xc0000000`: `FUTEX_WAITERS` and `FUTEX_OWNER_DIED` set, TID bits 0; the raw wait returned 0 (woken). The parent's next `pthread_mutex_lock` returned 130 and stored its TID 28 with `FUTEX_WAITERS` (`0x8000001c`) | 53–67 (word 61, rc 62) |
| X2 | `command -v strace` and `command -v gcc` both exit 127; `dpkg-query -W strace gcc` finds neither package (exit 1) | 69–74 |
| X3 | Process 34 with threads 34 and 36. `ps -L`: the `PID` column shows 34 on both rows and the `LWP` column shows the TIDs 34 and 36 (also with the default columns). `top -H`: the `PID` column shows 34 and 36, the TIDs | 76–95 |
| X4 | The changelog's newest entry is `3.12.3-1ubuntu0.16`, dated `Thu, 16 Jul 2026 01:46:41 +0200` (= 2026-07-15 23:46:41 UTC, the build date `python3 -VV` prints on line 6); entry `3.12.3-1ubuntu0.15` adds CVE patches (for example CVE-2025-13462 in `Lib/tarfile.py`). The file holds 15 Ubuntu revisions of 3.12.3 (`3.12.3-1ubuntu0.1` to `0.16`, no `0.14`) after Debian's `3.12.3-1` | 97–198 (header 98, date 103, CVE 111, entry list 159–174) |
| X5 | Default context: `minimum_version` `MINIMUM_SUPPORTED`, `security_level` 2, `OP_NO_TLSv1`/`OP_NO_TLSv1_1` not set. `/etc/ssl/openssl.cnf` has no `MinProtocol`, `CipherString`, `SECLEVEL` or `system_default` line (the only grep hit, line 17 `openssl_conf = openssl_init`, matched `ssl_conf` inside `openssl_conf`); `OPENSSL_CONF` unset. c1 default client against a TLS 1.1-only server: client `TLSV1_ALERT_PROTOCOL_VERSION`, server `UNSUPPORTED_PROTOCOL`. c2 only the client's security level lowered to 0: `ok TLSv1.1`. c3 only `minimum_version` lowered to `TLSv1` (security level 2): fails as c1. c4 TLS 1.2 server: `ok TLSv1.2`. Ubuntu's OpenSSL changelog: "Set OPENSSL_TLS_SECURITY_LEVEL=2 as compiled-in minimum security level", with level 2 prohibiting TLS versions below 1.2 (3.0.5-2ubuntu1 entry), and "-DOPENSSL_TLS_SECURITY_LEVEL=2 is now hard-coded" (3.0.7-1ubuntu1 entry) | 199–326 (settings 300–304, c1 312–313, c2 315–316, c3 320–321, c4 323–324, changelog 271, 293–295) |

**Not concluded here.** X1 ran once, with a child process as the owner and one waiter; several waiters, a thread (not process) owner and priority-inheritance mutexes were not run. The X5 changelog lines come from older entries (`3.0.5-2ubuntu1`, `3.0.7-1ubuntu1`); the run shows the behaviour on the installed 3.0.13-0ubuntu3.15, not which patch implements it today.

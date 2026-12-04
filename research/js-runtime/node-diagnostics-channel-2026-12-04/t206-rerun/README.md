# T-206 part 5: why a report run in a 128 MiB container exits with 139, and what the report's `rss` counts (2026-12-04)

**What.** Two questions left open by `../t205-rerun/README.md`:
1. With `--max-old-space-size` 64 to 120 in a container limited to 128 MiB, Node.js wrote a diagnostic report after the V8 heap out-of-memory (OOM) error and then ended with exit code 139 and `OOMKilled` `false`. 139 is 128 + 11, `SIGSEGV`, where an abort would give 134 (`SIGABRT`, 6). Why?
2. Those reports' `resourceUsage.rss` was above the container's 134217728-byte limit (143409152 to 167694336 at 96, 112 and 120 MiB). What unit is it in, and what does it count?

**Why.** T-206 part 5 (tracker item, follow-up of T-205). The deep dive `knowledge/js-runtime/node-diagnostics-channel-and-reports-deep-dive.md` §3 records "report written, then exit 139" without a reason.

**How.**
- `run-t206.sh <case>…` runs each case in the original lab's image in a named container `t206j-<case>` under `--network none --memory=128m --memory-swap=128m`, the original lab folder mounted at `/lab`, working directory `/lab/cases` (so `oom.js` is `../cases/oom.js`, unchanged). After each run it saves the `docker run` output, `docker inspect` (`OOMKilled` and exit code, the State JSON, memory, network, `--init` and the command), and a summary of each report written.
- Exit-code cases, all with `--max-old-space-size=64` (a limit that wrote a report in every T-205 run):
  - e1: `node` as the container's first process (PID 1), with `--report-on-fatalerror`, as in T-205.
  - e2: the same without `--report-on-fatalerror`, to see whether the report matters.
  - e3: `docker run --init`, so Docker's init (`docker-init`) is PID 1 and Node.js is its child.
  - e4: `sh -c 'node …; echo "node exit status seen by sh (PID 1): $?"; exit $?'`, so `sh` is PID 1 and prints Node.js's status.
  - e5 and e6: `node --abort-on-uncaught-exception -e "throw new Error(…)"`, as PID 1 and under `--init`: an abort with no heap pressure.
- `dmesg-read2`: the kernel log of the Docker Desktop WSL 2 virtual machine (`wsl -d docker-desktop dmesg`), filtered for `traps:`, `segfault`, `general protection`, `oom`, `Killed process` and `node[`. `oomblock-read4`: the whole OOM-kill block of that log. The log's process IDs are the VM's, not the container's; each trap line is matched to a container by order and by the gaps between the containers' `FinishedAt` times.
- `l1-libc-at`: `cases/elf-at.js` reads the image's `libc.so.6` and prints the byte at the file offset the kernel log names and the dynamic symbol that covers it.
- rss cases: `cases/rss-probe.js` grows the heap as `oom.js` does and, every 8 MiB of `heapUsed`, prints one `probe` line: `/proc/self/stat` field 24 times the page size (what libuv's `uv_resident_set_memory` returns), `VmRSS`, `RssAnon`, `RssFile` and `RssShmem` from `/proc/self/status`, `process.memoryUsage().rss`, the container cgroup's `memory.current`, `memory.peak`, `memory.max` and the `anon`, `file`, `kernel`, `shmem` and `file_mapped` lines of `memory.stat`, and the resident bytes of each file mapping in `/proc/self/smaps`. Its first line also holds `process.report.getReport().resourceUsage.rss` and `maxRss`, read between two reads of `/proc/self/stat`, to compare units. r1 ran it with `--max-old-space-size=120`, r2 with 64, r3 with 96, all with `--report-on-fatalerror`.
- `rm-containers.sh` records each kept container's ID and State (to match the kernel log's memory-cgroup path), then removes them.

**Versions.**
- Image: `node:24.22.1-bookworm-slim`, local, ID `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c` (`node@sha256:be8204d4…`), the original lab's and T-205's digest; Node.js v24.22.1; glibc `libc6:amd64 2.36-9+deb12u14` (`out/smoke.txt:2`, `:6`; `out/l1-libc-at.txt:3`).
- Docker Desktop: server and client 29.9.2, linux/amd64, kernel 6.18.58.1-microsoft-standard-WSL2, cgroup v2 (`out/smoke.txt:3–4`).
- Host: Windows 11 Pro 10.0.26300 x64, Git Bash.
- Nothing was downloaded. The source excerpts behind the explanation are in `research/_audit/t201-sources-2026-12-04/t206/`.

**Estimate** (written before the main run). Each case is one short container run, as in T-205 (seconds each); 8 cases plus the smoke step and the kernel log: under 10 minutes.

**Commands** (2026-12-04, from this folder, Git Bash):

```bash
./run-t206.sh smoke                                   # out/smoke.txt
./run-t206.sh e1-pid1-report e2-pid1-noreport e3-init-report e4-sh-report e5-pid1-abort e6-init-abort dmesg   # first kernel-log read: see "Superseded" below
./run-t206.sh l1-libc-at
./run-t206.sh r1-probe-120 r2-probe-64
./run-t206.sh r3-probe-96                             # added after r1 was OOM-killed (below)
./run-t206.sh dmesg                                   # second read; renamed to out/dmesg-read2.txt, and the case to dmesg-<label>
./run-t206.sh oomblock-read3                          # failed (awk quoting): out/superseded/oomblock-read3/
./run-t206.sh oomblock-read4
./rm-containers.sh > out/rm-containers.txt 2>&1
```

## Results

### Exit codes

| Case | PID 1 | Report flag | `docker run` exit | `OOMKilled ExitCode` | Report | Kernel log |
|---|---|---|---|---|---|---|
| e1 | `node` | yes | 139 (`out/e1-pid1-report.run.txt:29`) | `false 139` (`out/e1-pid1-report.inspect-oomkilled-exitcode.txt:1`) | 1 (`out/e1-pid1-report.run.txt:10–11`, `.reports.txt:1`) | `general protection fault … in libc.so.6[2650f,…]` (`out/dmesg-read2.txt:7`) |
| e2 | `node` | no | 139 (`out/e2-pid1-noreport.run.txt:27`) | `false 139` | 0 | the same fault (`out/dmesg-read2.txt:8`) |
| e3 | `docker-init` | yes | 134 (`out/e3-init-report.run.txt:29`) | `false 134` | 1 (`out/e3-init-report.run.txt:10–11`) | none |
| e4 | `sh` | yes | 134 (`out/e4-sh-report.run.txt:31`); `sh` printed `node exit status seen by sh (PID 1): 134` and `Aborted (core dumped)` (`:29–30`) | `false 134` | 1 (`:10–11`) | none |
| e5 | `node` | — (`--abort-on-uncaught-exception`) | 133 (`out/e5-pid1-abort.run.txt:13`) | `false 133` | — | `trap int3 … in node[23f0d6c,…]` (`out/dmesg-read2.txt:9`) |
| e6 | `docker-init` | — (`--abort-on-uncaught-exception`) | 133 (`out/e6-init-abort.run.txt:13`) | `false 133` | — | the same `int3` (`out/dmesg-read2.txt:10`) |

- The `--init` and `sh` rows show what Node.js itself does after the report: it ends on `SIGABRT` (134 = 128 + 6), as `abort()` should. Only as PID 1 does the same run end with 139.
- The report is not the cause: e2, without `--report-on-fatalerror`, also ended with 139.
- The faulting instruction: the kernel log names file offset `0x2650f` of `libc.so.6` in both PID 1 runs and in r2 and r3 (`out/dmesg-read2.txt:7–8`, `:16–17`). In the image's `libc.so.6` (sha256 `6b4a4535…`), that offset holds `0xf4`, the x86 HLT instruction, 0x170 bytes into the dynamic symbol `abort` (`out/l1-libc-at.txt:6–8`).
- Matching the trap lines to containers: the six trap lines' kernel times (74.685, 78.547, 89.357, 92.197, 182.787, 204.589 s) minus the six `FinishedAt` times of e1, e2, e5, e6, r2 and r3 (`out/rm-containers.txt:2–3`, `:6–7`, `:9–10`) give the same boot time within 0.5 s; e3 and e4 (`SIGABRT`) and r1 (`SIGKILL`) have no trap line, as expected for signals that are not faults.
- The explanation, from the sources (excerpts in `research/_audit/t201-sources-2026-12-04/t206/node-oom-abort-exit-code.txt`): Node.js's OOM handler writes the report, then calls `abort()`; glibc's `abort()` raises `SIGABRT` and, if the process is still alive, executes `hlt`. The first process of a PID namespace is marked `SIGNAL_UNKILLABLE`, and a default-action signal it sends itself is dropped, so `SIGABRT` does nothing to Node.js as PID 1. `hlt` in user mode is a general protection fault; the kernel logs it and sends a forced `SIGSEGV`, which clears `SIGNAL_UNKILLABLE` and ends the process: 128 + 11 = 139.
- `--abort-on-uncaught-exception` takes another path: V8 crashes with `int3` (its default `--hard-abort`), a `SIGTRAP` (5), so 133 with or without `--init` (`research/_audit/t201-sources-2026-12-04/t206/v8-abort-on-uncaught-exception.txt`).

### `resourceUsage.rss`

- Unit: bytes. In r3, the report from `getReport()` gave `rss` 47419392 between two reads of `/proc/self/stat` field 24 times 4096 (46342144 before, 47419392 after) (`out/r3-probe-96.run.txt:3`); r1 and r2 the same (`out/r1-probe-120.run.txt:3`, `out/r2-probe-64.run.txt:3`). `maxRss` equalled `rss` in each report written (`out/e1-pid1-report.reports.txt:7`, `out/r2-probe-64.reports.txt:7`, `out/r3-probe-96.reports.txt:7`).
- What it counts: the whole resident set, file-backed pages included. At the last probe before r3's report (heap used ≥ 88 MiB), `rss` was 148525056 bytes: `RssAnon` 101310464 plus `RssFile` 47697920, of which 43986944 bytes were `/usr/local/bin/node` (`out/r3-probe-96.run.txt:14`). The report written a moment later had `rss` 155435008 (148.2 MiB) (`out/r3-probe-96.reports.txt:7`).
- What the container limit counts: at that probe the cgroup's `memory.current` was 105033728 (100.2 MiB) with `anon` 101322752, `kernel` 2580480 and `file` 0 (`out/r3-probe-96.run.txt:14`). In all 35 probe lines of r1, r2 and r3, the cgroup's `file` was 0 or 4096 bytes (one page) while `RssFile` was 38637568 to 47841280 bytes (36.8 to 45.6 MiB), and `memory.current` stayed at or below 131244032 bytes (125.2 MiB) (`out/r1-probe-120.run.txt:3–17`, `out/r2-probe-64.run.txt:3–10`, `out/r3-probe-96.run.txt:3–14`). The resident file pages, mostly the `node` binary, were not charged to this container's cgroup, so `rss` can exceed the limit while `memory.current` stays below it.
- The kernel's own count at an OOM kill agrees: r1 (`--max-old-space-size=120` with the probe's extra memory) was killed (`out/r1-probe-120.inspect-oomkilled-exitcode.txt:1`: `true 137`) when the cgroup's usage hit its limit, `memory: usage 131072kB, limit 131072kB`, with `anon 131248128` and `file 0` (`out/oomblock-read4.txt:32`, `:35–36`), while the killed process had `anon-rss:127692kB, file-rss:46444kB` (`out/oomblock-read4.txt:100`). The cgroup path in that block is r1's container ID `2a36bab4…` (`out/oomblock-read4.txt:99`, `out/rm-containers.txt:8`).
- Not determined: which cgroup the `node` binary's page-cache pages are charged to (the cgroup v2 docs say a page is charged to the cgroup that first brought it in; earlier containers of the same image on this VM would explain it, but that was not traced), and whether a cold page cache, where those pages would be charged to the container itself, changes the edge between 120 and 122 MiB that T-205 measured.

### r1 was OOM-killed

r1 used `--max-old-space-size=120`, a limit that wrote a report in both T-205 runs of `oom.js`. With the probe (its `getReport()` call, the `getconf` child process and the `/proc` reads), the process was OOM-killed with no report: exit 137, `OOMKilled` `true` (`out/r1-probe-120.run.txt:18`, `out/r1-probe-120.inspect-oomkilled-exitcode.txt:1`), after 15 probe lines (`out/r1-probe-120.run.txt:3–17`). r3 (96 MiB) was added to get a report above 128 MiB of `rss` with probe lines. r1's probe lines and its OOM-kill block are used above; it does not change the T-205 result for `oom.js`.

### Superseded

- The first kernel-log read (case `dmesg`, after e1–e6, 2026-12-04T14:57:36Z, uptime 94.77 s) wrote `out/dmesg.txt`, and the second read, by the same case, overwrote it. The first read's four trap lines (log lines 478, 491, 528, 541) are the first four trap lines of the second read, at the same log line numbers (`out/dmesg-read2.txt:7–10`); its uptime line is lost. The script now writes one file per read (`dmesg-<label>`).
- `out/superseded/oomblock-read3/oomblock-read3.txt`: the first try at the OOM-block read failed with an awk quoting error (exit 1). `out/oomblock-read4.txt` is the working read.

## Files

| File | Content |
|---|---|
| `run-t206.sh` | Every case above |
| `cases/rss-probe.js` | The heap-growing probe (rss cases) |
| `cases/elf-at.js` | Byte and dynamic symbol at a file offset of an ELF64 file |
| `rm-containers.sh`, `out/rm-containers.txt` | Container IDs, `OOMKilled`, exit codes and `FinishedAt` of the kept containers, then their removal |
| `out/smoke.txt` | Image ID and digest, Docker and kernel versions, Node.js version, `docker-init` as PID 1 under `--init`, page size, the cgroup files |
| `out/<case>.run.txt` | The command and its full output, then the `docker run` exit code |
| `out/<case>.inspect-oomkilled-exitcode.txt`, `.inspect-state.json`, `.inspect-config.txt` | `docker inspect`: `OOMKilled` and exit code; the State JSON; memory, swap, network, `Init` and the command |
| `out/<case>.reports.txt`, `out/reports-<case>/` | Report count, listing and summary; the report files (folders without a report are empty and not kept by git) |
| `out/l1-libc-at.txt` | glibc package version, `libc.so.6` path and sha256, the byte and symbol at offset `0x2650f` |
| `out/dmesg-read2.txt` | Kernel version, uptime, `exception-trace`, and the trap and OOM lines of the kernel log |
| `out/oomblock-read4.txt` | The OOM-kill block of the kernel log (r1) |
| `out/superseded/oomblock-read3/` | The failed first OOM-block read |

# Lab: libuv's poll step on Linux (epoll) and macOS (kqueue), and the `uv_write` path

Shows what libuv inside Node.js asks the Linux kernel, with the system calls printed by `strace` (a tool that prints
every system call a process makes), and which libuv phase calls a write callback when the kernel does not take all
bytes at once. It continues `../callback-path-lab/`, which measured the same call chain on macOS.

Explained in `knowledge/js-runtime/libuv-poll-backends-epoll-kqueue-and-iocp-deep-dive.md`.

## Versions

| System | Versions | Date |
|---|---|---|
| Linux | Node.js 24.22.1 (libuv 1.52.1), official image `node:24.22.1` (Debian 12, glibc 2.36), kernel `7.2.12-orbstack` arm64 (the Linux virtual machine of OrbStack 2.2.5, Docker Engine 29.8.2), strace 6.1, gdb 13 | 2026-12-20 |
| macOS | Node.js 24.22.1 (libuv 1.52.1), macOS 26.1 arm64; for the `kevent` trace also Apple clang 17.0.0 | 2026-12-20; the `kevent` trace 2026-12-21 |
| Windows | Node.js 24.22.1 (libuv 1.52.1), Windows 11 Pro 10.0.26300 x64; run on another machine, outputs in `../callback-path-lab/windows/` (see Windows below) | 2026-12-20 |

## How to run

```bash
sh run-linux.sh                       # builds the image (Dockerfile), then runs inside-linux.sh twice
sh run-macos.sh                       # macOS: builds macos/kevent-trace.c, runs the same scripts under it
cd uv-write
node big-write.cjs        > macos/big-write-output.txt 2>&1
node ipc-send-handle.cjs  > macos/ipc-send-handle-output.txt 2>&1
node race-write.cjs 30    > macos/race-write-output.txt 2>&1
node race-write.cjs 100 8192,16384,32768 > macos/race-write-large-sizes-output.txt 2>&1
node race-write.cjs 100 4096,6144,8192   > macos/race-write-mid-sizes-output.txt 2>&1
```

`run-linux.sh` starts two containers. The only difference is Docker's system-call filter (seccomp):

| Output folder | `docker run` option | Meaning |
|---|---|---|
| `linux/default-seccomp/` | `--cap-add SYS_PTRACE` | Docker's default filter stays on. It blocks the `io_uring` system calls. The extra right lets `strace` and `gdb` watch a process |
| `linux/seccomp-unconfined/` | `--security-opt seccomp=unconfined` | no filter, as on a Linux machine without Docker |

The `strace` options: `-f` (follow all threads), `-tt` (time of each call), `-T` (time spent inside each call, in `<…>` at
the end of a line), `-e trace=…` (print only the listed calls; the list is in `inside-linux.sh`).
The first number of a line is the thread id; the main thread's id equals the process id.

Each script writes lines that start with `MARK` using one `write(2, …)` system call each. They show up in the strace
output and tell which part of the script the next system calls belong to.

## Scripts and outputs: the poll step (Linux)

| Script | What it does | Output in each `linux/<mode>/` folder |
|---|---|---|
| `tcp-one-chunk.cjs` + `tcp-client.cjs` | A TCP server gets one connection and one 5-byte chunk, then closes. The client is a second process that is not traced and starts 0.5 s later | `strace-tcp-one-chunk.txt`, `tcp-one-chunk-stderr.txt` (the `MARK` lines, with the fd numbers and what `/proc/self/fd` says each fd is) |
| `poll-timeout.cjs` | Three states in a row: only a 300 ms timer; a `setImmediate` pending; only a listening server | `strace-poll-timeout.txt` |
| `read-file.cjs` | One `fs.readFile` and one `fs.stat`, run twice: plain and with the environment variable `UV_USE_IO_URING=1` | `strace-read-file.txt`, `strace-read-file-uv-use-io-uring-1.txt` |
| `../callback-path-lab/native-stacks.cjs` | The macOS script, unchanged | `native-stacks-output.txt` (the handle counts print; every stack is empty) |
| `stacks-for-gdb.cjs` with `stacks.gdb` | The same callbacks; `gdb` (a debugger) stops at each `MARK` write and prints the native stack | `stacks-by-gdb-output.txt`, and `strace-stacks-connect.txt` (the `connect` and `shutdown` calls of the same script) |
| `../ticks-lab/loop-count.cjs` | The ticks lab's script, unchanged | `loop-count-output.txt` |

Two more files in `linux/` were made by hand, each with its command in the first line: `process-report-native-stack-length.txt`
(how many native frames `process.report` returns in an arm64 and in an emulated x64 container) and `nm-libuv-symbols.txt`
(which libuv functions have a symbol in the image's `node` binary; `uv__run_pending` has none).

Why `gdb`: on Linux, `process.report.getReport().nativeStack` had 3 entries (the two report functions and one empty
name) on arm64 and also in an x64 container run through emulation, so the macOS method prints no stack there. `gdb`'s
own `bt` command stops at the first V8 frame too. `stacks.gdb` walks the stack by hand through the frame records
(on arm64 each frame stores the caller's frame pointer and the return address) and looks up each return address in
the symbol table of the `node` binary, which is not stripped. A nameless address is printed as the V8 marker; the one
below `node::Start` is start-up code of the C library, not V8.

## Scripts and outputs: the poll step (macOS)

macOS has no `strace`, and `dtruss` needs System Integrity Protection turned off. `macos/kevent-trace.c` gets the same
kind of output without root: it is a library that macOS loads into the Node.js process (`DYLD_INSERT_LIBRARIES`) and
that prints each call of `kqueue`, `kevent`, `socket`, `listen`, `accept`, `connect`, `shutdown`, and `read`, `write`
and `close` on sockets, then makes the real call. This works for the official Node.js binary because its signature
carries the entitlements `com.apple.security.cs.allow-dyld-environment-variables` and
`com.apple.security.cs.disable-library-validation` (`codesign -d --entitlements - "$(which node)"`, saved in
`macos/versions.txt`). A line shows: milliseconds since the first traced call, the thread, the call with its change
list, the result with the events returned, and the time spent in the call.

| Output in `macos/` | Script | What it shows |
|---|---|---|
| `kevent-tcp-one-chunk-default.txt` | `tcp-one-chunk.cjs` with Node's default flags | the calls of one connection; the wait for the client has `timeout=8099 ms` (8100 in other runs) |
| `kevent-tcp-one-chunk-no-memory-reducer.txt` | the same with `node --no-memory-reducer` | the same calls; the wait has no time limit |
| `kevent-poll-timeout.txt` | `poll-timeout.cjs` with `--no-memory-reducer` | timeout 0 then 300; 0 only when an immediate is pending; 0 then no limit |
| `kevent-read-file.txt` | `read-file.cjs` with `--no-memory-reducer` | four pool threads each send an `EVFILT_USER` trigger to the loop's kqueue for one `fs.readFile`, one for `fs.stat` |

Results in short:

- `kevent` both registers and waits: `kevent(kq=9, changes=[{ident=12 EVFILT_READ EV_ADD}], …, timeout=0 ms)`. There is
  no separate registration call as `epoll_ctl` on Linux.
- An event carries a count: `data=1` waiting connection on the listening socket, `data=5` bytes on the connection.
- The zero-timeout poll before each real poll is there, as on Linux.
- The 8099 or 8100 ms: V8's memory reducer posts a delayed task of 8000 ms plus 100 ms of slack
  (`deps/v8/src/heap/memory-reducer.cc`), and Node.js runs it as an un-referenced libuv timer (`src/node_platform.cc`).
- Four `kqueue()` calls: one is closed again at once (libuv's test that `EVFILT_USER` works); three stay, one per loop.

## Scripts and outputs: the `uv_write` path (`uv-write/`)

| Script | What it does | Outputs |
|---|---|---|
| `stack.cjs` | Helper: `MARK` lines, the native stack from `process.report` (macOS), and a wrapper around `handle.writeBuffer` that reports whether Node.js got a number back (the write finished inside the call) or a `WriteWrap` object (a libuv write request exists), plus `handle.writeQueueSize` | — |
| `big-write.cjs` | The server writes 5 bytes, then 64 MiB (67,108,864 bytes), to a client that does not read for 500 ms | `macos/big-write-output.txt`; `linux/big-write-output.txt`, `linux/big-write-stacks-by-gdb.txt`, `linux/strace-big-write-server.txt` (server alone in the traced process; the client's output is `big-write-client-output.txt`) |
| `ipc-send-handle.cjs` | `child.send(message)` and then `child.send(message, serverHandle)` on the channel to a forked child | `macos/ipc-send-handle-output.txt`; `linux/ipc-send-handle-output.txt`, `linux/ipc-send-handle-stacks-by-gdb.txt`, `linux/strace-ipc-send-handle.txt` |
| `race-write.cjs` | Many writes of one size after the other to a reader in another process that reads all the time; counts per size how each write went (A, B, C below) | `*/race-write-output.txt` (16 sizes × 30), `*/race-write-large-sizes-output.txt` (8, 16, 32 MiB × 100), `*/race-write-mid-sizes-output.txt` (4, 6, 8 MiB × 100); Linux also `race-write-stacks-by-gdb.txt`, `strace-race-write.txt` with `race-write-under-strace-output.txt` |

The three kinds of write in `race-write.cjs`:

| Kind | Seen from JavaScript | In libuv |
|---|---|---|
| A | `handle.writeBuffer` returned a number | `uv_try_write` took every byte; no request, no libuv callback |
| B | a `WriteWrap` came back and `writeQueueSize` is above 0 | `uv_write` was called and bytes are left; libuv waits for "writable" |
| C | a `WriteWrap` came back and `writeQueueSize` is 0 | `uv_try_write` took a part, and the rest was written inside `uv_write()` itself |

The Linux `uv-write` runs happen only in the `seccomp-unconfined` container, with `NO_NATIVE_REPORT=1` so that the
scripts do not call `process.report` (it returns no stack there and reads many files, which fills the trace).

## Results in short

| What | Linux | macOS |
|---|---|---|
| Poll call | `epoll_pwait(fd, events, 1024, timeout, NULL, 8)`, always first with timeout 0, then with the real timeout | not traced here (`kevent`, from source) |
| Timeout: 300 ms timer / `setImmediate` pending / only a server | 300 or 299 / 0 and no second call / -1 | not traced |
| Registering a descriptor | default filter: `epoll_ctl(EPOLL_CTL_ADD)`, one call each; no filter: `io_uring_enter(ring, n, n, IORING_ENTER_GETEVENTS)`, one call for n descriptors | not traced |
| `io_uring_setup` | `EPERM` under Docker's default filter; succeeds without it, once per libuv loop | does not exist |
| `fs.readFile`, also with `UV_USE_IO_URING=1` | `openat`, `statx`, `read`, `close` on 3 or 4 different pool threads, each followed by an 8-byte `write` to the loop's `eventfd` | — |
| `process.report` native stack | 3 entries, no libuv frame | full stack |
| 64 MiB write: bytes taken at once | 2,621,440 | 506,916 |
| 64 MiB write: its callback | `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv__io_poll` ← `uv_run` (gdb) | the same frames (`process.report`) |
| `child.send(message, handle)`: its callback | `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv_run` (gdb) | the same frames |
| Kind C in 1,080 writes without a tracer | 12 | 3 (all three with the pending-queue stack) |
| Kind C with a tracer attached | 35 of 60 under strace, 33 of 90 under gdb | — |
| Loop iterations with only a 50 ms timer | 1 | 2 (ticks lab) |

Numbers of kind C change from run to run: the case is a race between two processes.

## Windows

Five scripts ran on Windows 11 on 2026-12-20: `windows/win-handles.cjs`, `windows/win-raw-stacks.cjs` and the three
`uv-write` scripts `stack.cjs`, `big-write.cjs`, `race-write.cjs` (byte for byte the files of this lab). The task text
is `windows/message-for-windows-session.md`. A first send failed ("session is not active"); a second, to another
Windows session, worked. The outputs are not in this folder: they are in `../callback-path-lab/windows/`
(pull request 136 of the knowledge repository, merged). Machine: Windows 11 Pro 10.0.26300 x64, Node.js 24.22.1, libuv 1.52.1.

| What | Windows 11 |
|---|---|
| `_handle.fd` of the server, the accepted socket, the client socket | -1, -1, -1 |
| `process.report` native stack inside five callbacks | 4 frames each, no libuv name |
| 64 MiB write to a client that does not read | `handle.writeBuffer` returned a number: the first try took all 67,108,864 bytes; `socket.write` returned `true`; the callback ran 573 ms before the client started reading |
| `race-write.cjs`, 780 writes (16 sizes × 30, then 4, 6, 8 MiB × 100) | A 775, B 5, C 0 |

Windows output of the ticks lab is in `../ticks-lab/windows/` (pull request 135, merged): `loop-count-output.txt`,
`operations-output.txt` and `econnrefused-output.txt` there are also used by the deep dive.

## Limits

- One machine, one kernel, arm64 only; the kernel is the one OrbStack ships, not a distribution kernel.
- `strace` and `gdb` slow the traced process down. That changes timing (see kind C above), not which calls are made.
- The macOS trace shows only the functions `macos/kevent-trace.c` replaces. `bind`, file reads and the closes libuv makes through other entry points are not in it.
- Ports 47001 to 47005 on `127.0.0.1` must be free; port 9 must have no listener.

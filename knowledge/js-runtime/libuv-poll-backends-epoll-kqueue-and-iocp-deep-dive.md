---
schema: deep-dive/v1
topic: js-runtime
status: verified
applies-to: ["Node.js 24.22.1 (libuv 1.52.1) on Linux 7.2 arm64 in Docker and on macOS 26.1 arm64", "libuv 1.52.1 Windows source (read, not run)", "Windows 11 x64 (Node.js 24.22.1) for the rows and sentences marked as measured there"]
last-verified: 2026-12-21
last-updated: 2026-12-21
synthesized-into: []
ranked-sources: true
tags: [nodejs, libuv, event-loop, poll, epoll, epoll-pwait, kqueue, iocp, io-completion-port, io-uring, overlapped, acceptex, wsarecv, readiness, completion, uv-write, uv-try-write, pending-queue, strace, gdb, native-stack, seccomp, thread-pool, eventfd]
---

# libuv's poll step on Linux, macOS and Windows: epoll, kqueue and I/O completion ports, and the write path

## Summary
**TL;DR:** In the poll phase libuv asks the kernel one question and sleeps until there is an answer. On Linux (`epoll_pwait`) and macOS (`kevent`) the answer is **readiness**: "this descriptor can be read or written now", and libuv then does the read or write itself and calls the callback inside the poll function. On Windows the answer is **completion**: libuv starts each operation in advance, `GetQueuedCompletionStatusEx` returns the operations that finished, and libuv only puts them on a list; every callback runs in the step right after. Measured on Linux with `strace`: Node.js polls with timeout 0 first and, when nothing is ready, again with the real timeout, which is 300 for a 300 ms timer, 0 with a `setImmediate` pending (one call only) and -1 with only a server; libuv 1.52.1 creates an `io_uring` at start-up and uses it only to register descriptors with epoll in one system call, never for files; and Docker's default system-call filter turns that off. A write is tried at once with `uv_try_write`; only the rest goes to `uv_write`, whose callback comes from the poll phase, except when the rest fits inside `uv_write()` itself: then it comes from the pending queue (measured on Linux and macOS). On Windows 11 the first try took a whole 64 MiB write although the client was not reading, and `socket._handle.fd` was -1 (measured).
**Use this when:** reading an `strace` of a Node.js process, explaining why a Linux trace shows `io_uring_enter` on one machine and `epoll_ctl` on another, porting an assumption about sockets from Unix to Windows, or deciding which phase a write callback runs in.
**Depth:** the three kernel interfaces side by side; every system call of one TCP connection on Linux; the poll timeout in three states; what libuv 1.52.1 does and does not do with `io_uring`; the thread pool's wake-up through an `eventfd`; the Windows loop from source (completion port, zero-byte read, `AcceptEx`, `WSASend`, pending requests, endgames, timers, wake-up, files, pipes, `socket._handle.fd`); the two paths of a write callback with native stacks on Linux and macOS; which stack lines differ between the two; the same write lab on Windows 11; the same connection traced on macOS without root; a list of what was run and what was only read.

## 1. Mental model

### Two ways to wait for I/O

| | Readiness (Linux, macOS) | Completion (Windows) |
|---|---|---|
| The program says | "Tell me when this socket has something to read" | "Read from this socket into this buffer, and tell me when you are done" |
| The kernel answers | "It is readable now" | "That read is finished" |
| Who does the read | the program, after the answer | the kernel, before the answer |
| Analogy | The post office sends a card: "a parcel is waiting". You go and fetch it | You order home delivery in advance. The courier rings when the parcel is at your door |

libuv hides the difference from Node.js: "While the polling mechanism is different, libuv makes the execution model consistent across Unix systems and Windows." ✅[^uv-design] The words *handle*, *request* and *file descriptor*, and the chain from that C callback up to a JavaScript function, are explained in [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md); this doc starts below that, at the kernel.

### Words used here

| Word | Plain meaning | Concrete example from the lab |
|---|---|---|
| **System call** | A request from a program to the kernel, like a form handed over a counter | `read(19, "hello", 65536) = 5` |
| **epoll** | Linux's interface for watching many descriptors: the kernel keeps an *interest list* ("the set of file descriptors that the process has registered an interest in monitoring") and a *ready list* ✅[^man-epoll] | `epoll_create1(EPOLL_CLOEXEC) = 13` ✅[^lab-linux] |
| **kqueue** | The same idea on macOS and the BSD systems | `kevent(…)` in `kqueue.c` ✅[^uv-kqueue] |
| **I/O completion port** (IOCP) | A Windows queue of "finished operation" notes: "an I/O completion packet is queued in first-in-first-out (FIFO) order to the associated I/O completion port" ✅[^ms-iocp] | `loop->iocp` ✅[^uv-win-core] |
| **Overlapped** | The Windows word for "asynchronous": the call returns at once and the result comes later. Each such call carries an `OVERLAPPED` structure, which works as its claim ticket | `&req->u.io.overlapped` ✅[^uv-win-tcp] |
| **`io_uring`** | A newer Linux interface: the program writes requests into a ring (a shared array) and the kernel writes results into another ring ✅[^man-iouring] | `anon_inode:[io_uring]` in `/proc/self/fd` ✅[^lab-linux] |
| **seccomp** (secure computing mode) | A kernel filter that allows or refuses each system call of a process; Docker turns one on by default ✅[^docker-seccomp] | `Seccomp: 2` in `/proc/self/status` ✅[^lab-linux] |
| **`strace`** | A tool that prints every system call of a process, with arguments and result | the lines quoted in this doc |

## 2. Concept architecture

### The same job, three kernels

| Job | Linux (epoll) | macOS (kqueue) | Windows (IOCP) |
|---|---|---|---|
| Kernel object of one loop | an epoll descriptor from `epoll_create1` ✅[^uv-linux] | a kqueue descriptor from `kqueue()` ✅[^uv-kqueue] | a completion port from `CreateIoCompletionPort(INVALID_HANDLE_VALUE, NULL, 0, 1)` ✅[^uv-win-core] |
| "I care about this socket" | `epoll_ctl(EPOLL_CTL_ADD)`, done at the start of the next poll, not when the handle starts ✅[^uv-linux] | an `EV_ADD` change handed to `kevent` at the start of the next poll ✅[^uv-kqueue] | once per socket: `CreateIoCompletionPort(socket, loop->iocp, …)`, then one started operation per thing to wait for ✅[^uv-win-tcp] |
| The sleeping call | `epoll_pwait(epfd, events, 1024, timeout, …)` ✅[^uv-linux] | `kevent(kq, …, events, 1024, timeout)` ✅[^uv-kqueue] | `GetQueuedCompletionStatusEx(iocp, entries, 128, &count, timeout, FALSE)` ✅[^uv-win-core] |
| What one returned entry holds | flags and the descriptor number that libuv stored at registration ✅[^uv-linux] | a filter (read or write) and the descriptor number ✅[^uv-kqueue] | the address of the `OVERLAPPED` structure of a finished operation ✅[^ms-gqcsex] |
| How libuv finds its own record | `w = loop->watchers[fd]` ✅[^uv-linux] | `w = loop->watchers[fd]` ✅[^uv-kqueue] | `req = container_of(overlapped, uv_req_t, u.io.overlapped)`: the structure sits inside the request, so its address gives the request ✅[^uv-win-core] |
| Where the C callback runs | inside `uv__io_poll` (`uv__io_cb`) ✅[^uv-linux] | inside `uv__io_poll` ✅[^uv-kqueue] | not in `uv__poll`: the request goes on a list (`uv__insert_pending_req`) and `uv__process_reqs` calls it ✅[^uv-win-core] |
| Waking the loop from another thread | an 8-byte `write` to an `eventfd` that the loop watches ✅[^uv-async] | a user event on the kqueue, or a pipe ✅[^uv-kqueue]; measured: a `kevent` call with an `EVFILT_USER` trigger ✅[^lab-mac-trace] | `PostQueuedCompletionStatus` puts a hand-made packet on the port ✅[^uv-win-async] |

## 3. How it works

### 3.1 Linux: the system calls of one TCP connection

Measured with `strace -f` on a server that accepts one connection and reads one 5-byte chunk ✅[^lab-linux]. The steps, with the source that explains each:

1. **One epoll descriptor per loop, made at start-up.** `uv__platform_loop_init` calls `epoll_create1(O_CLOEXEC)` and then tries to create an `io_uring` (§3.3) ✅[^uv-linux]. The process had three libuv loops and so three epoll descriptors: the one that runs JavaScript, one on a thread of the Node.js platform that sleeps in its own `epoll_pwait(…, -1)`, and one that was polled only at exit ✅[^lab-linux] ✅[^node-platform].
2. **Starting a handle only records the wish.** `uv__io_start` stores the wanted events, puts the watcher on `loop->watcher_queue` and sets `loop->watchers[fd]`; it makes no system call ✅[^uv-core]. In the trace, `socket`, `bind` and `listen` were followed by the `'listening'` callback, and the registration came only after it ✅[^lab-linux].
3. **The next poll registers, then waits.** `uv__io_poll` first empties the watcher queue: `EPOLL_CTL_ADD` for a descriptor the kernel does not know yet, `EPOLL_CTL_MOD` for a changed one. Then it calls `epoll_pwait` ✅[^uv-linux]. The registered event was `EPOLLIN` alone, without the edge-triggered flag: the kernel reports the descriptor on every poll while data is waiting ✅[^lab-linux].
4. **The answer is a list of (flags, number).** `epoll_wait` "returns the number of file descriptors ready for the requested I/O operation" ✅[^man-epoll-wait]; libuv put the descriptor number into each registration (`e.data.fd = w->fd`) and reads it back from each entry ✅[^uv-linux].
5. **A listening socket: one `accept4` per event.** `uv__server_io` accepts one connection, calls `connection_cb` and returns ✅[^uv-stream].
6. **A connected socket: `read` until a short read.** `uv__read` asks Node.js for a buffer (65,536 bytes) and calls `read`; when the kernel returns fewer bytes than the buffer holds, it stops, because with level-triggered events the next poll reports any rest ✅[^uv-stream]. One chunk of 5 bytes therefore cost exactly one `read` ✅[^lab-linux].
7. **Removal is immediate.** `EPOLL_CTL_DEL` is always a direct `epoll_ctl` call before `close`, never delayed, "otherwise the file descriptor may be closed by the time the kernel starts the operation" ✅[^uv-linux].

### 3.2 The poll timeout, and why Node.js polls twice

`uv_run` computes the timeout before each poll (`uv__backend_timeout`): 0 when the loop is stopping, has no active handle or request, has something on the pending queue, has an active idle handle or a closing handle; otherwise the time to the nearest timer, which is -1 when there is no timer ✅[^uv-core] ✅[^uv-timer]. For the kernel, -1 means "block indefinitely" and 0 means "return immediately" ✅[^man-epoll-wait].

Node.js turns on libuv's idle-time metric for its loop (`uv_loop_configure(uv_default_loop(), UV_METRICS_IDLE_TIME)`) ✅[^node-cc]. With that option `uv__io_poll` first polls with timeout 0 and, if nothing was ready, polls again with the real timeout; so only the second call counts as idle time ✅[^uv-linux]. The same two-step code is in the kqueue and the Windows poll functions ✅[^uv-kqueue] ✅[^uv-win-core]. On macOS it was measured too: `kevent` with timeout 0, then with 300, with nothing more, or with no limit, for the same three states (§4.5) ✅[^lab-mac-trace].

Measured, one state after the other in one process ✅[^lab-linux].

| State of the loop | `epoll_pwait` calls seen | Time spent in the last call |
|---|---|---|
| only a 300 ms timer | timeout 0 → returned 0; then timeout 300 (299 in the second run) → returned 0 | 0.302 s and 0.300 s |
| a `setImmediate` pending, and a 300 ms timer | timeout 0 → returned 0, and no second call; the immediate ran; then 0, then 300 | — |
| only a listening server | timeout 0 → returned 0; then timeout -1 → returned 1 entry (`EPOLLIN` on the server's descriptor) | 0.644 s, until a client connected |

With only a 50 ms timer the loop made 1 iteration on Linux, and 52,509 and 76,307 iterations (two runs) in 50 ms with a `setImmediate` always pending ✅[^lab-linux].

### 3.3 `io_uring` in libuv 1.52.1: only for registering with epoll

libuv's Linux loop has room for two rings ✅[^uv-linux].

| Ring | Made when | Used for | In Node.js 24.22.1 |
|---|---|---|---|
| `ctl` | at loop start: `uv__iou_init(loop->backend_fd, &lfields->ctl, 256, 0)`. Without the polling-thread flag `uv__use_io_uring` answers yes: "SQPOLL is all kinds of buggy but epoll batching should work fine." | sending many `EPOLL_CTL_ADD` and `EPOLL_CTL_MOD` operations to the kernel with one `io_uring_enter` call | used, when the kernel allows it |
| `iou` | on the first file operation, and only if the loop has the option `UV_LOOP_USE_IO_URING_SQPOLL` **and** the environment variable `UV_USE_IO_URING` is a positive number | file operations (open, read, write, stat, close and others) without the thread pool | never made |

SQPOLL (submission queue polling) is an `io_uring` mode in which a kernel thread watches the request ring. The loop option exists since libuv 1.49.0: "Enable SQPOLL io_uring instance to handle asynchronous file system operations" ✅[^uv-docs-loop]. Node.js sets two loop options, `UV_LOOP_BLOCK_SIGNAL` and `UV_METRICS_IDLE_TIME`, and never this one ✅[^node-cc]; its own source says about file operations through `io_uring`: "Starting with 1.49.0 is disabled by default" ✅[^node-credentials].

Measured ✅[^lab-linux].

| Container | `io_uring_setup(256, {flags=0x10000 …})` | How three descriptors were registered | `fs.readFile`, also with `UV_USE_IO_URING=1` |
|---|---|---|---|
| no system-call filter | succeeded, once per loop; `/proc/self/fd` showed three `anon_inode:[io_uring]` | one call: `io_uring_enter(16, 3, 3, IORING_ENTER_GETEVENTS, NULL, 0) = 3` | thread pool; three `io_uring_setup` calls, the same as without the variable |
| Docker's default filter | `-1 EPERM (Operation not permitted)`, once per loop | three calls: `epoll_ctl(13, EPOLL_CTL_ADD, …) = 0` | thread pool |

The flag `0x10000` is "no submission array", which libuv adds on kernel 6.6 or newer ✅[^uv-linux]. When the ring cannot be made, `ctl->ringfd` stays -1 and the plain `epoll_ctl` branch runs ✅[^uv-linux]. Docker's documentation lists the three `io_uring` system calls as "Blocked due to security vulnerabilities that can be exploited to break out of containers." ✅[^docker-seccomp]

### 3.4 Linux: how a pool thread wakes the loop

The thread pool's hand-over is described in [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md); on Linux the "descriptor the loop watches" is an `eventfd` (a kernel counter with a descriptor), created with the loop and registered like any socket ✅[^uv-async] ✅[^lab-linux]. One `fs.readFile` was four jobs (`openat`, `statx`, `read`, `close`), run on three or four different pool threads. After each job the pool thread wrote 8 bytes to the `eventfd`; the main thread's `epoll_pwait(…, -1)` returned that descriptor, the main thread read the 8 bytes back and ran the job's callback ✅[^lab-linux].

### 3.5 Windows: the same loop on completion ports

**This section is read from the libuv 1.52.1 source. The poll step itself was not observed on Windows.** Only the sentences that say "measured on Windows 11" come from a run: the write result in point 5, the `fd` value in point 14, and the rows of §5 marked so.

1. **One port per loop.** `uv_loop_init` creates it; the last argument, 1, tells Windows that one thread serves the port ✅[^uv-win-core]. The Windows documentation describes both uses of the function: "Creates an input/output (I/O) completion port and associates it with a specified file handle, or creates an I/O completion port that is not yet associated with a file handle, allowing association at a later time." ✅[^ms-ciocp]
2. **A socket is attached once.** `uv__tcp_set_socket` makes the socket non-blocking, attaches it (`CreateIoCompletionPort((HANDLE)socket, loop->iocp, (ULONG_PTR)socket, 0)`), and sets `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS` ✅[^uv-win-tcp]. With that mode Windows queues no packet for an operation on an attached, asynchronous handle when "A request returns success immediately without returning ERROR_PENDING." ✅[^ms-sfcnm]; libuv then puts the request on its own list at once (the macro `UV_SUCCEEDED_WITHOUT_IOCP`) ✅[^uv-win-req].
3. **Accepting is started before any client exists.** `uv__tcp_listen` calls `listen` and then starts 32 accept requests (`uv_simultaneous_server_accepts`); each creates a fresh socket and calls `AcceptEx` with it and an `OVERLAPPED` structure ✅[^uv-win-tcp]. `AcceptEx` needs that second socket from the caller: "This socket must not be bound or connected." ✅[^ms-acceptex] When a client connects, one request completes; `uv__process_tcp_accept_req` calls `connection_cb`, and `uv_accept` attaches the new socket to the port and starts a new `AcceptEx` for the next client ✅[^uv-win-tcp]. On Unix the order is the opposite: the kernel reports the listening descriptor readable, and only then `accept4` creates the new descriptor (§3.1).
4. **Reading asks for zero bytes.** `uv__tcp_queue_read` calls `WSARecv` with a buffer of length 0 and an `OVERLAPPED` structure. Such a read copies nothing and completes when data has arrived: it is libuv's way to get a readiness signal out of a completion interface. Then `uv__process_tcp_read_req` does what the Unix side does: it asks for a 65,536-byte buffer, reads with a plain non-blocking `WSARecv`, calls `read_cb`, repeats up to 32 times while the buffer comes back full, and starts the next zero-byte read ✅[^uv-win-tcp].
5. **Writing.** `uv_try_write` is a `WSASend` without an `OVERLAPPED` structure on the non-blocking socket, and returns `UV_EAGAIN` while a write request is pending. `uv_write` is a `WSASend` with one: the kernel takes the whole buffer; if the call finished at once the request goes on libuv's list, otherwise its bytes are added to `write_queue_size` and it completes through the port ✅[^uv-win-tcp]. For a named pipe `uv_try_write` always returns `UV_EAGAIN`, so every pipe write is a request ✅[^uv-win-stream]. Measured on Windows 11: the first try took all 67,108,864 bytes of one write while the client was not reading, so no request was made (§4.2) ✅[^lab-win-cb].
6. **The poll step only collects.** `uv__poll` calls `GetQueuedCompletionStatusEx` with room for 128 entries. The function "Retrieves multiple completion port entries simultaneously." ✅[^ms-gqcsex] For each entry libuv computes the request from the `OVERLAPPED` address and calls `uv__insert_pending_req`; an entry without an address is "a empty package meant only to wake us up" ✅[^uv-win-core]. The result of the operation is inside the structure: the status in `overlapped.Internal`, the byte count in `InternalHigh` ✅[^uv-win-req] ✅[^uv-win-tcp].
7. **`uv__process_reqs` calls the callbacks.** It takes the whole list and switches on the request type (read, write, accept, connect, shutdown, wake-up, signal, process exit and more), then on the handle type ✅[^uv-win-core]. The Unix pending queue is a different thing with a similar name: it holds a few *handles* whose callback libuv chose to delay, while on Windows this list is the road every finished *request* takes.
8. **The steps of `uv_run`, side by side** ✅[^uv-core] ✅[^uv-win-core].

   | Step | Unix | Windows |
   |---|---|---|
   | before the loop, once | `uv__run_timers` | `uv__run_timers` |
   | 1 | `uv__run_pending` | `uv__process_reqs` |
   | 2 | `uv__run_idle`, `uv__run_prepare` | `uv__idle_invoke`, `uv__prepare_invoke` |
   | 3 | `uv__io_poll(timeout)`: waits **and calls I/O callbacks** | `uv__poll(timeout)`: waits and fills the list |
   | 4 | up to 8 rounds of `uv__run_pending` | up to 8 rounds of `uv__process_reqs`: **the I/O callbacks run here** |
   | 5 | `uv__run_check` | `uv__check_invoke` |
   | 6 | `uv__run_closing_handles` | `uv__process_endgames` |
   | 7 | update the time, `uv__run_timers` | update the time, `uv__run_timers` |

9. **Timers, idle, prepare, check.** Timers are the same file on every system (`src/timer.c`): a heap of timers, and `uv__next_timeout` gives -1, 0 or the difference ✅[^uv-timer]. The Windows `uv_backend_timeout` has the same conditions as the Unix one, with `pending_reqs_tail`, `idle_handles` and `endgame_handles` in place of the Unix queues, and its result goes into a `DWORD`, where -1 is `INFINITE` ✅[^uv-win-core]: "If dwMilliseconds is INFINITE (0xFFFFFFFF), the function will never time out." ✅[^ms-gqcsex] When the wait ends early, `uv__poll` waits again in the same call: "GetQueuedCompletionStatus can occasionally return a little early. Make sure that the desired timeout target time is reached." ✅[^uv-win-core]
10. **Waking the loop.** `uv_async_send` posts the async handle's own request to the port (`PostQueuedCompletionStatus`), guarded by a flag so that many sends before the loop wakes give one packet; `uv__process_async_wakeup_req` clears the flag and calls the handle's callback ✅[^uv-win-async] ✅[^uv-win-req]. "Threads can use the PostQueuedCompletionStatus function to place completion packets in an I/O completion port's queue." ✅[^ms-iocp] The thread pool is the same code as on Unix (`threadpool.c`) and wakes the loop this way; `uv_loop_init` creates that async handle with `uv__work_done` as its callback ✅[^uv-threadpool] ✅[^uv-win-core].
11. **Files.** A file request with a callback goes to the thread pool (`uv__work_submit(…, uv__fs_work, uv__fs_done)`), where a pool thread makes the blocking call; files opened through `fs` do not use the port ✅[^uv-win-fs].
12. **Pipes.** A pipe opened for overlapped I/O uses the zero-byte trick with `ReadFile`. A pipe that is not overlapped cannot: a Windows pool thread (`QueueUserWorkItem`) blocks in a zero-byte `ReadFile` and then posts the request to the port itself ✅[^uv-win-pipe].
13. **Closing.** A closing handle is put on `loop->endgame_handles` once its pending requests are down to zero; `uv__process_endgames` calls the close callback ✅[^uv-win-handle] ✅[^uv-win-core].
14. **`socket._handle.fd`.** On Unix the getter asks libuv for the descriptor (`uv_fileno`). On Windows it returns a stored field that starts at -1 and is set only when JavaScript opened the handle from an existing descriptor (`TCPWrap::Open`) ✅[^node-stream-wrap] ✅[^node-tcp-wrap]. A socket made by `listen`, `connect` or an accept therefore reports -1 there; its `SOCKET` value lives in the libuv handle (`uv_tcp_t.socket`) ✅[^uv-win-h]. Measured on Windows 11: `_handle.fd` was -1 for the server, for the accepted socket and for the client socket, and the handle entries of the diagnostic report had no `fd` field ✅[^lab-win-cb].

### 3.6 The write path on Unix: three outcomes

`socket.write(buffer)` reaches `StreamBase::Write` ✅[^node-stream-base].

1. **Try first.** Unless a handle is sent along, Node.js calls `uv_try_write`: one `write` system call, no request. If every byte was taken, C++ returns a number and JavaScript calls the stream's callback itself ("The write (or its failure) completed synchronously") ✅[^node-stream-base] ✅[^node-commons].
2. **The rest becomes a request.** Node.js creates a `WriteWrap` and calls `uv_write2(req, stream, bufs, n, send_handle, AfterUvWrite)` ✅[^node-stream-wrap]. `uv_write2` appends the request to the stream's write queue and, when that queue was empty, calls `uv__write` at once: a second `write` system call ✅[^uv-stream].
3. **What that second call does decides the phase** ✅[^uv-stream].

   | Outcome of the `write` inside `uv_write2` | What libuv does next | The callback runs in |
   |---|---|---|
   | `EAGAIN` ("try again": the kernel's buffer is full) or a partial write | asks for "writable" events (`uv__io_start(…, POLLOUT)`). Each later event calls `uv__stream_io` → `uv__write` (one `write`) → `uv__write_callbacks` | **poll**: the event that writes the last byte also calls the callback |
   | everything written | `uv__write_req_finish` moves the request to `write_completed_queue` and feeds the pending queue (`uv__io_feed`) | **pending queue**: nothing calls `uv__write_callbacks` before `uv__run_pending` |

4. **A write with a handle skips the try.** With `send_handle` set (a socket or server sent to a child process), Node.js goes to `uv_write2` directly ✅[^node-stream-base]; a small message is written whole inside that call, and in the lab its callback took the second row on both systems ✅[^lab-write].

Every finished request feeds the pending queue ("Add it to the write_completed_queue where it will have its callback called in the near future") ✅[^uv-stream]; in the first row the poll phase has already emptied `write_completed_queue` by the time `uv__run_pending` gets there.

## 4. Worked examples

### 4.1 One connection on Linux, call by call

`tcp-one-chunk.cjs` under Docker's default filter; the JavaScript loop's epoll descriptor is 13 ✅[^lab-linux].

| # | System call (main thread) | Meaning |
|---|---|---|
| 1 | `epoll_create1(EPOLL_CLOEXEC) = 13`, `io_uring_setup(256, …) = -1 EPERM`, `eventfd2(0, EFD_CLOEXEC\|EFD_NONBLOCK) = 16` | the loop's kernel objects at start-up |
| 2 | `socket(AF_INET, SOCK_STREAM\|SOCK_CLOEXEC\|SOCK_NONBLOCK, IPPROTO_IP) = 18`, `bind(18, …47001…) = 0`, `listen(18, 511) = 0` | `server.listen()`; they come after the main script ended, because `net.js` looks up the host argument first ✅[^node-net] |
| 3 | `epoll_ctl(13, EPOLL_CTL_ADD, 14, {events=EPOLLIN, …})`, the same for 16 and 18 | first poll: registers a pipe that libuv made at start-up, the `eventfd` and the listening socket |
| 4 | `epoll_pwait(13, [], 1024, 0, NULL, 8) = 0` | the zero-timeout poll of §3.2 |
| 5 | `epoll_pwait(13, [{events=EPOLLIN, data={u32=18, u64=18}}], 1024, -1, NULL, 8) = 1 <0.609367>` | slept 0.61 s until the client connected; one entry: descriptor 18 is readable |
| 6 | `accept4(18, NULL, NULL, SOCK_CLOEXEC\|SOCK_NONBLOCK) = 19` | the new connection; then the `'connection'` callback ran |
| 7 | `epoll_ctl(13, EPOLL_CTL_ADD, 19, {events=EPOLLIN, …})`, `epoll_pwait(13, [{events=EPOLLIN, data={u32=19, …}}], 1024, 0, NULL, 8) = 1` | next poll: registers 19; the client's bytes were already there |
| 8 | `read(19, "hello", 65536) = 5` | then the `'data'` callback ran and called `socket.end(cb)` |
| 9 | `shutdown(19, SHUT_WR) = 0` | no `epoll_pwait` between step 8 and this call or the `socket.end()` callback after it: the pending queue |
| 10 | `epoll_ctl(13, EPOLL_CTL_DEL, 18, …) = 0`, `close(18)` | `server.close()` |
| 11 | `epoll_pwait(13, [{events=EPOLLIN\|EPOLLHUP, data={u32=19, …}}], 1024, 0, NULL, 8) = 1`, `read(19, "", 65536) = 0` | the client closed: end of stream |
| 12 | `epoll_ctl(13, EPOLL_CTL_DEL, 19, …) = 0`, `close(19)` | the socket is destroyed |

Without the filter, step 3 was one line, `io_uring_enter(16, 3, 3, IORING_ENTER_GETEVENTS, NULL, 0) = 3`, and step 7's registration was `io_uring_enter(16, 1, 1, …) = 1`; every other line was the same with other descriptor numbers ✅[^lab-linux].

### 4.2 A 64 MiB write to a client that does not read for 500 ms

`big-write.cjs`: the server writes 5 bytes, then 67,108,864 bytes ✅[^lab-write].

| Step | Linux | macOS |
|---|---|---|
| the 5-byte write | `write(22, "small", 5) = 5`; `handle.writeBuffer` returned a number | returned a number |
| callback of the 5-byte write | no `AfterUvWrite` in the stack: Node.js called it itself, still inside the `'connection'` operation | the same |
| `uv_try_write` of the big buffer | `write(22, …, 67108864) = 2621440` | took 506,916 bytes |
| inside `uv_write2` | `write(22, …, 64487424) = -1 EAGAIN` | — (not traced) |
| after the call | a `WriteWrap`; `writeQueueSize` 64,487,424; `socket.write` returned `false` | a `WriteWrap`; `writeQueueSize` 66,601,948 |
| while the client sleeps | `epoll_pwait(15, [{events=EPOLLOUT, data={u32=22, …}}], 1024, -1, NULL, 8) = 1 <0.394486>` | — |
| after the client starts reading | 30 "writable" events, each followed by one `write` that took 0.4 to 4.8 MB; the last was `write(22, …, 412335) = 412335` | — |
| the write callback | at 575.6 ms | at 559.1 ms |
| its native stack | `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv__io_poll` ← `uv_run` (gdb) | the same five frames (`process.report`) |

**On Windows 11 the big write never reached `uv_write`.** The same script, measured there: `handle.writeBuffer(67108864 bytes)` returned a number, `writeQueueSize` was 0 and `socket.write` returned `true`. The write callback ran 0.1 ms after the call and 573 ms before the client started to read; the client later got all 67,108,869 bytes ✅[^lab-win-cb]. This fits the rule that Microsoft documents for Winsock: "If the socket is still within SO_SNDBUF quota, Winsock copies the data from the application send and indicates the send completion to the application." and "If necessary, Winsock can buffer more than the `SO_SNDBUF` buffer size." ✅[^ms-sndbuf] The lab did not test that rule itself; the diagnostic report showed a send buffer size of 65,536 bytes for these sockets ✅[^lab-win-cb].

### 4.3 A write that finishes inside `uv_write()`

**With a handle.** `child.send({n: 2}, server, cb)`, one run per system, on the channel to a forked child (a Unix socket pair) ✅[^lab-write].

| | Linux | macOS |
|---|---|---|
| system call | `sendmsg(21, {… "{\"cmd\":\"NODE_HANDLE\",\"type\":\"net.Server\", …", cmsg_type=SCM_RIGHTS …})` | — |
| between that call and the callback | no `epoll_pwait` | — |
| stack of the callback | `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv_run` | the same |
| `child.send({n: 1}, cb)` without a handle, for contrast | no `AfterUvWrite` in the stack | the same |

`uv__run_pending` does not show as a frame: the compiler placed it inside `uv_run`, and the Linux binary has no symbol for it either ✅[^lab-linux].

**On TCP, by a race.** For the rest of a write to fit inside `uv_write2`, the reader must free space in the few microseconds between the writer's two `write` calls. `race-write.cjs` lets a second process read all the time and counts the outcomes of §3.6 as kind A (the try took all), B (bytes left) and C (finished inside the call) ✅[^lab-write].

| Run | Writes | A | B | C |
|---|---|---|---|---|
| macOS, three runs, sizes 16 KiB to 32 MiB | 1,080 | 690 | 387 | 3 |
| Linux, the same three runs, no tracer | 1,080 | 575 | 493 | 12 |
| Linux under `strace`, 6 and 8 MiB | 60 | 7 | 18 | 35 |
| Linux under `gdb`, 4, 8 and 16 MiB | 90 | 42 | 15 | 33 |
| Windows 11, two runs, sizes 16 KiB to 16 MiB, no tracer | 780 | 775 | 5 | 0 |

- On macOS all 387 kind-B callbacks had the poll stack and all 3 kind-C callbacks had the pending-queue stack; on Linux the 33 kind-C callbacks under gdb had `AfterUvWrite` ← `uv__write_callbacks` ← `uv__stream_io` ← `uv_run` ✅[^lab-write].
- One kind-C write in the trace: `write(23, …, 6291456) = 4125429`, then `write(23, …, 2166027) = 2166027`, then the callback's line, with no `epoll_pwait` between ✅[^lab-write].
- On Windows 11 kind C did not occur in 780 writes, and kind B occurred 5 times (at 6, 8 and 16 MiB). Which phase called those 5 callbacks is unknown, because no native stack is available there (§4.4) ✅[^lab-win-cb].
- A tracer (`strace` or `gdb`) slows the writer between its two calls, which gives the reader more time; that is why kind C is common under `strace` and `gdb` and rare without them.
- With a reader that keeps reading, all 330 writes of 2 MiB or less were kind A on each system: one `write` call took more than the 506,916 or 2,621,440 bytes of §4.2, because the reader emptied the buffer while the kernel filled it ✅[^lab-write].

### 4.4 The same callbacks on Linux and macOS: which stack lines differ

The macOS stacks are in [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md) ✅[^lab-mac]. Its script, run unchanged on Linux, printed the handle counts (the same as on macOS at start: 3 async, 1 timer, 2 check, 1 idle, 1 prepare) and no stack line at all, because `process.report` returned 3 native frames there ✅[^lab-linux]. The Linux stacks below were printed by `gdb` through the frame records.

| Callback | Lines between the callback and `uv_run` on Linux | Difference from macOS |
|---|---|---|
| `setTimeout` | `Environment::RunTimers` ← `uv__run_timers` | none |
| `setImmediate` | `InternalMakeCallback` ← `MakeCallback` ← `Environment::CheckImmediate` ← `uv__run_check` | macOS names the second frame `InternalMakeCallback` too |
| `fs.readFile` | `FSReqCallback::Resolve` ← `AfterNoArgs` ← `MakeLibuvRequestCallback` ← `uv__work_done` ← `uv__async_io` ← `uv__io_poll` | none |
| socket `'data'` | `OnUvRead` ← `ReadStart` ← `uv__read` ← `uv__stream_io` ← `uv__io_poll` | Linux shows `uv__read`; on macOS it is inside `uv__stream_io` |
| `socket.end()` | `AfterUvShutdown` ← `MakeLibuvRequestCallback` ← (nothing) | **macOS has `uv__stream_io` here.** In the source the callback is the last call of `uv__drain`, which is the last call of `uv__stream_io`; a compiler may turn such a last call into a jump, and then the caller leaves no frame ✅[^uv-stream] |
| `'error'` of a Unix socket connect (`ENOENT`) | `AfterConnect` ← `MakeLibuvRequestCallback` ← `uv__stream_io` | none: pending queue on both |
| `'error'` of a TCP connect (`ECONNREFUSED`) | `AfterConnect` ← `MakeLibuvRequestCallback` ← `uv__stream_io` ← `uv__io_poll` | none: poll on both; the trace shows `connect(…, sin_port=htons(9) …) = -1 EINPROGRESS` |

Below `uv_run` both systems show `SpinEventLoopInternal` ← `NodeMainInstance::Run` ← `node::Start`; the last lines are `start` on macOS and `__libc_start_main` ← `_start` on Linux ✅[^lab-linux].

On Windows 11 `process.report` returned 4 native frames inside each of five callbacks, and none had a libuv name: three addresses were shown as an exported Node.js function plus a large offset (for example `node::GetAnonymousMainPath+291639`) and one had no name ✅[^lab-win-cb]. So the method that works on macOS gives no usable stack on Linux or on Windows.

### 4.5 The same connection on macOS, call by call
The trace comes from a small library that macOS loads into the Node.js process (`DYLD_INSERT_LIBRARIES`); it prints each call of `kevent` and of a few socket functions and then makes the real call. No root and no `dtrace` are needed, because the official Node.js binary is signed to allow such libraries ✅[^lab-mac-trace]. The script is the one of §4.1, run with V8's memory reducer turned off (see the last paragraph).

| # | Call (main thread) | Meaning | Linux counterpart in §4.1 |
|---|---|---|---|
| 1 | `kqueue() = 9`, then `kevent(kq=9, changes=[{ident=10 EVFILT_USER EV_ADD EV_CLEAR}], room for 0 events, …) = 0` | the loop's kqueue, and a user event to wake it from other threads | `epoll_create1`, `eventfd2` |
| 2 | `socket(…) = 12`, `listen(12, 511) = 0` | `server.listen()` | step 2 |
| 3 | `kevent(kq=9, changes=[{ident=12 EVFILT_READ EV_ADD}], room for 1024 events, timeout=0 ms) = 0` | **one call registers the socket and polls**: the change list and the wait travel together | steps 3 and 4 (`epoll_ctl`, then `epoll_pwait` with 0) |
| 4 | `kevent(kq=9, changes=[], room for 1024 events, timeout=NULL) = 1 [{ident=12 EVFILT_READ data=1}] <0.642 s>` | slept until the client connected; `data=1` is the number of waiting connections | step 5 |
| 5 | `accept(12) = 13` | the new connection | step 6 (`accept4`) |
| 6 | `kevent(kq=9, changes=[{ident=13 EVFILT_READ EV_ADD}], …, timeout=0 ms) = 1 [{ident=13 EVFILT_READ data=5}]` | registers 13 and gets its event in the same call; `data=5` is the number of bytes waiting | step 7 |
| 7 | `read(13, room for 65536 bytes) = 5` | one read, then the `'data'` callback | step 8 |
| 8 | `shutdown(13, SHUT_WR) = 0` | no `kevent` call between step 7 and this one or the `socket.end()` callback: the pending queue | step 9 |
| 9 | `kevent(…, timeout=NULL) = 1 [{ident=13 EVFILT_READ EV_EOF}]`, `read(13, …) = 0` | the client closed: end of stream | step 11 |

Two differences from epoll show in the trace: kqueue needs no separate call to register a descriptor, and each event says how much is waiting (`data`). Three kqueues stayed open, as the Linux process had three epoll descriptors; the second one belonged to another thread that slept in `kevent(…, timeout=NULL)` for the whole run ✅[^lab-mac-trace]. A fourth one was used for a single call at start: libuv's test that user events work on this system (`uv__kqueue_runtime_detection`) ✅[^uv-async].

The poll timeout in the three states of §3.2 ✅[^lab-mac-trace]:

| State of the loop | `kevent` calls seen |
|---|---|
| only a 300 ms timer | timeout 0 → 0 events; then timeout 300 → 0 events after 0.301 s |
| a `setImmediate` pending, and a 300 ms timer | timeout 0 → 0 events, and no second call; the immediate ran; then 0, then 300 |
| only a listening server | timeout 0 (with the registration) → 0 events; then no time limit → 1 event after 0.597 s |

**A timer that is not yours.** With Node's default flags the same script waited for its client with `timeout=8099 ms` (8,100 in other runs), not without limit, although it sets no timer. With `node --no-memory-reducer` the wait had no limit ✅[^lab-mac-trace]. The number comes from V8's memory reducer, a part of the garbage collector that plans a check for a later, quiet moment: its long delay is 8,000 ms and it adds 100 ms of slack when it posts the task ✅[^v8-memred]. Node.js runs such a delayed task with a libuv timer on the same loop, and un-references it, so it sets the poll timeout but does not keep the process alive ✅[^node-platform]. The Linux run of the same script waited with -1 ✅[^lab-linux]; why no such timer was pending there was not looked into.

## 5. Reference & invariants

### What was run, and what was only read

| Claim | Linux | macOS | Windows |
|---|---|---|---|
| System calls of one TCP connection | measured (strace) ✅[^lab-linux] | measured (a `kevent` trace, §4.5) ✅[^lab-mac-trace] | source only ✅[^uv-win-tcp] |
| Poll timeout 300 / 0 / -1 | measured ✅[^lab-linux] | measured: 300 / 0 / no limit ✅[^lab-mac-trace] | source only ✅[^uv-win-core] |
| Two poll calls per wait (idle-time metric) | measured ✅[^lab-linux] | measured ✅[^lab-mac-trace] | source only ✅[^uv-win-core] |
| `io_uring` for epoll registration, not for files | measured ✅[^lab-linux] | does not apply | does not apply |
| Thread pool wake-up | measured (`eventfd`) ✅[^lab-linux] | measured: the stack ✅[^lab-mac], and four pool threads each sending an `EVFILT_USER` trigger for one `fs.readFile` ✅[^lab-mac-trace] | source only ✅[^uv-win-async] |
| Native stacks of seven callbacks | measured (gdb) ✅[^lab-linux] | measured ✅[^lab-mac] | not available: `process.report` gave 4 frames without a libuv name, measured on Windows 11 ✅[^lab-win-cb] |
| Write callback from poll (64 MiB) | measured ✅[^lab-write] | measured ✅[^lab-write] | not reached: the first try took all 64 MiB, measured on Windows 11 ✅[^lab-win-cb] |
| Write callback from the pending queue | measured, with a handle and by the race ✅[^lab-write] | measured, both ways ✅[^lab-write] | a write finished inside `uv_write()` in 0 of 780 writes, measured on Windows 11; the phase of a Windows write callback was not observed ✅[^lab-win-cb] |
| Phase order poll → check → close → timers seen from JavaScript | not run here | measured ✅[^lab-mac] | measured on Windows 11 ✅[^lab-win] |
| Loop iterations with only a 50 ms timer / with a `setImmediate` always pending | 1 / 52,509 and 76,307 ✅[^lab-linux] | 2 / 3,406 ✅[^lab-mac] | 1 / 28,603, measured on Windows 11 ✅[^lab-win] |
| Refused TCP connect on the same machine | poll; `connect` returned `EINPROGRESS` ✅[^lab-linux] | poll ✅[^lab-mac] | measured on Windows 11: the `'error'` came after a due 1 ms timer and before the `setImmediate` callback ✅[^lab-win] |
| `socket._handle.fd` | 18 and 19 (real descriptors) ✅[^lab-linux] | real descriptors ✅[^lab-mac] | -1 for server, accepted and client socket, measured on Windows 11 ✅[^lab-win-cb] |

The macOS and Windows loop counts come from the ticks lab's own files ✅[^lab-win].

### Invariants

- On every system, a callback that libuv calls runs on the loop's thread, between two waits ✅[^uv-core] ✅[^uv-win-core].
- On Unix a descriptor is registered at the start of the poll after its handle started, never at the moment of `listen` or `readStart` ✅[^uv-core] ✅[^uv-linux].
- On Linux a removal (`EPOLL_CTL_DEL`) never goes through `io_uring` ✅[^uv-linux].
- On Windows no user callback runs inside the poll function ✅[^uv-win-core].
- A Unix write callback is called from `uv__write_callbacks` only, and that function is called from `uv__stream_io` only for writes that succeed ✅[^uv-stream]; so the phase is decided by who called `uv__stream_io`: `uv__io_poll` or `uv__run_pending`.

## 6. Trade-offs, pitfalls & misconceptions

| Case | What happens | Why |
|---|---|---|
| An `strace` from a Docker container shows `epoll_ctl`, one from the host shows `io_uring_enter` | Both are libuv 1.52.1 | Docker's default filter refuses `io_uring_setup`, and libuv falls back (§3.3) ✅[^docker-seccomp] ✅[^lab-linux] |
| "Node.js uses `io_uring` for files" or "`UV_USE_IO_URING=1` turns it on" | Not in 24.22.1: `fs.readFile` used the thread pool with and without the variable | the variable is read only together with a loop option that Node.js never sets (§3.3) ✅[^lab-linux] |
| `io_uring_setup` in a trace of a program that does no file I/O | Expected: it is made at loop start, once per loop, three times in a plain `node` process | the `ctl` ring (§3.3) ✅[^lab-linux] |
| Two `epoll_pwait` lines for one wait, the first with timeout 0 | Expected in Node.js | the idle-time metric (§3.2) |
| `process.report.getReport().nativeStack` on Linux | 3 entries on arm64, and 3 in an x64 container run through emulation; the method of the macOS lab gives nothing | measured; the reason was not investigated ✅[^lab-linux] |
| `uv__stream_io` directly under `uv_run` as the sign of the pending queue | Holds on macOS. On Linux the shutdown callback shows no `uv__stream_io` frame at all | the last-call jumps of §4.4. Read "no `uv__io_poll` frame" instead |
| A write callback that "always comes from poll" | Not always: with a handle on the child-process channel it came from the pending queue (one run per system); on TCP in 3 of 1,080 writes on macOS and 12 of 1,080 on Linux | §3.6 and §4.3 ✅[^lab-write] |
| `socket.write()` of a large buffer returning `true` | It can: with a reader that keeps reading, 4 MiB writes were taken whole 98 of 100 times on macOS and 66 of 100 on Linux | the kernel's buffer is drained while it is filled ✅[^lab-write] |
| Code that reads `socket._handle.fd` | A descriptor on Unix; -1 on Windows (measured) | §3.5 point 14 ✅[^lab-win-cb] |
| "`socket.write()` returned `true`, so the other side keeps up" | Not on Windows: a 64 MiB write returned `true` while the other side read nothing | Winsock completes a send while the socket is within its buffer quota, whatever the size of the send (§4.2) ✅[^lab-win-cb] ✅[^ms-sndbuf] |
| `process.report.getReport().nativeStack` on Windows | 4 entries, none with a libuv name | measured ✅[^lab-win-cb] |
| "On Windows the accepted socket is created when the client connects" | It is created before, 32 at a time by default (from source) | `AcceptEx` needs it in advance (§3.5 point 3) |
| A poll timeout that is a number although the script has no timer | on macOS the wait was `kevent(…, timeout=8099 ms)`; with `node --no-memory-reducer` it had no limit | a timer of V8's memory reducer sits on the same loop: 8,000 ms plus 100 ms of slack (§4.5) ✅[^lab-mac-trace] ✅[^v8-memred] |
| A 50 ms timer on Windows | Ran after 62.4 ms in the one measured run, 51.1 ms on macOS | measured ✅[^lab-win]; the cause was not investigated |

### Not reproduced, not run

- **Windows, the poll step:** not observed. There is no system-call trace and no native stack from Windows, so §3.5 stays a reading of the source.
- **Windows, a write with a rest:** it happened in 5 of 780 writes, and the phase of its callback could not be seen. A 64 MiB write did not produce one.
- **macOS system calls:** only `kqueue`, `kevent`, `socket`, `listen`, `accept`, `connect`, `shutdown`, and `read`, `write` and `close` on sockets are in the trace (§4.5). `bind` and the calls libuv makes through other entry points (for example its close of a socket) are not.
- **Linux on x64 hardware and other kernels:** not run; one arm64 kernel (7.2, OrbStack) only.
- **The `iou` ring** (file operations through `io_uring`): could not be turned on from Node.js, by design of the two conditions in §3.3.

### Takeaways
- Readiness: the kernel says "you can", libuv does the work in the poll function. Completion: libuv asks first, the kernel does the work, and libuv calls back in the next step.
- To read a Node.js trace on Linux: look for the pair `epoll_pwait(…, 0)` and `epoll_pwait(…, T)`. `T` tells the loop's state: -1 means no timer is pending, a number is the time to the nearest timer, and a lone call with 0 means the loop had work that could not wait.
- On Windows 11 the first try took the whole buffer in 775 of 780 writes, and also took a 64 MiB write to a client that was not reading.
- On Unix a write callback's phase depends on one thing: whether the last byte was written inside `uv_write()` or after a "writable" event.

## References
- [`deps/uv/src/unix/linux.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/linux.c) — libuv 1.52.1 as bundled in Node.js. Rank 1. Backs: `uv__platform_loop_init`, `uv__use_io_uring` and its comment, `uv__iou_init`, the `ctl` and `iou` rings, `uv__iou_get_sqe` conditions, `uv__epoll_ctl_prep` and `uv__epoll_ctl_flush`, `uv__io_poll` (watcher queue, `epoll_pwait` with 1024 events, zero timeout first with `UV_METRICS_IDLE_TIME`, `loop->watchers[fd]`, direct `EPOLL_CTL_DEL` and its comment), the 6.6 kernel check. [^uv-linux]
- [`deps/uv/src/unix/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/core.c) — libuv 1.52.1. Rank 1. Backs: `uv_run` step order, `uv__backend_timeout`, `uv__io_start` (queues the watcher, no system call). [^uv-core]
- [`deps/uv/src/unix/stream.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/stream.c) — libuv 1.52.1. Rank 1. Backs: `uv__server_io` (one accept per event), `uv__read` (stops on a short read), `uv_write2`, `uv_try_write2`, `uv__write`, `uv__write_req_finish` and its comment, `uv__write_callbacks`, `uv__stream_io`, `uv__drain`. [^uv-stream]
- [`deps/uv/src/unix/kqueue.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/kqueue.c) — libuv 1.52.1. Rank 1. Backs: `kqueue()`, `EV_ADD` changes, `kevent` with 1024 events, the zero-timeout first poll, the user-event filter. [^uv-kqueue]
- [`deps/uv/src/unix/async.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/unix/async.c) — libuv 1.52.1. Rank 1. Backs: the loop's `eventfd` and the `write` in `uv__async_send`; the kqueue test `uv__kqueue_runtime_detection`. [^uv-async]
- [`deps/uv/src/timer.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/timer.c) — libuv 1.52.1. Rank 1. Backs: `uv__next_timeout` (-1, 0 or the difference), one timer heap for all systems. [^uv-timer]
- [`deps/uv/src/threadpool.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/threadpool.c) — libuv 1.52.1. Rank 1. Backs: one thread pool file for all systems; `uv_async_send` after each job. [^uv-threadpool]
- [`deps/uv/src/win/core.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/core.c) — libuv 1.52.1. Rank 1. Backs: `uv_loop_init` (port, `wq_async`), `uv_backend_timeout`, `uv__poll` (`GetQueuedCompletionStatusEx`, 128 entries, `container_of`, the two quoted comments, zero timeout first), `uv__process_reqs`, `uv__process_endgames`, `uv_run`, `uv__insert_pending_req`. [^uv-win-core]
- [`deps/uv/src/win/tcp.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/tcp.c) — libuv 1.52.1. Rank 1. Backs: `uv__tcp_set_socket`, `uv_simultaneous_server_accepts = 32`, `uv__tcp_listen`, `uv__tcp_queue_accept` (`AcceptEx`), `uv__tcp_accept`, `uv__tcp_queue_read` (zero-byte `WSARecv`), `uv__process_tcp_read_req`, `uv__tcp_write`, `uv__tcp_try_write`, `uv__process_tcp_accept_req`. [^uv-win-tcp]
- [`deps/uv/src/win/req-inl.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/req-inl.h) — libuv 1.52.1. Rank 1. Backs: `UV_SUCCEEDED_WITHOUT_IOCP`, `POST_COMPLETION_FOR_REQ`, status in `overlapped.Internal`. [^uv-win-req]
- [`deps/uv/src/win/handle-inl.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/handle-inl.h) — libuv 1.52.1. Rank 1. Backs: `DECREASE_PENDING_REQ_COUNT`, `uv__want_endgame`, `uv__handle_close`. [^uv-win-handle]
- [`deps/uv/src/win/stream.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/stream.c) — libuv 1.52.1. Rank 1. Backs: `uv_try_write` returns `UV_EAGAIN` for a named pipe. [^uv-win-stream]
- [`deps/uv/src/win/pipe.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/pipe.c) — libuv 1.52.1. Rank 1. Backs: `uv__pipe_queue_read` (zero-byte `ReadFile`, or `QueueUserWorkItem` with `uv_pipe_zero_readfile_thread_proc`). [^uv-win-pipe]
- [`deps/uv/src/win/async.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/async.c) — libuv 1.52.1. Rank 1. Backs: `uv_async_send`, `uv__process_async_wakeup_req`. [^uv-win-async]
- [`deps/uv/src/win/fs.c` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/src/win/fs.c) — libuv 1.52.1. Rank 1. Backs: the `POST` macro (`uv__work_submit` with `uv__fs_work`). [^uv-win-fs]
- [`deps/uv/include/uv/win.h` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/uv/include/uv/win.h) — libuv 1.52.1. Rank 1. Backs: `SOCKET socket` in the TCP handle. [^uv-win-h]
- [`src/node.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node.cc) — Node.js source. Rank 1. Backs: the only two `uv_loop_configure` calls for the default loop: `UV_LOOP_BLOCK_SIGNAL` and `UV_METRICS_IDLE_TIME`. [^node-cc]
- [`src/node_platform.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_platform.cc) — Node.js source. Rank 1. Backs: a platform thread with its own `uv_loop_init` and `uv_run`; a delayed task of V8 becomes an un-referenced `uv_timer` on the loop. [^node-platform]
- [`deps/v8/src/heap/memory-reducer.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/deps/v8/src/heap/memory-reducer.cc) — V8 source as shipped in Node.js 24.22.1. Rank 1. Backs: `kLongDelayMs = 8000` and the 100 ms of slack added in `ScheduleTimer`. [^v8-memred]
- [`src/node_credentials.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/node_credentials.cc) — Node.js source. Rank 1. Backs: the quoted comment in `UvMightBeUsingIoUring`. [^node-credentials]
- [`src/stream_base.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/stream_base.cc) — Node.js source. Rank 1. Backs: `StreamBase::Write` (`DoTryWrite` unless `send_handle` is set, then `DoWrite`). [^node-stream-base]
- [`src/stream_wrap.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/stream_wrap.cc) — Node.js source. Rank 1. Backs: `DoWrite` calling `uv_write2` with `AfterUvWrite`; `GetFD` returning `fd_` on Windows and `uv_fileno` elsewhere. [^node-stream-wrap]
- [`src/tcp_wrap.cc` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/src/tcp_wrap.cc) — Node.js source. Rank 1. Backs: `set_fd` called only in `TCPWrap::Open`. [^node-tcp-wrap]
- [`lib/internal/stream_base_commons.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/internal/stream_base_commons.js) — Node.js source. Rank 1. Backs: `afterWriteDispatched`: a number means "completed synchronously". [^node-commons]
- [`lib/net.js` at v24.22.1](https://github.com/nodejs/node/blob/v24.22.1/lib/net.js) — Node.js source. Rank 1. Backs: `lookupAndListen` calls `dns.lookup` before listening. [^node-net]
- [libuv: Design overview](https://docs.libuv.org/en/v1.x/design.html) — libuv docs, v1.x. Rank 1. Backs: the quoted sentence about one execution model on Unix and Windows. [^uv-design]
- [libuv: `uv_loop_t` — Event loop](https://docs.libuv.org/en/v1.x/loop.html) — libuv docs, v1.x. Rank 1. Backs: the quoted description of `UV_LOOP_USE_IO_URING_SQPOLL`, added in 1.49.0. [^uv-docs-loop]
- [epoll_wait(2)](https://man7.org/linux/man-pages/man2/epoll_wait.2.html) — Linux man-pages, living. Rank 1. Backs: timeout -1 and 0; the return value. [^man-epoll-wait]
- [epoll(7)](https://man7.org/linux/man-pages/man7/epoll.7.html) — Linux man-pages, living. Rank 1. Backs: interest list and ready list. [^man-epoll]
- [io_uring_setup(2)](https://man7.org/linux/man-pages/man2/io_uring_setup.2.html) — Linux man-pages, living. Rank 1. Backs: a submission queue and a completion queue. [^man-iouring]
- [Seccomp security profiles for Docker](https://docs.docker.com/engine/security/seccomp/) — Docker docs, living. Rank 1. Backs: the default profile and the quoted reason for blocking `io_uring_enter`, `io_uring_register` and `io_uring_setup`. [^docker-seccomp]
- [I/O Completion Ports](https://learn.microsoft.com/en-us/windows/win32/fileio/i-o-completion-ports) — Microsoft Learn, living. Rank 1. Backs: completion packets queued in FIFO order; `PostQueuedCompletionStatus`. [^ms-iocp]
- [GetQueuedCompletionStatusEx function (IoAPI.h)](https://learn.microsoft.com/en-us/windows/win32/fileio/getqueuedcompletionstatusex-func) — Microsoft Learn, living. Rank 1. Backs: several entries at once, each with the overlapped structure address; `INFINITE`. [^ms-gqcsex]
- [CreateIoCompletionPort function (ioapiset.h)](https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-createiocompletionport) — Microsoft Learn, living. Rank 1. Backs: creating a port and associating a handle. [^ms-ciocp]
- [SetFileCompletionNotificationModes function (winbase.h)](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-setfilecompletionnotificationmodes) — Microsoft Learn, living. Rank 1. Backs: `FILE_SKIP_COMPLETION_PORT_ON_SUCCESS`. [^ms-sfcnm]
- [AcceptEx function (mswsock.h)](https://learn.microsoft.com/en-us/windows/win32/api/mswsock/nf-mswsock-acceptex) — Microsoft Learn, living. Rank 1. Backs: the accept socket is supplied by the caller. [^ms-acceptex]
- [Send data segment over TCP by using Winsock - Application Developer](https://learn.microsoft.com/en-us/troubleshoot/windows/win32/data-segment-tcp-winsock) — Microsoft Learn, 2023. Rank 1. Backs: the two quoted rules on when Winsock completes a send relative to the `SO_SNDBUF` quota. [^ms-sndbuf]
- Lab [`research/js-runtime/poll-backends-lab/`](../../research/js-runtime/poll-backends-lab/README.md), Linux part: `tcp-one-chunk.cjs`, `poll-timeout.cjs`, `read-file.cjs`, `stacks-for-gdb.cjs` with `stacks.gdb`, and the outputs in `linux/default-seccomp/` and `linux/seccomp-unconfined/`; Node.js 24.22.1, image `node:24.22.1`, kernel 7.2.12 (OrbStack) arm64, strace 6.1, gdb 13.1, 2026-12-20. Rank 1 (primary measurement). Backs: §3.1 to §3.4, §4.1, §4.4, the Linux column of §5. [^lab-linux]
- Lab [`research/js-runtime/poll-backends-lab/`](../../research/js-runtime/poll-backends-lab/README.md), macOS trace: `macos/kevent-trace.c`, `run-macos.sh` and the outputs `macos/kevent-*.txt`; Node.js 24.22.1 on macOS 26.1 arm64, 2026-12-21. Rank 1 (primary measurement). Backs: §4.5, the macOS column of §5 for system calls, timeouts and the wake-up, and the memory-reducer row of §6. [^lab-mac-trace]
- Lab [`research/js-runtime/poll-backends-lab/`](../../research/js-runtime/poll-backends-lab/README.md), write part: `uv-write/big-write.cjs`, `ipc-send-handle.cjs`, `race-write.cjs` and the outputs in `uv-write/macos/` and `uv-write/linux/`; Node.js 24.22.1 on macOS 26.1 arm64 and in the Linux container above, 2026-12-20. Rank 1 (primary measurement). Backs: §3.6 point 4, §4.2, §4.3. [^lab-write]
- Lab [`research/js-runtime/callback-path-lab/`](../../research/js-runtime/callback-path-lab/README.md): `native-stacks.cjs`, `fds-and-handles.cjs` and their outputs; Node.js 24.22.1, macOS arm64, 2026-12-20. Rank 1 (primary measurement). Backs: the macOS stacks compared in §4.4 and the macOS column of §5. [^lab-mac]
- Lab [`research/js-runtime/callback-path-lab/`](../../research/js-runtime/callback-path-lab/README.md), Windows run: `win-handles.cjs`, `win-raw-stacks.cjs`, `big-write.cjs`, `race-write.cjs` and their outputs in [`windows/`](../../research/js-runtime/callback-path-lab/windows/README.md); Windows 11 Pro 10.0.26300 x64, Node.js 24.22.1 (libuv 1.52.1), 2026-12-20. Rank 1 (primary measurement). Backs: the sentences about handles, native stacks and writes that say "measured on Windows 11" in §3.5, §4.2 to §4.4, §5 and §6. [^lab-win-cb]
- Lab [`research/js-runtime/ticks-lab/`](../../research/js-runtime/ticks-lab/README.md): `loop-count-output.txt` and `operations-output.txt` (macOS), and the same scripts' outputs plus `econnrefused-output.txt` from Windows 11 (10.0.26300, x64, Node.js 24.22.1) in [`windows/`](../../research/js-runtime/ticks-lab/windows/README.md), 2026-12-20. Rank 1 (primary measurement). Backs: the rows of §5 and §6 marked as measured on Windows 11, and the macOS loop counts. [^lab-win]

## Related
- [node-callback-path-from-kernel-to-javascript.md](node-callback-path-from-kernel-to-javascript.md) — the chain from a libuv C callback to a JavaScript function, handles and requests, the thread pool, the macOS stacks.
- [event-loop-ticks-nexttick-and-timers-deep-dive.md](event-loop-ticks-nexttick-and-timers-deep-dive.md) — the order of callbacks in one loop iteration, timers and `setImmediate`.
- [node-runtime-layers-v8-libuv-and-node.md](node-runtime-layers-v8-libuv-and-node.md) — which layer owns the loop, the queues and the threads.
- [node-diagnostics-channel-and-reports.md](node-diagnostics-channel-and-reports.md) — the diagnostic report whose native stack is short on Linux.

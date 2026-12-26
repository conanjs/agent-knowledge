# Lab: the call path from libuv to a JavaScript callback

Shows, on one machine, who calls a JavaScript callback and on which thread.

- Node.js 24.22.1 (libuv 1.52.1), macOS arm64, 2026-12-20. Run from this folder.

| Script | What it does | Output |
|---|---|---|
| `node native-stacks.cjs` | Inside several callbacks (`setTimeout`, `setImmediate`, `fs.readFile`, socket `'data'`, `socket.end()`, a failed Unix socket connect, a refused TCP connect) it reads `process.report.getReport().nativeStack` and prints the libuv and Node.js C++ frames, innermost first. It also prints the libuv handles of the loop at the start and while a `setImmediate` is pending. | `native-stacks-output.txt` |
| `node fds-and-handles.cjs` | For one TCP server and one connection: the fd of `server._handle` and `socket._handle`, the Node.js functions stored on them, whether the user's listener is in the socket's listener list, the kernel's view (`lsof`), and libuv handle counts before and after a `setTimeout`. macOS and Linux only. | `fds-and-handles-output.txt` |
| `node --cpu-prof --cpu-prof-dir=<dir> profiler-idle.cjs`, then `node read-profile.cjs <dir>` | A script that waits 500 ms in the loop and then computes for 300 ms; the reader sums the profile's sample time per function name, to show the `(idle)` label. | `profiler-idle-output.txt` |
| `node heap-paths.cjs` | Takes a V8 heap snapshot while callbacks wait and prints the shortest chain of references from a garbage-collector root to each: a socket `'data'` listener, a server `'connection'` listener, a `setTimeout` callback, and two paused async functions (one whose promise nobody can settle). Also prints the libuv tcp handle addresses. | `heap-paths-output.txt` |
| `node full-stack.cjs` | The whole call stack inside a socket `'data'` listener, outermost first: native frames from `process.report`, JavaScript frames from an `Error`. | `full-stack-output.txt` |
| `node thread-pool.cjs` | Queues 6 `crypto.pbkdf2` jobs (2,000,000 iterations each) while a 10 ms interval runs on the main thread, then runs one job with `pbkdf2Sync`. | `thread-pool-output.txt` |

Reading the stacks: `uv__stream_io` called from `uv__io_poll` is a callback of the poll phase. On macOS, `uv__stream_io` directly under
`uv_run` is a callback of the pending queue (on Linux read the missing `uv__io_poll` frame instead: the shutdown
callback shows no `uv__stream_io` frame there): `uv__run_pending` is a static function that the compiler placed inside `uv_run`,
and it is the only other caller of `uv__io_cb` in libuv's `core.c`.

Port 9 on `127.0.0.1` must have no listener for the last case. Thread counts and symbol names differ on other platforms.
Explained in `knowledge/js-runtime/node-callback-path-from-kernel-to-javascript.md`.

`windows/` holds five scripts run once on Windows 11 with the same Node.js (the `fd` value of sockets, the native
stack `process.report` gives there, a 64 MiB write, the write race); see `windows/README.md`. Three of them are
copies of the scripts in `../poll-backends-lab/uv-write/`.

## Threads of the process (`threads/`, macOS only, 2026-12-21)
`sh sample-threads.sh <script.cjs>` starts the script, samples all threads of the process for 1 second with the macOS tool
`sample`, and prints one line per thread: its name and the functions it was in, outermost first (the most sampled path).

| Script | State | Output |
|---|---|---|
| `idle-server.cjs` | a listening server after one `fs` call, nothing to do | `idle-server-threads.txt` |
| `busy-js.cjs` | a timer callback that computes for 3 s | `busy-js-threads.txt` |
| `busy-pool.cjs` | six `crypto.pbkdf2` jobs on the 4 pool threads | `busy-pool-threads.txt` |

The last line of the idle output is a thread of the macOS work queue, not one that Node.js starts.


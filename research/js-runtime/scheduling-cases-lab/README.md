# Lab: Node.js callback scheduling cases

One script per group of cases in `knowledge/js-runtime/node-callback-scheduling-cases.md`.

- Node.js 24.22.1 (libuv 1.52.1, V8 13.6), macOS arm64, 2026-12-21. Run each from this folder: `node <script>`.
- Browser part: Chromium 156.0.8078.129, tab visible, 2026-12-21.

| Script | What it shows | Output |
|---|---|---|
| `call-counts.cjs` | Exact call counts of `processTicksAndRejections`, `runNextTicks`, `nextTick` and `processImmediate` (V8 precise coverage through `node:inspector`) for 1,000 immediates that queue nothing, a promise callback, or a next-tick; one per loop iteration and all in one phase | `call-counts-output.txt` |
| `gap-cost.cjs` | Time per loop iteration for the same three bodies, 200,000 iterations, 3 rounds | `gap-cost-output.txt` |
| `spawn-and-clear.cjs` | An immediate that queues an immediate, a timer that queues a 0 ms timer, cancelling a callback that is already due, `setInterval` with a slow callback, `emit()` being synchronous, 100,000 chained microtasks | `spawn-and-clear-output.txt` |
| `where-await-resumes.cjs` | Native stack (`process.report.getReport().nativeStack`) of: a next-tick from the main script, the code after `await null`, after a timer-resolved promise, after `fs.promises.readFile`, inside an HTTP request handler and in a next-tick it queues | `where-await-resumes-output.txt` |
| `rejections-and-throws.cjs` | Five rejected promises whose handler is added at different times; a next-tick that throws; a promise callback that throws | `rejections-and-throws-output.txt` |
| `loop-alive.cjs` | Eight child processes: a never-settled promise (CommonJS and ES module), timers and a server with and without `unref()`, `'beforeExit'`, `process.exit()`; prints exit code and output | `loop-alive-output.txt` |
| `while-js-runs.cjs` | While the main thread blocks: a client in another process keeps sending (the kernel buffers), a thread pool job finishes, and a timer, an immediate and a promise callback wait | `while-js-runs-output.txt` |
| `stack-depth.cjs` | Direct recursion overflows; 100,000 chained `setImmediate`, `nextTick` or `queueMicrotask` callbacks keep 3 frames; a listener that emits again overflows; an async function recursing with and without `await` (stderr dropped: V8 prints one line at the overflow) | `stack-depth-output.txt` |
| `async-listener.cjs` | An `async` `'data'` listener: which libuv step and which loop iteration each part between awaits runs in; a throw after `await` versus a throw in a plain listener; `captureRejections` | `async-listener-output.txt` |
| `browser.js` | Paste into a DevTools console: `setInterval` with slow callbacks, a task with a microtask and a message, `el.click()` from script | `browser-output.txt` |

Notes: every count in `call-counts-output.txt` includes one call made by the script's own `console.log`. The stacks need a
platform where `process.report` returns the full native stack (macOS does; Linux returned 3 frames in another lab). In
`loop-alive-output.txt` the temporary file path printed by Node.js is shortened.

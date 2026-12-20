# Ticks lab: next-tick queue, microtasks, timers, Node.js versus a browser

Prints the order in which `process.nextTick`, promise reactions, `queueMicrotask`, `setImmediate` and `setTimeout`
callbacks run, and the real delay of `setTimeout(fn, 0)`, in Node.js and in a browser page.

## Versions
- Node.js 24.22.1 (V8 13.6.233.17-node.58, libuv 1.52.1), macOS 26.1 arm64 (Apple M2), 2026-12-19.
- Chromium 156.0.8078.129 (the Claude desktop app's browser pane), tab visible, 2026-12-19.

## Run
```bash
node order.cjs     # cases A–I (CommonJS main module)
node order.mjs     # case J (ES module)
```
Browser: run `browser.js` in a visible tab's console.

## Cases
| Case | Question |
|---|---|
| A / J | One script queues all kinds of callback: order in CommonJS (A) and in an ES module (J) |
| B | Callbacks that queue more callbacks (next-tick from next-tick, promise from promise, crossing) |
| C | Callbacks queued from inside a microtask |
| D | The same as A, inside an `fs.readFile` callback (poll phase) |
| E | Microtasks and next-ticks between two timers and between two immediates |
| F | `setTimeout` with 0, -5, 0.5 versus 1 and 2: which list they join |
| G | Real delay of a chained `setTimeout(fn, 0)`, 200 runs |
| H | 100,000 chained next-ticks versus a 0 ms timer |
| I | `setTimeout(0)` versus `setImmediate` from the main module, 40 fresh processes |

## Results
`output.txt` (Node.js) and `browser-output.txt` (Chromium). Explained in
`knowledge/js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md`.

## Operations and phases (`operations.cjs`, 2026-12-20)
Run `node operations.cjs`; result in `operations-output.txt`. Four parts: (1) two `fs.readFile` callbacks that each queue
a next-tick, a promise, an immediate and a 0 ms timer; (2) a socket whose `data` callback queues an immediate and a timer
and destroys the socket, to show poll, check, close callbacks, timers in order; (3) a lone 50 ms timer (the loop sleeps
in poll); (4) the same timer while a `setImmediate` is always pending (the loop does not sleep: about 3,500 iterations).

`main-script.cjs`: a function queues a next-tick and returns; output `1. inner() returns now`, `2. rest of the main script`,
`3. nextTick callback` (the whole script is one operation).

## Timer lists and loop iterations (2026-12-20)
- `NODE_DEBUG=timer node timers-one-handle.cjs` → `timers-one-handle-output.txt`: Node's own trace of timer lists for three timers (process ids removed from the lines).
- `node loop-count.cjs` → `loop-count-output.txt`: loop iterations (`performance.nodeTiming.uvMetricsInfo.loopCount`) in 50 ms, with and without a pending `setImmediate`.

## Layers (2026-12-20)
`node layers.cjs` → `layers-output.txt`: globals of a bare V8 context, microtasks and synchronous code, a `vm` context with its own
microtask queue, `process.memoryUsage()` for a Buffer versus objects, thread counts (`ps -M`, macOS only), and a Worker's globals.
Explained in `knowledge/js-runtime/node-runtime-layers-v8-libuv-and-node.md`.

`node timers-same-phase.cjs` → `timers-same-phase-output.txt`: two 100 ms timers created in the same millisecond versus 3 ms apart;
shows whether the second runs in the same timers phase (loop iterations counted with `uvMetricsInfo.loopCount`).

`node tick-spawns.cjs` → `tick-spawns-output.txt`: a next-tick that queues another next-tick and a promise, whose callback queues
one more of each; shows that both queues are first in, first out (Node.js 24.22.1, macOS arm64, 2026-12-20).

`node stale-time.cjs` → `stale-time-output.txt`: timer A (due at 10 ms) blocks for 30 ms while timer B (due at 20 ms) becomes overdue;
prints how long after A's end B ran, with and without A creating a timer (Node.js 24.22.1, macOS arm64, 2026-12-21).

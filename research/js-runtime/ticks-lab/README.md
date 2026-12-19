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

// busy-target.mjs: the process a debugger attaches to. Idle for 1 s, then `checksumAll` blocks the main thread for 3 s
// (called from `handleReport`), then `afterBlock` runs in a timer 300 ms later, then the process exits.
// Run it with --inspect; inspect-pause-client.mjs sends Debugger.pause in the middle of the block. If the paused stack
// shows `checksumAll`, the debugger interrupted the running JavaScript; if it shows `afterBlock` (or nothing), the pause
// request waited until the block was over. Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno).
function checksumAll(ms) { let h = 0; const end = performance.now() + ms; while (performance.now() < end) for (let i = 0; i < 1000; i++) h = (h * 31 + i) | 0; return h; }
function handleReport() { return checksumAll(3000); }
function afterBlock() { let s = 0; for (let i = 0; i < 1e6; i++) s += i; return s; }
setTimeout(() => {
  const t0 = performance.now(); const h = handleReport();
  console.log(JSON.stringify({ case: 'busy-target', blockMs: Math.round(performance.now() - t0), h }));
  setTimeout(() => { afterBlock(); setTimeout(() => {}, 1000); }, 300);
}, 1000);

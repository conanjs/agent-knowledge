// heartbeat.mjs: the smallest portable blocking detector (runs unchanged in Bun, Deno and Node.js).
// A self-re-arming timer; the time between two callbacks is the gap. Report gaps of 20 ms or more.
const INTERVAL_MS = 1, REPORT_MS = 20;
let last = performance.now(), running = true;
function tick() {
  const now = performance.now(), gap = now - last;
  if (gap >= REPORT_MS) console.log(JSON.stringify({ blockedForMs: Math.round(gap), at: new Date().toISOString() }));
  last = now;
  if (running) setTimeout(tick, INTERVAL_MS);
}
setTimeout(tick, INTERVAL_MS);

// demo: block the thread for 100 ms after 200 ms, stop the probe after 500 ms
setTimeout(() => { const end = performance.now() + 100; while (performance.now() < end); }, 200);
setTimeout(() => { running = false; }, 500);

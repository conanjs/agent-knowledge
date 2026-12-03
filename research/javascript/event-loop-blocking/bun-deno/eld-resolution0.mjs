// eld-resolution0.mjs: monitorEventLoopDelay({ resolution: 0 }) then enable(). Node.js documents resolution as "Must be
// greater than zero"; Bun and Node.js throw ERR_OUT_OF_RANGE at creation; this checks what Deno does. Lab script (bun-deno).
import { monitorEventLoopDelay } from 'node:perf_hooks';
let h;
try { h = monitorEventLoopDelay({ resolution: 0 }); console.log('created'); } catch (e) { console.log(`throws at creation: ${e.name} ${e.code}`); }
if (h) { h.enable(); console.log('enabled'); setTimeout(() => console.log('still alive after 100 ms, count', h.count), 100); }

import { startHeartbeat, busyWait, runtimeInfo, emit } from '../probe.mjs';
const hb = startHeartbeat({ intervalMs: 1, longGapMs: 50 });
await new Promise((r) => setTimeout(r, 200));
hb.mark('block 100 ms'); busyWait(100);
await new Promise((r) => setTimeout(r, 200));
emit({ ...runtimeInfo(), ...hb.stop() });

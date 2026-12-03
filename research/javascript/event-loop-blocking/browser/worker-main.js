// worker-main.js (W3): a busy dedicated Worker does not delay the page's main thread.
// Phase A: a module worker (spin-worker.mjs) runs three 250 ms busyWait blocks while the main thread runs the probe heartbeat
// (1 ms), a requestAnimationFrame loop and longtask/LoAF observers; the worker measures its own loop with the probe.
// Phase B (control): the same three blocks on the main thread. Run with --module.
globalThis.__manualFinish = true;
const { startHeartbeat, busyWait, runtimeInfo, emit } = await import('/lab/lib/probe.mjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (x) => Math.round(x * 100) / 100;
const sup = PerformanceObserver.supportedEntryTypes; const lt = []; const loaf = [];
if (sup.includes('longtask')) new PerformanceObserver((l) => lt.push(...l.getEntries())).observe({ type: 'longtask' });
if (sup.includes('long-animation-frame')) new PerformanceObserver((l) => loaf.push(...l.getEntries())).observe({ type: 'long-animation-frame' });
const raf = []; let rafOn = true; const f = () => { raf.push(performance.now()); if (rafOn) requestAnimationFrame(f); }; requestAnimationFrame(f);
const rafMax = (a, b) => { let m = 0; for (let i = 1; i < raf.length; i++) if (raf[i] >= a && raf[i - 1] <= b) m = Math.max(m, raf[i] - raf[i - 1]); return r2(m); };
const inWin = (es, a, b) => es.filter((x) => x.startTime >= a && x.startTime <= b).map((x) => r2(x.duration));
await sleep(500);

// Phase A: the worker spins.
let a0 = performance.now(); let hb = startHeartbeat({ intervalMs: 1, longGapMs: 20 });
const tCreate = performance.now(); const w = new Worker('/lab/browser/spin-worker.mjs', { type: 'module' }); const tCreated = performance.now();
let tFirstBlock = null;   // when the worker said it starts its first block (main-thread clock, relative to a0)
const fromWorker = await new Promise((r, j) => {
  w.onmessage = (e) => { if (e.data.phase === 'start') tFirstBlock = performance.now(); else r(e.data); };
  w.onerror = (e) => j(new Error('worker error: ' + e.message));
});
let main = hb.stop(); let a1 = performance.now(); w.terminate();
emit({ kind: 'worker-spins', ...runtimeInfo(), workerBlocksMs: fromWorker.blocks, workerHeartbeat: { ...fromWorker.hb, longSpans: fromWorker.hb.longSpans }, workerInfo: fromWorker.info,
  mainHeartbeat: { ...main }, mainTimeline: { workerCreatedMs: r2(tCreate - a0), newWorkerCallMs: r2(tCreated - tCreate), workerFirstBlockAtMs: tFirstBlock === null ? null : r2(tFirstBlock - a0), resultAtMs: r2(a1 - a0) },
  mainRafMaxGap: rafMax(a0, a1), mainLongtasks: sup.includes('longtask') ? inWin(lt, a0, a1) : 'unsupported',
  mainLoafs: sup.includes('long-animation-frame') ? inWin(loaf, a0, a1) : 'unsupported' });
await sleep(300);

// Phase B: the same blocks on the main thread.
a0 = performance.now(); hb = startHeartbeat({ intervalMs: 1, longGapMs: 20 }); const blocks = [];
await sleep(300);
for (let i = 0; i < 3; i++) { await sleep(100); await new Promise((r) => setTimeout(() => { const s = performance.now(); busyWait(250); blocks.push(r2(performance.now() - s)); r(); }, 0)); }
await sleep(300); main = hb.stop(); a1 = performance.now();
await sleep(500); rafOn = false;
emit({ kind: 'main-spins', mainBlocksMs: blocks, mainHeartbeat: { ...main }, mainRafMaxGap: rafMax(a0, a1),
  mainLongtasks: sup.includes('longtask') ? inWin(lt, a0, a1) : 'unsupported', mainLoafs: sup.includes('long-animation-frame') ? inWin(loaf, a0, a1) : 'unsupported' });
__finish();

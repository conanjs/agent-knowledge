// support.js (W3): which blocking-related APIs a browser page has, and whether each listed entry type actually delivers entries.
// Also measures performance.now() resolution (run once without and once with --coi, cross-origin isolation). Run with --module.
globalThis.__manualFinish = true;
const { busyWait, runtimeInfo, emit } = await import('/lab/lib/probe.mjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r4 = (x) => Math.round(x * 10000) / 10000;
const supported = PerformanceObserver.supportedEntryTypes;
const features = {
  PerformanceLongTaskTiming: typeof PerformanceLongTaskTiming, PerformanceLongAnimationFrameTiming: typeof PerformanceLongAnimationFrameTiming,
  PerformanceScriptTiming: typeof PerformanceScriptTiming, PerformanceEventTiming: typeof PerformanceEventTiming,
  'performance.interactionCount': typeof performance.interactionCount, 'performance.eventCounts': typeof performance.eventCounts,
  'scheduler.postTask': typeof globalThis.scheduler?.postTask, 'scheduler.yield': typeof globalThis.scheduler?.yield,
  'navigator.scheduling.isInputPending': typeof navigator.scheduling?.isInputPending, requestIdleCallback: typeof globalThis.requestIdleCallback,
  'performance.memory': typeof performance.memory, 'performance.measureUserAgentSpecificMemory': typeof performance.measureUserAgentSpecificMemory,
  crossOriginIsolated: globalThis.crossOriginIsolated, SharedArrayBuffer: typeof globalThis.SharedArrayBuffer,
};
// Observe every listed type; count the entries each delivers during some activity.
const counts = Object.fromEntries(supported.map((t) => [t, 0])); const sample = {};
for (const t of supported) {
  try {
    new PerformanceObserver((l) => { const es = l.getEntries(); counts[t] += es.length; if (!sample[t] && es[0]) sample[t] = { name: es[0].name, dur: Math.round(es[0].duration * 100) / 100 }; })
      .observe(t === 'event' ? { type: t, buffered: true, durationThreshold: 16 } : { type: t, buffered: true });
  } catch (e) { counts[t] = 'observe() threw: ' + e.message; }
}
document.body.innerHTML = '<h1>lab page</h1><p>some text to paint</p><button id="b">button</button><input id="i">';
const b = document.getElementById('b'); const inp = document.getElementById('i');
const handlerSaw = [];
b.addEventListener('click', (e) => { handlerSaw.push({ type: e.type, isTrusted: e.isTrusted }); busyWait(60); });
inp.addEventListener('keydown', (e) => { handlerSaw.push({ type: e.type, isTrusted: e.isTrusted }); busyWait(60); });
performance.mark('lab-a'); await fetch('/lab/lib/probe.mjs?support=1'); performance.measure('lab-m', 'lab-a');
await new Promise((r) => setTimeout(() => { busyWait(120); r(); }, 0));                 // a 120 ms task
for (let i = 0; i < 5; i++) await new Promise((r) => requestAnimationFrame(r));
b.click(); b.dispatchEvent(new MouseEvent('click', { bubbles: true }));                  // script-dispatched: isTrusted false
inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
await sleep(1500);

// performance.now() resolution: consecutive readings in a tight loop.
const N = 300000; const ts = new Float64Array(N);
for (let i = 0; i < N; i++) ts[i] = performance.now();
let zeros = 0; const nz = [];
for (let i = 1; i < N; i++) { const d = ts[i] - ts[i - 1]; if (d === 0) zeros++; else nz.push(d); }
nz.sort((a, c) => a - c);
const distinct = [...new Set(ts)]; const steps = distinct.slice(1).map((t, i) => t - distinct[i]).sort((a, c) => a - c);
const decimals = Math.max(...distinct.slice(0, 2000).map((t) => (String(t).split('.')[1] || '').length));
emit({ kind: 'support', ...runtimeInfo(), supported, features, entriesDelivered: counts, sample, handlerSaw,
  nowResolution: { readings: N, spanMs: r4(ts[N - 1] - ts[0]), zeroDeltaShare: r4(zeros / (N - 1)), minNonZeroDeltaMs: r4(nz[0]), p50NonZeroDeltaMs: r4(nz[Math.floor(nz.length / 2)]),
    distinctValues: distinct.length, minStepMs: r4(steps[0]), p50StepMs: r4(steps[Math.floor(steps.length / 2)]), maxDecimals: decimals } });
__finish();

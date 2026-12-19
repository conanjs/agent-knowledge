// Paste into a page's DevTools console (or run through a page automation tool) with the tab visible.
// Chromium 156 results: browser-output.txt.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const res = { ua: navigator.userAgent, visibility: document.visibilityState, hasProcess: typeof process, hasSetImmediate: typeof setImmediate };
{ const r = []; const mc = new MessageChannel(); mc.port1.onmessage = () => r.push('messageChannel');
  setTimeout(() => r.push('timeout0'), 0); mc.port2.postMessage(0);
  Promise.resolve().then(() => r.push('promise')); queueMicrotask(() => r.push('queueMicrotask')); r.push('sync');
  await wait(50); res.A_order = r.join(' > '); }
{ const r = []; Promise.resolve().then(() => { setTimeout(() => r.push('timeout0'), 0); Promise.resolve().then(() => r.push('promise')); queueMicrotask(() => r.push('queueMicrotask')); });
  await wait(50); res.B_insideMicrotask = r.join(' > '); }
{ const r = []; setTimeout(() => { r.push('t1'); Promise.resolve().then(() => r.push('t1-promise')); }, 5); setTimeout(() => r.push('t2'), 5);
  await wait(50); res.C_betweenTimers = r.join(' > '); }
{ const r = []; setTimeout(() => r.push('set with 1'), 1); setTimeout(() => r.push('set with 0'), 0); setTimeout(() => r.push('set with -5'), -5);
  await wait(50); res.D_zeroVsOne = r.join(' > '); }
// E: nested setTimeout(0) chain started from a fresh task (MessageChannel message: timer nesting level 0), 3 runs.
res.E_nested = [];
for (let k = 0; k < 3; k++) {
  const d = await new Promise((done) => { const mc = new MessageChannel(); mc.port1.onmessage = () => {
    const out = []; let lvl = 0; let t = performance.now();
    const step = () => { const n = performance.now(); out.push((n - t).toFixed(2)); t = n; if (++lvl < 10) setTimeout(step, 0); else done(out); };
    setTimeout(step, 0); }; mc.port2.postMessage(0); });
  res.E_nested.push(d.map((v, i) => `L${i + 1}:${v}`).join(' '));
}
// F: 50 non-nested setTimeout(0), each from a fresh message task.
{ const d = []; for (let i = 0; i < 50; i++) { await new Promise((r) => { const mc = new MessageChannel(); mc.port1.onmessage = () => { const t = performance.now(); setTimeout(() => { d.push(performance.now() - t); r(); }, 0); }; mc.port2.postMessage(0); }); }
  d.sort((a, b) => a - b); res.F_freshTimeout0 = `min ${d[0].toFixed(2)} p50 ${d[25].toFixed(2)} max ${d[49].toFixed(2)} ms`; }
JSON.stringify(res, null, 1);

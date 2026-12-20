// Paste into the DevTools console of a visible tab (run on Chromium 156, 2026-12-21).
const run = (period, block, n) => new Promise((done) => { const starts = []; const iv = setInterval(() => { starts.push(performance.now()); const t = performance.now(); while (performance.now() - t < block); if (starts.length === n) { clearInterval(iv); done(starts.slice(1).map((s, i) => +(s - starts[i]).toFixed(1))); } }, period); });
const a = await run(20, 15, 6); const b = await run(20, 50, 5);
const out = []; const { port1, port2 } = new MessageChannel();
await new Promise((done) => { port1.onmessage = () => { out.push('task B (message)'); done(); };
  (() => { out.push('task A start'); Promise.resolve().then(() => out.push('microtask queued in A')); port2.postMessage(0); out.push('task A end'); })(); });
const el = document.createElement('button'); const order2 = [];
el.addEventListener('click', () => { order2.push('listener 1'); Promise.resolve().then(() => order2.push('microtask from listener 1')); });
el.addEventListener('click', () => { order2.push('listener 2'); });
el.click(); order2.push('after el.click()');
await null;
JSON.stringify({ ua: navigator.userAgent.match(/Chrome\/[\d.]+/)[0], visible: document.visibilityState, interval20_block15: a, interval20_block50: b, order: out, scriptClick: order2 });

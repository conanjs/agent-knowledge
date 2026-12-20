// "If X queues another X, does it run in the same phase?" and "can a callback cancel one that is already due?"
const { performance } = require('node:perf_hooks');
const loops = () => performance.nodeTiming.uvMetricsInfo.loopCount;
const log = (s) => console.log(s);
const steps = [];
const step = (fn) => steps.push(fn);
const next = () => { const f = steps.shift(); if (f) setTimeout(() => f(next), 20); };

step((done) => { log('--- 1. setImmediate queued by a setImmediate');
  setImmediate(() => { const l = loops(); log('  immediate A');
    setImmediate(() => { log(`  immediate B (queued by A): ${loops() - l} loop iteration(s) later`); done(); }); }); });

step((done) => { log('--- 2. setTimeout(0) queued by a timer callback');
  setTimeout(() => { const l = loops(); const t = performance.now(); log('  timer A');
    setTimeout(() => { log(`  timer B (queued by A with 0 ms): ${loops() - l} loop iteration(s) later, ${(performance.now() - t).toFixed(2)} ms later`); done(); }, 0); }, 1); });

step((done) => { log('--- 3. three immediates queued together; the first cancels the second');
  const out = []; let b;
  setImmediate(() => { out.push('A'); clearImmediate(b); });
  b = setImmediate(() => out.push('B'));
  setImmediate(() => { out.push('C'); log('  ran: ' + out.join(', ')); done(); }); });

step((done) => { log('--- 4. two timers due together (same 5 ms list); the first cancels the second');
  const out = []; let b;
  setTimeout(() => { out.push('A'); clearTimeout(b); }, 5);
  b = setTimeout(() => out.push('B'), 5);
  setTimeout(() => { out.push('C'); log('  ran: ' + out.join(', ')); done(); }, 5); });

step((done) => { log('--- 5. setInterval(20 ms) whose callback blocks for 15 ms: gap between starts');
  const starts = []; const iv = setInterval(() => {
    starts.push(performance.now()); const t = performance.now(); while (performance.now() - t < 15);
    if (starts.length === 6) { clearInterval(iv); log('  gaps between starts (ms): ' + starts.slice(1).map((s, i) => (s - starts[i]).toFixed(1)).join(', ')); done(); }
  }, 20); });

step((done) => { log('--- 6. setInterval(20 ms) whose callback blocks for 50 ms (longer than the interval)');
  const starts = []; const iv = setInterval(() => {
    starts.push(performance.now()); const t = performance.now(); while (performance.now() - t < 50);
    if (starts.length === 5) { clearInterval(iv); log('  gaps between starts (ms): ' + starts.slice(1).map((s, i) => (s - starts[i]).toFixed(1)).join(', ')); done(); }
  }, 20); });

step((done) => { log('--- 7. EventEmitter.emit() calls its listeners at once (no queue)');
  const { EventEmitter } = require('node:events'); const e = new EventEmitter(); const out = [];
  e.on('x', () => { out.push('listener'); process.nextTick(() => out.push('nextTick queued by listener')); });
  out.push('before emit'); e.emit('x'); out.push('after emit');
  setImmediate(() => { log('  ' + out.join(' > ')); done(); }); });

step((done) => { log('--- 8. a microtask that queues a microtask, 100,000 deep, versus a 0 ms timer and an immediate');
  let n = 0; const out = [];
  setTimeout(() => out.push('timer'), 0); setImmediate(() => out.push('immediate')); setTimeout(() => { log(`  ${out.join(' > ')}`); done(); }, 10);
  const spin = () => { if (++n < 100000) queueMicrotask(spin); else out.push(`${n} microtasks`); };
  queueMicrotask(spin); });

next();

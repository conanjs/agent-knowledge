// Node.js scheduling order lab (CommonJS main module).
const fs = require('fs');
const out = (name, arr) => console.log(`${name.padEnd(34)} ${arr.join(' > ')}`);

function caseMain(done) {
  const r = [];
  setTimeout(() => r.push('timeout0'), 0);
  setImmediate(() => r.push('immediate'));
  Promise.resolve().then(() => r.push('promise'));
  queueMicrotask(() => r.push('queueMicrotask'));
  process.nextTick(() => r.push('nextTick'));
  r.push('sync');
  setTimeout(() => { out('A. CJS main script', r); done(); }, 20);
}
function caseNested(done) {
  const r = [];
  process.nextTick(() => {
    r.push('tick1');
    Promise.resolve().then(() => r.push('promise-from-tick1'));
    process.nextTick(() => r.push('tick-from-tick1'));
  });
  Promise.resolve().then(() => {
    r.push('promise1');
    process.nextTick(() => r.push('tick-from-promise1'));
    Promise.resolve().then(() => r.push('promise-from-promise1'));
  });
  setTimeout(() => { out('B. nested, from CJS main', r); done(); }, 20);
}
function caseInsideMicrotask(done) {
  const r = [];
  Promise.resolve().then(() => {
    process.nextTick(() => r.push('nextTick'));
    Promise.resolve().then(() => r.push('promise'));
    queueMicrotask(() => r.push('queueMicrotask'));
  });
  setTimeout(() => { out('C. scheduled inside a microtask', r); done(); }, 20);
}
function caseIO(done) {
  const r = [];
  fs.readFile(__filename, () => {
    setTimeout(() => r.push('timeout0'), 0);
    setImmediate(() => r.push('immediate'));
    process.nextTick(() => r.push('nextTick'));
    Promise.resolve().then(() => r.push('promise'));
    setTimeout(() => { out('D. inside an fs callback (poll phase)', r); done(); }, 20);
  });
}
function caseBetweenTimers(done) {
  const r = [];
  setTimeout(() => { r.push('t1'); process.nextTick(() => r.push('t1-tick')); Promise.resolve().then(() => r.push('t1-promise')); }, 5);
  setTimeout(() => { r.push('t2'); }, 5);
  setImmediate(() => { r.push('i1'); Promise.resolve().then(() => r.push('i1-promise')); });
  setImmediate(() => r.push('i2'));
  setTimeout(() => { out('E. microtasks between timers/immediates', r); done(); }, 30);
}
function caseZeroIsOne(done) {
  const r = [];
  setTimeout(() => r.push('set with 1'), 1);
  setTimeout(() => r.push('set with 0'), 0);
  setTimeout(() => r.push('set with -5'), -5);
  setTimeout(() => r.push('set with 0.5'), 0.5);
  setTimeout(() => r.push('set with 2'), 2);
  setTimeout(() => { out('F. 0, -5, 0.5 share the 1 ms list', r); done(); }, 30);
}
function caseDelay(done) {
  const runs = [];
  let i = 0;
  const one = () => {
    const t = process.hrtime.bigint();
    setTimeout(() => {
      runs.push(Number(process.hrtime.bigint() - t) / 1e6);
      if (++i < 200) one();
      else {
        runs.sort((a, b) => a - b);
        const q = (p) => runs[Math.floor(p * (runs.length - 1))].toFixed(3);
        console.log(`${'G. setTimeout(0) real delay, 200 runs'.padEnd(34)} min ${q(0)} ms, p50 ${q(0.5)}, p90 ${q(0.9)}, max ${q(1)}`);
        done();
      }
    }, 0);
  };
  one();
}
function caseStarve(done) {
  let ticks = 0; let timerRan = -1;
  setTimeout(() => { timerRan = ticks; }, 0);
  const t = () => { if (++ticks < 100000) process.nextTick(t); };
  process.nextTick(t);
  setTimeout(() => { out('H. 100,000 chained nextTicks vs a 0 ms timer', [`timer ran after ${timerRan} ticks`]); done(); }, 50);
}
function caseTimerVsImmediateMain() {
  // Run 40 fresh processes: order of setTimeout(0) and setImmediate from the main module.
  const { spawnSync } = require('child_process');
  const counts = {};
  for (let k = 0; k < 40; k++) {
    const o = spawnSync(process.execPath, ['-e', "setTimeout(()=>process.stdout.write('timeout '),0);setImmediate(()=>process.stdout.write('immediate'))"]).stdout.toString().trim();
    counts[o] = (counts[o] || 0) + 1;
  }
  out('I. main module, 40 fresh processes', Object.entries(counts).map(([k, v]) => `"${k}" x${v}`));
}
const steps = [caseMain, caseNested, caseInsideMicrotask, caseIO, caseBetweenTimers, caseZeroIsOne, caseDelay, caseStarve];
console.log(`Node ${process.version}, V8 ${process.versions.v8}, libuv ${process.versions.uv}, ${process.platform} ${process.arch}`);
(function next(i) { if (i < steps.length) steps[i](() => next(i + 1)); else caseTimerVsImmediateMain(); })(0);

// How often does C++ call Node's JavaScript drain function? Counted with V8's precise coverage (exact call counts).
const inspector = require('node:inspector');
const session = new inspector.Session(); session.connect();
const post = (m, p, cb) => session.post(m, p || {}, (e, r) => { if (e) throw e; cb(r); });
const WANT = ['processTicksAndRejections', 'runNextTicks', 'nextTick', 'processImmediate'];
function take(label, cb) {
  post('Profiler.takePreciseCoverage', null, (r) => {
    const counts = Object.fromEntries(WANT.map((n) => [n, 0]));
    for (const s of r.result) {
      if (!/task_queues|internal\/timers/.test(s.url)) continue;
      for (const f of s.functions) if (WANT.includes(f.functionName)) counts[f.functionName] += f.ranges[0].count;
    }
    console.log(label.padEnd(58), JSON.stringify(counts));
    cb();
  });
}
const N = 1000; const noop = () => {};
function chain(body, done) { let i = 0; const step = () => { body(); if (++i < N) setImmediate(step); else setImmediate(done); }; setImmediate(step); }
function batch(body, done) { for (let i = 0; i < N; i++) setImmediate(body); setImmediate(() => setImmediate(done)); }

const steps = [
  ['(reset)', (done) => setImmediate(done)],
  [`${N} immediates, one per loop iteration, empty body`, (done) => chain(noop, done)],
  [`${N} immediates, one per iteration, each queues a promise`, (done) => chain(() => { Promise.resolve().then(noop); }, done)],
  [`${N} immediates, one per iteration, each queues a nextTick`, (done) => chain(() => { process.nextTick(noop); }, done)],
  [`${N} immediates in ONE check phase, empty body`, (done) => batch(noop, done)],
  [`${N} immediates in one phase, each queues a promise`, (done) => batch(() => { Promise.resolve().then(noop); }, done)],
  [`${N} immediates in one phase, each queues a nextTick`, (done) => batch(() => { process.nextTick(noop); }, done)],
];
function next(i) {
  if (i === steps.length) return session.disconnect();
  steps[i][1](() => take(steps[i][0], () => next(i + 1)));
}
post('Profiler.enable', null, () => post('Profiler.startPreciseCoverage', { callCount: true, detailed: false }, () => next(0)));

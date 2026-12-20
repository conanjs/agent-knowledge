// Each operation starts from a shallow stack: chains of callbacks do not grow it, plain recursion does.
Error.stackTraceLimit = Infinity;
const depth = () => new Error('x').stack.split('\n').length - 1;      // number of JavaScript frames right now
const log = (s) => console.log(s);
const N = 100000;

function syncRecursion() { let n = 0; const f = () => { n++; f(); }; try { f(); } catch (e) { return `${e.name}: ${e.message} after ${n} nested calls`; } }
function chain(label, schedule) {
  return new Promise((resolve) => { const seen = []; let i = 0;
    const step = () => { i++; if (i === 1 || i === 1000 || i === N) seen.push(`call ${i}: ${depth()} frames`); if (i < N) schedule(step); else { log(`  ${label}: ${seen.join(', ')}`); resolve(); } };
    schedule(step); });
}
(async () => {
  log('--- 1. a function that calls itself directly');
  log('  ' + syncRecursion());
  log(`--- 2. ${N} callbacks, each scheduling the next one`);
  await chain('setImmediate      ', (f) => setImmediate(f));
  await chain('process.nextTick  ', (f) => process.nextTick(f));
  await chain('queueMicrotask    ', (f) => queueMicrotask(f));
  log('--- 3. emit() is a plain call: a listener that emits again grows the stack');
  const { EventEmitter } = require('node:events'); const e = new EventEmitter(); let n = 0;
  e.on('again', () => { n++; e.emit('again'); });
  try { e.emit('again'); } catch (err) { log(`  ${err.name}: ${err.message} after ${n} nested emits`); }
  log('--- 4. an async function that calls itself');
  let a = 0; const withAwait = async (k) => { a++; if (k === 0) return 'done'; await null; return withAwait(k - 1); };
  log(`  with \`await null\` before each call: ${await withAwait(N)} after ${a} calls`);
  let b = 0; const noAwait = async (k) => { b++; if (k === 0) return 'done'; return noAwait(k - 1); };
  log(`  without any await: ${await noAwait(N).catch((err) => `${err.name}: ${err.message} after ${b} nested calls`)}`);
})();

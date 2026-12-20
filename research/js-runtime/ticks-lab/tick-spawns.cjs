// A next-tick callback that queues another next-tick and a promise: where do they run?
const out = [];
process.nextTick(() => {
  out.push('tick1');
  process.nextTick(() => out.push('tick3 (queued by tick1)'));
  Promise.resolve().then(() => {
    out.push('promiseA (queued by tick1)');
    process.nextTick(() => out.push('tick4 (queued by promiseA)'));
    Promise.resolve().then(() => out.push('promiseC (queued by promiseA)'));
  });
});
process.nextTick(() => out.push('tick2'));
Promise.resolve().then(() => out.push('promiseB (queued by the main script)'));
setImmediate(() => { console.log(out.map((s, i) => `${i + 1}. ${s}`).join('\n')); });

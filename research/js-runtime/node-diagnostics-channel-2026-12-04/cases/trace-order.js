// Order of TracingChannel events for tracePromise (resolve and reject), traceSync and traceCallback.
const dc = require('node:diagnostics_channel');
const { AsyncLocalStorage } = require('node:async_hooks');
const tc = dc.tracingChannel('lab.work');
const log = [];
const ev = (kind) => (ctx) => log.push(`${kind}(id=${ctx.id}${'result' in ctx ? ', result=' + ctx.result : ''}${'error' in ctx ? ', error=' + ctx.error.message : ''})`);
tc.subscribe({ start: ev('start'), end: ev('end'), asyncStart: ev('asyncStart'), asyncEnd: ev('asyncEnd'), error: ev('error') });
const als = new AsyncLocalStorage();
tc.start.bindStore(als, (ctx) => ({ traceId: `trace-${ctx.id}` }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const p = tc.tracePromise(async function work() {
    log.push(`  fn body before await, store=${als.getStore()?.traceId}`);
    await sleep(5);
    log.push(`  fn body after await, store=${als.getStore()?.traceId}`);
    return 'value';
  }, { id: 1 });
  log.push('  caller: tracePromise returned');
  await p;
  log.push('  caller: awaited result');
  console.log('tracePromise, resolving:\n' + log.splice(0).join('\n'));

  await tc.tracePromise(async () => { await sleep(1); throw new Error('boom'); }, { id: 2 }).catch(() => log.push('  caller: caught rejection'));
  console.log('tracePromise, rejecting:\n' + log.splice(0).join('\n'));

  tc.traceSync(() => 'sync-value', { id: 3 });
  console.log('traceSync:\n' + log.splice(0).join('\n'));

  await new Promise((resolve) => {
    tc.traceCallback(function (cb) { setTimeout(() => cb(null, 'cb-value'), 1); }, -1, { id: 4 }, null, () => { log.push('  callback runs'); resolve(); });
  });
  console.log('traceCallback:\n' + log.splice(0).join('\n'));

  const notThenable = tc.tracePromise(() => 'plain', { id: 5 });
  await sleep(5);
  console.log(`tracePromise on a non-promise function (returned ${typeof notThenable}):\n` + log.splice(0).join('\n'));
})();

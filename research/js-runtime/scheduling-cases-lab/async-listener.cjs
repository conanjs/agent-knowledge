// An async function "returns" at its first await. Each part between awaits runs in a different operation.
const net = require('node:net'); const fs = require('node:fs'); const { performance } = require('node:perf_hooks');
const loops = () => performance.nodeTiming.uvMetricsInfo.loopCount;
function where() {            // which libuv step is below us on the native stack, and through which Node.js C++ callback
  const f = process.report.getReport().nativeStack.map((x) => x.symbol.replace(/ \[.*$/, '').replace(/\(.*$/, '').trim());
  const phase = f.find((x) => /^uv__io_poll$|^uv__run_timers$|^uv__run_check$/.test(x)) || 'uv_run (pending or closing step)';
  const micro = f.some((x) => /PerformCheckpoint/.test(x)) ? 'as a microtask in the gap' : 'called directly';
  const cpp = f.find((x) => /^node::/.test(x) && !/[Rr]eport|InternalCallbackScope|MakeCallback/.test(x));
  return `${phase}, ${micro}, under ${cpp}`;
}
const log = (s) => console.log(s);
process.on('unhandledRejection', (e) => { log(`  unhandledRejection: ${e.message}`); next(); });
process.on('uncaughtException', (e) => { log(`  uncaughtException: ${e.message}`); });

let next = () => {};
const server = net.createServer((socket) => {
  socket.on('error', (e) => log(`  socket 'error' event: ${e.message}`));
  socket.on('data', async function asyncListener() {
    const l0 = loops();
    log(`  part A (before the first await): loop +0, ${where()}`);
    process.nextTick(() => log('  a nextTick queued in part A runs here: the listener already returned at its first await'));
    await fs.promises.readFile(__filename);
    log(`  part B (after await readFile):   loop +${loops() - l0}, ${where()}`);
    await new Promise((r) => setTimeout(r, 5));
    log(`  part C (after await 5 ms timer): loop +${loops() - l0}, ${where()}`);
    throw new Error('thrown in part C of the async listener');
  });
});
log("--- 1. an async 'data' listener with two awaits, which throws at the end");
server.listen(0, '127.0.0.1', () => {
  const c = net.connect(server.address().port, '127.0.0.1', () => c.write('x')); c.on('error', () => {});
  next = () => {
    next = () => {};
    log("--- 2. the same throw from a plain (not async) listener");
    const { EventEmitter } = require('node:events'); const e = new EventEmitter();
    e.on('x', () => { throw new Error('thrown in a plain listener'); });
    setImmediate(() => { e.emit('x'); });
    setTimeout(() => {
      log('--- 3. an emitter created with { captureRejections: true }');
      const e2 = new EventEmitter({ captureRejections: true });
      e2.on('error', (err) => { log(`  'error' event on the emitter: ${err.message}`); c.destroy(); server.close(); });
      e2.on('x', async () => { await null; throw new Error('thrown after await, captured'); });
      e2.emit('x');
    }, 20);
  };
});

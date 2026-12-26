// Shows: an "operation" = one call from C++ (libuv) into JavaScript.
// After each one, Node drains the next-tick queue, then microtasks.
const fs = require('node:fs');
const net = require('node:net');
const { performance } = require('node:perf_hooks');
const log = (s) => console.log(s);

log('--- 1. two I/O callbacks in one poll phase, each queues a nextTick and a promise');
let n = 0;
for (const name of ['io-A', 'io-B']) {
  fs.readFile(__filename, () => {
    log(`${name} callback (poll)`);
    process.nextTick(() => log(`  ${name} nextTick`));
    Promise.resolve().then(() => log(`  ${name} promise`));
    setImmediate(() => log(`  ${name} immediate (check)`));
    setTimeout(() => log(`  ${name} timeout 0 (timers)`), 0);
    if (++n === 2) setTimeout(part2, 20);
  });
}

function part2() {
  log('--- 2. one loop iteration seen from JavaScript: timers -> poll -> check -> close');
  const server = net.createServer((sock) => {
    sock.on('data', () => {
      log('poll: socket data callback');
      process.nextTick(() => log('  nextTick queued in poll'));
      setImmediate(() => { log('check: setImmediate'); process.nextTick(() => log('  nextTick queued in check')); });
      setTimeout(() => { log('timers: setTimeout 0'); server.close(); }, 0);
      sock.destroy();
    });
    sock.on('close', () => log('close callbacks: socket close'));
  });
  server.listen(0, '127.0.0.1', () => {
    const c = net.connect(server.address().port, '127.0.0.1', () => c.write('x'));
    c.on('close', () => {});
  });
  server.on('close', () => setTimeout(part3, 10));
}

function part3() {
  log('--- 3. the poll phase waits only until the next timer is due');
  const t0 = performance.now();
  setTimeout(() => {
    log(`timer 50 ms ran after ${(performance.now() - t0).toFixed(1)} ms; nothing else was pending, so poll slept`);
    part4();
  }, 50);
}

function part4() {
  log('--- 4. a pending setImmediate makes poll not wait');
  const t0 = performance.now();
  setTimeout(() => log(`timer 50 ms ran after ${(performance.now() - t0).toFixed(1)} ms`), 50);
  let turns = 0;
  const spin = () => { turns++; if (performance.now() - t0 < 50) setImmediate(spin); else log(`loop iterations while waiting: ${turns}`); };
  setImmediate(spin);
}

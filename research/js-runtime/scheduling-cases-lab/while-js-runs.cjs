// While JavaScript runs on the main thread, what goes on elsewhere? The kernel keeps receiving, the thread pool keeps
// working, and everything that needs the main thread waits.
const net = require('node:net'); const crypto = require('node:crypto'); const { spawn } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const block = (ms) => { const t = performance.now(); while (performance.now() - t < ms); };
const log = (s) => console.log(s);

function part1(done) {
  log('--- 1. a client in another process sends 5 chunks of 4 bytes, 10 ms apart, while the server blocks for 150 ms');
  const events = [];
  const server = net.createServer((socket) => {
    socket.once('data', (first) => {                    // first chunk: now block the main thread
      events.push(`${first.length} bytes`);
      const t0 = performance.now(); block(150);
      socket.on('data', (c) => events.push(`${c.length} bytes at ${(performance.now() - t0).toFixed(0)} ms after the block started`));
      socket.on('end', () => { log(`  'data' events on the server: ${events.join(' | ')}`); server.close(); done(); });
    });
  });
  server.listen(0, '127.0.0.1', () => {
    const code = `const c=require('node:net').connect(${server.address().port},'127.0.0.1',()=>{let n=0;const iv=setInterval(()=>{c.write('abcd');if(++n===6){clearInterval(iv);c.end();}},10);});`;
    spawn(process.execPath, ['-e', code], { stdio: 'ignore' });
  });
}
function part2(done) {
  log('--- 2. a thread pool job (crypto.pbkdf2) started just before the main thread blocks');
  const t0 = performance.now();
  crypto.pbkdf2('secret', 'salt', 1_000_000, 64, 'sha512', () => { log(`  pool job callback ran at ${(performance.now() - t0).toFixed(0)} ms`); done(); });
  const tSync = performance.now(); crypto.pbkdf2Sync('secret', 'salt', 1_000_000, 64, 'sha512'); const one = performance.now() - tSync;
  log(`  the same job takes ${one.toFixed(0)} ms when run on the main thread (measured just now, which also blocked it)`);
  block(2 * one);
  log(`  main thread was blocked until ${(performance.now() - t0).toFixed(0)} ms`);
}
function part3(done) {
  log('--- 3. a 10 ms timer, an immediate and a promise callback, queued before a 100 ms block');
  const t0 = performance.now(); const at = () => `${(performance.now() - t0).toFixed(0)} ms`;
  setTimeout(() => { log(`  timer (10 ms) ran at ${at()}`); done(); }, 10);
  setImmediate(() => log(`  immediate ran at ${at()}`));
  Promise.resolve().then(() => log(`  promise callback ran at ${at()}`));
  block(100);
  log(`  block ended at ${at()}`);
}
part1(() => setTimeout(() => part2(() => setTimeout(() => part3(() => {}), 20)), 20));

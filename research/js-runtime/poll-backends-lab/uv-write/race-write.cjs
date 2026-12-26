// Tries to catch, on a TCP socket, a write where uv_try_write takes only a part and the rest is then written
// inside uv_write() itself (so its callback comes from the pending queue). That needs the reader to free space
// between two system calls of the writer, so the reader runs in another process and reads all the time.
// For each size the script makes TRIES writes, one after the other, and counts how each one went:
//   A  finished in uv_try_write: handle.writeBuffer returned a number
//   B  uv_write with bytes left in libuv's queue after the call (waits for "writable")
//   C  uv_write and libuv's queue is 0 right after the call: the rest was written inside uv_write()
// Usage: node race-write.cjs [tries per size] [sizes in KiB, comma-separated]
const net = require('node:net');
const { fork } = require('node:child_process');
const { mark, frames, phase, watchWrites } = require('./stack.cjs');

if (process.argv[2] === 'reader') {
  const c = net.connect(Number(process.argv[3]), '127.0.0.1');
  c.on('data', () => {});
  c.on('end', () => c.end());
} else {
  const TRIES = Number(process.argv[2] || 30);
  const KB = 1024;
  const sizes = (process.argv[3] ? process.argv[3].split(',').map(Number)
    : [16, 64, 128, 192, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192, 16384]).map((k) => k * KB);
  const server = net.createServer((sock) => {
    let last = null;
    watchWrites(sock, (r) => { last = r; });
    const rows = [];
    let si = 0, ti = 0;
    const row = () => (rows[si] ||= { size: sizes[si], A: 0, B: 0, C: 0, phases: {} });
    function next() {
      if (ti === TRIES) { ti = 0; si++; }
      if (si === sizes.length) return finish();
      ti++;
      const buf = Buffer.alloc(sizes[si], 0x61);
      last = null;
      sock.write(buf, () => {
        const kind = !last.usedUvWrite ? 'A' : last.queueAfter > 0 ? 'B' : 'C';
        row()[kind]++;
        if (kind !== 'A') {
          const p = phase(frames()).split(':')[0];
          row().phases[`${kind} ${p}`] = (row().phases[`${kind} ${p}`] || 0) + 1;
          if (kind === 'C') mark(`a write of ${buf.length} bytes finished inside uv_write(); its callback is running now`);
        }
        setTimeout(next, 2); // let the reader empty the kernel's buffers before the next write
      });
    }
    function finish() {
      console.log(`size (KiB) | A try_write took all | B uv_write, bytes left | C uv_write, nothing left | phase of the callback (from the native stack)`);
      for (const r of rows) console.log(`${String(r.size / KB).padStart(10)} | ${String(r.A).padStart(20)} | ${String(r.B).padStart(22)} | ${String(r.C).padStart(24)} | ${JSON.stringify(r.phases)}`);
      sock.end(); server.close();
    }
    next();
  });
  server.listen(0, '127.0.0.1', () => fork(__filename, ['reader', String(server.address().port)]));
}

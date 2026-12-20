// Forces the uv_write path with a remainder: the server writes 64 MiB to a client that does not read for 500 ms.
// Usage:  node big-write.cjs            server and client in one process (default)
//         node big-write.cjs server     only the server (for strace: the client's reads stay out of the trace)
//         node big-write.cjs client     only the client
const net = require('node:net');
const { mark, printStack, watchWrites } = require('./stack.cjs');
const role = process.argv[2] || 'both';
const port = Number(process.argv[3] || 47003);
const SIZE = 64 * 1024 * 1024;
const HOLD_MS = 500;
const t0 = performance.now();
const ms = () => `${(performance.now() - t0).toFixed(1).padStart(7)} ms`;

function startServer() {
  const server = net.createServer((sock) => {
    watchWrites(sock, (r) => mark(`${ms()} server: handle.writeBuffer(${r.bytes} bytes) -> ${r.usedUvWrite
      ? 'a WriteWrap object: uv_write was called, a libuv write request exists'
      : 'a number: finished inside the call (uv_try_write took every byte), no libuv request'}; libuv write queue after the call: ${r.queueAfter} bytes`));
    // 1. A small write, for contrast.
    sock.write(Buffer.from('small'), () => {
      printStack(`${ms()} server: callback of the small write`);
      // 2. The big write.
      const big = Buffer.alloc(SIZE, 0x61);
      const ret = sock.write(big, () => {
        printStack(`${ms()} server: callback of the ${SIZE}-byte write`);
        sock.end();
        server.close();
      });
      mark(`${ms()} server: socket.write(${SIZE} bytes) returned ${ret}; bytes the kernel took so far: ${SIZE - sock._handle.writeQueueSize}`);
    });
  });
  server.listen(port, '127.0.0.1', () => { console.log('listening'); if (role === 'both') startClient(); });
}

function startClient() {
  const c = net.connect(port, '127.0.0.1');
  c.pause(); // do not start reading: the kernel's buffers fill up
  let got = 0;
  c.on('data', (d) => { got += d.length; });
  c.on('connect', () => {
    mark(`${ms()} client: connected, not reading for ${HOLD_MS} ms`);
    setTimeout(() => { mark(`${ms()} client: starts reading now`); c.resume(); }, HOLD_MS);
  });
  c.on('end', () => { mark(`${ms()} client: got ${got} bytes, server closed its side`); c.end(); });
}

if (role !== 'client') startServer(); else startClient();

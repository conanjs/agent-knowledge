// The other write case: a write that finishes inside uv_write() itself, so libuv feeds the pending queue.
// Node.js skips uv_try_write when a handle is sent with the write (StreamBase::Write, send_handle != nullptr):
// child.send(message, handle) on the IPC channel calls uv_write2 directly, and a small message is written
// at once inside that call.
const { fork } = require('node:child_process');
const net = require('node:net');
const { mark, printStack } = require('./stack.cjs');

if (process.argv[2] === 'child') {
  process.on('message', (m, handle) => { if (handle) handle.close(); if (m.last) process.disconnect(); });
} else {
  const child = fork(__filename, ['child']);
  // 1. A message without a handle: uv_try_write is tried first and takes it all.
  child.send({ n: 1 }, () => {
    printStack('callback of child.send(message)');
    const server = net.createServer().listen(0, '127.0.0.1', () => {
      // 2. A message with a handle: no uv_try_write, uv_write2 at once.
      mark('before child.send(message, handle)');
      const ret = child.send({ n: 2, last: true }, server, () => {
        printStack('callback of child.send(message, handle)');
        server.close();
      });
      mark(`child.send(message, handle) returned ${ret}`);
    });
  });
}

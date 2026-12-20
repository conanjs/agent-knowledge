// File descriptors (kernel), libuv handles (C structs), Node.js handle objects (JavaScript) for one TCP server.
// macOS and Linux only: `_handle.fd` is -1 on Windows and `lsof` does not exist there.
const net = require('node:net');
const { execSync } = require('node:child_process');

const lsof = () => execSync(`lsof -a -p ${process.pid} -d 0-999 2>/dev/null | awk 'NR>1 {print $4, $5, $8, $9, $10}'`).toString().trim().split('\n')
  .filter((l) => /KQUEUE|IPv4|eventpoll/.test(l)).map((l) => '   ' + l).join('\n');
const libuv = () => { const by = {}; for (const h of process.report.getReport().libuv) { if (h.type === 'loop') continue; by[h.type] = (by[h.type] || 0) + 1; } return JSON.stringify(by); };

function onData(chunk) {
  const socket = this;
  console.log('--- inside the data listener');
  console.log('JavaScript object Socket._handle:', socket._handle.constructor.name, '| its fd:', socket._handle.fd);
  console.log('Node.js function stored on the handle (onread):', socket._handle.onread.name);
  console.log("my function is in the Socket's own listener list:", socket.listeners('data')[0] === onData);
  console.log('kernel view of this process (lsof: FD, TYPE, …):\n' + lsof());
  console.log('libuv handles by type:', libuv());
  socket.destroy(); server.close();
}

const server = net.createServer((socket) => socket.on('data', onData));
console.log('before listen: server._handle =', server._handle);
server.listen(0, '127.0.0.1', () => {
  console.log('--- after listen');
  console.log('JavaScript object server._handle:', server._handle.constructor.name, '| its fd:', server._handle.fd);
  console.log('Node.js function stored on it (onconnection):', server._handle.onconnection.name);
  console.log('kernel view:\n' + lsof());
  console.log('libuv handles by type, before setTimeout:', libuv());
  const t = setTimeout(() => {}, 1000);
  console.log('libuv handles by type, after setTimeout: ', libuv(), '(no new handle, no new fd: the timer is a JavaScript object)');
  clearTimeout(t);
  const c = net.connect(server.address().port, '127.0.0.1', () => c.write('x'));
  c.on('close', () => {});
});

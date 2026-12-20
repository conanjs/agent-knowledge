// What socket._handle.fd is on this system, and what the diagnostic report says about the same handles.
const net = require('node:net');
console.log(`node ${process.version}, libuv ${process.versions.uv}, ${process.platform}/${process.arch}`);
const count = () => {
  const by = {};
  for (const h of process.report.getReport().libuv) { if (h.type === 'loop') continue; const k = `${h.type}${h.is_active ? ' (active)' : ''}`; by[k] = (by[k] || 0) + 1; }
  return Object.entries(by).map(([k, v]) => `${v} x ${k}`).join(', ');
};
console.log('libuv handles at start:', count());
const server = net.createServer((sock) => {
  console.log('accepted socket._handle.fd =', sock._handle.fd);
  const tcp = process.report.getReport().libuv.filter((h) => h.type === 'tcp');
  console.log('tcp handles in process.report:', JSON.stringify(tcp, null, 1));
  console.log('process.stdin.fd =', process.stdin.fd, ' process.stdout.fd =', process.stdout.fd,
    ' process.stdout._handle.fd =', process.stdout._handle ? process.stdout._handle.fd : '(no _handle)');
  sock.end();
  server.close();
});
server.listen(0, '127.0.0.1', () => {
  console.log('server._handle.fd =', server._handle.fd);
  const c = net.connect(server.address().port, '127.0.0.1', () => console.log('client socket._handle.fd =', c._handle.fd));
  c.resume();
});

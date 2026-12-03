// Node 24 has no network scope: a server and a client on loopback.
const net = require('node:net');
const srv = net.createServer((s) => s.end('hello from server')).listen(0, '127.0.0.1', () => {
  const c = net.connect(srv.address().port, '127.0.0.1');
  c.on('data', (d) => { console.log('client got:', d.toString()); srv.close(); });
  c.on('error', (e) => { console.log('client error:', e.code); srv.close(); });
});
srv.on('error', (e) => console.log('listen error:', e.code));

// Logs the built-in http, net and undici channels for one http.get and one fetch on loopback.
const dc = require('node:diagnostics_channel');
const http = require('node:http');
const t0 = process.hrtime.bigint();
let seq = 0;
const log = (name, extra = '') => console.log(`${String(++seq).padStart(2)} ${name}${extra ? ' ' + extra : ''}`);
const names = ['http.client.request.created', 'http.client.request.start', 'http.client.request.error', 'http.client.response.finish',
  'http.server.request.start', 'http.server.response.created', 'http.server.response.finish',
  'net.client.socket', 'net.server.socket',
  'undici:request:create', 'undici:client:beforeConnect', 'undici:client:connected', 'undici:client:sendHeaders', 'undici:request:headers', 'undici:request:trailers', 'undici:request:error'];
for (const n of names) {
  dc.subscribe(n, (msg) => {
    const keys = Object.keys(msg ?? {}).join(',');
    let extra = `{${keys}}`;
    if (n === 'http.client.response.finish') extra += ` status=${msg.response.statusCode}`;
    if (n === 'http.server.request.start') extra += ` url=${msg.request.url}`;
    if (n === 'undici:request:headers') extra += ` status=${msg.response.statusCode}`;
    if (n === 'undici:request:create') extra += ` path=${msg.request.path}`;
    log(n, extra);
  });
}
const server = http.createServer((req, res) => { log('[app] server handler runs', req.url); res.end('ok'); });
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  console.log('--- http.get');
  await new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: '/via-http-get', agent: false }, (res) => { log('[app] client response callback', String(res.statusCode)); res.resume(); res.on('end', resolve); }));
  console.log('--- fetch');
  const r = await fetch(`http://127.0.0.1:${port}/via-fetch`);
  log('[app] fetch resolved', String(r.status));
  await r.text();
  server.close();
});

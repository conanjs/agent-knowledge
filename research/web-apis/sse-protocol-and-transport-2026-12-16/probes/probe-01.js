const { spawnSync } = require('node:child_process');
if (!process.execArgv.includes('--experimental-eventsource')) {
  // Without the flag, Node.js 24 has no global EventSource: report it, then re-run this file with the flag.
  const r = spawnSync(process.execPath, ['--experimental-eventsource', '--no-warnings', __filename, typeof EventSource], { encoding: 'utf8' });
  process.stdout.write(r.stdout + r.stderr); process.exit(r.status);
}
const http = require('node:http');
const parseBody =
  ': test stream\n\n' +                    // comment only: fires nothing
  'data: first event\nid: 1\n\n' +         // dispatched, last event ID "1"
  'data:second event\nid\n\n' +            // dispatched; "id" with no value resets the ID
  'data: a\r\ndata: b\r\r' +               // CRLF and a lone CR end lines; two data lines join with LF
  'event: ping\ndata: x\n\n' +             // named event: goes to the "ping" listener, not onmessage
  'retry: 60000\n\n' +                     // no data: nothing fired; sets a long reconnection time
  'data: no blank line at the end\n';      // end of stream: discarded, never dispatched
const hits = {};
const server = http.createServer((req, res) => {
  const k = req.url.slice(1);
  (hits[k] ??= []).push(req.headers['last-event-id'] ?? '-');
  if (k === 'parse') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); return res.end(parseBody); }
  if (k === '204') { res.writeHead(204); return res.end(); }
  if (k === '503') { res.writeHead(503, { 'Content-Type': 'text/event-stream' }); return res.end(); }
  if (k === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('data: x\n\n'); }
  // 'drop': the first response ends after one event; the reconnect is answered with 204
  if (hits[k].length === 1) { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); return res.end('retry: 200\nid: 7\ndata: a\n\n'); }
  res.writeHead(204); res.end();
});
const url = (path) => `http://127.0.0.1:${server.address().port}/${path}`;
const parse = () => new Promise((resolve) => {
  const es = new EventSource(url('parse'));
  const seen = [];
  es.onmessage = (e) => seen.push(`${e.data.replace(/\n/g, '\\n')}(id=${e.lastEventId})`);
  es.addEventListener('ping', (e) => seen.push(`ping:${e.data}`));
  es.onerror = () => { resolve(`parse: events=[${seen.join('; ')}], readyState after end of body ${es.readyState}`); es.close(); };
});
const status = (path) => new Promise((resolve) => {
  const es = new EventSource(url(path));
  const states = [];
  es.onerror = () => {
    states.push(es.readyState);
    if (es.readyState === EventSource.CLOSED) setTimeout(() => {
      es.close(); resolve(`${path}: readyState ${states.join('>')}, requests ${hits[path].length}, Last-Event-ID ${hits[path].join('>')}`);
    }, 100); // a short wait shows that no retry follows
  };
});
server.listen(0, '127.0.0.1', async () => {
  const out = await Promise.all([parse(), ...['204', '503', 'html', 'drop'].map(status)]);
  console.log([`without flag: ${process.argv[2]}`, ...out].join(' | '));
  process.exit(0); // exit now: the server would otherwise wait for its open sockets
});

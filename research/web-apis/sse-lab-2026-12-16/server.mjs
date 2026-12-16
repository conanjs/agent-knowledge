// SSE lab server: one Node.js process, port 8790 (plain node:http) and 8791 (Express + compression).
// Every connection is logged to out/server-log.jsonl with a millisecond timestamp, so reconnect delays
// and open-connection counts are read from the server side, not from the browser.
import http from 'node:http';
import fs from 'node:fs';
import express from 'express';
import compression from 'compression';

const log = fs.createWriteStream(new URL('./out/server-log.jsonl', import.meta.url), { flags: 'a' });
const note = (o) => log.write(JSON.stringify({ t: Date.now(), ...o }) + '\n');
const open = new Map(); // path -> count of open responses
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SSE = { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' };

const page = `<!doctype html><meta charset=utf-8><title>sse lab</title><pre id=o></pre><script>
const o = document.getElementById('o'); window.logs = [];
window.say = (...a) => { const l = (performance.now()|0) + ' ' + a.join(' '); logs.push(l); o.textContent += l + '\\n'; };
</script>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname, q = url.searchParams;
  const lastId = req.headers['last-event-id'] ?? null;
  if (p === '/' || p === '/page') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end(page); }
  if (p.startsWith('/sse/')) {
    open.set(p, (open.get(p) || 0) + 1);
    note({ ev: 'open', path: p, query: url.search, lastId, accept: req.headers.accept, open: open.get(p), httpVersion: req.httpVersion });
    res.on('close', () => { open.set(p, open.get(p) - 1); note({ ev: 'close', path: p, open: open.get(p) }); });
  }
  // E1: one event, then the server ends the response. ?retry=<ms> adds a retry field.
  if (p === '/sse/once') {
    const n = Number(lastId ?? 0) + 1;
    res.writeHead(200, SSE);
    if (q.has('retry')) res.write(`retry: ${q.get('retry')}\n\n`);
    res.write(`id: ${n}\ndata: event ${n}\n\n`);
    return setTimeout(() => res.end(), 50);
  }
  // E2: held open forever (per-host connection limit).
  if (p === '/sse/hold') { res.writeHead(200, SSE); return res.write(': open\n\n'); }
  // E5: responses that should end reconnection for good, and one that should not.
  if (p === '/sse/status') { const code = Number(q.get('code')); res.writeHead(code, code === 200 ? SSE : {}); return res.end(); }
  if (p === '/sse/wrongtype') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('data: x\n\n'); }
  if (p === '/sse/unterminated') { res.writeHead(200, SSE); res.write('retry: 60000\n\ndata: complete\n\ndata: no blank line'); return setTimeout(() => res.end(), 50); }
  // E3/E4: five events one second apart, optional X-Accel-Buffering: no; ?silent=<ms> sends nothing for that long,
  // ?heartbeat=<ms> sends a comment line at that interval while silent.
  if (p === '/sse/tick') {
    const h = { ...SSE }; if (q.get('accel') === 'no') h['X-Accel-Buffering'] = 'no';
    res.writeHead(200, h);
    const silent = Number(q.get('silent') || 0), hb = Number(q.get('heartbeat') || 0);
    if (silent) {
      if (q.has('prime')) res.write(': open\n\n'); // sends the headers and one comment at once
      const timer = hb ? setInterval(() => res.write(': hb\n\n'), hb) : null;
      await sleep(silent); if (timer) clearInterval(timer);
      res.write('data: after silence\n\n'); return res.end();
    }
    for (let i = 1; i <= 5; i++) { res.write(`id: ${i}\ndata: tick ${i}\n\n`); await sleep(1000); }
    return res.end();
  }
  res.writeHead(404); res.end();
});
server.listen(8790, () => console.log('plain on 8790'));

// E4: Express with the compression middleware in front of the same five ticks.
const app = express();
app.use(compression());
app.get('/sse/tick', async (req, res) => {
  res.set(SSE); res.flushHeaders?.();
  for (let i = 1; i <= 5; i++) {
    res.write(`id: ${i}\ndata: tick ${i}\n\n`);
    if (req.query.flush === '1') res.flush();
    await sleep(1000);
  }
  res.end();
});
app.listen(8791, () => console.log('express+compression on 8791'));

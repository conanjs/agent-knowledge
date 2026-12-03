// server.mjs: the download-server lab's data server. Always run with Node.js 24.22.1, as a SEPARATE process from the measured
// client (same container, loopback only), so none of its work lands on the client's event loop.
//   GET /bytes?n=<bytes>&rate=<bytes per second, 0 = unlimited>   n bytes of incompressible data (one 1 MiB random block, repeated)
//   GET /json?rate=…                                              data/payload.json (application/json)
//   GET /gz?rate=…                                                data/payload.json.gz with Content-Encoding: gzip
// Plain HTTP and HTTPS (certs/cert.pem, certs/key.pem) listen on ephemeral ports of 127.0.0.1; the ports are written to
// $DLS_DIR/ports.json. Every response has a Content-Length. Writes respect backpressure (wait for 'drain').
// The rate limit sends what is due every 10 ms, which models a link of that speed (about 50 MB/s in the lab).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { once } from 'node:events';

const DIR = process.env.DLS_DIR || '/tmp';
const LAB = process.env.DLS_LAB || '/lab';
const DATA = `${LAB}/download-server/data`;
const BLOCK = crypto.randomBytes(1 << 20);
const json = fs.existsSync(`${DATA}/payload.json`) ? fs.readFileSync(`${DATA}/payload.json`) : null;
const gz = fs.existsSync(`${DATA}/payload.json.gz`) ? fs.readFileSync(`${DATA}/payload.json.gz`) : null;
const CH = 256 * 1024;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** source(off, max) returns a Buffer of at most `max` bytes starting at byte `off` of the body. */
async function send(res, total, source, rate) {
  let off = 0; let closed = false;
  res.on('close', () => { closed = true; });
  const writeUpTo = async (due) => {
    while (off < due && !closed) {
      const chunk = source(off, Math.min(CH, due - off));
      off += chunk.length;
      if (!res.write(chunk)) {
        await new Promise((resolve) => {
          const done = () => { res.off('drain', done); res.off('close', done); resolve(); };
          res.on('drain', done); res.on('close', done);
        });
      }
    }
  };
  if (!rate) await writeUpTo(total);
  else {
    const t0 = performance.now(); const tickMs = 10;
    while (off < total && !closed) {
      const due = Math.min(total, Math.floor(((performance.now() - t0) / 1000) * rate) + Math.round((rate * tickMs) / 1000));
      await writeUpTo(due);
      await sleep(tickMs);
    }
  }
  if (!closed) res.end();
}

function handler(req, res) {
  const u = new URL(req.url, 'http://x');
  const rate = Number(u.searchParams.get('rate') || 0);
  if (u.pathname === '/bytes') {
    const n = Number(u.searchParams.get('n') || 0);
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': n });
    return send(res, n, (off, max) => { const s = off % BLOCK.length; return BLOCK.subarray(s, s + Math.min(max, BLOCK.length - s)); }, rate);
  }
  const body = u.pathname === '/json' ? json : u.pathname === '/gz' ? gz : null;
  if (!body) { res.writeHead(404); return res.end(); }
  const h = { 'content-type': 'application/json', 'content-length': body.length };
  if (u.pathname === '/gz') h['content-encoding'] = 'gzip';
  res.writeHead(200, h);
  return send(res, body.length, (off, max) => body.subarray(off, off + max), rate);
}

const tls = { key: fs.readFileSync(`${LAB}/certs/key.pem`), cert: fs.readFileSync(`${LAB}/certs/cert.pem`) };
// Ports: ephemeral by default; netem-case.sh sets DLS_HTTP_PORT/DLS_HTTPS_PORT so that a tc filter can delay only this traffic.
const s1 = http.createServer(handler).listen(Number(process.env.DLS_HTTP_PORT || 0), '127.0.0.1');
const s2 = https.createServer(tls, handler).listen(Number(process.env.DLS_HTTPS_PORT || 0), '127.0.0.1');
await Promise.all([once(s1, 'listening'), once(s2, 'listening')]);
fs.writeFileSync(`${DIR}/ports.tmp`, JSON.stringify({ http: s1.address().port, https: s2.address().port }));
fs.renameSync(`${DIR}/ports.tmp`, `${DIR}/ports.json`);

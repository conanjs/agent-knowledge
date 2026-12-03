// pinger.mjs: the "other user" of the measured client. Always run with Node.js 24.22.1 as a SEPARATE process.
// It waits for $DLS_DIR/client.port, then sends GET /ping to the client's cheap endpoint, one request at a time over one
// keep-alive connection, starting a new one every DLS_PING_MS (default 10 ms) or as soon as the previous answer arrives if
// that took longer. The latency of each request is how long a cheap request waits while the client downloads.
// Each answer carries the client's phase (idle, download, tail, end); 'end' stops the pinger. Latencies are summarized per
// phase of the SEND time (see below).
// Output: one JSON line {kind:'pinger', phases:{…}, slow:[…]}; `slow` lists requests of 15 ms or more with their epoch time.
import http from 'node:http';
import fs from 'node:fs';

const DIR = process.env.DLS_DIR || '/tmp';
const INTERVAL = Number(process.env.DLS_PING_MS || 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r2 = (x) => Math.round(x * 100) / 100;

let port = null;
for (let t = 0; t < 3000 && port === null; t++) {
  try { port = Number(fs.readFileSync(`${DIR}/client.port`, 'utf8')); } catch { await sleep(20); }
}
if (!port) { console.log(JSON.stringify({ kind: 'pinger', error: 'no client.port' })); process.exit(0); }

const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
const ping = () => new Promise((resolve, reject) => {
  const req = http.get({ host: '127.0.0.1', port, path: '/ping', agent }, (res) => {
    let body = ''; res.setEncoding('utf8');
    res.on('data', (d) => { body += d; });
    res.on('end', () => { try { resolve(JSON.parse(body).phase); } catch (e) { reject(e); } });
  });
  req.on('error', reject);
});

const rec = []; let phase = null;
while (phase !== 'end') {
  const t = performance.now(); const at = Date.now();
  try { phase = await ping(); } catch { break; }
  const lat = performance.now() - t;
  rec.push({ at, lat, phase });
  const wait = INTERVAL - lat;
  if (wait > 0) await sleep(wait);
}
agent.destroy();

const summary = (xs) => {
  const s = xs.map((r) => r.lat).sort((a, b) => a - b);
  const p = (q) => (s.length ? r2(s[Math.min(s.length - 1, Math.max(0, Math.ceil((q / 100) * s.length) - 1))]) : null);
  return { n: s.length, p50: p(50), p90: p(90), p99: p(99), max: s.length ? r2(s[s.length - 1]) : null };
};
// The first 5 requests are warm-up (connection setup, first compilation of the request path on both sides): left out.
// Each request is classified by the time it was SENT, against the client's download window ($DLS_DIR/window.json): a request
// sent during the download that waited 400 ms counts as a download-phase latency of 400 ms. Without the window file, the
// phase the client answered with is used.
let win = null; try { win = JSON.parse(fs.readFileSync(`${DIR}/window.json`, 'utf8')); } catch { /* no window */ }
const kept = rec.slice(5).map((r) => ({ ...r, phase: win ? (r.at < win.startEpoch ? 'idle' : r.at <= win.endEpoch ? 'download' : 'tail') : r.phase }));
const phases = {};
for (const ph of ['idle', 'download', 'tail']) phases[ph] = summary(kept.filter((r) => r.phase === ph));
const slow = kept.filter((r) => r.lat >= 15).slice(0, 100).map((r) => ({ at: r.at, latMs: r2(r.lat), phase: r.phase }));
console.log(JSON.stringify({ kind: 'pinger', intervalMs: INTERVAL, phases, slow }));

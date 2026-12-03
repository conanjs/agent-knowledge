// routes.mjs (area download-browser): extra routes for tools/browser-run.mjs (--routes=) and download-browser/trace-run.mjs.
// It runs in the runner's Node.js process, never in the page: serving bytes costs the page's main thread nothing.
//
//   GET /dl/case                 the case of this run, from the DLB_CASE environment variable (JSON), so one page script
//                                serves every variant.
//   GET /dl/bytes?size=&rate=&gzip=&id=   `size` bytes of pseudo-random data (incompressible), or with gzip=1 a precomputed
//                                gzip body of compressible text whose decoded size is `size`. rate = bytes per second (0 = as fast
//                                as the socket takes it).
//   GET /dl/json?size=&rate=&gzip=&id=    a JSON array of small objects, about `size` bytes long.
//   GET /dl/stats?id=            what the server did for request `id`: bytes written, ms from the first write to 'finish'
//                                (the last byte handed to the kernel), MB/s, number of write() calls, writes that hit backpressure,
//                                and a timeline [ms, bytes] sampled every 50 ms (shows whether the transfer kept flowing).
// Large bodies are built once at module load (before the browser starts), from DLB_CASE, so building them is never timed.
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const CASE = JSON.parse(process.env.DLB_CASE || '{}');
export const parseSize = (s) => {
  const m = /^(\d+(?:\.\d+)?)([KMG]?)$/i.exec(String(s ?? '0'));
  if (!m) return Number(s) || 0;
  return Math.round(Number(m[1]) * { '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 }[m[2].toUpperCase()]);
};

// 1 MiB of random bytes, repeated: incompressible, cheap to serve. body=text serves 1 MiB of ASCII text (hex lines) repeated,
// so that text() decodes valid one-byte UTF-8 (random bytes would decode to U+FFFD and a two-byte string).
const RANDOM_BLOCK = crypto.randomBytes(1 << 20);
// Text of random hex digits in 64-byte lines (xorshift32, so gzip cannot find repeats): gzip makes it about 1.8 times
// smaller, like other text that is not repetitive. (Before 2026-12-03 00:35 an LCG generator was used whose digits repeated
// in patterns; gzip made 256 MiB of it 19.9 MB, 13.5 times smaller: prelim/ gzip runs before that time.)
function textBody(size) {
  const b = Buffer.allocUnsafe(size); let x = 2463534242; const hex = '0123456789abcdef';
  for (let i = 0; i < size; i++) { if (i % 64 === 63) { b[i] = 10; continue; } x ^= x << 13; x ^= x >>> 17; x ^= x << 5; b[i] = hex.charCodeAt((x >>> 0) & 15); }
  return b;
}
const TEXT_BLOCK = textBody(1 << 20);
function jsonBody(size) {
  const parts = []; let n = 0; let len = 1; let i = 0;
  while (len < size - 200) {
    const s = `{"id":${i},"name":"item-${String(i).padStart(7, '0')}","group":"g${i % 97}","value":${((i * 7919) % 100000) / 100000},"ok":${i % 3 === 0},"tags":["a${i % 5}","b${i % 11}"]}`;
    parts.push(s); len += s.length + 1; i++; n++;
  }
  return { buf: Buffer.from('[' + parts.join(',') + ']'), items: n };
}

const prebuilt = new Map();   // key "kind:size:gzip" -> { body: Buffer, encoded: Buffer|null, items }
function build(kind, size, gzip) {
  const key = `${kind}:${size}:${gzip ? 1 : 0}`;
  if (prebuilt.has(key)) return prebuilt.get(key);
  const t0 = performance.now(); let body = null; let items = null;
  if (kind === 'json') ({ buf: body, items } = jsonBody(size));
  else if (gzip) body = textBody(size);
  const encoded = gzip ? zlib.gzipSync(body, { level: 1 }) : null;   // level 1: fast to build; decoding cost barely depends on the level
  const v = { body, encoded, items, buildMs: Math.round(performance.now() - t0) };
  prebuilt.set(key, v);
  return v;
}
// Build what this run's case needs now, before the browser starts.
if (CASE.variant) {
  const kind = /json/.test(CASE.variant) ? 'json' : 'bytes';
  const gz = /gzip/.test(CASE.extra || '');
  if (kind === 'json' || gz) build(kind, parseSize(CASE.size), gz);
}

const stats = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function serve(res, total, source, rate, st) {
  // source(offset, length) -> Buffer slice to send
  const CH = rate > 0 ? 64 * 1024 : 1 << 20;
  const t0 = performance.now(); let sent = 0;
  st.tFirstWrite = t0; st.timeline = []; st.lastSample = -1e9;
  while (sent < total) {
    if (rate > 0) {
      const allowed = Math.min(total, Math.floor(((performance.now() - t0) / 1000) * rate) + CH);
      if (allowed <= sent) { await sleep(2); continue; }
    }
    const n = Math.min(CH, total - sent);
    const ok = res.write(source(sent, n)); st.writes++; sent += n; st.bytes = sent;
    const tw = performance.now() - t0;   // progress timeline: one [ms since the first write, bytes handed to the socket] per 50 ms
    if (tw - st.lastSample >= 50) { st.timeline.push([Math.round(tw), sent]); st.lastSample = tw; }
    if (!ok) { st.backpressured++; await new Promise((r) => res.once('drain', r)); }
    if (res.destroyed) break;
  }
  await new Promise((r) => res.end(r));
  st.tFinish = performance.now();
  st.ms = Math.round((st.tFinish - t0) * 10) / 10; st.timeline.push([Math.round(st.tFinish - t0), sent]);
  st.MBps = Math.round((sent / 1e6) / ((st.tFinish - t0) / 1000));
}

export async function handle(req, res, url) {
  const p = url.pathname;
  if (p === '/dl/case') {
    res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify({ ...CASE, sizeBytes: parseSize(CASE.size) })); return true;
  }
  if (p === '/dl/wait') {   // trace-run.mjs --download-dir: answers when the browser reports the download completed (or after 50 s)
    res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store');
    const id = url.searchParams.get('id'); const t0 = performance.now();
    // ff-run.mjs cannot tell the page's id from a file in the folder: it marks its one download as "*"
    while (!globalThis.__dlbDone?.has(id) && !globalThis.__dlbDone?.has('*') && performance.now() - t0 < 50000) await sleep(5);
    res.end(JSON.stringify(globalThis.__dlbDone?.get(id) || globalThis.__dlbDone?.get('*') || { state: 'timeout' })); return true;
  }
  if (p === '/dl/stats') {
    res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store');
    const st = stats.get(url.searchParams.get('id')) || null;
    res.end(JSON.stringify(st)); return true;
  }
  if (p === '/dl/bytes' || p === '/dl/json') {
    const kind = p === '/dl/json' ? 'json' : 'bytes';
    const size = parseSize(url.searchParams.get('size'));
    const rate = Number(url.searchParams.get('rate') || 0);
    const gzip = url.searchParams.get('gzip') === '1';
    const id = url.searchParams.get('id') || String(Date.now());
    const st = { id, kind, size, rate, gzip, bytes: 0, writes: 0, backpressured: 0, tRequest: performance.now() };
    stats.set(id, st);
    // nostore=1: "Cache-Control: no-store" (then Chrome's fetch skips its BufferingBytesConsumer, fetch_manager.cc);
    // default: "no-cache", which a cacheable download would also allow (the page's request uses cache: 'no-store' either way)
    res.setHeader('cache-control', url.searchParams.get('nostore') === '1' ? 'no-store' : 'no-cache');
    res.setHeader('content-type', kind === 'json' ? 'application/json' : (gzip || url.searchParams.get('body') === 'text' ? 'text/plain' : 'application/octet-stream'));
    if (url.searchParams.get('attach') === '1') res.setHeader('content-disposition', 'attachment; filename="dlb.bin"');
    let total; let source;
    if (kind === 'json' || gzip) {
      const b = build(kind, size, gzip);
      const data = gzip ? b.encoded : b.body;
      if (gzip) res.setHeader('content-encoding', 'gzip');
      total = data.length; source = (o, n) => data.subarray(o, o + n);
      st.decodedBytes = b.body.length; st.items = b.items; st.buildMs = b.buildMs;
    } else {
      total = size; const B = url.searchParams.get('body') === 'text' ? TEXT_BLOCK : RANDOM_BLOCK;
      source = (o, n) => { const s = o % B.length; return s + n <= B.length ? B.subarray(s, s + n) : Buffer.concat([B.subarray(s), B.subarray(0, n - (B.length - s))]); };
    }
    st.encodedBytes = total;
    res.setHeader('content-length', String(total));
    res.socket?.setNoDelay(true);
    serve(res, total, source, rate, st).catch((e) => { st.error = String(e); });
    return true;
  }
  return false;
}

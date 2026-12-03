// client.mjs: the measured process of the download-server lab. Runs unchanged in Node.js, Bun and Deno.
// It downloads from server.mjs (another process) and measures ITS OWN main thread while doing so:
//   - the probe heartbeat (lib/probe.mjs, 1 ms): max and p99 gap, long spans with start times
//   - ELU (event-loop utilization) and perf_hooks.monitorEventLoopDelay, where the runtime has them
//   - garbage-collection entries (PerformanceObserver 'gc'), where the runtime has them
//   - peak rss / heapUsed / external / arrayBuffers (sampled every 20 ms), process.cpuUsage()
//   - CPU time per OS thread from /proc/self/task/*/stat (Linux): which thread did the work
//   - throughput, chunk count and mean chunk size (where JavaScript sees chunks)
// It also serves a cheap endpoint GET /ping (answer: {"phase": …}) that pinger.mjs calls every 10 ms from outside.
// Usage: <runtime> client.mjs variant=<name> [scheme=http|https] [size=256m|1g|<bytes>] [rate=<bytes/s>|50m] [long=20]
// The probe is flushed with one timer turn after the download (see "Flush" below); a second heartbeat covers a 300 ms tail
// after the download (garbage collection of the body, for example).
// Output: one JSON line {kind:'result', …}. Started by run-case.sh, which also starts server.mjs and pinger.mjs.
// WINDOWS COPY (tracker T-168, 2026-12-03) of download-server/client.mjs, used for the native Windows runs (started by
// windows/tools/run-case.mjs) and for the WSL2 container runs (started by download-server/run-case.sh). Changes: the import
// paths (lib/probe.mjs, download-server/worker.mjs), and one added field, `threadCpu`: the main thread's own CPU time from
// process.threadCpuUsage() (Node.js, Bun and Deno have it) next to the whole process's CPU time, so the main / other-threads
// split exists on native Windows too, where /proc/self/task (the `threads` field) does not. 2026-12-03 (T-168, the rest): http-file
// writes its file to %TEMP% on native Windows (DL_FILE).
import { startHeartbeat, busyWait, runtimeInfo, emit, yieldToLoop } from '../../lib/probe.mjs';
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import process from 'node:process';
import { createHash } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { Worker } from 'node:worker_threads';

// Windows copy: http-file writes to %TEMP% on native Windows (/tmp would be <drive>:\tmp, which does not exist); /tmp in containers
const DL_FILE = process.platform === 'win32' ? process.env.TEMP + '/dls-download.bin' : '/tmp/dls-download.bin';
const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.includes('=')).map((a) => a.split('=')));
const parseSize = (s) => { const m = /^(\d+(?:\.\d+)?)([kmg]?)$/i.exec(String(s)); if (!m) return Number(s); return Math.round(Number(m[1]) * { '': 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3 }[m[2].toLowerCase()]); };
const parseRate = (s) => { const m = /^(\d+(?:\.\d+)?)([km]?)$/i.exec(String(s || 0)); return m ? Number(m[1]) * { '': 1, k: 1e3, m: 1e6 }[m[2].toLowerCase()] : 0; };
const VARIANT = args.variant || 'fetch-reader';
const SCHEME = args.scheme || 'http';
const SIZE = parseSize(args.size || '256m');
const RATE = parseRate(args.rate);
const LONG = Number(args.long || (VARIANT === 'calib' ? 4 : 20));
const DIR = process.env.DLS_DIR || '/tmp';
const LAB = process.env.DLS_LAB || '/lab';
const CA = fs.readFileSync(`${LAB}/certs/cert.pem`);
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const info = runtimeInfo();

// ---- cheap endpoint ---------------------------------------------------------------------------------------------------
let phase = 'idle'; let firstPing; const pinged = new Promise((r) => { firstPing = r; });
const cheap = http.createServer((req, res) => {
  const body = JSON.stringify({ phase });
  res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
  res.end(body); firstPing();
});
await new Promise((r) => cheap.listen(0, '127.0.0.1', r));
fs.writeFileSync(`${DIR}/client.port.tmp`, String(cheap.address().port));
fs.renameSync(`${DIR}/client.port.tmp`, `${DIR}/client.port`);
const ports = JSON.parse(fs.readFileSync(`${DIR}/ports.json`, 'utf8'));
await Promise.race([pinged, sleep(10000)]);

// ---- measurement helpers -----------------------------------------------------------------------------------------------
let ph = null; try { ph = await import('node:perf_hooks'); } catch { /* not available */ }
const eluFn = ph?.performance?.eventLoopUtilization ? ph.performance.eventLoopUtilization.bind(ph.performance)
  : globalThis.performance?.eventLoopUtilization ? globalThis.performance.eventLoopUtilization.bind(globalThis.performance) : null;

/** CPU time per OS thread (Linux /proc), in clock ticks of 10 ms. */
function threadTicks() {
  try {
    const out = new Map();
    for (const tid of fs.readdirSync('/proc/self/task')) {
      try {
        const st = fs.readFileSync(`/proc/self/task/${tid}/stat`, 'utf8');
        const name = st.slice(st.indexOf('(') + 1, st.lastIndexOf(')'));
        const f = st.slice(st.lastIndexOf(')') + 2).split(' ');
        out.set(tid, { name, ticks: Number(f[11]) + Number(f[12]) });
      } catch { /* thread ended */ }
    }
    return out;
  } catch { return null; }
}
function threadDelta(before, after) {
  if (!before || !after) return null;
  const pid = String(process.pid); const byName = {};
  let mainMs = 0; let otherMs = 0;
  for (const [tid, a] of after) {
    const ms = (a.ticks - (before.get(tid)?.ticks ?? 0)) * 10;
    if (tid === pid) { mainMs += ms; continue; }
    otherMs += ms;
    if (ms > 0) byName[a.name] = (byName[a.name] || 0) + ms;
  }
  return { mainThreadMs: mainMs, otherThreadsMs: otherMs, byName };
}
function memSampler() {
  const peak = { rss: 0, heapUsed: 0, external: 0, arrayBuffers: 0 };
  const take = () => { const m = process.memoryUsage(); for (const k of Object.keys(peak)) if (m[k] > peak[k]) peak[k] = m[k]; };
  take(); const t = setInterval(take, 20);
  return { stop() { clearInterval(t); take(); const mb = {}; for (const k of Object.keys(peak)) mb[k + 'MB'] = r2(peak[k] / 2 ** 20); return mb; } };
}
function gcObserver(t0) {
  const s = { count: 0, totalMs: 0, maxMs: 0, byKind: {}, long: [] };
  const add = (e) => {
    const kind = e.detail?.kind ?? e.kind; s.count++; s.totalMs += e.duration; if (e.duration > s.maxMs) s.maxMs = e.duration;
    const k = (s.byKind[kind] ??= { n: 0, ms: 0 }); k.n++; k.ms += e.duration;
    if (e.duration >= 5 && s.long.length < 50) s.long.push({ kind, atMs: r2(e.startTime - t0), ms: r2(e.duration) });
  };
  try {
    const obs = new ph.PerformanceObserver((list) => list.getEntries().forEach(add));
    obs.observe({ entryTypes: ['gc'] });
    return { async stop() { await yieldToLoop(); (obs.takeRecords?.() || []).forEach(add); obs.disconnect(); s.totalMs = r2(s.totalMs); s.maxMs = r2(s.maxMs); for (const k of Object.values(s.byKind)) k.ms = r2(k.ms); return s; } };
  } catch (e) { return { async stop() { return { unavailable: String(e?.message || e) }; } }; }
}
function delayHistogram() {
  try {
    const h = ph.monitorEventLoopDelay({ resolution: 10 }); h.enable();
    return { stop() { h.disable(); const ms = (x) => r2(Number(x) / 1e6); return { resolutionMs: 10, min: ms(h.min), mean: ms(h.mean), p50: ms(h.percentile(50)), p99: ms(h.percentile(99)), max: ms(h.max), count: h.count }; } };
  } catch (e) { return { stop() { return { unavailable: String(e?.message || e) }; } }; }
}

// ---- variants -------------------------------------------------------------------------------------------------------------
const url = (path) => `${SCHEME}://127.0.0.1:${SCHEME === 'https' ? ports.https : ports.http}${path}`;
const bytesPath = () => `/bytes?n=${SIZE}&rate=${RATE}`;
const rateQ = () => `?rate=${RATE}`;
const httpGet = (u) => new Promise((resolve, reject) => {
  const req = (u.startsWith('https') ? https : http).get(u, { ca: CA, agent: false }, resolve);
  req.on('error', reject);
});
const ended = (res) => new Promise((resolve, reject) => { res.on('end', resolve); res.on('error', reject); });
async function readAll(body) {
  const reader = body.getReader(); let bytes = 0; let chunks = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; bytes += value.byteLength; chunks++; }
  return { bytes, chunks };
}
function startWorker(task) {
  const w = new Worker(new URL('../../download-server/worker.mjs', import.meta.url), { workerData: { task, url: task === 'ab' ? url(bytesPath()) : url('/json' + rateQ()) } });
  const msg = new Promise((resolve, reject) => { w.once('message', resolve); w.once('error', reject); });
  return { w, msg };
}

const variants = {
  async 'http-discard'(mark) {
    const res = await httpGet(url(bytesPath())); mark('headers');
    let bytes = 0; let chunks = 0; res.on('data', (c) => { bytes += c.length; chunks++; });
    await ended(res); return { bytes, chunks, cipher: res.socket?.getCipher?.()?.name };
  },
  async 'http-file'(mark) {
    const res = await httpGet(url(bytesPath())); mark('headers');
    let chunks = 0; res.on('data', () => { chunks++; });
    await pipeline(res, fs.createWriteStream(DL_FILE));
    const bytes = fs.statSync(DL_FILE).size; fs.unlinkSync(DL_FILE);
    return { bytes, chunks };
  },
  async 'http-concat'(mark) {
    const res = await httpGet(url(bytesPath())); mark('headers');
    const parts = []; res.on('data', (c) => parts.push(c)); await ended(res);
    mark('last-chunk'); const t = performance.now(); const buf = Buffer.concat(parts); const concatMs = performance.now() - t; mark('concat-done');
    return { bytes: buf.length, chunks: parts.length, concatMs: r2(concatMs) };
  },
  async 'http-sha256'(mark) {
    const res = await httpGet(url(bytesPath())); mark('headers');
    const h = createHash('sha256'); let bytes = 0; let chunks = 0;
    res.on('data', (c) => { h.update(c); bytes += c.length; chunks++; });
    await ended(res); return { bytes, chunks, sha256: h.digest('hex').slice(0, 16) };
  },
  async 'fetch-ab'(mark) {
    const r = await fetch(url(bytesPath())); mark('headers');
    const ab = await r.arrayBuffer(); mark('body-done'); return { bytes: ab.byteLength };
  },
  async 'fetch-reader'(mark) {
    const r = await fetch(url(bytesPath())); mark('headers'); return readAll(r.body);
  },
  async 'fetch-text'(mark) { // text() of a real text body (the 100 MB JSON file, ASCII)
    const r = await fetch(url('/json' + rateQ())); mark('headers');
    const s = await r.text(); mark('body-done'); return { bytes: Number(r.headers.get('content-length')), chars: s.length };
  },
  async 'fetch-text-binary'(mark) { // edge case: text() of random bytes (invalid UTF-8: every bad byte becomes U+FFFD)
    const r = await fetch(url(bytesPath())); mark('headers');
    const s = await r.text(); mark('body-done'); return { bytes: Number(r.headers.get('content-length')), chars: s.length };
  },
  async 'fetch-json'(mark) {
    const r = await fetch(url('/json' + rateQ())); mark('headers');
    const o = await r.json(); mark('body-done'); return { bytes: Number(r.headers.get('content-length')), records: o.length };
  },
  async 'fetch-json-split'(mark) { // same download, but the parse is timed on its own: text() first, then JSON.parse
    const r = await fetch(url('/json' + rateQ())); mark('headers');
    const s = await r.text(); mark('text-done'); const t = performance.now(); const o = JSON.parse(s); const parseMs = performance.now() - t; mark('parse-done');
    return { bytes: Number(r.headers.get('content-length')), records: o.length, parseMs: r2(parseMs) };
  },
  async 'fetch-gz-reader'(mark) {
    const r = await fetch(url('/gz' + rateQ())); mark('headers');
    const out = await readAll(r.body); return { ...out, encodedBytes: Number(r.headers.get('content-length')) };
  },
  async 'worker-ab'(mark) {
    const { w, msg } = startWorker('ab'); const m = await msg; mark('message');
    return { bytes: m.ab.byteLength, transferred: true, worker: w };
  },
  async 'worker-json-clone'(mark) {
    const { w, msg } = startWorker('json-clone'); const t = performance.now(); const m = await msg; mark('message');
    return { bytes: m.bytes, records: m.obj.length, worker: w, sinceStartMs: r2(performance.now() - t) };
  },
  async 'worker-json-summary'(mark) {
    const { w, msg } = startWorker('json-summary'); const m = await msg; mark('message');
    return { bytes: m.bytes, records: m.records, worker: w };
  },
  async calib(mark) { // known truth: busy-wait blocks of 5, 20, 50, 100 and 250 ms, 300 ms apart
    const blocks = [5, 20, 50, 100, 250]; const at = [];
    for (const ms of blocks) { await sleep(300); mark(`block-${ms}`); at.push({ ms, epoch: Date.now() }); busyWait(ms); }
    await sleep(300); return { bytes: 0, blocks: at };
  },
};

// ---- one run ----------------------------------------------------------------------------------------------------------------
const run = variants[VARIANT];
if (!run) { emit({ kind: 'result', error: `unknown variant ${VARIANT}` }); process.exit(2); }

const idleHb = startHeartbeat({ intervalMs: 1, longGapMs: LONG }); await sleep(500); const idle = idleHb.stop();

const thrCpu = typeof process.threadCpuUsage === 'function' ? () => process.threadCpuUsage() : null;   // Windows copy
const thBefore = threadTicks(); const cpu0 = process.cpuUsage(); const thr0 = thrCpu ? thrCpu() : null;
const elu0 = eluFn ? eluFn() : null; const hist = delayHistogram(); const t0 = performance.now(); const gc = gcObserver(t0); const mem = memSampler();
phase = 'download'; const startEpoch = Date.now();
const hb = startHeartbeat({ intervalMs: 1, longGapMs: LONG });
let out; let error = null;
try { out = await run((label) => hb.mark(label)); } catch (e) { error = String(e?.stack || e); out = {}; }
const ms = performance.now() - t0; const endEpoch = Date.now();
fs.writeFileSync(`${DIR}/window.json`, JSON.stringify({ startEpoch, endEpoch }));
// Flush: the heartbeat records a gap only when its next tick runs. A block that ends right here (the final copy, decode or
// parse of the body, or deserializing a worker's message) would be lost if the probe were stopped now; one timer turn lets
// the overdue tick (and the delay histogram's timer) record it first.
await new Promise((r) => setTimeout(r, 2));
const probe = hb.stop();
const elu = elu0 && eluFn ? eluFn(elu0) : null;
const thr1 = thrCpu ? thrCpu() : null;
const cpu = process.cpuUsage(cpu0); const threads = threadDelta(thBefore, threadTicks());
const procCpuMs = (cpu.user + cpu.system) / 1000;
const mainCpuMs = thr0 && thr1 ? (thr1.user - thr0.user + thr1.system - thr0.system) / 1000 : null;
const threadCpu = mainCpuMs === null ? { unavailable: true }
  : { source: 'process.threadCpuUsage() vs process.cpuUsage()', mainThreadCpuMs: r2(mainCpuMs), processCpuMs: r2(procCpuMs), otherThreadsCpuMs: r2(procCpuMs - mainCpuMs) };
const delay = hist.stop(); const memory = mem.stop(); const gcs = await gc.stop();
if (out.worker) { await out.worker.terminate(); delete out.worker; }
phase = 'tail'; const tailHb = startHeartbeat({ intervalMs: 1, longGapMs: LONG }); await sleep(300); const tail = tailHb.stop(); phase = 'end'; await sleep(60);

emit({
  kind: 'result', variant: VARIANT, scheme: SCHEME, size: SIZE, rate: RATE, runtime: info, error,
  download: { ...out, ms: r2(ms), MBps: out.bytes ? r2(out.bytes / 1e6 / (ms / 1000)) : null, meanChunkKiB: out.chunks ? r2(out.bytes / out.chunks / 1024) : null, startEpoch, endEpoch, startPerf: r2(t0), endPerf: r2(t0 + ms) },
  probe, idleProbe: { gapP50: idle.gapP50, gapP99: idle.gapP99, gapMax: idle.gapMax },
  tailProbe: { gapP99: tail.gapP99, gapMax: tail.gapMax, longSpans: tail.longSpans },
  elu: elu ? { utilization: r2(elu.utilization * 1000) / 1000, activeMs: r2(elu.active), idleMs: r2(elu.idle) } : { unavailable: true },
  delay, gc: gcs, memory,
  cpu: { userMs: r2(cpu.user / 1000), systemMs: r2(cpu.system / 1000) }, threads, threadCpu,
});
cheap.close(); setTimeout(() => process.exit(0), 50);

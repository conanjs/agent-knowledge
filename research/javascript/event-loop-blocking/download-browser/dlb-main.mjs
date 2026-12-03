// dlb-main.mjs (area download-browser): the page side of one download case. Loaded by page.js (browser-run.mjs) or by
// trace-run.mjs. The case comes from GET /dl/case (routes.mjs, env DLB_CASE): { variant, size, rate, extra }.
//
// Timeline of one run: observers on → 500 ms settle → 1000 ms idle window (heartbeat: the gap floor of this page)
// → download window (heartbeat + rAF gaps, from just before fetch() to the end of the variant's last step) → 300 ms tail
// (late work such as GC) → one JSON line.
// Main-thread metrics: probe heartbeat (setTimeout re-armed every 1 ms; clamped to about 4 ms in pages), requestAnimationFrame
// gaps, long-animation-frame and longtask entries that overlap the window, performance.memory (Chrome, precise with the
// runner's --enable-precise-memory-info) sampled every 50 ms.
import { startHeartbeat, busyWait, runtimeInfo, emit } from '/lab/lib/probe.mjs';

const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.now();
let keep = null;   // the variant's result stays alive until the window ends, so its release is not inside the window

function rafRecorder() {
  const ts = []; let on = true;
  const f = (t) => { ts.push(t); if (on) requestAnimationFrame(f); };
  requestAnimationFrame(f);
  return {
    stop(from, to) {
      on = false;
      // the last frame before the window is kept, so a gap that starts before the window and ends inside it is counted
      // (added 2026-12-03 00:35; earlier prelim runs dropped it: a block at the very start of the window was missed by rAF)
      let i0 = ts.findIndex((t) => t >= from); if (i0 < 0) i0 = ts.length; else if (i0 > 0) i0--;
      const w = ts.slice(i0).filter((t) => t <= to); const gaps = [];
      for (let i = 1; i < w.length; i++) gaps.push(w[i] - w[i - 1]);
      gaps.sort((a, b) => a - b);
      const q = (p) => (gaps.length ? gaps[Math.min(gaps.length - 1, Math.ceil(p / 100 * gaps.length) - 1)] : null);
      return { frames: w.length, gapP50: r1(q(50)), gapP99: r1(q(99)), gapMax: r1(gaps[gaps.length - 1] ?? null), gapsOver50: gaps.filter((g) => g >= 50).length };
    },
  };
}

function memSampler() {
  const m = performance.memory; if (!m) return { stop: () => null };
  let max = m.usedJSHeapSize; const start = m.usedJSHeapSize;
  const t = setInterval(() => { max = Math.max(max, performance.memory.usedJSHeapSize); }, 50);
  return { stop() { clearInterval(t); const end = performance.memory.usedJSHeapSize; max = Math.max(max, end); return { usedJSHeapStartMiB: r1(start / 2 ** 20), usedJSHeapMaxMiB: r1(max / 2 ** 20), usedJSHeapEndMiB: r1(end / 2 ** 20) }; } };
}

function entriesIn(list, from, to) { return list.filter((e) => e.startTime + e.duration >= from && e.startTime <= to); }
function loafSummary(list) {
  if (!list) return null;
  const top = [...list].sort((a, b) => b.duration - a.duration).slice(0, 3).map((e) => ({
    startMs: r1(e.startTime), duration: r1(e.duration), blockingDuration: r1(e.blockingDuration),
    scripts: (e.scripts || []).slice(0, 3).map((s) => ({ invoker: s.invoker, invokerType: s.invokerType, duration: r1(s.duration), source: (s.sourceURL || '').replace(location.origin, '') })),
  }));
  return { count: list.length, maxDuration: r1(Math.max(0, ...list.map((e) => e.duration))), sumBlocking: r1(list.reduce((t, e) => t + e.blockingDuration, 0)), top };
}
function longtaskSummary(list) {
  if (!list) return null;
  return { count: list.length, max: r1(Math.max(0, ...list.map((e) => e.duration))), sum: r1(list.reduce((t, e) => t + e.duration, 0)) };
}

// ---- variants: each returns the facts of its download; `url` is the body to fetch ----
async function readAll(reader, keepChunks) {
  let bytes = 0; let chunks = 0; const sizes = []; const kept = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength; chunks++; if (sizes.length < 100000) sizes.push(value.byteLength);
    if (keepChunks) kept.push(value);
  }
  sizes.sort((a, b) => a - b);
  return { bytes, chunks, kept, chunkMin: sizes[0], chunkMedian: sizes[sizes.length >> 1], chunkMax: sizes[sizes.length - 1] };
}

const variants = {
  async arrayBuffer(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const ab = await r.arrayBuffer(); const tB = now(); keep = ab;
    return { headersMs: tH - t0, bodyMs: tB - tH, bytes: ab.byteLength };
  },
  async blob(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const b = await r.blob(); const tB = now(); keep = b;
    return { headersMs: tH - t0, bodyMs: tB - tH, bytes: b.size };
  },
  // the same, but the page waits 200 ms after the headers before it asks for the blob (Chrome starts buffering after 50 ms)
  async 'blob-late'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    await sleep(200);
    const tL = now(); const b = await r.blob(); const tB = now(); keep = b;
    return { headersMs: tH - t0, bodyMs: tB - tH, blobCallMs: tB - tL, bytes: b.size };
  },
  // blob() and then the bytes read into the page with blob.arrayBuffer()
  async 'blob-arrayBuffer'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const b = await r.blob(); const tB = now(); const ab = await b.arrayBuffer(); const tA = now(); keep = ab;
    return { headersMs: tH - t0, bodyMs: tB - tH, blobToArrayBufferMs: tA - tB, bytes: ab.byteLength };
  },
  async text(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const s = await r.text(); const tB = now(); keep = s;
    return { headersMs: tH - t0, bodyMs: tB - tH, chars: s.length };
  },
  async json(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const o = await r.json(); const tB = now(); keep = o;
    return { headersMs: tH - t0, bodyMs: tB - tH, items: o.length };
  },
  // text() and JSON.parse() as two steps, to split the time between reading the body and parsing it
  async 'json-split'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const s = await r.text(); const tT = now(); const o = JSON.parse(s); const tP = now(); keep = o;
    return { headersMs: tH - t0, textMs: tT - tH, parseMs: tP - tT, chars: s.length, items: o.length };
  },
  async 'reader-discard'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const x = await readAll(r.body.getReader(), false); const tB = now();
    return { headersMs: tH - t0, bodyMs: tB - tH, bytes: x.bytes, chunks: x.chunks, chunkMin: x.chunkMin, chunkMedian: x.chunkMedian, chunkMax: x.chunkMax };
  },
  async 'reader-keep-join'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const x = await readAll(r.body.getReader(), true); const tB = now();
    const out = new Uint8Array(x.bytes); let off = 0;
    for (const c of x.kept) { out.set(c, off); off += c.byteLength; }
    const tJ = now(); keep = out;
    return { headersMs: tH - t0, bodyMs: tB - tH, joinMs: tJ - tB, bytes: x.bytes, chunks: x.chunks, chunkMedian: x.chunkMedian };
  },
  // the main thread is blocked for 1000 ms right after the headers: does the transfer keep flowing (server timeline)?
  async 'arrayBuffer-main-blocked'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    busyWait(1000); const tU = now();
    const ab = await r.arrayBuffer(); const tB = now(); keep = ab;
    return { headersMs: tH - t0, blockedMs: tU - tH, bodyAfterBlockMs: tB - tU, bytes: ab.byteLength };
  },
  // the main thread is blocked for 1000 ms right after arrayBuffer() was called (the body is being consumed): does the
  // browser keep reading the body without the main thread?
  async 'arrayBuffer-blocked-after-call'(url) {
    const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
    const p = r.arrayBuffer(); busyWait(1000); const tU = now();
    const ab = await p; const tB = now(); keep = ab;
    return { headersMs: tH - t0, blockedMs: tU - tH, bodyAfterBlockMs: tB - tU, bytes: ab.byteLength };
  },
  // a browser-handled download: <a download> to an attachment, saved by the browser (trace-run.mjs --download-dir); the page
  // only waits for the runner's word that Browser.downloadProgress reported "completed"
  'download-attr'(url) { return downloadAttr(url, false); },
  // the same, and the page busy-waits 1000 ms 100 ms after the click: does the download keep flowing?
  'download-attr-blocked'(url) { return downloadAttr(url, true); },
  'xhr-arraybuffer'(url) {
    return new Promise((resolve, reject) => {
      const t0 = now(); let tH = null; let progress = 0;
      const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer';
      x.onreadystatechange = () => { if (x.readyState === 2 && tH === null) tH = now(); };
      x.onprogress = () => { progress++; };
      x.onload = () => { const tB = now(); keep = x.response; resolve({ headersMs: tH - t0, bodyMs: tB - tH, bytes: x.response.byteLength, progressEvents: progress }); };
      x.onerror = () => reject(new Error('xhr error'));
      x.send();
    });
  },
};

async function downloadAttr(url, block) {
  const id = new URL(url, location.href).searchParams.get('id');
  const a = document.createElement('a'); a.href = url + '&attach=1'; a.download = 'dlb.bin';
  (document.body || document.documentElement).appendChild(a);
  const t0 = now(); a.click(); let blockedMs;
  if (block) { await sleep(100); const b0 = now(); busyWait(1000); blockedMs = now() - b0; }
  const info = await (await fetch('/dl/wait?id=' + id, { cache: 'no-store' })).json();
  const tB = now();
  return { totalMs: tB - t0, blockedMs, bytes: info.receivedBytes, browserMs: info.browserMs, progressEvents: info.progressEvents, state: info.state, downloadTimeline: info.timeline };
}

// worker variants: the worker downloads; the main thread only receives the result
function workerCase(mode) {
  return async (url, ctx) => {
    const w = ctx.worker; const t0 = now();
    let blockedMs;
    const res = await new Promise((resolve) => {
      w.onmessage = (e) => {
        const tRecv = now();               // after the message was deserialized (structured clone) on this thread
        if (e.data === 'headers') {        // worker-main-blocked: block this thread while the worker reads the body
          const b0 = now(); busyWait(1000); blockedMs = now() - b0; return;
        }
        resolve({ tRecv, data: e.data });
      };
      w.postMessage({ cmd: 'run', mode: mode === 'start-blocked' ? 'arrayBuffer-transfer' : mode, url });
      if (mode === 'start-blocked') { const b0 = now(); busyWait(1000); blockedMs = now() - b0; }   // block before the worker's fetch starts
    });
    const d = res.data; keep = d.payload;
    const bytes = d.payload instanceof ArrayBuffer ? d.payload.byteLength : undefined;
    let items = Array.isArray(d.payload) ? d.payload.length : undefined; let parseOnMainMs;
    if (mode === 'json-bytes') {   // the page decodes and parses the transferred bytes itself
      const tP = now(); const o = JSON.parse(new TextDecoder().decode(d.payload)); parseOnMainMs = now() - tP; items = o.length; keep = o;
    }
    // d.sentAt is the worker's timeOrigin + now() just before postMessage; the difference to the receive time on this thread
    // is queueing plus deserialization (the two clocks share the wall-clock epoch; precision about 0.1 ms or coarser)
    const deliverMs = (performance.timeOrigin + res.tRecv) - d.sentAt;
    if (mode === 'reader-main-blocked' || mode === 'start-blocked') return { totalMs: res.tRecv - t0, worker: d.facts, blockedMs, bytes: d.facts.bytes };
    return { totalMs: res.tRecv - t0, worker: d.facts, deliverMs, parseOnMainMs, bytes, items };
  };
}
variants['worker-arrayBuffer-transfer'] = workerCase('arrayBuffer-transfer');
variants['worker-arrayBuffer-clone'] = workerCase('arrayBuffer-clone');
variants['worker-json-clone'] = workerCase('json-clone');
variants['worker-json-bytes'] = workerCase('json-bytes');   // worker downloads JSON, sends raw bytes (transfer), main parses
variants['worker-main-blocked'] = workerCase('reader-main-blocked');   // worker reads chunks while the page blocks 1000 ms
variants['worker-start-main-blocked'] = workerCase('start-blocked');   // the page blocks 1000 ms right after asking the worker to fetch

// calibration: known blocks inside the window, in their own timer tasks
async function calib() {
  const at = [[200, 20], [600, 50], [1100, 100], [1700, 250]]; const t0 = now();
  for (const [t, ms] of at) { await sleep(Math.max(0, t - (now() - t0))); busyWait(ms); }
  await sleep(300);
  return { blocksMs: at.map((x) => x[1]), blocksAtMs: at.map((x) => x[0]) };
}

export async function main() {
  const cfg = await (await fetch('/dl/case', { cache: 'no-store' })).json();
  const sup = (globalThis.PerformanceObserver && PerformanceObserver.supportedEntryTypes) || [];
  const loafs = sup.includes('long-animation-frame') ? [] : null; const lts = sup.includes('longtask') ? [] : null;
  if (loafs) new PerformanceObserver((l) => loafs.push(...l.getEntries())).observe({ type: 'long-animation-frame', buffered: true });
  if (lts) new PerformanceObserver((l) => lts.push(...l.getEntries())).observe({ type: 'longtask', buffered: true });
  const raf = rafRecorder();
  let ctx = {};
  if (cfg.variant.startsWith('worker-')) {
    const w = new Worker('/lab/download-browser/dlb-worker.mjs', { type: 'module' });
    await new Promise((r) => { w.onmessage = (e) => { if (e.data === 'ready') r(); }; });
    ctx.worker = w;
  }
  await sleep(500);

  // idle window: the gap floor of this page, same run
  const hbIdle = startHeartbeat({ intervalMs: 1, longGapMs: 50 }); await sleep(1000); const idle = hbIdle.stop();

  const id = Math.random().toString(36).slice(2);
  const kind = /json/.test(cfg.variant) ? 'json' : 'bytes';
  const gzip = /gzip/.test(cfg.extra || '');
  const body = (cfg.variant === 'text' ? '&body=text' : '') + (/nostore/.test(cfg.extra || '') ? '&nostore=1' : '');
  const url = `/dl/${kind}?size=${cfg.sizeBytes}&rate=${cfg.rate || 0}&gzip=${gzip ? 1 : 0}${body}&id=${id}`;
  const mem = memSampler();
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 50 });
  performance.mark('dlb:start'); const tStart = now();
  let facts; let error = null;
  try { facts = cfg.variant === 'calib' || cfg.variant === 'idle' ? (cfg.variant === 'calib' ? await calib() : (await sleep(1500), {})) : await variants[cfg.variant](url, ctx); }
  catch (e) { error = String(e && e.stack || e); }
  const tEnd = now(); performance.mark('dlb:end');
  await sleep(300);
  const tTail = now(); performance.mark('dlb:tail');
  const gaps = hb.stop(); const memory = mem.stop(); const rafS = raf.stop(tStart, tTail);
  keep = null;
  await sleep(100);   // let the observers deliver the last entries
  const server = cfg.variant === 'calib' || cfg.variant === 'idle' ? null : await (await fetch('/dl/stats?id=' + id, { cache: 'no-store' })).json();
  const windowMs = tEnd - tStart;
  const bytes = facts?.bytes ?? server?.decodedBytes ?? server?.bytes;
  const out = {
    area: 'download-browser', variant: cfg.variant, size: cfg.size, sizeBytes: cfg.sizeBytes, rate: cfg.rate || 0, extra: cfg.extra || '',
    ...runtimeInfo(), error,
    windowMs: r1(windowMs), pageMBps: bytes ? Math.round(bytes / 1e6 / (windowMs / 1000)) : null,
    facts: facts && Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, typeof v === 'number' ? r1(v) : v])),
    server: server && { encodedBytes: server.encodedBytes, decodedBytes: server.decodedBytes, writes: server.writes, backpressured: server.backpressured, serverMs: server.ms, serverMBps: server.MBps,
      timeline: (server.timeline || []).filter((x, i, a) => a.length <= 40 || i % Math.ceil(a.length / 40) === 0 || i === a.length - 1) },
    heartbeat: { ...gaps, longSpans: gaps.longSpans.slice(0, 8), marks: undefined }, idle: { gapP50: idle.gapP50, gapP99: idle.gapP99, gapMax: idle.gapMax, ticks: idle.ticks },
    raf: rafS,
    loaf: loafs && loafSummary(entriesIn(loafs, tStart, tTail)),
    longtask: lts && longtaskSummary(entriesIn(lts, tStart, tTail)),
    memory,
    supported: sup.filter((t) => ['long-animation-frame', 'longtask', 'event'].includes(t)),
  };
  if (ctx.worker) ctx.worker.terminate();
  emit(out);
}

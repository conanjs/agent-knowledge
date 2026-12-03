// dlb-worker.mjs (area download-browser): a dedicated module Worker that downloads and posts the result back.
// Modes: arrayBuffer-transfer (the ArrayBuffer is moved: transfer list), arrayBuffer-clone (no transfer list: a copy),
// json-clone (json() here, the object graph is structured-cloned to the page), json-bytes (raw bytes transferred, the page parses).
// The worker runs the probe heartbeat on its own thread, to show where the work went.
import { startHeartbeat } from '/lab/lib/probe.mjs';

const r1 = (x) => Math.round(x * 10) / 10;
self.onmessage = async (e) => {
  const { mode, url } = e.data; const now = () => performance.now();
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 50 });
  const t0 = now(); const r = await fetch(url, { cache: 'no-store' }); const tH = now();
  let payload; let transfer = []; const facts = { headersMs: r1(tH - t0) };
  if (mode === 'reader-main-blocked') {
    // tell the page the headers arrived (it then blocks its own thread for 1000 ms), read and discard the body, and record
    // the bytes received over time: [ms since the headers, bytes] every 50 ms
    self.postMessage('headers');
    const rd = r.body.getReader(); let bytes = 0; let last = -1e9; const timeline = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; bytes += value.byteLength; const t = now() - tH; if (t - last >= 50) { timeline.push([Math.round(t), bytes]); last = t; } }
    timeline.push([Math.round(now() - tH), bytes]);
    facts.bodyMs = r1(now() - tH); facts.bytes = bytes; facts.timeline = timeline; payload = null;
  } else if (mode === 'json-clone') {
    payload = await r.json(); facts.bodyAndParseMs = r1(now() - tH); facts.items = payload.length;
  } else {
    payload = await r.arrayBuffer(); facts.bodyMs = r1(now() - tH); facts.bytes = payload.byteLength;
    if (mode !== 'arrayBuffer-clone') transfer = [payload];
  }
  const g = hb.stop();
  facts.workerHeartbeat = { gapP50: g.gapP50, gapP99: g.gapP99, gapMax: g.gapMax, gapsOver50: g.gapsOver50, ticks: g.ticks };
  const sentAt = performance.timeOrigin + now();
  self.postMessage({ facts, payload, sentAt }, transfer);
};
self.postMessage('ready');

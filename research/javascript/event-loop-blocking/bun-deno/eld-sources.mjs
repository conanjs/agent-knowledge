// eld-sources.mjs: does monitorEventLoopDelay see a 50 ms block whatever callback the block runs in?
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun, Deno and Node.js.
// For each source, `reps` times: a fresh window (enable, 100 ms idle, one block from that source, 150 ms idle, disable),
// and the histogram's max and count for that window. A detector that works reports max >= about 40 ms every time.
//   resolution=<ms> (default 10)   reps=<n> (default 5)   block=<ms> (default 50)
import { busyWait, runtimeInfo, emit } from '../lib/probe.mjs';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import http from 'node:http';

const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => a.split('=')));
const resolution = Number(args.resolution ?? 10);
const reps = Number(args.reps ?? 5);
const BLOCK = Number(args.block ?? 50);
const info = runtimeInfo();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const r3 = (x) => Math.round(x * 1000) / 1000;

// An in-process HTTP server whose handler blocks; the request comes from fetch() in the same process.
const server = http.createServer((req, res) => { busyWait(BLOCK); res.end('ok'); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const worker = new Worker(`require('node:worker_threads').parentPort.on('message', (m) => require('node:worker_threads').parentPort.postMessage(m));`, { eval: true });
await new Promise((r) => worker.once('online', r));

const sources = {
  'setTimeout callback': () => new Promise((r) => setTimeout(() => { busyWait(BLOCK); r(); }, 7)),
  'setInterval callback': () => new Promise((r) => { const t = setInterval(() => { clearInterval(t); busyWait(BLOCK); r(); }, 7); }),
  'setImmediate callback': () => new Promise((r) => setImmediate(() => { busyWait(BLOCK); r(); })),
  'after await fs.readFile': async () => { await readFile(import.meta.filename ?? new URL(import.meta.url).pathname); busyWait(BLOCK); },
  'worker message': () => new Promise((r) => { worker.once('message', () => { busyWait(BLOCK); r(); }); worker.postMessage(1); }),
  'http handler (request from fetch)': async () => { const res = await fetch(`http://127.0.0.1:${port}/`); await res.text(); },
  'after await fetch (client side)': async () => { const res = await fetch(`http://127.0.0.1:${port}/`); await res.text(); },
  'synchronous, right after enable()': async () => { busyWait(BLOCK); },
};
// The handler blocks for both fetch rows; the second row then blocks again on the client side.
const extraAfter = { 'after await fetch (client side)': () => busyWait(BLOCK) };

await sleep(200);
for (const [name, trigger] of Object.entries(sources)) {
  const maxes = []; const counts = [];
  for (let i = 0; i < reps; i++) {
    const h = monitorEventLoopDelay({ resolution });
    if (name.startsWith('synchronous')) { h.enable(); await trigger(); } else { h.enable(); await sleep(100); await trigger(); extraAfter[name]?.(); }
    await sleep(150);
    h.disable();
    maxes.push(r3(Number(h.max) / 1e6)); counts.push(Number(h.count));
    h.reset();
  }
  emit({ runtime: info.runtime, version: info.version, case: 'eld-sources', resolution, blockMs: BLOCK, source: name, maxMsPerWindow: maxes, countPerWindow: counts });
}
await worker.terminate();
server.close();

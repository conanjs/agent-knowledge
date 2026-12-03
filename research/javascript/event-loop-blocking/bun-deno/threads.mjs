// threads.mjs url=<byte-server url>: which OS threads a Bun or Deno process has, and which of them spends the CPU
// (central processing unit) time of a timer, a file read, a fetch() download, garbage collection and a Worker. Linux only (/proc).
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno).
// CPU per thread comes from /proc/self/task/<tid>/schedstat (first field: nanoseconds on a CPU).
// The download runs a body-reader loop that discards each chunk, so JavaScript does almost nothing per chunk: whatever CPU
// time the download costs lands on the thread that reads the socket and parses HTTP.
import fs from 'node:fs';
import { Worker } from 'node:worker_threads';
import { runtimeInfo, emit } from '../lib/probe.mjs';

const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const args = Object.fromEntries(argv.map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const MiB = 2 ** 20;
const info = runtimeInfo();
const threads = () => {
  const out = new Map();
  for (const tid of fs.readdirSync('/proc/self/task')) {
    try {
      const name = fs.readFileSync(`/proc/self/task/${tid}/comm`, 'utf8').trim();
      const ns = Number(fs.readFileSync(`/proc/self/task/${tid}/schedstat`, 'utf8').split(' ')[0]);
      out.set(tid, { name, cpuMs: ns / 1e6 });
    } catch { /* thread ended */ }
  }
  return out;
};
const mainTid = String(fs.readFileSync('/proc/thread-self/stat', 'utf8').split(' ')[0]);
const r1 = (x) => Math.round(x * 10) / 10;
const names = (m) => [...m.values()].map((t) => t.name).sort();
const groupDelta = (a, b) => {
  const g = {};
  for (const [tid, t] of b) {
    const before = a.get(tid)?.cpuMs ?? 0;
    const key = tid === mainTid ? `${t.name} (main JS thread)` : t.name.replace(/\d+$/, 'N');
    g[key] = r1((g[key] ?? 0) + t.cpuMs - before);
  }
  return Object.fromEntries(Object.entries(g).filter(([, v]) => v >= 0.5).sort((x, y) => y[1] - x[1]));
};
const step = async (label, fn) => {
  const a = threads(); const t0 = performance.now(); const extra = await fn(); const wallMs = r1(performance.now() - t0); const b = threads();
  const added = names(b).filter((n, i, arr) => !names(a).includes(n) || arr.filter((x) => x === n).length > names(a).filter((x) => x === n).length);
  emit({ runtime: info.runtime, version: info.version, case: 'threads', step: label, wallMs, threadCount: b.size, newThreadNames: [...new Set(added)], cpuMsByThreadDuringStep: groupDelta(a, b), ...extra });
};

await step('start (nothing yet)', async () => ({ threadNames: names(threads()) }));
await step('setTimeout 50 ms', () => new Promise((r) => setTimeout(r, 50)));
fs.writeFileSync('/tmp/threads-16mib.bin', new Uint8Array(16 * MiB));
await step('await fs.promises.readFile 16 MiB', async () => ({ bytes: (await fs.promises.readFile('/tmp/threads-16mib.bin')).length }));
const size = Number(args.mib ?? 256) * MiB;
await step(`fetch ${size / MiB} MiB, reader loop discarding chunks`, async () => {
  let n = 0, chunks = 0;
  for (let i = 0; i < 50; i++) { try { await fetch(`${args.url}/bytes?n=1`).then((r) => r.arrayBuffer()); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const res = await fetch(`${args.url}/bytes?n=${size}`);
  const reader = res.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.byteLength; chunks++; }
  return { bytes: n, chunks, meanChunkKiB: r1(n / chunks / 1024) };
});
await step('allocate and drop about 400 MB of small objects (garbage collection)', async () => {
  let sink = 0;
  for (let r = 0; r < 40; r++) { let a = []; for (let i = 0; i < 200000; i++) a.push({ i, s: 'g' + i }); sink += a.length; a = null; await new Promise((res) => setTimeout(res, 0)); }
  return { objects: sink };
});
await step('new Worker + one message', async () => {
  const w = new Worker(`require('node:worker_threads').parentPort.postMessage('hi')`, { eval: true });
  await new Promise((r) => w.once('message', r));
  const all = names(threads());
  await w.terminate();
  return { threadNamesWithWorker: all };
});
emit({ runtime: info.runtime, case: 'threads-final', threadNames: names(threads()) });

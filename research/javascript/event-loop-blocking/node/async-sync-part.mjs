// async-sync-part.mjs: "async" is not "off the loop". Each case runs with the 1 ms heartbeat and an ELU window, and prints
// the longest gap: a gap close to the operation's duration means the work ran on the event-loop thread.
//   gzip 32 MiB: zlib.gzipSync vs zlib.gzip (callback API, work on the libuv thread pool)
//   pbkdf2: crypto.pbkdf2Sync vs crypto.pbkdf2 (thread pool)
//   read + parse: await fs.promises.readFile (thread pool) of a ~40 MB JSON file, then JSON.parse (event-loop thread)
//   async function: a 150 ms loop before the first await, inside an `async function`
// Usage: node async-sync-part.mjs
import { gzipSync, gzip } from 'node:zlib';
import { pbkdf2Sync, pbkdf2 } from 'node:crypto';
import { writeFileSync, unlinkSync, promises as fsp } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { startHeartbeat, busyWait, runtimeInfo, emit } from '../lib/probe.mjs';
import { sleep, window, r3 } from './common.mjs';

emit({ case: 'async-sync-part', ...runtimeInfo(), threadpool: process.env.UV_THREADPOOL_SIZE ?? '4 (default)' });
async function measure(name, body) {
  await sleep(100);
  const hb = startHeartbeat({ intervalMs: 1, longGapMs: 20 });
  const w = window(); const t0 = performance.now();
  const info = await body();
  const opMs = r3(performance.now() - t0); const s = w.stop();
  await sleep(30);
  const g = hb.stop();
  emit({ kind: 'case', name, opMs, elu: s.elu, cpuUserMs: s.cpuUserMs, hbGapMax: g.gapMax, hbGapP99: g.gapP99, longSpans: g.longSpans, ...info });
}

const text = Buffer.from('event loop blocking lab line, repeated to make a compressible buffer; '.repeat(16));
const buf = Buffer.alloc(32 * 1024 * 1024); for (let o = 0; o < buf.length; o += text.length) text.copy(buf, o);
await measure('gzipSync-32MiB', async () => ({ outBytes: gzipSync(buf).length }));
await measure('gzip-callback-32MiB', () => new Promise((r) => gzip(buf, (e, out) => r({ outBytes: out.length }))));

const iters = 300000;
await measure('pbkdf2Sync', async () => ({ iterations: iters, len: pbkdf2Sync('pw', 'salt', iters, 64, 'sha512').length }));
await measure('pbkdf2-callback', () => new Promise((r) => pbkdf2('pw', 'salt', iters, 64, 'sha512', (e, k) => r({ iterations: iters, len: k.length }))));

const file = join(tmpdir(), `node-elb-${process.pid}.json`);
const rows = Array.from({ length: 400000 }, (_, i) => ({ id: i, name: `item-${i}`, tags: ['a', 'b', 'c'], score: i * 0.5, ok: i % 2 === 0 }));
writeFileSync(file, JSON.stringify(rows));
await measure('readFile-then-JSON.parse', async () => {
  const t = performance.now(); const s = await fsp.readFile(file, 'utf8'); const readMs = r3(performance.now() - t);
  const t2 = performance.now(); const v = JSON.parse(s); const parseMs = r3(performance.now() - t2);
  return { bytes: s.length, readMs, parseMs, rows: v.length };
});
unlinkSync(file);

async function asyncButBlocking(ms) { busyWait(ms); await null; return ms; }
await measure('async-function-150ms-loop-before-await', async () => ({ loopMs: await asyncButBlocking(150) }));

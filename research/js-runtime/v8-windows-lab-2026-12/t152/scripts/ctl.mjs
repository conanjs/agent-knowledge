// ctl.mjs (T-152): controls for the C/C++ cases. E9c's binary was built with GCC 12.2.1 and E9n's with GCC 15.1.0,
// so a C++-bound gap could come from the compiler, not from pointer compression. Groups:
//   A. C or C++ code in the node binary that reads no V8 heap fields: zlib (C), ICU collation (C++),
//      Math.sin (V8's fdlibm port in C++, called from optimized code), SHA-256 (OpenSSL, mostly assembly)
//   B. V8 C++ runtime code that reads and writes V8 heap fields: JSON.parse and JSON.stringify
// Run: node ctl.mjs    (7 timed repetitions after one warm-up, the median per line)
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const time = (label, fn) => {
  fn();
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); fn(); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${label.padEnd(44)} median ${median(t).toFixed(1).padStart(7)} ms   all ${t.map((x) => x.toFixed(1)).join(' ')}`);
};
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32;
const words = Array.from({ length: 2000 }, () => Array.from({ length: 3 + Math.floor(rnd() * 8) }, () => String.fromCharCode(97 + Math.floor(rnd() * 26))).join(''));
let text = ''; while (text.length < 8 * 2 ** 20) text += words[Math.floor(rnd() * words.length)] + (rnd() < 0.1 ? '.\n' : ' ');
const buf = Buffer.from(text.slice(0, 8 * 2 ** 20));
const deflated = zlib.deflateSync(buf, { level: 6 });
const big = Buffer.alloc(64 * 2 ** 20, 7);
const coll = new Intl.Collator('de');
const strs = Array.from({ length: 1e4 }, (_, i) => words[i % words.length] + words[(i * 7) % words.length]);
const objs = Array.from({ length: 1e5 }, (_, i) => ({ id: i, name: words[i % words.length], tags: [words[i % 7], words[i % 11]], score: i % 1000, ok: (i & 1) === 0 }));
const json = JSON.stringify(objs);
let sink = 0;
console.log(`A. no V8 heap fields | ${process.version} V8 ${process.versions.v8} pointer compression ${process.config.variables.v8_enable_pointer_compression}`);
time('zlib deflateSync level 6, 8 MiB text', () => { sink += zlib.deflateSync(buf, { level: 6 }).length; });
time('zlib inflateSync of that', () => { sink += zlib.inflateSync(deflated).length; });
time('Intl.Collator(de).compare x 1e6', () => { let s = 0; for (let i = 0; i < 1e6; i++) s += coll.compare(strs[i % 1e4], strs[(i * 7919) % 1e4]); sink += s; });
time('Math.sin x 1e7', () => { let s = 0; for (let i = 0; i < 1e7; i++) s += Math.sin(i * 0.001); sink += s; });
time('sha256 of 64 MiB', () => { sink += createHash('sha256').update(big).digest()[0]; });
console.log(`B. V8 C++ runtime on heap objects (JSON text ${(json.length / 2 ** 20).toFixed(1)} MiB, 1e5 objects)`);
time('JSON.parse', () => { sink += JSON.parse(json).length; });
time('JSON.stringify', () => { sink += JSON.stringify(objs).length; });
console.log('sink', sink > 0);

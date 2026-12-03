// cpuprofile-top.mjs: reads a V8 .cpuprofile (the JSON that `node --cpu-prof` writes) and prints the functions with the most
// self time (time a sample was taken while that function itself was on top of the stack), one JSON line each, with their
// total time (samples with the function anywhere on the stack: its own time plus its callees', such as builtins it calls).
// Format: nodes[] (id, callFrame {functionName, url, lineNumber}, children), samples[] (node id per sample),
// timeDeltas[] (microseconds between consecutive samples). Sample i is credited with timeDeltas[i + 1].
// Usage: node cpuprofile-top.mjs <file.cpuprofile | directory (newest .cpuprofile in it)> [--top=5]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { emit } from '../lib/probe.mjs';
import { arg } from './common.mjs';

let path = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (statSync(path).isDirectory()) {
  const files = readdirSync(path).filter((f) => f.endsWith('.cpuprofile')).map((f) => join(path, f));
  path = files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}
const top = arg('top', 5);
const p = JSON.parse(readFileSync(path, 'utf8'));
const byId = new Map(p.nodes.map((n) => [n.id, n]));
const parent = new Map(); for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const keyOf = (n) => { const cf = n.callFrame; return `${cf.functionName || '(anonymous)'} ${cf.url ? basename(cf.url) : ''}:${cf.lineNumber + 1}`; };
const self = new Map(); const total = new Map(); // total (inclusive): samples with the function anywhere on the stack
for (let i = 0; i < p.samples.length; i++) {
  const n = byId.get(p.samples[i]); const dt = p.timeDeltas[i + 1] ?? 0;
  self.set(keyOf(n), (self.get(keyOf(n)) ?? 0) + dt);
  const seen = new Set(); for (let id = n.id; id !== undefined; id = parent.get(id)) { const k = keyOf(byId.get(id)); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) ?? 0) + dt); } }
}
const totalUs = p.endTime - p.startTime;
const deltas = p.timeDeltas.slice(1).sort((a, b) => a - b);
emit({ file: basename(path), samples: p.samples.length, profileMs: Math.round(totalUs / 1000), medianSampleIntervalUs: deltas[deltas.length >> 1] });
[...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, top).forEach(([fn, us], i) =>
  emit({ rank: i + 1, function: fn, selfMs: Math.round(us / 100) / 10, selfPct: Math.round((1000 * us) / totalUs) / 10, totalMs: Math.round((total.get(fn) ?? 0) / 100) / 10 }));

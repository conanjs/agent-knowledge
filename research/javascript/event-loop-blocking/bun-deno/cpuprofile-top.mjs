// cpuprofile-top.mjs <file.cpuprofile> [n]: self time per function from a Chrome-format CPU profile (nodes, samples,
// timeDeltas), the format that node/bun/deno --cpu-prof write. Prints one JSON line with the top n functions.
// Lab script of knowledge/js-runtime/event-loop-blocking/ (area bun-deno). Runs in Bun, Deno and Node.js.
import { readFileSync } from 'node:fs';
const argv = globalThis.Deno ? Deno.args : process.argv.slice(2);
const p = JSON.parse(readFileSync(argv[0], 'utf8'));
const n = Number(argv[1] ?? 5);
const byId = new Map(p.nodes.map((x) => [x.id, x]));
// Two ways to turn samples into time, because the runtimes disagree on what a sample stands for:
//   selfMs      = sum of the time delta AFTER each sample (time until the next sample was taken);
//   selfSamples = number of samples (times the sampling interval, this is what a sample-count report shows);
//   selfMsCapped = like selfMs, but each delta is capped at 2 x the median delta, so that a long idle gap (Bun's
//                  profiles have no idle samples) is not charged to the sample next to it.
const sortedDeltas = p.timeDeltas.slice(1).map((d) => d / 1000).sort((a, b) => a - b);
const medianDelta = sortedDeltas[Math.floor(sortedDeltas.length / 2)] ?? 0;
const cap = 2 * medianDelta;
const self = new Map(); const cnt = new Map(); const capped = new Map();
for (let i = 0; i < p.samples.length; i++) {
  const node = byId.get(p.samples[i]);
  const dt = (p.timeDeltas[i + 1] ?? 0) / 1000; // ms
  const cf = node.callFrame;
  const key = `${cf.functionName || '(anonymous)'} ${String(cf.url).split('/').pop()}:${cf.lineNumber + 1}`;
  self.set(key, (self.get(key) ?? 0) + dt); cnt.set(key, (cnt.get(key) ?? 0) + 1);
  capped.set(key, (capped.get(key) ?? 0) + Math.min(dt, cap));
}
const total = [...self.values()].reduce((a, b) => a + b, 0);
const r1 = (x) => Math.round(x * 10) / 10;
const top = [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)
  .map(([fn, c]) => ({ fn, selfSamples: c, selfMs: r1(self.get(fn)), selfMsCapped: r1(capped.get(fn)), pctOfTime: r1((self.get(fn) / total) * 100), meanDeltaMs: r1((self.get(fn) / c) * 100) / 100 }));
const wallMs = (p.endTime - p.startTime) / 1000;
console.log(JSON.stringify({ case: 'cpuprofile-top', file: argv[0].split('/').pop(), keys: Object.keys(p), nodes: p.nodes.length, samples: p.samples.length, wallMs: Math.round(wallMs), sumOfDeltasMs: Math.round(total), medianDeltaMs: r1(medianDelta * 100) / 100, hasIdleNode: p.nodes.some((x) => x.callFrame.functionName === '(idle)'), top }));

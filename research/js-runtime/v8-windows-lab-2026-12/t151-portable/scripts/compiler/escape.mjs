// Run: node --allow-natives-syntax escape.mjs   (re-runs itself with --trace-gc, with and without escape analysis)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function dist(x, y) { const p = { x, y }; return Math.sqrt(p.x * p.x + p.y * p.y); } // p never leaves
  function total(n) { let t = 0; for (let i = 0; i < n; i++) t += dist(i * 0.5, 1.5); return t; }
  const keep = [];
  function leaky(x, y) { const p = { x, y }; keep[0] = p; return p.x + p.y; }             // p is stored outside
  function totalLeaky(n) { let t = 0; for (let i = 0; i < n; i++) t += leaky(i * 0.5, 1.5); return t; }
  const fn = process.argv[3] === 'leaky' ? totalLeaky : total;
  %PrepareFunctionForOptimization(fn); %PrepareFunctionForOptimization(dist); %PrepareFunctionForOptimization(leaky);
  fn(100); fn(100);
  %OptimizeFunctionOnNextCall(fn); fn(100);
  fn(10_000_000);                                     // 10 million objects if nothing removes them
  console.log(`status ${%GetOptimizationStatus(fn) & 64 ? 'TurboFan' : 'not TurboFan'}`);
} else {
  for (const [label, flags, which] of [['escape analysis on (default)', [], 'clean'],
    ['--no-turbo-escape', ['--no-turbo-escape'], 'clean'], ['object stored outside', [], 'leaky']]) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-gc', ...flags,
      fileURLToPath(import.meta.url), 'child', which], { encoding: 'utf8' });
    const scavenges = r.stdout.split(/\r?\n/).filter((l) => /Scavenge/.test(l)).length;
    const status = r.stdout.split(/\r?\n/).find((l) => l.startsWith('status'));
    console.log(`${label.padEnd(30)} ${status}, scavenges: ${scavenges > 20 ? 'more than 20' : scavenges}`);
  }
}

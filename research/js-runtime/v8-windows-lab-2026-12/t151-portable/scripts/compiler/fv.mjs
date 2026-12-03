// Run: node --allow-natives-syntax fv.mjs   (after how many calls does a feedback vector exist? binary search over child runs)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const src = { short: 'return a + 1;', long: 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(60) + 'return t;',
  loop8: 'let t = 0; for (let i = 0; i < 8; i++) t += i; return t + a;' };
if (process.argv[2]) {
  const [name, n] = process.argv.slice(2);
  const f = new Function('a', src[name]);
  for (let i = 0; i < Number(n); i++) f(1);
  %DebugPrint(f);
} else {
  const has = (flags, name, n) => !/No feedback vector/.test(spawnSync(process.execPath, ['--allow-natives-syntax', ...flags,
    fileURLToPath(import.meta.url), name, String(n)], { encoding: 'utf8' }).stdout.match(/feedback vector: .*/)?.[0] ?? 'No feedback vector');
  for (const flags of [[], ['--invocation-count-for-feedback-allocation=2'], ['--invocation-count-for-feedback-allocation=40']]) {
    const row = [];
    for (const name of Object.keys(src)) {
      let lo = 1, hi = 400;                        // smallest n with a feedback vector
      while (lo < hi) { const mid = (lo + hi) >> 1; if (has(flags, name, mid)) hi = mid; else lo = mid + 1; }
      row.push(`${name}: ${lo}`);
    }
    console.log(`${(flags.join(' ') || '(default, flag = 8)').padEnd(46)} calls until a feedback vector exists -> ${row.join(', ')}`);
  }
}

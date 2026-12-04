// Run: node --allow-natives-syntax feedback.mjs   (re-runs itself with --trace-turbo-inlining)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const warmups = Number(process.argv[2]);
if (warmups) {
  function addOne(a) { return a + 1; }
  function caller(x) { return addOne(x) * 2; }
  %PrepareFunctionForOptimization(caller);
  for (let i = 0; i < warmups; i++) caller(i);
  %OptimizeFunctionOnNextCall(caller); caller(1);
} else {
  for (const n of ['2', '20']) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining',
      fileURLToPath(import.meta.url), n], { encoding: 'utf8' });
    console.log(`--- ${n} warm-up calls before %OptimizeFunctionOnNextCall`);
    console.log(r.stdout.trim().split(/\r?\n/).map((l) => l.replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) \{(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '{').replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '')).join('\n'));
  }
}

// Run: node --allow-natives-syntax deoptframe.mjs   (re-runs itself with --trace-deopt-verbose)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function getX(o) { return o.x; }
  %PrepareFunctionForOptimization(getX);
  getX({ x: 1 }); getX({ x: 2 });
  %OptimizeFunctionOnNextCall(getX); getX({ x: 3 });
  getX({ y: 0, x: 4 });                       // another shape: the TurboFan code deopts here
} else {
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-deopt-verbose',
    fileURLToPath(import.meta.url), 'child'], { encoding: 'utf8' });
  for (const l of r.stdout.split(/\r?\n/))
    if (/\[bailout \(|reading input frame|translating interpreted frame|bailout end/.test(l))
      console.log(l.trim().replace(/(?:0x[0-9a-f]+|[0-9A-F]{16}) /g, '').replace(/ \(sfi = (?:0x[0-9a-f]+|[0-9A-F]{16})\)/g, '')
        .replace(/, FP to SP delta.*\]$/, ']').replace(/took [0-9.]+ ms/, 'took … ms').replace(/; inputs:$/, ''));
}

// Run: node --allow-natives-syntax toobig.mjs   (a function over --max-optimized-bytecode-size: TurboFan, forced)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2]) {
  const k = Number(process.argv[2]);
  const f = new Function('a', 'let t = a;' + 't = (t * 3 + 1) | 0;'.repeat(k) + 'return t;');
  %PrepareFunctionForOptimization(f); f(1); f(2); %OptimizeFunctionOnNextCall(f); f(3);
  console.log(`TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);
} else {
  for (const flags of [[], ['--max-optimized-bytecode-size=200000']]) for (const k of [3100, 3200, 3250, 3400]) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--print-bytecode', ...flags, fileURLToPath(import.meta.url), String(k)], { encoding: 'utf8', maxBuffer: 1 << 29 });
    const lens = [...r.stdout.matchAll(/Bytecode length: (\d+)/g)].map((m) => Number(m[1]));
    console.log(`${(flags[0] ?? '(default)').padEnd(40)} ${k} statements, bytecode ${Math.max(...lens)}: ${r.stdout.match(/TurboFan=(true|false)/)?.[0]}`);
  }
}

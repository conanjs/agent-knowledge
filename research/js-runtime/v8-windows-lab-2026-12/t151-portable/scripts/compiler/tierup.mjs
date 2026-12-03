// Run: node --allow-natives-syntax tierup.mjs   (re-runs itself; natural tier-up, no %Optimize... calls)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  const tier = (s) => s & 64 ? 'TurboFan' : s & 32 ? 'Maglev' : s & 32768 ? 'Sparkplug' : s & 128 ? 'Ignition' : 'none';
  function sum(arr) { let t = 0; for (let i = 0; i < arr.length; i++) t += arr[i]; return t; }
  const data = [1, 2, 3, 4, 5, 6, 7, 8];
  let last = '';
  const seen = [];
  for (let call = 1; call <= 20000; call++) {
    sum(data);
    const now = tier(%GetOptimizationStatus(sum));
    if (now !== last) { seen.push(process.argv[3] === 'order' ? now : `call ${call}: ${now}`); last = now; }
  }
  console.log(seen.join(' -> '));
} else {
  const run = (flags, mode) => spawnSync(process.execPath, ['--allow-natives-syntax', ...flags,
    fileURLToPath(import.meta.url), 'child', mode], { encoding: 'utf8' }).stdout.trim();
  console.log('--single-threaded:            ', run(['--single-threaded'], 'calls'));
  console.log('--single-threaded --no-maglev:', run(['--single-threaded', '--no-maglev'], 'calls'));
  console.log('--single-threaded --no-maglev --no-turbofan:', run(['--single-threaded', '--no-maglev', '--no-turbofan'], 'calls'));
  console.log('default flags (order only):   ', run([], 'order'));
}

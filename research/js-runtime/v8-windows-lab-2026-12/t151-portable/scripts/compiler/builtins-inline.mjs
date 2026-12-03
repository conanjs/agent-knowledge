// Run: node --allow-natives-syntax builtins-inline.mjs   (re-runs itself with --trace-turbo-inlining)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const forms = {
  forEach: (a) => { let s = 0; a.forEach(function cbForEach(v) { s += v; }); return s; },
  map: (a) => a.map(function cbMap(v) { return v * 2; }).length,
  reduce: (a) => a.reduce(function cbReduce(s, v) { return s + v; }, 0),
  filter: (a) => a.filter(function cbFilter(v) { return v > 1; }).length,
  find: (a) => a.find(function cbFind(v) { return v === 3; }),
  sort: (a) => [...a].sort(function cbSort(x, y) { return x - y; })[0],
};
const name = process.argv[2];
if (name) {
  const f = forms[name], arr = [3, 1, 2];
  %PrepareFunctionForOptimization(f);
  for (let i = 0; i < 50; i++) f(arr);
  %OptimizeFunctionOnNextCall(f); f(arr);
  const first = %GetOptimizationStatus(f) & 64 ? 'TurboFan' : 'not TurboFan';
  %OptimizeFunctionOnNextCall(f); f(arr);                                 // a second optimization
  console.log(`STATUS ${first}, after a second optimization ${%GetOptimizationStatus(f) & 64 ? 'TurboFan' : 'not TurboFan'}`);
} else {
  for (const n of Object.keys(forms)) {
    const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--trace-turbo-inlining', '--trace-deopt',
      fileURLToPath(import.meta.url), n], { encoding: 'utf8' });
    const inl = r.stdout.split(/\r?\n/).filter((l) => /^Inlining (?:0x[0-9a-f]+|[0-9A-F]{16})/.test(l)).map((l) => l.match(/<SharedFunctionInfo (\w+)>/)?.[1]);
    const st = r.stdout.split(/\r?\n/).find((l) => l.startsWith('STATUS')).slice(7);
    const deopts = r.stdout.split(/\r?\n/).filter((l) => /\[bailout/.test(l)).map((l) => l.match(/reason: ([^)]*)\)/)[1]);
    console.log(`${n.padEnd(8)} caller ${st}; callback inlined: ${inl.some((x) => x?.startsWith('cb')) ? 'yes' : 'no'}; deopts: ${deopts.join(', ') || 'none'}`);
  }
}

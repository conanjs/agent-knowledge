// counters-summary.mjs (T-152, phase A2): per-object and per-element counter deltas from perf\runs\a2-cnt-*.txt.
// The long run minus the short run of the same build and round removes start-up and warm-up:
//   literal, spo: proto-one.mjs <case> 8 minus <case> 1 = 7 rounds of f(1e6) = 7,000,000 objects
//   slice: protect-one.mjs elements slice 10000 smi 300 101 minus ... 300 1 = 7 x 100 calls x 10,000 = 7,000,000 elements
// Run: node counters-summary.mjs   (in the perf folder)
import { readFileSync } from 'node:fs';
const read = (f) => Object.fromEntries([...readFileSync(`runs/${f}.txt`, 'utf8').match(/^# counters: .*$/m)[0].matchAll(/([a-z-]+)=([0-9.]+)/g)].map((m) => [m[1], Number(m[2])]));
const cases = [['literal', 'literal-1', 'literal-8', 'object'], ['spo', 'spo-1', 'spo-8', 'object'], ['slice', 'slice-1', 'slice-101', 'element']];
const N = 7e6; const keys = ['cycles', 'instructions', 'branches', 'branch-misses', 'task-clock-ns'];
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const out = {};
for (const [name, short, long, unit] of cases) {
  console.log(`\n${name}: per ${unit} (long run minus short run, 7,000,000 ${unit}s), 3 rounds`);
  for (const b of ['c', 'n']) {
    const rows = [1, 2, 3].map((r) => { const s = read(`a2-cnt-${short}-${b}-r${r}`), l = read(`a2-cnt-${long}-${b}-r${r}`); return Object.fromEntries(keys.map((k) => [k, (l[k] - s[k]) / N])); });
    const m = Object.fromEntries(keys.map((k) => [k, med(rows.map((x) => x[k]))]));
    m.ipc = m.instructions / m.cycles; m.ghz = m.cycles / m['task-clock-ns'];
    out[`${name}-${b}`] = m;
    console.log(`  E9${b}: ` + rows.map((x) => `cycles ${x.cycles.toFixed(0)} instr ${x.instructions.toFixed(0)} branches ${x.branches.toFixed(0)} misses ${x['branch-misses'].toFixed(3)} ns ${x['task-clock-ns'].toFixed(1)}`).join(' | '));
    console.log(`        median: cycles ${m.cycles.toFixed(0)}, instructions ${m.instructions.toFixed(0)}, branches ${m.branches.toFixed(0)}, branch misses ${m['branch-misses'].toFixed(3)}, task-clock ${m['task-clock-ns'].toFixed(1)} ns, instructions per cycle ${m.ipc.toFixed(2)}, ${m.ghz.toFixed(2)} GHz`);
  }
  const c = out[`${name}-c`], n = out[`${name}-n`];
  const d = (k) => n[k] - c[k];
  console.log(`  E9n minus E9c: cycles +${d('cycles').toFixed(0)} (+${(100 * d('cycles') / c.cycles).toFixed(1)}%), instructions +${d('instructions').toFixed(0)} (+${(100 * d('instructions') / c.instructions).toFixed(1)}%), branches +${d('branches').toFixed(0)} (+${(100 * d('branches') / c.branches).toFixed(1)}%), time +${d('task-clock-ns').toFixed(1)} ns (+${(100 * d('task-clock-ns') / c['task-clock-ns']).toFixed(1)}%)`);
  console.log(`  cycles the extra instructions would take at E9c's instructions per cycle: ${(d('instructions') / c.ipc).toFixed(0)} = ${(100 * d('instructions') / c.ipc / d('cycles')).toFixed(0)}% of the extra cycles`);
}

import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2];
let all = [];
for (const f of fs.readdirSync(dir).filter(f => /^win-endcosts-.*\.out$/.test(f)).sort()) {
  const o = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').pop());
  const g = o.steps.map(s => [s.step, +(s.probeMaxGap - s.ms).toFixed(2)]);
  all.push(...g.map(x => ({ f, step: x[0], gap: x[1] })));
  const cu = o.steps.filter(s => /concat|u8copy/.test(s.step)).reduce((a, s) => a + s.ms, 0);
  console.log(f, g.map(x => x.join(' ')).join('; '), '| concat+u8copy', cu.toFixed(2));
}
all.sort((a, b) => a.gap - b.gap);
console.log('n', all.length, 'min', all[0], 'max', all.at(-1));

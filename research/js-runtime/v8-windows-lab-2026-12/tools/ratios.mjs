// ratios.mjs: per-run ratios of two numbers read from the output lines of one engine-catalog entry.
// Usage: node ratios.mjs <lab> <doc> <id> <regexA> <regexB> [builds,comma]  (ratio = A / B, each regex has one group)
import fs from 'node:fs';
import path from 'node:path';
const [lab, doc, id, ra, rb, bl] = process.argv.slice(2);
const builds = (bl ?? '24.22.1,22.23.4,25.7.0,lx-24.22.1,lx-24.22.3,lx-24.22.3-pc').split(',');
const dir = path.join(lab, 'out', doc);
for (const b of builds) {
  const vals = fs.readdirSync(dir).filter((f) => f.startsWith(`${id}__${b}__`) && /__r\d\.txt$/.test(f)).map((f) => {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    const a = Number(t.match(new RegExp(ra))?.[1]), c = Number(t.match(new RegExp(rb))?.[1]);
    return a / c;
  }).filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (vals.length) console.log(`${b}: ${vals.map((v) => v.toFixed(2)).join(', ')}`);
}

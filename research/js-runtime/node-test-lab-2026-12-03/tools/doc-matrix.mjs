// Builds a heading x version matrix of Stability markers from the Node docs markdown.
import { readFileSync } from 'node:fs';
const [,, kind, ...vers] = process.argv; // kind: test | cli
const data = {};
const order = [];
for (const v of vers) {
  const lines = readFileSync(new URL(`../cache/${kind}-${v}.md`, import.meta.url), 'utf8').split(/\r?\n/);
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^(#{2,4}) (.*)$/);
    if (h) {
      cur = h[2].replace(/\(.*$/, '').trim();
      if (kind === 'cli' && !/test|watch/.test(cur)) { cur = null; continue; }
      if (!order.includes(cur)) order.push(cur);
      (data[cur] ??= {})[v] = '·';
      continue;
    }
    if (!cur) continue;
    const s = line.match(/^> Stability: ([0-9.]+)/);
    if (s && data[cur][v] === '·') data[cur][v] = s[1];
  }
}
console.log(`| heading | ${vers.join(' | ')} |`);
for (const k of order) console.log(`| ${k} | ${vers.map(v => data[k][v] ?? '—').join(' | ')} |`);

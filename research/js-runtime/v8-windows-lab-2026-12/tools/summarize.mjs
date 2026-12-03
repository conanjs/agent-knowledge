// summarize.mjs: folds the repeated runs of each entry and build into one line per output line, with the numbers of
// all runs as ranges. A line's "shape" is the line with every number replaced by #; lines of the same shape in the
// runs of one build are merged, and each number position becomes "lo..hi" (or one value when all runs agree).
// Usage: node summarize.mjs <lab root> <doc> [idRegex] [--builds=a,b,c]
import fs from 'node:fs';
import path from 'node:path';
const [lab, doc, idRe] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const builds = (process.argv.find((a) => a.startsWith('--builds='))?.slice(9) ?? '').split(',').filter(Boolean);
const dir = path.join(lab, 'out', doc);
const NUM = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g;
const groups = new Map();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt') && !x.endsWith('.raw.txt'))) {
  const [id, build, ...rest] = f.replace(/\.txt$/, '').split('__');
  rest.pop(); const variant = rest[0] ?? '';
  if (idRe && !new RegExp(idRe).test(id)) continue;
  if (builds.length && !builds.includes(build)) continue;
  const text = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/);
  const hdr = text.find((l) => l.startsWith('# machine')) ?? '';
  const cpu = hdr.match(/CPU ([\d.]+)%/)?.[1];
  const body = text.slice(text.indexOf('# ---- output') + 1).filter((l) => l && !l.startsWith('# ----'));
  const key = `${id} | ${build}${variant ? ' ' + variant : ''}`;
  if (!groups.has(key)) groups.set(key, { runs: 0, cpu: [], lines: new Map(), order: [] });
  const g = groups.get(key); g.runs++; if (cpu) g.cpu.push(Number(cpu));
  const seen = new Map();
  for (const l of body) {
    const shape = l.replace(NUM, '#');
    const n = (seen.get(shape) ?? 0) + 1; seen.set(shape, n);
    const k = `${shape}@@${n}`;
    if (!g.lines.has(k)) { g.lines.set(k, []); g.order.push(k); }
    g.lines.get(k).push((l.match(NUM) ?? []).map(Number));
  }
}
const fmt = (vals) => { const lo = Math.min(...vals), hi = Math.max(...vals); return lo === hi ? String(lo) : `${lo}..${hi}`; };
for (const [key, g] of [...groups].sort()) {
  console.log(`== ${key}: ${g.runs} run(s), CPU before ${g.cpu.length ? fmt(g.cpu) : '?'}%`);
  for (const k of g.order) {
    const rows = g.lines.get(k); let i = 0;
    const shape = k.split('@@')[0];
    console.log(`   ${shape.replace(/#/g, () => { const v = rows.map((r) => r[i]).filter((x) => x !== undefined); i++; return `[${fmt(v)}]`; })}${rows.length < g.runs ? ` (in ${rows.length} of ${g.runs})` : ''}`);
  }
}

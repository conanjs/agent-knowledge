// results.mjs: the per-doc results table of the README, from tally.mjs --json outputs of round 1 and round 2.
// usage: node results.mjs <tally-1.json> <tally-2.json>
import fs from 'node:fs';

const [f1, f2] = process.argv.slice(2);
const r1 = JSON.parse(fs.readFileSync(f1, 'utf8'));
const r2 = f2 && fs.existsSync(f2) ? JSON.parse(fs.readFileSync(f2, 'utf8')) : {};
const short = (d) => d.replace(/^knowledge\//, '').replace(/^pilot:react\/effects$/, 'react/core/effects.md');
const sevs = (p) => {
  const out = [];
  for (const f of p.findings) out.push(`${f.id} ${f.severity}`);
  for (const o of p.other) out.push(`${o.rule} ${o.severity}`);
  return out;
};
const fails = (p) => (p.sev.CRITICAL_FAIL ?? 0) + p.other.filter((x) => x.severity === 'CRITICAL_FAIL').length;
const rows = [];
const keys = Object.keys(r1).sort((a, b) => short(a).localeCompare(short(b)));
let t = { c1: 0, p1: 0, c2: 0, p2: 0 };
for (const k of keys) {
  const p = r1[k]; const doc = short(k);
  const k2 = Object.keys(r2).find((x) => short(x) === doc);
  const q = k2 ? r2[k2] : null;
  t.c1 += p.checks; t.p1 += p.pass;
  if (q) { t.c2 += q.checks; t.p2 += q.pass; }
  const f1s = sevs(p);
  const f2s = q ? sevs(q) : [];
  rows.push(`| \`${doc}\` | ${p.group.replace(/^(react|nextjs)\//, '')} | ${p.pass}/${p.checks} | ${f1s.length ? f1s.join('; ') : 'none'} | ${fails(p) ? 'FAIL' : 'PASS'} | ${q ? `${q.pass}/${q.checks}` : '—'} | ${q ? (f2s.length ? f2s.join('; ') : 'none') : '—'} | ${q ? (fails(q) ? 'FAIL' : 'PASS') : '—'} |`);
}
console.log('| Doc | Round-1 group | Round 1: passed / judged | Round 1 findings | Round 1 | Round 2: passed / judged | Round 2 findings | Round 2 |');
console.log('|---|---|---|---|---|---|---|---|');
console.log(rows.join('\n'));
console.log(`\nTotals: round 1 ${t.p1}/${t.c1} claims passed in ${keys.length} docs; round 2 ${t.p2}/${t.c2}.`);

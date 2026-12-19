// post.mjs: after a judge round, run `quotes` and `verdict --write` and summarize each verdict.
// usage: node post.mjs <repo> <round> [<topic>/<slug> ...]   (no slugs: every typed-docs-judge folder with that round's verdict)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [repo, round, ...only] = process.argv.slice(2);
const ER = path.join(repo, 'frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs');
const dirs = [];
for (const t of ['react', 'nextjs']) {
  const base = path.join(repo, 'research', t, 'typed-docs-judge-2026-12-19');
  if (!fs.existsSync(base)) continue;
  for (const s of fs.readdirSync(base)) if (fs.statSync(path.join(base, s)).isDirectory()) dirs.push([`${t}/${s}`, path.join(base, s)]);
}
const rows = [];
for (const [id, d] of dirs) {
  if (only.length && !only.includes(id)) continue;
  const vf = path.join(d, 'verdicts', `round-${round}.json`);
  if (!fs.existsSync(vf)) { rows.push(`${id} | no verdict`); continue; }
  const q = spawnSync(process.execPath, [ER, 'quotes', vf, path.join(d, 'verdicts', `round-${round}.input`)], { encoding: 'utf8' });
  const f = spawnSync(process.execPath, [ER, 'verdict', vf, '--write'], { encoding: 'utf8' });
  const v = JSON.parse(fs.readFileSync(vf, 'utf8'));
  const by = {}; const sev = {};
  for (const c of v.claim_checks ?? []) { by[c.verdict] = (by[c.verdict] ?? 0) + 1; if (c.severity && c.severity !== 'none') sev[c.severity] = (sev[c.severity] ?? 0) + 1; }
  const vs = {}; for (const x of v.violations ?? []) vs[x.severity] = (vs[x.severity] ?? 0) + 1;
  const s = v.rubric_scores ?? {};
  rows.push(`${id} | ${v.final?.verdict ?? v.verdict} ${v.overall_score} (${s.citation_integrity}/${s.rank_compliance}/${s.factual_grounding}/${s.diataxis_rigor}) | claims ${(v.claim_checks ?? []).length}: ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ')} | violations ${JSON.stringify(vs)} | ${q.stdout.trim().split('\n').pop()}`);
  for (const l of q.stdout.trim().split('\n').filter((x) => x.startsWith('missing'))) rows.push(`    ${l}`);
}
console.log(rows.join('\n'));

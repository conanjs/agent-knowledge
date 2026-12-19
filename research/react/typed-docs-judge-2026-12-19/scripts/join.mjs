// join.mjs: join several typed docs into one judge input, keeping each doc's sampled claims (T-bda7xm, option b).
// usage: node join.mjs <repo> <topic: react|nextjs> <group slug> <round> <doc rel path>...
// Reads each doc's per-doc folder <repo>/research/<topic>/typed-docs-judge-2026-12-19/<slug>/ (built by build.mjs round 1:
// sources.json, cache/, probes/, verdicts/round-1.harness.json, verdicts/round-1.input/claims.json) and writes the group
// folder <repo>/research/<topic>/typed-docs-judge-2026-12-19/<group slug>/ with a joined doc.md, then runs stage1 and writes claims.json.
// With --claims <file.json> (a { "<doc rel path>": [claim ids S…] } map), round n>1 keeps only those claims of the round-1 sample.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const ci = args.indexOf('--claims');
const keep = ci >= 0 ? JSON.parse(fs.readFileSync(args[ci + 1], 'utf8')) : null;
if (ci >= 0) args.splice(ci, 2);
const [repo, topic, group, round, ...docs] = args;
const base = path.join(repo, 'research', topic, 'typed-docs-judge-2026-12-19');
const G = path.join(base, group);
const n = Number(round);
fs.mkdirSync(path.join(G, 'cache'), { recursive: true });
fs.mkdirSync(path.join(G, 'verdicts'), { recursive: true });

const out = []; // { text, doc, line }
const push = (text, doc = null, line = null) => out.push({ text, doc, line });
push(`# Joined judge input: ${docs.length} typed docs of knowledge/${topic}/`);
push('');
push(`This file joins ${docs.length} \`knowledge-doc/v1\` docs so that one judge can check them; each doc's current text is in \`knowledge/\`. Their text is unchanged except in four ways: each doc's \`## \` headings start with its id ([D1], [D2], …); each footnote label starts with that id (\`[^D1-…]\`, probe labels excepted), so labels stay unique; the References entries of all docs are gathered under the one \`## References\` at the end, grouped by doc; and their \`## Related\` sections are left out. Each doc passed \`validate-knowledge.mjs\` on its own on 2026-12-19. \`claims.json\` lists the claims to ground, each with its doc.`);
push('');

const refs = []; const sources = new Map(); const probes = new Map(); let harness = null; const claims = []; const docMeta = {};
docs.forEach((rel, di) => {
  const id = `D${di + 1}`;
  const slug = path.basename(rel, '.md');
  const P = path.join(base, slug);
  const text = fs.readFileSync(path.join(repo, rel), 'utf8').replace(/\r\n/g, '\n');
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  const field = (k) => fm[1].match(new RegExp(`^${k}:[ \\t]*(.+)$`, 'm'))?.[1].trim();
  const relabel = (s) => s.replace(/\[\^([\w.-]+)\]/g, (m, l) => (/^probe-\d+$/.test(l) ? m : `[^${id}-${l}]`));
  const lines = text.split('\n');
  const startBody = fm ? fm[0].split('\n').length - 1 : 0;
  let section = null; let fence = false;
  for (let i = startBody; i < lines.length; i++) {
    const L = lines[i]; const ln = i + 1;
    if (L.startsWith('```')) fence = !fence;
    if (!fence && /^# /.test(L)) {
      push(`## [${id}] ${L.slice(2)}`, rel, ln);
      push(`Doc ${id}: \`knowledge/${rel.replace(/^knowledge\//, '')}\` · type: ${field('type')} · status: ${field('status')} · applies-to: ${field('applies-to')}`);
      continue;
    }
    if (!fence && /^## /.test(L)) {
      section = L.slice(3).trim();
      if (section === 'References' || section === 'Related') continue;
      push(`## [${id}] ${section}`, rel, ln);
      continue;
    }
    if (section === 'Related') continue;
    if (section === 'References') { if (L.trim()) refs.push({ id, rel, text: relabel(L) }); continue; }
    push(relabel(L), rel, ln);
  }
  push('');
  // evidence from the per-doc folder
  for (const e of JSON.parse(fs.readFileSync(path.join(P, 'sources.json'), 'utf8'))) {
    const k = e.url;
    if (sources.has(k) && sources.get(k).cache !== e.cache) throw new Error(`${k}: two cache files`);
    sources.set(k, e);
    const dst = path.join(G, e.cache);
    if (fs.existsSync(dst) && fs.readFileSync(dst, 'utf8') !== fs.readFileSync(path.join(P, e.cache), 'utf8')) throw new Error(`cache clash ${e.cache}`);
    fs.copyFileSync(path.join(P, e.cache), dst);
  }
  if (fs.existsSync(path.join(P, 'probes'))) for (const f of fs.readdirSync(path.join(P, 'probes'))) {
    const code = fs.readFileSync(path.join(P, 'probes', f), 'utf8');
    if (probes.has(f) && probes.get(f) !== code) throw new Error(`probe clash ${f}`);
    probes.set(f, code);
  }
  const hf = path.join(P, 'verdicts', 'round-1.harness.json');
  if (fs.existsSync(hf)) {
    const h = JSON.parse(fs.readFileSync(hf, 'utf8'));
    if (!harness) harness = h; else for (const p of h.probes) if (!harness.probes.some((q) => q.probe_id === p.probe_id)) harness.probes.push(p);
  }
  const cj = JSON.parse(fs.readFileSync(path.join(P, 'verdicts', 'round-1.input', 'claims.json'), 'utf8'));
  const kept = cj.claims.filter((c) => !keep || (keep[rel] ?? []).includes(c.id));
  docMeta[id] = { doc: rel, doc_claims: cj.doc_claims, pool: cj.pool, round_1_sample: cj.sample_size, seed: cj.seed, strata: cj.strata, judged_now: kept.length };
  for (const c of kept) claims.push({ id: `${id}-${c.id}`, doc: rel, doc_line: c.line, claim: relabel(c.claim), context: relabel(c.context) });
});
push('## References');
let cur = null;
for (const r of refs) {
  if (r.id !== cur) { push(''); push(`### ${r.id}: \`${r.rel.replace(/^knowledge\//, '')}\``); cur = r.id; }
  push(r.text);
}
fs.writeFileSync(path.join(G, 'doc.md'), out.map((o) => o.text).join('\n') + '\n');
fs.writeFileSync(path.join(G, 'sources.json'), JSON.stringify([...sources.values()], null, 1) + '\n');
fs.rmSync(path.join(G, 'probes'), { recursive: true, force: true });
if (probes.size) {
  fs.mkdirSync(path.join(G, 'probes'), { recursive: true });
  for (const [f, code] of probes) fs.writeFileSync(path.join(G, 'probes', f), code);
  fs.writeFileSync(path.join(G, 'verdicts', `round-${n}.harness.json`), JSON.stringify(harness, null, 1) + '\n');
}
const r = spawnSync(process.execPath, [path.join(repo, 'frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs'), 'stage1', G, String(n)], { encoding: 'utf8' });
process.stdout.write(r.stdout + r.stderr);

// Place each sampled claim at its line in the joined doc, and check the text is there.
let heading = null; const headAt = [];
out.forEach((o) => { if (o.text.startsWith('## ')) heading = o.text.trim(); headAt.push(heading); });
const placed = claims.map((c) => {
  const i = out.findIndex((o) => o.doc === c.doc && o.line === c.doc_line);
  if (i < 0) throw new Error(`${c.id}: line ${c.doc_line} of ${c.doc} not in the joined doc`);
  const plain = (s) => s.replace(/\s+/g, ' ');
  if (!plain(out[i].text).includes(plain(c.claim))) throw new Error(`${c.id}: claim text not on line ${i + 1}`);
  return { id: c.id, doc: c.doc, doc_line: c.doc_line, line: i + 1, heading: headAt[i], claim: c.claim, context: c.context };
});
const cj = {
  sampled: true,
  note: 'Each claim names its doc (doc, doc_line: the line in that doc; line: the line in the joined doc.md). The sample of each doc was drawn from the claims that doc adds beyond its deep dive, by stage1 --sample\'s algorithm; docs lists each doc\'s pool and sample.',
  docs: docMeta, sample_size: placed.length, claims: placed,
};
fs.writeFileSync(path.join(G, 'verdicts', `round-${n}.input`, 'claims.json'), JSON.stringify(cj, null, 1) + '\n');
console.log(`${topic}/${group} round ${n} | ${docs.length} docs | ${placed.length} claims | ${sources.size} pages | doc.md ${fs.statSync(path.join(G, 'doc.md')).size} bytes`);

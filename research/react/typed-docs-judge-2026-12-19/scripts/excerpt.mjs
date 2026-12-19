// excerpt.mjs: build a patch-round judge input from excerpts of several typed docs (T-bda7xm, round 2).
// usage: node excerpt.mjs <repo> <spec.json>
// spec: { topic, group, round, docs: [ { rel, r1group, items: [ { from: "<start of a claim>", r1: "<round-1 claim id>" | null } | { line: "<text on a line to show>" } ] } ] };
// an item may add at: <line number> when its text is on several lines.
// For each doc it keeps only the lines the items name, with their `## ` heading, the header rows of a table they sit in, and the
// References entries their footnotes cite. Footnote labels get the doc's id ([^D1-…]), as in join.mjs. Evidence (cache pages,
// probes) comes from the per-doc folders that build.mjs wrote; a page cited by a footnote that the doc's own folder lacks is looked
// up in every per-doc folder of both topics. Claims: from `from` to the end of the first ✅ group after it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [repo, specFile] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const { topic, group, round } = spec;
const base = path.join(repo, 'research', topic, 'typed-docs-judge-2026-12-19');
const G = path.join(base, group);
fs.rmSync(G, { recursive: true, force: true });
fs.mkdirSync(path.join(G, 'cache'), { recursive: true });
fs.mkdirSync(path.join(G, 'verdicts'), { recursive: true });

// every per-doc folder's sources, by URL
const global = new Map();
for (const t of ['react', 'nextjs']) {
  const b = path.join(repo, 'research', t, 'typed-docs-judge-2026-12-19');
  for (const s of fs.readdirSync(b)) {
    const f = path.join(b, s, 'sources.json');
    if (s.startsWith('g-') || s.startsWith('r2-') || !fs.existsSync(f)) continue;
    for (const e of JSON.parse(fs.readFileSync(f, 'utf8'))) for (const u of [e.url, e.normalized]) if (u && !global.has(u)) global.set(u, { e, dir: path.join(b, s) });
  }
}

const out = [];
const push = (text, doc = null, line = null) => out.push({ text, doc, line });
push(`# Patch-round judge input: excerpts of ${spec.docs.length} typed docs of knowledge/${topic}/`);
push('');
push(`Round ${round} of the check of tracker item T-bda7xm. Round 1 judged a sample of the claims each doc adds beyond its deep dive; the docs were then patched. This file holds only the patched passages, so that one judge can re-check them: for each doc, the lines that were changed or that a round-1 finding named, under their own \`## \` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (\`[^D1-…]\`, probe labels excepted). The full text of each doc is in \`knowledge/\`; sections, tables and lists here are excerpts, so they are not complete. \`claims.json\` lists the claims to ground, each with its doc and the round-1 claim it replaces.`);
push('');

const sources = new Map(); const probes = new Map(); let harness = null; const claims = []; const docMeta = {};
const refsOut = [];
spec.docs.forEach((d, di) => {
  const id = `D${di + 1}`;
  const slug = path.basename(d.rel, '.md');
  const P = path.join(base, slug);
  const text = fs.readFileSync(path.join(repo, d.rel), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  const field = (k) => fm[1].match(new RegExp(`^${k}:[ \\t]*(.+)$`, 'm'))?.[1].trim();
  const relabel = (s) => s.replace(/\[\^([\w.-]+)\]/g, (m, l) => (/^probe-\d+$/.test(l) ? m : `[^${id}-${l}]`));
  const startBody = fm ? fm[0].split('\n').length - 1 : 0;
  const headOf = []; const refsAt = [];
  let h = null; let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('```')) fence = !fence;
    if (!fence && /^## /.test(lines[i])) h = i;
    headOf.push(h);
    if (h !== null && lines[h] === '## References' && lines[i].startsWith('- ')) refsAt.push(i);
  }
  const findLine = (s) => {
    const hits = [];
    for (let i = startBody; i < lines.length; i++) if (lines[i].includes(s) && lines[headOf[i]] !== '## References') hits.push(i);
    if (hits.length !== 1) throw new Error(`${d.rel}: "${s.slice(0, 50)}" on ${hits.length} lines`);
    return hits[0];
  };
  const keep = new Set(); const dClaims = [];
  for (const it of d.items) {
    const i = it.at ? (lines[it.at - 1]?.includes(it.from ?? it.line) ? it.at - 1 : (() => { throw new Error(`${d.rel}:${it.at} lacks the text`); })()) : findLine(it.from ?? it.line);
    keep.add(i);
    if (lines[i].startsWith('|')) { let t = i; while (t > 0 && lines[t - 1].startsWith('|')) t--; keep.add(t); if (lines[t + 1]?.startsWith('|')) keep.add(t + 1); }
    if (it.from) {
      const L = lines[i]; const a = L.indexOf(it.from);
      const m = L.slice(a).match(/^[\s\S]*?✅(?:\[\^[\w.-]+\])+(?:\s*✅(?:\[\^[\w.-]+\])+)*/);
      if (!m) throw new Error(`${d.rel}: no ✅ after "${it.from.slice(0, 50)}"`);
      dClaims.push({ i, claim: m[0], r1: it.r1 ?? null });
    }
  }
  push(`## [${id}] ${lines.find((l) => /^# /.test(l)).slice(2)}`, d.rel, null);
  push(`Doc ${id}: \`${d.rel}\` · type: ${field('type')} · status: ${field('status')} · applies-to: ${field('applies-to')} · round-1 group: \`${d.r1group}\``);
  const sorted = [...keep].sort((a, b) => a - b);
  let lastHead = null; let prev = null;
  const cited = new Set();
  for (const i of sorted) {
    if (headOf[i] !== lastHead) { push(''); push(`## [${id}] ${lines[headOf[i]].slice(3)}`, d.rel, headOf[i] + 1); lastHead = headOf[i]; prev = headOf[i]; }
    if (prev !== null && i > prev + 1) push('…');
    push(relabel(lines[i]), d.rel, i + 1);
    for (const m of lines[i].matchAll(/\[\^([\w.-]+)\]/g)) cited.add(m[1]);
    prev = i;
  }
  push('');
  const used = [];
  for (const r of refsAt) {
    const L = lines[r]; const m = L.match(/\[\^([\w.-]+)\]\s*$/);
    if (!m || !cited.has(m[1])) continue;
    used.push(m[1]);
    refsOut.push({ id, rel: d.rel, text: relabel(L) });
    const url = L.match(/\]\((https?:\/\/[^)\s]+)\)/)?.[1];
    if (!url) continue;
    const own = fs.existsSync(path.join(P, 'sources.json')) ? JSON.parse(fs.readFileSync(path.join(P, 'sources.json'), 'utf8')).find((e) => e.url === url || e.normalized === url) : null;
    const hit = own ? { e: own, dir: P } : global.get(url);
    if (!hit) throw new Error(`${d.rel}: no saved page for ${url}`);
    if (sources.has(hit.e.url) && sources.get(hit.e.url).cache !== hit.e.cache) throw new Error(`${url}: two cache files`);
    sources.set(hit.e.url, hit.e);
    fs.copyFileSync(path.join(hit.dir, hit.e.cache), path.join(G, hit.e.cache));
  }
  for (const c of cited) if (!used.includes(c) && !/^probe-\d+$/.test(c)) throw new Error(`${d.rel}: footnote ${c} has no References entry`);
  if ([...cited].some((c) => /^probe-\d+$/.test(c))) {
    for (const f of fs.readdirSync(path.join(P, 'probes'))) probes.set(f, fs.readFileSync(path.join(P, 'probes', f), 'utf8'));
    const hh = JSON.parse(fs.readFileSync(path.join(P, 'verdicts', 'round-1.harness.json'), 'utf8'));
    if (!harness) harness = hh; else for (const p of hh.probes) if (!harness.probes.some((q) => q.probe_id === p.probe_id)) harness.probes.push(p);
  }
  docMeta[id] = { doc: d.rel, round_1_group: d.r1group, claims: dClaims.length, lines_kept: sorted.length };
  for (const c of dClaims) claims.push({ doc: d.rel, docId: id, doc_line: c.i + 1, claim: relabel(c.claim), context: relabel(lines[c.i]).slice(0, 1200), r1: c.r1 });
});
push('## References');
let cur = null;
for (const r of refsOut) {
  if (r.id !== cur) { push(''); push(`### ${r.id}: \`${r.rel.replace(/^knowledge\//, '')}\``); cur = r.id; }
  push(r.text);
}
fs.writeFileSync(path.join(G, 'doc.md'), out.map((o) => o.text).join('\n') + '\n');
fs.writeFileSync(path.join(G, 'sources.json'), JSON.stringify([...sources.values()], null, 1) + '\n');
if (probes.size) {
  fs.mkdirSync(path.join(G, 'probes'), { recursive: true });
  for (const [f, code] of probes) fs.writeFileSync(path.join(G, 'probes', f), code);
  fs.writeFileSync(path.join(G, 'verdicts', `round-${round}.harness.json`), JSON.stringify(harness, null, 1) + '\n');
}
const r = spawnSync(process.execPath, [path.join(repo, 'frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs'), 'stage1', G, String(round)], { encoding: 'utf8' });
process.stdout.write(r.stdout + r.stderr);

let heading = null; const headAt = [];
out.forEach((o) => { if (o.text.startsWith('## ')) heading = o.text.trim(); headAt.push(heading); });
const n = {};
const placed = claims.map((c) => {
  const i = out.findIndex((o) => o.doc === c.doc && o.line === c.doc_line);
  if (i < 0) throw new Error(`${c.doc}:${c.doc_line} not placed`);
  n[c.docId] = (n[c.docId] ?? 0) + 1;
  return { id: `${c.docId}-P${n[c.docId]}`, doc: c.doc, doc_line: c.doc_line, line: i + 1, heading: headAt[i], round_1_claim: c.r1, claim: c.claim, context: c.context };
});
fs.writeFileSync(path.join(G, 'verdicts', `round-${round}.input`, 'claims.json'), JSON.stringify({
  sampled: true,
  note: `Patch round ${round}: the claims written or rewritten after round 1 in the passages shown. round_1_claim names the round-1 claim (in that doc's round-1 group) that a claim replaces, or null for a claim added by a fix (a KB-17 or structure finding, or a sibling cell fixed with the same rule). doc_line is the line in the doc; line is the line in this doc.md.`,
  docs: docMeta, sample_size: placed.length, claims: placed,
}, null, 1) + '\n');
console.log(`${topic}/${group} round ${round} | ${spec.docs.length} docs | ${placed.length} claims | ${sources.size} pages | doc.md ${fs.statSync(path.join(G, 'doc.md')).size} bytes`);

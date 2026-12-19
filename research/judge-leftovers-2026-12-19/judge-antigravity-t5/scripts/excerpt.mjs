// excerpt.mjs: build judge inputs from excerpts of docs for T-rvf4k6 judging (commit aa5a49e0).
// Adapted from research/judge-leftovers-2026-12-19/judge-antigravity-p3/scripts/excerpt.mjs:
//   - indexes saved pages from research/react/typed-docs-judge-2026-12-19/ and research/react/*-2026-12-16/;
//   - copies only the cited probe file(s) from research/judge-leftovers-2026-12-19/worked-react-claude/probes/
//     and filters round-1.harness.json to the cited probe(s) and their runtime(s);
//   - supports range items { "range": [startLine, endLine] } to keep full added/changed blocks (including code fences);
//   - writes a single-doc excerpt and calls evaluate-research.mjs stage1.
// usage: node excerpt.mjs <repo> <spec.json> <out-dir>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [repo, specFile, outArg] = process.argv.slice(2);
if (!repo || !specFile || !outArg) { console.error('usage: node excerpt.mjs <repo> <spec.json> <out-dir>'); process.exit(2); }
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const { round } = spec;
const G = path.resolve(outArg);
fs.rmSync(G, { recursive: true, force: true });
fs.mkdirSync(path.join(G, 'cache'), { recursive: true });
fs.mkdirSync(path.join(G, 'verdicts'), { recursive: true });

// Build saved-page index across React judge and research cache directories.
const global = new Map();
const addIndex = (dir) => {
  const f = path.join(dir, 'sources.json');
  if (!fs.existsSync(f)) return;
  for (const e of JSON.parse(fs.readFileSync(f, 'utf8'))) {
    if (!e.cache || !fs.existsSync(path.join(dir, e.cache))) continue;
    for (const u of [e.url, e.normalized]) if (u && !global.has(u)) global.set(u, { e, dir });
  }
};

const typedDir = path.join(repo, 'research', 'react', 'typed-docs-judge-2026-12-19');
if (fs.existsSync(typedDir)) {
  // Prefer doc-specific/early dirs, then g-/r* patched dirs (Wait: earlier script put late dirs second).
  for (const late of [false, true]) {
    for (const s of fs.readdirSync(typedDir)) {
      const isLate = /^(g-|r\d)/.test(s);
      const full = path.join(typedDir, s);
      if (isLate === late && fs.statSync(full).isDirectory()) addIndex(full);
    }
  }
}
const reactDir = path.join(repo, 'research', 'react');
if (fs.existsSync(reactDir)) {
  for (const s of fs.readdirSync(reactDir)) {
    if (s === 'typed-docs-judge-2026-12-19') continue;
    const full = path.join(reactDir, s);
    if (fs.statSync(full).isDirectory()) addIndex(full);
  }
}

const probeDir = path.join(repo, 'research', 'judge-leftovers-2026-12-19', 'worked-react-claude');
const fullHarness = JSON.parse(fs.readFileSync(path.join(probeDir, 'verdicts', 'round-1.harness.json'), 'utf8'));

const out = [];
const push = (text, doc = null, line = null) => out.push({ text, doc, line });
push(`# Judge input: ${spec.title}`);
push('');
push(`This file holds an excerpt of ${spec.docs.length} doc(s) of the knowledge base, showing all lines added or changed by commit \`aa5a49e0\` (plus surrounding context lines where needed to interpret a changed block), under their own \`## \` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (\`[^D1-…]\`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. \`claims.json\` lists the claims to ground, each with its doc and line.`);
push('');

const sources = new Map();
const citedProbeIds = new Set();
const claims = [];
const docMeta = {};
const refsOut = [];

spec.docs.forEach((d, di) => {
  const id = `D${di + 1}`;
  const text = fs.readFileSync(path.join(repo, d.rel), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
  const field = (k) => fm[1].match(new RegExp(`^${k}:[ \\t]*(.+)$`, 'm'))?.[1].trim();
  const relabel = (s) => s.replace(/\[\^([\w.-]+)\]/g, (m, l) => (/^probe-\d+$/.test(l) ? m : `[^${id}-${l}]`));
  const startBody = fm ? fm[0].split('\n').length - 1 : 0;
  const headOf = [];
  const refsAt = [];
  let h = null;
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('```')) fence = !fence;
    if (!fence && /^## /.test(lines[i])) h = i;
    headOf.push(h);
    if (h !== null && lines[h] === '## References' && lines[i].startsWith('- ')) refsAt.push(i);
  }
  const findLine = (s) => {
    const hits = [];
    for (let i = startBody; i < lines.length; i++) if (lines[i].includes(s) && lines[headOf[i]] !== '## References') hits.push(i);
    if (hits.length !== 1) throw new Error(`${d.rel}: "${s.slice(0, 60)}" on ${hits.length} lines`);
    return hits[0];
  };
  const keep = new Set();
  const dClaims = [];
  for (const it of d.items) {
    if (it.range) {
      const [s, e] = it.range;
      for (let ln = s; ln <= e; ln++) keep.add(ln - 1);
      continue;
    }
    const key = it.from ?? it.line;
    const i = it.at
      ? (lines[it.at - 1]?.includes(key) ? it.at - 1 : (() => { throw new Error(`${d.rel}:${it.at} lacks the text "${key.slice(0, 60)}"`); })())
      : findLine(key);
    keep.add(i);
    if (lines[i].startsWith('|')) {
      let t = i;
      while (t > 0 && lines[t - 1].startsWith('|')) t--;
      keep.add(t);
      if (lines[t + 1]?.startsWith('|')) keep.add(t + 1);
    }
    if (it.from) {
      const L = lines[i];
      const a = L.indexOf(it.from);
      let claim;
      if (it.to) {
        const b = L.indexOf(it.to, a);
        if (b < 0) throw new Error(`${d.rel}:${i + 1}: "${it.to.slice(0, 60)}" not after "${it.from.slice(0, 60)}"`);
        claim = L.slice(a, b + it.to.length);
      } else {
        const m = L.slice(a).match(/^[\s\S]*?✅(?:\[\^[\w.-]+\])+(?:\s*✅(?:\[\^[\w.-]+\])+)*/);
        if (!m) throw new Error(`${d.rel}:${i + 1}: no ✅ after "${it.from.slice(0, 60)}"`);
        claim = m[0];
      }
      dClaims.push({ i, claim, change: it.change ?? null, note: it.note ?? null });
    }
  }
  push(`## [${id}] ${lines.find((l) => /^# /.test(l)).slice(2)}`, d.rel, null);
  push(`Doc ${id}: \`${d.rel}\` · type: ${field('type')} · status: ${field('status')} · applies-to: ${field('applies-to')} · last-verified: ${field('last-verified')} · last-updated: ${field('last-updated')}`);
  const sorted = [...keep].sort((a, b) => a - b);
  let lastHead = null;
  let prev = null;
  const cited = new Set();
  for (const i of sorted) {
    if (headOf[i] !== lastHead) {
      push('');
      push(`## [${id}] ${lines[headOf[i]].slice(3)}`, d.rel, headOf[i] + 1);
      lastHead = headOf[i];
      prev = headOf[i];
    }
    if (prev !== null && i > prev + 1) push('…');
    push(relabel(lines[i]), d.rel, i + 1);
    for (const m of lines[i].matchAll(/\[\^([\w.-]+)\]/g)) cited.add(m[1]);
    prev = i;
  }
  push('');
  const used = [];
  for (const r of refsAt) {
    const L = lines[r];
    const m = L.match(/\[\^([\w.-]+)\]\s*$/);
    if (!m || !cited.has(m[1])) continue;
    used.push(m[1]);
    refsOut.push({ id, rel: d.rel, text: relabel(L) });
    const url = L.match(/\]\((https?:\/\/[^)\s]+)\)/)?.[1];
    if (!url) continue;
    const hit = global.get(url);
    if (!hit) throw new Error(`${d.rel}: no saved page for ${url}`);
    if (sources.has(hit.e.url) && sources.get(hit.e.url).cache !== hit.e.cache) throw new Error(`${url}: two cache files`);
    sources.set(hit.e.url, hit.e);
    fs.copyFileSync(path.join(hit.dir, hit.e.cache), path.join(G, hit.e.cache));
  }
  for (const c of cited) {
    if (!used.includes(c)) throw new Error(`${d.rel}: footnote ${c} has no References entry`);
    if (/^probe-\d+$/.test(c)) citedProbeIds.add(c);
  }
  docMeta[id] = { doc: d.rel, claims: dClaims.length, lines_kept: sorted.length };
  for (const c of dClaims) {
    claims.push({
      doc: d.rel,
      docId: id,
      doc_line: c.i + 1,
      claim: relabel(c.claim),
      context: relabel(lines[c.i]).slice(0, 2200),
      change: c.change,
      ...(c.note ? { note: c.note } : {}),
    });
  }
});

push('## References');
let cur = null;
for (const r of refsOut) {
  if (r.id !== cur) {
    push('');
    push(`### ${r.id}: \`${r.rel.replace(/^knowledge\//, '')}\``);
    cur = r.id;
  }
  push(r.text);
}

fs.writeFileSync(path.join(G, 'doc.md'), out.map((o) => o.text).join('\n') + '\n');
fs.writeFileSync(path.join(G, 'sources.json'), JSON.stringify([...sources.values()], null, 1) + '\n');

if (citedProbeIds.size) {
  fs.mkdirSync(path.join(G, 'probes'), { recursive: true });
  const probes = fullHarness.probes.filter((p) => citedProbeIds.has(p.probe_id));
  const usedRuntimes = new Set(probes.map((p) => p.runtime));
  const runtimes = Object.fromEntries(Object.entries(fullHarness.runtimes).filter(([k]) => usedRuntimes.has(k)));
  const filteredHarness = { ...fullHarness, runtimes, probes };
  for (const p of probes) {
    const src = path.join(probeDir, 'probes', p.file);
    fs.copyFileSync(src, path.join(G, 'probes', p.file));
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(probeDir, 'probes', 'manifest.json'), 'utf8'))
    .filter((p) => citedProbeIds.has(p.probe_id));
  fs.writeFileSync(path.join(G, 'probes', 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  fs.writeFileSync(path.join(G, 'verdicts', `round-${round}.harness.json`), JSON.stringify(filteredHarness, null, 1) + '\n');
}

const r = spawnSync(process.execPath, [path.join(repo, 'frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs'), 'stage1', G, String(round)], { encoding: 'utf8' });
process.stdout.write(r.stdout + r.stderr);
if (r.status !== 0) process.exit(r.status ?? 1);

let heading = null;
const headAt = [];
out.forEach((o) => { if (o.text.startsWith('## ')) heading = o.text.trim(); headAt.push(heading); });
const n = {};
const placed = claims.map((c) => {
  const i = out.findIndex((o) => o.doc === c.doc && o.line === c.doc_line);
  if (i < 0) throw new Error(`${c.doc}:${c.doc_line} not placed`);
  n[c.docId] = (n[c.docId] ?? 0) + 1;
  return {
    id: `${c.docId}-J${n[c.docId]}`,
    doc: c.doc,
    doc_line: c.doc_line,
    line: i + 1,
    heading: headAt[i],
    change: c.change,
    ...(c.note ? { note: c.note } : {}),
    claim: c.claim,
    context: c.context,
  };
});
fs.writeFileSync(path.join(G, 'verdicts', `round-${round}.input`, 'claims.json'), JSON.stringify({
  sampled: true,
  note: 'Every claim in lines added or changed by commit aa5a49e0 (including moved How it works text and unmarked factual claims in Worked example / Takeaways / Edge cases where noted). doc_line is the line in the doc; line is the line in this doc.md.',
  docs: docMeta,
  sample_size: placed.length,
  claims: placed,
}, null, 1) + '\n');
console.log(`${path.basename(G)} round ${round} | ${spec.docs.length} doc(s) | ${placed.length} claim(s) | ${sources.size} page(s) | ${citedProbeIds.size} probe(s) | doc.md ${fs.statSync(path.join(G, 'doc.md')).size} bytes`);

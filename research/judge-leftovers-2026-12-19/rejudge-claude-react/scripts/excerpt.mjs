// excerpt.mjs: build a judge input from excerpts of typed docs (re-judge of 37d3e97f, rejudge-claude-react). An unchanged copy of
// research/judge-leftovers-2026-12-19/judge-claude-t5b/scripts/excerpt.mjs; its own header follows.
// (t5b header) excerpt.mjs: build a judge input from excerpts of typed docs (judge of dd669f91, eff797f4 and 8380ae32; judge-claude-t5b).
// A copy of research/judge-leftovers-2026-12-19/rejudge-claude/scripts/excerpt.mjs with four changes, marked "t5b":
//   a. spec.sourceDirs: run folders (sources.json + cache/) searched for saved pages before the typed-docs-judge folders;
//   b. spec.probes = { dir, harness } or a list of them: the probes a doc cites ([^probe-nn]) are copied from <dir>/probes/
//      and their rows from <dir>/<harness>; only the cited probes, not the whole folder;
//   c. a doc under knowledge/nextjs/ takes its own folder from research/nextjs/typed-docs-judge-2026-12-19/ only.
//   d. an item { range: [a, b] } keeps doc lines a..b (1-based, inclusive) as context, such as a whole recorded-output block.
// The notes below are the copied script's own.
// A copy of research/react/typed-docs-judge-2026-12-19/scripts/excerpt.mjs with four changes:
//   1. the output folder is an argument;
//   2. saved pages are also looked up in research/nodejs/app-findings-judge-2026-12-19/ (for knowledge/nodejs/ docs),
//      and in every folder of the two typed-docs-judge runs (per-doc folders first, then group and patch-round folders);
//   3. an item may give `to` (text that ends the claim) for a claim whose ✅ sits on another line, such as a table row
//      under "All rows ✅[^x]"; `note` is copied into claims.json;
//   4. each item may carry `change` (which commit or review item wrote it), copied into claims.json.
// usage: node excerpt.mjs <repo> <spec.json> <out-dir>
// spec: { round, title, docs: [ { rel, items: [ { from, to?, at?, change?, note? } | { line, at? } ] } ] }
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

// every saved page, by URL: per-doc folders first, then the other folders of both runs, then the nodejs app-findings run
const global = new Map();
const addIndex = (dir) => {
  const f = path.join(dir, 'sources.json');
  if (!fs.existsSync(f)) return;
  for (const e of JSON.parse(fs.readFileSync(f, 'utf8'))) {
    if (!e.cache || !fs.existsSync(path.join(dir, e.cache))) continue;
    for (const u of [e.url, e.normalized]) if (u && !global.has(u)) global.set(u, { e, dir });
  }
};
const runDirs = ['react', 'nextjs'].map((t) => path.join(repo, 'research', t, 'typed-docs-judge-2026-12-19'));
for (const d of spec.sourceDirs ?? []) addIndex(path.join(repo, d)); // t5b (a)
for (const late of [false, true]) {
  for (const b of runDirs) for (const s of fs.readdirSync(b)) {
    const isLate = /^(g-|r\d)/.test(s);
    if (isLate === late && fs.statSync(path.join(b, s)).isDirectory()) addIndex(path.join(b, s));
  }
}
const nodeRun = path.join(repo, 'research', 'nodejs', 'app-findings-judge-2026-12-19');
for (const d of [nodeRun, path.join(nodeRun, 'r3-patched'), path.join(nodeRun, 'r2-patched')]) if (fs.existsSync(d)) addIndex(d);

const out = [];
const push = (text, doc = null, line = null) => out.push({ text, doc, line });
push(`# Judge input: ${spec.title}`);
push('');
push(`This file holds excerpts of ${spec.docs.length} docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own \`## \` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (\`[^D1-…]\`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. \`claims.json\` lists the claims to ground, each with its doc and line.`);
push('');

const sources = new Map(); const probes = new Map(); let harness = null; const claims = []; const docMeta = {};
const refsOut = [];
spec.docs.forEach((d, di) => {
  const id = `D${di + 1}`;
  const slug = path.basename(d.rel, '.md');
  const P = (d.rel.startsWith('knowledge/nextjs/') ? [runDirs[1]] : runDirs).map((b) => path.join(b, slug)).find((p) => fs.existsSync(path.join(p, 'sources.json'))); // t5b (c)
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
    if (it.range) { for (let k = it.range[0] - 1; k < it.range[1]; k++) keep.add(k); continue; } // t5b (d): keep doc lines range[0]..range[1]
    const key = it.from ?? it.line;
    const i = it.at ? (lines[it.at - 1]?.includes(key) ? it.at - 1 : (() => { throw new Error(`${d.rel}:${it.at} lacks the text`); })()) : findLine(key);
    keep.add(i);
    if (lines[i].startsWith('|')) { let t = i; while (t > 0 && lines[t - 1].startsWith('|')) t--; keep.add(t); if (lines[t + 1]?.startsWith('|')) keep.add(t + 1); }
    if (it.from) {
      const L = lines[i]; const a = L.indexOf(it.from);
      let claim;
      if (it.to) {
        const b = L.indexOf(it.to, a);
        if (b < 0) throw new Error(`${d.rel}: "${it.to.slice(0, 50)}" not after "${it.from.slice(0, 50)}"`);
        claim = L.slice(a, b + it.to.length);
      } else {
        const m = L.slice(a).match(/^[\s\S]*?✅(?:\[\^[\w.-]+\])+(?:\s*✅(?:\[\^[\w.-]+\])+)*/);
        if (!m) throw new Error(`${d.rel}: no ✅ after "${it.from.slice(0, 50)}"`);
        claim = m[0];
      }
      dClaims.push({ i, claim, change: it.change ?? null, note: it.note ?? null });
    }
  }
  push(`## [${id}] ${lines.find((l) => /^# /.test(l)).slice(2)}`, d.rel, null);
  push(`Doc ${id}: \`${d.rel}\` · type: ${field('type')} · status: ${field('status')} · applies-to: ${field('applies-to')}`);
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
    const own = P ? JSON.parse(fs.readFileSync(path.join(P, 'sources.json'), 'utf8')).find((e) => (e.url === url || e.normalized === url) && e.cache && fs.existsSync(path.join(P, e.cache))) : null;
    const hit = own ? { e: own, dir: P } : global.get(url);
    if (!hit) throw new Error(`${d.rel}: no saved page for ${url}`);
    if (sources.has(hit.e.url) && sources.get(hit.e.url).cache !== hit.e.cache) throw new Error(`${url}: two cache files`);
    sources.set(hit.e.url, hit.e);
    fs.copyFileSync(path.join(hit.dir, hit.e.cache), path.join(G, hit.e.cache));
  }
  for (const c of cited) if (!used.includes(c) && !/^probe-\d+$/.test(c)) throw new Error(`${d.rel}: footnote ${c} has no References entry`);
  const citedProbes = [...cited].filter((c) => /^probe-\d+$/.test(c));
  if (citedProbes.length) { // t5b (b)
    if (!spec.probes) throw new Error(`${d.rel}: cites ${citedProbes.join(', ')} but the spec names no probes folder`);
    // t5b (b'): spec.probes may be a list of { dir, harness }; each cited probe is taken from the first folder that ran it
    const sets = [].concat(spec.probes).map((sp) => ({ sp, pd: path.join(repo, sp.dir), hh: JSON.parse(fs.readFileSync(path.join(repo, sp.dir, sp.harness), 'utf8')) }));
    if (!harness) harness = { ...sets[0].hh, probes: [], runtimes: Object.assign({}, ...sets.map((x) => x.hh.runtimes ?? {})), provenance: sets.map((x) => `${x.sp.dir}/${x.sp.harness}`).join(' + ') + ', rows of the cited probes only' };
    for (const id of citedProbes) {
      const set = sets.find((x) => x.hh.probes.some((p) => p.probe_id === id));
      if (!set) throw new Error(`${id}: not in ${sets.map((x) => x.sp.harness).join(', ')}`);
      const row = set.hh.probes.find((p) => p.probe_id === id);
      probes.set(row.file, fs.readFileSync(path.join(set.pd, 'probes', row.file), 'utf8'));
      if (!harness.probes.some((q) => q.probe_id === id)) harness.probes.push(sets.length > 1 ? { ...row, from: set.sp.dir } : row);
    }
  }
  docMeta[id] = { doc: d.rel, claims: dClaims.length, lines_kept: sorted.length };
  for (const c of dClaims) claims.push({ doc: d.rel, docId: id, doc_line: c.i + 1, claim: relabel(c.claim), context: relabel(lines[c.i]).slice(0, 1200), change: c.change, note: c.note });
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
  return { id: `${c.docId}-J${n[c.docId]}`, doc: c.doc, doc_line: c.doc_line, line: i + 1, heading: headAt[i], change: c.change, ...(c.note ? { note: c.note } : {}), claim: c.claim, context: c.context };
});
fs.writeFileSync(path.join(G, 'verdicts', `round-${round}.input`, 'claims.json'), JSON.stringify({
  sampled: true,
  note: 'The claims written or rewritten since an earlier judge round, in the passages shown: not a random sample, every changed claim of these passages. doc_line is the line in the doc; line is the line in this doc.md. change says which edit wrote the claim; note, when present, says where its citation sits.',
  docs: docMeta, sample_size: placed.length, claims: placed,
}, null, 1) + '\n');
console.log(`${path.basename(G)} round ${round} | ${spec.docs.length} docs | ${placed.length} claims | ${sources.size} pages | doc.md ${fs.statSync(path.join(G, 'doc.md')).size} bytes`);

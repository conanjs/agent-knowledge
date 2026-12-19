// analyze.mjs: list the ✅ claims each React / Next.js typed doc adds beyond the deep dives (T-bda7xm).
// usage: node analyze.mjs <repo> <out.json>
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, outFile] = process.argv.slice(2);
const { referenceEntries } = await import(pathToFileURL(path.join(repo, 'frameworks/knowledge/tools/classify-source/classify-source.mjs')).href);

// claimsOf: copied from evaluate-research.mjs (not exported), so the claims match what stage1 --sample sees.
function claimsOf(text) {
  const SKIP = /^## (References|Related|Verification status)\b/i;
  const CITE = /\s*((?:\[\^?[\w.-]+\])+|\(\[[^\]]+\]\([^)]+\)\))?/y;
  const claims = []; let heading = null; let skip = false; let fence = false;
  text.replace(/\r\n/g, '\n').split('\n').forEach((line, i) => {
    if (line.startsWith('```')) fence = !fence;
    if (fence) return;
    if (line.startsWith('## ')) { heading = line.trim(); skip = SKIP.test(line); return; }
    if (skip || heading === null || !line.includes('✅') || /✅\s*=/.test(line)) return;
    let start = 0;
    for (const m of line.matchAll(/✅/g)) {
      CITE.lastIndex = m.index + 1;
      const end = CITE.exec(line) ? CITE.lastIndex : m.index + 1;
      const seg = line.slice(start, end);
      const cut = Math.max(seg.lastIndexOf('|'), seg.lastIndexOf('. ', Math.max(0, seg.length - (end - m.index) - 2)));
      const claim = (cut >= 0 ? seg.slice(cut + 1) : seg).replace(/^[\s|]+|[\s|]+$/g, '');
      claims.push({ line: i + 1, heading, claim, context: line.trim().slice(0, 1200) });
      start = end;
    }
  });
  return claims;
}

const refsText = (text) => {
  const clean = text.replace(/\r\n/g, '\n').replace(/^(`{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, '');
  return clean.match(/^## References[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] ?? '';
};
const normUrl = (u) => u.split('#')[0].replace(/\/$/, '');
function labelMap(text) { // footnote label -> { urls, local }
  const m = new Map();
  for (const e of referenceEntries(refsText(text))) for (const l of e.labels) m.set(l, { urls: e.urls.map(normUrl), local: false });
  for (const line of refsText(text).split('\n')) {
    if (!/^[-*] /.test(line) || /https?:\/\//.test(line)) continue;
    for (const x of line.matchAll(/\[\^([\w-]+)\]/g)) m.set(x[1], { urls: [], local: true, entry: line.slice(0, 160) });
  }
  return m;
}
const labelsOfClaim = (c) => {
  const tail = c.claim.slice(c.claim.lastIndexOf('✅'));
  return [...tail.matchAll(/\[\^([\w.-]+)\]/g)].map((x) => x[1]);
};

const STOP = new Set('that this with from have when which their they them then than into only also does each were will would there these those what your about after before other while where being been more most some such over under same both must should could just like used uses using since every very much many make makes made through without within'.split(' '));
const words = (s) => new Set(s.toLowerCase().replace(/\[\^[\w.-]+\]|✅|⚠️/g, ' ').match(/[a-z0-9_.$@/-]{3,}/g)?.map((w) => w.replace(/[.,;:]+$/, '')).filter((w) => w.length >= 3 && !STOP.has(w)) ?? []);

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const kdocs = ['react', 'nextjs'].flatMap((t) => walk(path.join(repo, 'knowledge', t))).filter((f) => f.endsWith('.md') && !f.endsWith('index.md'));
const isDeep = (f) => /^schema:\s*deep-dive\/v1/m.test(fs.readFileSync(f, 'utf8'));
const deepFiles = kdocs.filter(isDeep);
const runs = ['react', 'nextjs'].flatMap((t) => fs.readdirSync(path.join(repo, 'research', t)).filter((r) => /-2026-12-16$/.test(r) && fs.existsSync(path.join(repo, 'research', t, r, 'doc.md'))).map((r) => `research/${t}/${r}`));
deepFiles.push(...runs.map((r) => path.join(repo, r, 'doc.md')));

// URL -> saved page, across all runs
const pages = new Map();
for (const r of runs) {
  for (const e of JSON.parse(fs.readFileSync(path.join(repo, r, 'sources.json'), 'utf8'))) {
    if (e.status !== 200 || !e.cache) continue;
    const u = normUrl(String(e.normalized ?? e.url));
    if (!pages.has(u)) pages.set(u, []);
    pages.get(u).push({ run: r, cache: e.cache, exists: fs.existsSync(path.join(repo, r, e.cache)) });
  }
}

const deepClaims = [];
for (const f of deepFiles) {
  const t = fs.readFileSync(f, 'utf8'); const lm = labelMap(t);
  for (const c of claimsOf(t)) {
    const urls = labelsOfClaim(c).flatMap((l) => lm.get(l)?.urls ?? []);
    deepClaims.push({ file: path.relative(repo, f), urls: new Set(urls), w: words(c.claim), cw: words(c.context), claim: c.claim });
  }
}

const typed = kdocs.filter((f) => !isDeep(f));
const result = [];
for (const f of typed.sort()) {
  const t = fs.readFileSync(f, 'utf8'); const lm = labelMap(t);
  const derived = t.match(/^derived-from:\s*\[(.*)\]/m)?.[1] ?? '';
  const claims = claimsOf(t).map((c) => {
    const labels = labelsOfClaim(c);
    const urls = labels.flatMap((l) => lm.get(l)?.urls ?? []);
    const local = labels.filter((l) => lm.get(l)?.local);
    const unresolved = labels.filter((l) => !lm.has(l));
    const w = words(c.claim);
    let best = 0; let bestAny = 0; let bestFile = null; let bestCtx = 0; let bestClaim = null;
    for (const d of deepClaims) {
      const inter = [...w].filter((x) => d.w.has(x)).length;
      const score = w.size ? inter / w.size : 0;
      const ci = [...w].filter((x) => d.cw.has(x)).length;
      const cscore = w.size ? ci / w.size : 0;
      if (score > bestAny) bestAny = score;
      const same = urls.some((u) => d.urls.has(u));
      if (same && score > best) { best = score; bestFile = d.file; }
      if (same && cscore > bestCtx) { bestCtx = cscore; bestClaim = d.claim; }
    }
    const uncached = urls.filter((u) => !pages.has(u));
    return { ...c, labels, urls, local, unresolved, uncached, words: w.size, cover_same_url: Number(best.toFixed(2)), cover_any: Number(bestAny.toFixed(2)), cover_ctx: Number(bestCtx.toFixed(2)), best_file: bestFile, best_claim: bestClaim };
  });
  result.push({ doc: path.relative(repo, f).split(path.sep).join('/'), derived, claims });
}
fs.writeFileSync(outFile, JSON.stringify({ pages: Object.fromEntries(pages), result }, null, 1));
for (const d of result) {
  const n = d.claims.length;
  const localOnly = d.claims.filter((c) => !c.urls.length && c.local.length).length;
  const buckets = [0.5, 0.6, 0.7, 0.8].map((th) => d.claims.filter((c) => c.urls.length && c.cover_ctx < th).length);
  const unc = d.claims.filter((c) => c.uncached.length).length;
  console.log(`${d.doc} | ${n} claims | local-only ${localOnly} | added(<.5/.6/.7/.8) ${buckets.join('/')} | uncached-url claims ${unc} | unresolved ${d.claims.filter((c) => c.unresolved.length).length}`);
}

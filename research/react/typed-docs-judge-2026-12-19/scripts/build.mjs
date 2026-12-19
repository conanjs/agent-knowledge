// build.mjs: build one typed doc's judge round the way evaluate-research.mjs stage1 builds a deep dive's (T-bda7xm).
// usage: node build.mjs <repo> <analysis.json> <doc rel path, e.g. knowledge/react/core/effects.md> <round> <k> <seed> [--pool-from <claims json>]
// Writes <repo>/research/<react|nextjs>/typed-docs-judge-2026-12-19/<slug>/: doc.md, sources.json, cache/, probes/,
// verdicts/round-<n>.harness.json, then runs stage1 and writes claims.json (the sample of added claims) into the input.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const [repo, analysisFile, docRel, round, kArg, seedArg] = process.argv.slice(2);
const poolFromIdx = process.argv.indexOf('--pool-from');
const A = JSON.parse(fs.readFileSync(analysisFile, 'utf8'));
const entry = A.result.find((d) => d.doc === docRel);
if (!entry) throw new Error(`no analysis for ${docRel}`);
const topicRoot = docRel.split('/')[1];
const slug = path.basename(docRel, '.md');
const RUN = path.join(repo, 'research', topicRoot, 'typed-docs-judge-2026-12-19', slug);
const n = Number(round);

const DEEP_TO_RUN = {
  'react/core/react-core-deep-dive.md': 'research/react/core-2026-12-16',
  'react/core/refs-hooks-and-hydration-deep-dive.md': 'research/react/refs-hooks-and-hydration-2026-12-16',
  'react/data-fetching/data-fetching-libraries-deep-dive.md': 'research/react/data-fetching-2026-12-16',
  'react/data-fetching/rtk-query-with-app-router-deep-dive.md': 'research/react/rtk-query-with-app-router-2026-12-16',
  'react/state-management/state-management-deep-dive.md': 'research/react/state-management-2026-12-16',
  'react/ui-libraries/primitives-in-server-components-deep-dive.md': 'research/react/primitives-in-server-components-2026-12-16',
  'react/ui-libraries/ui-libraries-deep-dive.md': 'research/react/ui-libraries-2026-12-16',
  'nextjs/build-and-deployment/build-and-deployment-deep-dive.md': 'research/nextjs/build-and-deployment-2026-12-16',
  'nextjs/data-and-caching/data-and-caching-deep-dive.md': 'research/nextjs/data-and-caching-2026-12-16',
  'nextjs/metadata-and-assets/metadata-and-assets-deep-dive.md': 'research/nextjs/metadata-and-assets-2026-12-16',
  'nextjs/rendering-and-routing/client-cache-connection-and-i18n-deep-dive.md': 'research/nextjs/client-cache-connection-and-i18n-2026-12-16',
  'nextjs/rendering-and-routing/rendering-and-routing-deep-dive.md': 'research/nextjs/rendering-and-routing-2026-12-16',
};
const preferred = entry.derived.split(',').map((s) => DEEP_TO_RUN[s.trim()]).filter(Boolean);
const runs = Object.values(DEEP_TO_RUN);

// Saved pages: sources.json entries, plus pages fetch-source.mjs saved whose entry a parallel worker overwrote (their header has all we need).
const normUrl = (u) => String(u).split('#')[0].replace(/\/$/, '');
const saved = new Map(); // url -> [{ run, entry }]
const add = (u, run, e) => { const k = normUrl(u); if (!saved.has(k)) saved.set(k, []); saved.get(k).push({ run, entry: e }); };
for (const r of runs) {
  const idx = JSON.parse(fs.readFileSync(path.join(repo, r, 'sources.json'), 'utf8'));
  const listed = new Set(idx.map((e) => e.cache));
  for (const e of idx) if (e.status === 200 && e.cache && fs.existsSync(path.join(repo, r, e.cache))) add(e.normalized ?? e.url, r, e);
  const cdir = path.join(repo, r, 'cache');
  if (!fs.existsSync(cdir)) continue;
  for (const f of fs.readdirSync(cdir)) {
    if (listed.has(`cache/${f}`)) continue;
    const raw = fs.readFileSync(path.join(cdir, f), 'utf8');
    const src = raw.match(/^SOURCE: (\S+)/m)?.[1]; const fetched = raw.match(/^FETCHED: (\S+)/m)?.[1]; const sha = raw.match(/^SHA256: ([0-9a-f]{64})/m)?.[1];
    if (!src) continue;
    add(src, r, { url: src, normalized: src, cache: `cache/${f}`, fetched, status: 200, sha256: sha, comments_from_line: null,
      note: `saved by fetch-source.mjs in ${r} but missing from its sources.json (entry overwritten by a parallel worker); rebuilt from the page's header` });
  }
}
// Hosts the doc rewrote after the run: github.com/facebook/react now redirects to github.com/react/react.
const ALIASES = [[/^https:\/\/github\.com\/react\/react\//, 'https://github.com/facebook/react/']];
const pick = (u) => {
  let k = normUrl(u); let alias = null;
  if (!saved.has(k)) for (const [re, to] of ALIASES) if (re.test(k) && saved.has(k.replace(re, to))) { alias = k.replace(re, to); k = alias; }
  const c = saved.get(k);
  if (!c) return null;
  const best = c.find((x) => preferred.includes(x.run)) ?? c.find((x) => x.run.startsWith(`research/${topicRoot}/`)) ?? c[0];
  return { ...best, alias };
};

fs.mkdirSync(path.join(RUN, 'cache'), { recursive: true });
fs.mkdirSync(path.join(RUN, 'verdicts'), { recursive: true });
const text = fs.readFileSync(path.join(repo, docRel), 'utf8');
fs.writeFileSync(path.join(RUN, 'doc.md'), text);
const docUrls = new Set([...text.matchAll(/https?:\/\/[^\s)>\]`"'|]+/g)].map((m) => m[0].replace(/[.,;:]+$/, '').split('#')[0]));
const index = []; const missing = [];
for (const u of docUrls) {
  const p = pick(u);
  if (!p) { missing.push(u); continue; }
  const src = path.join(repo, p.run, p.entry.cache);
  const dstName = p.entry.cache;
  if (fs.existsSync(path.join(RUN, dstName)) && fs.readFileSync(path.join(RUN, dstName), 'utf8') !== fs.readFileSync(src, 'utf8')) throw new Error(`cache name clash ${dstName}`);
  fs.copyFileSync(src, path.join(RUN, dstName));
  const e = { ...p.entry, url: u, normalized: u, saved_in: p.run };
  if (p.alias) e.note = `saved under ${p.alias}, which redirects to this URL (github.com/facebook/react moved to github.com/react/react)`;
  index.push(e);
}
fs.writeFileSync(path.join(RUN, 'sources.json'), JSON.stringify(index, null, 1) + '\n');

// Probes the doc cites by their run path.
const probeRefs = [...text.matchAll(/research\/(react|nextjs)\/([\w-]+-2026-12-16)\/probes\/(probe-\d+)\.js/g)];
const probeRuns = new Set(probeRefs.map((m) => `research/${m[1]}/${m[2]}`));
if (probeRuns.size > 1) throw new Error(`probes from several runs: ${[...probeRuns]}`);
for (const pr of probeRuns) {
  fs.mkdirSync(path.join(RUN, 'probes'), { recursive: true });
  for (const m of probeRefs) fs.copyFileSync(path.join(repo, pr, 'probes', `${m[3]}.js`), path.join(RUN, 'probes', `${m[3]}.js`));
  const hs = fs.readdirSync(path.join(repo, pr, 'verdicts')).filter((f) => /^round-\d+\.harness\.json$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  const h = JSON.parse(fs.readFileSync(path.join(repo, pr, 'verdicts', hs.at(-1)), 'utf8'));
  h.probes = (h.probes ?? []).filter((p) => probeRefs.some((m) => m[3] === p.probe_id));
  h.note = `copied from ${pr}/verdicts/${hs.at(-1)}, the run's last harness result; only the probes this doc cites`;
  fs.writeFileSync(path.join(RUN, 'verdicts', `round-${n}.harness.json`), JSON.stringify(h, null, 1) + '\n');
}

const r = spawnSync(process.execPath, [path.join(repo, 'frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs'), 'stage1', RUN, String(n)], { encoding: 'utf8' });
process.stdout.write(r.stdout + r.stderr);

// The sample: stage1 --sample's own algorithm (strata by `## ` heading, mulberry32), over the claims the doc adds beyond the deep dives.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function sample(claims, k, seed, include) {
  const strata = new Map();
  for (const c of claims) strata.set(c.heading, [...(strata.get(c.heading) ?? []), c]);
  const total = claims.length; k = Math.min(k, total);
  const quota = new Map([...strata].map(([h, v]) => [h, (k * v.length) / total]));
  const alloc = new Map([...quota].map(([h, q]) => [h, Math.floor(q)]));
  if (k >= strata.size) for (const h of alloc.keys()) alloc.set(h, Math.max(1, alloc.get(h)));
  const sum = () => [...alloc.values()].reduce((x, y) => x + y, 0);
  while (sum() > k) {
    const h = [...alloc.keys()].reduce((a, b) => ((alloc.get(b) - quota.get(b)) > (alloc.get(a) - quota.get(a)) ? b : a));
    alloc.set(h, alloc.get(h) - 1);
  }
  for (const h of [...quota.keys()].sort((a, b) => (quota.get(b) % 1) - (quota.get(a) % 1))) {
    if (sum() >= k) break;
    if (alloc.get(h) < strata.get(h).length) alloc.set(h, alloc.get(h) + 1);
  }
  const rnd = mulberry32(seed); const picked = [];
  for (const [h, pool] of strata) {
    const forced = [];
    for (const r of include) {
      const re = new RegExp(r);
      const hit = pool.find((c) => re.test(c.claim) && !forced.includes(c)) ?? pool.find((c) => re.test(c.context) && !forced.includes(c));
      if (hit) forced.push(hit);
    }
    const rest = pool.filter((c) => !forced.includes(c));
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    picked.push(...forced, ...rest.slice(0, Math.max(0, alloc.get(h) - forced.length)));
  }
  picked.sort((a, b) => a.line - b.line);
  return {
    doc_claims: total, sample_size: picked.length, seed,
    strata: Object.fromEntries([...strata].map(([h, v]) => [h, [v.length, picked.filter((c) => c.heading === h).length]])),
    claims: picked.map((c, i) => ({ id: `S${i + 1}`, line: c.line, heading: c.heading, claim: c.claim, context: c.context })),
  };
}
const TH = 0.6;
let pool;
if (poolFromIdx > 0) pool = JSON.parse(fs.readFileSync(process.argv[poolFromIdx + 1], 'utf8'));
else pool = entry.claims.filter((c) => (c.urls.length ? c.cover_ctx < TH : (c.local.length && !c.local.every((l) => /^lab/.test(l)) && c.cover_any < TH)));
const k = Number(kArg); const seed = Number(seedArg);
const s = sample(pool, k, seed, []);
const out = {
  doc_claims: entry.claims.length, pool: pool.length,
  pool_rule: `the doc's ✅ claims that add to the deep dives: fewer than ${TH * 100}% of the claim's words appear in a deep-dive line that cites the same page; claims citing only the lab are left out (not checkable)`,
  sample_size: s.sample_size, seed, strata: s.strata, claims: s.claims,
};
const input = path.join(RUN, 'verdicts', `round-${n}.input`);
fs.writeFileSync(path.join(input, 'claims.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`${docRel} | pool ${pool.length} of ${entry.claims.length} claims | sample ${s.sample_size}, seed ${seed} | pages ${index.length}, missing ${missing.length}${missing.length ? ': ' + missing.join(' ') : ''}`);

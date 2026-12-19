// Usage: node round-3-prepare.mjs [slug ...]
// Inventory every remaining added Next.js claim; build selected per-doc round-3 inputs.
// Keeps original round-1 evidence and samples intact. Never fetches pages.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const repo = process.cwd();
const base = 'research/nextjs/typed-docs-judge-2026-12-19';
const analysis = `${base}/round-3-analysis.json`;
const a = JSON.parse(fs.readFileSync(analysis, 'utf8'));
const r2 = JSON.parse(fs.readFileSync(`${base}/r2-patched/verdicts/round-2.input/claims.json`, 'utf8'));
// Joined/excerpt inputs prefix footnotes with Dn-. Compare claim text, not shifted line numbers.
const norm = s => s.replace(/\[\^D\d+-/g, '[^').replace(/\s+/g, ' ').trim();
fs.mkdirSync(`${base}/round-3-pools`, { recursive: true });
const inventory = [];
for (const d of a.result.filter(d => d.doc.startsWith('knowledge/nextjs/'))) {
  const slug = path.basename(d.doc, '.md');
  const r1 = JSON.parse(fs.readFileSync(`${base}/${slug}/verdicts/round-1.input/claims.json`, 'utf8'));
  const old = new Set([...r1.claims, ...r2.claims.filter(c => c.doc === d.doc)].map(c => norm(c.claim)));
  const added = d.claims.filter(c => c.urls.length ? c.cover_ctx < .6 : c.local.length && !c.local.every(l => /^lab/.test(l)) && c.cover_any < .6);
  const pool = added.filter(c => !old.has(norm(c.claim)));
  const poolFile = `${base}/round-3-pools/${slug}.json`;
  fs.writeFileSync(poolFile, JSON.stringify(pool, null, 1) + '\n');
  inventory.push({ doc: d.doc, added: added.length, previously_judged_exact: added.length - pool.length, remaining: pool.length, pool: poolFile });
  if (process.argv.slice(2).includes(slug) || (process.argv.includes('--all') && slug !== 'build-and-config-reference')) {
    const r = spawnSync(process.execPath, ['research/react/typed-docs-judge-2026-12-19/scripts/build.mjs', repo, analysis, d.doc, '3', String(pool.length), '20261219', '--pool-from', poolFile], {encoding:'utf8'});
    console.log(r.stdout, r.stderr);
    if (r.status !== 0) throw new Error(`build failed: ${slug}`);
  }
}
fs.writeFileSync(`${base}/round-3-inventory.json`, JSON.stringify(inventory, null, 1) + '\n');
console.log(inventory.map(x => `${x.doc}: ${x.remaining}`).join('\n'));

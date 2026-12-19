// tally.mjs: per-doc results of a judge round over joined inputs (and the effects.md pilot).
// usage: node tally.mjs <repo> <round> [--json out.json]
import fs from 'node:fs';
import path from 'node:path';

const [repo, round] = process.argv.slice(2);
const ji = process.argv.indexOf('--json');
const rows = []; const perDoc = {};
for (const t of ['react', 'nextjs']) {
  const base = path.join(repo, 'research', t, 'typed-docs-judge-2026-12-19');
  for (const g of fs.readdirSync(base)) {
    const vf = path.join(base, g, 'verdicts', `round-${round}.json`);
    if (!fs.existsSync(vf)) continue;
    const v = JSON.parse(fs.readFileSync(vf, 'utf8'));
    const cj = JSON.parse(fs.readFileSync(path.join(base, g, 'verdicts', `round-${round}.input`, 'claims.json'), 'utf8'));
    const docOf = new Map(); const idDoc = {};
    if (cj.docs) { for (const [id, m] of Object.entries(cj.docs)) idDoc[id] = m.doc; for (const c of cj.claims) docOf.set(c.id, c.doc); }
    else { const d = fs.readFileSync(path.join(base, g, 'doc.md'), 'utf8'); for (const c of cj.claims) docOf.set(c.id, `knowledge/${t}/${g}`); idDoc.D1 = null; }
    const single = !cj.docs;
    const docFor = (x) => {
      if (single) return `pilot:${t}/${g}`;
      const m = String(x ?? '').match(/\[?(D\d+)\]?/);
      return m ? idDoc[m[1]] : null;
    };
    const s = v.rubric_scores ?? {};
    rows.push(`${t}/${g} | judge ${v.verdict}${v.final ? ` final ${v.final.verdict}` : ''} ${v.overall_score} (${s.citation_integrity}/${s.rank_compliance}/${s.factual_grounding}/${s.diataxis_rigor}) | ${(v.claim_checks ?? []).length} checks`);
    for (const c of v.claim_checks ?? []) {
      const doc = single ? `pilot:${t}/${g}` : (docOf.get(c.id) ?? docFor(c.id) ?? docFor(c.section) ?? '?');
      const p = (perDoc[doc] ??= { group: `${t}/${g}`, checks: 0, pass: 0, by: {}, sev: {}, findings: [], other: [] });
      p.checks++;
      p.by[c.verdict] = (p.by[c.verdict] ?? 0) + 1;
      if (['entails', 'observed'].includes(c.verdict)) p.pass++;
      if (c.severity && c.severity !== 'none') { p.sev[c.severity] = (p.sev[c.severity] ?? 0) + 1; p.findings.push({ id: c.id, section: c.section, severity: c.severity, verdict: c.verdict, claim: c.claim, page_says: c.page_says, note: c.note }); }
    }
    for (const x of v.violations ?? []) {
      if (x.rule === 'grounding') continue;
      const doc = single ? `pilot:${t}/${g}` : (docFor(x.section) ?? `group:${t}/${g}`);
      (perDoc[doc] ??= { group: `${t}/${g}`, checks: 0, pass: 0, by: {}, sev: {}, findings: [], other: [] }).other.push(x);
    }
  }
}
console.log(rows.join('\n'));
console.log('');
for (const [doc, p] of Object.entries(perDoc).sort()) {
  const cf = p.sev.CRITICAL_FAIL ?? 0; const w = p.sev.WARN ?? 0; const sw = p.sev.SOFT_WARN ?? 0;
  const oc = p.other.filter((x) => x.severity === 'CRITICAL_FAIL').length;
  console.log(`${doc} | ${p.pass}/${p.checks} pass | CRITICAL_FAIL ${cf} WARN ${w} SOFT_WARN ${sw} | other violations ${p.other.length} (${oc} critical) | doc verdict ${cf + oc ? 'FAIL' : 'PASS'}`);
}
if (ji > 0) fs.writeFileSync(process.argv[ji + 1], JSON.stringify(perDoc, null, 1));

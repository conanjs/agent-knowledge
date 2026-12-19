// finish-verdict.mjs: fills the arithmetic of a hand-written verdict (judge-claude-t5b; copied unchanged into rejudge-claude-react), so no count or mean is typed by hand.
// usage: node finish-verdict.mjs <verdict.json>
// It sets coverage.* from claim_checks (role 6 or not; no_cache and not_checkable counted apart), overall_score as the mean
// of the four rubric scores rounded to two decimals, and checks that verdict is PASS only with no CRITICAL_FAIL among
// claim_checks and violations and every score at least 4. It changes nothing else.
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: node finish-verdict.mjs <verdict.json>'); process.exit(2); }
const v = JSON.parse(fs.readFileSync(file, 'utf8'));
const cc = v.claim_checks ?? [];
const r6 = cc.filter((c) => c.role === 6);
const r15 = cc.filter((c) => c.role !== 6);
v.coverage = {
  sampled: v.coverage?.sampled ?? true,
  claims_roles_1_5: r15.length, checked_roles_1_5: r15.length,
  claims_role_6: r6.length, checked_role_6: r6.length,
  no_cache: cc.filter((c) => c.verdict === 'no_cache').length,
  not_checkable: cc.filter((c) => c.verdict === 'not_checkable').length,
};
const s = Object.values(v.rubric_scores);
v.overall_score = Math.round((s.reduce((a, b) => a + b, 0) / s.length) * 100) / 100;
const critical = [...cc.map((c) => c.severity), ...(v.violations ?? []).map((x) => x.severity)].includes('CRITICAL_FAIL');
const pass = !critical && s.every((x) => x >= 4);
if ((v.verdict === 'PASS') !== pass) { console.error(`${file}: verdict ${v.verdict}, but the rules give ${pass ? 'PASS' : 'FAIL'}`); process.exit(1); }
fs.writeFileSync(file, JSON.stringify(v, null, 2) + '\n');
const by = {};
for (const c of cc) by[c.verdict] = (by[c.verdict] ?? 0) + 1;
console.log(`${file}: ${v.verdict} ${v.overall_score} (${Object.values(v.rubric_scores).join(' / ')}); claims ${JSON.stringify(by)}`);

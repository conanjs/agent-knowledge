// Set each knowledge-doc's "Verified: n claims" to the number of ✅ marks outside the Verification status line.
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
  const p = path.join(dir, f); let s = fs.readFileSync(p, 'utf8');
  if (!s.includes('schema: knowledge-doc/v1')) continue;
  const body = s.split('\n').filter((l) => !l.startsWith('- Verified:')).join('\n');
  const n = (body.match(/✅/g) ?? []).length;
  const t = s.replace(/- Verified: \d+ claims? \(✅\)/, `- Verified: ${n} claim${n === 1 ? '' : 's'} (✅)`);
  if (t !== s) { fs.writeFileSync(p, t); console.log('updated', f, n); } else console.log('ok', f, n);
}

import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; const all = []; let bg = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.jsonl'))) {
  const uses = new Map();
  for (const raw of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) {
    if (!raw) continue; let l; try { l = JSON.parse(raw); } catch { continue; }
    const c = l.message?.content; if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type === 'tool_use' && (b.name === 'Bash' || b.name === 'PowerShell')) { uses.set(b.id, { t: Date.parse(l.timestamp), cmd: b.input?.command || '', bgf: !!b.input?.run_in_background }); if (b.input?.run_in_background) bg++; }
      if (b.type === 'tool_result' && uses.has(b.tool_use_id)) { const u = uses.get(b.tool_use_id); const d = (Date.parse(l.timestamp) - u.t) / 1000; if (Number.isFinite(d)) all.push([d, u.cmd.replace(/\s+/g, ' ').slice(0, 150)]); }
    }
  }
}
all.sort((a, b) => b[0] - a[0]);
console.log('background shell calls (not timed here):', bg);
for (const [d, c] of all.slice(0, 18)) console.log(d.toFixed(0).padStart(4), 's', c);
const v = all.filter(([, c]) => /validate-knowledge|verify-before-commit/.test(c)).map(([d]) => d).sort((a, b) => a - b);
const q = p => v[Math.min(v.length - 1, Math.floor(p * v.length))];
console.log('validator/verify calls', v.length, 'p50', q(0.5).toFixed(1), 'p90', q(0.9).toFixed(1), 'max', v[v.length - 1].toFixed(0));

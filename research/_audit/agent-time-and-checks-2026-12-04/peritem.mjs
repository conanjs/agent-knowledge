import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; const since = process.argv[3];
const cat = (name, cmd) => {
  if (name === 'Edit' || name === 'Write') return 'edit';
  if (name === 'WebFetch' || name === 'WebSearch') return 'web';
  if (name !== 'Bash' && name !== 'PowerShell') return 'other';
  if (/validate-knowledge|verify-before-commit|validate-docs/.test(cmd)) return 'checks';
  if (/\bcurl\b|\bgh\b/.test(cmd) && !/docker/.test(cmd)) return 'web';
  if (/docker|run\.sh|\.sh\b|dotnet|java|node |python|go |cargo|bun|deno|psql|kubectl/.test(cmd)) return 'lab';
  return 'shell';
};
const rows = [];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.jsonl'))) {
  const L = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const ts = L.map(l => Date.parse(l.timestamp)).filter(Number.isFinite); if (!ts.length) continue;
  const start = new Date(Math.min(...ts)).toISOString(); if (start < since) continue;
  let p = L.find(l => l.type === 'user')?.message?.content; if (Array.isArray(p)) p = p.map(c => c.text || '').join(' ');
  const ids = [...new Set((String(p).match(/\bT-\d+\b/g) || []))].slice(0, 6).join(' ');
  const uses = new Map(); const s = {};
  for (const l of L) { const c = l.message?.content; if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type === 'tool_use') uses.set(b.id, { t: Date.parse(l.timestamp), k: cat(b.name, b.input?.command || '') });
      if (b.type === 'tool_result' && uses.has(b.tool_use_id)) { const u = uses.get(b.tool_use_id); const d = (Date.parse(l.timestamp) - u.t) / 1000; if (Number.isFinite(d) && d >= 0) s[u.k] = (s[u.k] || 0) + d; } } }
  const wall = (Math.max(...ts) - Math.min(...ts)) / 1000; const tool = Object.values(s).reduce((a, b) => a + b, 0);
  rows.push({ start, ids, wall, s, rest: wall - tool });
}
rows.sort((a, b) => a.start.localeCompare(b.start));
const m = x => ((x || 0) / 60).toFixed(0).padStart(4);
console.log('start(UTC)    items                       wall  lab checks  web edit shell  model+wait');
for (const r of rows) console.log(r.start.slice(5, 16), r.ids.padEnd(26).slice(0, 26), m(r.wall), m(r.s.lab), m(r.s.checks), m(r.s.web), m(r.s.edit), m(r.s.shell), m(r.rest));
const T = k => rows.reduce((a, r) => a + (k === 'wall' ? r.wall : k === 'rest' ? r.rest : (r.s[k] || 0)), 0);
console.log('TOTAL min', ['wall','lab','checks','web','edit','shell','rest'].map(k => k + '=' + (T(k) / 60).toFixed(0)).join(' '));

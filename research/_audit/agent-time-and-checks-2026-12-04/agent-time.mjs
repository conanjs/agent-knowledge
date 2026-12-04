// Per subagent transcript: wall time, and time spent waiting on each kind of tool call
// (tool_use timestamp -> matching tool_result timestamp). Prints a CSV and category totals.
import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2];
const cats = [
  ['validate-urls', /validate-knowledge[^\n]*--urls|validate-docs-urls/],
  ['validate-knowledge', /validate-knowledge/],
  ['verify-before-commit', /verify-before-commit/],
  ['check-docs', /check-docs/],
  ['docker-lab', /docker (run|exec|compose|build)|run\.sh|run-gc\.sh|in-container|\bsh [^\n]*\.sh/],
  ['docker-pull', /docker pull/],
  ['build-run (dotnet/java/node/py/go/cargo/bun)', /\b(dotnet|javac|java |mvn|gradle|node |python|go (run|build|test)|cargo|bun |deno |npm |pnpm )/],
  ['web (curl/gh/fetch)', /\bcurl\b|\bgh \b|\bgh api|wget/],
  ['git', /^\s*(cd [^&]*&&\s*)?git\b/],
];
const rows = []; const total = {}; const byCat = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.jsonl'))) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  if (!lines.length) continue;
  const ts = lines.map(l => Date.parse(l.timestamp)).filter(Number.isFinite);
  const wall = (Math.max(...ts) - Math.min(...ts)) / 1000;
  const first = lines.find(l => l.type === 'user');
  let desc = first?.message?.content; if (Array.isArray(desc)) desc = desc.map(c => c.text || '').join(' ');
  desc = String(desc || '').replace(/\s+/g, ' ').slice(0, 90);
  const uses = new Map(); const per = {};
  for (const l of lines) {
    const c = l.message?.content; if (!Array.isArray(c)) continue;
    for (const b of c) {
      if (b.type === 'tool_use') uses.set(b.id, { t: Date.parse(l.timestamp), name: b.name, cmd: b.input?.command || '' });
      if (b.type === 'tool_result' && uses.has(b.tool_use_id)) {
        const u = uses.get(b.tool_use_id); const d = (Date.parse(l.timestamp) - u.t) / 1000; if (!Number.isFinite(d) || d < 0) continue;
        let cat = u.name === 'Bash' || u.name === 'PowerShell' ? 'other shell' : 'tool:' + u.name;
        if (u.name === 'Bash' || u.name === 'PowerShell') for (const [k, re] of cats) if (re.test(u.cmd)) { cat = k; break; }
        per[cat] = (per[cat] || 0) + d;
        byCat[cat] = byCat[cat] || { n: 0, s: 0, max: 0 }; byCat[cat].n++; byCat[cat].s += d; byCat[cat].max = Math.max(byCat[cat].max, d);
      }
    }
  }
  const toolSum = Object.values(per).reduce((a, b) => a + b, 0);
  rows.push({ f, start: new Date(Math.min(...ts)).toISOString(), wall, toolSum, model: wall - toolSum, per, desc });
}
rows.sort((a, b) => a.start.localeCompare(b.start));
const out = ['file,start,wall_s,tool_wait_s,model_and_other_s,validate_knowledge_s,validate_urls_s,verify_before_commit_s,check_docs_s,docker_lab_s,build_run_s,desc'];
for (const r of rows) out.push([r.f, r.start, r.wall.toFixed(0), r.toolSum.toFixed(0), r.model.toFixed(0), ...(['validate-knowledge','validate-urls','verify-before-commit','check-docs','docker-lab','build-run (dotnet/java/node/py/go/cargo/bun)'].map(k => (r.per[k] || 0).toFixed(0))), JSON.stringify(r.desc)].join(','));
fs.writeFileSync(process.argv[3], out.join('\n'));
const W = rows.reduce((a, r) => a + r.wall, 0);
console.log('agents', rows.length, 'total wall h', (W / 3600).toFixed(1));
for (const [k, v] of Object.entries(byCat).sort((a, b) => b[1].s - a[1].s)) console.log(k.padEnd(48), 'calls', String(v.n).padStart(5), 'total min', (v.s / 60).toFixed(1).padStart(7), 'avg s', (v.s / v.n).toFixed(1).padStart(6), 'max s', v.max.toFixed(0));

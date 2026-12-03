import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2]; const re = new RegExp(process.argv[3]);
const by = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.out') && re.test(f)).sort()) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').trim().split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const r = lines.find(l => l.kind === 'result'); const p = lines.find(l => l.kind === 'pinger');
  const c = f.replace(/-\d\.out$/, '');
  (by[c] ??= []).push({ gap: r?.probe?.gapMax, v8: r?.threads?.byName?.V8Worker, idle: p?.phases?.idle?.max, dl: p?.phases?.download?.max });
}
const rng = (a) => { a = a.filter(x => x != null); return a.length ? `${Math.min(...a)}–${Math.max(...a)}` : '-'; };
for (const [c, v] of Object.entries(by)) console.log(c.padEnd(36), 'gapMax', rng(v.map(x => x.gap)), '| V8Worker', rng(v.map(x => x.v8)), '| pinger idle max', v.map(x => x.idle ?? 'null').join(','), '| dl max', rng(v.map(x => x.dl)));

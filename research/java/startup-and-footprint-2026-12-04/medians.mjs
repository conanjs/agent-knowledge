// Reads out/05-startup-raw.txt and out/06-footprint-raw.txt; prints medians and ranges.
import fs from 'fs';
const med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const st = {};
for (const l of fs.readFileSync((process.argv[2] ?? 'out') + '/05-startup-raw.txt', 'utf8').split('\n')) {
  const m = l.match(/cfg=(\w+) run=\d+ wall_ms=(\d+)/); if (m) (st[m[1]] ??= []).push(+m[2]);
}
for (const [k, v] of Object.entries(st)) console.log(`startup ${k}: runs=${v.join(',')} median_ms=${med(v)} min=${Math.min(...v)} max=${Math.max(...v)}`);
const fp = {}; let cfg;
for (const l of fs.readFileSync((process.argv[2] ?? 'out') + '/06-footprint-raw.txt', 'utf8').split('\n')) {
  let m = l.match(/^## cfg=(\w+)/); if (m) cfg = m[1];
  m = l.match(/used_after_gc=(\d+)/); if (m) (fp[cfg + ' used_after_gc_bytes'] ??= []).push(+m[1]);
  m = l.match(/garbage-first heap .* used (\d+)K/); if (m) (fp[cfg + ' jcmd_used_K'] ??= []).push(+m[1]);
}
for (const [k, v] of Object.entries(fp)) console.log(`footprint ${k}: runs=${v.join(',')} median=${med(v)}`);

// netem-summary.mjs [dir]: one line per netem case (out/net-<cond>-<rt>-<case>-<n>.*), ranges over its runs:
// MB/s, largest gap, p99 gap, gaps >= 16 ms, cheap-endpoint median and worst wait, main-thread CPU / window, other threads,
// ELU (Node.js), end-of-body gap (the long span that ends with the body, for fetch-ab), netem packets sent and dropped,
// load range and load-gate count.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || 'download-server/out';
const runs = {};
for (const f of fs.readdirSync(dir)) {
  const m = /^net-(lo|d10|d25l1)-(node|bun|deno)-(.+)-(\d)\.out$/.exec(f); if (!m) continue;
  const key = `${m[1]} ${m[2]} ${m[3]}`;
  const base = path.join(dir, f.slice(0, -4));
  const txt = fs.readFileSync(base + '.out', 'utf8');
  const objs = txt.split('\n').filter((l) => l.includes('{"kind"')).map((l) => { try { return JSON.parse(l.slice(l.indexOf('{"kind"'))); } catch { return null; } }).filter(Boolean);
  const load = fs.readFileSync(base + '.load', 'utf8');
  (runs[key] ??= []).push({
    rc: fs.readFileSync(base + '.rc', 'utf8').trim(), gate: /gate: reached/.test(load),
    loads: [...load.matchAll(/load averages?: ([\d.]+)/g)].map((x) => Number(x[1])),
    r: objs.find((o) => o.kind === 'result'), p: objs.find((o) => o.kind === 'pinger'), n: objs.find((o) => o.kind === 'netem'),
  });
}
const rng = (xs) => { const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)); if (!v.length) return '-'; const a = Math.min(...v); const b = Math.max(...v); const f = (x) => (Math.abs(x) >= 100 ? String(Math.round(x)) : String(Math.round(x * 10) / 10)); return a === b ? f(a) : `${f(a)}–${f(b)}`; };
const order = { lo: 0, d10: 1, d25l1: 2 }; const rto = { node: 0, bun: 1, deno: 2 };
for (const key of Object.keys(runs).sort((a, b) => { const [c1, r1, k1] = a.split(' '); const [c2, r2, k2] = b.split(' '); return k1.localeCompare(k2) || rto[r1] - rto[r2] || order[c1] - order[c2]; })) {
  const rs = runs[key].filter((x) => x.rc === '0' && x.r);
  const R = rs.map((x) => x.r); const P = rs.map((x) => x.p).filter(Boolean);
  const endGap = R.map((r) => { const e = r.download.ms; const sp = (r.probe.longSpans || []).filter((s) => s.startMs + s.gapMs >= e - 15); return sp.length ? Math.max(...sp.map((s) => s.gapMs)) : 0; });
  const net = rs.map((x) => { const m = /qdisc netem 30:.*?Sent (\d+) bytes (\d+) pkt \(dropped (\d+)/.exec(x.n?.tc || ''); return m ? { pkt: Number(m[2]), drop: Number(m[3]) } : null; }).filter(Boolean);
  const top = [...new Set(R.flatMap((r) => Object.keys(r.threads?.byName || {})))].map((k) => `${k}=${rng(R.map((r) => r.threads.byName[k] ?? 0))}`).join(',');
  console.log([
    key.padEnd(30), `n=${rs.length}/${runs[key].length}`, `gate=${rs.filter((x) => x.gate).length}`, `load=${rng(rs.flatMap((x) => x.loads))}`,
    `MB/s=${rng(R.map((r) => r.download.MBps))}`, `ms=${rng(R.map((r) => r.download.ms))}`,
    `gap=${rng(R.map((r) => r.probe.gapMax))}`, `p99=${rng(R.map((r) => r.probe.gapP99))}`, `n16=${rng(R.map((r) => r.probe.gapsOver16))}`,
    `ping50=${rng(P.map((p) => p.phases.download.p50))}`, `pingMax=${rng(P.map((p) => p.phases.download.max))}`,
    `main=${rng(R.map((r) => r.threads?.mainThreadMs))}`, `other=${top}`,
    `elu=${R[0]?.elu?.activeMs ? rng(R.map((r) => Math.round(r.elu.utilization * 1000) / 1000)) : 'n/a'}`,
    `endGap=${rng(endGap)}`, `chunkKiB=${rng(R.map((r) => r.download.meanChunkKiB))}`,
    `netem pkt=${rng(net.map((x) => x.pkt))} drop=${rng(net.map((x) => x.drop))}`,
  ].join(' '));
}

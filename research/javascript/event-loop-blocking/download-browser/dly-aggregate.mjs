#!/usr/bin/env node
// dly-aggregate.mjs (tracker T-169): ranges over the 3 runs per condition and case of dly-pass.sh.
//   node download-browser/dly-aggregate.mjs [out folder]
// Per condition and case: runs with exit 0, largest heartbeat gap, p99 gap, page MB/s, headers ms, body ms, long tasks
// (count/max), heap peak, one-minute load (before/after) and how many runs reached the load gate.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || path.join(path.dirname(new URL(import.meta.url).pathname), 'out');
const rng = (a) => { const v = a.filter((x) => typeof x === 'number'); if (!v.length) return '-'; const lo = Math.min(...v); const hi = Math.max(...v); return lo === hi ? String(lo) : `${lo}–${hi}`; };
for (const c of ['c0', 'c1', 'c2']) {
  for (const v of ['arrayBuffer', 'reader-discard', 'blob']) {
    const rows = [];
    for (let n = 1; n <= 3; n++) {
      const b = path.join(dir, `dly-${c}-chrome-${v}-256M-${n}`);
      if (!fs.existsSync(b + '.rc')) continue;
      const rc = fs.readFileSync(b + '.rc', 'utf8').trim();
      const line = (fs.readFileSync(b + '.out', 'utf8').split('\n').find((l) => l.startsWith('{')) || '{}');
      const j = JSON.parse(line); const ld = fs.readFileSync(b + '.load', 'utf8');
      const loads = (ld.match(/load averages?: ([\d.]+)/g) || []).map((x) => Number(x.split(': ')[1]));
      rows.push({ rc, gap: j.heartbeat?.gapMax, p99: j.heartbeat?.gapP99, mbps: j.pageMBps, srv: j.server?.serverMBps, hdr: j.facts?.headersMs,
        body: j.facts?.bodyMs, ltn: j.longtask?.count, ltmax: j.longtask?.max, heap: j.memory?.usedJSHeapMaxMiB, loads, gate: /gate: reached/.test(ld),
        spans: (j.heartbeat?.longSpans || []).map((s) => `${s.gapMs}@${s.startMs}`).join(' ') });
    }
    if (!rows.length) continue;
    console.log(`${c} ${v.padEnd(15)} runs=${rows.length} rc0=${rows.filter((r) => r.rc === '0').length} gapMax=${rng(rows.map((r) => r.gap))} p99=${rng(rows.map((r) => r.p99))}` +
      ` MB/s page=${rng(rows.map((r) => r.mbps))} server=${rng(rows.map((r) => r.srv))} headers=${rng(rows.map((r) => r.hdr))} body=${rng(rows.map((r) => r.body))}` +
      ` longtask n=${rng(rows.map((r) => r.ltn))} max=${rng(rows.map((r) => r.ltmax))} heap=${rng(rows.map((r) => r.heap))} load=${rng(rows.flatMap((r) => r.loads))} gate=${rows.filter((r) => r.gate).length}/${rows.length}`);
    for (const r of rows) if (r.spans) console.log(`    long spans: ${r.spans}`);
  }
}

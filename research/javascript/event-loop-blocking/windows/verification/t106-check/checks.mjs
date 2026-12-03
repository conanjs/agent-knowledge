// Independent checks of RESULTS.md values that summarize.mjs does not print. Usage: node checks.mjs <dataDir> <passLog>
import fs from 'node:fs';
import path from 'node:path';

const D = process.argv[2];
const PASSLOG = process.argv[3];
const outDir = (a) => path.join(D, a, 'out');
const files = (a, re) => fs.readdirSync(outDir(a)).filter((f) => f.endsWith('.out') && re.test(f)).sort();
const jl = (a, f) => fs.readFileSync(path.join(outDir(a), f), 'utf8').split(/\r?\n/).filter((l) => l.includes('{')).map((l) => { try { return JSON.parse(l.slice(l.indexOf('{'))); } catch { return null; } }).filter(Boolean);
const mm = (xs) => { const v = xs.filter(Number.isFinite); return v.length ? `${Math.min(...v)}–${Math.max(...v)} (n=${v.length})` : '-'; };
const h = (t) => console.log(`\n## ${t}`);

// 1. Deno / Bun ELD: blocks >= 20 ms caught (max >= 0.8 * block)
h('ELD caught (max >= 0.8*block) for blocks >= 20 ms, per R');
for (const rt of ['deno', 'bun']) for (const env of ['h', 'c']) {
  let tot = 0; let all = 0; const per = [];
  for (const R of [1, 10, 20]) {
    let c = 0; let n = 0;
    for (const f of files('bun-deno', new RegExp(`^win-calib-eld${R}-${rt}-${env}-\\d\\.out$`))) {
      for (const e of jl('bun-deno', f).filter((e) => e.case === 'calib-eld' && e.blockMs >= 20)) { n++; if (e.max >= 0.8 * e.blockMs) c++; }
    }
    per.push(`R${R} ${c}/${n}`); tot += c; all += n;
  }
  console.log(`${rt}-${env}: ${tot}/${all} (${per.join(', ')})`);
}
// per-run detail for deno
for (const env of ['h', 'c']) for (const R of [1, 10, 20]) {
  const rows = files('bun-deno', new RegExp(`^win-calib-eld${R}-deno-${env}-\\d\\.out$`)).map((f) => f.replace('.out', '') + ': ' + jl('bun-deno', f).filter((e) => e.case === 'calib-eld').map((e) => `${e.blockMs}->${e.max}`).join(' '));
  console.log(rows.join('\n'));
}

// 2. api-matrix per run (bun-deno area)
h('api-matrix per run (bun-deno area)');
for (const f of files('bun-deno', /^win-api-matrix/)) {
  const j = jl('bun-deno', f); const g = (api) => j.find((e) => e.api === api) || {};
  console.log(`${f}: eldMax ${g('perf_hooks.monitorEventLoopDelay').maxMs} elu ${g('perf_hooks.performance.eventLoopUtilization').delta?.utilization} gcEntries ${g('PerformanceObserver gc').entriesReceived} version ${j[0]?.version ?? ''} ${j[0]?.engine ?? ''}`);
}

// 3. Browser calib: longtask presence per case
h('browser calib: runs with a longtask entry / runs, per case');
for (const b of ['chrome', 'edge']) {
  const fs_ = files('browser', new RegExp(`^win-calib-${b}-\\d\\.out$`));
  const cs = fs_.flatMap((f) => jl('browser', f).filter((e) => e.kind === 'case'));
  const names = [...new Set(cs.map((e) => e.case))];
  console.log(b + ': ' + names.map((n) => { const es = cs.filter((e) => e.case === n); const w = es.filter((e) => Array.isArray(e.longtask) && e.longtask.length > 0).length; const lf = es.filter((e) => Array.isArray(e.loaf) && e.loaf.length > 0).length; return `${n} lt ${w}/${es.length} loaf ${lf}/${es.length}`; }).join('; '));
}

// 4. download-browser: server timeline in blocked case, backpressure everywhere, heap
h('download-browser: blocked timeline, serverMs, backpressure');
let bpAll = 0; let bpRuns = 0;
for (const f of files('download-browser', /./)) {
  const j = jl('download-browser', f)[0]; if (!j) { console.log(`${f}: no json`); continue; }
  if (j.server) { bpRuns++; if (j.server.backpressured === j.server.writes) bpAll++; else console.log(`${f}: writes ${j.server.writes} backpressured ${j.server.backpressured}`); }
  if (/main-blocked/.test(f)) console.log(`${f}: timeline head ${JSON.stringify(j.server.timeline.slice(0, 3))} serverMs ${j.server.serverMs} last ${JSON.stringify(j.server.timeline.at(-1))}`);
}
console.log(`runs with server block: ${bpRuns}; all writes backpressured in ${bpAll}`);
h('download-browser heap per case');
const heap = new Map();
for (const f of files('download-browser', /./)) { const j = jl('download-browser', f)[0]; const c = f.replace(/-\d\.out$/, ''); if (!heap.has(c)) heap.set(c, []); heap.get(c).push(j?.memory?.usedJSHeapMaxMiB); }
for (const [c, v] of heap) console.log(`${c}: ${v.join(' ')}`);

// 5. end costs: per-run gap - step, node two copies
h('end costs per run: step ms / probe gap / gap-ms');
const diffs = [];
for (const f of files('download-server', /^win-endcosts/)) {
  const e = jl('download-server', f).find((x) => x.kind === 'end-costs');
  console.log(`${f}: ` + e.steps.map((s) => { diffs.push(s.probeMaxGap - s.ms); return `${s.step} ${s.ms}/${s.probeMaxGap}/${(s.probeMaxGap - s.ms).toFixed(2)}`; }).join('; ') + ` | concat+u8copy ${(e.steps[0].ms + e.steps[1].ms).toFixed(2)} | ${e.runtime?.version ?? ''} ${e.runtime?.engine ?? ''}`);
}
console.log(`gap - step over all: ${mm(diffs)}`);

// 6. shaped idle max and download max per run
h('shaped: pinger idle max and download max per run');
for (const f of files('download-server', /^win-shaped-/)) {
  const j = jl('download-server', f); const p = j.find((e) => e.kind === 'pinger');
  console.log(`${f}: download p50 ${p?.phases?.download?.p50} max ${p?.phases?.download?.max} | idle max ${p?.phases?.idle?.max}`);
}

// 7. pass.log vs .load
h('pass.log vs .load');
const log = fs.readFileSync(PASSLOG, 'utf8').split(/\r?\n/).filter((l) => / run win-/.test(l));
const byCase = new Map();
for (const l of log) { const m = l.match(/^(\S+) run (\S+) exit (\S+) cpu before (\S+) after (\S+) gate try (\d+)/); if (!m) { console.log('unparsed: ' + l); continue; } if (!byCase.has(m[2])) byCase.set(m[2], []); byCase.get(m[2]).push({ t: m[1], exit: m[3], before: Number(m[4]), after: Number(m[5]), tr: m[6] }); }
let match = 0; let mismatch = 0; let missing = 0; const seen = new Set(); const beforeAll = [];
for (const a of ['node', 'bun-deno', 'browser', 'download-server', 'download-browser']) {
  for (const f of fs.readdirSync(outDir(a)).filter((x) => x.endsWith('.load'))) {
    const c = f.replace(/\.load$/, ''); seen.add(c);
    const t = fs.readFileSync(path.join(outDir(a), f), 'utf8');
    const b = Number(t.match(/^before: \S+ cpu ([\d.]+)/m)?.[1]); const af = Number(t.match(/^after: +\S+ cpu ([\d.]+)/m)?.[1]);
    const rc = fs.readFileSync(path.join(outDir(a), c + '.rc'), 'utf8').trim();
    const tries = t.match(/reached on try (\d)/)?.[1];
    beforeAll.push(b);
    const L = byCase.get(c); if (!L) { missing++; console.log(`no pass.log line: ${c}`); continue; }
    const last = L.at(-1);
    if (last.before === b && last.after === af && last.exit === rc && last.tr === tries) match++; else { mismatch++; console.log(`mismatch ${c}: log ${JSON.stringify(last)} load before ${b} after ${af} rc ${rc} try ${tries}`); }
  }
}
const extra = [...byCase.keys()].filter((k) => !seen.has(k));
const dups = [...byCase.entries()].filter(([, v]) => v.length > 1).map(([k, v]) => `${k} x${v.length} (${v.map((x) => x.t).join(',')})`);
console.log(`load files ${seen.size}; matched last log line ${match}; mismatched ${mismatch}; without log line ${missing}; log cases without load ${extra.join(',') || 'none'}`);
console.log(`log run lines ${log.length}; distinct cases ${byCase.size}; duplicates: ${dups.join('; ')}`);
console.log(`before over all .load: ${mm(beforeAll)}; >= 20: ${beforeAll.filter((x) => x >= 20).length}`);

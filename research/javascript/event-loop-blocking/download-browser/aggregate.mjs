#!/usr/bin/env node
// aggregate.mjs (area download-browser): ranges over the repetitions of each case in out/ (or another folder).
//   node download-browser/aggregate.mjs [folder=download-browser/out] [filter-regex]
// One line per case (<name> without the trailing -<n>): runs that count (.rc 0 and a JSON line), then min–max of: window ms,
// page MB/s, server MB/s, heartbeat gap p50 / p99 / max (max includes openGapMs when the probe reports it), gaps ≥16 / ≥50,
// rAF max gap, LoAF count / max / summed blockingDuration, longtask max, usedJSHeapSize peak, the variant's own timings,
// the worker's timings, the one-minute load before/after (from .load); traces: main-thread busy % and ms, tasks, max task.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || 'download-browser/out';
const filt = new RegExp(process.argv[3] || '.');
const groups = new Map();
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.out') && filt.test(x)).sort()) {
  const base = f.replace(/\.out$/, ''); const key = base.replace(/-\d+$/, '');
  const rc = fs.existsSync(path.join(dir, base + '.rc')) ? fs.readFileSync(path.join(dir, base + '.rc'), 'utf8').trim() : '?';
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => l.startsWith('{'));
  const loadTxt = fs.existsSync(path.join(dir, base + '.load')) ? fs.readFileSync(path.join(dir, base + '.load'), 'utf8') : '';
  const loads = [...loadTxt.matchAll(/load averages?: ([\d.]+)/g)].map((m) => Number(m[1]));
  const gate = /gate: ([^(]+)/.exec(loadTxt)?.[1]?.trim();
  if (!groups.has(key)) groups.set(key, { runs: [], bad: [] });
  const g = groups.get(key);
  if (rc !== '0' || !lines.length) { g.bad.push(`${base} rc=${rc}`); continue; }
  const j = JSON.parse(lines[0]); const tr = lines[1] ? JSON.parse(lines[1]).trace : null;
  if (j.error) { g.bad.push(`${base} page error: ${String(j.error).slice(0, 60)}`); continue; }   // a failed download is not evidence
  g.runs.push({ j, tr, loads, gate });
}
const rng = (xs, d = 1) => {
  const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x));
  if (!v.length) return '-';
  const lo = Math.min(...v); const hi = Math.max(...v); const f = (x) => (Math.round(x * 10 ** d) / 10 ** d).toString();
  return lo === hi ? f(lo) : `${f(lo)}–${f(hi)}`;
};
for (const [key, g] of groups) {
  const R = g.runs;
  if (!R.length) { console.log(`${key}: NO VALID RUN (${g.bad.join(', ')})`); continue; }
  const h = (k) => R.map((r) => r.j.heartbeat?.[k]);
  const gmax = R.map((r) => Math.max(r.j.heartbeat?.gapMax ?? 0, r.j.heartbeat?.openGapMs ?? 0));
  const facts = {};
  for (const r of R) for (const [k, v] of Object.entries(r.j.facts || {})) if (typeof v === 'number') (facts[k] ||= []).push(v);
  const wfacts = {};
  for (const r of R) for (const [k, v] of Object.entries(r.j.facts?.worker || {})) if (typeof v === 'number') (wfacts[k] ||= []).push(v);
  const wgap = R.map((r) => r.j.facts?.worker?.workerHeartbeat?.gapMax);
  let s = `${key} [${R.length} run${R.length > 1 ? 's' : ''}${g.bad.length ? `, ${g.bad.length} not counted` : ''}] win=${rng(R.map((r) => r.j.windowMs))} MB/s=${rng(R.map((r) => r.j.pageMBps), 0)}/${rng(R.map((r) => r.j.server?.serverMBps), 0)}` +
    ` gap p50/p99/max=${rng(h('gapP50'))}/${rng(h('gapP99'))}/${rng(gmax)} ≥16=${rng(h('gapsOver16'), 0)} ≥50=${rng(h('gapsOver50'), 0)} raf.max=${rng(R.map((r) => r.j.raf?.gapMax))}`;
  if (R[0].j.loaf) s += ` loaf n/max/blk=${rng(R.map((r) => r.j.loaf?.count), 0)}/${rng(R.map((r) => r.j.loaf?.maxDuration))}/${rng(R.map((r) => r.j.loaf?.sumBlocking))} lt.max=${rng(R.map((r) => r.j.longtask?.max))}`;
  if (R[0].j.memory) s += ` heapMax=${rng(R.map((r) => r.j.memory?.usedJSHeapMaxMiB))}`;
  s += ` load=${rng(R.flatMap((r) => r.loads), 2)} gate=${[...new Set(R.map((r) => r.gate))].join('/')}`;
  s += '\n    ' + Object.entries(facts).filter(([k]) => /Ms$|chunks|progressEvents|chunkMedian/.test(k)).map(([k, v]) => `${k}=${rng(v)}`).join(' ');
  if (Object.keys(wfacts).length) s += ' | worker ' + Object.entries(wfacts).filter(([k]) => /Ms$/.test(k)).map(([k, v]) => `${k}=${rng(v)}`).join(' ') + ` hb.max=${rng(wgap)}`;
  if (R.some((r) => /blocked/.test(r.j.variant))) s += '\n    server timeline ' + R.map((r) => JSON.stringify(r.j.server?.timeline)).join(' ; ') +
    (R.some((r) => r.j.facts?.worker?.timeline) ? '\n    worker timeline ' + R.map((r) => JSON.stringify(r.j.facts?.worker?.timeline)).join(' ; ') : '');
  if (R.some((r) => r.j.error)) s += '\n    ERROR ' + R.map((r) => r.j.error).filter(Boolean).join(' | ').slice(0, 300);
  if (R[0].tr && !R[0].tr.error) {
    const t = R[0].tr; const m = t.rendererMain;
    s += `\n    TRACE main busy ${m.download.busyMs} ms of ${t.downloadMs} (${m.download.busyPct}%), ${m.download.tasks} tasks; max task ${m.maxTaskMs}; ≥16:${m.tasksOver16ms} ≥50:${m.tasksOver50ms}`;
    s += '\n    threads: ' + t.threads.filter((x) => x.busyDownloadMs >= 1).slice(0, 7).map((x) => `${x.thread} ${x.busyDownloadMs}`).join(' | ');
    s += '\n    longest: ' + t.longestMainTasks.slice(0, 3).map((x) => `${x.durMs}ms@${x.atMs} [${x.postedFrom}] ${x.inner.slice(0, 3).join(', ')}`).join(' || ');
    s += '\n    gc: ' + t.mainGc.slice(0, 4).map((x) => `${x.name} ×${x.n} ${x.totalMs}ms max ${x.maxMs}`).join(', ');
    s += '\n    main events: ' + t.mainEventTotalsInDownload.slice(0, 5).join(', ');
  }
  console.log(s);
}

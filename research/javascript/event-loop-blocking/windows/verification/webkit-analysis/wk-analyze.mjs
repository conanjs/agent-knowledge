// wk-analyze.mjs <browser out dir> <download-browser out dir> [label]: WebKit per-case ranges (min–max over runs) from .out files.
// Names: optional "win-" prefix, trailing -<n> is the run number. Reads .load for CPU (Windows) or load (macOS).
import fs from 'node:fs';
import path from 'node:path';
const [bdir, ddir, label = ''] = process.argv.slice(2);
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : x);
const rng = (xs) => { const v = xs.filter(Number.isFinite); if (!v.length) return '-'; const a = r1(Math.min(...v)); const b = r1(Math.max(...v)); return (a === b ? `${a}` : `${a}–${b}`) + ` (${v.length})`; };
const lines = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.startsWith('{')).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
function runs(dir, re) {
  if (!dir || !fs.existsSync(dir)) return new Map();
  const m = new Map();
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.out') && !f.includes('.invalid') && /webkit/.test(f)).sort()) {
    const base = f.replace(/\.out$/, '').replace(/^win-/, '');
    if (!re.test(base)) continue;
    const c = base.replace(/-\d+$/, '');
    const load = fs.existsSync(path.join(dir, f.replace(/\.out$/, '.load'))) ? fs.readFileSync(path.join(dir, f.replace(/\.out$/, '.load')), 'utf8') : '';
    const cpu = [...load.matchAll(/^before: \S+ cpu ([\d.]+)/gm)].map((x) => Number(x[1]));
    const la = [...load.matchAll(/load averages?: ([\d.]+)/g)].map((x) => Number(x[1]));
    const rc = fs.existsSync(path.join(dir, f.replace(/\.out$/, '.rc'))) ? fs.readFileSync(path.join(dir, f.replace(/\.out$/, '.rc')), 'utf8').trim() : '?';
    const err = fs.existsSync(path.join(dir, f.replace(/\.out$/, '.err'))) ? fs.readFileSync(path.join(dir, f.replace(/\.out$/, '.err')), 'utf8') : '';
    if (!m.has(c)) m.set(c, []);
    m.get(c).push({ f, j: lines(path.join(dir, f)), cpu: cpu[cpu.length - 1], load: la[0], rc, err });
  }
  return m;
}
const cond = (rs) => `rc ${[...new Set(rs.map((x) => x.rc))].join('/')}; ${rs[0].cpu !== undefined ? 'cpu before ' + rng(rs.map((x) => x.cpu)) : 'load ' + rng(rs.map((x) => x.load))}; focus ${[...new Set(rs.map((x) => (/focus start=(\w+) end=(\w+)/.exec(x.err) || []).slice(1).join('/')))].join(',')}; vis ${[...new Set(rs.map((x) => (/visibility start=(\w+) end=(\w+)/.exec(x.err) || []).slice(1).join('/')))].join(',')}`;
console.log(`# ${label}`);
console.log('\n## browser');
for (const [c, rs] of runs(bdir, /./)) {
  console.log(`\n### ${c}: ${cond(rs)}`);
  if (/support/.test(c)) {
    for (const x of rs) { const o = x.j.find((y) => y.kind === 'support'); if (!o) { console.log('  NO RESULT'); continue; } console.log(`  supported ${o.supported.join(',')} | delivered ${JSON.stringify(o.entriesDelivered)} | features ${Object.entries(o.features).filter(([, v]) => v !== 'undefined' && v !== false).map(([k]) => k).join(',')} | now step min ${o.nowResolution.minStepMs} p50 ${o.nowResolution.p50StepMs}`); }
  } else if (/calib/.test(c)) {
    const H = rs.map((x) => x.j.find((y) => y.kind === 'header') || {}); const S = rs.map((x) => x.j.find((y) => y.kind === 'summary') || {});
    console.log(`  rafFrames ${rng(H.map((h) => h.rafFrames))} rafGapP50 ${rng(H.map((h) => h.rafGapP50))} timerFloorP50 ${rng(H.map((h) => h.timerFloorP50))} timerTicks ${rng(H.map((h) => h.timerTicks))} mcFloorP50 ${rng(H.map((h) => h.mcFloorP50))} mcTicks ${rng(H.map((h) => h.mcTicks))} | timer hb p99 ${rng(S.map((s) => s.timerHeartbeat?.gapP99))} mc hb p99 ${rng(S.map((s) => s.mcHeartbeat?.gapP99))} rafGapP90 ${rng(S.map((s) => s.rafGapP90))}`);
    const cases = [...new Set(rs.flatMap((x) => x.j.filter((y) => y.kind === 'case').map((y) => y.case)))];
    for (const k of cases) { const cs = rs.map((x) => x.j.find((y) => y.kind === 'case' && y.case === k)).filter(Boolean); console.log(`  ${k.padEnd(30)} block ${rng(cs.map((y) => y.blockMs))} raf ${rng(cs.map((y) => y.rafMaxGap))} timerHb ${rng(cs.map((y) => y.timerHbMaxGap))} mcHb ${rng(cs.map((y) => y.mcHbMaxGap))}${cs[0].yieldUsed ? ' yield=' + cs[0].yieldUsed : ''}`); }
  } else if (/worker/.test(c)) {
    const W = rs.map((x) => x.j.find((y) => y.kind === 'worker-spins') || {}); const M = rs.map((x) => x.j.find((y) => y.kind === 'main-spins') || {});
    console.log(`  worker blocks ${W.map((w) => JSON.stringify(w.workerBlocksMs)).join(' ')} worker hb max ${rng(W.map((w) => w.workerHeartbeat?.gapMax))} | main hb max ${rng(W.map((w) => w.mainHeartbeat?.gapMax))} p50 ${rng(W.map((w) => w.mainHeartbeat?.gapP50))} main rAF max ${rng(W.map((w) => w.mainRafMaxGap))} | control main hb max ${rng(M.map((m) => m.mainHeartbeat?.gapMax))} rAF ${rng(M.map((m) => m.mainRafMaxGap))} | newWorker ms ${rng(W.map((w) => w.newWorkerMs ?? w.workerInfo?.newWorkerMs))}`);
  }
}
console.log('\n## download-browser');
for (const [c, rs] of runs(ddir, /./)) {
  const J = rs.map((x) => x.j[0] || {});
  const err = J.filter((j) => j.error).map((j) => String(j.error).slice(0, 120));
  console.log(`\n### ${c}: ${cond(rs)}${err.length ? ' ERRORS ' + err.join(' | ') : ''}`);
  const f = (k) => rng(J.map((j) => j.facts?.[k]));
  console.log(`  window ${rng(J.map((j) => j.windowMs))} MB/s page ${rng(J.map((j) => j.pageMBps))} server ${rng(J.map((j) => j.server?.serverMBps))} | hb p50 ${rng(J.map((j) => j.heartbeat?.gapP50))} p99 ${rng(J.map((j) => j.heartbeat?.gapP99))} max ${rng(J.map((j) => j.heartbeat?.gapMax))} ≥16 ${rng(J.map((j) => j.heartbeat?.gapsOver16))} ≥50 ${rng(J.map((j) => j.heartbeat?.gapsOver50))} | idle p50 ${rng(J.map((j) => j.idle?.gapP50))} | rAF p50 ${rng(J.map((j) => j.raf?.gapP50))} max ${rng(J.map((j) => j.raf?.gapMax))}`);
  const facts = [...new Set(J.flatMap((j) => Object.keys(j.facts || {})))].filter((k) => J.some((j) => typeof j.facts?.[k] === 'number'));
  if (facts.length) console.log('  facts ' + facts.map((k) => `${k} ${f(k)}`).join('; '));
  if (J.some((j) => j.facts?.worker)) console.log('  worker ' + ['headersMs', 'bodyMs', 'postMs', 'parseMs'].map((k) => `${k} ${rng(J.map((j) => j.facts?.worker?.[k]))}`).join('; ') + ` worker hb max ${rng(J.map((j) => j.facts?.worker?.workerHeartbeat?.gapMax))}`);
  if (/blocked|calib/.test(c)) for (const [i, j] of J.entries()) console.log(`  run ${i + 1}: server timeline ${JSON.stringify(j.server?.timeline)}${j.facts?.worker?.timeline ? ' worker timeline ' + JSON.stringify(j.facts.worker.timeline) : ''}${j.facts?.downloadTimeline ? ' download timeline ' + JSON.stringify(j.facts.downloadTimeline) : ''} longSpans ${JSON.stringify((j.heartbeat?.longSpans || []).map((s) => [s.startMs, s.gapMs]))}`);
  const req = rs.map((x) => x.j.find((y) => y.requests)).filter(Boolean);
  if (req.length) console.log(`  requests ${req.map((q) => q.requests.count + (q.requests.allToLabOrigin ? ' all-lab' : ' FOREIGN')).join(', ')}`);
}

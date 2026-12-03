// analyze-t189.mjs: every number of the T-189 write-up, computed from one phase4.ps1 batch's runs.jsonl.
// Usage: node analyze-t189.mjs <results\<stamp>\runs.jsonl>   (prints a plain-text report; the batch folder keeps it as
// analysis-t189.txt). Median = the middle value, the higher of the two middle ones for an even count (the deep dive's rule).
// "Run median" = the median batch time (ms per 100 000 calls) of one run's batches in one visibility state and one tier,
// the run's first batch left out; a case's range is the lowest and highest run median of its valid runs.
import fs from 'node:fs';

const file = process.argv[2];
const recs = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
for (const r of recs) r.lines = (r.lines || []).flatMap((l) => l.split('\n'));
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
const rng = (a, f = f1) => { const b = a.filter(Number.isFinite); return b.length ? (Math.min(...b) === Math.max(...b) ? f(b[0]) : `${f(Math.min(...b))} to ${f(Math.max(...b))}`) : '-'; };
const caseOf = (r) => r.label.replace(/\s*#\d+$/, '');
const out = [];
const p = (s = '') => out.push(s);

// ---------- the batch as a whole ----------
const valid = recs.filter((r) => r.verdict === 'VALID');
const t0 = recs.map((r) => r.startedAt).sort()[0], t1 = recs.map((r) => r.finishedAt || r.startedAt).sort().at(-1);
p(`file: ${file.replace(/\\/g, '/')}`);
p(`records ${recs.length}: VALID ${valid.length}, INVALID ${recs.filter((r) => r.verdict === 'INVALID').length}, NOT RUN ${recs.filter((r) => r.verdict === 'NOT RUN').length}`);
p(`first run started ${t0}, last run finished ${t1} (UTC)`);
p(`Chrome ${[...new Set(recs.map((r) => r.chromeVersion))].join(', ')}; V8 ${[...new Set(recs.map((r) => r.v8Version))].join(', ')}; ${[...new Set(recs.map((r) => r.machine && r.machine.os + ', ' + r.machine.cpu + ', ' + r.machine.threads + ' threads, ' + r.machine.memGB + ' GB, Node.js ' + r.machine.node))].join('; ')}`);
const gated = recs.filter((r) => r.gate && r.gate.last && !r.gate.last.error);
p(`gate (Get-Counter, mean of two 1 s samples, last reading before each run, all ${gated.length} records): total ${rng(gated.map((r) => r.gate.last.total))} %, median ${f1(median(gated.map((r) => r.gate.last.total)))} %; chrome.exe ${rng(gated.map((r) => r.gate.last.chrome))} %;` +
  ` runs that waited for the gate (more than one reading): ${gated.filter((r) => r.gate.readings.length > 1).length}, readings per run ${rng(gated.map((r) => r.gate.readings.length), (x) => String(x))}, wait ${rng(gated.map((r) => r.gate.waitedMs / 1000))} s`);
const highest = gated.flatMap((r) => r.gate.readings.map((x) => x[0]));
p(`   every gate reading (including the ones that made a run wait): total ${rng(highest)} %; thresholds ${[...new Set(gated.map((r) => r.gate.threshold + ' / chrome ' + r.gate.chromeThreshold))].join(', ')}`);
p(`T-153 check (os.cpus(), 1 s, just before Chrome started): cpuBusyBefore ${rng(recs.map((r) => r.cpuBusyBefore))} %, median ${f1(median(recs.map((r) => r.cpuBusyBefore)))} %; runs that waited (quietWaitMs > 0) ${recs.filter((r) => r.quietWaitMs > 0).length}, wait ${rng(recs.filter((r) => r.quietWaitMs > 0).map((r) => r.quietWaitMs / 1000))} s; threshold ${[...new Set(recs.map((r) => r.quietThreshold))].join(', ')}`);
p(`screen check before and after: ok in ${recs.filter((r) => r.screenBefore && r.screenBefore.ok && r.screenAfter && r.screenAfter.ok).length} of ${recs.length}`);
for (const r of gated.filter((x) => x.gate.readings.length > 1)) p(`   waited for the gate: ${r.label}, readings (total %, chrome %) ${r.gate.readings.map((x) => x.join('/')).join(', ')}, waited ${(r.gate.waitedMs / 1000).toFixed(1)} s`);
for (const r of recs.filter((x) => x.verdict !== 'VALID')) p(`   ${r.verdict} ${r.label} at ${r.startedAt}: ${r.reason}`);
const tries = new Map(); for (const r of recs) tries.set(r.label, (tries.get(r.label) || 0) + 1);
p(`labels tried more than once: ${[...tries].filter(([, n]) => n > 1).map(([l, n]) => `${l} (${n})`).join(', ') || 'none'}`);
p();

const cpuLine = (rs) => `   case CPU before the runs: Get-Counter total ${rng(rs.map((r) => r.gate?.last?.total))} %, os.cpus() ${rng(rs.map((r) => r.cpuBusyBefore))} %`;

// ---------- renderer readings ----------
const testProc = (r, s) => (s.procs || []).find((x) => x.pid === r.testPid);
const rendererStates = (r, tags) => [...new Set(r.samples.filter((s) => tags.includes(s.tag)).map((s) => { const x = testProc(r, s); return x ? `${x.priority}/EcoQoS ${x.ecoQoS}` : 'absent'; }))].join(', ');
const mainStates = (r) => [...new Set(r.samples.filter((s) => s.procs && s.tag !== 'launch' && s.tag !== 'periodic').map((s) => { const x = testProc(r, s); return x && x.main ? `${s.tag} base ${x.main.base} rel ${x.main.rel} thread-EcoQoS ${x.main.ecoQoS}` : `${s.tag} -`; }))].join('; ');

// ---------- part A: tier-long.js and tier-long-paced.js ----------
const rowsOf = (r) => r.lines.map((l) => /^([\d.]+)s (visible|hidden) (\d+) ([\d.]+)ms$/.exec(l)).filter(Boolean).map((m, i) => ({ n: i + 1, at: +m[1], vis: m[2], st: m[3], ms: +m[4] }));
const partA = [...new Set(recs.filter((r) => /^t189 /.test(r.label)).map(caseOf))];
const caseVal = {};   // case -> state -> tier -> [run medians]
p('PART A: batches of 100 000 calls; per run: state, batches, statuses, run median ms of Maglev (25) and TurboFan (41) batches (first batch of the run left out, count in brackets), median start-to-start spacing s');
for (const c of partA) {
  const rs = valid.filter((r) => caseOf(r) === c);
  p(`== ${c}: ${rs.length} valid of ${recs.filter((r) => caseOf(r) === c).length} records; flags ${[...new Set(rs.map((r) => (r.flags.join(' ') || '-') + ' js=' + (r.jsFlags || '-')))].join(' | ')}; mode ${[...new Set(rs.map((r) => r.mode))].join(', ')}; probe ${[...new Set(rs.map((r) => r.script))].join(', ')}`);
  caseVal[c] = {};
  p(cpuLine(rs));
  for (const r of rs) {
    const b = rowsOf(r);
    const parts = [];
    for (const v of ['hidden', 'visible']) {
      const all = b.filter((x) => x.vis === v); if (!all.length) continue;
      const m = (st) => all.filter((x) => x.st === st && x.n > 1).map((x) => x.ms);
      const gaps = all.slice(1).map((x, i) => x.at - all[i].at).filter((g) => g >= 0);
      const m25 = m('25'), m41 = m('41');
      ((caseVal[c][v] ||= {})['25'] ||= []).push(median(m25)); (caseVal[c][v]['41'] ||= []).push(median(m41));
      (caseVal[c][v].gap ||= []).push(median(gaps));
      parts.push(`${v} ${all.length} batches, statuses ${[...new Set(all.map((x) => x.st))].join('/')}, Maglev ${f1(median(m25))} (${m25.length}), TurboFan ${f1(median(m41))} (${m41.length}), spacing ${f1(median(gaps))}`);
    }
    p(`   ${r.label}: gate ${r.gate ? r.gate.last.total : '-'} %, cpuBusyBefore ${r.cpuBusyBefore} % | ${parts.join(' | ')}`);
    p(`      renderer while running: ${rendererStates(r, ['ready', 'periodic', 'hidden+1s', 'shown+1s', 'end'])} | main thread: ${mainStates(r)}`);
    // the shown-again cases: hidden and visible Maglev in one run, the first visible batches, the first TurboFan batch
    if (r.mode === 'hidden-then-visible') {
      const hid = b.filter((x) => x.vis === 'hidden'), vis = b.filter((x) => x.vis === 'visible');
      const tf = b.find((x) => x.st === '41');
      const hm = median(hid.filter((x) => x.st === '25' && x.n > 1).map((x) => x.ms)), vm = median(vis.filter((x) => x.st === '25').map((x) => x.ms));
      const vm3 = median(vis.filter((x) => x.st === '25').slice(2).map((x) => x.ms));
      p(`      shown at ${r.shownAt && r.events.find((e) => e.ev === 'start') ? ((r.shownAt - r.events.find((e) => e.ev === 'start').at) / 1000).toFixed(2) : '?'} s after the start event; first visible batch at ${vis[0]?.at} s (batch ${vis[0]?.n}); first two visible batches ${vis.slice(0, 2).map((x) => x.ms).join(' and ')} ms;` +
        ` first 41 ${tf ? 'at ' + tf.at + ' s, batch ' + tf.n + ', ' + (tf.at - vis[0].at).toFixed(1) + ' s after the first visible batch' : 'never'}; hidden Maglev median ${f1(hm)} / visible Maglev median ${f1(vm)} (all visible 25 batches) = ${f2(hm / vm)}; / visible from the third visible batch ${f1(vm3)} = ${f2(hm / vm3)}`);
      ((caseVal[c].ratio ||= [])).push(hm / vm); (caseVal[c].ratio3 ||= []).push(hm / vm3);
      (caseVal[c].first2 ||= []).push(...vis.slice(0, 2).map((x) => x.ms));
      if (tf) { (caseVal[c].tfBatch ||= []).push(tf.n); (caseVal[c].tfAfter ||= []).push(tf.at - vis[0].at); }
    }
  }
  for (const v of ['hidden', 'visible']) {
    const x = caseVal[c][v]; if (!x) continue;
    p(`   case: ${v} Maglev run medians ${x['25'].map(f1).join(', ')} (range ${rng(x['25'])}, median ${f1(median(x['25'].filter(Number.isFinite)))}); TurboFan ${x['41'].map(f1).join(', ')} (range ${rng(x['41'])}); spacing ${x.gap.map(f1).join(', ')}`);
  }
  if (caseVal[c].ratio) p(`   case: hidden over visible Maglev, per run ${caseVal[c].ratio.map(f2).join(', ')}; with the visible median from the third visible batch ${caseVal[c].ratio3.map(f2).join(', ')}; first two visible batches ${rng(caseVal[c].first2)} ms; first 41 at batch ${caseVal[c].tfBatch ? rng(caseVal[c].tfBatch, String) + ', ' + rng(caseVal[c].tfAfter) + ' s after the first visible batch' : 'never'}`);
}
// one-change comparisons between cases: the median of the three run medians of each case, and their ratio
const cv = (c, v, t = '25') => median((caseVal[c]?.[v]?.[t] || []).filter(Number.isFinite));
const cmp = (label, a, av, b, bv, t = '25') => p(`   ${label}: ${a} ${av} ${f1(cv(a, av, t))} / ${b} ${bv} ${f1(cv(b, bv, t))} = ${f2(cv(a, av, t) / cv(b, bv, t))}  (run medians ${rng(caseVal[a]?.[av]?.[t] || [])} against ${rng(caseVal[b]?.[bv]?.[t] || [])})`);
p();
p('PART A comparisons (analysis): the median of each case\'s three run medians, and their ratio');
cmp('the efficiency-mode flag, hidden', 't189 hidden eff', 'hidden', 't189 hidden', 'hidden');
cmp('hidden (a) against visible paced (b)', 't189 hidden', 'hidden', 't189 visible eff paced', 'visible');
cmp('hidden eff against visible eff paced (same flag, same 1 s spacing)', 't189 hidden eff', 'hidden', 't189 visible eff paced', 'visible');
cmp('visible spacing 1 s against 0.25 s', 't189 visible eff paced', 'visible', 't189 visible eff 250ms', 'visible');
cmp('hidden normal class (c) against hidden eff (idle, EcoQoS)', 't189 hidden nobg eff', 'hidden', 't189 hidden eff', 'hidden');
cmp('hidden normal class (c) against visible eff paced', 't189 hidden nobg eff', 'hidden', 't189 visible eff paced', 'visible');
cmp('hidden EcoQoS not set against hidden (a)', 't189 hidden no-ecoqos', 'hidden', 't189 hidden', 'hidden');
cmp('hidden EcoQoS not set against hidden normal class (c)', 't189 hidden no-ecoqos', 'hidden', 't189 hidden nobg eff', 'hidden');
cmp('hidden 0.25 s spacing against hidden 1 s (a)', 't189 hidden no-timer-throttling', 'hidden', 't189 hidden', 'hidden');
p(`   TurboFan control: hidden no-eff TurboFan ${f1(cv('t189 hidden no-eff', 'hidden', '41'))}; shown-again visible TurboFan ${f1(cv('t189 shown-again', 'visible', '41'))}; ratio ${f2(cv('t189 hidden no-eff', 'hidden', '41') / cv('t189 shown-again', 'visible', '41'))}`);
cmp('shown-again, visible Maglev at 0.25 s against visible eff 250ms', 't189 shown-again', 'visible', 't189 visible eff 250ms', 'visible');
p(`   shown-again visible Maglev (no flag) ${f1(cv('t189 shown-again', 'visible'))} against hidden no-eff TurboFan ${f1(cv('t189 hidden no-eff', 'hidden', '41'))}: ratio ${f2(cv('t189 shown-again', 'visible') / cv('t189 hidden no-eff', 'hidden', '41'))}`);
// pooled: every Maglev run median taken while V8's efficiency mode was on (forced by --efficiency-mode, or by the hiding without --no-efficiency-mode)
const effOn = [['t189 hidden', 'hidden'], ['t189 hidden eff', 'hidden'], ['t189 visible eff paced', 'visible'], ['t189 visible eff 250ms', 'visible'], ['t189 hidden nobg eff', 'hidden'],
  ['t189 hidden no-ecoqos', 'hidden'], ['t189 hidden no-timer-throttling', 'hidden'], ['t189 shown-again', 'hidden'], ['t189 shown-again paced eff', 'hidden'], ['t189 shown-again paced eff', 'visible']];
const pool = effOn.flatMap(([c, v]) => (caseVal[c]?.[v]?.['25'] || []).filter(Number.isFinite));
p(`   pooled (analysis): Maglev run medians with efficiency mode on, ${effOn.length} case-states, ${pool.length} values: ${rng(pool)}, median ${f1(median(pool))}`);
const poolB = effOn.filter(([c]) => c !== 't189 hidden').flatMap(([c, v]) => (caseVal[c]?.[v]?.['25'] || []).filter(Number.isFinite));
p(`   pooled (analysis): the same without the default hidden case (a), ${poolB.length} values: ${rng(poolB)}, median ${f1(median(poolB))}`);
const offM = caseVal['t189 shown-again']?.visible?.['25'] || [], tf = [...(caseVal['t189 hidden no-eff']?.hidden?.['41'] || []), ...(caseVal['t189 shown-again']?.visible?.['41'] || [])];
p(`   pooled (analysis): Maglev run medians with efficiency mode off (shown-again, visible part) ${rng(offM)}; TurboFan run medians (hidden no-eff, shown-again visible) ${rng(tf)}; ratio of pooled medians ${f2(median(pool) / median(offM))} (efficiency-mode Maglev over Maglev without it)`);
p();

// ---------- part B ----------
p('PART B: the navigation case\'s macOS checks, focused front tab unless the label says hidden-tab');
const partB = [...new Set(recs.filter((r) => !/^t189 /.test(r.label)).map(caseOf))];
for (const c of partB) {
  const rs = valid.filter((r) => caseOf(r) === c);
  p(`== ${c}: ${rs.length} valid of ${recs.filter((r) => caseOf(r) === c).length} records; mode ${[...new Set(rs.map((r) => r.mode))].join(', ')}, load ${[...new Set(rs.map((r) => r.load))].join(', ')}${rs[0]?.navTo ? ', to ' + [...new Set(rs.map((r) => r.navTo))].join(', ') : ''}; probe ${[...new Set(rs.map((r) => r.script))].join(', ')}`);
  p(cpuLine(rs));
  for (const r of rs) {
    const probe = r.lines.map((l) => /^(?:probe: )?status every 5000 calls: ([\d ]+) \| final (\d+) \| 200k calls ms ([\d.]+) \| visibility (\w+)(?: hasFocus (\w+))?/.exec(l)).find(Boolean);
    const wk = r.lines.map((l) => /^((?:shared )?worker): status every 5000 calls: ([\d ]+) \| final (\d+) \| 200k calls ms ([\d.]+)/.exec(l)).find(Boolean);
    const pv = r.lines.map((l) => /^page visibility: (\w+)/.exec(l)).find(Boolean);
    const batches = r.lines.map((l) => /^batch (\d+) at ([\d.]+) s: 200k calls ms ([\d.]+), status (\d+), visibility (\w+)/.exec(l)).filter(Boolean).map((m) => ({ n: +m[1], at: +m[2], ms: +m[3], st: m[4] }));
    const nav = r.events.find((e) => e.ev === 'navigate');
    const readyPids = (r.samples.find((s) => s.tag === 'ready')?.procs || []).filter((x) => x.type === 'renderer').map((x) => x.pid);
    let s = `   ${r.label}: gate ${r.gate ? r.gate.last.total : '-'} %, cpuBusyBefore ${r.cpuBusyBefore} %`;
    if (probe) s += ` | statuses ${probe[1].trim()} | final ${probe[2]} | ${probe[3]} ms | ${probe[4]}/${probe[5] || '-'}`;
    if (wk) s += ` | ${wk[1]}: statuses ${wk[2].trim()} | final ${wk[3]} | ${wk[4]} ms | page ${pv ? pv[1] : '?'}`;
    if (batches.length) { const later = batches.map((x) => x.ms); s += ` | ${batches.length} batches, statuses ${[...new Set(batches.map((x) => x.st))].join('/')}, median ${f1(median(later))} ms (batches 1 to 3 ${f1(median(later.slice(0, 3)))}, 4 on ${f1(median(later.slice(3)))})`; }
    if (r.probeStart) s += ` | probe page start ${r.probeStart.vis}/${r.probeStart.focus}`;
    if (nav) s += ` | waiting page held the state ${nav.waitedMs} ms in all, to ${nav.to || 'same'}`;
    s += ` | test renderer ${r.testPid} ${readyPids.includes(r.testPid) ? 'existed before the navigation (ready sample)' : 'new after the navigation'}; ${rendererStates(r, ['ready', 'end'])}`;
    p(s);
  }
  const fins = rs.map((r) => r.lines.map((l) => /final (\d+) \| 200k calls ms ([\d.]+)/.exec(l)).find(Boolean)).filter(Boolean);
  const by = (st) => fins.filter((m) => m[1] === st).map((m) => +m[2]);
  const bt = rs.map((r) => r.lines.map((l) => /^batch (\d+) at [\d.]+ s: 200k calls ms ([\d.]+), status (\d+)/.exec(l)).filter(Boolean)).filter((b) => b.length);
  if (bt.length) p(`   case: later batches per run ${rng(bt.map((b) => b.length), String)}, statuses ${[...new Set(bt.flatMap((b) => b.map((m) => m[3])))].join('/')}, run medians ${rng(bt.map((b) => median(b.map((m) => +m[2]))))} ms per 200 000 calls`);
  const ps = rs.map((r) => r.probeStart).filter(Boolean);
  if (ps.length) p(`   case: probe page's first script: visible in ${ps.filter((x) => x.vis === 'visible').length} of ${ps.length}, hidden in ${ps.filter((x) => x.vis === 'hidden').length}, focus true in ${ps.filter((x) => x.focus === true || x.focus === 'true').length} of ${ps.length}`);
  if (fins.length) p(`   case: final 41 (TurboFan) ${by('41').length} of ${fins.length} (${rng(by('41'))} ms), final 25 (Maglev) ${by('25').length} (${rng(by('25'))} ms)`);
}
console.log(out.join('\n'));

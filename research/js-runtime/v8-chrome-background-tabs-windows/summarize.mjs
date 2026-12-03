// summarize.mjs: reads the runs.jsonl that browser-run.mjs appends to and prints one summary per case (label without
// its "#n" suffix). Median = the middle value, the higher of the two middle ones for an even count (the doc's rule).
// Usage: node summarize.mjs <runs.jsonl> [--runs]   (--runs also prints every valid run's own line)
import fs from 'node:fs';

const file = process.argv[2]; const perRun = process.argv.includes('--runs');
const recs = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
// a script may print several lines in one console.log call (front-then-hidden.js prints rows.join('\n'))
for (const r of recs) r.lines = (r.lines || []).flatMap((l) => l.split('\n'));
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const rng = (a) => a.length ? `${Math.min(...a).toFixed(1)} to ${Math.max(...a).toFixed(1)}` : '-';
const groups = new Map();
for (const r of recs) { const k = r.label.replace(/\s*#\d+$/, ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }

for (const [k, rs] of groups) {
  const valid = rs.filter((r) => r.verdict === 'VALID');
  const head = `== ${k}: ${valid.length} valid, ${rs.filter((r) => r.verdict === 'INVALID').length} invalid, ${rs.filter((r) => r.verdict === 'NOT RUN').length} not run`;
  const cpu = valid.map((r) => r.cpuBusyBefore);
  const pri = [...new Set(valid.map((r) => (r.testRenderer?.byTag || []).filter((t) => !t.startsWith('launch')).join(', ')))];
  console.log(head + ` | CPU busy before ${rng(cpu)} % | test renderer: ${pri.join(' ; ') || '-'}`);
  // T-189: the Get-Counter gate's last reading before each valid run (whole machine, and the chrome.exe share)
  const gated = valid.filter((r) => r.gate && r.gate.last && !r.gate.last.error);
  if (gated.length) console.log(`   gate (Get-Counter, 2 s): total ${rng(gated.map((r) => r.gate.last.total))} %, chrome.exe ${rng(gated.map((r) => r.gate.last.chrome))} %, waited ${rng(gated.map((r) => r.gate.waitedMs / 1000))} s`);
  for (const r of rs.filter((x) => x.verdict !== 'VALID')) console.log(`   ${r.verdict}: ${r.reason || ''}`);
  // T-153: after a navigation, the probe page's own state when its first script ran (recorded, not checked)
  const ps = valid.filter((r) => r.probeStart); if (ps.length) console.log(`   probe page at its start: ${[...new Set(ps.map((r) => r.probeStart.vis + '/' + r.probeStart.focus))].map((s) => s + ' ' + ps.filter((r) => r.probeStart.vis + '/' + r.probeStart.focus === s).length).join(', ')} of ${ps.length}`);
  const probe = valid.map((r) => r.lines.map((l) => /^status every 5000 calls: ([\d ]+) \| final (\d+) \| 200k calls ms ([\d.]+) \| visibility (\w+) hasFocus (\w+)/.exec(l)).find(Boolean)).filter(Boolean);
  if (probe.length) {
    const fin = (f) => probe.filter((m) => m[2] === f);
    const allSame = (v) => probe.filter((m) => m[1].trim().split(/\s+/).every((x) => x === v)).length;
    console.log(`   probe: final 41 (TurboFan) ${fin('41').length} of ${probe.length}, final 25 (Maglev) ${fin('25').length}, other ${probe.length - fin('41').length - fin('25').length};` +
      ` 25 at all 12 readings ${allSame('25')}, 41 at all ${allSame('41')}, 537 at the end ${probe.filter((m) => m[1].trim().split(/\s+/).at(-1) === '537').length}`);
    console.log(`   ms TurboFan runs ${rng(fin('41').map((m) => +m[3]))} | Maglev runs ${rng(fin('25').map((m) => +m[3]))} | visibility ${[...new Set(probe.map((m) => m[4] + '/' + m[5]))].join(', ')}`);
    if (perRun) probe.forEach((m) => console.log('     ' + m[0]));
  }
  const p20 = valid.filter((r) => r.lines.some((l) => l.startsWith('batch ')));
  for (const r of p20) {
    const b = r.lines.map((l) => /^batch (\d+) at ([\d.]+) s: 200k calls ms ([\d.]+), status (\d+), visibility (\w+)/.exec(l)).filter(Boolean).map((m) => ({ n: +m[1], at: +m[2], ms: +m[3], st: m[4], vis: m[5] }));
    const first = r.lines.find((l) => l.startsWith('probe:')) || '';
    const m13 = median(b.filter((x) => x.n <= 3).map((x) => x.ms)), m4 = median(b.filter((x) => x.n >= 4).map((x) => x.ms));
    const m16 = median(b.filter((x) => x.n <= 6).map((x) => x.ms)), m7 = median(b.filter((x) => x.n >= 7).map((x) => x.ms));
    console.log(`   20-s run: ${b.length} batches, statuses ${[...new Set(b.map((x) => x.st))].join('/')}, vis ${[...new Set(b.map((x) => x.vis))].join('/')};` +
      ` median 1-3 ${m13.toFixed(1)}, 4+ ${m4.toFixed(1)} (x${(m4 / m13).toFixed(2)}); 1-6 ${m16.toFixed(1)}, 7+ ${m7.toFixed(1)} (x${(m7 / m16).toFixed(2)}); batch 4 at ${b[3]?.at} s, batch 7 at ${b[6]?.at} s | ${first.replace(/^probe: status every 5000 calls: /, 'inline probe ')}`);
  }
  const fth = valid.filter((r) => r.lines.some((l) => / f1 warm-up /.test(l)));
  for (const r of fth) {
    const rows = r.lines.map((l) => /^([\d.]+)s (visible|hidden) focus=(\w+) f1 (\d+) ([\d.]+)ms(?: f2 (\d+) ([\d.]+)ms)?/.exec(l)).filter(Boolean);
    const vis = rows.filter((m) => m[2] === 'visible'), hid = rows.filter((m) => m[2] === 'hidden');
    const mv = median(vis.map((m) => +m[5])), mh = median(hid.map((m) => +m[5])), m2 = median(hid.filter((m) => m[7]).map((m) => +m[7]));
    const w1 = r.lines.find((l) => / f1 warm-up /.test(l)) || '', w2 = r.lines.find((l) => / f2 warm-up /.test(l)) || '';
    console.log(`   front-then-hidden: f1 warm-up [${w1.split(': ')[1] || ''}], f1 statuses hidden ${[...new Set(hid.map((m) => m[4]))].join('/')}, first hidden batch at ${hid[0]?.[1]} s;` +
      ` f1 median visible ${mv.toFixed(1)} (${vis.length}), hidden ${mh.toFixed(1)} (${hid.length}), x${(mh / mv).toFixed(2)}; f2 warm-up [${w2.split(': ')[1] || ''}], f2 statuses ${[...new Set(hid.filter((m) => m[6]).map((m) => m[6]))].join('/')}, f2 median ${m2.toFixed(1)}`);
  }
  // T-153: worker-probe.js and sw-probe.js (the probe's line from the worker, then the page's visibility)
  const wk = valid.map((r) => {
    const m = r.lines.map((l) => /^((?:shared )?worker): status every 5000 calls: ([\d ]+) \| final (\d+) \| 200k calls ms ([\d.]+)/.exec(l)).find(Boolean);
    const v = r.lines.map((l) => /^page visibility: (\w+)/.exec(l)).find(Boolean);
    return m && { line: m[0], seen: m[2].trim().split(/\s+/), fin: m[3], ms: +m[4], vis: v ? v[1] : '?' };
  }).filter(Boolean);
  if (wk.length) {
    const fin = (f) => wk.filter((w) => w.fin === f);
    console.log(`   worker: final 41 (TurboFan) ${fin('41').length} of ${wk.length}, final 25 (Maglev) ${fin('25').length}; 25 at all 12 readings ${wk.filter((w) => w.seen.every((x) => x === '25')).length};` +
      ` 537 at the first reading ${wk.filter((w) => w.seen[0] === '537').length} | ms TurboFan runs ${rng(fin('41').map((w) => w.ms))} | Maglev runs ${rng(fin('25').map((w) => w.ms))} | page ${[...new Set(wk.map((w) => w.vis))].join(', ')}`);
    if (perRun) wk.forEach((w) => console.log('     ' + w.line + ' | page ' + w.vis));
  }
  // T-153: tier-long.js (seconds since start, visibility, status, batch ms), hidden first, then shown again
  const rows = (r) => r.lines.map((l) => /^([\d.]+)s (visible|hidden) (\d+) ([\d.]+)ms$/.exec(l)).filter(Boolean).map((m, i) => ({ n: i + 1, at: +m[1], vis: m[2], st: m[3], ms: +m[4] }));
  const tl = valid.filter((x) => x.lines.some((l) => /^[\d.]+s (visible|hidden) \d+ [\d.]+ms$/.test(l)));
  for (const r of tl.filter((x) => x.mode === 'hidden-then-visible')) {
    const b = rows(r);
    const hid = b.filter((x) => x.vis === 'hidden'), vis = b.filter((x) => x.vis === 'visible');
    const shown = vis[0], tf = b.find((x) => x.st === '41');
    const visM = vis.filter((x) => x.st !== '41'), visT = vis.filter((x) => x.st === '41');
    console.log(`   shown-again: ${b.length} batches; hidden ${hid.length} (statuses ${[...new Set(hid.map((x) => x.st))].join('/')}), first visible at ${shown?.at} s (batch ${shown?.n});` +
      ` first 41 at ${tf ? tf.at + ' s, batch ' + tf.n + ', ' + (tf.at - (shown ? shown.at : NaN)).toFixed(1) + ' s after shown, ' + ((tf.n - 1) * 100000) + ' calls before it' : 'never'};` +
      ` statuses visible ${[...new Set(vis.map((x) => x.st))].join('/')}; medians hidden after the first ${median(hid.slice(1).map((x) => x.ms)).toFixed(1)}, visible not 41 ${median(visM.map((x) => x.ms)).toFixed(1)} (${visM.length}), visible 41 ${median(visT.map((x) => x.ms)).toFixed(1)} (${visT.length})`);
  }
  // T-189: tier-long.js and tier-long-paced.js in any mode, one line per visibility state over the case's valid runs:
  // per run, the median time of the Maglev (25) and TurboFan (41) batches in that state, the run's first batch left out,
  // with the batch counts, and the median start-to-start spacing of consecutive batches in that state
  if (tl.length) {
    const per = tl.map((r) => {
      const b = rows(r); const o = {};
      for (const v of ['hidden', 'visible']) {
        const all = b.filter((x) => x.vis === v); if (!all.length) continue;
        const of = (st) => all.filter((x) => x.st === st && x.n > 1).map((x) => x.ms);
        const gaps = all.slice(1).map((x, i) => x.at - all[i].at).filter((g) => g >= 0);
        o[v] = { n: all.length, sts: [...new Set(all.map((x) => x.st))].join('/'), m25: of('25'), m41: of('41'), gap: median(gaps) };
      }
      return o;
    });
    const f = (a) => (a.length ? median(a).toFixed(1) + ' (' + a.length + ')' : '-');
    for (const v of ['hidden', 'visible']) {
      const xs = per.map((p) => p[v]).filter(Boolean); if (!xs.length) continue;
      console.log(`   batches ${v}: per run, Maglev median ms (batches) ${xs.map((x) => f(x.m25)).join(', ')}; TurboFan ${xs.map((x) => f(x.m41)).join(', ')};` +
        ` start-to-start median s ${xs.map((x) => (Number.isNaN(x.gap) ? '-' : x.gap.toFixed(1))).join(', ')}; statuses ${[...new Set(xs.map((x) => x.sts))].join(' ; ')}`);
    }
    if (perRun) tl.forEach((r) => console.log('     ' + rows(r).map((x) => `${x.at}s ${x.vis[0]} ${x.st} ${x.ms}`).join(' | ')));
  }
}

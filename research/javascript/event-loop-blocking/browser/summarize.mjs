#!/usr/bin/env node
// summarize.mjs (W3): prints compact tables from the W3 outputs (browser/prelim/ or browser/out/), for findings and the deep dive.
//   node browser/summarize.mjs browser/prelim     or     node browser/summarize.mjs browser/out
// No timing happens here; it only reads the .out files (one JSON object per line).
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2] || 'browser/out';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.out')).sort();
const lines = (f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
const load = (f) => { try { return fs.readFileSync(path.join(dir, f.replace(/\.out$/, '.load')), 'utf8').match(/load averages?: ([\d.]+)/g)?.map((x) => x.split(': ')[1]).join('→') ?? ''; } catch { return ''; } };
const fmt = (v) => (Array.isArray(v) ? (v.length ? v.join('+') : '-') : v === null || v === undefined ? '' : String(v));

// 1. Support matrix.
console.log('## support');
for (const f of files.filter((x) => x.includes('support'))) {
  const o = lines(f).find((x) => x.kind === 'support'); if (!o) { console.log(f, 'NO RESULT'); continue; }
  const del = Object.entries(o.entriesDelivered).map(([k, v]) => `${k}:${v}`).join(' ');
  const ft = Object.entries(o.features).filter(([, v]) => v !== 'undefined' && v !== false).map(([k]) => k).join(',');
  const r = o.nowResolution;
  console.log(`${f} coi=${o.crossOriginIsolated} | delivered ${del} | features ${ft} | now(): minStep ${r.minStepMs} ms, p50Step ${r.p50StepMs} ms, zeroDeltaShare ${r.zeroDeltaShare} | handlerSaw ${o.handlerSaw.map((h) => h.type + ':' + h.isTrusted).join(',')} | load ${load(f)}`);
}
// 2. Calibration: one row per case, the runs side by side.
console.log('\n## calibration (per case: blockMs | longtask | LoAF dur/blocking[render?] scripts | rAF max gap | timer hb max gap | mc hb max gap)');
const calibFiles = files.filter((x) => x.startsWith('calib') || x.startsWith('smoke-calib') || x.startsWith('w-calib'));
for (const f of calibFiles) {
  const all = lines(f); const h = all.find((x) => x.kind === 'header'); const s = all.find((x) => x.kind === 'summary');
  if (!h) { console.log(f, 'NO RESULT'); continue; }
  console.log(`\n### ${f} (${h.variant}; rAF frames ${h.rafFrames}, rAF gap p50 ${h.rafGapP50} ms; timer floor p50 ${h.timerFloorP50}; mc floor p50 ${h.mcFloorP50}, mc ticks ${h.mcTicks}; load ${load(f)})`);
  for (const c of all.filter((x) => x.kind === 'case')) {
    const lt = Array.isArray(c.longtask) ? fmt(c.longtask.map((x) => x.dur)) : 'n/a';
    const lf = Array.isArray(c.loaf) ? (c.loaf.length ? c.loaf.map((x) => `${x.dur}/${x.blocking}${x.renderStart ? 'R' : 'noR'}[${x.scripts.map((sc) => `${sc.invoker}:${sc.dur}${sc.forcedStyleAndLayout ? ` fsl${sc.forcedStyleAndLayout}` : ''}`).slice(0, 3).join(';')}${x.scripts.length > 3 ? `;+${x.scripts.length - 3}` : ''}]`).join(' ') : '-') : 'n/a';
    console.log(`${c.case.padEnd(30)} ${String(c.blockMs).padStart(7)} | lt ${lt.padEnd(8)} | loaf ${lf} | raf ${fmt(c.rafMaxGap)} | hb ${fmt(c.timerHbMaxGap)} | mc ${fmt(c.mcHbMaxGap)}`);
  }
  if (s) console.log(`summary: timer hb ${s.timerHeartbeat ? `p50 ${s.timerHeartbeat.gapP50} p99 ${s.timerHeartbeat.gapP99} max ${s.timerHeartbeat.gapMax} ticks ${s.timerHeartbeat.ticks}` : '-'}; mc hb ${s.mcHeartbeat ? `p50 ${s.mcHeartbeat.gapP50} p99 ${s.mcHeartbeat.gapP99} max ${s.mcHeartbeat.gapMax} ticks ${s.mcHeartbeat.ticks}` : '-'}; longtasks ${s.longtaskTotal}, LoAFs ${s.loafTotal}, rAF gap p90 ${s.rafGapP90} max ${s.rafGapMax}`);
}
// 3. Worker.
console.log('\n## worker');
for (const f of files.filter((x) => x.includes('worker'))) {
  const all = lines(f); const a = all.find((x) => x.kind === 'worker-spins'); const b = all.find((x) => x.kind === 'main-spins');
  if (!a || !b) { console.log(f, 'NO RESULT'); continue; }
  const spans = Array.isArray(a.mainHeartbeat.longSpans) ? a.mainHeartbeat.longSpans.map((x) => `${x.gapMs}@${x.startMs}`).join(',') || 'none' : a.mainHeartbeat.longSpans;
  console.log(`${f}: worker blocks ${a.workerBlocksMs.join(',')} -> worker hb max ${a.workerHeartbeat.gapMax}, p50 ${a.workerHeartbeat.gapP50}; main hb max ${a.mainHeartbeat.gapMax} p99 ${a.mainHeartbeat.gapP99} (main gaps >= 20 ms: ${spans}; timeline ${JSON.stringify(a.mainTimeline ?? null)}), rAF max ${a.mainRafMaxGap}, longtasks ${fmt(a.mainLongtasks)}, LoAFs ${fmt(a.mainLoafs)}; worker entry types ${fmt(a.workerInfo.supportedEntryTypesInWorker)} || control on main: hb max ${b.mainHeartbeat.gapMax}, rAF max ${b.mainRafMaxGap}, longtasks ${fmt(b.mainLongtasks)}, LoAFs ${fmt(b.mainLoafs)} | load ${load(f)}`);
}
// 4. Input.
console.log('\n## input');
for (const f of files.filter((x) => x.includes('input'))) {
  const all = lines(f); const h = all.find((x) => x.kind === 'input-run'); if (!h) { console.log(f, 'NO RESULT'); continue; }
  const handled = all.find((x) => x.kind === 'handled')?.handled ?? []; const ev = all.find((x) => x.kind === 'event-entries')?.entries ?? [];
  const it = all.find((x) => x.kind === 'interactions'); const lf = all.find((x) => x.kind === 'loaf'); const fi = all.find((x) => x.kind === 'first-input');
  console.log(`\n### ${f} (${h.browser} ${h.browserVersion}, ${h.mode}, ${h.input}; load ${load(f)})`);
  for (const hd of handled) {
    const mine = ev.filter((e) => Math.abs(e.start - hd.timeStamp) < 0.6 && (e.name === hd.type));
    const sameInteraction = mine[0]?.interactionId ? ev.filter((e) => e.interactionId === mine[0].interactionId) : [];
    console.log(`${hd.label.padEnd(20)} ${hd.type} isTrusted=${hd.isTrusted} handler ${hd.handlerMs} ms -> event entry ${mine.length ? mine.map((e) => `dur ${e.duration ?? e.dur} (delay ${e.inputDelay}, processing ${e.processing}, presentation ${e.presentation}) id ${e.interactionId}`).join('; ') : 'NONE'}${sameInteraction.length ? ` | interaction events ${sameInteraction.map((e) => e.name + ':' + e.dur).join(',')}` : ''}`);
  }
  const dt = all.find((x) => x.kind === 'event-entries-default-threshold');
  if (dt) console.log(`default durationThreshold observer: ${dt.count} entries, shortest ${dt.minDur} ms, types ${dt.names.join(',')}`);
  console.log(`first-input ${JSON.stringify(fi?.firstInput)}; interactionCount ${it?.interactionCount}, interactions seen ${it?.interactionsSeen}, INP estimate ${it?.inpEstimate}; LoAFs ${lf?.count}: ${(lf?.loaf ?? []).map((x) => `${x.dur}/${x.blocking} ui@${x.firstUIEventTimestamp} [${x.scripts.map((s) => s.invoker + ':' + s.dur).join(';')}]`).join(' ')}`);
  for (const t of all.filter((x) => x.kind === 'trace')) console.log(`trace: ${t.events} events, file ${t.file}; long events on the renderer main thread: ${t.longEventsOnRendererMain.map((e) => `${e.name} ${e.durMs} ms${e.data ? ' ' + JSON.stringify(e.data) : ''}`).join(' | ')}`);
  for (const p of all.filter((x) => x.kind === 'cpu-profile')) console.log(`cpu profile: ${p.samples} samples over ${p.spanMs} ms; top self time: ${p.top.map((t) => `${t.fn} ${t.selfMs} ms`).join(' | ')}`);
}

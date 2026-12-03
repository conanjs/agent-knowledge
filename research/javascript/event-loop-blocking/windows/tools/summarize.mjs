// summarize.mjs [area …]: the Windows pass's numbers as ranges over the runs of each case (tracker T-106, 2026-12-03).
// Reads windows/<area>/out/*.out (JSON lines) and *.load (CPU gate). A range "a–b (n)" is min–max over n runs (or trials).
// Usage: node windows/tools/summarize.mjs [node bun-deno browser input download-server download-browser cpu]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const W = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const areas = process.argv.slice(2).length ? process.argv.slice(2) : ['cpu', 'node', 'bun-deno', 'browser', 'input', 'download-server', 'download-browser'];
const r = (x, d = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : x);
const rng = (xs, d = 2) => { const v = xs.filter(Number.isFinite); if (!v.length) return '-'; const a = r(Math.min(...v), d); const b = r(Math.max(...v), d); return (a === b ? `${a}` : `${a}–${b}`) + ` (${v.length})`; };
const lines = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.includes('{')).map((l) => { try { return JSON.parse(l.slice(l.indexOf('{'))); } catch { return null; } }).filter(Boolean);
const outs = (area, re = /./) => { const d = path.join(W, area, 'out'); return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.out') && !f.includes('.invalid') && re.test(f)).sort().map((f) => ({ f, base: f.replace(/\.out$/, ''), caseName: f.replace(/-\d+\.out$/, ''), j: lines(path.join(d, f)) })) : []; };
const group = (list) => { const m = new Map(); for (const x of list) { if (!m.has(x.caseName)) m.set(x.caseName, []); m.get(x.caseName).push(x); } return m; };
const h = (t) => console.log(`\n## ${t}\n`);

for (const area of areas) {
  if (area === 'cpu') {
    h('CPU gate per area (\\Processor(_Total)\\% Processor Time, 2-second average)');
    for (const a of ['node', 'bun-deno', 'browser', 'download-server', 'download-browser']) {
      const d = path.join(W, a, 'out'); if (!fs.existsSync(d)) continue;
      const loads = fs.readdirSync(d).filter((f) => f.endsWith('.load')).map((f) => fs.readFileSync(path.join(d, f), 'utf8'));
      const before = []; const after = []; let busy = 0; let tries2 = 0;
      for (const l of loads) {
        for (const m of l.matchAll(/^before: \S+ cpu ([\d.]+)/gm)) before.push(Number(m[1]));
        for (const m of l.matchAll(/^after: +\S+ cpu ([\d.]+)/gm)) after.push(Number(m[1]));
        if (/BUSY/.test(l)) busy++;
        if (/reached on try [23]/.test(l)) tries2++;
      }
      console.log(`${a}: runs ${loads.length}; cpu before ${rng(before, 1)}; after ${rng(after, 1)}; BUSY ${busy}; gate reached only on try 2 or 3: ${tries2}`);
    }
  }
  if (area === 'node') {
    h('node: api-matrix');
    for (const x of outs('node', /api-matrix/)) { const j = x.j[0] || {}; console.log(`${x.base}: node ${j.version} libuv ${j.libuv} eldDefault ${JSON.stringify(j.eldDefault)} samplePerIteration ${j.eldSamplePerIterationArg}/${j.eldSamplePerIterationHonoured} (${j.eldSamplePerIterationSamplesIn300ms} samples) res0 ${j.eldResolution0} res0.5 ${j.eldResolution0_5} uvMetrics ${JSON.stringify(j.uvMetricsInfo)} gcKinds ${j.gcKindConstants?.length}`); }
    h('node: monitorEventLoopDelay (interval mode): max per block (ms) over runs x trials; idle min/p50/max');
    for (const [c, runs] of group(outs('node', /eld-calibrate-interval/))) {
      const all = runs.flatMap((x) => x.j);
      for (const R of [1, 10, 20]) {
        const idle = all.filter((e) => e.kind === 'idle' && e.resolutionMs === R);
        const row = [5, 20, 50, 100, 250].map((B) => `${B}:${rng(all.filter((e) => e.kind === 'block' && e.resolutionMs === R && e.blockMs === B).map((e) => e.maxMs), 1)}`).join(' ');
        console.log(`${c} R=${R}: idle min ${rng(idle.map((e) => e.minMs))} p50 ${rng(idle.map((e) => e.p50Ms))} count ${rng(idle.map((e) => e.count), 0)} | ${row}`);
      }
      const ex = all.filter((e) => e.kind === 'exceeds-check'); console.log(`${c} exceeds after 1 s block: ${rng(ex.map((e) => e.exceeds), 0)} max ${rng(ex.map((e) => e.maxMs), 1)}`);
    }
    h('node: probe heartbeat: largest gap per block (ms); idle p50');
    for (const [c, runs] of group(outs('node', /probe-calibrate/))) {
      const all = runs.flatMap((x) => x.j);
      for (const I of [1, 10]) {
        const idle = all.filter((e) => e.kind === 'idle' && e.intervalMs === I);
        console.log(`${c} I=${I}: idle p50 ${rng(idle.map((e) => e.gapP50))} p99 ${rng(idle.map((e) => e.gapP99))} | ` + [5, 20, 50, 100, 250].map((B) => `${B}:${rng(all.filter((e) => e.kind === 'block' && e.intervalMs === I && e.blockMs === B).map((e) => e.gapMax), 1)}`).join(' '));
      }
    }
    h('node: timer floor (p50 of the gap, ms)');
    for (const [c, runs] of group(outs('node', /timer-floor/))) {
      const all = runs.flatMap((x) => x.j);
      const st = [1, 2, 5, 10].map((d) => `setTimeout(${d}) ${rng(all.filter((e) => e.kind === 'setTimeout-chain' && e.requestedMs === d).map((e) => e.gapMs.p50), 3)}`).join('; ');
      const aw = [0.1, 1, 2, 5, 10].map((d) => `Atomics.wait(${d}) ${rng(all.filter((e) => e.kind === 'Atomics.wait' && e.requestedMs === d).map((e) => e.sleptMs.p50), 3)}`).join('; ');
      const im = rng(all.filter((e) => e.kind === 'setImmediate-chain').map((e) => e.usPerIteration), 3);
      const lc = all.filter((e) => e.kind === 'loop-clock-offset').map((e) => `${e.offsetMs.p50}/${e.offsetMs.p99}`).join(' ');
      console.log(`${c}: ${st}\n   ${aw}\n   setImmediate us/iteration ${im}; loop-clock offset p50/p99 ${lc}`);
    }
    h('node: ELU calibration');
    const elu = outs('node', /elu-calibrate/).flatMap((x) => x.j.map((e) => ({ ...e, c: x.caseName })));
    for (const name of [...new Set(elu.filter((e) => e.name).map((e) => e.c + ' ' + e.name))]) {
      const es = elu.filter((e) => e.c + ' ' + e.name === name);
      if (es[0].kind === 'worker') console.log(`${name}: workerElu ${rng(es.map((e) => e.workerElu), 3)} mainElu ${rng(es.map((e) => e.mainElu), 3)}`);
      else console.log(`${name}: elu ${rng(es.map((e) => e.elu), 3)} active ${rng(es.map((e) => e.activeMs), 0)} cpu user+sys ${rng(es.map((e) => e.cpuUserMs + e.cpuSystemMs), 0)} hb max ${rng(es.map((e) => e.hbGapMax), 1)} eld max ${rng(es.map((e) => e.eldMaxMs), 1)} eld p99 ${rng(es.map((e) => e.eldP99Ms), 1)}`);
    }
  }
  if (area === 'bun-deno') {
    h('bun-deno: api-matrix (first run of each)');
    for (const [c, runs] of group(outs('bun-deno', /api-matrix/))) {
      const j = runs[0].j; const g = (api) => j.find((e) => e.api === api) || {};
      const elu = g('perf_hooks.performance.eventLoopUtilization'); const eld = g('perf_hooks.monitorEventLoopDelay'); const gc = g('PerformanceObserver gc'); const cpu = g('process.cpuUsage');
      const all = runs.map((x) => x.j.find((e) => e.api === 'perf_hooks.monitorEventLoopDelay')?.maxMs);
      const eluU = runs.map((x) => x.j.find((e) => e.api === 'perf_hooks.performance.eventLoopUtilization')?.delta?.utilization);
      console.log(`${c}: ELU present ${elu.present} utilization ${rng(eluU, 3)} | ELD max after 100 ms ${rng(all, 1)} count ${eld.countAfter100msBlock} | gc entries ${gc.entriesReceived} | cpuUsage 100ms busy user ${cpu.deltaAfter100msBusy?.user}`);
    }
    h('bun-deno: heartbeat calibration: gap covering the block (ms); idle gap p50');
    for (const [c, runs] of group(outs('bun-deno', /calib-hb/))) {
      const all = runs.flatMap((x) => x.j).filter((e) => e.case === 'calib-hb');
      console.log(`${c}: p50 ${rng(all.map((e) => e.gapP50))} | ` + [5, 20, 50, 100, 250].map((B) => `${B}:${rng(all.filter((e) => e.blockMs === B).map((e) => e.gapCoveringBlockMs), 1)}`).join(' ') + ` | max other gap ${rng(all.map((e) => e.maxOtherGapMs), 1)}`);
    }
    h('bun-deno: monitorEventLoopDelay calibration: max (ms) per block; count');
    for (const [c, runs] of group(outs('bun-deno', /calib-eld/))) {
      const all = runs.flatMap((x) => x.j).filter((e) => e.case === 'calib-eld');
      console.log(`${c}: ` + [5, 20, 50, 100, 250].map((B) => `${B}:${rng(all.filter((e) => e.blockMs === B).map((e) => e.max), 1)}`).join(' ') + ` | min ${rng(all.map((e) => e.min))} p50 ${rng(all.map((e) => e.p50))} count ${rng(all.map((e) => e.count), 0)}`);
    }
    h('bun-deno: timer floor (p50, ms)');
    for (const [c, runs] of group(outs('bun-deno', /timer-floor/))) {
      const all = runs.flatMap((x) => x.j).filter((e) => e.case === 'timer-floor');
      const mech = [...new Set(all.map((e) => e.mechanism))];
      console.log(`${c}: ` + mech.map((m) => `${m}: ${rng(all.filter((e) => e.mechanism === m).map((e) => e.p50), 3)}`).join('; '));
      const env = runs[0].j.find((e) => e.case === 'timer-floor-env'); if (env) console.log(`   env: ${env.kernel?.slice(0, 60)} timerslack ${env.timerslack_ns} clocksource ${env.clocksource} nproc ${env.nproc}`);
    }
  }
  if (area === 'browser') {
    h('browser: support');
    for (const x of outs('browser', /support/)) {
      const j = x.j.find((e) => e.kind === 'support'); if (!j) { console.log(`${x.base}: no output`); continue; }
      const d = j.entriesDelivered;
      console.log(`${x.base}: coi ${j.crossOriginIsolated} types ${j.supported.length} [${j.supported.join(',')}] longtask ${d.longtask ?? '-'} loaf ${d['long-animation-frame'] ?? '-'} event ${d.event ?? '-'} | now() minStep ${j.nowResolution.minStepMs} p50Step ${j.nowResolution.p50StepMs} | handlerSaw ${j.handlerSaw.map((s) => s.isTrusted).join(',')}`);
    }
    h('browser: calibration (timer heartbeat + rAF loop), per case over 3 runs');
    for (const b of ['chrome', 'edge', 'firefox']) {
      const runs = outs('browser', new RegExp(`^win-calib-${b}-\\d`)); if (!runs.length) continue;
      const hd = runs.map((x) => x.j.find((e) => e.kind === 'header')).filter(Boolean);
      const sm = runs.map((x) => x.j.find((e) => e.kind === 'summary')).filter(Boolean);
      console.log(`${b}: timer floor p50 ${rng(hd.map((e) => e.timerFloorP50))} rAF gap p50 ${rng(hd.map((e) => e.rafGapP50))} hb p99 ${rng(sm.map((e) => e.timerHeartbeat?.gapP99))} longtasks ${rng(sm.map((e) => e.longtaskTotal), 0)} loafs ${rng(sm.map((e) => e.loafTotal), 0)}`);
      const cs = runs.flatMap((x) => x.j.filter((e) => e.kind === 'case'));
      for (const name of [...new Set(cs.map((e) => e.case))]) {
        const es = cs.filter((e) => e.case === name);
        const lt = es.map((e) => (Array.isArray(e.longtask) ? Math.max(0, ...e.longtask.map((t) => t.dur)) : NaN));
        const lf = es.map((e) => (Array.isArray(e.loaf) ? Math.max(0, ...e.loaf.map((t) => t.dur)) : NaN));
        const lb = es.map((e) => (Array.isArray(e.loaf) ? Math.max(0, ...e.loaf.map((t) => t.blocking)) : NaN));
        console.log(`   ${name.padEnd(28)} block ${rng(es.map((e) => e.blockMs), 1)} | hb ${rng(es.map((e) => e.timerHbMaxGap), 1)} | rAF ${rng(es.map((e) => e.rafMaxGap), 1)} | longtask ${rng(lt, 1)} | LoAF ${rng(lf, 1)} blocking ${rng(lb, 1)}`);
      }
    }
    h('browser: busy worker vs main thread');
    for (const b of ['chrome', 'edge', 'firefox']) {
      const runs = outs('browser', new RegExp(`^win-worker-${b}-\\d`)); if (!runs.length) continue;
      const ws = runs.map((x) => x.j.find((e) => e.kind === 'worker-spins')).filter(Boolean); const ms = runs.map((x) => x.j.find((e) => e.kind === 'main-spins')).filter(Boolean);
      console.log(`${b}: worker spins -> main hb max ${rng(ws.map((e) => e.mainHeartbeat.gapMax), 1)} p99 ${rng(ws.map((e) => e.mainHeartbeat.gapP99), 1)}, worker's own hb max ${rng(ws.map((e) => e.workerHeartbeat.gapMax), 1)}, new Worker() ${rng(ws.map((e) => e.mainTimeline.newWorkerCallMs), 2)} ms | main spins -> main hb max ${rng(ms.map((e) => e.mainHeartbeat.gapMax), 1)}`);
    }
  }
  if (area === 'input') {
    h('browser: trusted input (Event Timing entry of the handler\'s own event; per handler over runs x reps)');
    for (const b of ['chrome', 'edge', 'firefox']) {
      const runs = outs('browser', new RegExp(`^win-input-${b}-\\d`)); if (!runs.length) continue;
      const per = new Map(); let untrusted = 0; let untrustedEntries = 0; const inp = []; const ic = []; const dflt = []; const dfltN = []; const lfN = []; const lfMax = []; const fi = [];
      const ver = runs[0].j.find((e) => e.kind === 'input-run')?.browserVersion;
      for (const x of runs) {
        const handled = x.j.find((e) => e.kind === 'handled')?.handled ?? []; const ev = x.j.find((e) => e.kind === 'event-entries')?.entries ?? [];
        for (const hd of handled) {
          const mine = ev.filter((e) => Math.abs(e.start - hd.timeStamp) < 0.6 && e.name === hd.type);
          if (!hd.isTrusted) { untrusted++; untrustedEntries += mine.length; continue; }
          const k = hd.label.replace(/-r\d+$/, ''); if (!per.has(k)) per.set(k, { handler: [], dur: [], delay: [], pres: [], none: 0, n: 0 });
          const p = per.get(k); p.n++; p.handler.push(hd.handlerMs);
          if (mine.length) { p.dur.push(mine[0].dur); p.delay.push(mine[0].inputDelay); p.pres.push(mine[0].presentation); } else p.none++;
        }
        const it = x.j.find((e) => e.kind === 'interactions'); inp.push(it?.inpEstimate); ic.push(it?.interactionCount);
        const dt = x.j.find((e) => e.kind === 'event-entries-default-threshold'); dflt.push(dt?.minDur); dfltN.push(dt?.count);
        const lf = x.j.find((e) => e.kind === 'loaf'); lfN.push(lf?.count); lfMax.push(lf?.loaf?.length ? Math.max(...lf.loaf.map((l) => l.dur)) : NaN);
        fi.push(x.j.find((e) => e.kind === 'first-input')?.firstInput?.[0]?.dur);
      }
      console.log(`${b} ${ver} (${runs.length} runs): INP estimate ${rng(inp, 0)}; interactionCount ${rng(ic, 0)}; first-input dur ${rng(fi, 0)}; default-threshold observer ${rng(dfltN, 0)} entries, shortest ${rng(dflt, 0)}; script clicks handled ${untrusted}, entries for them ${untrustedEntries}; LoAF ${rng(lfN, 0)} entries, longest ${rng(lfMax, 1)}`);
      for (const [k, p] of per) console.log(`   ${k.padEnd(12)} handler ${rng(p.handler, 1)} | duration ${rng(p.dur, 0)} input delay ${rng(p.delay, 1)} presentation ${rng(p.pres, 1)} | no entry ${p.none} of ${p.n}`);
    }
  }
  if (area === 'download-server') {
    h('download-server: per case over 3 runs');
    for (const [c, runs] of group(outs('download-server', /^win-(c-|shaped-)?(node|bun|deno)-/))) {
      const res = runs.map((x) => x.j.find((e) => e.kind === 'result')).filter(Boolean); const pg = runs.map((x) => x.j.find((e) => e.kind === 'pinger')).filter(Boolean);
      if (!res.length) { console.log(`${c}: no result`); continue; }
      const top = (e) => (e.probe.longSpans || []).slice().sort((a, b) => b.gapMs - a.gapMs)[0];
      const thr = (e) => e.threadCpu?.mainThreadCpuMs; const oth = (e) => e.threadCpu?.otherThreadsCpuMs;
      const pth = (e) => e.threads?.mainThreadMs; const poth = (e) => e.threads?.otherThreadsMs;
      const names = res.filter((e) => e.threads).map((e) => Object.entries(e.threads.byName).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n, v]) => `${n}=${v}`).join(',')).join(' | ');
      const blocks = c.endsWith('calib') ? ' | blocks: ' + [5, 20, 50, 100, 250].map((B) => `${B}:${rng(res.map((e) => { const m = e.probe.marks.find((k) => k.label === `block-${B}`); const s = (e.probe.longSpans || []).find((sp) => m && sp.startMs <= m.atMs + 0.01 && m.atMs < sp.startMs + sp.gapMs); return s ? s.gapMs : NaN; }), 1)}`).join(' ') : '';
      console.log(`${c}: MB/s ${rng(res.map((e) => e.download.MBps), 0)} ms ${rng(res.map((e) => e.download.ms), 0)} chunks ${rng(res.map((e) => e.download.chunks), 0)} | gap max ${rng(res.map((e) => e.probe.gapMax), 1)} p99 ${rng(res.map((e) => e.probe.gapP99), 1)} p50 ${rng(res.map((e) => e.probe.gapP50), 2)} idle p50 ${rng(res.map((e) => e.idleProbe.gapP50), 2)} | top span ${res.map((e) => { const s = top(e); return s ? `${s.gapMs}@${s.startMs}` : '-'; }).join(' ')} | body-done ${res.map((e) => e.probe.marks.find((m) => m.label === 'body-done' || m.label === 'message')?.atMs ?? '-').join(' ')}`);
      console.log(`   elu ${rng(res.map((e) => e.elu?.utilization), 3)} eld max ${rng(res.map((e) => e.delay?.max), 1)} | cpu main ${rng(res.map(thr), 0)} other ${rng(res.map(oth), 0)} (threadCpuUsage) | /proc main ${rng(res.map(pth), 0)} other ${rng(res.map(poth), 0)} ${names} | rss ${rng(res.map((e) => e.memory.rssMB), 0)} | gc ${rng(res.map((e) => e.gc?.count), 0)}/${rng(res.map((e) => e.gc?.maxMs), 1)} | ping download p50 ${rng(pg.map((p) => p.phases.download.p50), 1)} max ${rng(pg.map((p) => p.phases.download.max), 1)} idle max ${rng(pg.map((p) => p.phases.idle.max), 1)}${blocks}`);
      const errs = res.filter((e) => e.error); if (errs.length) console.log(`   ERRORS ${errs.length}: ${errs[0].error.slice(0, 160)}`);
    }
    h('download-server: end costs (ms; probe max gap)');
    for (const [c, runs] of group(outs('download-server', /endcosts/))) {
      const all = runs.map((x) => x.j.find((e) => e.kind === 'end-costs')).filter(Boolean);
      const steps = [...new Set(all.flatMap((e) => e.steps.map((s) => s.step)))];
      console.log(`${c}: ` + steps.map((s) => `${s} ${rng(all.map((e) => e.steps.find((t) => t.step === s)?.ms), 1)} gap ${rng(all.map((e) => e.steps.find((t) => t.step === s)?.probeMaxGap), 1)}`).join('; '));
    }
    for (const x of outs('download-server', /thread-cpu-check/)) console.log(`${x.base}: ${JSON.stringify(x.j[0]?.workerSpins500_mainSleeps700)} ${JSON.stringify(x.j[0]?.mainSpins300)} ${x.j[0]?.verdict}`);
  }
  if (area === 'download-browser') {
    h('download-browser: per case over 3 runs');
    for (const [c, runs] of group(outs('download-browser'))) {
      const js = runs.map((x) => x.j[0]).filter((j) => j && !j.error);
      const errs = runs.length - js.length;
      if (!js.length) { console.log(`${c}: no result (${runs.map((x) => (x.j[0]?.error || 'no output').slice(0, 80)).join(' | ')})`); continue; }
      const top = (j) => (j.heartbeat?.longSpans || []).slice().sort((a, b) => b.gapMs - a.gapMs)[0];
      const ph = Object.keys(js[0].facts || {}).filter((k) => typeof js[0].facts[k] === 'number' && /Ms$/.test(k));
      console.log(`${c}: window ${rng(js.map((j) => j.windowMs), 0)} MB/s ${rng(js.map((j) => j.pageMBps), 0)} | gap p50 ${rng(js.map((j) => j.heartbeat?.gapP50), 1)} p99 ${rng(js.map((j) => j.heartbeat?.gapP99), 1)} max ${rng(js.map((j) => j.heartbeat?.gapMax), 1)} | top ${js.map((j) => { const s = top(j); return s ? `${s.gapMs}@${s.startMs}` : '-'; }).join(' ')} | rAF max ${rng(js.map((j) => j.raf?.gapMax), 1)} | LoAF ${rng(js.map((j) => j.loaf?.count), 0)}/${rng(js.map((j) => j.loaf?.maxDuration), 1)} | longtask ${rng(js.map((j) => j.longtask?.count), 0)}/${rng(js.map((j) => j.longtask?.max), 1)} | heap ${rng(js.map((j) => j.memory?.usedJSHeapMaxMiB), 1)}${errs ? ` | ERRORS ${errs}` : ''}`);
      if (ph.length) console.log('   ' + ph.map((k) => `${k} ${rng(js.map((j) => j.facts[k]), 1)}`).join('; '));
    }
  }
}

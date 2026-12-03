#!/usr/bin/env node
// summarize.mjs (area download-browser): one table row per run from the .out files of a folder (prelim/ or out/).
//   node download-browser/summarize.mjs download-browser/prelim [filter-regex] [--trace]
// Columns: window = ms from just before fetch() to the end of the variant; MB/s page (decoded bytes / window) and server;
// heartbeat gap p50 / p99 / max and counts ≥16 and ≥50 ms; rAF max gap; LoAF count / max duration / summed blockingDuration;
// longtask count / max; usedJSHeapSize peak (Chrome); phases = the variant's own timings. --trace prints trace-run summaries.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || 'download-browser/prelim';
const filt = new RegExp(process.argv.slice(3).find((a) => !a.startsWith('--')) || '.');
const showTrace = process.argv.includes('--trace');
const md = process.argv.includes('--md');   // one markdown table row per run instead of the text lines
if (md) console.log('| run | window ms | MB/s page/server | gap p50/p99/max ms | gaps ≥16/≥50 | rAF max ms | LoAF n/max/blocking | longtask n/max | heap max MiB | phases | load 1-min before/after |\n|---|---|---|---|---|---|---|---|---|---|---|');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.out') && filt.test(f)).sort();
const load = (f) => { try { return fs.readFileSync(path.join(dir, f.replace(/\.out$/, '.load')), 'utf8').match(/load averages?: ([\d.]+)/g)?.map((x) => x.split(': ')[1]).join('/') || ''; } catch { return ''; } };
for (const f of files) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => l.startsWith('{'));
  const name = f.replace(/\.out$/, '');
  if (!lines.length) { console.log(`${name}: no JSON output (see .err)`); continue; }
  const j = JSON.parse(lines[0]);
  if (j.error && !j.variant) { console.log(`${name}: ERROR ${j.error.slice(0, 200)}`); continue; }
  const h = j.heartbeat || {}; const l = j.loaf; const t = j.longtask; const m = j.memory;
  const ph = j.facts ? Object.entries(j.facts).filter(([k, v]) => typeof v === 'number' && /Ms$|chunks|progressEvents/.test(k)).map(([k, v]) => `${k}=${v}`).join(' ') : '';
  const wk = j.facts?.worker ? ` | worker: ${Object.entries(j.facts.worker).filter(([k, v]) => typeof v === 'number').map(([k, v]) => `${k}=${v}`).join(' ')} hb(max ${j.facts.worker.workerHeartbeat?.gapMax})` : '';
  if (md) {
    console.log(`| ${name} | ${j.windowMs} | ${j.pageMBps}/${j.server?.serverMBps ?? '-'} | ${h.gapP50}/${h.gapP99}/${h.gapMax} | ${h.gapsOver16}/${h.gapsOver50} | ${j.raf?.gapMax} | ${l ? `${l.count}/${l.maxDuration}/${l.sumBlocking}` : '-'} | ${t ? `${t.count}/${t.max}` : '-'} | ${m ? m.usedJSHeapMaxMiB : '-'} | ${ph}${wk} | ${load(f)} |`);
    continue;
  }
  console.log(`${name.padEnd(44)} win=${j.windowMs} MB/s=${j.pageMBps}/${j.server?.serverMBps ?? '-'} hb p50/p99/max=${h.gapP50}/${h.gapP99}/${h.gapMax} ≥16:${h.gapsOver16} ≥50:${h.gapsOver50} raf.max=${j.raf?.gapMax} ` +
    (l ? `loaf=${l.count}/${l.maxDuration}/${l.sumBlocking} ` : '') + (t ? `lt=${t.count}/${t.max} ` : '') + (m ? `heapMax=${m.usedJSHeapMaxMiB} ` : '') +
    `idle.p99=${j.idle?.gapP99} load=${load(f)} ${j.error ? 'ERROR ' + j.error.slice(0, 80) : ''}\n    ${ph}${wk}`);
  if (h.longSpans?.length) console.log('    longSpans ' + h.longSpans.map((s) => `${s.gapMs}@${s.startMs}`).join(' '));
  if (/blocked/.test(j.variant)) console.log('    server timeline ' + JSON.stringify(j.server?.timeline) + (j.facts?.worker?.timeline ? '\n    worker timeline ' + JSON.stringify(j.facts.worker.timeline) : ''));
  if (showTrace && lines[1]) {
    const tr = JSON.parse(lines[1]).trace;
    if (tr.error) { console.log('    TRACE ' + tr.error); continue; }
    const rm = tr.rendererMain;
    console.log(`    TRACE main: download busy ${rm.download.busyMs} ms of ${tr.downloadMs} (${rm.download.busyPct}%), ${rm.download.tasks} tasks; window busy ${rm.busyMs}, max task ${rm.maxTaskMs}, ≥16:${rm.tasksOver16ms} ≥50:${rm.tasksOver50ms}`);
    console.log('    threads: ' + tr.threads.slice(0, 8).map((x) => `${x.thread} ${x.busyDownloadMs}/${x.busyMs}ms`).join(' | '));
    console.log('    longest: ' + tr.longestMainTasks.slice(0, 3).map((x) => `${x.durMs}ms@${x.atMs} [${x.postedFrom}] ${x.inner.slice(0, 3).join(', ')}`).join(' || '));
    console.log('    gc: ' + tr.mainGc.slice(0, 5).map((g) => `${g.name} ×${g.n} ${g.totalMs}ms max ${g.maxMs}`).join(', '));
    console.log('    main events: ' + tr.mainEventTotalsInDownload.slice(0, 6).join(', '));
  }
}

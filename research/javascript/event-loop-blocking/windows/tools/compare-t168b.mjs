// compare-t168b.mjs (tracker T-168, the rest; 2026-12-04): the shortened Windows pass of pass-t168b.ps1 (-Rounds 1, parts
// w-browser, w-dl, dl-extra, server-native) beside the macOS runs of the same case names.
//   node windows/tools/compare-t168b.mjs --mac=<folder> [--log=windows/pass-t168b.log]
// <folder> holds the macOS raw outputs extracted from the lab's own archives:
//   tar -xzf browser/out.tar.gz -C <folder>/browser; the same for download-browser and download-server
// Windows files: windows/<area>/out/win-<case>-<n>.* (extract windows/<area>/out-t168b.tar.gz -C windows/<area>). The runs are
// the "run win-… exit" lines of the pass log (smoke runs left out; the last line of a case wins). The macOS case name is the
// Windows name without "win-" and without the run number; a macOS range "a–b (n)" is min–max over its n runs.
// Columns per area: see the header line each table prints. Every number in RESULTS.md §10 comes from this script's output
// (windows/compare-t168b.txt).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const W = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opt = { log: path.join(W, 'pass-t168b.log'), mac: null };
for (const a of process.argv.slice(2)) { if (a.startsWith('--mac=')) opt.mac = a.slice(6); else if (a.startsWith('--log=')) opt.log = a.slice(6); }
if (!opt.mac) { console.error('usage: compare-t168b.mjs --mac=<folder with browser/, download-browser/, download-server/ out/ folders>'); process.exit(2); }

const r = (x, d = 1) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
const rng = (xs, d = 1) => { const v = xs.filter(Number.isFinite); if (!v.length) return '-'; const a = r(Math.min(...v), d); const b = r(Math.max(...v), d); return (a === b ? `${a}` : `${a}–${b}`) + ` (${v.length})`; };
const one = (x, d = 1) => (Number.isFinite(x) ? String(r(x, d)) : '-');
const jl = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.includes('{')).map((l) => { try { return JSON.parse(l.slice(l.indexOf('{'))); } catch { return null; } }).filter(Boolean) : []);
const AREAS = ['browser', 'download-browser', 'download-server'];
const areaOf = (name) => AREAS.find((a) => fs.existsSync(path.join(W, a, 'out', name + '.out')));

// ---- the runs of the pass (log), their gate and validity ----
const runs = new Map();
for (const l of fs.readFileSync(opt.log, 'utf8').split(/\r?\n/)) {
  const m = /^(\d\d:\d\d:\d\d) run (win-\S+) exit (-?\d+) cpu before ([\d.]+) after ([\d.]+) gate try (.+?) \(([\d.]+) s\)$/.exec(l);
  if (!m || m[2].startsWith('win-smoke')) continue;
  runs.set(m[2], { time: m[1], name: m[2], rc: Number(m[3]), before: Number(m[4]), after: Number(m[5]), gate: m[6], secs: Number(m[7]) });
}
const list = [...runs.values()];
const invalid = []; const busy = list.filter((x) => /BUSY/.test(x.gate));
for (const x of list) {
  x.area = areaOf(x.name);
  if (!x.area) continue;
  const d = path.join(W, x.area, 'out');
  x.invalidAttempts = fs.readdirSync(d).filter((f) => f.startsWith(x.name + '.invalid') && f.endsWith('.out')).length;
  if (x.invalidAttempts) invalid.push(`${x.name} (${x.invalidAttempts})`);
  x.j = jl(path.join(d, x.name + '.out'));
  const err = x.j.map((e) => e.error).find((e) => e);
  x.valid = x.rc === 0 && !err && x.j.length > 0;
  x.err = err || (x.rc !== 0 ? `exit ${x.rc}` : x.j.length ? null : 'no output');
}
console.log('# Shortened Windows pass (pass-t168b.ps1 -Rounds 1) beside macOS\n');
console.log(`runs: ${list.length}; first ${list[0]?.time}, last ${list.at(-1)?.time} (pass log times, local)`);
console.log(`CPU before each run (2-second average): ${rng(list.map((x) => x.before))} %; after: ${rng(list.map((x) => x.after))} %`);
console.log(`gate tries: ${[...new Set(list.map((x) => x.gate))].join(', ')}; BUSY runs: ${busy.length}${busy.length ? ' — ' + busy.map((x) => x.name).join(', ') : ''}`);
console.log(`valid (exit 0, no error field): ${list.filter((x) => x.valid).length}; not valid: ${list.filter((x) => !x.valid).map((x) => `${x.name} (${x.err})`).join(', ') || 'none'}`);
console.log(`runs repeated after an INVALID attempt (exit 4): ${invalid.join(', ') || 'none'}`);

const macRuns = (area, macName) => {
  const d = path.join(opt.mac, area, 'out'); if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => f.endsWith('.out') && !f.includes('.invalid') && f.replace(/-\d+\.out$/, '') === macName).map((f) => jl(path.join(d, f)));
};
const macName = (name) => name.replace(/^win-/, '').replace(/-\d+$/, '');
const table = (title, header, rows) => { console.log(`\n## ${title}\n\n| ${header.join(' | ')} |\n|${header.map(() => '---').join('|')}|`); for (const row of rows) console.log(`| ${row.join(' | ')} |`); };
const pair = (win, macs, get, d = 1) => `${one(get(win), d)} / ${rng(macs.map(get), d)}`;

// ---- browser area: calib, worker, input, support ----
const B = list.filter((x) => x.area === 'browser');
const find = (j, k) => j.find((e) => e.kind === k);
table('browser: calibration (calib.js) — Windows 1 run / macOS range (runs)', ['case', 'idle timer heartbeat p50 ms', 'rAF gap p90 ms', 'rAF gap max ms', 'heartbeat gap max ms', 'longtask entries', 'LoAF entries'],
  B.filter((x) => /w-calib-/.test(x.name)).map((x) => { const m = macRuns('browser', macName(x.name)).map((j) => find(j, 'summary')); const s = find(x.j, 'summary');
    return [x.name, pair(s, m, (e) => e?.timerHeartbeat?.gapP50), pair(s, m, (e) => e?.rafGapP90), pair(s, m, (e) => e?.rafGapMax), pair(s, m, (e) => e?.timerHeartbeat?.gapMax), pair(s, m, (e) => e?.longtaskTotal, 0), pair(s, m, (e) => e?.loafTotal, 0)]; }));
table('browser: calibration per block (calib.js, timer placement) — measured block, longtask, LoAF (Windows / macOS)', ['case', 'blocks', 'timer-50 longtask', 'timer-50 LoAF', 'timer-100 LoAF', 'raf-100 LoAF'],
  B.filter((x) => /w-calib-/.test(x.name)).map((x) => { const m = macRuns('browser', macName(x.name)); const c = (j, k) => j.find((e) => e.kind === 'case' && e.case === k);
    const mx = (a) => (a.length ? Math.max(...a) : NaN); const lt = (e) => (Array.isArray(e?.longtask) ? mx(e.longtask.map((t) => t.dur)) : NaN); const lf = (e) => (Array.isArray(e?.loaf) ? mx(e.loaf.map((t) => t.dur)) : NaN);
    return [x.name, 'timer-50 / timer-100 / raf-100', pair(c(x.j, 'timer-50'), m.map((j) => c(j, 'timer-50')), lt), pair(c(x.j, 'timer-50'), m.map((j) => c(j, 'timer-50')), lf), pair(c(x.j, 'timer-100'), m.map((j) => c(j, 'timer-100')), lf), pair(c(x.j, 'raf-100'), m.map((j) => c(j, 'raf-100')), lf)]; }));
table('browser: worker (worker-main.js) — Windows / macOS', ['case', 'main heartbeat gap max ms', 'main rAF gap max ms', 'worker heartbeat gap max ms', 'main longtasks ms (max)'],
  B.filter((x) => /w-worker-/.test(x.name)).map((x) => { const m = macRuns('browser', macName(x.name)).map((j) => find(j, 'main-spins')); const mw = macRuns('browser', macName(x.name)).map((j) => find(j, 'worker-spins'));
    const s = find(x.j, 'main-spins'); const w = find(x.j, 'worker-spins');
    return [x.name, pair(s, m, (e) => e?.mainHeartbeat?.gapMax), pair(s, m, (e) => e?.mainRafMaxGap), pair(w, mw, (e) => e?.workerHeartbeat?.gapMax), pair(s, m, (e) => (e?.mainLongtasks?.length ? Math.max(...e.mainLongtasks) : NaN))]; }));
table('browser: trusted input (input-run.mjs --visible) — Windows / macOS', ['case', 'INP estimate ms', 'interactions', 'Event Timing entries', 'window at start / end (Windows)'],
  B.filter((x) => /w-input-/.test(x.name)).map((x) => { const mj = macRuns('browser', macName(x.name)); const w = find(x.j, 'window');
    return [x.name, pair(find(x.j, 'interactions'), mj.map((j) => find(j, 'interactions')), (e) => e?.inpEstimate, 0), pair(find(x.j, 'interactions'), mj.map((j) => find(j, 'interactions')), (e) => e?.interactionCount, 0),
      pair(find(x.j, 'event-entries'), mj.map((j) => find(j, 'event-entries')), (e) => e?.count, 0), w ? `${w.start.visibility}/${w.start.focus ? 'focused' : 'not focused'} → ${w.end.visibility}/${w.end.focus ? 'focused' : 'not focused'}` : '-']; }));
table('browser: support matrix (support.js) — entry types', ['case', 'Windows count', 'macOS count', 'only on Windows', 'only on macOS'],
  B.filter((x) => /w-support-/.test(x.name)).map((x) => { const s = find(x.j, 'support')?.supported || []; const m = macRuns('browser', macName(x.name)).map((j) => find(j, 'support')?.supported || [])[0];
    return [x.name, s.length, m ? m.length : '-', m ? s.filter((t) => !m.includes(t)).join(', ') || 'none' : '-', m ? m.filter((t) => !s.includes(t)).join(', ') || 'none' : '-']; }));

// ---- download-browser: one line per page run ----
const DB = list.filter((x) => x.area === 'download-browser');
const pg = (j) => j.find((e) => e.area === 'download-browser');
table('download-browser pages — Windows 1 run / macOS range (runs); macOS name = Windows name without win-', ['case', 'window ms', 'page MB/s', 'heartbeat gap max ms', 'heartbeat gap p99 ms', 'heartbeat gap p50 ms', 'server ms'],
  DB.map((x) => { const s = pg(x.j); const m = macRuns('download-browser', macName(x.name)).map(pg);
    return [x.name + (m.length ? '' : ' (no macOS run)'), pair(s, m, (e) => e?.windowMs), pair(s, m, (e) => e?.pageMBps, 0), pair(s, m, (e) => e?.heartbeat?.gapMax), pair(s, m, (e) => e?.heartbeat?.gapP99), pair(s, m, (e) => e?.heartbeat?.gapP50), pair(s, m, (e) => e?.server?.serverMs)]; }));

// ---- download-server: one result line and one pinger line per run ----
const DS = list.filter((x) => x.area === 'download-server');
const res = (j) => j.find((e) => e.kind === 'result'); const ping = (j) => j.find((e) => e.kind === 'pinger');
table('download-server (native Windows against macOS linux arm64 containers) — Windows 1 run / macOS range (runs)', ['case', 'MB/s', 'probe gap max ms', 'probe gap p99 ms', 'ELU', 'pinger max ms (download)', 'CPU user+system ms'],
  DS.map((x) => { const mj = macRuns('download-server', macName(x.name)); const s = res(x.j); const m = mj.map(res);
    const cpu = (e) => (e?.cpu ? e.cpu.userMs + e.cpu.systemMs : NaN);
    return [x.name, pair(s, m, (e) => e?.download?.MBps, 0), pair(s, m, (e) => e?.probe?.gapMax), pair(s, m, (e) => e?.probe?.gapP99), pair(s, m, (e) => e?.elu?.utilization, 3),
      pair(ping(x.j), mj.map(ping), (e) => e?.phases?.download?.max), pair(s, m, cpu, 0)]; }));

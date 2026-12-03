// aggregate.mjs <dir>: ranges over repetitions of the download-server pass (out/<case>-<n>.*), one line per case.
// Each value is "min–max" over the runs of that case; n = runs with rc 0; load = one-minute load average before/after
// (range over the runs); gate = how many runs reached the load gate.
// Usage: node download-server/aggregate.mjs download-server/out [filter] [--json]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2]; const filter = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '';
const asJson = process.argv.includes('--json');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.out') && f.includes(filter));
const cases = {};
for (const f of files) { const m = /^(.*)-(\d+)\.out$/.exec(f); if (!m) continue; (cases[m[1]] ??= []).push(m[2]); }
const objs = (txt) => txt.split('\n').filter((l) => l.includes('{"kind"')).map((l) => { try { return JSON.parse(l.slice(l.indexOf('{"kind"'))); } catch { return null; } }).filter(Boolean);
const rng = (xs) => { const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)); if (!v.length) return '-'; const a = Math.min(...v); const b = Math.max(...v); const f = (x) => String(Math.round(x * 10) / 10); return a === b ? f(a) : `${f(a)}–${f(b)}`; };
const out = {};
for (const [name, reps] of Object.entries(cases).sort()) {
  const runs = [];
  for (const n of reps.sort()) {
    const base = path.join(dir, `${name}-${n}`);
    const rc = fs.existsSync(base + '.rc') ? fs.readFileSync(base + '.rc', 'utf8').trim() : '?';
    const load = fs.existsSync(base + '.load') ? fs.readFileSync(base + '.load', 'utf8') : '';
    const loads = [...load.matchAll(/load averages?: ([\d.]+)/g)].map((m) => Number(m[1]));
    const gate = /gate: reached/.test(load);
    const o = objs(fs.readFileSync(base + '.out', 'utf8'));
    const err = fs.existsSync(base + '.err') ? fs.readFileSync(base + '.err', 'utf8') : '';
    runs.push({ n, rc, loads, gate, r: o.find((x) => x.kind === 'result'), p: o.find((x) => x.kind === 'pinger'), e: o.find((x) => x.kind === 'end-costs'), raw: fs.readFileSync(base + '.out', 'utf8') + '\n' + err });
  }
  const ok = runs.filter((x) => x.rc === '0');
  const R = ok.map((x) => x.r).filter(Boolean); const P = ok.map((x) => x.p).filter(Boolean);
  const row = { runs: ok.length, of: runs.length, load: rng(ok.flatMap((x) => x.loads)), gate: ok.filter((x) => x.gate).length };
  if (ok[0]?.e) {
    for (const s of ok[0].e.steps.map((s) => s.step)) row[s] = rng(ok.map((x) => x.e.steps.find((y) => y.step === s)?.ms));
    row.runtime = ok[0].e.runtime.runtime;
  } else if (R.length) {
    const d = (k) => R.map((r) => r.download[k]);
    Object.assign(row, {
      MBps: rng(d('MBps')), ms: rng(d('ms')), chunks: rng(d('chunks')), meanKiB: rng(d('meanChunkKiB')),
      gapMax: rng(R.map((r) => r.probe.gapMax)), gapP99: rng(R.map((r) => r.probe.gapP99)), open: rng(R.map((r) => r.probe.openGapMs)),
      n16: rng(R.map((r) => r.probe.gapsOver16)), n50: rng(R.map((r) => r.probe.gapsOver50)),
      spans: R.map((r) => (r.probe.longSpans || []).slice().sort((a, b) => b.gapMs - a.gapMs).slice(0, 2).map((s) => `${Math.round(s.startMs)}:${Math.round(s.gapMs * 10) / 10}`).join(' ')).join(' | '),
      tailMax: rng(R.map((r) => r.tailProbe?.gapMax)), idleP50: rng(R.map((r) => r.idleProbe.gapP50)),
      elu: R[0].elu?.unavailable || (R[0].elu.activeMs === 0 && R[0].elu.idleMs === 0) ? 'stub0' : rng(R.map((r) => r.elu.utilization)),
      dly: rng(R.map((r) => r.delay?.max)),
      gcN: rng(R.map((r) => r.gc?.count)), gcTot: rng(R.map((r) => r.gc?.totalMs)), gcMax: rng(R.map((r) => r.gc?.maxMs)),
      rss: rng(R.map((r) => r.memory.rssMB)), ab: rng(R.map((r) => r.memory.arrayBuffersMB)), ext: rng(R.map((r) => r.memory.externalMB)),
      main: rng(R.map((r) => r.threads?.mainThreadMs)), other: rng(R.map((r) => r.threads?.otherThreadsMs)),
      byName: [...new Set(R.flatMap((r) => Object.keys(r.threads?.byName || {})))].map((k) => `${k}=${rng(R.map((r) => r.threads.byName[k] ?? 0))}`).join(','),
      sys: rng(R.map((r) => r.cpu.systemMs)), user: rng(R.map((r) => r.cpu.userMs)),
      pingP50: rng(P.map((p) => p.phases.download.p50)), pingP90: rng(P.map((p) => p.phases.download.p90)), pingMax: rng(P.map((p) => p.phases.download.max)), pingN: rng(P.map((p) => p.phases.download.n)),
      pingTail: rng(P.map((p) => p.phases.tail.max)), pingIdleMax: rng(P.map((p) => p.phases.idle.max)),
    });
    for (const k of ['concatMs', 'parseMs', 'sinceStartMs', 'records', 'encodedBytes', 'chars']) if (R[0].download[k] !== undefined) row[k] = rng(d(k));
    const marks = R.map((r) => (r.probe.marks || []).map((m) => `${m.label}@${Math.round(m.atMs)}`).join(',')).join(' | ');
    row.marks = marks;
    // GC traces
    const tr = ok.map((x) => {
      const dd = x.r?.download; if (!dd) return null;
      const v8 = [...x.raw.matchAll(/^\[\d+:0x[0-9a-f]+\]\s+(\d+) ms: ([A-Za-z-]+(?: \([a-z ]+\))?) .*?, ([\d.]+) \/ ([\d.]+) ms/gm)].map((m) => ({ at: Number(m[1]), ms: Number(m[3]), kind: m[2] })).filter((g) => g.at >= dd.startPerf - 1 && g.at <= dd.endPerf + 1);
      const jsc = [...x.raw.matchAll(/=> (EdenCollection|FullCollection).*?cycle ([\d.]+)ms END/g)].map((m) => ({ ms: Number(m[2]), kind: m[1] }));
      const t = v8.length ? v8 : jsc; return t.length ? { n: t.length, tot: t.reduce((a, g) => a + g.ms, 0), max: Math.max(...t.map((g) => g.ms)), kinds: [...new Set(t.map((g) => g.kind))].join('/') } : null;
    }).filter(Boolean);
    if (tr.length) row.trace = `${rng(tr.map((t) => t.n))} GCs, total ${rng(tr.map((t) => t.tot))} ms, max ${rng(tr.map((t) => t.max))} ms (${tr[0].kinds})`;
    row.errors = R.filter((r) => r.error).length;
  }
  out[name] = row;
}
if (asJson) console.log(JSON.stringify(out, null, 1));
else for (const [k, v] of Object.entries(out)) console.log(k.padEnd(32), Object.entries(v).filter(([, x]) => x !== '-' && x !== '').map(([a, b]) => `${a}=${b}`).join(' '));

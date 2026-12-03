// summarize.mjs <dir> [filter]: one compact line per *.out file of the download-server lab (prelim/ or out/).
// Columns: case | MB/s | chunks (mean KiB) | probe max / p99 gap, gaps >=16 ms / >=50 ms | longest spans (start ms: gap ms)
//          | ELU | delay max (monitorEventLoopDelay) | GC count, total, max ms | peak rss / arrayBuffers MB
//          | CPU ms: main thread / other threads (top names) | pinger download p50 / p99 / max, tail max
// Usage: node download-server/summarize.mjs download-server/prelim [substring]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2]; const filter = process.argv[3] || '';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.out') && f.includes(filter)).sort();
const f1 = (x) => (x === null || x === undefined ? '-' : typeof x === 'number' ? String(Math.round(x * 10) / 10) : String(x));
for (const f of files) {
  // A GC trace line can be printed into the middle of a result line (Deno --trace-gc): take each line from its '{"kind"'.
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter((l) => l.includes('{"kind"')).map((l) => l.slice(l.indexOf('{"kind"')));
  const res = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const r = res.find((x) => x.kind === 'result'); const p = res.find((x) => x.kind === 'pinger');
  if (!r) { console.log(`${f}: no result line`); continue; }
  const d = r.download; const pr = r.probe;
  const spans = (pr.longSpans || []).slice().sort((a, b) => b.gapMs - a.gapMs).slice(0, 3).map((s) => `${f1(s.startMs)}:${f1(s.gapMs)}`).join(' ');
  const top = r.threads ? Object.entries(r.threads.byName).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, ms]) => `${n}=${ms}`).join(',') : '-';
  const gc = r.gc?.unavailable ? 'n/a' : r.runtime.runtime !== 'node' && r.gc.count === 0 ? 'none' : `${r.gc.count}/${f1(r.gc.totalMs)}/${f1(r.gc.maxMs)}`;
  // GC traces: Deno --v8-flags=--trace-gc (stdout, "[pid:addr] <ms since isolate start> ms: Scavenge … , 0.24 / 0.00 ms"),
  // Bun BUN_JSC_logGC=1 (stderr, "… => EdenCollection … cycle 2.34ms END"). V8 lines are kept only inside the download
  // window (startPerf..endPerf, which assumes the isolate started at the time origin); Bun lines have no time: whole run.
  const raw = fs.readFileSync(path.join(dir, f), 'utf8') + '\n' + (fs.existsSync(path.join(dir, f.replace(/\.out$/, '.err'))) ? fs.readFileSync(path.join(dir, f.replace(/\.out$/, '.err')), 'utf8') : '');
  const v8 = [...raw.matchAll(/^\[\d+:0x[0-9a-f]+\]\s+(\d+) ms: ([A-Za-z-]+(?: \([a-z ]+\))?) .*?, ([\d.]+) \/ ([\d.]+) ms/gm)]
    .map((m) => ({ at: Number(m[1]), kind: m[2], ms: Number(m[3]) })).filter((g) => g.at >= d.startPerf - 1 && g.at <= d.endPerf + 1);
  const jsc = [...raw.matchAll(/=> (EdenCollection|FullCollection).*?cycle ([\d.]+)ms END/g)].map((m) => ({ kind: m[1], ms: Number(m[2]) }));
  const tr = v8.length ? v8 : jsc;
  const trace = tr.length ? `trace ${tr.length}/${f1(tr.reduce((t, g) => t + g.ms, 0))}/${f1(Math.max(...tr.map((g) => g.ms)))} (${[...new Set(tr.map((g) => g.kind))].join(',')})` : '';
  const elu = r.elu?.unavailable ? 'n/a' : (r.elu.activeMs === 0 && r.elu.idleMs === 0 ? 'stub0' : f1(r.elu.utilization));
  const extra = [trace, ...['concatMs', 'parseMs', 'sinceStartMs', 'encodedBytes', 'records'].filter((k) => d[k] !== undefined).map((k) => `${k}=${d[k]}`)].join(' ');
  console.log([
    f.replace(/\.out$/, '').padEnd(28), `${f1(d.MBps)}MB/s`.padStart(11), `${f1(d.ms)}ms`.padStart(9),
    `ch ${f1(d.chunks)}(${f1(d.meanChunkKiB)}K)`.padEnd(16),
    `gap ${f1(pr.gapMax)}/${f1(pr.gapP99)} n16=${pr.gapsOver16} n50=${pr.gapsOver50}`.padEnd(30), `[${spans}]`.padEnd(30),
    `elu ${elu}`, `dly ${r.delay?.unavailable ? 'n/a' : f1(r.delay.max)}`,
    `gc ${gc}`, `mem ${f1(r.memory.rssMB)}/${f1(r.memory.arrayBuffersMB)}`,
    `cpu main ${r.threads?.mainThreadMs ?? '-'} oth ${r.threads?.otherThreadsMs ?? '-'} (${top})`,
    p ? `ping ${f1(p.phases.download.p50)}/${f1(p.phases.download.p99)}/${f1(p.phases.download.max)} n=${p.phases.download.n} tail ${f1(p.phases.tail.max)}` : 'ping -',
    extra, r.error ? `ERROR ${r.error.split('\n')[0]}` : '',
  ].join(' | '));
}

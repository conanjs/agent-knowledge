// trace-top.mjs: reads a Node.js trace-event file (Chrome trace JSON written by --trace-event-categories) and prints:
// the complete ('X') and begin/end ('B'/'E') events of at least --min-ms, longest first, and the largest value of each counter
// ('C') series, such as the node.perf.event_loop "delay" counter that monitorEventLoopDelay emits per sample.
// Usage: node trace-top.mjs <file | directory (newest *.log in it)> [--min-ms=50] [--top=8]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { emit } from '../lib/probe.mjs';
import { arg } from './common.mjs';

let path = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (statSync(path).isDirectory()) path = readdirSync(path).filter((f) => f.endsWith('.log')).map((f) => join(path, f)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
const minUs = arg('min-ms', 50) * 1000; const top = arg('top', 8);
const ev = JSON.parse(readFileSync(path, 'utf8')).traceEvents;
const cats = {}; for (const e of ev) cats[e.cat] = (cats[e.cat] ?? 0) + 1;
emit({ file: basename(path), events: ev.length, categories: cats });
const open = new Map(); const spans = [];
for (const e of ev) {
  if (e.ph === 'X' && e.dur >= minUs) spans.push({ name: e.name, cat: e.cat, durMs: Math.round(e.dur / 100) / 10, tid: e.tid, args: e.args });
  if (e.ph === 'B') open.set(`${e.tid}:${e.name}`, e);
  if (e.ph === 'E') { const b = open.get(`${e.tid}:${e.name}`); if (b && e.ts - b.ts >= minUs) spans.push({ name: e.name, cat: b.cat, durMs: Math.round((e.ts - b.ts) / 100) / 10, tid: e.tid, args: b.args }); }
}
spans.sort((a, b) => b.durMs - a.durMs).slice(0, top).forEach((s) => emit({ span: s }));
const counters = {};
for (const e of ev.filter((x) => x.ph === 'C')) for (const [k, v] of Object.entries(e.args ?? {})) { const key = `${e.cat}/${e.name}.${k}`; counters[key] = Math.max(counters[key] ?? -Infinity, Number(v)); }
emit({ counterMax: counters });

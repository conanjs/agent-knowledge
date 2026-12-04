// Drives node:test run() with the options named in argv[2] (a JSON object) and
// prints a summary of the events it saw. Paths in "files" are resolved from cwd.
import { run } from 'node:test';
import path from 'node:path';

const opts = JSON.parse(process.argv[2] ?? '{}');
if (opts.files) opts.files = opts.files.map((f) => path.resolve(f));
const seen = { pass: [], fail: [], diagnostics: [], summaries: [], coverage: null, eventTypes: new Set() };
let stream;
try {
  stream = run(opts);
} catch (e) {
  console.log(`run() threw ${e.code ?? e.name}: ${e.message.split('\n')[0]}`);
  process.exit(0);
}
stream.on('test:pass', (d) => { if (d.details?.type !== 'suite') seen.pass.push(d.name); });
stream.on('test:fail', (d) => { if (d.details?.type !== 'suite') seen.fail.push(d.name); });
stream.on('test:diagnostic', (d) => { if (!/^(tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) /.test(d.message)) seen.diagnostics.push(d.message); });
stream.on('test:summary', (d) => seen.summaries.push({ file: d.file === undefined ? '(whole run)' : path.basename(d.file), success: d.success, counts: d.counts }));
stream.on('test:coverage', (d) => { const t = d.summary.totals; seen.coverage = { lines: t.coveredLinePercent.toFixed(2), functions: t.coveredFunctionPercent.toFixed(2), files: d.summary.files.map((f) => path.basename(f.path) + ' lines ' + f.coveredLinePercent.toFixed(2) + ' functions ' + f.coveredFunctionPercent.toFixed(2)), thresholds: d.summary.thresholds }; });
for await (const ev of stream) seen.eventTypes.add(ev.type);
console.log(JSON.stringify({ ...seen, eventTypes: [...seen.eventTypes].sort(), exitCodeAfterRun: process.exitCode ?? null }, null, 1));

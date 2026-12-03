// report-driver.mjs: does `node --report-on-signal` produce a report while the main thread is blocked, and does the report's
// JavaScript stack show the blocking function? Starts culprit-target.mjs (a 2000 ms block in slowCulprit) with
// --report-on-signal, sends SIGUSR2 300 ms into the block, waits for the child to exit, then reads the report.
// Prints: when the signal was sent, when the block started and ended, the report's dump time, and its JavaScript stack.
// Usage: node report-driver.mjs [--block=2000] [--signal-after=300] [--idle] (--idle: signal while the target idles, as a control)
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emit } from '../lib/probe.mjs';
import { arg } from './common.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const block = arg('block', 2000); const after = arg('signal-after', 300); const idle = process.argv.includes('--idle');
const dir = join(here, 'tmp', `reports-${process.pid}`); mkdirSync(dir, { recursive: true });
const child = spawn(process.execPath, ['--report-on-signal', `--report-directory=${dir}`, join(here, 'culprit-target.mjs'),
  `--delay=${idle ? 1500 : 200}`, `--block=${block}`, '--tail=300'], { stdio: ['ignore', 'pipe', 'inherit'] });
const lines = []; let sentAt = null;
child.stdout.setEncoding('utf8');
child.stdout.on('data', (d) => {
  for (const l of d.split('\n').filter(Boolean)) {
    const o = JSON.parse(l); lines.push(o);
    if (o.event === 'block-start' && !idle) setTimeout(() => { sentAt = Date.now(); child.kill('SIGUSR2'); }, after);
  }
});
if (idle) setTimeout(() => { sentAt = Date.now(); child.kill('SIGUSR2'); }, 700);
await new Promise((r) => child.on('exit', r));
const start = lines.find((o) => o.event === 'block-start'); const end = lines.find((o) => o.event === 'block-end');
const files = readdirSync(dir);
const out = { case: 'report-on-signal', mode: idle ? 'signal-while-idle' : 'signal-during-block', node: process.version,
  signalSentWallMs: sentAt, blockStartWallMs: start?.wallMs, blockEndWallMs: end?.wallMs, reportFiles: files.length };
if (files.length) {
  const rep = JSON.parse(readFileSync(join(dir, files[0]), 'utf8'));
  const dumpMs = Number(rep.header.dumpEventTimeStamp);
  Object.assign(out, { trigger: rep.header.trigger, event: rep.header.event, dumpWallMs: dumpMs,
    dumpAfterSignalMs: dumpMs - sentAt, dumpAfterBlockEndMs: end ? dumpMs - end.wallMs : null,
    jsStackMessage: rep.javascriptStack?.message, jsStackTop: (rep.javascriptStack?.stack ?? []).slice(0, 6),
    jsStackRaw: JSON.stringify(rep.javascriptStack ?? null).slice(0, 400),
    mentionsSlowCulprit: JSON.stringify(rep.javascriptStack ?? {}).includes('slowCulprit'),
    nativeStackTop: (rep.nativeStack ?? []).slice(0, 4).map((f) => f.symbol) });
}
emit(out);
rmSync(dir, { recursive: true, force: true });

// run-t151.mjs: runs the lab scripts that T-151 changed (2026-12-03), once each:
//   win24          natively on Windows with the `node` on PATH (Node.js 24.22.1), the .sh scripts with Git Bash;
//   alp24          in node:24.22.1-alpine (Docker Desktop, linux/amd64), the doc's own command form;
//   alp24 before   the same, with the scripts as the docs printed them before T-151 (scripts-before/).
// Output: out/<doc>/<id>__<build>[__before]__r1.txt in the format of compare.mjs. Timing scripts are stopped at their
// first timing line, whose numbers are masked (no timing is taken in this round); mega.sh runs to its end, and its
// three timing lines are masked the same way.
// Usage: node run-t151.mjs <lab root> [--only=<regex on doc/id>] [--builds=win24,alp24,before]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const lab = path.resolve(process.argv[2]);
const opt = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? true]; }));
const builds = (opt.builds ?? 'win24,alp24,before').split(',');
const IMAGE = 'node:24.22.1-alpine';
const BASH = 'D:\\win11-software\\Git\\bin\\bash.exe';
const runs = JSON.parse(fs.readFileSync(path.join(lab, 'runs.json'), 'utf8'));
const CHANGED = new Set(['bits-extra.mjs', 'builtins-inline.mjs', 'callforms.js', 'calls.mjs', 'deopt.mjs', 'deoptframe.mjs', 'deoptloop-var.mjs',
  'deoptloop.mjs', 'escape.mjs', 'feedback.mjs', 'flags.mjs', 'fv.mjs', 'ic.mjs', 'inline-var.mjs', 'inline.mjs', 'natural.mjs', 'osr.mjs',
  'tierup.mjs', 'toobig.mjs', 'lazy-events.mjs', 'hint-variants.mjs', 'code-cache.mjs', 'compile-cache.mjs', 'snapshot.mjs', 'lazy-timing.mjs']);
const jobs = runs.filter((e) => e.script && CHANGED.has(e.script) && e.doc !== 'engine')
  .map((e) => ({ doc: e.doc, id: e.id, cmd: ['node', ...e.flags, e.script, ...e.args], timing: e.kind !== 'behavior' }));
for (const sh of ['big.sh', 'constlet.sh', 'mega.sh']) jobs.push({ doc: 'engine', id: sh.replace('.sh', '-sh'), cmd: ['sh', sh], sh: true, timing: false, maskTiming: sh === 'mega.sh' });
const sel = jobs.filter((j) => !opt.only || new RegExp(opt.only).test(`${j.doc}/${j.id}`));

// "median 12.3 ms", "median of 7 runs 11.1 ms", "sorted runs [...]" -> numbers masked
const TIMING = /median|sorted runs/;
const mask = (l) => l.replace(/median( of \d+ runs)? +[\d.]+ ms/g, 'median$1 … ms').replace(/sorted runs \[[^\]]*\]/, 'sorted runs […]');

let seq = 0;
function run(job, build) {
  const before = build === 'before';
  const dir = path.join(lab, before ? 'scripts-before' : 'scripts', job.doc);
  let exe, args, display, name;
  if (build === 'win24') {
    if (job.sh) { exe = BASH; args = [job.cmd[1]]; display = `bash ${job.cmd[1]}  (Git Bash)`; }
    else { exe = 'node'; args = job.cmd.slice(1); display = job.cmd.join(' '); }
  } else {
    name = `r1203-w3-js-portable-${++seq}`;
    exe = 'docker';
    args = ['run', '--rm', '--name', name, '--network', 'none', '-v', `${dir}:/work`, '-w', '/work', IMAGE, ...job.cmd];
    display = `docker run --rm --network none -v "<scripts${before ? '-before' : ''}/${job.doc}>:/work" -w /work ${IMAGE} ${job.cmd.join(' ')}`;
  }
  return new Promise((resolve) => {
    const p = spawn(exe, args, { cwd: dir, windowsHide: true });
    let out = '', err = '', stopped = false;
    p.stdout.on('data', (d) => {
      out += d;
      if (job.timing && !stopped && out.split(/\r?\n/).slice(0, -1).some((l) => TIMING.test(l))) {
        stopped = true;
        if (name) spawnSync('docker', ['rm', '-f', name]); else p.kill();
      }
    });
    p.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => { stopped = 'timeout'; if (name) spawnSync('docker', ['rm', '-f', name]); else p.kill(); }, 600_000);
    p.on('close', (code) => {
      clearTimeout(timer);
      const raw = out.split('\n'); if (raw.at(-1) === '') raw.pop();
      const cr = raw.filter((l) => l.endsWith('\r')).length;
      let lines = raw.map((l) => l.replace(/\r$/, ''));
      if (job.timing && stopped === true) { const k = lines.findIndex((l) => TIMING.test(l)); lines = lines.slice(0, k + 1); }
      if (job.timing || job.maskTiming) lines = lines.map(mask);
      const hdr = [
        `# doc: ${job.doc} | entry: ${job.id} | build: ${build === 'before' ? 'alp24 (before T-151)' : build} | run 1`,
        `# command: ${display}`,
        `# exit ${stopped === true ? 0 : code}${stopped === true ? ' (stopped at the first timing line)' : stopped ? ' (timeout)' : ''} | stdout lines ending in CR: ${cr}`,
        '# ---- output',
      ];
      const errLines = err.split(/\r?\n/).filter(Boolean);
      const body = [...hdr, ...lines, ...(errLines.length ? ['# ---- stderr', ...errLines] : [])];
      const file = path.join(lab, 'out', job.doc, `${job.id}__${before ? 'alp24__before' : build}__r1.txt`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, body.join('\n').replaceAll(process.env.USERPROFILE ?? '\0', '%USERPROFILE%') + '\n');
      console.log(`${job.doc}/${job.id} ${build}: exit ${code}${stopped ? ` (${stopped === true ? 'stopped at timing line' : 'timeout'})` : ''}, ${lines.length} lines, CR lines ${cr}`);
      resolve();
    });
  });
}

const v = spawnSync('node', ['--version'], { encoding: 'utf8' }).stdout.trim();
console.log(`native node ${v}; ${sel.length} jobs x ${builds.join(',')}`);
for (const job of sel) for (const b of builds) await run(job, b);

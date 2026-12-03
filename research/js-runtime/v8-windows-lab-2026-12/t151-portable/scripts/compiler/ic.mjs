// Run: node ic.mjs   (re-runs itself with --log-ic and prints the state changes of the sites below)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
if (process.argv[2] === 'child') {
  function getX(o) { return o.x; }        // line 5: a property load
  function setY(o, v) { o.y = v; }        // line 6: a property store (y already exists)
  const shapes = [];
  for (let k = 0; k < 6; k++) { const o = {}; o['p' + k] = 0; o.x = k; o.y = 0; shapes.push(o); }
  for (let i = 0; i < 12; i++) { getX(shapes[0]); setY(shapes[0], i); } // warm-up: one shape
  for (const o of shapes) { console.log(`feeding shape ${shapes.indexOf(o) + 1}`); getX(o); setY(o, 1); }
} else {
  const log = join(tmpdir(), 'ic-lab.log');
  const r = spawnSync(process.execPath, ['--log-ic', `--logfile=${log}`, '--no-logfile-per-isolate',
    fileURLToPath(import.meta.url), 'child'], { encoding: 'utf8' });
  console.log('child stdout:', r.stdout.trim().split(/\r?\n/).join(' / '));
  // Columns of an IC line: kind, pc, time, line, column, old state, new state, map, key, ...
  for (const l of readFileSync(log, 'utf8').split('\n')) {
    const f = l.split(',');
    if (/IC$/.test(f[0]) && (f[3] === '5' || f[3] === '6') && (f[8] === 'x' || f[8] === 'y'))
      console.log(`${f[0].padEnd(8)} line ${f[3]} key ${f[8]}: ${f[5]} -> ${f[6]}`);
  }
}

// Run: node deoptloop.mjs   (re-runs itself with --single-threaded --trace-opt --trace-deopt)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
if (process.argv[2] === 'child') {
  function getX(o) { return o.x; }
  // Phase k feeds objects of k different shapes, 20 000 calls per phase.
  const shapes = [];
  for (let k = 0; k < 8; k++) { const o = {}; o['p' + k] = 0; o.x = k; shapes.push(o); }
  let s = 0;
  for (let k = 1; k <= 8; k++) {
    console.log(`phase ${k}: ${k} shape(s)`);
    for (let i = 0; i < 20000; i++) s += getX(shapes[i % k]);
  }
} else {
  const r = spawnSync(process.execPath, ['--single-threaded', '--trace-opt', '--trace-deopt',
    fileURLToPath(import.meta.url), 'child'], { encoding: 'utf8' });
  for (const l of r.stdout.split(/\r?\n/)) {
    if (/^phase/.test(l)) console.log(l);
    else if (/getX/.test(l) && /completed compiling|bailout \(/.test(l))
      console.log('  ' + (l.match(/target (\w+)/)?.[0] ?? l.match(/reason: [^)]*\)/)?.[0].replace(/\)$/, '')));
  }
}

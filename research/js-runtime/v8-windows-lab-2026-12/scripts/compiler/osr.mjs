// Run: node osr.mjs   (re-runs itself with --single-threaded --trace-osr --trace-opt --trace-deopt)
import { spawnSync } from 'node:child_process';
if (process.argv[2] === 'child') {
  function longLoop(n) {                       // called once: only OSR can optimize it
    let t = 0;
    for (let i = 0; i < n; i++) t = (t + i * 7) % 1000003;
    return t;
  }
  console.log('result', longLoop(Number(process.argv[3])));
} else {
  for (const n of ['1000', '5000000']) {
    const r = spawnSync(process.execPath, ['--single-threaded', '--trace-osr', '--trace-opt', '--trace-deopt',
      new URL(import.meta.url).pathname, 'child', n], { encoding: 'utf8' });
    console.log(`--- n = ${n}`);
    let prev = '', count = 0;
    const flush = () => { if (prev) console.log(prev + (count > 1 ? `   (x${count})` : '')); };
    for (const l of r.stdout.split('\n')) {
      if (!/longLoop|^result/.test(l)) continue;
      const m = l.replace(/0x[0-9a-f]+ /g, '').replace(/ \(sfi = 0x[0-9a-f]+\)/g, '')
        .replace(/ - took .*$/, '').replace(/, old urgency: \d+, new urgency: \d+/, '');
      if (m === prev) count++; else { flush(); prev = m; count = 1; }
    }
    flush();
  }
}

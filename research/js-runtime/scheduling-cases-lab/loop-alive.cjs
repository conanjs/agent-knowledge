// What keeps a Node.js process alive, and what does not. Each case runs in a child process; exit code and output are printed.
const { spawnSync } = require('node:child_process');
const cases = [
  ['a promise that never settles, awaited in an async function (CommonJS)', 'cjs',
   `(async () => { console.log('before await'); await new Promise(() => {}); console.log('after await (never printed)'); })(); process.on('exit', (c) => console.log('exit event, code', c));`],
  ['the same await at the top level of an ES module', 'mjs',
   `console.log('before await'); await new Promise(() => {}); console.log('after await (never printed)');`],
  ['a 50 ms timer', 'cjs', `setTimeout(() => console.log('timer ran'), 50);`],
  ['a 50 ms timer with .unref()', 'cjs', `setTimeout(() => console.log('timer ran (never printed)'), 50).unref(); process.on('exit', () => console.log('exit event'));`],
  ['a setImmediate with .unref()', 'cjs', `setImmediate(() => console.log('immediate ran (never printed)')).unref(); process.on('exit', () => console.log('exit event'));`],
  ['a listening server with .unref() and a 30 ms timer', 'cjs',
   `require('node:net').createServer().listen(0).unref(); setTimeout(() => console.log('timer ran; nothing else keeps the loop alive'), 30);`],
  ["a 'beforeExit' listener that schedules more work twice", 'cjs',
   `let n = 0; process.on('beforeExit', () => { if (++n <= 2) { console.log('beforeExit', n, '-> schedules a timer'); setTimeout(() => console.log('  timer', n), 5); } else console.log('beforeExit', n, '-> schedules nothing'); }); process.on('exit', () => console.log('exit event'));`],
  ['process.exit() with a pending 10 ms timer and a pending nextTick', 'cjs',
   `setTimeout(() => console.log('timer (never printed)'), 10); process.nextTick(() => console.log('nextTick (never printed)')); process.on('exit', () => console.log('exit event')); process.exit(0);`],
];
for (const [label, kind, code] of cases) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, kind === 'mjs' ? ['--input-type=module', '-e', code] : ['-e', code], { encoding: 'utf8', timeout: 5000 });
  console.log(`--- ${label}\n  exit code ${r.status}${r.signal ? ' signal ' + r.signal : ''}, ${Date.now() - t0} ms`);
  for (const l of (r.stdout + r.stderr).trim().split('\n').filter(Boolean).slice(0, 6)) console.log('  | ' + l.slice(0, 150));
}

// child_process, worker_threads and module channels.
const dc = require('node:diagnostics_channel');
for (const n of ['child_process', 'tracing:child_process.spawn:start', 'tracing:child_process.spawn:end', 'worker_threads',
  'tracing:module.require:start', 'tracing:module.require:end', 'tracing:module.import:asyncStart', 'tracing:module.import:asyncEnd']) {
  dc.subscribe(n, (m) => console.log(n, `{${Object.keys(m).join(',')}}`, m.id ?? m.url ?? ''));
}
const cp = require('node:child_process');
console.log('--- spawnSync');
cp.spawnSync(process.execPath, ['-e', '0']);
console.log('--- spawn');
cp.spawn(process.execPath, ['-e', '0']).on('exit', () => console.log('--- spawned child exited'));
console.log('--- new Worker');
const { Worker } = require('node:worker_threads');
const w = new Worker('0', { eval: true });
w.on('exit', async () => {
  console.log('--- require and import');
  require('./dep-a.js');
  await import('./dep-b.mjs');
});

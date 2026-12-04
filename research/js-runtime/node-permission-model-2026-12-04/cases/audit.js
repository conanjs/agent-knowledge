// Subscribes to the permission-model channels, then does three things a
// --permission run without grants would deny.
const dc = require('node:diagnostics_channel');
for (const name of ['fs', 'child', 'worker']) {
  dc.subscribe(`node:permission-model:${name}`, (msg, ch) => {
    console.log(`channel ${ch}: ${JSON.stringify(msg)}`);
  });
}
const fs = require('node:fs');
console.log('read:', fs.readFileSync('secret/secret.txt', 'utf8').trim());
const cp = require('node:child_process');
console.log('spawnSync status:', cp.spawnSync(process.execPath, ['-e', '0']).status);
const { Worker } = require('node:worker_threads');
const w = new Worker('require("node:worker_threads").parentPort.postMessage("worker ran")', { eval: true });
w.on('message', (m) => { console.log(m); w.terminate(); });
w.on('exit', () => console.log('has fs.read secret/secret.txt:', process.permission.has('fs.read', 'secret/secret.txt'), '| end of script reached'));

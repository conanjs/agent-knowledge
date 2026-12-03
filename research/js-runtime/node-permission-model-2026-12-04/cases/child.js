// Spawns a child Node.js process that tries to read a file outside the grant.
const cp = require('node:child_process');
const code = "let r; try { r = 'OK ' + require('fs').readFileSync('secret/secret.txt','utf8').trim() } catch (e) { r = e.code } console.log('child: permission object', typeof process.permission, '| NODE_OPTIONS=' + process.env.NODE_OPTIONS, '| execArgv=' + JSON.stringify(process.execArgv), '| read secret:', r)";
for (const how of ['spawnSync', 'fork']) {
  if (how === 'spawnSync') {
    const r = cp.spawnSync(process.execPath, ['-e', code], { encoding: 'utf8' });
    console.log(`spawnSync exit ${r.status}: ${r.stdout.trim()} ${r.stderr.trim().split('\n')[0] || ''}`);
  } else {
    const c = cp.fork('app/forked.js', [], { stdio: 'inherit' });
    c.on('exit', (s) => console.log(`fork exit ${s}`));
  }
}

// fd-based operations that the docs say are disabled under the permission model.
const fs = require('node:fs');
const fd = fs.openSync('granted/out.txt', 'w');
fs.writeSync(fd, 'x');
console.log('writeSync on fd: OK');
for (const [name, fn] of [['fsyncSync', () => fs.fsyncSync(fd)], ['fdatasyncSync', () => fs.fdatasyncSync(fd)], ['fchmodSync', () => fs.fchmodSync(fd, 0o644)], ['futimesSync', () => fs.futimesSync(fd, new Date(), new Date())]]) {
  try { fn(); console.log(`${name}: OK`); } catch (e) { console.log(`${name}: ${e.code}`); }
}

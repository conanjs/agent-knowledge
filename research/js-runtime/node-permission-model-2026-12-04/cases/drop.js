// Opens a granted file, then drops read access and checks what still works.
const fs = require('node:fs');
const path = require('node:path');
const fd = fs.openSync('granted/inside.txt', 'r');
console.log('before drop: has granted/inside.txt =', process.permission.has('fs.read', 'granted/inside.txt'));
const ref = process.argv[2];
process.permission.drop('fs.read', ref);
console.log(`dropped fs.read ${ref}`);
console.log('after drop: has granted/inside.txt =', process.permission.has('fs.read', 'granted/inside.txt'));
const buf = Buffer.alloc(64);
try { const n = fs.readSync(fd, buf, 0, 64, 0); console.log('readSync on fd opened before the drop: OK "' + buf.toString('utf8', 0, n).trim() + '"'); }
catch (e) { console.log('readSync on old fd:', e.code); }
try { fs.readFileSync('granted/inside.txt'); console.log('readFileSync by path: OK'); }
catch (e) { console.log('readFileSync by path:', e.code, e.permission); }

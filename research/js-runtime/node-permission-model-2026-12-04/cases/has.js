// process.permission.has() for each documented scope, plus an unknown one.
for (const s of ['fs', 'fs.read', 'fs.write', 'child', 'worker', 'inspector', 'wasi', 'addon', 'openssl.store', 'net']) {
  try { console.log(`has(${s}) = ${process.permission.has(s)}`); } catch (e) { console.log(`has(${s}) threw ${e.code}`); }
}
console.log('has(fs.read, granted/inside.txt) =', process.permission.has('fs.read', 'granted/inside.txt'));
console.log('has(fs.read, app/has.js) =', process.permission.has('fs.read', 'app/has.js'));
console.log('has(fs.read, app/read.js) =', process.permission.has('fs.read', 'app/read.js'));

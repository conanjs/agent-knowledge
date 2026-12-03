// In audit mode, does calling process.permission.has() publish a message?
const dc = require('node:diagnostics_channel');
let n = 0;
dc.subscribe('node:permission-model:fs', (msg) => { n++; console.log('message:', JSON.stringify(msg)); });
console.log('before has(): messages =', n);
const r = process.permission.has('fs.read', 'secret/secret.txt');
console.log(`has() returned ${r}; messages = ${n}`);

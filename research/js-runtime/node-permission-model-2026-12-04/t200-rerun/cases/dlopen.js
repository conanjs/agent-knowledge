// T-200 N2: which gate fires when process.dlopen() is called under the permission model.
// libc is not a Node.js addon: a successful dlopen() of it ends in "did not self-register".
// Usage: node [flags] dlopen.js <library path>
const dc = require('node:diagnostics_channel');
const SCOPES = ['fs', 'child', 'worker', 'inspector', 'wasi', 'addon'];
const messages = [];
for (const s of SCOPES) {
  dc.subscribe(`node:permission-model:${s}`, (msg, name) => {
    messages.push(name);
    console.log(`message on ${name}: ${JSON.stringify(msg)}`);
  });
}
const lib = process.argv[2];
console.log(`execArgv: ${JSON.stringify(process.execArgv)}`);
console.log(`process.permission present: ${process.permission !== undefined}`);
console.log(`subscribed to: ${SCOPES.map((s) => `node:permission-model:${s}`).join(', ')}`);
console.log(`hasSubscribers(node:permission-model:addon): ${dc.channel('node:permission-model:addon').hasSubscribers}`);

const mod = { exports: {} };
try {
  process.dlopen(mod, lib);
  console.log(`dlopen(${lib}): returned without throwing; exports keys = ${JSON.stringify(Object.keys(mod.exports))}`);
} catch (e) {
  console.log(`dlopen(${lib}): threw code=${e.code} name=${e.name}`);
  console.log(`  message: ${e.message}`);
  for (const k of ['permission', 'resource']) if (k in e) console.log(`  ${k}: ${e[k]}`);
}
console.log(`messages published during dlopen: ${messages.length}`);

// After the dlopen result is recorded: does has('addon') publish on the addon channel?
if (process.permission) {
  const before = messages.length;
  const r = process.permission.has('addon');
  console.log(`has('addon') returned ${r}; messages published by has(): ${messages.length - before}`);
}
console.log('end of script reached');

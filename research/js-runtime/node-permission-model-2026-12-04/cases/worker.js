// Starts a worker with the execArgv variant named in argv[2] and asks it what
// restrictions it has.
const { Worker } = require('node:worker_threads');
const variant = process.argv[2];
const body = `
const { parentPort } = require('node:worker_threads');
const fs = require('node:fs');
let read;
try { read = 'OK "' + fs.readFileSync('secret/secret.txt', 'utf8').trim() + '"'; }
catch (e) { read = e.code + ' ' + e.permission; }
parentPort.postMessage({
  execArgv: process.execArgv,
  hasPermissionObject: typeof process.permission,
  hasSecret: process.permission ? process.permission.has('fs.read', 'secret/secret.txt') : 'n/a',
  readSecret: read,
});`;
const opts = { eval: true };
if (variant === 'empty') opts.execArgv = [];
if (variant === 'explicit') opts.execArgv = ['--permission', '--allow-fs-read=granted'];
let w;
try { w = new Worker(body, opts); }
catch (e) { console.log(`new Worker (${variant}) threw: ${e.code} ${e.message}`); process.exit(0); }
w.on('message', (m) => console.log(`worker (${variant}):`, JSON.stringify(m)));
w.on('error', (e) => console.log(`worker (${variant}) error: ${e.code} ${e.message}`));
console.log(`main: has fs.read secret/secret.txt: ${process.permission.has('fs.read', 'secret/secret.txt')}`);

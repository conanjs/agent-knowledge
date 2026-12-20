// Who provides what: V8 (ECMAScript), Node.js, libuv. Node.js 24.
const vm = require('node:vm');
const v8 = require('node:v8');
const fs = require('node:fs');
const { execSync } = require('node:child_process');
const { Worker, isMainThread, threadId, parentPort } = require('node:worker_threads');

if (!isMainThread) {
  globalThis.counter = (globalThis.counter || 0) + 100;
  parentPort.once('message', (shared) => {
    new Int32Array(shared)[0] = 42;
    parentPort.postMessage({ threadId, counter: globalThis.counter,
      heapLimitMB: Math.round(v8.getHeapStatistics().heap_size_limit / 2 ** 20) });
  });
  return;
}
const mb = (n) => (n / 2 ** 20).toFixed(1) + ' MB';
const threads = () => Number(execSync(`ps -M -p ${process.pid} | tail -n +2 | wc -l`).toString().trim());

console.log('--- 1. a bare V8 context (no Node.js globals): what exists');
const names = ['Promise', 'Array', 'Atomics', 'WebAssembly', 'console', 'queueMicrotask', 'setTimeout', 'setImmediate', 'process', 'require', 'fetch', 'Worker', 'Buffer'];
const bare = vm.runInNewContext(`(${JSON.stringify(names)}).map((n) => n + ': ' + typeof globalThis[n]).join(', ')`);
console.log(bare);
console.log('same names in Node.js: ' + names.map((n) => n + ': ' + typeof globalThis[n]).join(', '));

console.log('--- 2. microtasks never interrupt running JavaScript');
let ran = false;
Promise.resolve().then(() => { ran = true; });
const t0 = Date.now(); while (Date.now() - t0 < 30) { /* 30 ms of synchronous work */ }
console.log('promise callback ran during 30 ms of synchronous code: ' + ran);

console.log('--- 3. a vm context with its own microtask queue drains it when the script ends');
const ctx = vm.createContext({ out: [] }, { microtaskMode: 'afterEvaluate' });
vm.runInContext(`Promise.resolve().then(() => out.push('microtask inside vm')); out.push('vm script end')`, ctx);
console.log('right after runInContext returned (still synchronous): ' + JSON.stringify(ctx.out));

console.log('--- 4. memory: the V8 heap versus memory outside it');
const m0 = process.memoryUsage();
const buf = Buffer.alloc(100 * 2 ** 20, 1);
const m1 = process.memoryUsage();
const objs = Array.from({ length: 1e6 }, (_, i) => ({ i }));
const m2 = process.memoryUsage();
console.log(`Buffer.alloc(100 MB): heapUsed +${mb(m1.heapUsed - m0.heapUsed)}, external +${mb(m1.external - m0.external)}, arrayBuffers +${mb(m1.arrayBuffers - m0.arrayBuffers)}`);
console.log(`1,000,000 small objects: heapUsed +${mb(m2.heapUsed - m1.heapUsed)}, external +${mb(m2.external - m1.external)}`);
console.log(`V8 heap limit of the main thread: ${Math.round(v8.getHeapStatistics().heap_size_limit / 2 ** 20)} MB`);
void buf; void objs;

console.log('--- 5. threads of this process (macOS: ps -M)');
console.log('at this point: ' + threads());
let left = 8;
for (let i = 0; i < 8; i++) fs.readFile(__filename, () => { if (--left === 0) afterFs(); });
function afterFs() {
  console.log('after 8 fs.readFile calls (libuv thread pool started): ' + threads());
  globalThis.counter = 1;
  const shared = new SharedArrayBuffer(4);
  const w = new Worker(__filename);
  w.once('online', () => { console.log('with one Worker running: ' + threads()); w.postMessage(shared); });
  w.once('message', (msg) => {
    console.log('--- 6. a Worker has its own V8 isolate (own globals, own heap) and can share only shared memory');
    console.log(`worker reported: ${JSON.stringify(msg)}; main threadId ${threadId}, main counter ${globalThis.counter}`);
    console.log('SharedArrayBuffer value written by the worker, read on main: ' + new Int32Array(shared)[0]);
    w.terminate();
  });
}

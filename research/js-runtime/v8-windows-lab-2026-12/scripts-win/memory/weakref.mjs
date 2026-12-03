import { setTimeout as tick } from 'node:timers/promises';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const log = [];
const registry = new FinalizationRegistry((held) => log.push(`cleanup callback ran for "${held}"`));
let ref;
function make() {
  const target = { payload: new Array(100_000).fill(0) };
  ref = new WeakRef(target);
  registry.register(target, 'target-1');
}
make();
globalThis.gc();
console.log(`same job, after full GC:     deref() is ${ref.deref() === undefined ? 'undefined' : 'the object'}`);
await tick(0);                                 // end of the job: the kept-alive list is cleared
console.log(`next job, before any GC:     deref() is ${ref.deref() === undefined ? 'undefined' : 'the object'}; callbacks so far: ${log.length}`);
await tick(0);
globalThis.gc();
console.log(`next job, after full GC:     deref() is ${ref.deref() === undefined ? 'undefined' : 'the object'}; callbacks so far: ${log.length}`);
await tick(10);
console.log(`after a timer turn:          callbacks so far: ${log.length} ${log.join('; ')}`);

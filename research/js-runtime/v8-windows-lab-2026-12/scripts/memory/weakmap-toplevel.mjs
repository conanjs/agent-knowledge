console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
const wm = new WeakMap();
let key = {};
wm.set(key, new Array(2_000_000).fill(0));          // value: about 15 MiB
globalThis.gc();
console.log(`WeakMap entry alive:            heapUsed ${mib()} MiB`);
key = null;
globalThis.gc();
console.log(`after key = null and a full GC: heapUsed ${mib()} MiB`);

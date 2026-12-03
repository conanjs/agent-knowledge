console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
const wm = new WeakMap();
const holder = { key: null };

// The key is created inside a function, so no stale temporary of this frame can point at it.
function addEntry() {
  holder.key = {};
  wm.set(holder.key, new Array(2_000_000).fill(0)); // value: about 15 MiB
}
globalThis.gc();
console.log(`before the entry:               heapUsed ${mib()} MiB`);
addEntry();
globalThis.gc(); globalThis.gc();                    // key and value now live in the old generation
console.log(`WeakMap entry alive:            heapUsed ${mib()} MiB`);
holder.key = null;
console.log(`after key dropped, no GC yet:   heapUsed ${mib()} MiB`);
globalThis.gc({ type: 'minor' });
console.log(`after a scavenge (minor GC):    heapUsed ${mib()} MiB`);
globalThis.gc();
console.log(`after a full GC:                heapUsed ${mib()} MiB`);

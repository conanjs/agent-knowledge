console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => (process.memoryUsage().heapUsed / 2 ** 20).toFixed(1);
globalThis.gc();
let big = new Array(2_000_000).fill(0);            // about 15 MiB
console.log(`array alive:                    heapUsed ${mib()} MiB`);
big = null;
console.log(`after big = null, no GC yet:    heapUsed ${mib()} MiB`);
globalThis.gc();
console.log(`after a full GC:                heapUsed ${mib()} MiB`);

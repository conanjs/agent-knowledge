import vm from 'node:vm';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const a = 'globalThis.r = 111;';
const b = 'globalThis.r = 222;';            // same length, different code
const cache = new vm.Script(a, { filename: 'a.js' }).createCachedData();
const s = new vm.Script(b, { filename: 'b.js', cachedData: cache });
s.runInThisContext();
console.log(`source b with the cache of source a: cachedDataRejected=${s.cachedDataRejected}, r=${globalThis.r}`);

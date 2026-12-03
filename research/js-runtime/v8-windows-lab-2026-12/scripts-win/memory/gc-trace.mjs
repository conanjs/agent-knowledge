console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
let keep = [];
// Short-lived garbage: 200,000 small objects, most dropped at once.
for (let i = 0; i < 200_000; i++) { const o = { i, s: 'item' + i }; if (i % 100 === 0) keep.push(o); }
console.log(`kept ${keep.length} objects; calling gc() for a full collection`);
globalThis.gc();
console.log('done');

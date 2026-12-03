// Does a 20-character slice keep its 10,000,000-character parent alive? Run with --expose-gc --allow-natives-syntax.
const mb = () => (process.memoryUsage().heapUsed / 1e6).toFixed(1);
function parent(seed) { const s = seed + 'x'.repeat(10_000_000); %FlattenString(s); return s; } // one flat 10 MB one-byte string
globalThis.gc(); console.log('baseline, heapUsed MB           :', mb());
let slice = parent('a').slice(0, 20); globalThis.gc(); console.log('holding parent.slice(0, 20)     :', mb());
slice = null; globalThis.gc(); console.log('after dropping the slice        :', mb());
let copy = parent('b').slice(0, 20).split('').join(''); globalThis.gc(); console.log('holding slice.split("").join(""):', mb());
console.log("copy is a sliced string:", %HaveSameMap(copy, parent("c").slice(0, 20)));

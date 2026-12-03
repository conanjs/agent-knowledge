import v8 from 'node:v8';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const used = () => Object.fromEntries(v8.getHeapSpaceStatistics().map((s) => [s.space_name, s.space_used_size]));
const before = used();
const small = Array.from({ length: 1000 }, (_, i) => ({ i }));   // many small objects
const big = new Array(2_000_000).fill(0);                         // one 15 MiB object
const after = used();
console.log('space name                         used KB   change after allocating');
for (const name of Object.keys(after))
  console.log(`${name.padEnd(34)} ${String(Math.round(after[name] / 1024)).padStart(7)}   ${String(Math.round((after[name] - before[name]) / 1024)).padStart(6)}`);
console.log(`heap_size_limit: ${Math.round(v8.getHeapStatistics().heap_size_limit / 2 ** 20)} MiB (kept ${small.length} + ${big.length})`);

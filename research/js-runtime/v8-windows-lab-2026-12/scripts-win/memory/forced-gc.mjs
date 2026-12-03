// What one global.gc() call costs on the main thread with a live heap of a given size.
// One warm-up call, then 9 timed calls; median printed.
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const live = [];
for (const target of [1e5, 1e6, 3e6]) {
  while (live.length < target) live.push({ id: live.length, tag: 'n' });
  globalThis.gc();
  const t = Array.from({ length: 9 }, () => { const t0 = performance.now(); globalThis.gc(); return performance.now() - t0; });
  const heap = process.memoryUsage().heapUsed / 2 ** 20;
  console.log(`${String(target).padStart(7)} live objects, heapUsed ${heap.toFixed(0).padStart(4)} MiB: gc() blocks for median ${median(t).toFixed(1).padStart(6)} ms`);
}

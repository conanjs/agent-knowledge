// Bytes per object for { x } holding a small integer against a double. Run with --expose-gc.
const N = 100_000; const keep = [];
function measure(label, make) {
  globalThis.gc(); const before = process.memoryUsage().heapUsed;
  const list = new Array(N).fill(null); for (let i = 0; i < N; i++) list[i] = make(i);
  globalThis.gc(); const after = process.memoryUsage().heapUsed; keep.push(list);
  console.log(label.padEnd(40), ((after - before) / N).toFixed(1), 'bytes per object (8 of them are the list slot)');
}
measure('warm-up (not counted)', (i) => ({ w: i }));
measure('{ x: i } (small integer field)', (i) => ({ x: i }));
measure('{ x: i + 0.5 } (double field)', (i) => ({ x: i + 0.5 }));
measure('{ x: i, y: i } (two small integers)', (i) => ({ x: i, y: i }));
measure('{ x: i + 0.5, y: i + 0.5 } (two doubles)', (i) => ({ x: i + 0.5, y: i + 0.5 }));

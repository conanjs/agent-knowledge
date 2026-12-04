const keep = [];
function measure(label, make, N = 100_000) {
  globalThis.gc(); globalThis.gc(); const before = process.memoryUsage().heapUsed;
  const list = new Array(N).fill(null); for (let i = 0; i < N; i++) list[i] = make(i);
  globalThis.gc(); globalThis.gc(); const after = process.memoryUsage().heapUsed; keep.push(list);
  console.log(label.padEnd(44), ((after - before) / N - 8).toFixed(1), 'bytes per object (list slot subtracted)');
}
measure('warm-up', (i) => ({ w: i }));
measure('{x:i}', (i) => ({ x: i }));
measure('{x:i+.5}', (i) => ({ x: i + 0.5 }));
measure('{a..e: 5 ints}', (i) => ({ a: i, b: i, c: i, d: i, e: i }));
measure('{a..e: 5 doubles}', (i) => ({ a: i+.5, b: i+.5, c: i+.5, d: i+.5, e: i+.5 }));
measure('{a..j: 10 ints}', (i) => ({ a: i, b: i, c: i, d: i, e: i, f:i,g:i,h:i,i:i,j:i }));
measure('{a..j: 10 doubles}', (i) => ({ a: i+.5, b: i+.5, c: i+.5, d: i+.5, e: i+.5, f:i+.5,g:i+.5,h:i+.5,i:i+.5,j:i+.5 }));
class P { constructor(i){ this.x = i; this.y = i; } }
class Q { constructor(i){ this.x = i+.5; this.y = i+.5; } }
for (let k=0;k<30;k++){ new P(k); new Q(k);} 
measure('class P, 2 ints (after slack tracking)', (i) => new P(i));
measure('class Q, 2 doubles (after slack tracking)', (i) => new Q(i));
measure('{x: 2**31} (above Smi, integer-valued double)', (i) => ({ x: 2**31 + i }));

// Bytes per element, measured as the heapUsed (or arrayBuffers) growth across forced collections.
// Run with: node --expose-gc --allow-natives-syntax mem.mjs
const N = 1_000_000;
const keep = [];
function measure(label, build, field = 'heapUsed', count = N) {
  globalThis.gc(); globalThis.gc();
  const before = process.memoryUsage()[field];
  const value = build();
  globalThis.gc(); globalThis.gc();
  const after = process.memoryUsage()[field];
  keep.push(value);
  console.log(label.padEnd(58), ((after - before) / count).toFixed(1), 'bytes/element', `(${field})`);
}
measure('warm-up (not counted)', () => { const a = new Array(N).fill(0); for (let i = 0; i < N; i++) a[i] = i; return a; });
measure('small integers, new Array(N).fill(0) then a[i] = i', () => { const a = new Array(N).fill(0); for (let i = 0; i < N; i++) a[i] = i; return a; });
measure('small integers, [] then push(i)', () => { const a = []; for (let i = 0; i < N; i++) a.push(i); return a; });
measure('doubles, new Array(N).fill(0.5) then a[i] = i + 0.5', () => { const a = new Array(N).fill(0.5); for (let i = 0; i < N; i++) a[i] = i + 0.5; return a; });
measure("doubles in a generic array (a[0] = 'x'), a[i] = i + 0.5", () => { const a = new Array(N).fill(0.5); a[0] = 'x'; for (let i = 1; i < N; i++) a[i] = i + 0.5; return a; });
measure('small integers in a generic array (a[0] = "x"), a[i] = i', () => { const a = new Array(N).fill(0); a[0] = 'x'; for (let i = 1; i < N; i++) a[i] = i; return a; });
measure('new Float64Array(N)', () => new Float64Array(N), 'arrayBuffers');
measure('new Int32Array(N)', () => new Int32Array(N), 'arrayBuffers');
measure('one-byte string, N characters (flattened)', () => { const s = 'a'.repeat(N); %FlattenString(s); return s; });
measure('two-byte string, N characters (flattened)', () => { const s = '中'.repeat(N); %FlattenString(s); return s; });
const K = 100_000;
const keys = Array.from({ length: K }, (_, i) => 'key' + i); keys.forEach((k) => { const o = {}; o[k] = 0; }); // internalize keys first
measure('object as dictionary, K string keys (values small ints)', () => { const o = {}; for (const k of keys) o[k] = 1; return o; }, 'heapUsed', K);
measure('Map, K string keys (values small ints)', () => { const m = new Map(); for (const k of keys) m.set(k, 1); return m; }, 'heapUsed', K);
measure('Set, K string keys', () => { const s = new Set(); for (const k of keys) s.add(k); return s; }, 'heapUsed', K);
measure('object, K integer keys 0..K-1 (elements)', () => { const o = {}; for (let i = 0; i < K; i++) o[i] = 1; return o; }, 'heapUsed', K);
measure('Map, K integer keys 0..K-1', () => { const m = new Map(); for (let i = 0; i < K; i++) m.set(i, 1); return m; }, 'heapUsed', K);

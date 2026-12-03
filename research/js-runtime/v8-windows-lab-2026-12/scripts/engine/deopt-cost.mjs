function clean(arr, start) { let s = start; for (let i = 0; i < arr.length; i++) s += arr[i]; return s; }
function mixed(arr, start) { let s = start; for (let i = 0; i < arr.length; i++) s += arr[i]; return s; }
const ints = Array.from({ length: 1e6 }, (_, i) => i & 1023);
for (let i = 0; i < 20; i++) mixed([1, 2], '');
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const f of [clean, mixed]) {
  for (let i = 0; i < 50; i++) f(ints, 0); // warm-up, numbers only
  const t = [];
  for (let r = 0; r < 9; r++) { const t0 = process.hrtime.bigint(); f(ints, 0); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: median of 9 runs ${median(t).toFixed(2)} ms`);
}

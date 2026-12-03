const patch = process.argv[2];
if (patch === 'species') Array.prototype.constructor = Array; // same value, still a write
if (patch === 'iterator') { const it = Array.prototype[Symbol.iterator]; Array.prototype[Symbol.iterator] = function () { return it.call(this); }; }
if (patch === 'elements') Object.prototype[0] = 'x';
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const arr = Array.from({ length: 1e4 }, (_, i) => i);
const ops = { 'spread [...a]': (a) => [...a].length, 'a.map(f)': (a) => a.map((x) => x + 1).length, 'a.slice()': (a) => a.slice().length };
const out = [];
for (const [label, f] of Object.entries(ops)) {
  for (let i = 0; i < 3000; i++) f(arr);
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) f(arr); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  out.push(`${label} ${median(t).toFixed(1)} ms`);
}
console.log(`patch=${patch}: protectors species=${%ArraySpeciesProtector()} iterator=${%ArrayIteratorProtector()} noElements=${%NoElementsProtector()} | medians of 7 runs: ${out.join(', ')}`);

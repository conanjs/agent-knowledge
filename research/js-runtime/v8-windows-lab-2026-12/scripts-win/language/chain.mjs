// filter -> map -> reduce, one indexed loop, and iterator helpers over 1,000,000 small integers:
// arrays created (counted through Symbol.species) and heap growth in MB over 5 runs with no collection in between.
let made = 0; class Counted extends Array { constructor(...a) { super(...a); made++; } }
const src = Counted.from({ length: 1_000_000 }, (_, i) => i);
const isEven = (x) => (x & 1) === 0, low = (x) => x & 1023, add = (a, b) => (a + b) | 0;
const variants = {
  'chain': () => src.filter(isEven).map(low).reduce(add, 0),
  'one loop': () => { let s = 0; for (let i = 0; i < src.length; i++) { const x = src[i]; if (isEven(x)) s = add(s, low(x)); } return s; },
  'iter helper': () => src.values().filter(isEven).map(low).reduce(add, 0),
};
for (const [label, fn] of Object.entries(variants)) {
  const mbs = []; let result; made = 0;
  for (let run = 0; run < 5; run++) { globalThis.gc(); const before = process.memoryUsage().heapUsed; result = fn(); mbs.push(Math.round((process.memoryUsage().heapUsed - before) / 1e6)); }
  console.log(label.padEnd(11), '| arrays made per run:', made / 5, '| heap growth MB per run:', mbs.join(' '), '| result:', result);
}

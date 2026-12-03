const make = (k) => { const o = { id: 1 }; o['f' + k] = k; return o; };
const objs = Array.from({ length: 8 }, (_, k) => make(k));
function id1(o) { return o.id; }
function id4(o) { return o.id; }
function id8(o) { return o.id; }
function run(f, shapes) {
  let s = 0;
  for (let i = 0; i < 1e7; i++) s += f(objs[i & (shapes - 1)]);
  return s;
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
for (const [f, shapes] of [[id1, 1], [id4, 4], [id8, 8]]) {
  run(f, shapes); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); run(f, shapes); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: ${shapes} shape(s), median of 7 runs ${median(t).toFixed(1)} ms`);
}

const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
class Point { constructor(x) { this.x = x; } getX() { return this.x; } }
const proto = { getX() { return this.x; } };
function viaClass(n) { let o; for (let i = 0; i < n; i++) o = new Point(i); return o; }
function viaLiteral(n) { let o; for (let i = 0; i < n; i++) o = { __proto__: proto, x: i }; return o; }
function viaCreate(n) { let o; for (let i = 0; i < n; i++) { o = Object.create(proto); o.x = i; } return o; }
function viaSetPrototypeOf(n) { let o; for (let i = 0; i < n; i++) o = Object.setPrototypeOf({ x: i }, proto); return o; }
for (const f of [viaClass, viaLiteral, viaCreate, viaSetPrototypeOf]) {
  for (let i = 0; i < 200; i++) f(1e4); // warm-up
  const t = [];
  for (let r = 0; r < 7; r++) { const t0 = process.hrtime.bigint(); f(1e6); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  console.log(`${f.name}: 1e6 objects, median of 7 runs ${median(t).toFixed(1)} ms, two objects share a map: ${%HaveSameMap(f(1), f(1))}`);
}

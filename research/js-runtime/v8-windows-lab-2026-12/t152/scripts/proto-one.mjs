// proto-one.mjs (T-152): one case of setproto.mjs alone (same warm-up and timing), for profiling and variants.
// Run: node --allow-natives-syntax proto-one.mjs <case> [rounds=7]
//   literal   { __proto__: proto, x: i }                  (setproto.mjs viaLiteral)
//   spo       Object.setPrototypeOf({ x: i }, proto)      (setproto.mjs viaSetPrototypeOf)
//   create    Object.create(proto); o.x = i               (setproto.mjs viaCreate)
//   class     new Point(i)                                (setproto.mjs viaClass)
//   literal0  { __proto__: proto }                        no own property
//   literal4  { __proto__: proto, x: i, y: i, z: i, w: i } four own properties
//   spo-same  Object.setPrototypeOf({ x: i }, Object.prototype)   the call, with no prototype change
//   spo-bigproto  Object.setPrototypeOf({ x: i }, big)    a prototype with 20 own properties
//   spo-fresh     Object.setPrototypeOf({ x: i }, protos[i & 7])  8 prototypes in turn
const which = process.argv[2] ?? 'literal';
const rounds = Number(process.argv[3] ?? 7);
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
class Point { constructor(x) { this.x = x; } getX() { return this.x; } }
const proto = { getX() { return this.x; } };
const big = {}; for (let k = 0; k < 20; k++) big['p' + k] = k;
const protos = Array.from({ length: 8 }, (_, k) => ({ k, getX() { return this.x; } }));
const cases = {
  literal: function viaLiteral(n) { let o; for (let i = 0; i < n; i++) o = { __proto__: proto, x: i }; return o; },
  spo: function viaSetPrototypeOf(n) { let o; for (let i = 0; i < n; i++) o = Object.setPrototypeOf({ x: i }, proto); return o; },
  create: function viaCreate(n) { let o; for (let i = 0; i < n; i++) { o = Object.create(proto); o.x = i; } return o; },
  class: function viaClass(n) { let o; for (let i = 0; i < n; i++) o = new Point(i); return o; },
  literal0: function viaLiteral0(n) { let o; for (let i = 0; i < n; i++) o = { __proto__: proto }; return o; },
  literal4: function viaLiteral4(n) { let o; for (let i = 0; i < n; i++) o = { __proto__: proto, x: i, y: i, z: i, w: i }; return o; },
  'spo-same': function viaSpoSame(n) { let o; for (let i = 0; i < n; i++) o = Object.setPrototypeOf({ x: i }, Object.prototype); return o; },
  'spo-bigproto': function viaSpoBig(n) { let o; for (let i = 0; i < n; i++) o = Object.setPrototypeOf({ x: i }, big); return o; },
  'spo-fresh': function viaSpoFresh(n) { let o; for (let i = 0; i < n; i++) o = Object.setPrototypeOf({ x: i }, protos[i & 7]); return o; },
};
const f = cases[which];
for (let i = 0; i < 200; i++) f(1e4); // warm-up, as setproto.mjs
const t = [];
for (let r = 0; r < rounds; r++) { const t0 = process.hrtime.bigint(); f(1e6); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
console.log(`${which} (${f.name}): 1e6 objects, median of ${rounds} runs ${median(t).toFixed(1)} ms, all ${t.map((x) => x.toFixed(1)).join(' ')}, two objects share a map: ${%HaveSameMap(f(1), f(1))}, TurboFan=${!!(%GetOptimizationStatus(f) & 64)}`);

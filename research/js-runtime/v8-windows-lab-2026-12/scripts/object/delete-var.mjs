const fast = (l, o) => console.log(l.padEnd(58), 'fast:', %HasFastProperties(o));
// named-store objects via generated code, so computed-key dictionary switch does not interfere
const named = (n) => new Function(`const o = {}; ${Array.from({length:n},(_, i)=>`o.p${i}=${i};`).join('')} return o;`);
for (const n of [1, 2, 10, 50, 100, 500, 1000]) { const o = named(n)(); fast(`named stores x${n}: control`, o); delete o['p' + (n-1)]; fast(`named stores x${n}: delete last`, o); }
for (const n of [10, 100]) { const o = named(n)(); delete o.p0; fast(`named x${n}: delete first`, o); }
{ const o = { a: 1, b: 2 }; delete o.zzz; fast('delete a property that does not exist', o); }
{ const o = { a: 1, b: 2 }; delete o.b; delete o.a; fast('delete both properties', o); }
class P { constructor() { this.x = 1; this.y = 2; } }
{ const o = new P(); delete o.y; fast('class instance: delete last (y)', o); }
{ const o = new P(); for (let i=0;i<20;i++) new P(); delete o.y; fast('class instance after slack tracking: delete y', o); }
{ const o = { a: 1, b: 2 }; o.c = 3; o.b = undefined; fast('assign undefined', o); }
// optimized code
function del(o) { delete o.c; return o; }
const w = { a: 1, b: 2, c: 3 };
%PrepareFunctionForOptimization(del); del({ a: 1, b: 2, c: 3 }); del({ a: 1, b: 2, c: 3 });
%OptimizeFunctionOnNextCall(del); fast('delete in Turbofan-optimized function', del(w));

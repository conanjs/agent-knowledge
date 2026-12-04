// odd-feedback.mjs (T-152): the type feedback of the odd-squares accumulator (s + v * v) in loops-var.mjs's three
// forms, after one call over 100 items and then after the 1e6-item row (5 calls), as loops-var.mjs runs it.
// Run: node --allow-natives-syntax odd-feedback.mjs [n=1000000] [mod=100]   then read the 'BinaryOp' lines.
// %DebugPrint writes the function's feedback vector; the forEach and reduce callbacks are kept in cb.* to print them.
const n = Number(process.argv[2] ?? 1e6), mod = Number(process.argv[3] ?? 100);
const cb = {};
const forms = {
  'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v & 1) s += v * v; } return s; },
  'forEach': (a) => { let s = 0; a.forEach(cb.forEach = (v) => { if (v & 1) s += v * v; }); return s; },
  'reduce': (a) => a.reduce(cb.reduce = (s, v) => (v & 1 ? s + v * v : s), 0),
};
const show = (when) => {
  for (const [k, f] of [['for', forms.for], ['forEach callback', cb.forEach], ['reduce callback', cb.reduce]]) {
    console.log(`---- ${when}: ${k}`);
    %DebugPrint(f);
  }
};
const small = Array.from({ length: 100 }, (_, i) => i % 100);
for (const f of Object.values(forms)) f(small);
show('after 1 call over 100 items');
const big = Array.from({ length: n }, (_, i) => i % mod);
let last;
for (const f of Object.values(forms)) for (let r = 0; r < 5; r++) last = f(big);
console.log(`---- s after one call over ${n} items: ${last}, a Smi: ${%IsSmi(last)}`);
show(`after 5 calls over ${n} items`);

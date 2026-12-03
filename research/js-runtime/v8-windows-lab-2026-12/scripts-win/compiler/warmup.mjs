// Run: node --allow-natives-syntax warmup.mjs   (ms per round, 25 rounds of 2 000 calls over 10 000 items: when does each form settle?)
const forms = {
  'for': (a) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; },
  'forEach': (a) => { let s = 0; a.forEach((v) => { s += v; }); return s; },
  'reduce': (a) => a.reduce((s, v) => s + v, 0),
};
const arr = Array.from({ length: 10_000 }, (_, i) => i % 100);
let check = 0;
const rounds = {};
for (let round = 0; round < 25; round++) for (const [name, f] of Object.entries(forms)) {
  const t0 = process.hrtime.bigint();
  for (let r = 0; r < 2000; r++) check += f(arr);
  (rounds[name] ??= []).push(Math.round(Number(process.hrtime.bigint() - t0) / 1e6));
}
for (const k in rounds) console.log(k.padEnd(8), rounds[k].join(' '));

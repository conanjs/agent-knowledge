// How often a key is computed when the comparator derives it, against computing it once per element.
let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const n = 10_000;
const rows = Array.from({ length: n }, () => ({ name: 'User' + Math.floor(rnd() * 1e9) }));
let keys = 0; const key = (r) => { keys++; return r.name.toLowerCase(); }, cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
keys = 0; const s1 = rows.slice().sort((a, b) => cmp(key(a), key(b)));
console.log('key in comparator: key computations', keys, '| comparator calls', keys / 2);
keys = 0; const s2 = rows.map((r) => ({ k: key(r), r })).sort((a, b) => cmp(a.k, b.k)).map((x) => x.r);
console.log('key computed once:  key computations', keys);
console.log('same order:', s1.every((r, i) => r === s2[i]));

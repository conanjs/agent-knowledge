const entries = (n) => Array.from({ length: n }, (_, i) => ['k' + i, i]);
function first(build) { for (let n = 1; n <= 3000; n++) if (!%HasFastProperties(build(n))) return n; return 'never (3000)'; }
console.log('JSON.parse, first slow key count        :', first((n) => JSON.parse(JSON.stringify(Object.fromEntries(entries(n))))));
console.log('Object.fromEntries, first slow key count:', first((n) => Object.fromEntries(entries(n))));
console.log('Object.assign({}, fast 200-key object)  :', 'fast:', %HasFastProperties(Object.assign({}, Object.fromEntries(entries(200)))));
const pre = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0, h: 0, i: 0, j: 0 };
let n = 0; while (%HasFastProperties(pre)) { pre['k' + n] = n; n++; }
console.log('10-property literal, computed keys added before slow:', n);

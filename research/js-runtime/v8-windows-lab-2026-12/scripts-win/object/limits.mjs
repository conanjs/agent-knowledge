// After how many added properties does an object switch to dictionary mode?
function firstSlow(add) { const o = {}; for (let n = 1; n <= 2000; n++) { add(o, n - 1); if (!%HasFastProperties(o)) return n; } return 'never (2000)'; }
console.log('computed key, o["k" + i] = i       :', firstSlow((o, i) => { o['k' + i] = i; }));
// Named stores: generate one statement per property, o.k0 = 0; o.k1 = 1; ...
const named = (count) => new Function('o', Array.from({ length: count }, (_, i) => `o.k${i} = ${i};`).join('\n'));
for (const count of [20, 128, 129, 200, 1020, 1021]) { const o = {}; named(count)(o); console.log(`named stores o.kN = N, ${String(count).padStart(4)} props :`, 'fast:', %HasFastProperties(o)); }
// Object literal with many keys
for (const count of [200, 1020, 1021]) { const o = new Function(`return {${Array.from({ length: count }, (_, i) => `k${i}: ${i}`).join(',')}}`)(); console.log(`object literal, ${count} keys              :`, 'fast:', %HasFastProperties(o)); }
// Integer-like keys go to elements, not properties
const ints = {}; for (let i = 0; i < 2000; i++) ints[i] = i; console.log('2000 integer keys o[i] = i           :', 'fast properties:', %HasFastProperties(ints), '| dictionary elements:', %HasDictionaryElements(ints));
const map = {}; for (let i = 0; i < 2000; i++) map['id' + i] = i; console.log('2000 keys "id" + i                   :', 'fast properties:', %HasFastProperties(map));
// JSON.parse
const j = JSON.parse(JSON.stringify(Object.fromEntries(Array.from({ length: 200 }, (_, i) => ['k' + i, i])))); console.log('JSON.parse of a 200-key object       :', 'fast:', %HasFastProperties(j));
const f = Object.fromEntries(Array.from({ length: 200 }, (_, i) => ['k' + i, i])); console.log('Object.fromEntries, 200 keys         :', 'fast:', %HasFastProperties(f));

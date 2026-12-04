// First object-literal key count that gives a dictionary-mode object.
const lit = (c) => new Function(`return {${Array.from({ length: c }, (_, i) => `k${i}: ${i}`).join(',')}}`)();
let first = 'never (1100)'; for (let c = 1; c <= 1100; c++) if (!%HasFastProperties(lit(c))) { first = c; break; }
console.log('object literal, first key count in dictionary mode:', first);
for (const c of [127, 128, 129, 130]) console.log(`literal ${c} keys: fast`, %HasFastProperties(lit(c)));

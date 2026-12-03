function kind(a) {
  if (%HasDictionaryElements(a)) return 'DICTIONARY_ELEMENTS';
  const holey = %HasHoleyElements(a) ? 'HOLEY' : 'PACKED';
  if (%HasSmiElements(a)) return holey + '_SMI_ELEMENTS';
  if (%HasDoubleElements(a)) return holey + '_DOUBLE_ELEMENTS';
  return holey + '_ELEMENTS';
}
for (const n of [3, 1000, 100000]) {
  const a = new Array(n); const before = kind(a); const r = a.fill(0);
  console.log(`new Array(${n}): ${before} -> fill(0): ${kind(a)} (same array: ${r === a})`);
}
const p = new Array(10); p.fill(0, 0, 9); console.log('new Array(10).fill(0, 0, 9) (last slot left empty):', kind(p));
const q = new Array(10); for (let i = 0; i < 10; i++) q[i] = 0; console.log('new Array(10), then q[i] = 0 for every i     :', kind(q));
const h = [1, , 3]; h.fill(7); console.log('[1, , 3].fill(7) (holey literal)              :', kind(h));
const big = new Array(1e6); console.log('new Array(1e6)                                 :', kind(big));
big.fill(0); console.log('new Array(1e6).fill(0)                         :', kind(big));

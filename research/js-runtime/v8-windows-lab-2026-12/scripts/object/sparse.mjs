const dict = (a) => %HasDictionaryElements(a);
for (const empty of [1023, 1024]) { const a = [1, 2, 3]; a[3 + empty] = 1; console.log(`[1, 2, 3], then a[${3 + empty}] = 1 (${empty} empty slots):`, 'dictionary:', dict(a)); }
for (const n of [1000, 100000, 32 * 1024 * 1024, 32 * 1024 * 1024 + 1]) console.log(`new Array(${n})`.padEnd(36), 'dictionary:', dict(new Array(n)));
const big = []; big[50000] = 1; console.log('[] then a[50000] = 1'.padEnd(36), 'dictionary:', dict(big));
const s = []; s[50000] = 1; for (let i = 0; i < 50000; i++) s[i] = i; console.log('... then fill a[0..49999]'.padEnd(36), 'dictionary:', dict(s));
const l = [1, 2, 3]; l.length = 100000; console.log('[1, 2, 3], then length = 100000'.padEnd(36), 'dictionary:', dict(l), '| holey:', %HasHoleyElements(l));
const g = [1, 2, 3]; g.length = 0; console.log('[1, 2, 3], then length = 0'.padEnd(36), 'smi:', %HasSmiElements(g), '| holey:', %HasHoleyElements(g));
const d = [1.5, 2.5]; d.length = 0; d.push(1); console.log('[1.5, 2.5], length = 0, push(1)'.padEnd(36), 'double:', %HasDoubleElements(d));
const n = [1, 2, 3]; Object.defineProperty(n, 0, { get() { return 1; } }); console.log('defineProperty(arr, 0, getter)'.padEnd(36), 'dictionary:', dict(n));
const f = Object.freeze([1, 2, 3]); console.log('Object.freeze([1, 2, 3])'.padEnd(36), 'dictionary:', dict(f));

function withLet(a) { let k = 3; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * k; return s; }
function withConst(a) { const k = 3; let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * k; return s; }
withLet([1, 2]); withConst([1, 2]);

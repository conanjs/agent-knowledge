const o = {}; let n = 0; while (%HasFastProperties(o) && n < 5000) { o['k' + n] = n; n++; }
console.log('computed keys added until dictionary mode:', n);

// Predicate calls and elements allocated: answering "is there one?" or "which is first?" with a full pass.
const n = 100_000;
const items = Array.from({ length: n }, (_, i) => ({ id: i, admin: i === 10 || i % 1000 === 999 }));
let calls = 0;
const isAdmin = (u) => { calls++; return u.admin; };
const show = (label, f) => { calls = 0; const r = f(); console.log(label.padEnd(26), 'predicate calls:', String(calls).padStart(6), '| result:', r); };
show('filter(p)[0]', () => items.filter(isAdmin)[0].id);
show('find(p)', () => items.find(isAdmin).id);
show('filter(p).length > 0', () => items.filter(isAdmin).length > 0);
show('some(p)', () => items.some(isAdmin));
const text = 'error '.repeat(50_000);
console.log('match(/error/g) array length:', text.match(/error/g).length, '| test(/error/):', /error/.test(text));

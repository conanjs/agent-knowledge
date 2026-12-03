const log = (label, o) => console.log(label.padEnd(52), 'fast:', %HasFastProperties(o));
function make() { const o = {}; o.a = 1; o.b = 2; o.c = 3; return o; }
const x = make(); delete x.c; log('in a function: delete last (c)', x);
const y = make(); y.c = 30; delete y.c; log('c written twice, then delete c', y);
const z = { a: 1 }; delete z.a; log('{a:1}: delete a (the only one)', z);
const w = make(); log('control: no delete', w);

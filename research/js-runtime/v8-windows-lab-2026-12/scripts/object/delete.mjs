const log = (label, o) => console.log(label.padEnd(50), 'fast:', %HasFastProperties(o));
const o1 = { a: 1, b: 2, c: 3 }; delete o1.c;       log('literal {a,b,c}: delete c (last)', o1);
const o2 = {}; o2.a = 1; o2.b = 2; o2.c = 3; delete o2.c; log('built by o.a=, o.b=, o.c=: delete c (last)', o2);
const o3 = {}; o3.a = 1; o3.b = 2; o3.c = 3; delete o3.b; log('built by assignments: delete b (middle)', o3);
const o4 = { a: 1, b: 2, c: 3 }; o4.b = undefined;   log('literal: o.b = undefined instead of delete', o4);
// Does a slow object come back to fast mode?
const s = { a: 1, b: 2, c: 3 }; delete s.b;
s.d = 4;                                    log('slow object, then add d', s);
for (let i = 0; i < 1000; i++) s.a;         log('slow object, after 1000 reads', s);
const child = Object.create(s);             log('slow object, after Object.create(it)', s);
for (let i = 0; i < 3; i++) child.a;        log('... after 3 reads of child.a through it', s);
function F() {} ; const p = { a: 1, b: 2, c: 3 }; delete p.b;
F.prototype = p; const f = new F(); f.a;    log('slow object as F.prototype, after new F() and f.a', p);
const copy = { ...o3 };                     log('{ ...slowObject } (a copy)', copy);
const asg = Object.assign({}, o3);          log('Object.assign({}, slowObject)', asg);

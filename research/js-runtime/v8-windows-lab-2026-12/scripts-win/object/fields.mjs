// Field representation of property x, read from %DebugPrint's descriptor line.
function show(label, o) { console.log('--', label); %DebugPrint(o); }
const a = { x: 1 };
show('a = {x: 1}', a);
const b = { x: 1 };
b.x = 1.5;
console.log('after b.x = 1.5, same map as a:', %HaveSameMap(a, b));
show('b after b.x = 1.5', b);
a.x;                         // touching a migrates it off its deprecated map
console.log('after reading a.x, same map as b:', %HaveSameMap(a, b));
const c = { x: 1 };
c.x = 'text';
show('c after c.x = "text"', c);
const d = { x: null };
show('d = {x: null}', d);

const a = { x: 1 };
console.log('step 1: a = {x: 1}');
const b = { x: 1 };
console.log('step 2: b.x = 1.5');
b.x = 1.5;
console.log('step 3: c.x = "text"');
const c = { x: 1 };
c.x = 'text';
console.log('done');

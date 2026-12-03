// How many properties live inside the object, and where does the next one go?
const where = (label, o) => { console.log('##', label); %DebugPrint(o); };
const e = {};
where('{} (empty literal)', e);
for (let i = 0; i < 6; i++) e['p' + i] = i;
where('{} after adding p0..p5', e);
where('literal with 6 properties', { p0: 0, p1: 1, p2: 2, p3: 3, p4: 4, p5: 5 });
function Point(x, y) { this.x = x; this.y = y; }
where('new Point() #1 (slack tracking running)', new Point(1, 2));
for (let i = 0; i < 10; i++) new Point(i, i);
where('new Point() #12 (slack tracking done)', new Point(3, 4));
class Wide { constructor() { for (let i = 0; i < 30; i++) this['f' + i] = i; } }
for (let i = 0; i < 10; i++) new Wide();
where('class with 30 fields set in a loop, after 11 instances', new Wide());

// Grows the heap until V8 gives up.
const keep = [];
setInterval(() => {}, 1000);
for (;;) keep.push(new Array(100000).fill({ a: keep.length }));

const a = [0, 1, 2, 3, 4].map((k) => ({ id: 1, ['f' + k]: k }));
function id5(o) { return o.id; }
for (let i = 0; i < 1e5; i++) id5(a[i % 5]);

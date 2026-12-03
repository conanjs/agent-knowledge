// Where does a typed array's data live? Count arrayBuffers (off-heap) growth for 10,000 arrays.
const keep = [];
function off(label, make) {
  globalThis.gc(); const before = process.memoryUsage().arrayBuffers;
  const list = []; for (let i = 0; i < 10_000; i++) list.push(make()); keep.push(list);
  globalThis.gc(); const after = process.memoryUsage().arrayBuffers;
  console.log(label.padEnd(30), 'off-heap bytes per array:', ((after - before) / 10_000).toFixed(1));
}
off('new Uint8Array(64)', () => new Uint8Array(64));
off('new Uint8Array(65)', () => new Uint8Array(65));
off('new Float64Array(8)', () => new Float64Array(8));
off('new Float64Array(9)', () => new Float64Array(9));
const f = new Float64Array(2);
console.log('Float64Array elements kind is FLOAT64:', %HasFixedFloat64Elements(f));
f[5] = 1; console.log('write past the end, f[5] = 1 -> f.length:', f.length, '| f[5]:', f[5]);
f[0] = 'abc'; console.log("f[0] = 'abc' stores:", f[0]);
const i8 = new Int8Array(1); i8[0] = 300; console.log('Int8Array: i8[0] = 300 stores:', i8[0]);
const c8 = new Uint8ClampedArray(1); c8[0] = 300; console.log('Uint8ClampedArray: c8[0] = 300 stores:', c8[0]);

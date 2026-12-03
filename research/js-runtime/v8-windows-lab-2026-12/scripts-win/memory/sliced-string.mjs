console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const mib = () => { globalThis.gc(); return process.memoryUsage().heapUsed / 2 ** 20; };

function keepPart(len, copy) {
  // A one-byte string of 16 MiB on the V8 heap; slice() flattens it first.
  const parent = 'ab'.repeat(8 * 2 ** 20);
  let part = parent.slice(1000, 1000 + len);
  if (copy) part = [...part].join('');  // builds a new string from single characters
  return part;
}
for (const [label, len, copy] of [['slice of 20 chars', 20, false], ['slice of 12 chars', 12, false], ['20 chars, rebuilt', 20, true]]) {
  const before = mib();
  let kept = keepPart(len, copy);
  const after = mib();
  console.log(`${label.padEnd(18)} -> heap retained after GC: ${(after - before).toFixed(1)} MiB (kept.length=${kept.length})`);
  kept = null;
}

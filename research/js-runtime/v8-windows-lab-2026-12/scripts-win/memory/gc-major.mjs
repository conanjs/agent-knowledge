console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
// Keep growing a long-lived structure so the old generation fills and V8 starts a major GC on its own.
const keep = [];
for (let round = 0; round < 40; round++) {
  const chunk = [];
  for (let i = 0; i < 50_000; i++) chunk.push({ round, i });
  keep.push(chunk);
}
console.log(`kept ${keep.length} chunks`);

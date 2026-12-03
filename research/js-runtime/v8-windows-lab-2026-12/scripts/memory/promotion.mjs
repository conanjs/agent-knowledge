import v8 from 'node:v8';
console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}`);
const kb = (name) => Math.round(v8.getHeapSpaceStatistics().find((s) => s.space_name === name).space_used_size / 1024);
const show = (label, o) =>
  console.log(`${label.padEnd(26)} young=${%InYoungGeneration(o)}  new_space=${String(kb('new_space')).padStart(5)} KB  old_space=${String(kb('old_space')).padStart(5)} KB`);

globalThis.gc(); // start from a clean heap: a full GC empties the young generation
// 20,000 small objects held by one array (all allocated in the young generation)
const survivors = Array.from({ length: 20_000 }, (_, i) => ({ i }));
show('just allocated', survivors[0]);
globalThis.gc({ type: 'minor' });
show('after 1st scavenge', survivors[0]);
globalThis.gc({ type: 'minor' });
show('after 2nd scavenge', survivors[0]);

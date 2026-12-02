import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

// Precondition: ids are unique and every issue's id is in ids.
function scanSort(ids, issues) {
  return [...issues].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}
function rankSort(ids, issues) {
  const rank = new Map(ids.map((id, i) => [id, i]));
  return [...issues].sort((a, b) => rank.get(a.id) - rank.get(b.id));
}
function bucketWalk(ids, issues) {
  const buckets = new Map();
  for (const issue of issues) {
    const bucket = buckets.get(issue.id);
    if (bucket) bucket.push(issue);
    else buckets.set(issue.id, [issue]);
  }
  const ordered = [];
  for (const id of ids) {
    const bucket = buckets.get(id);
    if (bucket) for (const issue of bucket) ordered.push(issue);
  }
  return ordered;
}

function fixture(n) {
  const ids = Array.from({ length: n }, (_, i) => `K${String(i).padStart(4, '0')}`);
  const issues = ids.flatMap(id => [{ id, reason: 0 }, { id, reason: 1 }]);
  let state = 17;
  for (let i = issues.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [issues[i], issues[j]] = [issues[j], issues[i]];
  }
  return { ids, issues };
}
function workCounts(ids, issues) {
  let comparisons = 0, slots = 0;
  const position = id => {
    const rank = ids.indexOf(id);
    assert.notEqual(rank, -1);
    slots += rank + 1;
    return rank;
  };
  [...issues].sort((a, b) => { comparisons++; return position(a.id) - position(b.id); });
  return { comparisons, scanArraySlots: slots, rankEntries: ids.length, rankLookups: 2 * comparisons };
}

const methods = [scanSort, rankSort, bucketWalk];
console.log(`Node ${process.version} / V8 ${process.versions.v8} / ${process.platform}-${process.arch}`);
for (const [n, reps] of [[10, 2000], [100, 100], [1000, 2]]) {
  const { ids, issues } = fixture(n);
  const expected = ids.flatMap(id => issues.filter(issue => issue.id === id));
  const samples = methods.map(() => []);
  let checksum = 0;
  for (const f of methods) {
    assert.deepEqual(f(ids, issues), expected);
    for (let w = 0; w < 6; w++) f(ids, issues);
  }
  for (let round = 0; round < 9; round++) {
    for (let j = 0; j < methods.length; j++) {
      const m = (round + j) % methods.length;
      const start = performance.now();
      for (let i = 0; i < reps; i++) {
        const sorted = methods[m](ids, issues);
        checksum += sorted.length + sorted[i % sorted.length].reason;
      }
      samples[m].push((performance.now() - start) * 1000 / reps);
    }
  }
  const expectedChecksum = Array.from({ length: reps }, (_, i) =>
    expected.length + expected[i % expected.length].reason).reduce((a, b) => a + b, 0) * 9 * methods.length;
  assert.equal(checksum, expectedChecksum);
  const times = Object.fromEntries(methods.map((f, m) => {
    const s = samples[m].toSorted((a, b) => a - b);
    return [f.name, [s[0], s[4], s[8]].map(x => +x.toFixed(2))];
  }));
  console.log(JSON.stringify({ n, issues: issues.length, reps, ...workCounts(ids, issues), usMinMedianMax: times }));
}
